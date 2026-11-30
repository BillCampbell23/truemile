import { describe, expect, test } from 'vitest';
import {
  DEFAULT_TRUCK_PROFILE,
  hereVehicleParams,
  toHazmat,
  toTruckProfile,
  type TruckProfile,
} from './truckProfile';

describe('DEFAULT_TRUCK_PROFILE', () => {
  test('is a standard 5-axle 53ft dry van at the federal weight limit', () => {
    expect(DEFAULT_TRUCK_PROFILE).toEqual({
      heightIn: 162,
      grossWeightLb: 80000,
      lengthFt: 53,
      axleCount: 5,
      hazmat: 'none',
    });
  });
});

describe('toHazmat', () => {
  test('passes through a valid HERE hazmat value', () => {
    expect(toHazmat('flammable')).toBe('flammable');
  });

  test('falls back to none for anything unrecognized', () => {
    expect(toHazmat('nonsense')).toBe('none');
    expect(toHazmat(null)).toBe('none');
    expect(toHazmat(undefined)).toBe('none');
    expect(toHazmat(42)).toBe('none');
  });
});

describe('toTruckProfile', () => {
  test('maps a full row', () => {
    expect(
      toTruckProfile({
        height_in: 168,
        gross_weight_lb: 90000,
        length_ft: 48,
        axle_count: 6,
        hazmat: 'corrosive',
      }),
    ).toEqual({
      heightIn: 168,
      grossWeightLb: 90000,
      lengthFt: 48,
      axleCount: 6,
      hazmat: 'corrosive',
    });
  });

  test('coerces Postgres numeric-as-string columns', () => {
    const profile = toTruckProfile({
      height_in: '162',
      gross_weight_lb: '80000',
      length_ft: '53',
      axle_count: '5',
      hazmat: 'none',
    });
    expect(profile).toEqual(DEFAULT_TRUCK_PROFILE);
  });

  test('falls back to the standard rig for a pre-migration row with no profile columns', () => {
    expect(toTruckProfile({ id: 'abc', unit_name: 'Truck 1' })).toEqual(DEFAULT_TRUCK_PROFILE);
  });

  test('falls back per-field rather than wholesale, so one bad column cannot NaN a route', () => {
    const profile = toTruckProfile({
      height_in: 'not-a-number',
      gross_weight_lb: 90000,
      length_ft: 0,
      axle_count: -3,
      hazmat: 'gas',
    });
    expect(profile).toEqual({
      heightIn: 162,
      grossWeightLb: 90000,
      lengthFt: 53,
      axleCount: 5,
      hazmat: 'gas',
    });
  });

  test('returns the default profile for a null/undefined row', () => {
    expect(toTruckProfile(null)).toEqual(DEFAULT_TRUCK_PROFILE);
    expect(toTruckProfile(undefined)).toEqual(DEFAULT_TRUCK_PROFILE);
  });
});

describe('hereVehicleParams', () => {
  test('converts the standard rig to HERE metric params', () => {
    expect(hereVehicleParams(DEFAULT_TRUCK_PROFILE)).toEqual([
      ['vehicle[height]', '411'],
      ['vehicle[grossWeight]', '36287'],
      ['vehicle[length]', '1615'],
      ['vehicle[axleCount]', '5'],
    ]);
  });

  test('omits shippedHazardousGoods entirely when hazmat is none', () => {
    const keys = hereVehicleParams(DEFAULT_TRUCK_PROFILE).map(([key]) => key);
    expect(keys).not.toContain('vehicle[shippedHazardousGoods]');
  });

  test('includes shippedHazardousGoods when the load is placarded', () => {
    const profile: TruckProfile = { ...DEFAULT_TRUCK_PROFILE, hazmat: 'flammable' };
    expect(hereVehicleParams(profile)).toContainEqual(['vehicle[shippedHazardousGoods]', 'flammable']);
  });

  test('emits whole numbers only — HERE rejects fractional cm/kg', () => {
    const profile: TruckProfile = { ...DEFAULT_TRUCK_PROFILE, heightIn: 162.4, axleCount: 5.6 };
    const values = Object.fromEntries(hereVehicleParams(profile));
    expect(values['vehicle[height]']).toBe('412');
    expect(values['vehicle[axleCount]']).toBe('6');
  });
});
