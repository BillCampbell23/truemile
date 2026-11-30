'use client';

import type { CSSProperties } from 'react';
import type { Verdict } from '@/lib/economics';
import { GlowStat } from './GlowStat';

export interface VerdictCardProps {
  verdict: Verdict;
  /** The verdict word, e.g. "TAKE IT". */
  word: string;
  /** Real net $ per total mile (animated GlowStat). */
  netPerTotalMile: number;
  /** Preformatted net profit, e.g. "$1,409.42". */
  netProfitDisplay: string;
  /** Preformatted total miles, e.g. "1,008". */
  totalMilesDisplay: string;
  /** Real margin vs the green floor (netPerTotalMile − greenMinNetPerMile). */
  vsFloor: number;
}

interface VerdictStyle {
  field: CSSProperties;
  eyebrow: string;
  border: string;
  green: boolean;
}

const STYLES: Record<Verdict, VerdictStyle> = {
  green: {
    field: { background: 'radial-gradient(135% 80% at 50% -12%, rgb(16 185 129 / 0.5), #06231a 60%)' },
    eyebrow: 'text-emerald-200/80',
    border: 'rgb(62 230 160 / 0.55)',
    green: true,
  },
  yellow: {
    field: { background: 'radial-gradient(135% 80% at 50% -12%, rgb(245 158 11 / 0.42), #241804 60%)' },
    eyebrow: 'text-amber-200/80',
    border: 'rgb(245 158 11 / 0.5)',
    green: false,
  },
  red: {
    field: { background: 'radial-gradient(135% 80% at 50% -12%, rgb(239 68 68 / 0.42), #240d0d 60%)' },
    eyebrow: 'text-red-200/80',
    border: 'rgb(239 68 68 / 0.5)',
    green: false,
  },
};

function fmtVsFloor(n: number): string {
  const sign = n >= 0 ? '+' : '-';
  return `${sign}$${Math.abs(n).toFixed(2)}`;
}

/**
 * The cinematic verdict hero: full radial color-field (green/amber/crimson),
 * grain, top glow blob, huge verdict word, a GlowStat for net/total mile, and
 * a meta row (net profit / total miles / vs-floor margin). Purely presentational
 * — all figures are computed upstream by the untouched economics brain. The
 * caller re-keys this element by verdict so the scale + glow-pulse reveal
 * replays whenever the verdict changes.
 */
export function VerdictCard({
  verdict,
  word,
  netPerTotalMile,
  netProfitDisplay,
  totalMilesDisplay,
  vsFloor,
}: VerdictCardProps) {
  const s = STYLES[verdict];

  return (
    <div
      className="tm-verdict-reveal relative overflow-hidden rounded-[26px] p-[1.5px]"
      style={{ background: `linear-gradient(160deg, ${s.border}, rgb(255 255 255 / 0.06) 42%, transparent 76%)` }}
    >
      <div className="relative overflow-hidden rounded-[24.5px] px-6 py-7" style={s.field}>
        {/* Grain + one-shot glow pulse, both re-keyed with the card. */}
        <div aria-hidden className="tm-grain !absolute" style={{ opacity: 0.06 }} />
        <div
          aria-hidden
          className="tm-verdict-pulse pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(60% 45% at 50% 0%, rgb(255 255 255 / 0.35), transparent 70%)' }}
        />

        <div className="relative">
          <p className={`text-[11px] font-medium uppercase tracking-[0.22em] ${s.eyebrow}`}>
            Verdict · {word}
          </p>

          <p className="mt-3 text-6xl font-extrabold leading-none tracking-tight text-white">{word}</p>

          <div className="mt-6">
            <GlowStat
              value={netPerTotalMile}
              format="money"
              className="text-5xl"
              plain={!s.green}
              suffix="net / total mile"
              suffixClassName={s.green ? 'text-emerald-200/70 text-base' : 'text-white/55 text-base'}
            />
          </div>

          <div className="mt-6 h-px w-full bg-white/12" />

          <dl className="mt-5 grid grid-cols-3 gap-3">
            <div>
              <dt className="text-sm text-white/55">Net profit</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums text-white">{netProfitDisplay}</dd>
            </div>
            <div>
              <dt className="text-sm text-white/55">Total miles</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums text-white">{totalMilesDisplay}</dd>
            </div>
            <div className="text-right">
              <dt className="text-sm text-white/55">vs floor</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums text-white">{fmtVsFloor(vsFloor)}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
