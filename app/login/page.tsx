import { redirect } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { RoadBackground } from '@/components/elite/RoadBackground';
import { OtpForm } from './OtpForm';

// This page reads the session via `cookies()` (through lib/supabase/server),
// which already opts it into dynamic rendering — declared explicitly so the
// intent survives even if that implicit trigger ever changes upstream.
export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  // Supabase may not be provisioned yet (no NEXT_PUBLIC_SUPABASE_URL/ANON_KEY
  // in this environment) — `createClient()`/`getUser()` can throw in that
  // case. Don't let that crash the login page; just skip the already-authed
  // check and render the form. `redirect()` throws its own control-flow
  // exception, so it must stay outside this try/catch (see Next.js docs:
  // node_modules/next/dist/docs/01-app/03-api-reference/04-functions/redirect.md).
  let user: User | null = null;
  try {
    const supabase = await createClient();
    const {
      data: { user: fetchedUser },
    } = await supabase.auth.getUser();
    user = fetchedUser;
  } catch (err) {
    console.warn('login/page: getUser() check skipped (Supabase likely not configured yet)', err);
  }

  if (user) redirect('/');

  return (
    <div className="relative flex min-h-screen flex-col justify-end overflow-hidden px-5 pb-10 pt-16 text-zinc-50">
      <RoadBackground />

      <div className="relative z-10 mx-auto w-full max-w-sm tm-rise">
        <div className="tm-glass p-6">
          <span
            aria-hidden
            className="grid h-14 w-14 place-items-center rounded-2xl bg-verdict-green/12 ring-1 ring-verdict-green/40 shadow-[0_0_30px_-6px_rgba(16,185,129,0.7),inset_0_1px_1px_rgba(255,255,255,0.14)]"
          >
            <svg viewBox="0 0 100 100" fill="none" className="h-8 w-8">
              <path d="M40 24 L60 24 L74 84 L26 84 Z" fill="#10b981" />
              <rect x="47.6" y="28" width="4.8" height="9" rx="2.4" fill="#0a1712" />
              <rect x="46.8" y="43" width="6.4" height="11" rx="3.2" fill="#0a1712" />
              <rect x="45.6" y="60" width="8.8" height="14" rx="4.4" fill="#0a1712" />
            </svg>
          </span>

          <span className="tm-eyebrow mt-5">Owner-operator</span>
          <h1 className="mt-4 text-5xl font-bold tracking-tight tm-glow-text">TrueMile</h1>
          <p className="mt-3 text-base leading-snug text-zinc-400">
            Know your true cost per mile before you take the load.
          </p>

          <div className="mt-6">
            <OtpForm />
          </div>
        </div>
      </div>
    </div>
  );
}
