export interface Segment {
  label: string;
  /** Real value (e.g. a cpm component in $). Widths are derived from these. */
  value: number;
  /** Preformatted display value, e.g. "$0.43". */
  display: string;
}

export interface SegmentBarProps {
  segments: Segment[];
}

/** deep → core → bright emerald ramp, indexed per segment. */
const RAMP = ['var(--em-deep)', 'var(--em-core)', 'var(--em-bright)'];

/**
 * CPM breakdown as a segmented horizontal bar. Segment widths come straight
 * from the real `value`s (normalized to their sum) — never hardcoded. Pure
 * presentation; server-compatible. Grow animation is CSS-only + reduced-motion
 * gated. Renders nothing meaningful if the total is non-positive.
 */
export function SegmentBar({ segments }: SegmentBarProps) {
  const total = segments.reduce((s, seg) => s + Math.max(0, seg.value), 0);
  const safeTotal = total > 0 ? total : 1;

  return (
    <div>
      <div
        className="flex h-2.5 w-full items-stretch gap-1.5 overflow-hidden rounded-full"
        role="presentation"
      >
        {segments.map((seg, i) => {
          const pct = (Math.max(0, seg.value) / safeTotal) * 100;
          return (
            <div
              key={seg.label}
              className="tm-seg-grow h-full rounded-full"
              style={{
                width: `${pct}%`,
                background: RAMP[i % RAMP.length],
                boxShadow: '0 0 12px -2px rgb(16 185 129 / 0.55)',
              }}
            />
          );
        })}
      </div>
      <div className="mt-3 flex items-center justify-between text-sm">
        {segments.map((seg) => (
          <span key={seg.label} className="text-zinc-400">
            {seg.label} <span className="font-semibold text-zinc-200">{seg.display}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
