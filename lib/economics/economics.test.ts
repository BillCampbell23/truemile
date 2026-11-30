import { beforeAll, describe, expect, test } from 'vitest';
import {
  DEFAULT_VERDICT_THRESHOLDS,
  evaluateLoad,
  reserveBalance,
  reserveContribution,
  roundCents,
  trueCostPerMile,
  type CpmBreakdown,
  type ReserveLoad,
  type ReserveRepair,
  type TruckEconomics,
} from './index';

/**
 * Realistic owner-operator fixture (verified by hand in the plan):
 *   fixedCpm   = 3800 / 9000  = 0.42222…
 *   fuelCpm    = 3.90 / 6.5   = 0.60
 *   reserveCpm =                0.15
 *   totalCpm   =                1.17222…
 */
const OPERATOR: TruckEconomics = {
  fixedMonthlyCosts: { truckNote: 2400, insurance: 1100, permits: 150, subscriptions: 150 },
  avgMpg: 6.5,
  fuelPrice: 3.9,
  reserveRateCpm: 0.15,
  estMonthlyMiles: 9000,
};

describe('roundCents', () => {
  test('rounds float dust to whole cents', () => {
    expect(roundCents(679.888888888)).toBe(679.89);
  });

  test('survives the classic 1.005 float trap', () => {
    expect(roundCents(1.005)).toBe(1.01);
  });

  test('rounds negative amounts toward the nearest cent', () => {
    expect(roundCents(-86.111)).toBe(-86.11);
  });
});

describe('trueCostPerMile', () => {
  test('components match hand math and sum to total', () => {
    const cpm = trueCostPerMile(OPERATOR);
    expect(cpm.fixedCpm).toBeCloseTo(0.42222, 4);
    expect(cpm.fuelCpm).toBeCloseTo(0.6, 10);
    expect(cpm.reserveCpm).toBe(0.15);
    expect(cpm.totalCpm).toBeCloseTo(1.17222, 4);
    expect(cpm.totalCpm).toBeCloseTo(cpm.fixedCpm + cpm.fuelCpm + cpm.reserveCpm, 10);
  });

  test('zero estimated monthly miles throws instead of returning Infinity', () => {
    expect(() => trueCostPerMile({ ...OPERATOR, estMonthlyMiles: 0 })).toThrow(/miles/i);
  });

  test('zero MPG throws instead of returning Infinity', () => {
    expect(() => trueCostPerMile({ ...OPERATOR, avgMpg: 0 })).toThrow(/mpg/i);
  });
});

