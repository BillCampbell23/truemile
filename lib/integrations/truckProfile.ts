/**
 * The truck's physical profile — what makes a route truck-LEGAL rather than
 * merely drivable. Height keeps you out from under a 12'8" bridge; gross
 * weight keeps you off a posted secondary road; hazmat keeps you out of
 * tunnels that ban it.
 *
 * Stored on public.trucks in the units drivers speak (inches / pounds /
 * feet) and converted to HERE's centimeters + kilograms only here, at the
 * boundary. Pure and side-effect-free: no network, no env, no throwing.
 */

import { feetToCm, inchesToCm, poundsToKg } from './units';

/**
 * HERE Routing v8 `vehicle[shippedHazardousGoods]` values, plus our own
 * 'none' sentinel for the overwhelmingly common case. Mirrored exactly by
 * the CHECK constraint on trucks.hazmat — keep the two in sync.
 */
export const HAZMAT_VALUES = [
  'none',
  'explosive',
  'gas',
  'flammable',
  'combustible',
  'organic',
  'poison',
  'radioactive',
  'corrosive',
  'harmfulToWater',
  'other',
] as const;

export type Hazmat = (typeof HAZMAT_VALUES)[number];

export interface TruckProfile {
  /** Overall height in inches. 162 = the standard 13'6". */
  heightIn: number;
  /** Gross combination weight in pounds. 80,000 = the federal limit. */
  grossWeightLb: number;
  /** Trailer length in feet. 53 = the standard dry van. */
  lengthFt: number;
  /** Total axles across tractor + trailer. 5 = a standard rig. */
  axleCount: number;
  hazmat: Hazmat;
}

/**
 * A standard 5-axle, 53' dry van at the federal weight limit — what the
 * overwhelming majority of owner-operators run, the first testers
 * included. These are the DB column defaults too, so existing trucks get a
 * correct profile without anyone touching Settings.
 */
export const DEFAULT_TRUCK_PROFILE: TruckProfile = {
  heightIn: 162,
  grossWeightLb: 80000,
  lengthFt: 53,
  axleCount: 5,
  hazmat: 'none',
};

/** Narrows an arbitrary string to a Hazmat, falling back to 'none'. */
export function toHazmat(value: unknown): Hazmat {
  return HAZMAT_VALUES.includes(value as Hazmat) ? (value as Hazmat) : 'none';
}

/**
 * Builds a truck profile from a raw `trucks` row, coercing each column and
 * falling back to the standard-rig default for anything missing or
 * non-finite. Postgres can hand back numerics as strings, and a row written
 * before the profile migration would have no columns at all — neither case
 * should ever produce a NaN in a routing URL.
 */
export function toTruckProfile(row: unknown): TruckProfile {
  if (typeof row !== 'object' || row === null) return DEFAULT_TRUCK_PROFILE;

  const record = row as Record<string, unknown>;
  const num = (value: unknown, fallback: number): number => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };

  return {
    heightIn: num(record.height_in, DEFAULT_TRUCK_PROFILE.heightIn),
    grossWeightLb: num(record.gross_weight_lb, DEFAULT_TRUCK_PROFILE.grossWeightLb),
    lengthFt: num(record.length_ft, DEFAULT_TRUCK_PROFILE.lengthFt),
    axleCount: num(record.axle_count, DEFAULT_TRUCK_PROFILE.axleCount),
    hazmat: toHazmat(record.hazmat),
  };
}

/**
 * Renders the profile as HERE Routing v8 `vehicle[...]` query pairs.
 * Returns entries (not a string) so the caller composes them through
 * URLSearchParams and gets the bracket-encoding right for free.
 *
 * 'none' hazmat is OMITTED rather than sent empty — HERE treats an empty
 * shippedHazardousGoods as a malformed value, not as "no hazmat".
 */
export function hereVehicleParams(profile: TruckProfile): Array<[string, string]> {
  const params: Array<[string, string]> = [
    ['vehicle[height]', String(inchesToCm(profile.heightIn))],
    ['vehicle[grossWeight]', String(poundsToKg(profile.grossWeightLb))],
    ['vehicle[length]', String(feetToCm(profile.lengthFt))],
    ['vehicle[axleCount]', String(Math.round(profile.axleCount))],
  ];

  if (profile.hazmat !== 'none') {
    params.push(['vehicle[shippedHazardousGoods]', profile.hazmat]);
  }

  return params;
}
