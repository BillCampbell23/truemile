'use client';

import { useState, useTransition, type ChangeEvent, type FormEvent } from 'react';
import type { LoadRow as LoadTableRow } from '@/lib/db/types';
import type { Verdict } from '@/lib/economics';
import { formatMoney, formatPerMile } from '@/components/ui/money';
import { preventWheelChange } from '@/lib/ui/numberInput';
import { GlowStat } from '@/components/elite/GlowStat';
import { GradientButton } from '@/components/elite/GradientButton';
import { changeStatus, markCompleted, type MarkCompletedActuals } from './actions';

const STATUS_LABEL: Record<string, string> = {
  quoted: 'Quoted',
  accepted: 'Accepted',
  completed: 'Completed',
  passed: 'Passed',
};

const STATUS_BADGE_CLASS: Record<string, string> = {
  quoted: 'bg-white/8 text-zinc-300 ring-1 ring-inset ring-white/10',
  accepted: 'bg-sky-500/15 text-sky-300 ring-1 ring-inset ring-sky-500/25',
  completed: 'bg-verdict-green/15 text-emerald-300 ring-1 ring-inset ring-verdict-green/25',
  passed: 'bg-white/5 text-zinc-500 ring-1 ring-inset ring-white/5',
};

const VERDICT_DOT_CLASS: Record<Verdict, string> = {
  green: 'bg-verdict-green',
  yellow: 'bg-verdict-yellow',
  red: 'bg-verdict-red',
};

/** Verdict-tinted chip on each row — same color language as the Check verdict hero. */
const VERDICT_CHIP_CLASS: Record<Verdict, string> = {
  green: 'bg-verdict-green/15 text-emerald-300 ring-1 ring-inset ring-verdict-green/25',
  yellow: 'bg-verdict-yellow/15 text-amber-300 ring-1 ring-inset ring-verdict-yellow/25',
  red: 'bg-verdict-red/15 text-red-300 ring-1 ring-inset ring-verdict-red/25',
};

const NUMBER_INPUT_CLASS =
  'min-h-[48px] rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-base text-zinc-50 placeholder:text-zinc-600 transition-colors duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] focus:border-verdict-green/60 focus:outline-none focus:ring-2 focus:ring-verdict-green/20';

const SECONDARY_BTN_CLASS =
  'tm-press min-h-[48px] flex-1 rounded-2xl border border-white/10 bg-white/[0.05] py-3 text-sm font-semibold text-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verdict-green/40 disabled:opacity-50';

