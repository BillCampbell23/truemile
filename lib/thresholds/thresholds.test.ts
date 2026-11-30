import { describe, expect, test } from 'vitest';
import { DEFAULT_DEADHEAD_FRAC, grossToNetThreshold, netToGrossEquivalent } from './thresholds';

/**
 * Sample operator's totalCpm, hand-verified:
 *   fixedCpm   = 3800 / 10000 = 0.38
 *   fuelCpm    = 3.9 / 6.5 = 0.6
 *   reserveCpm =               0.15
 *   totalCpm   =               1.13
 */
const TOTAL_CPM = 3800 / 10000 + 3.9 / 6.5 + 0.15;

describe('DEFAULT_DEADHEAD_FRAC', () => {
  test('is 0.12', () => {
    expect(DEFAULT_DEADHEAD_FRAC).toBe(0.12);
  });
});

describe('grossToNetThreshold', () => {
  test('gross $2.60/mi -> net ~1.191/total-mile', () => {
    expect(grossToNetThreshold(2.6, TOTAL_CPM)).toBeCloseTo(1.191, 2);
  });

  test('gross $1.90/mi -> net ~0.566/total-mile', () => {
    expect(grossToNetThreshold(1.9, TOTAL_CPM)).toBeCloseTo(0.566, 2);
  });

  test('zero-deadhead edge: net = gross - totalCpm', () => {
    expect(grossToNetThreshold(2.6, TOTAL_CPM, 0)).toBeCloseTo(2.6 - TOTAL_CPM, 10);
  });

  test('defaults deadheadFrac to DEFAULT_DEADHEAD_FRAC', () => {
    expect(grossToNetThreshold(2.6, TOTAL_CPM)).toBe(
      grossToNetThreshold(2.6, TOTAL_CPM, DEFAULT_DEADHEAD_FRAC),
    );
  });

  test('throws on negative grossPerLoadedMile', () => {
    expect(() => grossToNetThreshold(-1, TOTAL_CPM)).toThrow(/gross/i);
  });

  test('throws on negative totalCpm', () => {
    expect(() => grossToNetThreshold(2.6, -1)).toThrow(/totalCpm/i);
  });

  test('throws on negative deadheadFrac', () => {
    expect(() => grossToNetThreshold(2.6, TOTAL_CPM, -0.1)).toThrow(/deadhead/i);
  });
});

describe('netToGrossEquivalent', () => {
  test('is the inverse of grossToNetThreshold (round-trip identity)', () => {
    const gross = 2.6;
    const net = grossToNetThreshold(gross, TOTAL_CPM);
    const backToGross = netToGrossEquivalent(net, TOTAL_CPM);
    expect(backToGross).toBeCloseTo(gross, 10);
  });

  test('round-trip identity holds for a second gross figure', () => {
    const gross = 1.9;
    const net = grossToNetThreshold(gross, TOTAL_CPM);
    expect(netToGrossEquivalent(net, TOTAL_CPM)).toBeCloseTo(gross, 10);
  });

  test('zero-deadhead edge: gross = net + totalCpm', () => {
    expect(netToGrossEquivalent(1.0, TOTAL_CPM, 0)).toBeCloseTo(1.0 + TOTAL_CPM, 10);
  });

  test('throws on negative netPerTotalMile', () => {
    expect(() => netToGrossEquivalent(-1, TOTAL_CPM)).toThrow(/net/i);
  });

  test('throws on negative totalCpm', () => {
    expect(() => netToGrossEquivalent(1, -1)).toThrow(/totalCpm/i);
  });

  test('throws on negative deadheadFrac', () => {
    expect(() => netToGrossEquivalent(1, TOTAL_CPM, -0.1)).toThrow(/deadhead/i);
  });
});
