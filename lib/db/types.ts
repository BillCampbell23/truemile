/**
 * Canonical DB row shapes — the single source of truth for the six tables in
 * `supabase/migrations/20260711000001_init.sql` (profiles, trucks,
 * truck_economics, loads, expenses, maintenance).
 *
 * Snake_case columns, matching Postgres exactly. Numeric columns are typed
 * `number | string` because PostgREST may serialize Postgres `numeric` as a
 * string over JSON. Nullable columns are `T | null`; columns with a DB
 * default (but `not null`) are still required here since a fetched row
 * always has a value once it exists.
 *
 * `lib/db/mappers.ts` derives its narrower, function-scoped row types from
 * these via `Pick`/`Partial` rather than duplicating field lists — this file
 * is the only place table shapes are hand-written.
 */

/** public.profiles row. */
export interface ProfileRow {
  id: string;
  name: string | null;
  /** check (role in ('owner_operator', 'dispatcher')) */
  role: 'owner_operator' | 'dispatcher';
  created_at: string;
}

/** public.trucks row. */
export interface TruckRow {
  id: string;
  user_id: string;
  unit_name: string;
  active: boolean;
  created_at: string;
  /**
   * Truck profile (migration 20260722000001) — feeds truck-legal routing.
   * Stored in driver units (in / lb / ft) and converted to HERE's metric
   * params at the integration boundary. Typed optional and numeric-or-string
   * because Postgres hands `numeric` back as a string, and a row read before
   * the migration has none of these columns at all; `toTruckProfile` in
   * lib/integrations/truckProfile.ts coerces both cases.
   */
  height_in?: number | string;
  gross_weight_lb?: number | string;
  length_ft?: number | string;
  axle_count?: number | string;
  hazmat?: string;
}

/** public.truck_economics row. */
export interface TruckEconomicsRow {
  id: string;
  user_id: string;
  truck_id: string;
  /** jsonb: {truckNote, insurance, permits, subscriptions, other?} */
  fixed_monthly_costs: unknown;
  avg_mpg: number | string;
  fuel_price: number | string;
  reserve_rate_cpm: number | string;
  est_monthly_miles: number | string;
  green_min_net_per_mile: number | string;
  red_max_net_per_mile: number | string;
  updated_at: string;
}

/** public.loads row. */
export interface LoadRow {
  id: string;
  user_id: string;
  truck_id: string;
  broker: string | null;
  origin: string | null;
  destination: string | null;
  rate: number | string;
  loaded_miles: number | string;
  deadhead_miles: number | string;
  tolls: number | string;
  /** check (status in ('quoted', 'accepted', 'completed', 'passed')) */
  status: string;
  /** check (verdict in ('green', 'yellow', 'red')) */
  verdict: string | null;
  net_profit: number | string | null;
  net_per_total_mile: number | string | null;
  cpm_snapshot: unknown;
  actual_rate: number | string | null;
  actual_loaded_miles: number | string | null;
  actual_deadhead_miles: number | string | null;
  completed_at: string | null;
  created_at: string;
}

/** public.expenses row (schema-only this phase — no mapper yet). */
export interface ExpenseRow {
  id: string;
  user_id: string;
  truck_id: string;
  load_id: string | null;
  category: string;
  amount: number | string;
  date: string;
  odometer: number | string | null;
  note: string | null;
  created_at: string;
}

/** public.maintenance row. */
export interface MaintenanceRow {
  id: string;
  user_id: string;
  truck_id: string;
  item: string;
  cost: number | string;
  date: string;
  odometer: number | string | null;
  paid_from_reserve: boolean;
  next_due: string | null;
  note: string | null;
  created_at: string;
}
