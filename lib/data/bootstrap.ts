import type { SupabaseClient } from '@supabase/supabase-js';
import type { TruckRow } from '@/lib/db/types';
import { trueCostPerMile, type VerdictThresholds } from '@/lib/economics';
import { SEED_ECONOMICS, SEED_FIXED_COSTS, SEED_GROSS_HEURISTICS, SEED_TRUCK_NAME } from '@/lib/seed/defaults';
import { grossToNetThreshold } from '@/lib/thresholds/thresholds';
import { getActiveTruck, getActiveTruckWithEconomics, type ActiveTruckWithEconomics } from '@/lib/data/trucks';

/** Postgres unique_violation SQLSTATE — used to detect the concurrent-bootstrap race on truck_economics.truck_id. */
const UNIQUE_VIOLATION = '23505';

/**
 * The post-seed re-fetch can transiently return null right after the inserts
 * commit — Supabase's connection pooler doesn't guarantee the follow-up SELECT
 * lands on a node that has seen the just-written rows (read-after-write lag,
 * seen once on a real first login). Retry the re-fetch a few times with a short
 * backoff so a legitimate first-time user never hits the bootstrap error card.
 */
const REFETCH_MAX_ATTEMPTS = 4;
const REFETCH_DELAY_MS = 150;

async function refetchWithRetry(
  supabase: SupabaseClient,
  userId: string,
): Promise<ActiveTruckWithEconomics | null> {
  for (let attempt = 0; attempt < REFETCH_MAX_ATTEMPTS; attempt++) {
    const result = await getActiveTruckWithEconomics(supabase, userId);
    if (result) return result;
    if (attempt < REFETCH_MAX_ATTEMPTS - 1) {
      await new Promise((resolve) => setTimeout(resolve, REFETCH_DELAY_MS));
    }
  }
  return null;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Pure helper: the operator's seed thresholds, translated from gross $/loaded-mile
 * heuristics into the brain's net $/total-mile verdict thresholds, rounded to 2dp.
 * No I/O — safe to unit test directly without a DB.
 */
export function computeSeedThresholds(): VerdictThresholds {
  const { totalCpm } = trueCostPerMile({
    fixedMonthlyCosts: SEED_FIXED_COSTS,
    ...SEED_ECONOMICS,
  });

  return {
    greenMinNetPerMile: round2(grossToNetThreshold(SEED_GROSS_HEURISTICS.goodPerMile, totalCpm)),
    redMaxNetPerMile: round2(grossToNetThreshold(SEED_GROSS_HEURISTICS.walkAwayPerMile, totalCpm)),
  };
}

/**
 * Idempotent bootstrap: if the user already has an active truck with
 * economics, return it unchanged. Otherwise seed the operator's defaults — a
 * truck (if one doesn't already exist) plus a truck_economics row with
 * translated verdict thresholds.
 *
 * Handles the concurrent-bootstrap race: truck_economics.truck_id is unique,
 * so if a parallel call already inserted it, this re-fetches instead of
 * failing.
 */
export async function ensureBootstrap(supabase: SupabaseClient, userId: string): Promise<ActiveTruckWithEconomics> {
  const existing = await getActiveTruckWithEconomics(supabase, userId);
  if (existing) return existing;

  // The truck may already exist without economics (partial prior run) — reuse it rather than duplicate.
  let truck: TruckRow | null = await getActiveTruck(supabase, userId);

  if (!truck) {
    const { data: insertedTruck, error: truckInsertError } = await supabase
      .from('trucks')
      .insert({ user_id: userId, unit_name: SEED_TRUCK_NAME, active: true })
      .select('*')
      .single();

    if (truckInsertError) {
      throw new Error(`ensureBootstrap: failed to create truck for user ${userId} — ${truckInsertError.message}`);
    }
    truck = insertedTruck as TruckRow;
  }

  const thresholds = computeSeedThresholds();

  const { error: economicsInsertError } = await supabase.from('truck_economics').insert({
    user_id: userId,
    truck_id: truck.id,
    fixed_monthly_costs: SEED_FIXED_COSTS,
    avg_mpg: SEED_ECONOMICS.avgMpg,
    fuel_price: SEED_ECONOMICS.fuelPrice,
    reserve_rate_cpm: SEED_ECONOMICS.reserveRateCpm,
    est_monthly_miles: SEED_ECONOMICS.estMonthlyMiles,
    green_min_net_per_mile: thresholds.greenMinNetPerMile,
    red_max_net_per_mile: thresholds.redMaxNetPerMile,
  });

  if (economicsInsertError && economicsInsertError.code !== UNIQUE_VIOLATION) {
    throw new Error(
      `ensureBootstrap: failed to create truck_economics for truck ${truck.id} — ${economicsInsertError.message}`,
    );
  }
  // On UNIQUE_VIOLATION a concurrent call already created it — fall through to the re-fetch below.

  const result = await refetchWithRetry(supabase, userId);
  if (!result) {
    throw new Error(
      `ensureBootstrap: post-seed re-fetch found no truck/economics for user ${userId} — unexpected state`,
    );
  }
  return result;
}
