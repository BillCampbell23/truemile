/**
 * TrueMile economics — shared types.
 * Pure domain types: no React, no database, no framework imports.
 */

/** Fixed costs the truck incurs every month whether it moves or not. */
export interface FixedMonthlyCosts {
  truckNote: number;
  insurance: number;
  /** Permits, plates, IRP — annual figures divided by 12. */
  permits: number;
  /** ELD, load boards, factoring minimums, etc. */
  subscriptions: number;
  other?: number;
}

/** The per-truck economic profile that feeds every calculation. */
export interface TruckEconomics {
  fixedMonthlyCosts: FixedMonthlyCosts;
  /** Real-world loaded MPG, not the brochure number. */
  avgMpg: number;
  /** $/gallon the operator plans around. */
  fuelPrice: number;
  /** Cents-per-mile held back for future repairs, expressed in $ (e.g. 0.15). */
  reserveRateCpm: number;
  /** Typical miles per month with the truck running. */
  estMonthlyMiles: number;
}

/** True cost-per-mile, broken into its components. Never just a number. */
export interface CpmBreakdown {
  fixedCpm: number;
  fuelCpm: number;
  reserveCpm: number;
  totalCpm: number;
}

/** A load as entered at decision time. */
export interface LoadInput {
  /** Gross rate offered for the load, $. */
  rate: number;
  loadedMiles: number;
  deadheadMiles: number;
  /** Known extra costs: tolls, lumper fees, etc. */
  tolls?: number;
}

export type Verdict = 'green' | 'yellow' | 'red';

/**
 * Verdict boundaries on net $ per TOTAL mile (loaded + deadhead).
 * green  : netPerTotalMile >= greenMinNetPerMile
 * red    : netPerTotalMile <  redMaxNetPerMile
 * yellow : everything in between
 * Defaults are placeholders until tuned with real operator input.
 */
export interface VerdictThresholds {
  greenMinNetPerMile: number;
  redMaxNetPerMile: number;
}

/** The verdict the app exists to deliver. */
export interface LoadEvaluation {
  totalMiles: number;
  /** Total cost of running the load: totalMiles × totalCpm + tolls. */
  cost: number;
  netProfit: number;
  netPerTotalMile: number;
  verdict: Verdict;
  /** Where the money goes — powers the expandable breakdown view. */
  breakdown: {
    fixedCost: number;
    fuelCost: number;
    reserveCost: number;
    tolls: number;
  };
}

export type LoadStatus = 'quoted' | 'accepted' | 'completed' | 'passed';

/** Minimal shape reserve accounting needs from a load. */
export interface ReserveLoad {
  status: LoadStatus;
  loadedMiles: number;
  deadheadMiles: number;
}

/** Minimal shape reserve accounting needs from a repair. */
export interface ReserveRepair {
  cost: number;
  paidFromReserve: boolean;
}
