import type { FixedMonthlyCosts } from '@/lib/economics';

/** Sample fixed monthly costs (made up, not a real operator). */
export const SEED_FIXED_COSTS: FixedMonthlyCosts = {
  truckNote: 2000,
  insurance: 1500,
  permits: 150,
  subscriptions: 150,
};

/** Sample core economics inputs (made up). */
export const SEED_ECONOMICS = {
  avgMpg: 6.5,
  fuelPrice: 3.9,
  estMonthlyMiles: 10000,
  reserveRateCpm: 0.15,
};

/** Sample gross $/mi heuristics: how an operator thinks before the app translates to net. */
export const SEED_GROSS_HEURISTICS = {
  goodPerMile: 2.6,
  walkAwayPerMile: 1.9,
};

export const SEED_TRUCK_NAME = 'Truck 1';
