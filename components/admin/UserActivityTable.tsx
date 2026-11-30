import type { UserActivity } from '@/lib/admin/metrics';

function fmt(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function UserActivityTable({ users }: { users: UserActivity[] }) {
  if (users.length === 0) return <p className="text-sm text-zinc-500">No users yet.</p>;
  return (
    <div className="overflow-x-auto rounded-xl border border-zinc-800">
      <table className="w-full text-left text-sm">
        <thead className="bg-zinc-950 text-xs uppercase tracking-wide text-zinc-500">
          <tr>
            <th className="px-3 py-2 font-medium">User</th>
            <th className="px-3 py-2 font-medium">Signed up</th>
            <th className="px-3 py-2 font-medium">Last sign-in</th>
            <th className="px-3 py-2 font-medium">Loads</th>
            <th className="px-3 py-2 font-medium">Last load</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id} className={`border-t border-zinc-900 ${u.isTester ? 'bg-emerald-950/30' : ''}`}>
              <td className="px-3 py-2">
                <div className="font-medium text-zinc-100">
                  {u.name ?? '—'} {u.isTester ? <span className="ml-1 text-xs text-emerald-400">tester</span> : null}
                </div>
                <div className="text-xs text-zinc-500">{u.email ?? '—'}</div>
              </td>
              <td className="px-3 py-2 text-zinc-400">{fmt(u.signedUpAt)}</td>
              <td className="px-3 py-2 text-zinc-400">{fmt(u.lastSignInAt)}</td>
              <td className="px-3 py-2 text-zinc-200">{u.loadCount}</td>
              <td className="px-3 py-2 text-zinc-400">{fmt(u.lastLoadAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
