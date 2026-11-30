'use client';

import { useState, useTransition, type ChangeEvent, type FormEvent } from 'react';
import { useEconomics } from '@/components/economics/EconomicsProvider';
import { isValidMaintenanceInput, isValidOdometer } from './validation';
import { preventWheelChange } from '@/lib/ui/numberInput';
import { GradientButton } from '@/components/elite/GradientButton';
import { logRepair, type LogRepairPayload } from './actions';

/** Blank/whitespace-only parses to NaN (not 0), matching Check/Settings so "not entered yet" never reads as zero. */
function parseNum(value: string): number {
  const trimmed = value.trim();
  if (trimmed === '') return NaN;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : NaN;
}

/** Today's date as YYYY-MM-DD in LOCAL time — `toISOString()` shifts to UTC and can land on the wrong calendar day. */
function todayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const INPUT_CLASS =
  'w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-base text-zinc-50 placeholder:text-zinc-600 transition-colors duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] focus:border-verdict-green/60 focus:outline-none focus:ring-2 focus:ring-verdict-green/20';

interface FormState {
  item: string;
  cost: string;
  date: string;
  odometer: string;
  paidFromReserve: boolean;
  nextDue: string;
  note: string;
}

function initialFormState(): FormState {
  return {
    item: '',
    cost: '',
    date: todayDateString(),
    odometer: '',
    paidFromReserve: true,
    nextDue: '',
    note: '',
  };
}

/** Logs a repair/service record against the reserve. Client because it owns form state + pending/success UX; validation and the actual write happen server-side in `logRepair`. */
export function RepairForm() {
  const { truckId } = useEconomics();

  const [form, setForm] = useState<FormState>(initialFormState);
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setResult(null);
  }

  const parsedCost = parseNum(form.cost);
  const parsedOdometer = form.odometer.trim() === '' ? undefined : parseNum(form.odometer);

  const itemValid = form.item.trim().length > 0;
  const inputsValid =
    isValidMaintenanceInput(form.item, parsedCost, form.date) && isValidOdometer(parsedOdometer);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!inputsValid || isPending) return;

    const payload: LogRepairPayload = {
      truckId,
      item: form.item.trim(),
      cost: parsedCost,
      date: form.date,
      odometer: parsedOdometer,
      paidFromReserve: form.paidFromReserve,
      nextDue: form.nextDue.trim() || undefined,
      note: form.note.trim() || undefined,
    };

    startTransition(async () => {
      const res = await logRepair(payload);
      if (res.ok) {
        setForm(initialFormState());
        setResult({ ok: true, message: 'Repair logged.' });
      } else {
        setResult({ ok: false, message: res.error });
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="tm-bezel flex flex-col gap-4 p-5" noValidate>
      <span className="tm-eyebrow">Log a repair</span>

      <div className="flex flex-col gap-1">
        <label htmlFor="item" className="text-sm font-medium text-zinc-300">
          Item
        </label>
        <input
          id="item"
          name="item"
          type="text"
          value={form.item}
          onChange={(event: ChangeEvent<HTMLInputElement>) => setField('item', event.target.value)}
          placeholder="Brake pads, oil change, tire…"
          className={INPUT_CLASS}
          aria-invalid={!itemValid && form.item !== '' ? true : undefined}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="cost" className="text-sm font-medium text-zinc-300">
            Cost
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base text-zinc-500">
              $
            </span>
            <input
              id="cost"
              name="cost"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={form.cost}
              onChange={(event: ChangeEvent<HTMLInputElement>) => setField('cost', event.target.value)}
              onWheel={preventWheelChange}
              placeholder="0.00"
              className={`${INPUT_CLASS} pl-7`}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="date" className="text-sm font-medium text-zinc-300">
            Date
          </label>
          <input
            id="date"
            name="date"
            type="date"
            value={form.date}
            onChange={(event: ChangeEvent<HTMLInputElement>) => setField('date', event.target.value)}
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="odometer" className="text-sm font-medium text-zinc-300">
          Odometer (optional)
        </label>
        <input
          id="odometer"
          name="odometer"
          type="number"
          inputMode="numeric"
          step="1"
          min="0"
          value={form.odometer}
          onChange={(event: ChangeEvent<HTMLInputElement>) => setField('odometer', event.target.value)}
          onWheel={preventWheelChange}
          placeholder="Miles"
          className={INPUT_CLASS}
        />
      </div>

      <button
        type="button"
        onClick={() => setField('paidFromReserve', !form.paidFromReserve)}
        aria-pressed={form.paidFromReserve}
        className="tm-press flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verdict-green/40"
      >
        <span className="text-sm font-medium text-zinc-300">Paid from reserve</span>
        <span
          className={`flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
            form.paidFromReserve ? 'bg-emerald-500' : 'bg-zinc-700'
          }`}
        >
          <span
            className={`h-5 w-5 rounded-full bg-white transition-transform ${
              form.paidFromReserve ? 'translate-x-5' : 'translate-x-0.5'
            }`}
          />
        </span>
      </button>

      <div className="flex flex-col gap-1">
        <label htmlFor="nextDue" className="text-sm font-medium text-zinc-300">
          Next due (optional)
        </label>
        <input
          id="nextDue"
          name="nextDue"
          type="text"
          value={form.nextDue}
          onChange={(event: ChangeEvent<HTMLInputElement>) => setField('nextDue', event.target.value)}
          placeholder="In 10,000mi, or 6 months…"
          className={INPUT_CLASS}
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="note" className="text-sm font-medium text-zinc-300">
          Note (optional)
        </label>
        <input
          id="note"
          name="note"
          type="text"
          value={form.note}
          onChange={(event: ChangeEvent<HTMLInputElement>) => setField('note', event.target.value)}
          placeholder="Shop, part number, anything worth remembering"
          className={INPUT_CLASS}
        />
      </div>

      {result && (
        <p role="status" className={`text-sm ${result.ok ? 'text-emerald-400' : 'text-red-400'}`}>
          {result.message}
        </p>
      )}

      <GradientButton type="submit" disabled={!inputsValid || isPending} className="min-h-[48px] py-3.5">
        {isPending ? 'Logging…' : 'Log repair'}
      </GradientButton>
    </form>
  );
}
