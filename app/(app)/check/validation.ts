import type { LoadStatus } from '@/lib/economics';
import type { SaveLoadStatus } from '@/lib/offline/loadQueue';

/**
 * The single guard shared by the client (gates when the brain is called —
 * it throws on invalid input) and the server action (never trust the
 * client). Mirrors the DB check constraints in
 * supabase/migrations/20260711000001_init.sql exactly: rate >= 0,
 * loaded_miles > 0, deadhead_miles >= 0.
 */
export function isValidLoadInput(rate: number, loadedMiles: number, deadheadMiles: number): boolean {
  return (
    Number.isFinite(rate) &&
    rate >= 0 &&
    Number.isFinite(loadedMiles) &&
    loadedMiles > 0 &&
    Number.isFinite(deadheadMiles) &&
    deadheadMiles >= 0
  );
}

/** Tolls are optional but, once entered, must be a finite non-negative number. */
export function isValidTolls(tolls: number): boolean {
  return Number.isFinite(tolls) && tolls >= 0;
}

/** The three statuses this screen may save — 'completed' is a Loads-list-only transition, never from here. */
export const SAVE_STATUSES: readonly SaveLoadStatus[] = ['passed', 'quoted', 'accepted'];

export function isValidSaveStatus(status: string): status is SaveLoadStatus {
  return (SAVE_STATUSES as readonly string[]).includes(status);
}

/** True if `status` is any load status EXCEPT the ones this screen may save — used only to make the exclusion explicit in tests/reviews. */
export function isDisallowedFromCheckScreen(status: LoadStatus): boolean {
  return status === 'completed';
}
