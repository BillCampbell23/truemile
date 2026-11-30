import type { CpmBreakdown, TruckEconomics } from './types';

/**
 * True cost-per-mile: fixed-cost share + fuel + maintenance reserve.
 * Returns components, never just a number — the UI breakdown needs the parts.
 */
export function trueCostPerMile(econ: TruckEconomics): CpmBreakdown {
  if (econ.estMonthlyMiles <= 0) {
    throw new Error('estMonthlyMiles must be greater than zero');
  }
  if (econ.avgMpg <= 0) {
    throw new Error('avgMpg must be greater than zero');
  }

  const f = econ.fixedMonthlyCosts;
  const fixedMonthlyTotal = f.truckNote + f.insurance + f.permits + f.subscriptions + (f.other ?? 0);

  const fixedCpm = fixedMonthlyTotal / econ.estMonthlyMiles;
  const fuelCpm = econ.fuelPrice / econ.avgMpg;
  const reserveCpm = econ.reserveRateCpm;

  return {
    fixedCpm,
    fuelCpm,
    reserveCpm,
    totalCpm: fixedCpm + fuelCpm + reserveCpm,
  };
}
