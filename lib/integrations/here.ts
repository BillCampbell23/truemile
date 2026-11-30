/**
 * Server-only HERE Technologies integration — truck-LEGAL routing.
 *
 * This is the upgrade over Mapbox (lib/integrations/mapbox.ts): HERE's
 * `transportMode=truck` honors bridge heights, posted weight limits, length
 * and axle restrictions, and hazmat bans, so the miles the verdict is
 * computed from are miles the truck can actually run. Mapbox returns car
 * driving distance, which can route a 13'6" trailer under a 12'8" bridge.
 *
 * Purely additive, exactly like the Mapbox module: does NOT touch
 * lib/economics or the verdict computation. It only produces a number that
 * the existing loadedMiles/deadhead handlers consume, identically to a
 * manual keystroke.
 *
 * Never marked 'use client' — reads process.env.HERE_API_KEY, which must
 * stay server-side. Quietly no-ops (returns null) with no key, on a missing
 * geocode/route, on fetch failure, or on an unexpected payload shape;
 * never throws to the caller.
 */

import { metersToMiles } from './units';
import { hereVehicleParams, type TruckProfile } from './truckProfile';

const GEOCODE_ENDPOINT = 'https://geocode.search.hereapi.com/v1/geocode';
const REVGEOCODE_ENDPOINT = 'https://revgeocode.search.hereapi.com/v1/revgeocode';
const ROUTES_ENDPOINT = 'https://router.hereapi.com/v8/routes';
const FETCH_TIMEOUT_MS = 10000;

/** A HERE position — note lat/lng order, the reverse of Mapbox's [lng, lat]. */
export interface HereCoords {
  lat: number;
  lng: number;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null) return null;
  return value as Record<string, unknown>;
}

function firstItem(json: unknown): Record<string, unknown> | null {
  const root = asRecord(json);
  if (!root) return null;

  const items = root.items;
  if (!Array.isArray(items) || items.length === 0) return null;

  return asRecord(items[0]);
}

/**
 * Pure, shape-safe extraction of `items[0].position` from a HERE
 * Geocoding/Search response. Returns null for any missing or malformed
 * field instead of throwing.
 */
export function parseHereGeocode(json: unknown): HereCoords | null {
  const item = firstItem(json);
  if (!item) return null;

  const position = asRecord(item.position);
  if (!position) return null;

  const { lat, lng } = position;
  if (typeof lat !== 'number' || !Number.isFinite(lat)) return null;
  if (typeof lng !== 'number' || !Number.isFinite(lng)) return null;

  return { lat, lng };
}

/**
 * Pure, shape-safe extraction of total route length in METERS from a HERE
 * Routing v8 response. A route is returned as one or more sections, so the
 * lengths are SUMMED — reading only sections[0] would silently undercount
 * any multi-section route. Returns null if the payload is malformed or any
 * section length is unusable, rather than reporting a partial distance as
 * if it were the whole trip.
 */
export function parseHereRouteMeters(json: unknown): number | null {
  const root = asRecord(json);
  if (!root) return null;

  const routes = root.routes;
  if (!Array.isArray(routes) || routes.length === 0) return null;

  const first = asRecord(routes[0]);
  if (!first) return null;

  const sections = first.sections;
  if (!Array.isArray(sections) || sections.length === 0) return null;

  let total = 0;
  for (const rawSection of sections) {
    const section = asRecord(rawSection);
    if (!section) return null;

    const summary = asRecord(section.summary);
    if (!summary) return null;

    const length = summary.length;
    if (typeof length !== 'number' || !Number.isFinite(length) || length < 0) return null;

    total += length;
  }

  return total;
}

/**
 * Pure, shape-safe extraction of a human "City, ST" label from a HERE
 * reverse-geocode response — what the driver sees in the "you are here"
 * readout. Falls back to the item title when the structured city/state
 * fields are absent, and to null when there's nothing usable.
 */
