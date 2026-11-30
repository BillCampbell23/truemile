import { describe, expect, test } from 'vitest';
import { monthNet, type MonthNetLoad } from './metrics';

// "Now" fixed inside July 2026 so tests are deterministic regardless of when they run.
const NOW = new Date(2026, 6, 15); // July 15, 2026 (local time)

describe('monthNet', () => {
  test('sums only loads completed in the same calendar month+year as now', () => {
    const loads: MonthNetLoad[] = [
      { status: 'completed', completedAt: new Date(2026, 6, 1), netProfit: 100 },
      { status: 'completed', completedAt: new Date(2026, 6, 30), netProfit: 200 },
      { status: 'completed', completedAt: new Date(2026, 5, 30), netProfit: 999 }, // last month
      { status: 'completed', completedAt: new Date(2026, 7, 1), netProfit: 999 }, // next month
      { status: 'completed', completedAt: new Date(2025, 6, 15), netProfit: 999 }, // same month, last year
    ];
    expect(monthNet(loads, NOW)).toBe(300);
  });

  test('accepts ISO string completedAt values', () => {
    const loads: MonthNetLoad[] = [
      { status: 'completed', completedAt: '2026-07-10T12:00:00', netProfit: 150.5 },
    ];
    expect(monthNet(loads, NOW)).toBe(150.5);
  });

  test('excludes non-completed statuses even if in the current month', () => {
    const loads: MonthNetLoad[] = [
      { status: 'completed', completedAt: new Date(2026, 6, 5), netProfit: 100 },
      { status: 'accepted', completedAt: new Date(2026, 6, 6), netProfit: 500 },
      { status: 'quoted', completedAt: new Date(2026, 6, 7), netProfit: 500 },
      { status: 'passed', completedAt: new Date(2026, 6, 8), netProfit: 500 },
    ];
    expect(monthNet(loads, NOW)).toBe(100);
  });

  test('skips null completedAt', () => {
    const loads: MonthNetLoad[] = [
      { status: 'completed', completedAt: null, netProfit: 100 },
      { status: 'completed', completedAt: new Date(2026, 6, 5), netProfit: 50 },
    ];
    expect(monthNet(loads, NOW)).toBe(50);
  });

  test('skips null netProfit', () => {
    const loads: MonthNetLoad[] = [
      { status: 'completed', completedAt: new Date(2026, 6, 5), netProfit: null },
      { status: 'completed', completedAt: new Date(2026, 6, 5), netProfit: 75 },
    ];
    expect(monthNet(loads, NOW)).toBe(75);
  });

  test('empty loads array returns 0', () => {
    expect(monthNet([], NOW)).toBe(0);
  });

  test('rounds the total to whole cents', () => {
    const loads: MonthNetLoad[] = [
      { status: 'completed', completedAt: new Date(2026, 6, 1), netProfit: 100.111 },
      { status: 'completed', completedAt: new Date(2026, 6, 2), netProfit: 0.004 },
    ];
    expect(monthNet(loads, NOW)).toBe(100.12);
  });
});
