import { redirect } from 'next/navigation';
import Link from 'next/link';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { ensureBootstrap } from '@/lib/data/bootstrap';
import type { ActiveTruckWithEconomics } from '@/lib/data/trucks';
import { EconomicsProvider } from '@/components/economics/EconomicsProvider';
import { QueueFlusher } from '@/components/offline/QueueFlusher';
import { SWRegister } from '@/components/pwa/SWRegister';
import { BottomNav } from '@/components/nav/BottomNav';
import { signOut } from './settings/actions';

// Reads the session via `cookies()` — already dynamic, declared explicitly
// for clarity (see app/login/page.tsx for the same note).
export const dynamic = 'force-dynamic';

export default async function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Supabase may not be provisioned yet (no env) — createClient()/getUser()
  // can throw in that case rather than just returning no user. Treat that
  // the same as "not authed" and send to /login, but keep redirect() itself
  // outside the try/catch since it throws its own control-flow exception.
  let supabase: SupabaseClient | null = null;
  let user: User | null = null;
  try {
    supabase = await createClient();
    const {
      data: { user: fetchedUser },
    } = await supabase.auth.getUser();
    user = fetchedUser;
  } catch (err) {
    console.warn('(app)/layout: getUser() failed (Supabase likely not configured yet)', err);
  }

  if (!supabase || !user) redirect('/login');

  // ensureBootstrap can throw (DB outage, RLS misconfig, unexpected row
  // state) — every protected route lives under this layout, including
  // /settings (the only page with sign-out), so a crash here would strand
  // the user with no recovery path and no error.tsx would help (redirect to
  // /login just bounces back, since getUser() above still succeeds). Render
  // a minimal fallback with a retry link and a sign-out escape instead.
  let active: ActiveTruckWithEconomics;
  try {
    active = await ensureBootstrap(supabase, user.id);
  } catch (err) {
    console.error('(app)/layout: ensureBootstrap() failed for user', user.id, err);
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-black px-6 text-center text-zinc-50">
        <p className="max-w-sm text-sm text-zinc-400">
          We couldn&apos;t load your truck data. This is usually temporary — try again, or sign out and back in.
        </p>
        <Link href="." className="mt-6 rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-50">
          Try again
        </Link>
        <form action={signOut} className="mt-3">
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

  return (
    <EconomicsProvider economics={active.economics} thresholds={active.thresholds} truckId={active.truck.id}>
      <div className="flex min-h-screen flex-col bg-[#050505] text-zinc-50">
        <SWRegister />
        <QueueFlusher />
        {/* Bottom padding clears the floating BottomNav island (~60px tall +
            its 0.75rem detach margin) plus its own safe-area inset, with
            headroom to spare, so content never sits behind the bar. */}
        <main className="flex-1 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">{children}</main>
        <BottomNav />
      </div>
    </EconomicsProvider>
  );
}
