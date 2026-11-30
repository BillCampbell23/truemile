'use client';

import { useMemo, useState, useTransition, type FormEvent } from 'react';
import type { FixedMonthlyCosts, TruckEconomics, VerdictThresholds } from '@/lib/economics';
import { grossHintForNetThreshold, safeTotalCpm } from '@/lib/settings/hints';
import {
  hasEconomicsFormErrors,
  hasTruckProfileErrors,
  validateEconomicsForm,
  validateTruckName,
  validateTruckProfile,
  type EconomicsFormErrors,
  type TruckProfileErrors,
} from '@/lib/settings/validation';
import { formatHeight } from '@/lib/integrations/units';
import { HAZMAT_VALUES, toHazmat, type Hazmat, type TruckProfile } from '@/lib/integrations/truckProfile';
import { preventWheelChange } from '@/lib/ui/numberInput';
import { GradientButton } from '@/components/elite/GradientButton';
import { fetchDieselPrice, saveEconomics, type FetchDieselPriceResult, type SaveEconomicsPayload } from './actions';

interface SettingsFormProps {
  economicsId: string;
  truckId: string;
  truckName: string;
  truckProfile: TruckProfile;
  economics: TruckEconomics;
  thresholds: VerdictThresholds;
}

/** Human labels for HERE's hazmat classes — drivers don't speak camelCase. */
const HAZMAT_LABELS: Record<Hazmat, string> = {
  none: 'None',
  explosive: 'Explosive',
  gas: 'Gas',
  flammable: 'Flammable',
  combustible: 'Combustible',
  organic: 'Organic',
  poison: 'Poison',
  radioactive: 'Radioactive',
  corrosive: 'Corrosive',
  harmfulToWater: 'Harmful to water',
  other: 'Other',
};

/** All form fields as raw strings — lets the user type freely (blank, partial decimals) before we parse/validate. */
interface FormState {
  truckName: string;
  truckNote: string;
  insurance: string;
  permits: string;
  subscriptions: string;
  other: string;
  avgMpg: string;
  fuelPrice: string;
  estMonthlyMiles: string;
  reserveRateCpm: string;
  greenMinNetPerMile: string;
  redMaxNetPerMile: string;
  heightIn: string;
  grossWeightLb: string;
  lengthFt: string;
  axleCount: string;
  hazmat: Hazmat;
}

function toFormState(
  truckName: string,
  truckProfile: TruckProfile,
  economics: TruckEconomics,
  thresholds: VerdictThresholds,
): FormState {
  return {
    truckName,
    heightIn: String(truckProfile.heightIn),
    grossWeightLb: String(truckProfile.grossWeightLb),
    lengthFt: String(truckProfile.lengthFt),
    axleCount: String(truckProfile.axleCount),
    hazmat: truckProfile.hazmat,
    truckNote: String(economics.fixedMonthlyCosts.truckNote),
    insurance: String(economics.fixedMonthlyCosts.insurance),
    permits: String(economics.fixedMonthlyCosts.permits),
    subscriptions: String(economics.fixedMonthlyCosts.subscriptions),
    other: economics.fixedMonthlyCosts.other !== undefined ? String(economics.fixedMonthlyCosts.other) : '',
    avgMpg: String(economics.avgMpg),
    fuelPrice: String(economics.fuelPrice),
    estMonthlyMiles: String(economics.estMonthlyMiles),
    reserveRateCpm: String(economics.reserveRateCpm),
    greenMinNetPerMile: String(thresholds.greenMinNetPerMile),
    redMaxNetPerMile: String(thresholds.redMaxNetPerMile),
  };
}

/** Blank/whitespace-only parses to NaN (not 0) so "left empty" is caught by validation, not silently treated as zero. */
function parseNum(value: string): number {
  const trimmed = value.trim();
  if (trimmed === '') return NaN;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : NaN;
}

function fmtGross(value: number): string {
  return `≈ $${value.toFixed(2)} gross/mi at your current costs & 12% deadhead`;
}

