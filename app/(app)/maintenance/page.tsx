import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getActiveTruckWithEconomics } from '@/lib/data/trucks';
import { getReserveSummary } from '@/lib/data/reserve';
import { listMaintenance } from '@/lib/data/maintenance';
import type { MaintenanceRow } from '@/lib/db/types';
import { roundCents } from '@/lib/economics';
import { formatMoney, formatPerMile } from '@/components/ui/money';
import { Aura, Grain } from '@/components/elite/Overlays';
import { GlowStat } from '@/components/elite/GlowStat';
import { GaugeRing } from '@/components/elite/GaugeRing';
import { signOut } from '../settings/actions';
import { RepairForm } from './RepairForm';

// Reads the session via `cookies()` — already dynamic, declared explicitly
// for clarity (see app/login/page.tsx for the same note).
export const dynamic = 'force-dynamic';

/** PostgREST may serialize `numeric` as a string; null passes through unchanged. */
function toNumber(value: number | string | null): number | null {
  if (value === null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default async function MaintenancePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // The (app) layout already guards this route, but this page queries by
  // user id directly, so it re-confirms rather than trusting the layout ran.
  if (!user) redirect('/login');

  const active = await getActiveTruckWithEconomics(supabase, user.id);

  if (!active) {
    return (
      <div className="px-4 py-8">
        <h1 className="text-2xl font-semibold">Maintenance</h1>
        <p className="mt-2 text-sm text-zinc-400">
          No truck set up yet. Sign out and back in to re-run setup, or try again shortly.
        </p>
        <form action={signOut} className="mt-6">
          <button
            type="submit"
            className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-50"
          >
            Sign out
          </button>
        </form>
      </div>
    );
  }

  const { truck, economics } = active;

  // ONE fetch backs both the hero number and the set-aside/spent line items
  // — `getReserveSummary` (lib/data/reserve.ts) calls the brain's own
  // `reserveContribution`/`reserveBalance` over a single query path. The
  // line items are only rendered once they're internally consistent
  // (setAside − spent === balance); there's no second fetch to disagree with.
  const [summary, items] = await Promise.all([
    getReserveSummary(supabase, truck.id, economics.reserveRateCpm),
    listMaintenance(supabase, truck.id),
  ]);

  const reserve = summary.balance;
  const reserveNegative = reserve < 0;
  const summaryReconciles = roundCents(summary.setAside - summary.spent) === summary.balance;

  // Gauge fill = balance as a share of one month's reserve contribution
  // (estMonthlyMiles × reserveRateCpm) — the SAME display derivation the
  // approved dashboard uses. Purely presentational; the honest balance still
  // comes only from `getReserveSummary`. Negative → empty ring + danger tint.
  const reserveTarget = Math.max(1, economics.estMonthlyMiles * economics.reserveRateCpm);
  const reserveFraction = reserve <= 0 ? 0 : Math.min(1, reserve / reserveTarget);

  return (
    <div className="relative flex flex-col gap-6 px-4 py-8">
      <Aura />
      <Grain />
      <div className="relative z-10 flex flex-col gap-6">
      <div className="tm-rise">
        <span className="tm-eyebrow">
          <span
            aria-hidden
            className={`h-1.5 w-1.5 rounded-full ${reserveNegative ? 'bg-verdict-red shadow-[0_0_8px_rgba(239,68,68,0.9)]' : 'bg-verdict-green shadow-[0_0_8px_rgba(16,185,129,0.9)]'}`}
          />
          Reserve · {truck.unit_name}
        </span>
        <h1 className="mt-4 text-4xl font-bold tracking-tight">Maintenance</h1>
        <p className="mt-1.5 text-sm text-zinc-400">Your repair fund, built one mile at a time.</p>
      </div>

      <div
        className={`tm-bezel tm-rise p-6 ${
          reserveNegative ? 'shadow-[0_30px_70px_-42px_rgba(239,68,68,0.7)] ring-1 ring-inset ring-red-500/25' : ''
        }`}
      >
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-zinc-400">Repair fund</p>
        <div className="mt-3 flex items-center justify-between gap-4">
          <div className="min-w-0">
            {reserveNegative ? (
              <p className="text-4xl font-bold tabular-nums tracking-tight text-red-300">{formatMoney(reserve)}</p>
            ) : (
              <GlowStat value={reserve} format="money" className="text-4xl" />
            )}
            <p className={`mt-3 text-sm ${reserveNegative ? 'text-red-300/90' : 'text-zinc-400'}`}>
              {reserveNegative
                ? "You've spent more than the fund has collected."
                : `Built at ${formatPerMile(economics.reserveRateCpm)}`}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-center gap-1.5">
            <GaugeRing
              value={reserve}
              format="money"
              fraction={reserveFraction}
              danger={reserveNegative}
              size={128}
            />
            <span className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">of monthly set-aside</span>
          </div>
        </div>
      </div>

      {summaryReconciles && (
        <div className="tm-stagger grid grid-cols-2 gap-3">
          <div className="tm-bezel p-5">
            <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-400">Set aside</p>
            <div className="mt-2">
              <GlowStat value={summary.setAside} format="money" className="text-2xl" plain />
            </div>
            <p className="mt-1 text-xs text-zinc-400">From completed loads</p>
          </div>
          <div className="tm-bezel p-5">
            <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-400">Spent</p>
            <div className="mt-2">
              <GlowStat value={summary.spent} format="money" className="text-2xl" plain />
            </div>
            <p className="mt-1 text-xs text-zinc-400">Paid from reserve</p>
          </div>
        </div>
      )}

      <RepairForm />

      <div>
        <span className="tm-eyebrow">Repair history</span>

        {items.length === 0 ? (
          <div className="tm-bezel mt-4 flex flex-col items-center gap-2 px-6 py-10 text-center">
            <p className="text-sm text-zinc-400">
              No repairs logged yet — log your first service above to start tracking the fund.
            </p>
          </div>
        ) : (
          <ul className="tm-stagger mt-4 flex flex-col gap-2.5">
            {items.map((item: MaintenanceRow) => {
              const cost = toNumber(item.cost) ?? 0;
              return (
                <li
                  key={item.id}
                  className="tm-bezel flex items-start justify-between gap-3 px-4 py-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-semibold text-zinc-50">{item.item}</p>
                    <p className="mt-0.5 text-sm text-zinc-400">{formatDate(item.date)}</p>
                    {item.next_due && (
                      <p className="mt-0.5 text-xs text-zinc-500">Next due: {item.next_due}</p>
                    )}
                    {item.note && <p className="mt-0.5 text-xs text-zinc-500">{item.note}</p>}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <p className="text-base font-semibold tabular-nums text-zinc-50">{formatMoney(cost)}</p>
                    {item.paid_from_reserve && (
                      <span className="rounded-full bg-verdict-green/15 px-2 py-0.5 text-xs font-medium text-emerald-300 ring-1 ring-inset ring-verdict-green/25">
                        Reserve
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      </div>
    </div>
  );
}
