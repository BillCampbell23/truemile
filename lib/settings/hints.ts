import { trueCostPerMile, type TruckEconomics } from '@/lib/economics';
import { DEFAULT_DEADHEAD_FRAC, netToGrossEquivalent } from '@/lib/thresholds/thresholds';

/**
 * Live totalCpm from the current (possibly mid-edit, possibly invalid)
 * settings-form values. Mirrors `trueCostPerMile`'s own guards up front so we
 * never call it — it throws on `avgMpg <= 0` / `estMonthlyMiles <= 0` — with
 * bad data; returns `null` instead so the UI can show a muted state rather
 * than crash while the user is mid-keystroke.
 */
export function safeTotalCpm(economics: TruckEconomics): number | null {
  const { fixedMonthlyCosts: f, avgMpg, fuelPrice, reserveRateCpm, estMonthlyMiles } = economics;

  if (!Number.isFinite(avgMpg) || avgMpg <= 0) return null;
  if (!Number.isFinite(estMonthlyMiles) || estMonthlyMiles <= 0) return null;
  if (!Number.isFinite(fuelPrice) || fuelPrice < 0) return null;
  if (!Number.isFinite(reserveRateCpm) || reserveRateCpm < 0) return null;
  for (const v of [f.truckNote, f.insurance, f.permits, f.subscriptions, f.other ?? 0]) {
    if (!Number.isFinite(v) || v < 0) return null;
  }

  try {
    return trueCostPerMile(economics).totalCpm;
  } catch {
    // Defensive — the guards above should already cover every throw path.
    return null;
  }
}

/**
 * Live "≈ $X.XX gross/mi at your current costs & 12% deadhead" hint for a
 * verdict-threshold input, given the *current* totalCpm (or `null` if it
 * isn't computable yet — see `safeTotalCpm`). Guards `netToGrossEquivalent`'s
 * own throw on a negative `netPerTotalMile` so a mid-edit or invalid
 * threshold value never crashes the form; returns `null` for "no hint yet"
 * in either case.
 */
export function grossHintForNetThreshold(netPerTotalMile: number, totalCpm: number | null): number | null {
  if (totalCpm === null) return null;
  if (!Number.isFinite(netPerTotalMile) || netPerTotalMile < 0) return null;

  try {
    return netToGrossEquivalent(netPerTotalMile, totalCpm, DEFAULT_DEADHEAD_FRAC);
  } catch {
    return null;
  }
}
