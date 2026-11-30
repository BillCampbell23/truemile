/**
 * Server-only EIA (U.S. Energy Information Administration) integration —
 * fetches the latest weekly national average ULSD (on-highway diesel) retail
 * price so the operator's Fuel price field can be auto-filled instead of guessed.
 *
 * Purely additive: does NOT touch lib/economics, the CPM math, or how
 * fuelPrice flows through save. It only produces a number for a form field.
 *
 * Never marked 'use client' — reads process.env.EIA_API_KEY, which must stay
 * server-side. Quietly no-ops (returns null) with no key, on fetch failure,
 * or on an unexpected payload shape; never throws to the caller.
 */

const EIA_ENDPOINT = 'https://api.eia.gov/v2/petroleum/pri/gnd/data/';
const FETCH_TIMEOUT_MS = 10000;

export interface DieselPrice {
  /** $/gal */
  price: number;
  /** YYYY-MM-DD, start of the reported week */
  period: string;
}

/**
 * Pure, shape-safe extraction of { price, period } from an EIA v2 API
 * response body. Returns null for any missing/malformed field instead of
 * throwing — TDD'd directly in fuelPrice.test.ts (RED -> GREEN).
 */
export function parseDieselResponse(json: unknown): DieselPrice | null {
  if (typeof json !== 'object' || json === null) return null;

  const response = (json as Record<string, unknown>).response;
  if (typeof response !== 'object' || response === null) return null;

  const data = (response as Record<string, unknown>).data;
  if (!Array.isArray(data) || data.length === 0) return null;

  const first = data[0];
  if (typeof first !== 'object' || first === null) return null;

  const { value, period } = first as Record<string, unknown>;

  // The EIA API returns numeric fields as strings (e.g. "4.578"), so accept a
  // number or a numeric string and coerce; reject anything non-finite.
  const price = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(price)) return null;
  if (typeof period !== 'string' || period.trim() === '') return null;

  return { price, period };
}

/**
 * Fetches the most recent weekly U.S. ULSD retail average from the EIA API.
 * Returns null (never throws) when EIA_API_KEY is unset, the request fails
 * (network error, non-200, or timeout), or the payload doesn't match the
 * expected shape.
 */
export async function getCurrentDieselPrice(): Promise<DieselPrice | null> {
  const key = process.env.EIA_API_KEY?.trim();
  if (!key) return null;

  const url =
    `${EIA_ENDPOINT}?api_key=${encodeURIComponent(key)}` +
    '&frequency=weekly' +
    '&data[0]=value' +
    '&facets[product][]=EPD2DXL0' +
    '&facets[duoarea][]=NUS' +
    '&sort[0][column]=period' +
    '&sort[0][direction]=desc' +
    '&length=1';

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    if (!res.ok) return null;

    const json: unknown = await res.json();
    return parseDieselResponse(json);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
