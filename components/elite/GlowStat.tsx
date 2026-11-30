'use client';

import type { ReactNode } from 'react';
import { fmt, type NumFormat } from './formats';
import { useCountUp } from './useCountUp';

export interface GlowStatProps {
  /** The real numeric value (already computed upstream — never derived here). */
  value: number;
  /** Serializable format preset (RSC-safe). */
  format: NumFormat;
  /** Muted trailing unit, e.g. "/mi" or "net / total mile". */
  suffix?: ReactNode;
  /** Tailwind size class for the big figure. */
  className?: string;
  /** Tone override for the suffix. */
  suffixClassName?: string;
  /** Disable the white→mint gradient glow (e.g. plain-white figure). */
  plain?: boolean;
}

/**
 * Big tabular-nums figure with the white→mint gradient + emerald glow. The
 * number counts up from 0 on mount (reduced-motion safe via useCountUp).
 * Pure presentation: value + preset in, markup out — no data, no math.
 */
export function GlowStat({
  value,
  format,
  suffix,
  className = 'text-6xl',
  suffixClassName = 'text-zinc-400',
  plain = false,
}: GlowStatProps) {
  const shown = useCountUp(value);

  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span
        className={`font-bold tabular-nums tracking-tight ${className} ${
          plain ? 'text-zinc-50' : 'tm-glow-text'
        }`}
      >
        {fmt(format, shown)}
      </span>
      {suffix ? (
        <span className={`font-semibold tracking-tight ${suffixClassName}`}>{suffix}</span>
      ) : null}
    </span>
  );
}
