import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getActiveTruckWithEconomics } from '@/lib/data/trucks';
import { listLoads } from '@/lib/data/loads';
import { Aura, Grain } from '@/components/elite/Overlays';
import { signOut } from '../settings/actions';
import { LoadRow } from './LoadRow';

// Reads the session via `cookies()` — already dynamic, declared explicitly
// for clarity (see app/login/page.tsx for the same note).
export const dynamic = 'force-dynamic';

export default async function LoadsPage() {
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
        <h1 className="text-2xl font-semibold">Loads</h1>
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

  const { truck } = active;

  // listLoads already orders newest-first (matches the
  // loads_user_truck_status_created_idx index) — no client-side re-sort.
  const loads = await listLoads(supabase, truck.id);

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
            History · {truck.unit_name}
          </span>
          <h1 className="mt-4 text-4xl font-bold tracking-tight">Loads</h1>
          <p className="mt-1.5 text-sm text-zinc-400">Every verdict you&apos;ve logged, newest first.</p>
        </div>

        {loads.length === 0 ? (
          <div className="tm-bezel mt-8 flex flex-col items-center gap-2 px-6 py-12 text-center">
            <span className="tm-eyebrow">Nothing logged</span>
            <p className="text-sm text-zinc-400">
              No loads yet —{' '}
              <Link href="/check" className="font-medium text-verdict-green underline underline-offset-4">
                check one
              </Link>
              .
            </p>
          </div>
        ) : (
          <ul className="tm-stagger mt-6 flex flex-col gap-3">
            {loads.map((load) => (
              <LoadRow key={load.id} load={load} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
