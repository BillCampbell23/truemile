'use client';

import { useMemo, useState, useTransition, type ChangeEvent } from 'react';
import { evaluateLoad, trueCostPerMile, type CpmBreakdown, type LoadEvaluation, type Verdict } from '@/lib/economics';
import { DEFAULT_DEADHEAD_FRAC } from '@/lib/thresholds/thresholds';
import { useEconomics } from '@/components/economics/EconomicsProvider';
import { enqueue, type LoadSavePayload, type SaveLoadStatus } from '@/lib/offline/loadQueue';
import { preventWheelChange } from '@/lib/ui/numberInput';
import { formatMoney } from '@/components/ui/money';
import { Aura, Grain } from '@/components/elite/Overlays';
import { VerdictCard } from '@/components/elite/VerdictCard';
import { useCurrentPosition } from '@/lib/hooks/useCurrentPosition';
import { useOnline } from '@/lib/hooks/useOnline';
import { isValidLoadInput, isValidTolls } from './validation';
import {
  lookupDeadheadMiles,
  lookupMiles,
  lookupPlaceLabelAt,
  saveLoad,
  type LookupMilesResult,
} from './actions';

/** Blank/whitespace-only parses to NaN (not 0) — matches SettingsForm so "not entered yet" never reads as zero. */
function parseNum(value: string): number {
  const trimmed = value.trim();
  if (trimmed === '') return NaN;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : NaN;
}

const STATUS_LABEL: Record<SaveLoadStatus, string> = {
  passed: 'Passed',
  quoted: 'Quoted',
  accepted: 'Accepted',
};

const SAVE_BUTTONS: readonly SaveLoadStatus[] = ['passed', 'quoted', 'accepted'];

/** Verdict word shown as the hero headline. Colors/field live in VerdictCard. */
const VERDICT_WORD: Record<Verdict, string> = {
  green: 'TAKE IT',
  yellow: 'THIN',
  red: 'WALK AWAY',
};

function BigField({
  id,
  label,
  value,
  onChange,
  prefix,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  prefix?: string;
  placeholder?: string;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 transition-colors duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] focus-within:border-emerald-400/40 focus-within:ring-2 focus-within:ring-emerald-400/12">
      <label htmlFor={id} className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
        {label}
      </label>
      <div className="mt-1 flex items-baseline">
        {prefix && <span className="mr-1 text-2xl font-semibold text-zinc-500">{prefix}</span>}
        <input
          id={id}
          name={id}
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          value={value}
          onChange={onChange}
          onWheel={preventWheelChange}
          placeholder={placeholder ?? '0'}
          className="min-h-[48px] w-full bg-transparent text-3xl font-semibold tabular-nums text-zinc-50 placeholder:text-zinc-700 focus:outline-none"
        />
      </div>
    </div>
  );
}

function money(value: number): string {
  return `$${value.toFixed(2)}`;
}

