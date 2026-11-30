'use client';

import { useEffect } from 'react';
import { drain, type LoadSavePayload } from '@/lib/offline/loadQueue';
import { saveLoad } from '@/app/(app)/check/actions';

/**
 * Silent background sync for the offline save queue. Mounted once in the
 * (app) layout — renders nothing. Tries to drain on mount, whenever the
 * browser comes back online, and whenever the tab becomes visible again
 * (covers "phone regained signal while the screen was locked/backgrounded").
 * Quiet when the queue is empty: `drain` never calls the sender at all, so
 * there's nothing to show.
 */
async function flushQueue(): Promise<void> {
  try {
    await drain(async (payload: LoadSavePayload) => {
      try {
        const res = await saveLoad(payload);
        return res.ok ? { ok: true } : { ok: false, error: res.error };
      } catch (err) {
        // Network/offline failure mid-sync — leave it queued, try again next trigger.
        return { ok: false, error: err instanceof Error ? err.message : 'sync failed' };
      }
    });
  } catch {
    // localStorage unavailable — best-effort background sync, nothing to surface to the user.
  }
}

export function QueueFlusher() {
  useEffect(() => {
    void flushQueue();

    function handleOnline() {
      void flushQueue();
    }
    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') void flushQueue();
    }

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return null;
}
