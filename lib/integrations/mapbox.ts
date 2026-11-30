/**
 * Server-only Mapbox integration — geocodes a pickup + delivery place string
 * and looks up the driving distance between them, so the operator's Loaded miles
 * field on Load Check can be auto-filled instead of typed.
 *
 * Purely additive: does NOT touch lib/economics, the verdict computation, or
 * how loadedMiles flows through the deadhead prefill / save / offline paths.
 * It only produces a number for the existing loadedMiles change handler to
 * consume — same as any manual keystroke would.
 *
 * This is Mapbox's DRIVING distance (Directions API), not truck-legal
 * routing — callers must label it as an estimate. It is the FALLBACK
 * provider: lib/integrations/mileage.ts reaches for HERE truck routing
 * first and only lands here when HERE is unkeyed or failing.
 *
 * Never marked 'use client' — reads process.env.MAPBOX_TOKEN, which must
 * stay server-side. Quietly no-ops (returns null) with no token, on a
 * missing geocode/route, on fetch failure, or on an unexpected payload
 * shape; never throws to the caller.
 */

import { metersToMiles } from './units';

const GEOCODE_ENDPOINT = 'https://api.mapbox.com/search/geocode/v6/forward';
const REVERSE_ENDPOINT = 'https://api.mapbox.com/search/geocode/v6/reverse';
const DIRECTIONS_ENDPOINT = 'https://api.mapbox.com/directions/v5/mapbox/driving';
const FETCH_TIMEOUT_MS = 10000;

/**
 * Pure, shape-safe extraction of [lng, lat] from a Mapbox Geocoding v6
 * forward response body. Returns null for any missing/malformed field
 * instead of throwing — TDD'd directly in mileage.test.ts (RED -> GREEN).
 */
export function parseGeocode(json: unknown): [number, number] | null {
  if (typeof json !== 'object' || json === null) return null;

  const features = (json as Record<string, unknown>).features;
  if (!Array.isArray(features) || features.length === 0) return null;

  const first = features[0];
  if (typeof first !== 'object' || first === null) return null;

  const geometry = (first as Record<string, unknown>).geometry;
  if (typeof geometry !== 'object' || geometry === null) return null;

  const coordinates = (geometry as Record<string, unknown>).coordinates;
  if (!Array.isArray(coordinates) || coordinates.length !== 2) return null;

  const [lng, lat] = coordinates;
  if (typeof lng !== 'number' || !Number.isFinite(lng)) return null;
  if (typeof lat !== 'number' || !Number.isFinite(lat)) return null;

  return [lng, lat];
}

/**
 * Pure, shape-safe extraction of routes[0].distance (meters) from a Mapbox
 * Directions v5 response body. Returns null for any missing/malformed field
 * instead of throwing — TDD'd directly in mileage.test.ts (RED -> GREEN).
 */
