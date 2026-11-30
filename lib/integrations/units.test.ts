import { describe, expect, test } from 'vitest';
import { feetToCm, formatHeight, inchesToCm, metersToMiles, poundsToKg } from './units';

describe('metersToMiles', () => {
  test('converts a known value (1609.34 m ≈ 1 mi)', () => {
    expect(metersToMiles(1609.34)).toBe(1);
  });

  test('converts 0 to 0', () => {
    expect(metersToMiles(0)).toBe(0);
  });

  test('rounds to the nearest whole mile', () => {
    expect(metersToMiles(160934)).toBe(100);
  });
});

describe('inchesToCm', () => {
  test('converts the standard 13\'6" trailer height (162 in) to 411 cm', () => {
    expect(inchesToCm(162)).toBe(411);
  });

  test('converts 0 to 0', () => {
    expect(inchesToCm(0)).toBe(0);
  });
});

describe('feetToCm', () => {
  test("converts a standard 53' trailer to 1615 cm", () => {
    expect(feetToCm(53)).toBe(1615);
  });

  test('converts 0 to 0', () => {
    expect(feetToCm(0)).toBe(0);
  });
});

describe('poundsToKg', () => {
  test('converts the 80,000 lb federal gross limit to 36287 kg', () => {
    expect(poundsToKg(80000)).toBe(36287);
  });

  test('converts 0 to 0', () => {
    expect(poundsToKg(0)).toBe(0);
  });
});

describe('formatHeight', () => {
  test('renders 162 inches the way a bridge sign reads', () => {
    expect(formatHeight(162)).toBe(`13'6"`);
  });

  test('renders an exact-foot height with a zero inch remainder', () => {
    expect(formatHeight(168)).toBe(`14'0"`);
  });

  test('rounds a fractional height before splitting', () => {
    expect(formatHeight(162.4)).toBe(`13'6"`);
  });

  test('returns an empty string for junk rather than NaN text', () => {
    expect(formatHeight(Number.NaN)).toBe('');
    expect(formatHeight(-5)).toBe('');
  });
});
