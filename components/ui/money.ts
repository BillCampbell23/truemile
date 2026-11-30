/**
 * ONE money formatter for the whole app — replaces the mix of ad-hoc
 * `${value.toFixed(2)}` string-building and locally-instantiated
 * `Intl.NumberFormat` currency formatters that had drifted across screens
 * (flagged in review). Both are pure/stateless: safe to call from server
 * or client components.
 */
const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** e.g. `formatMoney(1234.5)` → `"$1,234.50"` */
export function formatMoney(value: number): string {
  return usdFormatter.format(value);
}

/** e.g. `formatPerMile(0.415)` → `"$0.42/mi"` */
export function formatPerMile(value: number): string {
  return `${formatMoney(value)}/mi`;
}
