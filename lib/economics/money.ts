/** Round a dollar amount to whole cents. Single source of money rounding. */
export function roundCents(amount: number): number {
  // toFixed(4) first kills float dust (e.g. 1.005 * 100 === 100.49999…)
  // so the half-cent rounds the way a human expects.
  return Math.round(Number((amount * 100).toFixed(4))) / 100;
}