export function LoadCheckForm() {
  const { economics, thresholds, truckId } = useEconomics();

  const [rate, setRate] = useState('');
  const [loadedMiles, setLoadedMiles] = useState('');
  const [deadheadMiles, setDeadheadMiles] = useState('');
  const [deadheadTouched, setDeadheadTouched] = useState(false);
  const [tollsOpen, setTollsOpen] = useState(false);
  const [tolls, setTolls] = useState('');
  const [breakdownOpen, setBreakdownOpen] = useState(false);

  const [pendingStatus, setPendingStatus] = useState<SaveLoadStatus | null>(null);
  const [saveMessage, setSaveMessage] = useState<{ tone: 'success' | 'offline' | 'error'; text: string } | null>(
    null,
  );

  // Task 20 — optional Mapbox mileage lookup. Purely additive: it only ever
  // calls applyLoadedMiles below, the exact same path a manual keystroke in
  // the Loaded mi field takes, so the deadhead prefill/touched-flag/verdict
  // recompute behave identically whether the number came from typing or
  // from a lookup.
  const [mileageOpen, setMileageOpen] = useState(false);
  const [pickup, setPickup] = useState('');
  const [delivery, setDelivery] = useState('');
  const [mileagePending, startMileageTransition] = useTransition();
  const [mileageResult, setMileageResult] = useState<LookupMilesResult | null>(null);

  // GPS. Three distinct outputs, deliberately kept separate so the driver
  // always knows which number came from where:
  //   1. gpsLabel      — the "you are here" readout. Fills nothing.
  //   2. pickupFromGps — tags the Pickup field as GPS-sourced; cleared the
  //                      instant they type, so an edited value never keeps
  //                      claiming to be their location.
  //   3. deadheadSource— marks Deadhead as routed rather than the 12% guess.
  const online = useOnline();
  const position = useCurrentPosition();
  const [gpsLabel, setGpsLabel] = useState<string | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsPending, startGpsTransition] = useTransition();
  const [pickupFromGps, setPickupFromGps] = useState(false);
  const [deadheadPending, startDeadheadTransition] = useTransition();
  const [deadheadResult, setDeadheadResult] = useState<LookupMilesResult | null>(null);
  const [deadheadFromGps, setDeadheadFromGps] = useState(false);

  function resetForm() {
    setRate('');
    setLoadedMiles('');
    setDeadheadMiles('');
    setDeadheadTouched(false);
    setTolls('');
    setTollsOpen(false);
    setBreakdownOpen(false);
    setPickup('');
    setDelivery('');
    setMileageResult(null);
    setMileageOpen(false);
    setGpsLabel(null);
    setGpsError(null);
    setPickupFromGps(false);
    setDeadheadResult(null);
    setDeadheadFromGps(false);
    position.reset();
  }

  function handleRateChange(event: ChangeEvent<HTMLInputElement>) {
    setRate(event.target.value);
    setSaveMessage(null);
  }

  // Shared by the manual Loaded mi input AND the Mapbox lookup result, so
  // both paths trigger the exact same deadhead auto-prefill/touched-flag
  // behavior — never bypass this for the lookup.
  function applyLoadedMiles(value: string) {
    setLoadedMiles(value);
    setSaveMessage(null);

    // Deadhead auto-prefills from loaded miles UNTIL the driver edits it
    // directly — the touched flag below is the only thing that stops this.
    if (!deadheadTouched) {
      const n = parseNum(value);
      setDeadheadMiles(Number.isFinite(n) && n > 0 ? String(Math.round(n * DEFAULT_DEADHEAD_FRAC)) : '');
    }
  }

  function handleLoadedMilesChange(event: ChangeEvent<HTMLInputElement>) {
    applyLoadedMiles(event.target.value);
  }

  function handleCalculateMiles() {
    if (pickup.trim() === '' || delivery.trim() === '') return;
    startMileageTransition(async () => {
      const res = await lookupMiles(pickup, delivery);
      setMileageResult(res);
      if (res.ok) {
        applyLoadedMiles(String(res.miles));
      }
    });
  }

  function handlePickupChange(value: string) {
    setPickup(value);
    // Typing invalidates the GPS provenance tag — the field no longer holds
    // what the phone reported, so it must stop claiming it does.
    setPickupFromGps(false);
    // A routed deadhead was measured TO the old pickup. Changing the pickup
    // makes that number stale, so drop the "routed" label (the value itself
    // stays — it's still better than nothing — but it stops claiming to be
    // a route to this pickup).
    setDeadheadFromGps(false);
    setDeadheadResult(null);
  }

  /** Locate, then reverse-geocode into the "you are here" readout + Pickup. */
  function handleUseMyLocation() {
    setGpsError(null);
    startGpsTransition(async () => {
      const coords = await position.request();
      if (!coords) {
        setGpsError(
          position.status === 'denied'
            ? 'Location permission is off — enter pickup manually.'
            : "Couldn't get your location — enter pickup manually.",
        );
        return;
      }

      const res = await lookupPlaceLabelAt(coords.lat, coords.lng);
      if (!res.ok) {
        setGpsError("Couldn't name your location — enter pickup manually.");
        return;
      }

      setGpsLabel(res.label);
      setPickup(res.label);
      setPickupFromGps(true);
      setSaveMessage(null);
    });
  }

  /**
   * Routes current position -> pickup for a REAL deadhead number.
   * Sets deadheadTouched so the 12%-of-loaded-miles auto-prefill stops
   * overwriting it — without this the routed number silently disappears the
   * next time loaded miles change.
   */
  function handleDeadheadFromLocation() {
    if (pickup.trim() === '') return;
    setGpsError(null);
    startDeadheadTransition(async () => {
      // Always re-request rather than reusing `position.coords`: a driver
      // may have located at the shipper hours ago and moved 200 miles since.
      // The hook's maximumAge (60s) still lets the browser serve a genuinely
      // fresh cached fix without a new GPS lock.
      const coords = await position.request();
      if (!coords) {
        setGpsError(
          position.status === 'denied'
            ? 'Location permission is off — enter deadhead manually.'
            : "Couldn't get your location — enter deadhead manually.",
        );
        return;
      }

      const res = await lookupDeadheadMiles(coords.lat, coords.lng, pickup);
      setDeadheadResult(res);
      if (res.ok) {
        setDeadheadTouched(true);
        setDeadheadFromGps(true);
        setDeadheadMiles(String(res.miles));
        setSaveMessage(null);
      }
    });
  }

  function handleDeadheadMilesChange(event: ChangeEvent<HTMLInputElement>) {
    setDeadheadTouched(true);
    setDeadheadFromGps(false);
    setDeadheadResult(null);
    setDeadheadMiles(event.target.value);
    setSaveMessage(null);
  }

  function handleTollsChange(event: ChangeEvent<HTMLInputElement>) {
    setTolls(event.target.value);
    setSaveMessage(null);
  }

  const parsedRate = parseNum(rate);
  const parsedLoadedMiles = parseNum(loadedMiles);
  const parsedDeadheadMiles = parseNum(deadheadMiles);
  // Tolls are optional: not opened, or opened-but-blank, both mean "no tolls" (0) rather than invalid.
  const parsedTolls = !tollsOpen || tolls.trim() === '' ? 0 : parseNum(tolls);

  const inputsValid =
    isValidLoadInput(parsedRate, parsedLoadedMiles, parsedDeadheadMiles) && isValidTolls(parsedTolls);

  // Economics comes from context/localStorage only — never fetched here. If
  // it's somehow invalid (shouldn't happen: server bootstrap validates it),
  // fail closed to the neutral state rather than let the brain throw.
  const cpm: CpmBreakdown | null = useMemo(() => {
    try {
      return trueCostPerMile(economics);
    } catch {
      return null;
    }
  }, [economics]);

  // The brain THROWS on invalid input — never call it until the guard passes.
  const evaluation: LoadEvaluation | null = useMemo(() => {
    if (!cpm || !inputsValid) return null;
    try {
      return evaluateLoad(
        { rate: parsedRate, loadedMiles: parsedLoadedMiles, deadheadMiles: parsedDeadheadMiles, tolls: parsedTolls },
        cpm,
        thresholds,
      );
    } catch {
      return null;
    }
  }, [cpm, inputsValid, parsedRate, parsedLoadedMiles, parsedDeadheadMiles, parsedTolls, thresholds]);

  const canSave = evaluation !== null && cpm !== null && pendingStatus === null;

  async function handleSave(status: SaveLoadStatus) {
    if (!canSave || !evaluation || !cpm) return;

    setPendingStatus(status);
    setSaveMessage(null);

    const payload: LoadSavePayload = {
      truckId,
      rate: parsedRate,
      loadedMiles: parsedLoadedMiles,
      deadheadMiles: parsedDeadheadMiles,
      tolls: parsedTolls,
      status,
      verdict: evaluation.verdict,
      netProfit: evaluation.netProfit,
      netPerTotalMile: evaluation.netPerTotalMile,
      cpmSnapshot: { cpm, thresholds },
    };

    const knownOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    if (knownOffline) {
      enqueue(payload);
      resetForm();
      setSaveMessage({ tone: 'offline', text: "Saved offline — will sync when you're back on signal." });
      setPendingStatus(null);
      return;
    }

    try {
      const res = await saveLoad(payload);
      if (res.ok) {
        resetForm();
        setSaveMessage({ tone: 'success', text: `Saved as ${STATUS_LABEL[status]}.` });
      } else {
        setSaveMessage({ tone: 'error', text: res.error });
      }
    } catch {
      // Fetch itself failed (offline, DNS, captive portal) — never lose the decision, queue it.
      enqueue(payload);
      resetForm();
      setSaveMessage({ tone: 'offline', text: "Saved offline — will sync when you're back on signal." });
    } finally {
      setPendingStatus(null);
    }
  }

  // "vs floor" margin — how far net/total mile clears the green threshold.
  // Derived entirely from values already on the client (no new fetch).
  const vsFloor = evaluation ? evaluation.netPerTotalMile - thresholds.greenMinNetPerMile : 0;

  return (
    <div className="relative flex flex-col gap-6 px-4 py-8">
      <Aura />
      <Grain />
      <div className="relative z-10 flex flex-col gap-6">
        <div className="tm-rise">
          <span className="tm-eyebrow">
            <span
              aria-hidden
              className="h-1.5 w-1.5 rounded-full bg-verdict-green shadow-[0_0_8px_rgba(16,185,129,0.9)]"
            />
            Check a load
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight">Check a load</h1>
          <p className="mt-1.5 text-sm text-zinc-400">Rate and miles in — the honest verdict, even with no signal.</p>
        </div>

        <div className="flex flex-col gap-3">
          {!mileageOpen ? (
            <button
              type="button"
              onClick={() => setMileageOpen(true)}
              className="tm-press min-h-[48px] self-start rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-zinc-300 hover:text-zinc-100"
            >
              Look up miles
            </button>
          ) : (
            <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                  Look up miles
                </span>
                <button
                  type="button"
                  onClick={() => setMileageOpen(false)}
                  className="text-xs font-medium text-zinc-500 hover:text-zinc-300"
                >
                  Hide
                </button>
              </div>
              {/* 1. GPS READOUT — informational only, fills nothing. */}
              {gpsLabel && (
                <p className="flex items-center gap-1.5 text-xs text-zinc-300">
                  <span aria-hidden>📍</span>
                  <span className="text-zinc-500">You are here —</span>
                  <span className="font-medium">{gpsLabel}</span>
                </p>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <input
                    id="pickup"
                    name="pickup"
                    type="text"
                    value={pickup}
                    onChange={(event) => handlePickupChange(event.target.value)}
                    placeholder="Pickup"
                    className="min-h-[44px] w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-zinc-50 placeholder:text-zinc-600 focus:border-emerald-400/40 focus:outline-none focus:ring-2 focus:ring-emerald-400/12"
                  />
                  {/* 2. PICKUP PROVENANCE TAG — clears the moment they type. */}
                  {pickupFromGps && (
                    <span className="self-start rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-emerald-300">
                      from GPS
                    </span>
                  )}
                </div>
                <input
                  id="delivery"
                  name="delivery"
                  type="text"
                  value={delivery}
                  onChange={(event) => setDelivery(event.target.value)}
                  placeholder="Delivery"
                  className="min-h-[44px] w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-zinc-50 placeholder:text-zinc-600 focus:border-emerald-400/40 focus:outline-none focus:ring-2 focus:ring-emerald-400/12"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCalculateMiles}
                  disabled={!online || mileagePending || pickup.trim() === '' || delivery.trim() === ''}
                  className="tm-press min-h-[44px] rounded-lg border border-white/10 bg-white/[0.06] px-4 py-2 text-sm font-medium text-zinc-100 hover:bg-white/[0.1] disabled:opacity-40"
                >
                  {mileagePending ? 'Calculating…' : 'Calculate'}
                </button>
                <button
                  type="button"
                  onClick={handleUseMyLocation}
                  disabled={!online || gpsPending}
                  className="tm-press min-h-[44px] rounded-lg border border-white/10 bg-white/[0.06] px-4 py-2 text-sm font-medium text-zinc-100 hover:bg-white/[0.1] disabled:opacity-40"
                >
                  {gpsPending ? 'Locating…' : '📍 Use my location'}
                </button>
                <button
                  type="button"
                  onClick={handleDeadheadFromLocation}
                  disabled={!online || deadheadPending || pickup.trim() === ''}
                  className="tm-press min-h-[44px] rounded-lg border border-white/10 bg-white/[0.06] px-4 py-2 text-sm font-medium text-zinc-100 hover:bg-white/[0.1] disabled:opacity-40"
                >
                  {deadheadPending ? 'Routing…' : 'Deadhead from my location'}
                </button>
              </div>

              {!online && <p className="text-xs text-zinc-500">needs signal — enter miles manually</p>}

              {/* Truck-legal vs car estimate, never left ambiguous. */}
              {mileageResult?.ok &&
                (mileageResult.source === 'truck' ? (
                  <p className="text-xs text-emerald-300">~{mileageResult.miles} mi · truck-legal route</p>
                ) : (
                  <p className="text-xs text-amber-300">
                    ~{mileageResult.miles} mi · car estimate — not truck-legal
                  </p>
                ))}
              {mileageResult && !mileageResult.ok && (
                <p className="text-xs text-zinc-500">couldn&apos;t calculate — enter miles manually</p>
              )}
              {deadheadResult && !deadheadResult.ok && (
                <p className="text-xs text-zinc-500">couldn&apos;t route deadhead — enter it manually</p>
              )}
              {gpsError && <p className="text-xs text-zinc-500">{gpsError}</p>}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <BigField id="rate" label="Rate" value={rate} onChange={handleRateChange} prefix="$" />
            <BigField id="loadedMiles" label="Loaded mi" value={loadedMiles} onChange={handleLoadedMilesChange} />
          </div>

          <div className="flex flex-col gap-1.5">
            <BigField
              id="deadheadMiles"
              label="Deadhead mi"
              value={deadheadMiles}
              onChange={handleDeadheadMilesChange}
            />
            {/* 3. DEADHEAD PROVENANCE — routed-from-GPS replaces the 12% guess. */}
            {deadheadFromGps && deadheadResult?.ok ? (
              <p className="text-xs text-emerald-300">
                📍 Routed from your location — {deadheadResult.miles} mi
                {deadheadResult.source === 'driving' && ' (car estimate)'}
              </p>
            ) : (
              !deadheadTouched &&
              deadheadMiles !== '' && (
                <p className="text-xs text-zinc-400">
                  Auto-filled at {Math.round(DEFAULT_DEADHEAD_FRAC * 100)}% of loaded miles — edit to override.
                </p>
              )
            )}
          </div>

          {!tollsOpen ? (
            <button
              type="button"
              onClick={() => setTollsOpen(true)}
              className="tm-press min-h-[48px] self-start rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-zinc-300 hover:text-zinc-100"
            >
              + tolls
            </button>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 transition-colors focus-within:border-emerald-400/40 focus-within:ring-2 focus-within:ring-emerald-400/12">
              <label htmlFor="tolls" className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                Tolls
              </label>
              <div className="mt-1 flex items-baseline">
                <span className="mr-1 text-lg font-semibold text-zinc-400">$</span>
                <input
                  id="tolls"
                  name="tolls"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={tolls}
                  onChange={handleTollsChange}
                  onWheel={preventWheelChange}
                  placeholder="0"
                  className="min-h-[48px] w-full bg-transparent text-lg tabular-nums text-zinc-50 placeholder:text-zinc-700 focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {evaluation ? (
          <div key={evaluation.verdict} className="flex flex-col gap-4">
            <VerdictCard
              verdict={evaluation.verdict}
              word={VERDICT_WORD[evaluation.verdict]}
              netPerTotalMile={evaluation.netPerTotalMile}
              netProfitDisplay={formatMoney(evaluation.netProfit)}
              totalMilesDisplay={evaluation.totalMiles.toLocaleString('en-US')}
              vsFloor={vsFloor}
            />

            <div className="tm-bezel px-5 py-4">
              <button
                type="button"
                onClick={() => setBreakdownOpen((v) => !v)}
                className="tm-press min-h-[48px] text-sm font-medium text-zinc-300 underline-offset-4 hover:underline"
                aria-expanded={breakdownOpen}
              >
                {breakdownOpen ? 'Hide' : 'Show'} where the money goes
              </button>

              {breakdownOpen && (
                <dl className="mt-3 flex flex-col gap-1.5 border-t border-white/10 pt-3 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Fixed costs</dt>
                    <dd className="tabular-nums text-zinc-200">{money(evaluation.breakdown.fixedCost)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Fuel</dt>
                    <dd className="tabular-nums text-zinc-200">{money(evaluation.breakdown.fuelCost)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Maintenance reserve</dt>
                    <dd className="tabular-nums text-zinc-200">{money(evaluation.breakdown.reserveCost)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-400">Tolls</dt>
                    <dd className="tabular-nums text-zinc-200">{money(evaluation.breakdown.tolls)}</dd>
                  </div>
                  <div className="mt-1 flex justify-between border-t border-white/10 pt-1.5 font-semibold">
                    <dt className="text-zinc-200">Total cost</dt>
                    <dd className="tabular-nums text-zinc-50">{money(evaluation.cost)}</dd>
                  </div>
                </dl>
              )}
            </div>
          </div>
        ) : (
          <div className="tm-bezel flex flex-col items-center gap-2 px-5 py-10 text-center">
            <span className="tm-eyebrow">Awaiting input</span>
            <p className="text-sm text-zinc-400">Enter rate and loaded miles to see the verdict.</p>
          </div>
        )}

        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-2">
            {SAVE_BUTTONS.map((status) => {
              const primary = status === 'accepted';
              return (
                <button
                  key={status}
                  type="button"
                  disabled={!canSave}
                  onClick={() => handleSave(status)}
                  className={
                    primary
                      ? 'tm-cta tm-press min-h-[48px] rounded-2xl px-4 py-3.5 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300/60 disabled:opacity-40 disabled:shadow-none'
                      : 'tm-press min-h-[48px] rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-3.5 text-sm font-semibold text-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verdict-green/40 disabled:opacity-40'
                  }
                >
                  {pendingStatus === status ? 'Saving…' : STATUS_LABEL[status]}
                </button>
              );
            })}
          </div>

          {saveMessage && (
            <p
              role="status"
              className={`text-sm ${
                saveMessage.tone === 'success'
                  ? 'text-emerald-400'
                  : saveMessage.tone === 'offline'
                    ? 'text-zinc-300'
                    : 'text-red-400'
              }`}
            >
              {saveMessage.text}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
