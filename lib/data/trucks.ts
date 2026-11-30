import type { SupabaseClient } from '@supabase/supabase-js';
import { economicsRowToTruckEconomics } from '@/lib/db/mappers';
import type { TruckEconomicsRow, TruckRow } from '@/lib/db/types';
import type { TruckEconomics, VerdictThresholds } from '@/lib/economics';
import type { TruckProfile } from '@/lib/integrations/truckProfile';

/** Truck + its mapped economics + the raw verdict thresholds, ready for the brain. */
export interface ActiveTruckWithEconomics {
  truck: TruckRow;
  /** truck_economics.id — needed by callers (e.g. Settings) that write back via updateEconomics. */
  economicsId: string;
  economics: TruckEconomics;
  thresholds: VerdictThresholds;
}

/** Coerce a possibly-stringified numeric threshold column, throwing a descriptive error if it isn't finite. */
function coerceThresholdNumber(value: unknown, fieldName: string): number {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    throw new Error(
      `getActiveTruckWithEconomics: ${fieldName} must be a finite number, got ${JSON.stringify(value)}`,
    );
  }
  return n;
}

/** Fetch the user's first active truck, or null if none exists yet. */
export async function getActiveTruck(supabase: SupabaseClient, userId: string): Promise<TruckRow | null> {
  const { data, error } = await supabase
    .from('trucks')
    .select('*')
    .eq('user_id', userId)
    .eq('active', true)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`getActiveTruck: failed to fetch active truck for user ${userId} — ${error.message}`);
  }

  return (data as TruckRow | null) ?? null;
}

/**
 * Fetch the user's first active truck + its truck_economics row.
 * Returns null when there is no active truck, OR the truck exists but has
 * no truck_economics row yet (pre-/partial-bootstrap state) — callers that
 * need to distinguish those two cases should call `getActiveTruck` directly.
 */
export async function getActiveTruckWithEconomics(
  supabase: SupabaseClient,
  userId: string,
): Promise<ActiveTruckWithEconomics | null> {
  const truck = await getActiveTruck(supabase, userId);
  if (!truck) return null;

  const { data: economicsRow, error: econError } = await supabase
    .from('truck_economics')
    .select('*')
    .eq('truck_id', truck.id)
    .maybeSingle();

  if (econError) {
    throw new Error(
      `getActiveTruckWithEconomics: failed to fetch truck_economics for truck ${truck.id} — ${econError.message}`,
    );
  }
  if (!economicsRow) return null;

  const row = economicsRow as TruckEconomicsRow;
  const economics = economicsRowToTruckEconomics(row);
  const thresholds: VerdictThresholds = {
    greenMinNetPerMile: coerceThresholdNumber(row.green_min_net_per_mile, 'green_min_net_per_mile'),
    redMaxNetPerMile: coerceThresholdNumber(row.red_max_net_per_mile, 'red_max_net_per_mile'),
  };

  return { truck, economicsId: row.id, economics, thresholds };
}

/** Update a truck's display name (`trucks.unit_name`). RLS already scopes writes to the owning user. */
export async function updateTruckName(supabase: SupabaseClient, truckId: string, unitName: string): Promise<void> {
  const { error } = await supabase.from('trucks').update({ unit_name: unitName }).eq('id', truckId);

  if (error) {
    throw new Error(`updateTruckName: failed to update truck ${truckId} — ${error.message}`);
  }
}

/**
 * Update a truck's physical profile (height / weight / length / axles /
 * hazmat) — the inputs that make routing truck-legal. Values are stored in
 * driver units exactly as typed; conversion to HERE's metric params happens
 * in lib/integrations/truckProfile.ts, never here. RLS already scopes
 * writes to the owning user, so a tampered truckId matches zero rows.
 */
export async function updateTruckProfile(
  supabase: SupabaseClient,
  truckId: string,
  profile: TruckProfile,
): Promise<void> {
  const { error } = await supabase
    .from('trucks')
    .update({
      height_in: profile.heightIn,
      gross_weight_lb: profile.grossWeightLb,
      length_ft: profile.lengthFt,
      axle_count: profile.axleCount,
      hazmat: profile.hazmat,
    })
    .eq('id', truckId);

  if (error) {
    throw new Error(`updateTruckProfile: failed to update truck ${truckId} — ${error.message}`);
  }
}