describe('evaluateLoad', () => {
  let cpm: CpmBreakdown;
  beforeAll(() => {
    cpm = trueCostPerMile(OPERATOR);
  });

  test('known-good load: exact net from hand math, green verdict', () => {
    // $1,400 / 500 loaded + 80 deadhead = 580 total miles
    // fixed 580×0.42222=244.89, fuel 580×0.60=348.00, reserve 580×0.15=87.00
    // cost 679.89 → net 720.11 → 1.2416/total-mile → green
    const evaln = evaluateLoad({ rate: 1400, loadedMiles: 500, deadheadMiles: 80 }, cpm);
    expect(evaln.totalMiles).toBe(580);
    expect(evaln.breakdown.fixedCost).toBe(244.89);
    expect(evaln.breakdown.fuelCost).toBe(348.0);
    expect(evaln.breakdown.reserveCost).toBe(87.0);
    expect(evaln.cost).toBe(679.89);
    expect(evaln.netProfit).toBe(720.11);
    expect(evaln.netPerTotalMile).toBeCloseTo(1.2416, 3);
    expect(evaln.verdict).toBe('green');
  });

  test('breakdown components always sum to cost', () => {
    const evaln = evaluateLoad(
      { rate: 1400, loadedMiles: 500, deadheadMiles: 80, tolls: 42.5 },
      cpm,
    );
    const { fixedCost, fuelCost, reserveCost, tolls } = evaln.breakdown;
    expect(roundCents(fixedCost + fuelCost + reserveCost + tolls)).toBe(evaln.cost);
  });

  test('THE THESIS: great gross $/mile flips to yellow once deadhead pays its way', () => {
    // $1,000 for 400 loaded miles = $2.50/mi gross — looks like a winner.
    // But 250 deadhead miles → 650 total × 1.17222 = 761.94 cost
    // → net 238.06 → $0.37/total-mile → yellow. The lie the app exists to catch.
    const evaln = evaluateLoad({ rate: 1000, loadedMiles: 400, deadheadMiles: 250 }, cpm);
    expect(evaln.cost).toBe(761.94);
    expect(evaln.netProfit).toBe(238.06);
    expect(evaln.verdict).toBe('yellow');
  });

  test('money-losing load is red', () => {
    // $500 for 300 loaded + 200 deadhead → cost 586.11 → net −86.11
    const evaln = evaluateLoad({ rate: 500, loadedMiles: 300, deadheadMiles: 200 }, cpm);
    expect(evaln.netProfit).toBe(-86.11);
    expect(evaln.verdict).toBe('red');
  });

  test('tolls reduce net dollar for dollar', () => {
    const noTolls = evaluateLoad({ rate: 1400, loadedMiles: 500, deadheadMiles: 80 }, cpm);
    const withTolls = evaluateLoad(
      { rate: 1400, loadedMiles: 500, deadheadMiles: 80, tolls: 60 },
      cpm,
    );
    expect(withTolls.netProfit).toBe(roundCents(noTolls.netProfit - 60));
  });

  test('custom thresholds override the defaults', () => {
    // Same green load under a demanding profile becomes yellow.
    const evaln = evaluateLoad({ rate: 1400, loadedMiles: 500, deadheadMiles: 80 }, cpm, {
      greenMinNetPerMile: 1.5,
      redMaxNetPerMile: 0,
    });
    expect(evaln.verdict).toBe('yellow');
  });

  test('zero loaded miles throws', () => {
    expect(() => evaluateLoad({ rate: 100, loadedMiles: 0, deadheadMiles: 50 }, cpm)).toThrow(
      /loaded/i,
    );
  });

  test('negative deadhead miles throws', () => {
    expect(() => evaluateLoad({ rate: 100, loadedMiles: 100, deadheadMiles: -5 }, cpm)).toThrow(
      /deadhead/i,
    );
  });

  test('default thresholds are exported for UI display', () => {
    expect(DEFAULT_VERDICT_THRESHOLDS.greenMinNetPerMile).toBeGreaterThan(
      DEFAULT_VERDICT_THRESHOLDS.redMaxNetPerMile,
    );
  });
});

describe('reserve', () => {
  test('contribution = miles × reserve rate, in cents', () => {
    expect(reserveContribution(580, 0.15)).toBe(87.0);
    expect(reserveContribution(0, 0.15)).toBe(0);
  });

  const loads: ReserveLoad[] = [
    { status: 'completed', loadedMiles: 500, deadheadMiles: 80 }, // 580 mi count
    { status: 'completed', loadedMiles: 400, deadheadMiles: 250 }, // 650 mi count
    { status: 'accepted', loadedMiles: 300, deadheadMiles: 0 }, // not completed → ignored
    { status: 'passed', loadedMiles: 200, deadheadMiles: 0 }, // ignored
    { status: 'quoted', loadedMiles: 999, deadheadMiles: 0 }, // ignored
  ];

  test('balance counts ONLY completed loads (every mile, deadhead included)', () => {
    // (580 + 650) × 0.15 = 184.50
    expect(reserveBalance(loads, [], 0.15)).toBe(184.5);
  });

  test('only repairs flagged paid-from-reserve reduce the balance', () => {
    const repairs: ReserveRepair[] = [
      { cost: 100, paidFromReserve: true },
      { cost: 999, paidFromReserve: false }, // paid out of pocket → no effect
    ];
    expect(reserveBalance(loads, repairs, 0.15)).toBe(84.5);
  });

  test('balance can go negative — surfaced, never clamped', () => {
    const bigRepair: ReserveRepair[] = [{ cost: 500, paidFromReserve: true }];
    expect(reserveBalance(loads, bigRepair, 0.15)).toBe(-315.5);
  });
});
