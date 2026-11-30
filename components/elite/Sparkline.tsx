export interface SparklineProps {
  /** Real numeric series (e.g. cumulative month net). Never fabricated. */
  points: number[];
  className?: string;
}

const W = 120;
const H = 44;
const PAD = 3;

/**
 * Tiny emerald area+line sparkline. Draws whatever real series it is given;
 * with fewer than two points it renders a flat baseline (honest "no trend
 * yet" rather than an invented curve). Pure SVG, server-compatible.
 */
export function Sparkline({ points, className = 'h-11 w-full' }: SparklineProps) {
  const series = points.length >= 2 ? points : [points[0] ?? 0, points[0] ?? 0];

  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = max - min || 1;
  const stepX = (W - PAD * 2) / (series.length - 1);

  const coords = series.map((v, i) => {
    const x = PAD + i * stepX;
    // Invert Y (SVG origin top-left); flat series sits on the mid-line.
    const y = max === min ? H / 2 : PAD + (1 - (v - min) / span) * (H - PAD * 2);
    return [x, y] as const;
  });

  const line = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const area = `${line} L${coords[coords.length - 1][0].toFixed(1)} ${H} L${coords[0][0].toFixed(1)} ${H} Z`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={className} aria-hidden>
      <defs>
        <linearGradient id="tm-spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--em-core)" stopOpacity="0.35" />
          <stop offset="100%" stopColor="var(--em-core)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#tm-spark-fill)" />
      <path d={line} fill="none" stroke="var(--em-bright)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
