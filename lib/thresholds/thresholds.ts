/**
 * Threshold translation between how an operator thinks (gross $/loaded mile) and
 * how the brain verdicts (net $/total mile). Pure math, no brain import needed —
 * totalCpm is supplied by the caller (usually `trueCostPerMile(econ).totalCpm`).
 */

/** Assumed deadhead fraction used when translating gross thresholds at seed/settings time. */
export const DEFAULT_DEADHEAD_FRAC = 0.12;

function assertNonNegative(value: number, name: string): void {
  if (!(value >= 0)) {
    throw new Error(`${name} must be a non-negative number, got ${value}`);
  }
}

/**
 * Translate a gross $/loaded-mile figure (how an operator thinks) into the
 * equivalent net $/total-mile figure (how the brain verdicts).
 */
export function grossToNetThreshold(
  grossPerLoadedMile: number,
  totalCpm: number,
  deadheadFrac: number = DEFAULT_DEADHEAD_FRAC,
): number {
  assertNonNegative(grossPerLoadedMile, 'grossPerLoadedMile');
  assertNonNegative(totalCpm, 'totalCpm');
  assertNonNegative(deadheadFrac, 'deadheadFrac');

  return grossPerLoadedMile / (1 + deadheadFrac) - totalCpm;
}

/**
 * Inverse of grossToNetThreshold: translate a net $/total-mile figure back
 * into the equivalent gross $/loaded-mile figure, for display purposes.
 */
export function netToGrossEquivalent(
  netPerTotalMile: number,
  totalCpm: number,
  deadheadFrac: number = DEFAULT_DEADHEAD_FRAC,
): number {
  assertNonNegative(netPerTotalMile, 'netPerTotalMile');
  assertNonNegative(totalCpm, 'totalCpm');
  assertNonNegative(deadheadFrac, 'deadheadFrac');

  return (netPerTotalMile + totalCpm) * (1 + deadheadFrac);
}
