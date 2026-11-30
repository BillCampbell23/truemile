'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { updateEconomics } from '@/lib/data/economics';
import { updateTruckName, updateTruckProfile } from '@/lib/data/trucks';
import { getCurrentDieselPrice } from '@/lib/integrations/fuelPrice';
import { toHazmat, type TruckProfile } from '@/lib/integrations/truckProfile';
import {
  hasEconomicsFormErrors,
  hasTruckProfileErrors,
  validateEconomicsForm,
  validateTruckName,
  validateTruckProfile,
  type EconomicsFormValues,
} from '@/lib/settings/validation';

/**
 * Signs the current user out and sends them back to /login.
 * `redirect()` throws its own control-flow exception, so it stays outside
 * any try/catch in callers of this action.
 */
export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}

/**
 * Payload the Settings form submits: the parsed economics values + which
 * truck_economics row to write, plus the truck name + which truck row to
 * write it to (Task 18).
 */
export interface SaveEconomicsPayload extends EconomicsFormValues {
  economicsId: string;
  truckId: string;
  truckName: string;
  /** Physical profile driving truck-legal routing (height/weight/length/axles/hazmat). */
  truckProfile: TruckProfile;
}

export type SaveEconomicsResult = { success: true } | { success: false; error: string };

/**
 * Persists the truck-settings form (Task 7, extended in Task 18 to also
 * persist the truck name). Re-validates server-side with the same guards the
 * client uses — never trust the client — then writes via `updateEconomics` +
 * `updateTruckName` and revalidates every page that reads truck economics or
 * the truck name. RLS (`truck_economics_owner_all` / trucks owner policy)
 * scopes the writes to rows the signed-in user actually owns, so a tampered
 * `economicsId`/`truckId` simply matches zero rows rather than leaking
 * another user's data.
 */
export async function saveEconomics(payload: SaveEconomicsPayload): Promise<SaveEconomicsResult> {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { success: false, error: 'You must be signed in to save settings.' };
  }

  const errors = validateEconomicsForm(payload);
  if (hasEconomicsFormErrors(errors)) {
    return { success: false, error: errors.general ?? 'Fix the highlighted fields and try again.' };
  }

  const truckNameError = validateTruckName(payload.truckName);
  if (truckNameError) {
    return { success: false, error: truckNameError };
  }

  const profileErrors = validateTruckProfile(payload.truckProfile);
  if (hasTruckProfileErrors(profileErrors)) {
    return { success: false, error: Object.values(profileErrors)[0] ?? 'Fix the truck profile and try again.' };
  }

  // Narrow hazmat server-side too — the client sends a select value, but a
  // tampered payload must not reach the DB's CHECK constraint (or HERE).
  const truckProfile: TruckProfile = { ...payload.truckProfile, hazmat: toHazmat(payload.truckProfile.hazmat) };

  try {
    await updateEconomics(supabase, payload.economicsId, {
      fixedMonthlyCosts: payload.fixedMonthlyCosts,
      avgMpg: payload.avgMpg,
      fuelPrice: payload.fuelPrice,
      estMonthlyMiles: payload.estMonthlyMiles,
      reserveRateCpm: payload.reserveRateCpm,
      greenMinNetPerMile: payload.greenMinNetPerMile,
      redMaxNetPerMile: payload.redMaxNetPerMile,
    });
    await updateTruckName(supabase, payload.truckId, payload.truckName.trim());
    await updateTruckProfile(supabase, payload.truckId, truckProfile);
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Failed to save settings.' };
  }

  revalidatePath('/');
  revalidatePath('/settings');
  revalidatePath('/check');
  revalidatePath('/loads');
  revalidatePath('/maintenance');

  return { success: true };
}

export type FetchDieselPriceResult =
  | { ok: true; price: number; period: string }
  | { ok: false; reason: 'unconfigured' | 'unavailable' };

/**
 * Task 19 — fetches the current national diesel average from the EIA API so
 * SettingsForm can offer to auto-fill the Fuel price field. Purely a read:
 * never writes to the DB, never touches lib/economics. Quietly reports
 * 'unconfigured' with no EIA_API_KEY and 'unavailable' on any fetch failure
 * so the form can no-op instead of erroring.
 */
export async function fetchDieselPrice(): Promise<FetchDieselPriceResult> {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false, reason: 'unavailable' };
  }

  if (!process.env.EIA_API_KEY) {
    return { ok: false, reason: 'unconfigured' };
  }

  const result = await getCurrentDieselPrice();
  if (!result) {
    return { ok: false, reason: 'unavailable' };
  }

  return { ok: true, price: result.price, period: result.period };
}
