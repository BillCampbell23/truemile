import type { FixedMonthlyCosts } from '@/lib/economics';

/**
 * Shape of the truck-settings form once every field has been parsed to a
 * number (or left `undefined` for the optional `other` fixed cost). Mirrors
 * `TruckEconomics` + `VerdictThresholds` but flattened for form use.
 */
export interface EconomicsFormValues {
  fixedMonthlyCosts: FixedMonthlyCosts;
  avgMpg: number;
  fuelPrice: number;
  estMonthlyMiles: number;
  reserveRateCpm: number;
  greenMinNetPerMile: number;
  redMaxNetPerMile: number;
}

export type EconomicsFormField =
  | 'truckNote'
  | 'insurance'
  | 'permits'
  | 'subscriptions'
  | 'other'
  | 'avgMpg'
  | 'fuelPrice'
  | 'estMonthlyMiles'
  | 'reserveRateCpm'
  | 'greenMinNetPerMile'
  | 'redMaxNetPerMile'
  | 'general';

export type EconomicsFormErrors = Partial<Record<EconomicsFormField, string>>;

/**
 * Client- and server-side validation for the truck-settings form (Task 7).
 * Mirrors the brain's own guards (`avgMpg > 0`, `estMonthlyMiles > 0` — see
 * `lib/economics/cpm.ts`) plus non-negativity on every dollar figure, plus
 * the green > red verdict-threshold sanity check the brief calls out.
 *
 * Used identically on the client (disable Save, inline errors) and inside
 * the `saveEconomics` server action — never trust the client alone.
 */
export function validateEconomicsForm(values: EconomicsFormValues): EconomicsFormErrors {
  const errors: EconomicsFormErrors = {};

  if (!Number.isFinite(values.avgMpg) || values.avgMpg <= 0) {
    errors.avgMpg = 'Enter a number greater than zero.';
  }
  if (!Number.isFinite(values.estMonthlyMiles) || values.estMonthlyMiles <= 0) {
    errors.estMonthlyMiles = 'Enter a number greater than zero.';
  }
  if (!Number.isFinite(values.fuelPrice) || values.fuelPrice < 0) {
    errors.fuelPrice = 'Enter a non-negative number.';
  }
  if (!Number.isFinite(values.reserveRateCpm) || values.reserveRateCpm < 0) {
    errors.reserveRateCpm = 'Enter a non-negative number.';
  }

  const f = values.fixedMonthlyCosts;
  if (!Number.isFinite(f.truckNote) || f.truckNote < 0) errors.truckNote = 'Enter a non-negative number.';
  if (!Number.isFinite(f.insurance) || f.insurance < 0) errors.insurance = 'Enter a non-negative number.';
  if (!Number.isFinite(f.permits) || f.permits < 0) errors.permits = 'Enter a non-negative number.';
  if (!Number.isFinite(f.subscriptions) || f.subscriptions < 0) {
    errors.subscriptions = 'Enter a non-negative number.';
  }
  if (f.other !== undefined && (!Number.isFinite(f.other) || f.other < 0)) {
    errors.other = 'Enter a non-negative number.';
  }

  if (!Number.isFinite(values.greenMinNetPerMile)) errors.greenMinNetPerMile = 'Enter a number.';
  if (!Number.isFinite(values.redMaxNetPerMile)) errors.redMaxNetPerMile = 'Enter a number.';

  if (
    Number.isFinite(values.greenMinNetPerMile) &&
    Number.isFinite(values.redMaxNetPerMile) &&
    !(values.greenMinNetPerMile > values.redMaxNetPerMile)
  ) {
    errors.general = 'Green threshold must be greater than the red threshold.';
  }

  return errors;
}

/** True if `errors` has at least one populated field. */
export function hasEconomicsFormErrors(errors: EconomicsFormErrors): boolean {
  return Object.keys(errors).length > 0;
}

/**
 * Pure validation for the truck-name field (Task 18). Trimmed length must be
 * 1..40 chars — used identically on the client (disable Save) and inside the
 * `saveEconomics` server action before writing.
 */
export function validateTruckName(name: string): string | undefined {
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > 40) {
    return 'Enter a truck name between 1 and 40 characters.';
  }
  return undefined;
}

/** Parsed truck-profile fields, in driver units (inches / pounds / feet). */
export interface TruckProfileFormValues {
  heightIn: number;
  grossWeightLb: number;
  lengthFt: number;
  axleCount: number;
}

export type TruckProfileField = keyof TruckProfileFormValues;
export type TruckProfileErrors = Partial<Record<TruckProfileField, string>>;

/**
 * Pure validation for the truck-profile fields. Bounds match the CHECK
 * constraints in migration 20260722000001 exactly — deliberately generous
 * (oversize and overweight permits are real) but tight enough that a typo
 * can't produce a nonsense route. Used identically on the client (disable
 * Save, inline errors) and inside the `saveEconomics` server action.
 *
 * Hazmat is NOT validated here: the form offers a fixed select and
 * `toHazmat` in lib/integrations/truckProfile.ts narrows anything
 * unrecognized back to 'none', so an out-of-range value can't reach the DB.
 */
export function validateTruckProfile(values: TruckProfileFormValues): TruckProfileErrors {
  const errors: TruckProfileErrors = {};

  if (!Number.isFinite(values.heightIn) || values.heightIn <= 0 || values.heightIn > 200) {
    errors.heightIn = 'Enter a height in inches between 1 and 200.';
  }
  if (!Number.isFinite(values.grossWeightLb) || values.grossWeightLb <= 0 || values.grossWeightLb > 200000) {
    errors.grossWeightLb = 'Enter a gross weight in pounds between 1 and 200,000.';
  }
  if (!Number.isFinite(values.lengthFt) || values.lengthFt <= 0 || values.lengthFt > 100) {
    errors.lengthFt = 'Enter a length in feet between 1 and 100.';
  }
  if (!Number.isInteger(values.axleCount) || values.axleCount < 2 || values.axleCount > 12) {
    errors.axleCount = 'Enter a whole number of axles between 2 and 12.';
  }

  return errors;
}

/** True when `validateTruckProfile` found at least one problem. */
export function hasTruckProfileErrors(errors: TruckProfileErrors): boolean {
  return Object.keys(errors).length > 0;
}
