import { formatMoney, formatPerMile } from '@/components/ui/money';

/**
 * Serializable number-format presets. GlowStat/GaugeRing take a preset string
 * (not a function) so a Server Component can hand them the real value without
 * passing a non-serializable formatter across the RSC boundary.
 */
export type NumFormat = 'money' | 'permile' | 'wholeMoney';

export function fmt(kind: NumFormat, n: number): string {
  switch (kind) {
    case 'permile':
      return formatPerMile(n);
    case 'wholeMoney':
      // Whole-dollar display (e.g. "$1,409") — the month figure in the render.
      return `$${Math.round(n).toLocaleString('en-US')}`;
    default:
      return formatMoney(n);
  }
}
