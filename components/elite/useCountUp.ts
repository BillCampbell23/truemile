'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** SSR-safe layout effect — avoids the React "useLayoutEffect on the server" warning. */
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const EASE_OUT = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Presentational count-up. Returns a number that animates 0 → `target` once on
 * mount (and again whenever `target` changes). Purely cosmetic: the initial
 * render (SSR + first client render) emits the real `target`, so there is no
 * hydration mismatch and no-JS / reduced-motion users see the true value with
 * no animation. Honors `prefers-reduced-motion` via matchMedia.
 */
export function useCountUp(target: number, durationMs = 900): number {
  const [display, setDisplay] = useState(target);
  const frame = useRef<number | null>(null);

  useIsoLayoutEffect(() => {
    // No window (SSR) → nothing to animate; render already shows `target`.
    if (typeof window === 'undefined') return;

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !Number.isFinite(target)) {
      setDisplay(target);
      return;
    }

    const start = performance.now();
    const from = 0;
    // Commit the start value before paint so no flash of the final number.
    setDisplay(from);

    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / durationMs);
      setDisplay(from + (target - from) * EASE_OUT(p));
      if (p < 1) {
        frame.current = window.requestAnimationFrame(tick);
      } else {
        setDisplay(target);
      }
    };
    frame.current = window.requestAnimationFrame(tick);

    return () => {
      if (frame.current !== null) window.cancelAnimationFrame(frame.current);
    };
  }, [target, durationMs]);

  return display;
}
