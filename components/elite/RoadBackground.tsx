/**
 * Login-only cinematic open-road backdrop. A perspective asphalt trapezoid
 * runs to a vanishing point (~195,305 on the 390-wide reference), with emerald
 * road-edge lines, a horizon glow, growing centerline dashes, film grain and a
 * dark vignette so the glass login card stays readable. The centerline dashes
 * translate toward the viewer on a loop (implies driving); the global
 * reduced-motion kill switch freezes them to a static frame. Fixed, z-0,
 * aria-hidden, pointer-events none — pure decoration.
 */
export function RoadBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#050505]">
      {/* Emerald horizon glow near the vanishing point. */}
      <div
        className="absolute inset-0"
        style={{ background: 'radial-gradient(46% 26% at 50% 37%, rgb(16 185 129 / 0.16), transparent 68%)' }}
      />

      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 390 844"
        preserveAspectRatio="xMidYMax slice"
      >
        <defs>
          <linearGradient id="tm-road-asphalt" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0a1310" stopOpacity="0" />
            <stop offset="40%" stopColor="#0a1310" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#060a09" stopOpacity="0.95" />
          </linearGradient>
          <linearGradient id="tm-road-edge" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0" />
            <stop offset="55%" stopColor="#10b981" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#3ee6a0" stopOpacity="0.55" />
          </linearGradient>
          <clipPath id="tm-road-clip">
            <path d="M175 305 L215 305 L350 844 L40 844 Z" />
          </clipPath>
        </defs>

        {/* Asphalt */}
        <path d="M175 305 L215 305 L350 844 L40 844 Z" fill="url(#tm-road-asphalt)" />

        {/* Road edges */}
        <path d="M175 305 L40 844" stroke="url(#tm-road-edge)" strokeWidth="2" fill="none" />
        <path d="M215 305 L350 844" stroke="url(#tm-road-edge)" strokeWidth="2" fill="none" />

        {/* Centerline dashes — grow toward the viewer, translate on a loop. */}
        <g clipPath="url(#tm-road-clip)">
          <g className="tm-road-dash">
            {DASHES.map((d, i) => (
              <rect
                key={i}
                x={195 - d.w / 2}
                y={d.y}
                width={d.w}
                height={d.h}
                rx={d.w / 2}
                fill="#3ee6a0"
                opacity={d.o}
              />
            ))}
          </g>
        </g>
      </svg>

      {/* Film grain + vignette to keep the card legible. */}
      <div className="tm-grain !absolute" style={{ opacity: 0.05 }} />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, #050505 0%, transparent 22%, transparent 58%, rgb(5 5 5 / 0.85) 100%)',
        }}
      />
    </div>
  );
}

/** Perspective centerline dashes: wider/taller and more opaque toward the bottom. */
const DASHES = [
  { y: 320, w: 3, h: 10, o: 0.25 },
  { y: 360, w: 4, h: 14, o: 0.32 },
  { y: 410, w: 6, h: 18, o: 0.4 },
  { y: 470, w: 8, h: 24, o: 0.48 },
  { y: 545, w: 11, h: 30, o: 0.55 },
  { y: 635, w: 15, h: 38, o: 0.6 },
  { y: 740, w: 20, h: 46, o: 0.62 },
] as const;