const NUMBER_INPUT_CLASS =
  'w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-base text-zinc-50 placeholder:text-zinc-600 transition-colors duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] focus:border-verdict-green/60 focus:outline-none focus:ring-2 focus:ring-verdict-green/20';

const FIELDSET_CLASS =
  'flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]';

const LEGEND_CLASS = 'px-1 text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-400';

function Field({
  id,
  label,
  value,
  onChange,
  error,
  step = '0.01',
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  step?: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-zinc-300">
        {label}
      </label>
      <input
        id={id}
        name={id}
        type="number"
        inputMode="decimal"
        step={step}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onWheel={preventWheelChange}
        className={NUMBER_INPUT_CLASS}
        aria-invalid={error ? true : undefined}
      />
      {hint && <p className="text-xs text-zinc-500">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

export function SettingsForm({
  economicsId,
  truckId,
  truckName,
  truckProfile,
  economics,
  thresholds,
}: SettingsFormProps) {
  const [form, setForm] = useState<FormState>(() => toFormState(truckName, truckProfile, economics, thresholds));
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  // Task 19 — separate transition so "Use current avg" never blocks/competes with Save.
  const [dieselPending, startDieselTransition] = useTransition();
  const [dieselResult, setDieselResult] = useState<FetchDieselPriceResult | null>(null);

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setResult(null);
  }

  function handleUseCurrentDieselAvg() {
    startDieselTransition(async () => {
      const res = await fetchDieselPrice();
      setDieselResult(res);
      if (res.ok) {
        setField('fuelPrice', String(res.price));
      }
    });
  }

  const parsedFixedMonthlyCosts: FixedMonthlyCosts = useMemo(
    () => ({
      truckNote: parseNum(form.truckNote),
      insurance: parseNum(form.insurance),
      permits: parseNum(form.permits),
      subscriptions: parseNum(form.subscriptions),
      other: form.other.trim() === '' ? undefined : parseNum(form.other),
    }),
    [form.truckNote, form.insurance, form.permits, form.subscriptions, form.other],
  );

  const parsedValues = useMemo(
    () => ({
      fixedMonthlyCosts: parsedFixedMonthlyCosts,
      avgMpg: parseNum(form.avgMpg),
      fuelPrice: parseNum(form.fuelPrice),
      estMonthlyMiles: parseNum(form.estMonthlyMiles),
      reserveRateCpm: parseNum(form.reserveRateCpm),
      greenMinNetPerMile: parseNum(form.greenMinNetPerMile),
      redMaxNetPerMile: parseNum(form.redMaxNetPerMile),
    }),
    [parsedFixedMonthlyCosts, form.avgMpg, form.fuelPrice, form.estMonthlyMiles, form.reserveRateCpm, form.greenMinNetPerMile, form.redMaxNetPerMile],
  );

  // Truck profile — feeds truck-legal routing, NOT the verdict brain. Kept
  // in its own parse/validate pair so a bad height can't be confused with a
  // bad cost, and so Save is blocked for either.
  const parsedProfile: TruckProfile = useMemo(
    () => ({
      heightIn: parseNum(form.heightIn),
      grossWeightLb: parseNum(form.grossWeightLb),
      lengthFt: parseNum(form.lengthFt),
      axleCount: parseNum(form.axleCount),
      hazmat: toHazmat(form.hazmat),
    }),
    [form.heightIn, form.grossWeightLb, form.lengthFt, form.axleCount, form.hazmat],
  );

  const errors: EconomicsFormErrors = useMemo(() => validateEconomicsForm(parsedValues), [parsedValues]);
  const profileErrors: TruckProfileErrors = useMemo(() => validateTruckProfile(parsedProfile), [parsedProfile]);
  const truckNameError = useMemo(() => validateTruckName(form.truckName), [form.truckName]);
  const invalid =
    hasEconomicsFormErrors(errors) || hasTruckProfileErrors(profileErrors) || truckNameError !== undefined;

  const heightHint = Number.isFinite(parsedProfile.heightIn)
    ? `= ${formatHeight(parsedProfile.heightIn)}`
    : undefined;

  // Live totalCpm from the CURRENT (possibly-invalid) form values — guarded, never throws.
  const liveTotalCpm = useMemo(
    () =>
      safeTotalCpm({
        fixedMonthlyCosts: parsedFixedMonthlyCosts,
        avgMpg: parsedValues.avgMpg,
        fuelPrice: parsedValues.fuelPrice,
        reserveRateCpm: parsedValues.reserveRateCpm,
        estMonthlyMiles: parsedValues.estMonthlyMiles,
      }),
    [parsedFixedMonthlyCosts, parsedValues.avgMpg, parsedValues.fuelPrice, parsedValues.reserveRateCpm, parsedValues.estMonthlyMiles],
  );

  const greenHint = grossHintForNetThreshold(parsedValues.greenMinNetPerMile, liveTotalCpm);
  const redHint = grossHintForNetThreshold(parsedValues.redMaxNetPerMile, liveTotalCpm);
  const hintFallback = 'Enter valid costs to see hints.';

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (invalid || isPending) return;

    const payload: SaveEconomicsPayload = {
      economicsId,
      truckId,
      truckName: form.truckName,
      truckProfile: parsedProfile,
      ...parsedValues,
    };

    startTransition(async () => {
      const res = await saveEconomics(payload);
      setResult(res.success ? { ok: true, message: 'Settings saved.' } : { ok: false, message: res.error });
    });
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-8" noValidate>
      <fieldset className={FIELDSET_CLASS}>
        <legend className={LEGEND_CLASS}>Truck name</legend>
        <div className="flex flex-col gap-1">
          <label htmlFor="truckName" className="text-sm font-medium text-zinc-300">
            Truck name
          </label>
          <input
            id="truckName"
            name="truckName"
            type="text"
            maxLength={40}
            value={form.truckName}
            onChange={(event) => setField('truckName', event.target.value)}
            className={NUMBER_INPUT_CLASS}
            aria-invalid={truckNameError ? true : undefined}
          />
          {truckNameError && (
            <p role="alert" className="text-xs text-red-400">
              {truckNameError}
            </p>
          )}
        </div>
      </fieldset>

      <fieldset className={FIELDSET_CLASS}>
        <legend className={LEGEND_CLASS}>Truck profile</legend>
        <p className="text-xs text-zinc-400">
          Used to keep mileage lookups on roads your truck can legally run — bridges, weight limits, hazmat bans.
          Doesn&apos;t affect your costs or verdicts.
        </p>
        <Field
          id="heightIn"
          label="Height (inches)"
          value={form.heightIn}
          onChange={(v) => setField('heightIn', v)}
          error={profileErrors.heightIn}
          step="0.5"
          hint={heightHint}
        />
        <Field
          id="grossWeightLb"
          label="Gross weight (lbs)"
          value={form.grossWeightLb}
          onChange={(v) => setField('grossWeightLb', v)}
          error={profileErrors.grossWeightLb}
          step="100"
        />
        <Field
          id="lengthFt"
          label="Trailer length (feet)"
          value={form.lengthFt}
          onChange={(v) => setField('lengthFt', v)}
          error={profileErrors.lengthFt}
          step="1"
        />
        <Field
          id="axleCount"
          label="Axles"
          value={form.axleCount}
          onChange={(v) => setField('axleCount', v)}
          error={profileErrors.axleCount}
          step="1"
        />
        <div className="flex flex-col gap-1">
          <label htmlFor="hazmat" className="text-sm font-medium text-zinc-300">
            Hazmat
          </label>
          <select
            id="hazmat"
            name="hazmat"
            value={form.hazmat}
            onChange={(event) => setField('hazmat', toHazmat(event.target.value))}
            className={NUMBER_INPUT_CLASS}
          >
            {HAZMAT_VALUES.map((value) => (
              <option key={value} value={value} className="bg-zinc-900">
                {HAZMAT_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
      </fieldset>

      <fieldset className={FIELDSET_CLASS}>
        <legend className={LEGEND_CLASS}>Fixed monthly costs</legend>
        <Field id="truckNote" label="Truck note" value={form.truckNote} onChange={(v) => setField('truckNote', v)} error={errors.truckNote} />
        <Field id="insurance" label="Insurance" value={form.insurance} onChange={(v) => setField('insurance', v)} error={errors.insurance} />
        <Field id="permits" label="Permits" value={form.permits} onChange={(v) => setField('permits', v)} error={errors.permits} />
        <Field
          id="subscriptions"
          label="Subscriptions"
          value={form.subscriptions}
          onChange={(v) => setField('subscriptions', v)}
          error={errors.subscriptions}
        />
        <Field id="other" label="Other (optional)" value={form.other} onChange={(v) => setField('other', v)} error={errors.other} />
      </fieldset>

      <fieldset className={FIELDSET_CLASS}>
        <legend className={LEGEND_CLASS}>Truck performance</legend>
        <Field id="avgMpg" label="Average MPG" value={form.avgMpg} onChange={(v) => setField('avgMpg', v)} error={errors.avgMpg} step="0.1" />
        <div className="flex flex-col gap-1">
          <Field id="fuelPrice" label="Fuel price ($/gal)" value={form.fuelPrice} onChange={(v) => setField('fuelPrice', v)} error={errors.fuelPrice} />
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={handleUseCurrentDieselAvg}
              disabled={dieselPending}
              className="self-start rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors duration-300 hover:bg-white/[0.08] disabled:opacity-40"
            >
              {dieselPending ? 'Checking…' : 'Use current avg'}
            </button>
            {dieselResult?.ok && (
              <p className="text-xs text-zinc-500">
                U.S. avg ${dieselResult.price.toFixed(2)} · week of {dieselResult.period}
              </p>
            )}
            {dieselResult && !dieselResult.ok && dieselResult.reason === 'unavailable' && (
              <p className="text-xs text-zinc-500">Couldn&apos;t fetch — enter manually.</p>
            )}
            {dieselResult && !dieselResult.ok && dieselResult.reason === 'unconfigured' && (
              <p className="text-xs text-zinc-500">Auto-price unavailable.</p>
            )}
          </div>
        </div>
        <Field
          id="estMonthlyMiles"
          label="Estimated monthly miles"
          value={form.estMonthlyMiles}
          onChange={(v) => setField('estMonthlyMiles', v)}
          error={errors.estMonthlyMiles}
          step="1"
        />
        <Field
          id="reserveRateCpm"
          label="Reserve rate ($/mi)"
          value={form.reserveRateCpm}
          onChange={(v) => setField('reserveRateCpm', v)}
          error={errors.reserveRateCpm}
        />
      </fieldset>

      <fieldset className={FIELDSET_CLASS}>
        <legend className={LEGEND_CLASS}>Verdict thresholds (net $/total mile)</legend>
        <Field
          id="greenMinNetPerMile"
          label="Green minimum"
          value={form.greenMinNetPerMile}
          onChange={(v) => setField('greenMinNetPerMile', v)}
          error={errors.greenMinNetPerMile}
          hint={greenHint !== null ? fmtGross(greenHint) : hintFallback}
        />
        <Field
          id="redMaxNetPerMile"
          label="Red maximum"
          value={form.redMaxNetPerMile}
          onChange={(v) => setField('redMaxNetPerMile', v)}
          error={errors.redMaxNetPerMile}
          hint={redHint !== null ? fmtGross(redHint) : hintFallback}
        />
        {errors.general && (
          <p role="alert" className="text-xs text-red-400">
            {errors.general}
          </p>
        )}
      </fieldset>

      {result && (
        <p role="status" className={`text-sm ${result.ok ? 'text-emerald-400' : 'text-red-400'}`}>
          {result.message}
        </p>
      )}

      <GradientButton type="submit" disabled={invalid || isPending} className="min-h-[48px] py-3.5">
        {isPending ? 'Saving…' : 'Save settings'}
      </GradientButton>
    </form>
  );
}
