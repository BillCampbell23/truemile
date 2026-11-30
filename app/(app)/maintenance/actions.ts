'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { insertMaintenance, type InsertMaintenanceRow } from '@/lib/data/maintenance';
import { isValidMaintenanceInput, isValidOdometer } from './validation';

/** Payload the Repair Log form submits — every numeric field pre-parsed by the client, re-validated server-side below. */
export interface LogRepairPayload {
  truckId: string;
  item: string;
  cost: number;
  /** YYYY-MM-DD, from `<input type="date">`. */
  date: string;
  odometer?: number;
  paidFromReserve: boolean;
  nextDue?: string;
  note?: string;
}

export type LogRepairResult = { ok: true } | { ok: false; error: string };

/**
 * Persists a repair/maintenance entry from the Maintenance screen. Re-validates
 * every guard the client already applied (never trust the client) — item
 * non-empty, cost a finite non-negative number, date a valid calendar date —
 * then writes via `insertMaintenance` and revalidates every page that reads
 * the reserve balance or maintenance history (the reserve is recomputed live
 * from these rows, never stored, so a fresh fetch is all that's needed).
 */
export async function logRepair(payload: LogRepairPayload): Promise<LogRepairResult> {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false, error: 'You must be signed in to log a repair.' };
  }

  if (!payload.truckId) {
    return { ok: false, error: 'Missing truck.' };
  }
  if (!isValidMaintenanceInput(payload.item, payload.cost, payload.date)) {
    return { ok: false, error: 'Enter an item, a valid non-negative cost, and a valid date.' };
  }
  if (!isValidOdometer(payload.odometer)) {
    return { ok: false, error: 'Odometer must be a valid non-negative number.' };
  }

  const row: InsertMaintenanceRow = {
    user_id: user.id,
    truck_id: payload.truckId,
    item: payload.item.trim(),
    cost: payload.cost,
    date: payload.date,
    odometer: payload.odometer ?? null,
    paid_from_reserve: payload.paidFromReserve,
    next_due: payload.nextDue?.trim() ? payload.nextDue.trim() : null,
    note: payload.note?.trim() ? payload.note.trim() : null,
  };

  try {
    await insertMaintenance(supabase, row);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to log repair.' };
  }

  revalidatePath('/');
  revalidatePath('/maintenance');

  return { ok: true };
}
