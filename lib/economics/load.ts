import { roundCents } from './money';
import type { CpmBreakdown, LoadEvaluation, LoadInput, Verdict, VerdictThresholds } from './types';

/**
 * Placeholder defaults — tuned after operator discovery.
 * Thresholds are a parameter everywhere; these are only the fallback.
 */
export const DEFAULT_VERDICT_THRESHOLDS: VerdictThresholds = {
  greenMinNetPerMile: 0.5,
  redMaxNetPerMile: 0,
};

/** The honest verdict: net profit after EVERY mile (deadhead included) pays its true cost. */
export function evaluateLoad(
  load: LoadInput,
  cpm: CpmBreakdown,
  thresholds: VerdictThresholds = DEFAULT_VERDICT_THRESHOLDS,
): LoadEvaluation {
  if (load.loadedMiles <= 0) {
    throw new Error('loadedMiles must be greater than zero');
  }
  if (load.deadheadMiles < 0) {
    throw new Error('deadheadMiles cannot be negative');
  }

  const totalMiles = load.loadedMiles + load.deadheadMiles;

  // Round each component, then sum — so the breakdown always adds up to cost
  // exactly as displayed. No penny drift between the total and its parts.
  const fixedCost = roundCents(totalMiles * cpm.fixedCpm);
  const fuelCost = roundCents(totalMiles * cpm.fuelCpm);
  const reserveCost = roundCents(totalMiles * cpm.reserveCpm);
  const tolls = roundCents(load.tolls ?? 0);

  const cost = roundCents(fixedCost + fuelCost + reserveCost + tolls);
  const netProfit = roundCents(load.rate - cost);
  const netPerTotalMile = netProfit / totalMiles;

  let verdict: Verdict;
  if (netPerTotalMile < thresholds.redMaxNetPerMile) {
    verdict = 'red';
  } else if (netPerTotalMile >= thresholds.greenMinNetPerMile) {
    verdict = 'green';
  } else {
    verdict = 'yellow';
  }

  return {
    totalMiles,
    cost,
    netProfit,
    netPerTotalMile,
    verdict,
    breakdown: { fixedCost, fuelCost, reserveCost, tolls },
  };
}
