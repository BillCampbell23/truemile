import { describe, expect, test } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getReserveSummary } from './reserve';

/**
 * Minimal fake for the `.from(table).select(cols).eq('truck_id', id)` chain
 * `fetchReserveInputs` uses — no real Supabase client needed. Table-keyed so
 * a single fake can answer both the `loads` and `maintenance` queries.
 */
function fakeSupabase(rowsByTable: Record<string, unknown[]>): SupabaseClient {
  return {
    from: (table: string) => ({
      select: () => ({
        eq: async () => ({ data: rowsByTable[table] ?? [], error: null }),
      }),
    }),
  } as unknown as SupabaseClient;
}

describe('getReserveSummary', () => {
  test('setAside sums completed-load miles once then calls reserveContribution (no per-load multiply)', async () => {
    const supabase = fakeSupabase({
      loads: [
        { status: 'completed', loaded_miles: 500, deadhead_miles: 50 },
        { status: 'completed', loaded_miles: 300, deadhead_miles: 20 },
        // Non-completed loads must be excluded from setAside entirely.
        { status: 'quoted', loaded_miles: 1000, deadhead_miles: 100 },
      ],
      maintenance: [
        { cost: 120.5, paid_from_reserve: true },
        { cost: 40, paid_from_reserve: false },
      ],
    });

    const summary = await getReserveSummary(supabase, 'truck-1', 0.1);

    // (500+50+300+20) * 0.1 = 87
    expect(summary.setAside).toBe(87);
    expect(summary.spent).toBe(120.5);
    expect(summary.balance).toBe(87 - 120.5);
    // Internal-consistency check the page relies on before rendering the line items.
    expect(Math.round((summary.setAside - summary.spent) * 100) / 100).toBe(summary.balance);
  });

  test('returns zeros when there are no loads or maintenance rows', async () => {
    const supabase = fakeSupabase({ loads: [], maintenance: [] });

    const summary = await getReserveSummary(supabase, 'truck-1', 0.1);

    expect(summary).toEqual({ setAside: 0, spent: 0, balance: 0 });
  });
});
