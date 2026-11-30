'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { insertLoad, type InsertLoadRow } from '@/lib/data/loads';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getActiveTruck } from '@/lib/data/trucks';
import {
  hasRoutingProvider,
  lookupMiles as lookupRouteMiles,
  lookupMilesFromCoords,
  lookupPlaceLabel,
  type MileageSource,
} from '@/lib/integrations/mileage';
import { DEFAULT_TRUCK_PROFILE, toTruckProfile, type TruckProfile } from '@/lib/integrations/truckProfile';
import type { LoadSavePayload } from '@/lib/offline/loadQueue';
import { isValidLoadInput, isValidSaveStatus, isValidTolls } from './validation';

export type SaveLoadResult = { ok: true } | { ok: false; error: string };

/**
 * Persists a decision from the Load Check hero. Re-validates every numeric
 * guard the client already applied (never trust the client) plus the status
 * allow-list — 'completed' is a Loads-list-only transition, not saveable
 * from here. Writes the verdict snapshot (verdict, net profit, net/mile,
 * and the cpm+thresholds used) alongside the raw inputs so a later change
 * to economics never silently rewrites history.
 *
 * Also the sync target for the offline queue (see
 * components/offline/QueueFlusher.tsx) — a queued item replays through this
 * exact action once connectivity returns.
 */
export async function saveLoad(payload: LoadSavePayload): Promise<SaveLoadResult> {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false, error: 'You must be signed in to save a load.' };
  }

  if (!payload.truckId) {
    return { ok: false, error: 'Missing truck.' };
  }
  if (!isValidLoadInput(payload.rate, payload.loadedMiles, payload.deadheadMiles)) {
    return { ok: false, error: 'Rate, loaded miles, and deadhead miles must be valid non-negative numbers.' };
  }
  if (!isValidTolls(payload.tolls)) {
    return { ok: false, error: 'Tolls must be a valid non-negative number.' };
  }
  if (!isValidSaveStatus(payload.status)) {
    return { ok: false, error: `Status must be one of: passed, quoted, accepted.` };
  }

  const row: InsertLoadRow = {
    user_id: user.id,
    truck_id: payload.truckId,
    rate: payload.rate,
    loaded_miles: payload.loadedMiles,
    deadhead_miles: payload.deadheadMiles,
    tolls: payload.tolls,
    status: payload.status,
    verdict: payload.verdict,
    net_profit: payload.netProfit,
    net_per_total_mile: payload.netPerTotalMile,
    cpm_snapshot: payload.cpmSnapshot,
  };

  try {
    await insertLoad(supabase, row);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to save load.' };
  }

  revalidatePath('/');
  revalidatePath('/loads');

  return { ok: true };
}

export type LookupMilesResult =
  | { ok: true; miles: number; source: MileageSource }
  | { ok: false; reason: 'unconfigured' | 'notfound' | 'unavailable' };

export type PlaceLabelResult =
  | { ok: true; label: string }
  | { ok: false; reason: 'unconfigured' | 'notfound' | 'unavailable' };

/**
 * Loads the signed-in user's truck profile SERVER-SIDE rather than taking
 * it from the client. The profile decides which roads are legal, so it is
 * not something a tampered payload gets to choose — and it saves shipping
 * five more fields to the browser for no reason. Falls back to the standard
 * rig when there's no truck or the columns predate the profile migration.
 */
async function activeTruckProfile(supabase: SupabaseClient, userId: string): Promise<TruckProfile> {
  try {
    const truck = await getActiveTruck(supabase, userId);
    return toTruckProfile(truck);
  } catch {
    return DEFAULT_TRUCK_PROFILE;
  }
}

/**
 * Geocodes a pickup + delivery place string and returns the mileage between
 * them, preferring truck-LEGAL routing (HERE) and falling back to a car
 * driving estimate (Mapbox). The `source` comes back with the number so the
 * form can label which kind it is — a car estimate shown as truck miles is
 * worse than no estimate at all.
 *
 * Purely a read: never writes to the DB, never touches lib/economics or the
 * verdict computation. Quietly reports 'unconfigured' when no provider is
 * keyed, 'notfound' for blank input, and 'unavailable' for any other
 * failure, so the form falls back to manual entry instead of erroring.
 */
export async function lookupMiles(origin: string, destination: string): Promise<LookupMilesResult> {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false, reason: 'unavailable' };
  }

  const trimmedOrigin = origin.trim();
  const trimmedDestination = destination.trim();
  if (trimmedOrigin === '' || trimmedDestination === '') {
    return { ok: false, reason: 'notfound' };
  }

  if (!hasRoutingProvider()) {
    return { ok: false, reason: 'unconfigured' };
  }

  const profile = await activeTruckProfile(supabase, user.id);
  const result = await lookupRouteMiles(trimmedOrigin, trimmedDestination, profile);
  if (!result) {
    return { ok: false, reason: 'unavailable' };
  }

  return { ok: true, miles: result.miles, source: result.source };
}

/**
 * Reverse-geocodes the driver's GPS coordinates to a "City, ST" label —
 * the "you are here" readout, and the value the Pickup field is filled with
 * when they tap Use my location. Read-only; same never-throw contract.
 */
export async function lookupPlaceLabelAt(lat: number, lng: number): Promise<PlaceLabelResult> {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false, reason: 'unavailable' };
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { ok: false, reason: 'notfound' };
  }

  if (!hasRoutingProvider()) {
    return { ok: false, reason: 'unconfigured' };
  }

  const label = await lookupPlaceLabel(lat, lng);
  if (!label) {
    return { ok: false, reason: 'unavailable' };
  }

  return { ok: true, label };
}

/**
 * Routes the driver's CURRENT GPS position to the pickup and returns real
 * deadhead miles — replacing the 12%-of-loaded-miles estimate the form
 * otherwise prefills. Same provider ladder and same never-throw contract as
 * `lookupMiles`; still a pure read that never touches the verdict brain.
 */
export async function lookupDeadheadMiles(lat: number, lng: number, pickup: string): Promise<LookupMilesResult> {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false, reason: 'unavailable' };
  }

  const trimmedPickup = pickup.trim();
  if (trimmedPickup === '' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { ok: false, reason: 'notfound' };
  }

  if (!hasRoutingProvider()) {
    return { ok: false, reason: 'unconfigured' };
  }

  const profile = await activeTruckProfile(supabase, user.id);
  const result = await lookupMilesFromCoords(lat, lng, trimmedPickup, profile);
  if (!result) {
    return { ok: false, reason: 'unavailable' };
  }

  return { ok: true, miles: result.miles, source: result.source };
}
