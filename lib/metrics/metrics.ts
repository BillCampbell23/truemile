import { roundCents } from '@/lib/economics';

/** Minimal shape monthNet needs from a load row. */
export interface MonthNetLoad {
  status: string;
  completedAt: string | Date | null;
  netProfit: number | null;
}

/**
 * Sum of netProfit for loads completed in the same calendar month+year as `now`
 * (local time). Only status 'completed' counts; null completedAt or null
 * netProfit are skipped.
 */
export function monthNet(loads: MonthNetLoad[], now: Date): number {
  const targetYear = now.getFullYear();
  const targetMonth = now.getMonth();

  const total = loads.reduce((sum, load) => {
    if (load.status !== 'completed') return sum;
    if (load.completedAt === null) return sum;
    if (load.netProfit === null) return sum;

    const completedAt = load.completedAt instanceof Date ? load.completedAt : new Date(load.completedAt);
    if (completedAt.getFullYear() !== targetYear || completedAt.getMonth() !== targetMonth) {
      return sum;
    }

    return sum + load.netProfit;
  }, 0);

  return roundCents(total);
}
