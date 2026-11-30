/**
 * Pure unit conversions shared by the routing integrations.
 *
 * TrueMile stores truck dimensions in the units drivers actually speak
 * (inches, pounds, feet) and converts only at the API boundary — HERE's
 * Routing v8 wants centimeters and kilograms. Keeping the conversion here,
 * pure and tested, means a wrong number can never be blamed on fetch code.
 *
 * No network, no env, no side effects — safe to import anywhere.
 */

const METERS_PER_MILE = 0.000621371;
const CM_PER_INCH = 2.54;
const KG_PER_POUND = 0.45359237;
const INCHES_PER_FOOT = 12;

/** Converts meters to miles, rounded to the nearest whole mile. */
export function metersToMiles(meters: number): number {
  return Math.round(meters * METERS_PER_MILE);
}

/** Inches to whole centimeters (HERE expects an integer). */
export function inchesToCm(inches: number): number {
  return Math.round(inches * CM_PER_INCH);
}

/** Feet to whole centimeters (HERE expects an integer). */
export function feetToCm(feet: number): number {
  return Math.round(feet * INCHES_PER_FOOT * CM_PER_INCH);
}

/** Pounds to whole kilograms (HERE expects an integer). */
export function poundsToKg(pounds: number): number {
  return Math.round(pounds * KG_PER_POUND);
}

/**
 * Renders inches the way a driver reads a bridge sign: 162 -> `13'6"`.
 * Used for the live hint beside the Settings height field so nobody has to
 * do the arithmetic to confirm they typed the right number.
 */
export function formatHeight(inches: number): string {
  if (!Number.isFinite(inches) || inches < 0) return '';
  const whole = Math.round(inches);
  const feet = Math.floor(whole / INCHES_PER_FOOT);
  const rem = whole % INCHES_PER_FOOT;
  return `${feet}'${rem}"`;
}
