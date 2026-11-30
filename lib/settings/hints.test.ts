import { describe, expect, test } from 'vitest';
import { trueCostPerMile, type TruckEconomics } from '@/lib/economics';
import { grossHintForNetThreshold, safeTotalCpm } from './hints';

/** Same fixture as lib/economics/economics.test.ts — totalCpm ≈ 1.17222. */
const OPERATOR: TruckEconomics = {
  fixedMonthlyCosts: { truckNote: 2400, insurance: 1100, permits: 150, subscriptions: 150 },
  avgMpg: 6.5,
  fuelPrice: 3.9,
  reserveRateCpm: 0.15,
  estMonthlyMiles: 9000,
};

describe('safeTotalCpm', () => {
  test('matches trueCostPerMile for valid inputs', () => {
    expect(safeTotalCpm(OPERATOR)).toBeCloseTo(trueCostPerMile(OPERATOR).totalCpm, 10);
  });

  test('returns null instead of throwing when avgMpg <= 0', () => {
    expect(safeTotalCpm({ ...OPERATOR, avgMpg: 0 })).toBeNull();
    expect(safeTotalCpm({ ...OPERATOR, avgMpg: -1 })).toBeNull();
  });

  test('returns null instead of throwing when estMonthlyMiles <= 0', () => {
    expect(safeTotalCpm({ ...OPERATOR, estMonthlyMiles: 0 })).toBeNull();
  });

  test('returns null on NaN (blank mid-edit field)', () => {
    expect(safeTotalCpm({ ...OPERATOR, avgMpg: NaN })).toBeNull();
  });

  test('returns null on a negative fixed-cost component', () => {
    expect(
      safeTotalCpm({ ...OPERATOR, fixedMonthlyCosts: { ...OPERATOR.fixedMonthlyCosts, truckNote: -1 } }),
    ).toBeNull();
  });

  test('returns null on negative fuelPrice or reserveRateCpm', () => {
    expect(safeTotalCpm({ ...OPERATOR, fuelPrice: -1 })).toBeNull();
    expect(safeTotalCpm({ ...OPERATOR, reserveRateCpm: -1 })).toBeNull();
  });
});

describe('grossHintForNetThreshold', () => {
  const totalCpm = trueCostPerMile(OPERATOR).totalCpm;

  test('returns null when totalCpm is not computable yet', () => {
    expect(grossHintForNetThreshold(1.0, null)).toBeNull();
  });

  test('returns null instead of throwing on a negative net threshold', () => {
    expect(grossHintForNetThreshold(-1, totalCpm)).toBeNull();
  });

  test('returns null on NaN (blank mid-edit field)', () => {
    expect(grossHintForNetThreshold(NaN, totalCpm)).toBeNull();
  });

  test('matches the tested netToGrossEquivalent for valid inputs', () => {
    const hint = grossHintForNetThreshold(0.6, totalCpm);
    expect(hint).toBeCloseTo((0.6 + totalCpm) * 1.12, 10);
  });
});
