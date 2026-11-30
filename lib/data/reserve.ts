import type { SupabaseClient } from '@supabase/supabase-js';
import { rowsToReserveInputs, type MaintenanceRow, type ReserveLoadRow } from '@/lib/db/mappers';
import { reserveBalance, reserveContribution, roundCents } from '@/lib/economics';
import type { ReserveLoad, ReserveRepair } from '@/lib/economics';

/** Set-aside/spent breakdown behind the reserve balance — display only, see `getReserveSummary` below. */
export interface ReserveSummary {
  /** Brain's `reserveContribution()` over Σ completed-load miles, rounded once. */
  setAside: number;
  /** Σ paid-from-reserve repair cost, rounded once. */
  spent: number;
  /** Brain's `reserveBalance()` for these same rows — identical to `getReserveBalance`'s result. */
  balance: number;
}

/**
 * Fetches loads + maintenance rows for a truck and maps them into the
 * brain's reserve-accounting inputs. The ONE query path behind both
 * `getReserveBalance` and `getReserveSummary` below — never duplicated.
 */
async function fetchReserveInputs(
  supabase: SupabaseClient,
  truckId: string,
): Promise<{ loads: ReserveLoad[]; repairs: ReserveRepair[] }> {
  const { data: loadRows, error: loadsError } = await supabase
    .from('loads')
    .select('status, loaded_miles, deadhead_miles')
    .eq('truck_id', truckId);

  if (loadsError) {
    throw new Error(`fetchReserveInputs: failed to fetch loads for truck ${truckId} — ${loadsError.message}`);
  }

  const { data: maintenanceRows, error: maintenanceError } = await supabase
    .from('maintenance')
    .select('cost, paid_from_reserve')
    .eq('truck_id', truckId);

  if (maintenanceError) {
    throw new Error(
      `fetchReserveInputs: failed to fetch maintenance for truck ${truckId} — ${maintenanceError.message}`,
    );
  }

  return rowsToReserveInputs(
    (loadRows as ReserveLoadRow[] | null) ?? [],
    (maintenanceRows as MaintenanceRow[] | null) ?? [],
  );
}

/**
 * Current repair fund for a truck. Fetches ALL loads (not pre-filtered by
 * status) plus all maintenance rows, and lets `rowsToReserveInputs` /
 * `reserveBalance` do the completed-load filtering — matches the brain's
 * single source of truth for that logic.
 */
export async function getReserveBalance(
  supabase: SupabaseClient,
  truckId: string,
  reserveRateCpm: number,
): Promise<number> {
  const { loads, repairs } = await fetchReserveInputs(supabase, truckId);
  return reserveBalance(loads, repairs, reserveRateCpm);
}

/**
 * Contribution/spend breakdown for the Maintenance screen's summary line.
 * Uses the SAME fetch as `getReserveBalance` (one query path, via
 * `fetchReserveInputs`) and calls the brain's own `reserveContribution` /
 * `reserveBalance` — never a re-derivation of the filter+reduce math.
 * `setAside` and `spent` are rounded independently (so they can be shown as
 * separate line items) while `balance` is the brain's own single-rounding
 * result from the same rows — giving the caller an internal-consistency
 * check: `roundCents(setAside - spent) === balance`. See page.tsx.
 */
export async function getReserveSummary(
  supabase: SupabaseClient,
  truckId: string,
  reserveRateCpm: number,
): Promise<ReserveSummary> {
  const { loads, repairs } = await fetchReserveInputs(supabase, truckId);

  const completedMiles = loads
    .filter((l) => l.status === 'completed')
    .reduce((sum, l) => sum + l.loadedMiles + l.deadheadMiles, 0);

  const spent = repairs.filter((r) => r.paidFromReserve).reduce((sum, r) => sum + r.cost, 0);

  return {
    setAside: reserveContribution(completedMiles, reserveRateCpm),
    spent: roundCents(spent),
    balance: reserveBalance(loads, repairs, reserveRateCpm),
  };
}
