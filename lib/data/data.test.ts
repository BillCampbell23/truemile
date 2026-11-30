import { describe, expect, test } from 'vitest';
import { computeSeedThresholds } from './bootstrap';

/**
 * Pure-logic seam for the data layer: the bootstrap threshold computation.
 * Everything else in lib/data/* touches Supabase and is exercised by
 * integration/e2e coverage later — this is the one piece testable without a
 * DB, per the brief. Pinned against hand-checked sample math
 * (totalCpm = 1.13 → green ≈ 1.19, red ≈ 0.57 at 2dp).
 */
describe('computeSeedThresholds', () => {
  test('translates the seed heuristics into net-per-total-mile thresholds, rounded to 2dp', () => {
    const thresholds = computeSeedThresholds();
    expect(thresholds.greenMinNetPerMile).toBeCloseTo(1.19, 2);
    expect(thresholds.redMaxNetPerMile).toBeCloseTo(0.57, 2);
  });

  test('rounds to exactly 2 decimals (no floating point drift)', () => {
    const thresholds = computeSeedThresholds();
    expect(thresholds.greenMinNetPerMile).toBe(Math.round(thresholds.greenMinNetPerMile * 100) / 100);
    expect(thresholds.redMaxNetPerMile).toBe(Math.round(thresholds.redMaxNetPerMile * 100) / 100);
  });

  test('green threshold is above red threshold (sanity check on translated band)', () => {
    const thresholds = computeSeedThresholds();
    expect(thresholds.greenMinNetPerMile).toBeGreaterThan(thresholds.redMaxNetPerMile);
  });
});
