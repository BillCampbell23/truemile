import { createAdminClient } from '@/lib/supabase/admin';

export interface AuthUserLite {
  id: string;
  email: string | null;
  created_at: string;
  last_sign_in_at: string | null;
}
export interface ProfileLite {
  id: string;
  name: string | null;
}
export interface LoadLite {
  user_id: string;
  verdict: string | null;
  created_at: string;
}

export interface UserActivity {
  id: string;
  name: string | null;
  email: string | null;
  signedUpAt: string | null;
  lastSignInAt: string | null;
  loadCount: number;
  lastLoadAt: string | null;
  isTester: boolean;
}
export interface DashboardMetrics {
  totalSignups: number;
  newSignups7d: number;
  activatedUsers: number;
  loadsTotal: number;
  loadsToday: number;
  loads7d: number;
  verdicts: { green: number; yellow: number; red: number };
  users: UserActivity[];
}

const TESTER_NAMES = ['tester-one', 'tester-two'];

export function isTesterUser(name: string | null, email: string | null): boolean {
  const hay = `${name ?? ''} ${email ?? ''}`.toLowerCase();
  return TESTER_NAMES.some((t) => hay.includes(t));
}

export function verdictSplit(loads: Pick<LoadLite, 'verdict'>[]): { green: number; yellow: number; red: number } {
  const out = { green: 0, yellow: 0, red: 0 };
  for (const l of loads) {
    if (l.verdict === 'green' || l.verdict === 'yellow' || l.verdict === 'red') out[l.verdict]++;
  }
  return out;
}

export function countSince(isoDates: string[], since: Date): number {
  const cut = since.getTime();
  return isoDates.filter((d) => new Date(d).getTime() >= cut).length;
}

function startOfUtcDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function shapeDashboard(input: {
  authUsers: AuthUserLite[];
  profiles: ProfileLite[];
  econUserIds: string[];
  loads: LoadLite[];
  now: Date;
}): DashboardMetrics {
  const { authUsers, profiles, econUserIds, loads, now } = input;
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const todayStart = startOfUtcDay(now);
  const nameById = new Map(profiles.map((p) => [p.id, p.name] as const));
  const activated = new Set(econUserIds);

  const loadsByUser = new Map<string, LoadLite[]>();
  for (const l of loads) {
    const arr = loadsByUser.get(l.user_id) ?? [];
    arr.push(l);
    loadsByUser.set(l.user_id, arr);
  }

  const users: UserActivity[] = authUsers.map((u) => {
    const name = nameById.get(u.id) ?? null;
    const uLoads = loadsByUser.get(u.id) ?? [];
    const lastLoadAt = uLoads.reduce<string | null>(
      (acc, l) => (acc === null || new Date(l.created_at) > new Date(acc) ? l.created_at : acc),
      null,
    );
    return {
      id: u.id,
      name,
      email: u.email,
      signedUpAt: u.created_at,
      lastSignInAt: u.last_sign_in_at,
      loadCount: uLoads.length,
      lastLoadAt,
      isTester: isTesterUser(name, u.email),
    };
  });

  const activityTime = (u: UserActivity) =>
    Math.max(
      u.lastLoadAt ? new Date(u.lastLoadAt).getTime() : 0,
      u.lastSignInAt ? new Date(u.lastSignInAt).getTime() : 0,
    );
  users.sort((a, b) => activityTime(b) - activityTime(a));

  const loadDates = loads.map((l) => l.created_at);
  return {
    totalSignups: authUsers.length,
    newSignups7d: countSince(
      authUsers.map((u) => u.created_at),
      sevenDaysAgo,
    ),
    activatedUsers: authUsers.filter((u) => activated.has(u.id)).length,
    loadsTotal: loads.length,
    loadsToday: countSince(loadDates, todayStart),
    loads7d: countSince(loadDates, sevenDaysAgo),
    verdicts: verdictSplit(loads),
    users,
  };
}

/** Server-only. Fetches cross-user rows via the service role and shapes them. */
export async function getDashboardMetrics(): Promise<DashboardMetrics> {
  const admin = createAdminClient();

  const [{ data: usersData, error: usersErr }, profilesRes, econRes, loadsRes] = await Promise.all([
    admin.auth.admin.listUsers({ perPage: 1000 }),
    admin.from('profiles').select('id,name'),
    admin.from('truck_economics').select('user_id'),
    admin.from('loads').select('user_id,verdict,created_at'),
  ]);

  if (usersErr) throw usersErr;
  if (profilesRes.error) throw profilesRes.error;
  if (econRes.error) throw econRes.error;
  if (loadsRes.error) throw loadsRes.error;

  const authUsers: AuthUserLite[] = (usersData?.users ?? []).map((u) => ({
    id: u.id,
    email: u.email ?? null,
    created_at: u.created_at,
    last_sign_in_at: u.last_sign_in_at ?? null,
  }));

  return shapeDashboard({
    authUsers,
    profiles: (profilesRes.data ?? []) as ProfileLite[],
    econUserIds: (econRes.data ?? []).map((r: { user_id: string }) => r.user_id),
    loads: (loadsRes.data ?? []) as LoadLite[],
    now: new Date(),
  });
}
