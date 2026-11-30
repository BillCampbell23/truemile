import { roundCents } from './money';
import type { ReserveLoad, ReserveRepair } from './types';

/** Dollars set aside for repairs by hauling `miles` at `reserveRateCpm`. */
export function reserveContribution(miles: number, reserveRateCpm: number): number {
  return roundCents(miles * reserveRateCpm);
}

/**
 * Current repair fund. COMPUTED, never stored:
 * Σ(completed-load miles × reserve rate) − Σ(repairs paid from reserve).
 * Every mile counts (deadhead wears the truck too).
 * May be negative — real life is surfaced, not clamped.
 */
export function reserveBalance(
  loads: ReserveLoad[],
  repairs: ReserveRepair[],
  reserveRateCpm: number,
): number {
  const contributed = loads
    .filter((l) => l.status === 'completed')
    .reduce((sum, l) => sum + (l.loadedMiles + l.deadheadMiles) * reserveRateCpm, 0);

  const spent = repairs
    .filter((r) => r.paidFromReserve)
    .reduce((sum, r) => sum + r.cost, 0);

  return roundCents(contributed - spent);
}