/** PostgREST may serialize `numeric` as a string; null passes through unchanged. */
function toNumber(value: number | string | null): number | null {
  if (value === null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function isVerdict(value: string | null): value is Verdict {
  return value === 'green' || value === 'yellow' || value === 'red';
}

/** Blank parses to undefined (leave the quoted value alone), matching the "each field optional" contract. */
function parseOptionalNum(value: string): number | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : undefined;
}

interface LoadRowProps {
  load: LoadTableRow;
}

/**
 * A single load's collapsed summary + expandable detail/actions. Client
 * component because it owns expand/collapse and form state, but every
 * number it shows (net profit, net/mi, verdict) comes straight off the
 * stored snapshot on `load` — never recomputed here (see Task 10 brief).
 */
export function LoadRow({ load }: LoadRowProps) {
  const [expanded, setExpanded] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [actualRate, setActualRate] = useState(String(load.rate));
  const [actualLoadedMiles, setActualLoadedMiles] = useState(String(load.loaded_miles));
  const [actualDeadheadMiles, setActualDeadheadMiles] = useState(String(load.deadhead_miles));

  const rate = toNumber(load.rate) ?? 0;
  const loadedMiles = toNumber(load.loaded_miles) ?? 0;
  const deadheadMiles = toNumber(load.deadhead_miles) ?? 0;
  const netProfit = toNumber(load.net_profit);
  const netPerTotalMile = toNumber(load.net_per_total_mile);
  const verdict = isVerdict(load.verdict) ? load.verdict : null;

  const actualRateNum = toNumber(load.actual_rate);
  const actualLoadedMilesNum = toNumber(load.actual_loaded_miles);
  const actualDeadheadMilesNum = toNumber(load.actual_deadhead_miles);
  const hasActuals = actualRateNum !== null || actualLoadedMilesNum !== null || actualDeadheadMilesNum !== null;

  const title =
    load.origin && load.destination ? `${load.origin} → ${load.destination}` : `Load · ${formatDate(load.created_at)}`;

  function runStatusChange(status: 'accepted' | 'passed') {
    setError(null);
    startTransition(async () => {
      const res = await changeStatus(load.id, status);
      if (!res.ok) setError(res.error);
    });
  }

  function handleCompleteSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const actuals: MarkCompletedActuals = {
      actualRate: parseOptionalNum(actualRate),
      actualLoadedMiles: parseOptionalNum(actualLoadedMiles),
      actualDeadheadMiles: parseOptionalNum(actualDeadheadMiles),
    };

    startTransition(async () => {
      const res = await markCompleted(load.id, actuals);
      if (res.ok) {
        setCompleting(false);
      } else {
        setError(res.error);
      }
    });
  }

  return (
    <li className="tm-bezel overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="tm-press flex w-full items-center justify-between gap-3 px-4 py-4 text-left active:bg-white/5"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold text-zinc-50">{title}</p>
          <p className="mt-0.5 text-sm text-zinc-400">
            {formatMoney(rate)} · {loadedMiles}mi + {deadheadMiles}mi dh
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_BADGE_CLASS[load.status] ?? 'bg-white/8 text-zinc-300'}`}>
            {STATUS_LABEL[load.status] ?? load.status}
          </span>
          {verdict && (
            <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums ${VERDICT_CHIP_CLASS[verdict]}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${VERDICT_DOT_CLASS[verdict]}`} />
              {netPerTotalMile !== null ? formatPerMile(netPerTotalMile) : STATUS_LABEL[load.status]}
            </span>
          )}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-white/10 px-4 py-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-3">
              <p className="text-[10px] font-medium uppercase tracking-[0.15em] text-zinc-500">Net profit</p>
              <div className="mt-1">
                {netProfit !== null ? (
                  <GlowStat value={netProfit} format="money" className="text-2xl" />
                ) : (
                  <span className="text-2xl font-bold text-zinc-500">—</span>
                )}
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-3">
              <p className="text-[10px] font-medium uppercase tracking-[0.15em] text-zinc-500">Net per mile</p>
              <div className="mt-1">
                {netPerTotalMile !== null ? (
                  <GlowStat value={netPerTotalMile} format="permile" className="text-2xl" plain={!verdict || verdict !== 'green'} />
                ) : (
                  <span className="text-2xl font-bold text-zinc-500">—</span>
                )}
              </div>
            </div>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div className="col-span-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">Rate &amp; miles</dt>
              <dd className="mt-0.5 text-zinc-200">
                {formatMoney(rate)} · {loadedMiles}mi loaded + {deadheadMiles}mi deadhead
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">Created</dt>
              <dd className="mt-0.5 text-zinc-200">{formatDate(load.created_at)}</dd>
            </div>
          </dl>

          {load.status === 'completed' && (
            <div className="mt-4 border-t border-white/10 pt-3 text-sm">
              <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Completed</p>
              <p className="mt-0.5 text-zinc-200">{load.completed_at ? formatDate(load.completed_at) : '—'}</p>
              {hasActuals && (
                <p className="mt-2 text-zinc-400">
                  Actuals: {actualRateNum !== null ? formatMoney(actualRateNum) : '—'} ·{' '}
                  {actualLoadedMilesNum !== null ? `${actualLoadedMilesNum}mi` : '—'} loaded +{' '}
                  {actualDeadheadMilesNum !== null ? `${actualDeadheadMilesNum}mi` : '—'} deadhead
                </p>
              )}
            </div>
          )}

          {load.status === 'quoted' && (
            <div className="mt-4 flex gap-2">
              <GradientButton
                type="button"
                disabled={isPending}
                onClick={() => runStatusChange('accepted')}
                className="min-h-[48px] flex-1 py-3 text-sm"
              >
                Accept
              </GradientButton>
              <button
                type="button"
                disabled={isPending}
                onClick={() => runStatusChange('passed')}
                className={SECONDARY_BTN_CLASS}
              >
                Pass
              </button>
            </div>
          )}

          {load.status === 'accepted' && !completing && (
            <div className="mt-4 flex gap-2">
              <GradientButton
                type="button"
                disabled={isPending}
                onClick={() => setCompleting(true)}
                className="min-h-[48px] flex-1 py-3 text-sm"
              >
                Mark Completed
              </GradientButton>
              <button
                type="button"
                disabled={isPending}
                onClick={() => runStatusChange('passed')}
                className={SECONDARY_BTN_CLASS}
              >
                Pass
              </button>
            </div>
          )}

          {load.status === 'accepted' && completing && (
            <form
              onSubmit={handleCompleteSubmit}
              className="mt-4 flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3"
            >
              <p className="text-xs text-zinc-400">Actuals are optional — prefilled with the quoted values, edit any that changed.</p>
              <div className="flex flex-col gap-1">
                <label htmlFor={`actualRate-${load.id}`} className="text-xs font-medium text-zinc-300">
                  Actual rate
                </label>
                <input
                  id={`actualRate-${load.id}`}
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={actualRate}
                  onChange={(event: ChangeEvent<HTMLInputElement>) => setActualRate(event.target.value)}
                  onWheel={preventWheelChange}
                  className={NUMBER_INPUT_CLASS}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor={`actualLoadedMiles-${load.id}`} className="text-xs font-medium text-zinc-300">
                  Actual loaded miles
                </label>
                <input
                  id={`actualLoadedMiles-${load.id}`}
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={actualLoadedMiles}
                  onChange={(event: ChangeEvent<HTMLInputElement>) => setActualLoadedMiles(event.target.value)}
                  onWheel={preventWheelChange}
                  className={NUMBER_INPUT_CLASS}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor={`actualDeadheadMiles-${load.id}`} className="text-xs font-medium text-zinc-300">
                  Actual deadhead miles
                </label>
                <input
                  id={`actualDeadheadMiles-${load.id}`}
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={actualDeadheadMiles}
                  onChange={(event: ChangeEvent<HTMLInputElement>) => setActualDeadheadMiles(event.target.value)}
                  onWheel={preventWheelChange}
                  className={NUMBER_INPUT_CLASS}
                />
              </div>
              <div className="flex gap-2">
                <GradientButton
                  type="submit"
                  disabled={isPending}
                  className="min-h-[48px] flex-1 py-3 text-sm"
                >
                  {isPending ? 'Saving…' : 'Save & complete'}
                </GradientButton>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setCompleting(false)}
                  className={SECONDARY_BTN_CLASS}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {error && (
            <p role="alert" className="mt-3 text-sm text-red-400">
              {error}
            </p>
          )}
        </div>
      )}
    </li>
  );
}
