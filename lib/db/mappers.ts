import type {
  FixedMonthlyCosts,
  LoadInput,
  LoadStatus,
  ReserveLoad,
  ReserveRepair,
  TruckEconomics,
} from '@/lib/economics';
import type {
  LoadRow as LoadTableRow,
  MaintenanceRow as MaintenanceTableRow,
  TruckEconomicsRow as TruckEconomicsTableRow,
} from '@/lib/db/types';

/**
 * Function-scoped DB row shapes, derived from the canonical table rows in
 * `lib/db/types.ts` via `Pick`/`Partial` (never duplicated field-by-field)
 * so the two files can't drift out of sync.
 */

/** supabase.truck_economics row, economics-input-relevant columns only. */
export type TruckEconomicsRow = Pick<
  TruckEconomicsTableRow,
  'fixed_monthly_costs' | 'avg_mpg' | 'fuel_price' | 'reserve_rate_cpm' | 'est_monthly_miles'
>;

/**
 * supabase.loads row, load-input-relevant columns only. `tolls` is not
 * nullable at the DB level (`numeric not null default 0`), but this mapper's
 * input is defensively nullable/optional since callers may construct rows by
 * hand (e.g. tests, partial upserts) — hence the explicit override below
 * rather than inheriting the canonical `LoadTableRow['tolls']` as-is.
 */
export type LoadRow = Omit<Pick<LoadTableRow, 'rate' | 'loaded_miles' | 'deadhead_miles' | 'tolls'>, 'tolls'> & {
  tolls?: LoadTableRow['tolls'] | null;
};

/** supabase.loads row, reserve-accounting-relevant columns only. */
export type ReserveLoadRow = Pick<LoadTableRow, 'status' | 'loaded_miles' | 'deadhead_miles'>;

/** supabase.maintenance row, reserve-accounting-relevant columns only. */
export type MaintenanceRow = Pick<MaintenanceTableRow, 'cost' | 'paid_from_reserve'>;

const REQUIRED_FIXED_COST_KEYS = ['truckNote', 'insurance', 'permits', 'subscriptions'] as const;

const LOAD_STATUSES: readonly LoadStatus[] = ['quoted', 'accepted', 'completed', 'passed'];

/** Coerce a possibly-stringified numeric value, throwing a descriptive error if it isn't finite. */
function coerceNumber(value: unknown, fieldName: string): number {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    throw new Error(`${fieldName} must be a finite number, got ${JSON.stringify(value)}`);
  }
  return n;
}

function parseFixedMonthlyCosts(raw: unknown): FixedMonthlyCosts {
  if (raw === null || typeof raw !== 'object') {
    throw new Error(`fixed_monthly_costs must be an object, got ${JSON.stringify(raw)}`);
  }

  const obj = raw as Record<string, unknown>;

  for (const key of REQUIRED_FIXED_COST_KEYS) {
    if (!(key in obj)) {
      throw new Error(`fixed_monthly_costs is missing required key "${key}"`);
    }
  }

  const parsed: FixedMonthlyCosts = {
    truckNote: coerceNumber(obj.truckNote, 'fixed_monthly_costs.truckNote'),
    insurance: coerceNumber(obj.insurance, 'fixed_monthly_costs.insurance'),
    permits: coerceNumber(obj.permits, 'fixed_monthly_costs.permits'),
    subscriptions: coerceNumber(obj.subscriptions, 'fixed_monthly_costs.subscriptions'),
  };

  if (obj.other !== undefined) {
    parsed.other = coerceNumber(obj.other, 'fixed_monthly_costs.other');
  }

  return parsed;
}

/** Map a truck_economics DB row into the brain's TruckEconomics input. */
export function economicsRowToTruckEconomics(row: TruckEconomicsRow): TruckEconomics {
  return {
    fixedMonthlyCosts: parseFixedMonthlyCosts(row.fixed_monthly_costs),
    avgMpg: coerceNumber(row.avg_mpg, 'avg_mpg'),
    fuelPrice: coerceNumber(row.fuel_price, 'fuel_price'),
    reserveRateCpm: coerceNumber(row.reserve_rate_cpm, 'reserve_rate_cpm'),
    estMonthlyMiles: coerceNumber(row.est_monthly_miles, 'est_monthly_miles'),
  };
}

/** Validate a raw status string against the LoadStatus union, throwing a descriptive error otherwise. */
function coerceLoadStatus(value: unknown, fieldName: string): LoadStatus {
  if (typeof value === 'string' && (LOAD_STATUSES as readonly string[]).includes(value)) {
    return value as LoadStatus;
  }
  throw new Error(`${fieldName} must be one of ${LOAD_STATUSES.join(', ')}, got ${JSON.stringify(value)}`);
}

/** Map a loads DB row into the brain's LoadInput. tolls defaults to 0 when null/absent. */
export function loadRowToLoadInput(row: LoadRow): LoadInput {
  return {
    rate: coerceNumber(row.rate, 'rate'),
    loadedMiles: coerceNumber(row.loaded_miles, 'loaded_miles'),
    deadheadMiles: coerceNumber(row.deadhead_miles, 'deadhead_miles'),
    tolls: row.tolls === null || row.tolls === undefined ? 0 : coerceNumber(row.tolls, 'tolls'),
  };
}

/** Map loads + maintenance DB rows into the brain's reserve-accounting inputs. */
export function rowsToReserveInputs(
  loadRows: ReserveLoadRow[],
  maintenanceRows: MaintenanceRow[],
): { loads: ReserveLoad[]; repairs: ReserveRepair[] } {
  const loads: ReserveLoad[] = loadRows.map((row) => ({
    status: coerceLoadStatus(row.status, 'status'),
    loadedMiles: coerceNumber(row.loaded_miles, 'loaded_miles'),
    deadheadMiles: coerceNumber(row.deadhead_miles, 'deadhead_miles'),
  }));

  const repairs: ReserveRepair[] = maintenanceRows.map((row) => ({
    cost: coerceNumber(row.cost, 'cost'),
    paidFromReserve: row.paid_from_reserve,
  }));

  return { loads, repairs };
}
