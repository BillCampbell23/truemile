'use client';

import { useEffect } from 'react';

/**
 * Registers the app-shell service worker (public/sw.js). Production only —
 * running it in dev would cache dev-server responses (HMR chunks, etc.)
 * behind a worker, which is more confusing than useful while iterating.
 * Mounted once in the (app) layout; renders nothing. Registration failure
 * (unsupported browser, blocked by the user, etc.) is silently tolerated —
 * the app must work identically without a service worker, just without the
 * offline app-shell benefit.
 */
export function SWRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;

    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Best-effort only — nothing to surface to the user.
    });
  }, []);

  return null;
}
