import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Session-refresh proxy (Next 16 renamed "middleware" to "proxy" — see
 * node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md).
 *
 * Adapted from the @supabase/ssr middleware recipe: creates a server client
 * bound to the request/response cookies, calls `getUser()` so expired access
 * tokens are refreshed against Supabase Auth, and returns a response
 * carrying the refreshed `Set-Cookie` headers.
 *
 * No env access at module scope — the Supabase client is created inside the
 * function body, at request time, so this file loads fine even without
 * `.env.local` present (build only needs `config.matcher` statically).
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Supabase isn't provisioned yet — pass through instead of throwing on
  // every request. `createServerClient` throws synchronously without these.
  if (!supabaseUrl || !supabaseAnonKey) {
    return response;
  }

  try {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });

    // Refreshes the session if expired. Required for Server Components, which
    // can't write cookies themselves (see lib/supabase/server.ts). auth-js
    // catches AuthErrors internally but rethrows anything else (e.g. a fetch
    // failure from a misconfigured NEXT_PUBLIC_SUPABASE_URL mid-provisioning)
    // — don't let that 500 every matched request.
    await supabase.auth.getUser();
  } catch (err) {
    console.warn('proxy: getUser() threw a non-AuthError, passing through', err);
    return NextResponse.next({ request });
  }

  return response;
}

export const config = {
  matcher: [
    // Exclude static assets, image optimization, PWA/metadata files, and the
    // icons folder so proxy only runs where session state actually matters.
    '/((?!_next/static|_next/image|favicon\\.ico|sw\\.js|manifest\\.webmanifest|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
