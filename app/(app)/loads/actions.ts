'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { completeLoadWithActuals, setLoadStatus, type CompleteLoadActuals } from '@/lib/data/loads';
import type { LoadStatus } from '@/lib/economics';

export type ChangeStatusResult = { ok: true } | { ok: false; error: string };

/** The only transitions this action may perform — 'completed' is markCompleted-only (see below). */
const CHANGEABLE_STATUSES: readonly LoadStatus[] = ['accepted', 'passed'];

function isChangeableStatus(status: LoadStatus): status is 'accepted' | 'passed' {
  return (CHANGEABLE_STATUSES as readonly string[]).includes(status);
}

/**
 * Transition a load to 'accepted' or 'passed' (quoted -> accept/pass,
 * accepted -> pass). 'completed' is deliberately rejected here even if a
 * tampered client sends it — that transition only happens through
 * `markCompleted`, which also captures actuals. RLS scopes the underlying
 * update to rows the signed-in user owns, so a load id for another user's
 * truck simply matches zero rows.
 */
export async function changeStatus(loadId: string, status: LoadStatus): Promise<ChangeStatusResult> {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false, error: 'You must be signed in to update a load.' };
  }

  if (!isChangeableStatus(status)) {
    return {
      ok: false,
      error: "Status must be 'accepted' or 'passed' — completed loads are recorded via Mark Completed.",
    };
  }

  try {
    await setLoadStatus(supabase, loadId, status);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to update load.' };
  }

  revalidatePath('/');
  revalidatePath('/loads');

  return { ok: true };
}

/** Actuals from the Mark Completed form — each field is independently optional. */
export interface MarkCompletedActuals {
  actualRate?: number;
  actualLoadedMiles?: number;
  actualDeadheadMiles?: number;
}

export type MarkCompletedResult = { ok: true } | { ok: false; error: string };

/** Mirrors the check-a-load guard (lib/data/loads / DB check constraints): rate >= 0, loadedMiles > 0, deadheadMiles >= 0 — only applied to fields actually provided. */
function isValidActuals(actuals: MarkCompletedActuals): boolean {
  if (actuals.actualRate !== undefined && !(Number.isFinite(actuals.actualRate) && actuals.actualRate >= 0)) {
    return false;
  }
  if (
    actuals.actualLoadedMiles !== undefined &&
    !(Number.isFinite(actuals.actualLoadedMiles) && actuals.actualLoadedMiles > 0)
  ) {
    return false;
  }
  if (
    actuals.actualDeadheadMiles !== undefined &&
    !(Number.isFinite(actuals.actualDeadheadMiles) && actuals.actualDeadheadMiles >= 0)
  ) {
    return false;
  }
  return true;
}

/**
 * Mark a load completed, with optional actuals. This is the ONLY path to
 * 'completed' — `changeStatus` explicitly rejects it. Revalidates '/maintenance'
 * too since the reserve balance shown there is derived from completed loads.
 */
export async function markCompleted(
  loadId: string,
  actuals: MarkCompletedActuals = {},
): Promise<MarkCompletedResult> {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false, error: 'You must be signed in to complete a load.' };
  }

  if (!isValidActuals(actuals)) {
    return {
      ok: false,
      error: 'Actuals must be valid non-negative numbers (loaded miles must be greater than 0).',
    };
  }

  const payload: CompleteLoadActuals = {};
  if (actuals.actualRate !== undefined) payload.actualRate = actuals.actualRate;
  if (actuals.actualLoadedMiles !== undefined) payload.actualLoadedMiles = actuals.actualLoadedMiles;
  if (actuals.actualDeadheadMiles !== undefined) payload.actualDeadheadMiles = actuals.actualDeadheadMiles;

  try {
    await completeLoadWithActuals(supabase, loadId, payload);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to complete load.' };
  }

  revalidatePath('/');
  revalidatePath('/loads');
  revalidatePath('/maintenance');

  return { ok: true };
}
