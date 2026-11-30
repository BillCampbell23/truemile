/**
 * Fixed decorative background layers. Both are aria-hidden + pointer-events
 * none and sit at z-0; screen content lives in a z-10 wrapper above them.
 * Pure presentation, server-compatible.
 */

/** Film-grain texture layer. */
export function Grain() {
  return <div aria-hidden className="tm-grain" />;
}

/** Ambient emerald aura (top + bottom radial glows, gently drifting). */
export function Aura() {
  return <div aria-hidden className="tm-aura motion-safe-drift" />;
}
