export interface StatCardProps {
  label: string;
  value: string;
  sub?: string;
  /** 'danger' renders the value/sub in red — used for a negative reserve balance. */
  tone?: 'default' | 'danger';
}

/** Small presentational stat tile on the elite gradient-hairline bezel.
 *  Server-compatible: no client-only APIs, pure props in / markup out. */
export function StatCard({ label, value, sub, tone = 'default' }: StatCardProps) {
  const valueClass = tone === 'danger' ? 'text-red-300' : 'text-zinc-50';
  const subClass = tone === 'danger' ? 'text-red-300/80' : 'text-zinc-400';

  return (
    <div className={`tm-bezel p-5 ${tone === 'danger' ? 'ring-1 ring-inset ring-red-500/20' : ''}`}>
      <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-400">{label}</p>
      <p className={`mt-2 text-2xl font-semibold tabular-nums tracking-tight ${valueClass}`}>{value}</p>
      {sub ? <p className={`mt-1 text-xs ${subClass}`}>{sub}</p> : null}
    </div>
  );
}
