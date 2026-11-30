'use client';

import { useEffect, useState } from 'react';

/**
 * Reactive connectivity flag for gating network-only controls (the mileage
 * and GPS lookups on Load Check). The verdict itself never depends on this
 * — Load Check computes offline by design; this only stops the driver from
 * tapping a button that cannot possibly answer.
 *
 * Starts optimistically `true` and corrects on mount: the server has no
 * navigator, so seeding from `navigator.onLine` directly would hydrate
 * mismatched.
 */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();

    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  return online;
}
