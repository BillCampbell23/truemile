import type { SupabaseClient } from '@supabase/supabase-js';
import type { LoadRow } from '@/lib/db/types';
import type { LoadStatus } from '@/lib/economics';

export interface ListLoadsOptions {
  /** Filter to a single status (e.g. only 'quoted' loads for the decision queue). */
  status?: LoadStatus;
  limit?: number;
}

/** List a truck's loads, newest first (matches the loads_user_truck_status_created_idx index). */
export async function listLoads(
  supabase: SupabaseClient,
  truckId: string,
  opts: ListLoadsOptions = {},
): Promise<LoadRow[]> {
  let query = supabase.from('loads').select('*').eq('truck_id', truckId).order('created_at', { ascending: false });

  if (opts.status) query = query.eq('status', opts.status);
  if (opts.limit) query = query.limit(opts.limit);

  const { data, error } = await query;

  if (error) {
    throw new Error(`listLoads: failed to fetch loads for truck ${truckId} — ${error.message}`);
  }

  return (data as LoadRow[] | null) ?? [];
}

/** Fields required to insert a load; everything else (verdict snapshot, actuals, etc.) is optional. */
export type InsertLoadRow = Pick<LoadRow, 'user_id' | 'truck_id' | 'rate' | 'loaded_miles' | 'deadhead_miles'> &
  Partial<
    Pick<
      LoadRow,
      | 'broker'
      | 'origin'
      | 'destination'
      | 'tolls'
      | 'status'
      | 'verdict'
      | 'net_profit'
      | 'net_per_total_mile'
      | 'cpm_snapshot'
      | 'actual_rate'
      | 'actual_loaded_miles'
      | 'actual_deadhead_miles'
      | 'completed_at'
    >
  >;

/** Insert a load, including its verdict snapshot fields (verdict, net_profit, net_per_total_mile, cpm_snapshot). */
export async function insertLoad(supabase: SupabaseClient, row: InsertLoadRow): Promise<LoadRow> {
  const { data, error } = await supabase.from('loads').insert(row).select('*').single();

  if (error) {
    throw new Error(`insertLoad: failed to insert load — ${error.message}`);
  }

  return data as LoadRow;
}

/** Move a load to a new status (e.g. 'quoted' -> 'accepted' or 'passed'). */
export async function setLoadStatus(supabase: SupabaseClient, loadId: string, status: LoadStatus): Promise<LoadRow> {
  const { data, error } = await supabase.from('loads').update({ status }).eq('id', loadId).select('*').single();

  if (error) {
    throw new Error(`setLoadStatus: failed to set status on load ${loadId} — ${error.message}`);
  }

  return data as LoadRow;
}

/** Optional actuals recorded when a load is completed — only the provided fields are written. */
export interface CompleteLoadActuals {
  actualRate?: number;
  actualLoadedMiles?: number;
  actualDeadheadMiles?: number;
}

/** Mark a load completed: status='completed', completed_at=now, plus any actuals provided. */
export async function completeLoadWithActuals(
  supabase: SupabaseClient,
  loadId: string,
  actuals: CompleteLoadActuals = {},
): Promise<LoadRow> {
  const status: LoadStatus = 'completed';
  const payload: Record<string, unknown> = {
    status,
    completed_at: new Date().toISOString(),
  };

  if (actuals.actualRate !== undefined) payload.actual_rate = actuals.actualRate;
  if (actuals.actualLoadedMiles !== undefined) payload.actual_loaded_miles = actuals.actualLoadedMiles;
  if (actuals.actualDeadheadMiles !== undefined) payload.actual_deadhead_miles = actuals.actualDeadheadMiles;

  const { data, error } = await supabase.from('loads').update(payload).eq('id', loadId).select('*').single();

  if (error) {
    throw new Error(`completeLoadWithActuals: failed to complete load ${loadId} — ${error.message}`);
  }

  return data as LoadRow;
}
