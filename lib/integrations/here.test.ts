import { describe, expect, test } from 'vitest';
import { parseHereGeocode, parseHereRevGeocodeLabel, parseHereRouteMeters } from './here';

/**
 * Trimmed HERE Geocoding & Search v7 response. Note `position` is
 * {lat, lng} — the OPPOSITE order of Mapbox's [lng, lat] coordinate array,
 * which is exactly the kind of thing that silently routes you to the wrong
 * hemisphere if the parsers are ever confused for each other.
 */
const REALISTIC_GEOCODE_RESPONSE = {
  items: [
    {
      title: 'Chicago, IL, United States',
      resultType: 'locality',
      address: {
        label: 'Chicago, IL, United States',
        countryCode: 'USA',
        state: 'Illinois',
        stateCode: 'IL',
        county: 'Cook',
        city: 'Chicago',
      },
      position: { lat: 41.88323, lng: -87.6324 },
    },
  ],
};

/**
 * Trimmed HERE Routing v8 response for `return=summary`, matching the shape
 * documented at docs.here.com/routing/docs/routing-v8-get-started.
 * `summary.length` is METERS and `summary.duration` is seconds.
 */
const REALISTIC_ROUTE_RESPONSE = {
  routes: [
    {
      id: 'dc225dd3-78d8-49ad-ad82-6350dc6848cd',
      sections: [
        {
          type: 'vehicle',
          summary: { duration: 5582, length: 165625, baseDuration: 5582 },
        },
      ],
    },
  ],
};

describe('parseHereGeocode', () => {
  test('extracts {lat, lng} from a realistic geocode payload', () => {
    expect(parseHereGeocode(REALISTIC_GEOCODE_RESPONSE)).toEqual({ lat: 41.88323, lng: -87.6324 });
  });

  test('returns null when items is empty', () => {
    expect(parseHereGeocode({ items: [] })).toBeNull();
  });

  test('returns null when items is missing', () => {
    expect(parseHereGeocode({ foo: 'bar' })).toBeNull();
  });

  test('returns null when position is missing', () => {
    expect(parseHereGeocode({ items: [{ title: 'Nowhere' }] })).toBeNull();
  });

  test('returns null when a coordinate is non-numeric', () => {
    expect(parseHereGeocode({ items: [{ position: { lat: 'nope', lng: -87.6 } }] })).toBeNull();
    expect(parseHereGeocode({ items: [{ position: { lat: 41.8 } }] })).toBeNull();
  });

  test('returns null on totally unexpected shapes', () => {
    expect(parseHereGeocode(null)).toBeNull();
    expect(parseHereGeocode(undefined)).toBeNull();
    expect(parseHereGeocode('nope')).toBeNull();
    expect(parseHereGeocode(42)).toBeNull();
    expect(parseHereGeocode({})).toBeNull();
  });
});

describe('parseHereRouteMeters', () => {
  test('extracts length (meters) from a realistic single-section route', () => {
    expect(parseHereRouteMeters(REALISTIC_ROUTE_RESPONSE)).toBe(165625);
  });

  test('SUMS every section — reading only the first would undercount the trip', () => {
    const multiSection = {
      routes: [
        {
          sections: [
            { summary: { length: 100000, duration: 3600 } },
            { summary: { length: 65625, duration: 1982 } },
          ],
        },
      ],
    };
    expect(parseHereRouteMeters(multiSection)).toBe(165625);
  });

  test('returns null rather than a partial distance when one section is malformed', () => {
    const partial = {
      routes: [{ sections: [{ summary: { length: 100000 } }, { summary: { length: 'far' } }] }],
    };
    expect(parseHereRouteMeters(partial)).toBeNull();
  });

  test('returns null when routes is empty or missing', () => {
    expect(parseHereRouteMeters({ routes: [] })).toBeNull();
    expect(parseHereRouteMeters({ notice: 'no route found' })).toBeNull();
  });

  test('returns null when sections is empty or missing', () => {
    expect(parseHereRouteMeters({ routes: [{ sections: [] }] })).toBeNull();
    expect(parseHereRouteMeters({ routes: [{ id: 'x' }] })).toBeNull();
  });

  test('returns null when summary is missing', () => {
    expect(parseHereRouteMeters({ routes: [{ sections: [{ type: 'vehicle' }] }] })).toBeNull();
  });

  test('returns null when length is negative', () => {
    expect(parseHereRouteMeters({ routes: [{ sections: [{ summary: { length: -5 } }] }] })).toBeNull();
  });

  test('returns null on totally unexpected shapes', () => {
    expect(parseHereRouteMeters(null)).toBeNull();
    expect(parseHereRouteMeters(undefined)).toBeNull();
    expect(parseHereRouteMeters('nope')).toBeNull();
    expect(parseHereRouteMeters(42)).toBeNull();
    expect(parseHereRouteMeters({})).toBeNull();
  });
});

describe('parseHereRevGeocodeLabel', () => {
  test('builds a "City, ST" label from the structured address', () => {
    expect(parseHereRevGeocodeLabel(REALISTIC_GEOCODE_RESPONSE)).toBe('Chicago, IL');
  });

  test('falls back to the city alone when no state code is present', () => {
    expect(parseHereRevGeocodeLabel({ items: [{ address: { city: 'Ardmore' } }] })).toBe('Ardmore');
  });

  test('falls back to the item title when the address has no city', () => {
    expect(
      parseHereRevGeocodeLabel({ items: [{ title: 'I-35 N, Ardmore, OK', address: { countryCode: 'USA' } }] }),
    ).toBe('I-35 N, Ardmore, OK');
  });

  test('returns null when there is nothing human-readable', () => {
    expect(parseHereRevGeocodeLabel({ items: [{ address: {} }] })).toBeNull();
    expect(parseHereRevGeocodeLabel({ items: [{ title: '   ' }] })).toBeNull();
  });

  test('returns null on totally unexpected shapes', () => {
    expect(parseHereRevGeocodeLabel(null)).toBeNull();
    expect(parseHereRevGeocodeLabel(undefined)).toBeNull();
    expect(parseHereRevGeocodeLabel('nope')).toBeNull();
    expect(parseHereRevGeocodeLabel({})).toBeNull();
  });
});
