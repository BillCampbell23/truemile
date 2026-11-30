import type { SupabaseClient } from '@supabase/supabase-js';
import type { MaintenanceRow } from '@/lib/db/types';

/** List a truck's maintenance records, newest first (matches the maintenance_user_truck_date_idx index). */
export async function listMaintenance(supabase: SupabaseClient, truckId: string): Promise<MaintenanceRow[]> {
  const { data, error } = await supabase
    .from('maintenance')
    .select('*')
    .eq('truck_id', truckId)
    .order('date', { ascending: false });

  if (error) {
    throw new Error(`listMaintenance: failed to fetch maintenance for truck ${truckId} — ${error.message}`);
  }

  return (data as MaintenanceRow[] | null) ?? [];
}

/** Fields required to insert a maintenance record; date/odometer/paid_from_reserve/next_due/note fall back to DB defaults. */
export type InsertMaintenanceRow = Pick<MaintenanceRow, 'user_id' | 'truck_id' | 'item' | 'cost'> &
  Partial<Pick<MaintenanceRow, 'date' | 'odometer' | 'paid_from_reserve' | 'next_due' | 'note'>>;

export async function insertMaintenance(
  supabase: SupabaseClient,
  row: InsertMaintenanceRow,
): Promise<MaintenanceRow> {
  const { data, error } = await supabase.from('maintenance').insert(row).select('*').single();

  if (error) {
    throw new Error(`insertMaintenance: failed to insert maintenance — ${error.message}`);
  }

  return data as MaintenanceRow;
}
