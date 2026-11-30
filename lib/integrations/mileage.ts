/**
 * Server-only mileage facade — picks the best available routing provider.
 *
 *   HERE truck routing  (truck-legal: bridges, weight, length, hazmat)
 *     └─ falls back to ─┐
 *   Mapbox driving      (car distance — an ESTIMATE, must be labeled)
 *     └─ falls back to ─┐
 *   null                (caller falls back to manual entry)
 *
 * Every result carries its `source` so the UI can tell the driver which
 * kind of number they're looking at. That labeling is the whole point: a
 * car estimate presented as truck miles is worse than no estimate, because
 * it routes a 13'6" trailer under a 12'8" bridge with full confidence.
 *
 * Purely additive — never touches lib/economics or the verdict. It returns
 * a number that the existing Load Check handlers consume exactly as they
 * consume a manual keystroke.
 */

import * as here from './here';
import * as mapbox from './mapbox';
import type { TruckProfile } from './truckProfile';

/** Which provider produced a number — drives the UI's truck-vs-car label. */
export type MileageSource = 'truck' | 'driving';

export interface MileageResult {
  miles: number;
  source: MileageSource;
}

/**
 * Miles between two place strings. Tries truck-legal routing first and
 * silently falls back to a car estimate, so the feature keeps working
 * before HERE_API_KEY is ever set. Null when no provider can answer.
 */
export async function lookupMiles(
  origin: string,
  destination: string,
  profile: TruckProfile,
): Promise<MileageResult | null> {
  const truck = await here.lookupTruckMiles(origin, destination, profile);
  if (truck) return { miles: truck.miles, source: 'truck' };

  const driving = await mapbox.lookupDrivingMiles(origin, destination);
  if (driving) return { miles: driving.miles, source: 'driving' };

  return null;
}

/**
 * Miles from the driver's current GPS position to the pickup — the real
 * deadhead, replacing the 12%-of-loaded-miles estimate. Same provider
 * ladder as `lookupMiles`.
 */
export async function lookupMilesFromCoords(
  lat: number,
  lng: number,
  destination: string,
  profile: TruckProfile,
): Promise<MileageResult | null> {
  const truck = await here.truckMilesFromCoords(lat, lng, destination, profile);
  if (truck) return { miles: truck.miles, source: 'truck' };

  const driving = await mapbox.drivingMilesFromCoords(lat, lng, destination);
  if (driving) return { miles: driving.miles, source: 'driving' };

  return null;
}

/**
 * A "City, ST" label for the driver's current position — the GPS readout.
 * HERE first, Mapbox second; null when neither can name the spot.
 */
export async function lookupPlaceLabel(lat: number, lng: number): Promise<string | null> {
  const fromHere = await here.reverseGeocodeLabel(lat, lng);
  if (fromHere) return fromHere;

  return await mapbox.reverseGeocodeLabel(lat, lng);
}

/** True when at least one routing provider is configured. */
export function hasRoutingProvider(): boolean {
  return Boolean(process.env.HERE_API_KEY?.trim() || process.env.MAPBOX_TOKEN?.trim());
}
