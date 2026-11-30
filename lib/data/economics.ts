import type { SupabaseClient } from '@supabase/supabase-js';
import type { TruckEconomicsRow } from '@/lib/db/types';
import type { FixedMonthlyCosts } from '@/lib/economics';

/** Typed patch for truck_economics — every field optional, camelCase to match the brain's TruckEconomics shape. */
export interface EconomicsPatch {
  fixedMonthlyCosts?: FixedMonthlyCosts;
  avgMpg?: number;
  fuelPrice?: number;
  reserveRateCpm?: number;
  estMonthlyMiles?: number;
  greenMinNetPerMile?: number;
  redMaxNetPerMile?: number;
}

/** Update a truck_economics row by id. Only the fields present on `patch` are written; updated_at is always bumped. */
export async function updateEconomics(
  supabase: SupabaseClient,
  economicsId: string,
  patch: EconomicsPatch,
): Promise<TruckEconomicsRow> {
  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if (patch.fixedMonthlyCosts !== undefined) payload.fixed_monthly_costs = patch.fixedMonthlyCosts;
  if (patch.avgMpg !== undefined) payload.avg_mpg = patch.avgMpg;
  if (patch.fuelPrice !== undefined) payload.fuel_price = patch.fuelPrice;
  if (patch.reserveRateCpm !== undefined) payload.reserve_rate_cpm = patch.reserveRateCpm;
  if (patch.estMonthlyMiles !== undefined) payload.est_monthly_miles = patch.estMonthlyMiles;
  if (patch.greenMinNetPerMile !== undefined) payload.green_min_net_per_mile = patch.greenMinNetPerMile;
  if (patch.redMaxNetPerMile !== undefined) payload.red_max_net_per_mile = patch.redMaxNetPerMile;

  const { data, error } = await supabase
    .from('truck_economics')
    .update(payload)
    .eq('id', economicsId)
    .select('*')
    .single();

  if (error) {
    throw new Error(`updateEconomics: failed to update truck_economics ${economicsId} — ${error.message}`);
  }

  return data as TruckEconomicsRow;
}
