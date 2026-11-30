'use client';

import { useEffect, useState } from 'react';
import { fmt, type NumFormat } from './formats';
import { useCountUp } from './useCountUp';

export interface GaugeRingProps {
  /** Center value (real, computed upstream). */
  value: number;
  /** Serializable format preset (RSC-safe). */
  format: NumFormat;
  /** Real 0..1 fill fraction (clamped). Derived from real values by the caller. */
  fraction: number;
  /** Red ring + center when true (e.g. negative reserve). */
  danger?: boolean;
  size?: number;
}

/**
 * SVG circular progress ring. Stroke fills on mount via a CSS transition on
 * stroke-dashoffset (reduced-motion → snaps, no animation). Center shows the
 * count-up value. Pure presentation — the fraction is supplied, never guessed.
 */
export function GaugeRing({ value, format, fraction, danger = false, size = 168 }: GaugeRingProps) {
  const stroke = 12;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, Number.isFinite(fraction) ? fraction : 0));

  // Start empty, fill after mount so the transition runs.
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setFilled(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const offset = filled ? circ * (1 - clamped) : circ;
  const color = danger ? 'var(--verdict-red)' : 'var(--em-bright)';
  const displayed = useCountUp(value);

  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(255 255 255 / 0.07)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{
            transition: 'stroke-dashoffset 1.1s var(--tm-ease)',
            filter: `drop-shadow(0 0 10px ${danger ? 'rgb(239 68 68 / 0.55)' : 'rgb(16 185 129 / 0.6)'})`,
          }}
        />
      </svg>
      <span
        className={`absolute text-2xl font-semibold tabular-nums tracking-tight ${
          danger ? 'text-red-300' : 'text-zinc-50'
        }`}
      >
        {fmt(format, displayed)}
      </span>
    </div>
  );
}
