import { getDashboardMetrics } from '@/lib/admin/metrics';
import { StatCard } from '@/components/admin/StatCard';
import { VerdictBar } from '@/components/admin/VerdictBar';
import { UserActivityTable } from '@/components/admin/UserActivityTable';
import { RefreshButton } from '@/components/admin/RefreshButton';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const m = await getDashboardMetrics();
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium text-zinc-400">Usage overview</h2>
        <RefreshButton />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Signups" value={m.totalSignups} sub={`+${m.newSignups7d} in 7d`} />
        <StatCard label="Activated" value={m.activatedUsers} sub="set up their truck" />
        <StatCard label="Loads today" value={m.loadsToday} sub={`${m.loads7d} in 7d`} />
        <StatCard label="Loads total" value={m.loadsTotal} />
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-4">
        <div className="mb-3 text-xs uppercase tracking-wide text-zinc-500">Load verdicts</div>
        <VerdictBar green={m.verdicts.green} yellow={m.verdicts.yellow} red={m.verdicts.red} />
      </div>

      <div>
        <div className="mb-2 text-xs uppercase tracking-wide text-zinc-500">Users &amp; testers</div>
        <UserActivityTable users={m.users} />
      </div>

      <div className="rounded-xl border border-dashed border-zinc-800 px-4 py-4 text-sm text-zinc-500">
        Revenue — wired up when billing is live (MRR, active subscriptions).
      </div>
    </div>
  );
}
