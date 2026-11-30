import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getActiveTruckWithEconomics } from '@/lib/data/trucks';
import { trueCostPerMile } from '@/lib/economics';
import { toTruckProfile } from '@/lib/integrations/truckProfile';
import { formatMoney } from '@/components/ui/money';
import { Aura, Grain } from '@/components/elite/Overlays';
import { GlowStat } from '@/components/elite/GlowStat';
import { SegmentBar } from '@/components/elite/SegmentBar';
import { signOut } from './actions';
import { SettingsForm } from './SettingsForm';

// Reads the session via `cookies()` — already dynamic, declared explicitly
// for clarity (see app/login/page.tsx for the same note).
export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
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
        <h1 className="text-2xl font-semibold">Settings</h1>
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

  const { truck, economicsId, economics, thresholds } = active;

  // truck_economics is only ever written via the seed bootstrap or
  // `saveEconomics` (both validate avgMpg > 0 / estMonthlyMiles > 0 before
  // writing), so this should never throw in practice — guarded anyway so a
  // stray bad row degrades to a message instead of a 500.
  let cpm: ReturnType<typeof trueCostPerMile> | null = null;
  try {
    cpm = trueCostPerMile(economics);
  } catch {
    cpm = null;
  }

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
            Settings · {truck.unit_name}
          </span>
          <h1 className="mt-4 text-4xl font-bold tracking-tight">Your economics</h1>
          <p className="mt-1.5 text-sm text-zinc-400">The numbers behind every verdict.</p>
        </div>

        <div className="tm-bezel tm-rise mt-6 p-6">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-zinc-400">True cost per mile</p>
          {cpm ? (
            <>
              <div className="mt-2">
                <GlowStat
                  value={cpm.totalCpm}
                  format="money"
                  className="text-5xl"
                  suffix="/mi"
                  suffixClassName="text-xl text-zinc-400"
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
            <p className="mt-2 text-sm text-zinc-400">Enter valid costs below to see your cost breakdown.</p>
          )}
        </div>

        <SettingsForm
          economicsId={economicsId}
          truckId={truck.id}
          truckName={truck.unit_name}
          truckProfile={toTruckProfile(truck)}
          economics={economics}
          thresholds={thresholds}
        />

        <form action={signOut} className="mt-8">
          <button
            type="submit"
            className="tm-press rounded-xl border border-white/10 bg-white/[0.05] px-4 py-2.5 text-sm font-medium text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verdict-green/40"
          >
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}
