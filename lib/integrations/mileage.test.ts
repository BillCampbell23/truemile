import { beforeEach, describe, expect, test, vi } from 'vitest';
import { DEFAULT_TRUCK_PROFILE } from './truckProfile';

vi.mock('./here', () => ({
  lookupTruckMiles: vi.fn(),
  truckMilesFromCoords: vi.fn(),
  reverseGeocodeLabel: vi.fn(),
}));

vi.mock('./mapbox', () => ({
  lookupDrivingMiles: vi.fn(),
  drivingMilesFromCoords: vi.fn(),
  reverseGeocodeLabel: vi.fn(),
}));

const here = vi.mocked(await import('./here'));
const mapbox = vi.mocked(await import('./mapbox'));
const { lookupMiles, lookupMilesFromCoords, lookupPlaceLabel } = await import('./mileage');

beforeEach(() => {
  vi.resetAllMocks();
});

describe('lookupMiles', () => {
  test('prefers HERE and labels the result truck-legal', async () => {
    here.lookupTruckMiles.mockResolvedValue({ miles: 1002 });

    await expect(lookupMiles('Dallas, TX', 'Chicago, IL', DEFAULT_TRUCK_PROFILE)).resolves.toEqual({
      miles: 1002,
      source: 'truck',
    });
    // Mapbox must not be called at all when HERE answers — it's a paid API.
    expect(mapbox.lookupDrivingMiles).not.toHaveBeenCalled();
  });

  test('passes the truck profile through to HERE', async () => {
    here.lookupTruckMiles.mockResolvedValue({ miles: 1002 });
    const profile = { ...DEFAULT_TRUCK_PROFILE, heightIn: 168 };

    await lookupMiles('Dallas, TX', 'Chicago, IL', profile);

    expect(here.lookupTruckMiles).toHaveBeenCalledWith('Dallas, TX', 'Chicago, IL', profile);
  });

  test('falls back to Mapbox and labels the result a car estimate', async () => {
    here.lookupTruckMiles.mockResolvedValue(null);
    mapbox.lookupDrivingMiles.mockResolvedValue({ miles: 969 });

    await expect(lookupMiles('Dallas, TX', 'Chicago, IL', DEFAULT_TRUCK_PROFILE)).resolves.toEqual({
      miles: 969,
      source: 'driving',
    });
  });

  test('returns null when neither provider can answer', async () => {
    here.lookupTruckMiles.mockResolvedValue(null);
    mapbox.lookupDrivingMiles.mockResolvedValue(null);

    await expect(lookupMiles('Nowhere', 'Nowhere', DEFAULT_TRUCK_PROFILE)).resolves.toBeNull();
  });
});

describe('lookupMilesFromCoords', () => {
  test('prefers HERE truck routing from the GPS position', async () => {
    here.truckMilesFromCoords.mockResolvedValue({ miles: 84 });

    await expect(
      lookupMilesFromCoords(34.17, -97.14, 'Dallas, TX', DEFAULT_TRUCK_PROFILE),
    ).resolves.toEqual({ miles: 84, source: 'truck' });
    expect(mapbox.drivingMilesFromCoords).not.toHaveBeenCalled();
  });

  test('falls back to Mapbox so GPS deadhead works before a HERE key exists', async () => {
    here.truckMilesFromCoords.mockResolvedValue(null);
    mapbox.drivingMilesFromCoords.mockResolvedValue({ miles: 81 });

    await expect(
      lookupMilesFromCoords(34.17, -97.14, 'Dallas, TX', DEFAULT_TRUCK_PROFILE),
    ).resolves.toEqual({ miles: 81, source: 'driving' });
  });

  test('returns null when neither provider can answer', async () => {
    here.truckMilesFromCoords.mockResolvedValue(null);
    mapbox.drivingMilesFromCoords.mockResolvedValue(null);

    await expect(
      lookupMilesFromCoords(34.17, -97.14, 'Dallas, TX', DEFAULT_TRUCK_PROFILE),
    ).resolves.toBeNull();
  });
});

describe('lookupPlaceLabel', () => {
  test('prefers the HERE label', async () => {
    here.reverseGeocodeLabel.mockResolvedValue('Ardmore, OK');

    await expect(lookupPlaceLabel(34.17, -97.14)).resolves.toBe('Ardmore, OK');
    expect(mapbox.reverseGeocodeLabel).not.toHaveBeenCalled();
  });

  test('falls back to the Mapbox label', async () => {
    here.reverseGeocodeLabel.mockResolvedValue(null);
    mapbox.reverseGeocodeLabel.mockResolvedValue('Ardmore, Oklahoma');

    await expect(lookupPlaceLabel(34.17, -97.14)).resolves.toBe('Ardmore, Oklahoma');
  });

  test('returns null when neither provider can name the spot', async () => {
    here.reverseGeocodeLabel.mockResolvedValue(null);
    mapbox.reverseGeocodeLabel.mockResolvedValue(null);

    await expect(lookupPlaceLabel(34.17, -97.14)).resolves.toBeNull();
  });
});
