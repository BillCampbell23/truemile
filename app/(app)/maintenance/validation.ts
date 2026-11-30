/**
 * Shared guard for the Repair Log form (client) and `logRepair` (server) —
 * never trust the client alone. Mirrors the DB check constraint in
 * supabase/migrations/20260711000001_init.sql: cost >= 0. `item` must be
 * non-empty after trim; `date` must parse to a real calendar date.
 */
export function isValidMaintenanceInput(item: string, cost: number, date: string): boolean {
  return item.trim().length > 0 && Number.isFinite(cost) && cost >= 0 && isValidDateString(date);
}

/** True if `value` is a real, Date-parseable calendar date (the form uses `<input type="date">`, which yields YYYY-MM-DD). */
export function isValidDateString(value: string): boolean {
  if (!value) return false;
  const d = new Date(value);
  return !Number.isNaN(d.getTime());
}

/** Odometer is optional but, once entered, must be a finite non-negative number. */
export function isValidOdometer(odometer: number | undefined): boolean {
  return odometer === undefined || (Number.isFinite(odometer) && odometer >= 0);
}
