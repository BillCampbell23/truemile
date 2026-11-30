import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getActiveTruckWithEconomics } from '@/lib/data/trucks';
import { getReserveBalance } from '@/lib/data/reserve';
import { listLoads } from '@/lib/data/loads';
import { trueCostPerMile } from '@/lib/economics';
import { monthNet, type MonthNetLoad } from '@/lib/metrics/metrics';
import { formatMoney } from '@/components/ui/money';
import { Aura, Grain } from '@/components/elite/Overlays';
import { GlowStat } from '@/components/elite/GlowStat';
import { SegmentBar } from '@/components/elite/SegmentBar';
import { GaugeRing } from '@/components/elite/GaugeRing';
import { Sparkline } from '@/components/elite/Sparkline';
import { ArrowChip } from '@/components/elite/GradientButton';
import { signOut } from './settings/actions';

// Reads the session via `cookies()` — already dynamic, declared explicitly
// for clarity (see app/login/page.tsx for the same note).
export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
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
        <h1 className="text-2xl font-semibold">Dashboard</h1>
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

  // truck_economics is only ever written via the seed bootstrap or
  // `saveEconomics` (both validate avgMpg > 0 / estMonthlyMiles > 0 before
  // writing), so this should never throw in practice — guarded anyway so a
  // stray bad row degrades to a message instead of a 500 (matches Settings).
  let cpm: ReturnType<typeof trueCostPerMile> | null = null;
  try {
    cpm = trueCostPerMile(economics);
  } catch {
    cpm = null;
  }

  const [reserve, loadRows] = await Promise.all([
    getReserveBalance(supabase, truck.id, economics.reserveRateCpm),
    listLoads(supabase, truck.id),
  ]);

  // Map snake_case load rows into monthNet's minimal input shape.
  const monthNetLoads: MonthNetLoad[] = loadRows.map((row) => ({
    status: row.status,
    completedAt: row.completed_at,
    netProfit: row.net_profit === null ? null : Number(row.net_profit),
  }));

  const now = new Date();
  const net = monthNet(monthNetLoads, now);
  const reserveNegative = reserve < 0;

  // Reserve gauge fill = balance as a share of one month's reserve contribution
  // (estMonthlyMiles × reserveRateCpm). Both are real economics values — the
  // ring never shows an invented percentage. Negative reserve → empty + danger.
  const reserveTarget = Math.max(1, economics.estMonthlyMiles * economics.reserveRateCpm);
  const reserveFraction = reserve <= 0 ? 0 : Math.min(1, reserve / reserveTarget);

  // Cumulative month-net trend for the sparkline — built from REAL completed
  // loads this month (sorted, running total). Ends exactly at `net`. If there
  // are fewer than two points, Sparkline renders an honest flat baseline.
  const monthSeries = monthNetLoads
    .filter((l) => l.status === 'completed' && l.completedAt !== null && l.netProfit !== null)
    .map((l) => ({ at: new Date(l.completedAt as string | Date), net: l.netProfit as number }))
    .filter((l) => l.at.getFullYear() === now.getFullYear() && l.at.getMonth() === now.getMonth())
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  // Running total as a cumulative sum (no mutation — n is tiny).
  const sparkPoints = monthSeries.map((_, i) =>
    monthSeries.slice(0, i + 1).reduce((sum, l) => sum + l.net, 0),
  );

  return (
    <div className="relative px-4 py-8">
      <Aura />
      <Grain />
      <div className="relative z-10">
        <div className="tm-rise">
          <span className="tm-eyebrow">
            <span
              aria-hidden
              className="h-1.5 w-1.5 rounded-full bg-verdict-green shadow-[0_0_8px_rgba(16,185,129,0.9)]"
            />
            Owner-operator · {truck.unit_name}
          </span>
          <h1 className="mt-4 text-4xl font-bold tracking-tight">Your numbers</h1>
          <p className="mt-1.5 text-sm text-zinc-400">Live · updated moments ago</p>
        </div>

        <div className="tm-stagger mt-7 flex flex-col gap-3">
          {/* CPM hero */}
          <div className="tm-bezel p-6">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-zinc-400">
              True cost per mile
            </p>
            {cpm ? (
              <>
                <div className="mt-2">
                  <GlowStat
                    value={cpm.totalCpm}
                    format="money"
                    className="text-6xl"
                    suffix="/mi"
                    suffixClassName="text-2xl text-zinc-400"
                  />
                </div>
                <div className="mt-5">
                  <SegmentBar
                    segments={[
                      { label: 'Fixed', value: cpm.fixedCpm, display: formatMoney(cpm.fixedCpm) },
                      { label: 'Fuel', value: cpm.fuelCpm, display: formatMoney(cpm.fuelCpm) },
                      { label: 'Reserve', value: cpm.reserveCpm, display: formatMoney(cpm.reserveCpm) },
                    ]}
                  />
                </div>
              </>
            ) : (
              <p className="mt-3 text-sm text-zinc-400">
                Enter valid costs in Settings to see your cost breakdown.
              </p>
            )}
          </div>

          {/* Reserve gauge + month trend */}
          <div className="grid grid-cols-2 gap-3">
            <div className="tm-bezel flex flex-col p-5">
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-zinc-400">
                Repair reserve
              </p>
              <div className="mt-2 grid flex-1 place-items-center">
                <GaugeRing
                  value={reserve}
                  format="money"
                  fraction={reserveFraction}
                  danger={reserveNegative}
                  size={148}
                />
              </div>
              {reserveNegative ? (
                <p className="mt-2 text-center text-xs text-red-300/80">
                  Negative — repairs are outpacing contributions
                </p>
              ) : null}
            </div>

            <div className="tm-bezel flex flex-col p-5">
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-zinc-400">
                This month
              </p>
              <div className="mt-2">
                <GlowStat value={net} format="wholeMoney" plain className="text-4xl" />
              </div>
              <div className="mt-auto pt-6">
                <Sparkline points={sparkPoints} />
              </div>
            </div>
          </div>

          {/* Primary CTA */}
          <Link
            href="/check"
            className="tm-cta tm-press mt-4 flex w-full items-center justify-center gap-3 rounded-[26px] px-6 py-7 text-2xl font-bold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#050505]"
          >
            Check a Load
            <ArrowChip />
          </Link>
        </div>
      </div>
    </div>
  );
}
