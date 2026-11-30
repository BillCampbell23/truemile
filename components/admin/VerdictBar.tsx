export function VerdictBar({ green, yellow, red }: { green: number; yellow: number; red: number }) {
  const total = green + yellow + red || 1;
  const seg = (n: number, cls: string) =>
    n ? <div className={cls} style={{ width: `${(n / total) * 100}%` }} /> : null;
  return (
    <div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-zinc-900">
        {seg(green, 'bg-emerald-500')}
        {seg(yellow, 'bg-amber-400')}
        {seg(red, 'bg-rose-500')}
      </div>
      <div className="mt-2 flex gap-4 text-xs text-zinc-400">
        <span className="text-emerald-400">Take {green}</span>
        <span className="text-amber-400">Caution {yellow}</span>
        <span className="text-rose-400">Pass {red}</span>
      </div>
    </div>
  );
}
