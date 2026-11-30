import { describe, expect, test } from 'vitest';
import {
  hasEconomicsFormErrors,
  hasTruckProfileErrors,
  validateEconomicsForm,
  validateTruckName,
  validateTruckProfile,
  type EconomicsFormValues,
  type TruckProfileFormValues,
} from './validation';

/** A standard 5-axle 53' dry van at the federal gross limit. */
const VALID_PROFILE: TruckProfileFormValues = {
  heightIn: 162,
  grossWeightLb: 80000,
  lengthFt: 53,
  axleCount: 5,
};

const VALID: EconomicsFormValues = {
  fixedMonthlyCosts: { truckNote: 2400, insurance: 1100, permits: 150, subscriptions: 150 },
  avgMpg: 6.5,
  fuelPrice: 3.9,
  estMonthlyMiles: 9000,
  reserveRateCpm: 0.15,
  greenMinNetPerMile: 1.27,
  redMaxNetPerMile: 0.6,
};

describe('validateEconomicsForm', () => {
  test('valid realistic values produce no errors', () => {
    const errors = validateEconomicsForm(VALID);
    expect(errors).toEqual({});
    expect(hasEconomicsFormErrors(errors)).toBe(false);
  });

  test('an optional positive "other" fixed cost is still valid', () => {
    const errors = validateEconomicsForm({
      ...VALID,
      fixedMonthlyCosts: { ...VALID.fixedMonthlyCosts, other: 75 },
    });
    expect(hasEconomicsFormErrors(errors)).toBe(false);
  });

  test('flags avgMpg <= 0', () => {
    expect(validateEconomicsForm({ ...VALID, avgMpg: 0 }).avgMpg).toBeDefined();
    expect(validateEconomicsForm({ ...VALID, avgMpg: -1 }).avgMpg).toBeDefined();
  });

  test('flags estMonthlyMiles <= 0', () => {
    expect(validateEconomicsForm({ ...VALID, estMonthlyMiles: 0 }).estMonthlyMiles).toBeDefined();
  });

  test('flags NaN (blank field) on a required numeric field', () => {
    expect(validateEconomicsForm({ ...VALID, avgMpg: NaN }).avgMpg).toBeDefined();
  });

  test('flags negative fuelPrice and reserveRateCpm', () => {
    expect(validateEconomicsForm({ ...VALID, fuelPrice: -0.01 }).fuelPrice).toBeDefined();
    expect(validateEconomicsForm({ ...VALID, reserveRateCpm: -0.01 }).reserveRateCpm).toBeDefined();
  });

  test('flags negative fixed-cost components, including optional other', () => {
    expect(
      validateEconomicsForm({
        ...VALID,
        fixedMonthlyCosts: { ...VALID.fixedMonthlyCosts, truckNote: -1 },
      }).truckNote,
    ).toBeDefined();
    expect(
      validateEconomicsForm({
        ...VALID,
        fixedMonthlyCosts: { ...VALID.fixedMonthlyCosts, other: -1 },
      }).other,
    ).toBeDefined();
  });

  test('does not flag "other" when omitted', () => {
    expect(validateEconomicsForm(VALID).other).toBeUndefined();
  });

  test('green threshold must be strictly greater than red — equal is rejected', () => {
    const errors = validateEconomicsForm({ ...VALID, greenMinNetPerMile: 0.6, redMaxNetPerMile: 0.6 });
    expect(errors.general).toBeDefined();
  });

  test('green threshold must be strictly greater than red — inverted is rejected', () => {
    const errors = validateEconomicsForm({ ...VALID, greenMinNetPerMile: 0.5, redMaxNetPerMile: 0.6 });
    expect(errors.general).toBeDefined();
  });
});

describe('validateTruckName', () => {
  test('flags a blank name', () => {
    expect(validateTruckName('')).toBeDefined();
  });

  test('flags a whitespace-only name', () => {
    expect(validateTruckName('   ')).toBeDefined();
  });

  test('flags a name over 40 characters', () => {
    expect(validateTruckName('a'.repeat(41))).toBeDefined();
  });

  test('accepts a name exactly 40 characters', () => {
    expect(validateTruckName('a'.repeat(40))).toBeUndefined();
  });

  test('accepts a normal name', () => {
    expect(validateTruckName('Big Rig')).toBeUndefined();
  });
});

describe('validateTruckProfile', () => {
  test('a standard rig produces no errors', () => {
    const errors = validateTruckProfile(VALID_PROFILE);
    expect(errors).toEqual({});
    expect(hasTruckProfileErrors(errors)).toBe(false);
  });

  test('accepts the exact upper bounds the DB CHECK constraints allow', () => {
    expect(
      validateTruckProfile({ heightIn: 200, grossWeightLb: 200000, lengthFt: 100, axleCount: 12 }),
    ).toEqual({});
  });

  test('rejects one past each upper bound', () => {
    expect(validateTruckProfile({ ...VALID_PROFILE, heightIn: 201 }).heightIn).toBeDefined();
    expect(validateTruckProfile({ ...VALID_PROFILE, grossWeightLb: 200001 }).grossWeightLb).toBeDefined();
    expect(validateTruckProfile({ ...VALID_PROFILE, lengthFt: 101 }).lengthFt).toBeDefined();
    expect(validateTruckProfile({ ...VALID_PROFILE, axleCount: 13 }).axleCount).toBeDefined();
  });

  test('rejects zero and negative dimensions', () => {
    expect(validateTruckProfile({ ...VALID_PROFILE, heightIn: 0 }).heightIn).toBeDefined();
    expect(validateTruckProfile({ ...VALID_PROFILE, grossWeightLb: -1 }).grossWeightLb).toBeDefined();
    expect(validateTruckProfile({ ...VALID_PROFILE, lengthFt: 0 }).lengthFt).toBeDefined();
  });

  test('rejects fewer than 2 axles', () => {
    expect(validateTruckProfile({ ...VALID_PROFILE, axleCount: 1 }).axleCount).toBeDefined();
  });

  test('rejects a fractional axle count', () => {
    expect(validateTruckProfile({ ...VALID_PROFILE, axleCount: 5.5 }).axleCount).toBeDefined();
  });

  test('rejects NaN from an empty input rather than passing it to the router', () => {
    const errors = validateTruckProfile({
      heightIn: Number.NaN,
      grossWeightLb: Number.NaN,
      lengthFt: Number.NaN,
      axleCount: Number.NaN,
    });
    expect(hasTruckProfileErrors(errors)).toBe(true);
    expect(Object.keys(errors)).toHaveLength(4);
  });

  test('allows a fractional height — a standard trailer is 162, but 162.5 is legitimate', () => {
    expect(validateTruckProfile({ ...VALID_PROFILE, heightIn: 162.5 })).toEqual({});
  });
});
