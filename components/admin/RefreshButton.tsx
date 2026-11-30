'use client';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

export function RefreshButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      onClick={() => start(() => router.refresh())}
      disabled={pending}
      className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm font-medium text-zinc-100 disabled:opacity-50"
    >
      {pending ? 'Refreshing…' : 'Refresh'}
    </button>
  );
}
