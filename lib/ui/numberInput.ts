import type { WheelEvent } from 'react';

/**
 * Prevents `<input type="number">` from silently changing its value when the
 * mouse wheel scrolls over a focused field (a native browser behavior that
 * once turned a typed 900 into 899.98 during load entry). Blurring on wheel
 * lets the page scroll instead of mutating the value. Attach as `onWheel`.
 */
export function preventWheelChange(event: WheelEvent<HTMLInputElement>): void {
  event.currentTarget.blur();
}
