import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Creates a request-scoped Supabase client for use in Server Components,
 * Server Actions, and Route Handlers.
 *
 * Must be called fresh on every request — never cached at module scope or
 * shared across requests (see the @supabase/ssr createServerClient docs).
 * `cookies()` is async in Next 16, so this function is async too.
 */
export async function createClient(): Promise<SupabaseClient> {
  const cookieStore = await cookies();

  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // `setAll` was called from a Server Component, where cookies can't
          // be written. This is safe to ignore as long as proxy.ts is
          // refreshing the user's session (see the @supabase/ssr docs).
        }
      },
    },
  });
}