export function parseDirections(json: unknown): number | null {
  if (typeof json !== 'object' || json === null) return null;

  const routes = (json as Record<string, unknown>).routes;
  if (!Array.isArray(routes) || routes.length === 0) return null;

  const first = routes[0];
  if (typeof first !== 'object' || first === null) return null;

  const distance = (first as Record<string, unknown>).distance;
  if (typeof distance !== 'number' || !Number.isFinite(distance) || distance < 0) return null;

  return distance;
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

/**
 * Pure, shape-safe extraction of a "City, ST" label from a Mapbox
 * Geocoding v6 REVERSE response — the fallback for the GPS "you are here"
 * readout when HERE is unkeyed. Prefers the structured place + region code,
 * then place_formatted, then the feature name. Returns null when nothing
 * human-readable is present.
 */
export function parseReverseLabel(json: unknown): string | null {
  if (typeof json !== 'object' || json === null) return null;

  const features = (json as Record<string, unknown>).features;
  if (!Array.isArray(features) || features.length === 0) return null;

  const first = features[0];
  if (typeof first !== 'object' || first === null) return null;

  const properties = (first as Record<string, unknown>).properties;
  if (typeof properties !== 'object' || properties === null) return null;

  const props = properties as Record<string, unknown>;
  const context = typeof props.context === 'object' && props.context !== null
    ? (props.context as Record<string, unknown>)
    : null;

  const readString = (source: Record<string, unknown> | null, key: string): string => {
    if (!source) return '';
    const value = source[key];
    return typeof value === 'string' ? value.trim() : '';
  };

  const place = context && typeof context.place === 'object' && context.place !== null
    ? (context.place as Record<string, unknown>)
    : null;
  const region = context && typeof context.region === 'object' && context.region !== null
    ? (context.region as Record<string, unknown>)
    : null;

  const city = readString(place, 'name');
  const state = readString(region, 'region_code');

  if (city && state) return `${city}, ${state}`;
  if (city) return city;

  const formatted = readString(props, 'place_formatted');
  if (formatted) return formatted;

  const name = readString(props, 'name');
  return name === '' ? null : name;
}

async function geocode(place: string, token: string): Promise<[number, number] | null> {
  const url =
    `${GEOCODE_ENDPOINT}?q=${encodeURIComponent(place)}` +
    `&limit=1&country=us&access_token=${encodeURIComponent(token)}`;
  const json = await fetchJson(url);
  if (json === null) return null;
  return parseGeocode(json);
}

/**
 * Geocodes both `origin` and `destination` (Mapbox Geocoding v6 forward),
 * then looks up the driving distance between them (Mapbox Directions v5).
 * Returns null (never throws) when MAPBOX_TOKEN is unset, either place
 * fails to geocode, no route is found, or any request fails/times out.
 */
export async function lookupDrivingMiles(origin: string, destination: string): Promise<{ miles: number } | null> {
  const token = process.env.MAPBOX_TOKEN?.trim();
  if (!token) return null;

  const [originCoords, destinationCoords] = await Promise.all([geocode(origin, token), geocode(destination, token)]);
  if (!originCoords || !destinationCoords) return null;

  const coordsPath = `${originCoords[0]},${originCoords[1]};${destinationCoords[0]},${destinationCoords[1]}`;
  const url = `${DIRECTIONS_ENDPOINT}/${coordsPath}?overview=false&access_token=${encodeURIComponent(token)}`;

  const json = await fetchJson(url);
  if (json === null) return null;

  const meters = parseDirections(json);
  if (meters === null) return null;

  return { miles: metersToMiles(meters) };
}

/**
 * Driving distance from raw coordinates (the driver's GPS position) to a
 * geocoded place string — the Mapbox fallback for the real-deadhead
 * lookup. Only the destination needs geocoding; the origin is already
 * coordinates. Same never-throw contract as `lookupDrivingMiles`.
 */
export async function drivingMilesFromCoords(
  lat: number,
  lng: number,
  destination: string,
): Promise<{ miles: number } | null> {
  const token = process.env.MAPBOX_TOKEN?.trim();
  if (!token) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const destinationCoords = await geocode(destination, token);
  if (!destinationCoords) return null;

  // Mapbox path order is lng,lat — the reverse of how HERE and the
  // Geolocation API both express a position.
  const coordsPath = `${lng},${lat};${destinationCoords[0]},${destinationCoords[1]}`;
  const url = `${DIRECTIONS_ENDPOINT}/${coordsPath}?overview=false&access_token=${encodeURIComponent(token)}`;

  const json = await fetchJson(url);
  if (json === null) return null;

  const meters = parseDirections(json);
  if (meters === null) return null;

  return { miles: metersToMiles(meters) };
}

/** Reverse-geocodes coordinates to a "City, ST" label (GPS readout fallback). */
export async function reverseGeocodeLabel(lat: number, lng: number): Promise<string | null> {
  const token = process.env.MAPBOX_TOKEN?.trim();
  if (!token) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const url =
    `${REVERSE_ENDPOINT}?longitude=${encodeURIComponent(String(lng))}` +
    `&latitude=${encodeURIComponent(String(lat))}&limit=1&access_token=${encodeURIComponent(token)}`;

  const json = await fetchJson(url);
  if (json === null) return null;

  return parseReverseLabel(json);
}
