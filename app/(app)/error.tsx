'use client'; // Error boundaries must be Client Components

import { useEffect } from 'react';
import Link from 'next/link';

/**
 * Catches any uncaught error thrown while rendering a protected (app) route
 * (layout.tsx guards ensureBootstrap itself, but this covers anything else
 * that throws — page-level data fetches, render errors, etc.) so users never
 * fall through to Next's default error page with no way out.
 */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('(app)/error: uncaught error in protected route', error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-black px-6 text-center text-zinc-50">
      <h1 className="text-lg font-semibold">Something went wrong</h1>
      <p className="mt-2 max-w-sm text-sm text-zinc-400">
        We hit an unexpected error loading this page. Try again, or head back to sign in.
      </p>
      <div className="mt-6 flex gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-50"
        >
          Try again
        </button>
        <Link href="/login" className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-50">
          Sign in
        </Link>
      </div>
    </div>
  );
}