export function parseHereRevGeocodeLabel(json: unknown): string | null {
  const item = firstItem(json);
  if (!item) return null;

  const address = asRecord(item.address);
  const city = address && typeof address.city === 'string' ? address.city.trim() : '';
  const state = address && typeof address.stateCode === 'string' ? address.stateCode.trim() : '';

  if (city && state) return `${city}, ${state}`;
  if (city) return city;

  const title = typeof item.title === 'string' ? item.title.trim() : '';
  return title === '' ? null : title;
}

function apiKey(): string | null {
  // .trim() is deliberate: a key pasted into the Vercel dashboard can carry
  // trailing whitespace, which reads as "present" but authenticates as invalid.
  const key = process.env.HERE_API_KEY?.trim();
  return key ? key : null;
}

async function fetchJson(url: string): Promise<unknown | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/** Geocodes a free-text US place string to coordinates. */
export async function geocodePlace(place: string): Promise<HereCoords | null> {
  const key = apiKey();
  if (!key) return null;

  const params = new URLSearchParams({
    q: place,
    in: 'countryCode:USA',
    limit: '1',
    apiKey: key,
  });

  const json = await fetchJson(`${GEOCODE_ENDPOINT}?${params.toString()}`);
  if (json === null) return null;
  return parseHereGeocode(json);
}

/** Reverse-geocodes coordinates to a "City, ST" label for the GPS readout. */
export async function reverseGeocodeLabel(lat: number, lng: number): Promise<string | null> {
  const key = apiKey();
  if (!key) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const params = new URLSearchParams({
    at: `${lat},${lng}`,
    limit: '1',
    apiKey: key,
  });

  const json = await fetchJson(`${REVGEOCODE_ENDPOINT}?${params.toString()}`);
  if (json === null) return null;
  return parseHereRevGeocodeLabel(json);
}

/** Truck-legal driving distance in miles between two coordinate pairs. */
export async function routeMilesBetween(
  origin: HereCoords,
  destination: HereCoords,
  profile: TruckProfile,
): Promise<number | null> {
  const key = apiKey();
  if (!key) return null;

  const params = new URLSearchParams({
    transportMode: 'truck',
    origin: `${origin.lat},${origin.lng}`,
    destination: `${destination.lat},${destination.lng}`,
    return: 'summary',
    apiKey: key,
  });
  for (const [name, value] of hereVehicleParams(profile)) {
    params.set(name, value);
  }

  const json = await fetchJson(`${ROUTES_ENDPOINT}?${params.toString()}`);
  if (json === null) return null;

  const meters = parseHereRouteMeters(json);
  if (meters === null) return null;

  return metersToMiles(meters);
}

/**
 * Geocodes both place strings, then returns the truck-legal driving
 * distance between them. Null (never throws) when unkeyed, when either
 * place fails to geocode, or when no truck-legal route exists.
 */
export async function lookupTruckMiles(
  origin: string,
  destination: string,
  profile: TruckProfile,
): Promise<{ miles: number } | null> {
  if (!apiKey()) return null;

  const [originCoords, destinationCoords] = await Promise.all([geocodePlace(origin), geocodePlace(destination)]);
  if (!originCoords || !destinationCoords) return null;

  const miles = await routeMilesBetween(originCoords, destinationCoords, profile);
  if (miles === null) return null;

  return { miles };
}

/**
 * Truck-legal distance from the driver's CURRENT GPS position to a place
 * string — the real deadhead, replacing the 12%-of-loaded-miles estimate.
 * Only the destination needs geocoding; the origin is already coordinates.
 */
export async function truckMilesFromCoords(
  lat: number,
  lng: number,
  destination: string,
  profile: TruckProfile,
): Promise<{ miles: number } | null> {
  if (!apiKey()) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const destinationCoords = await geocodePlace(destination);
  if (!destinationCoords) return null;

  const miles = await routeMilesBetween({ lat, lng }, destinationCoords, profile);
  if (miles === null) return null;

  return { miles };
}
