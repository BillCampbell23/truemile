import { describe, expect, test } from 'vitest';
import { parseDirections, parseGeocode } from './mapbox';

/** Realistic (trimmed) Mapbox Geocoding v6 forward response shape. */
const REALISTIC_GEOCODE_RESPONSE = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [-93.265, 44.9778] },
      properties: { name: 'Minneapolis, Minnesota, United States' },
    },
  ],
};

/** Realistic (trimmed) Mapbox Directions v5 driving response shape. */
const REALISTIC_DIRECTIONS_RESPONSE = {
  routes: [
    {
      distance: 1609.34,
      duration: 120.5,
      weight: 130.2,
      geometry: undefined,
    },
  ],
  waypoints: [],
  code: 'Ok',
};

describe('parseGeocode', () => {
  test('extracts [lng, lat] from a realistic geocode payload', () => {
    expect(parseGeocode(REALISTIC_GEOCODE_RESPONSE)).toEqual([-93.265, 44.9778]);
  });

  test('returns null when features is empty', () => {
    expect(parseGeocode({ type: 'FeatureCollection', features: [] })).toBeNull();
  });

  test('returns null when features is missing', () => {
    expect(parseGeocode({ type: 'FeatureCollection' })).toBeNull();
  });

  test('returns null when coordinates are non-numeric', () => {
    expect(
      parseGeocode({
        features: [{ geometry: { coordinates: ['nope', 44.9778] } }],
      }),
    ).toBeNull();
  });

  test('returns null when coordinates has only one value', () => {
    expect(
      parseGeocode({
        features: [{ geometry: { coordinates: [-93.265] } }],
      }),
    ).toBeNull();
  });

  test('returns null on totally unexpected shapes', () => {
    expect(parseGeocode(null)).toBeNull();
    expect(parseGeocode(undefined)).toBeNull();
    expect(parseGeocode('nope')).toBeNull();
    expect(parseGeocode(42)).toBeNull();
    expect(parseGeocode({})).toBeNull();
  });
});

describe('parseDirections', () => {
  test('extracts distance (meters) from a realistic directions payload', () => {
    expect(parseDirections(REALISTIC_DIRECTIONS_RESPONSE)).toBe(1609.34);
  });

  test('returns null when routes is empty', () => {
    expect(parseDirections({ routes: [] })).toBeNull();
  });

  test('returns null when routes is missing', () => {
    expect(parseDirections({ code: 'Ok' })).toBeNull();
  });

  test('returns null when distance is non-numeric', () => {
    expect(parseDirections({ routes: [{ distance: 'far' }] })).toBeNull();
  });

  test('returns null when distance is negative', () => {
    expect(parseDirections({ routes: [{ distance: -5 }] })).toBeNull();
  });

  test('returns null on totally unexpected shapes', () => {
    expect(parseDirections(null)).toBeNull();
    expect(parseDirections(undefined)).toBeNull();
    expect(parseDirections('nope')).toBeNull();
    expect(parseDirections(42)).toBeNull();
    expect(parseDirections({})).toBeNull();
  });
});
