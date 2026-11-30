import { describe, expect, test } from 'vitest';
import { parseDieselResponse } from './fuelPrice';

/** Realistic (trimmed) EIA v2 petroleum/pri/gnd response shape. */
const REALISTIC_EIA_RESPONSE = {
  response: {
    total: '1',
    dateFormat: 'YYYY-MM-DD',
    data: [
      {
        period: '2026-07-06',
        duoarea: 'NUS',
        'area-name': 'U.S.',
        product: 'EPD2DXL0',
        'product-name': 'No 2 Diesel Ultra Low Sulfur (0-15 ppm)',
        process: 'PTE',
        'process-name': 'Retail Sales',
        series: 'EMD_EPD2DXL0_PTE_NUS_DPG',
        'series-description': 'U.S. No 2 Diesel Ultra Low Sulfur (0-15 ppm) Retail Prices',
        value: '3.847', // EIA returns numeric fields as strings
        units: '$/GAL',
      },
    ],
  },
  request: {
    command: '/v2/petroleum/pri/gnd/data/',
    params: {},
  },
  apiVersion: '2.1.8',
  ExcludeFacetLinks: true,
};

describe('parseDieselResponse', () => {
  test('extracts { price, period } from a realistic EIA payload', () => {
    expect(parseDieselResponse(REALISTIC_EIA_RESPONSE)).toEqual({ price: 3.847, period: '2026-07-06' });
  });

  test('also accepts a plain numeric value (not just a string)', () => {
    expect(
      parseDieselResponse({ response: { data: [{ period: '2026-07-06', value: 3.5 }] } }),
    ).toEqual({ price: 3.5, period: '2026-07-06' });
  });

  test('returns null when response.data is missing', () => {
    expect(parseDieselResponse({ response: {} })).toBeNull();
  });

  test('returns null when response.data is empty', () => {
    expect(parseDieselResponse({ response: { data: [] } })).toBeNull();
  });

  test('returns null when value is non-numeric', () => {
    expect(
      parseDieselResponse({
        response: { data: [{ period: '2026-07-06', value: 'not-a-number' }] },
      }),
    ).toBeNull();
  });

  test('returns null when period is missing', () => {
    expect(parseDieselResponse({ response: { data: [{ value: 3.5 }] } })).toBeNull();
  });

  test('returns null on totally unexpected shapes', () => {
    expect(parseDieselResponse(null)).toBeNull();
    expect(parseDieselResponse(undefined)).toBeNull();
    expect(parseDieselResponse('nope')).toBeNull();
    expect(parseDieselResponse(42)).toBeNull();
    expect(parseDieselResponse({})).toBeNull();
  });
});
