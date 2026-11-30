import { describe, expect, it } from 'vitest';
import { isTesterUser, verdictSplit, countSince, shapeDashboard } from './metrics';

describe('isTesterUser', () => {
  it('matches tester names by name or email, case-insensitive', () => {
    expect(isTesterUser('Tester-One Sample', null)).toBe(true);
    expect(isTesterUser(null, 'tester-two@x.com')).toBe(true);
    expect(isTesterUser('Bill', 'bill@x.com')).toBe(false);
  });
});

describe('verdictSplit', () => {
  it('counts each verdict and ignores null/unknown', () => {
    expect(
      verdictSplit([
        { verdict: 'green' },
        { verdict: 'green' },
        { verdict: 'red' },
        { verdict: null },
        { verdict: 'x' },
      ]),
    ).toEqual({ green: 2, yellow: 0, red: 1 });
  });
});

describe('countSince', () => {
  it('counts dates on/after the cutoff', () => {
    const since = new Date('2026-07-10T00:00:00Z');
    expect(countSince(['2026-07-11T00:00:00Z', '2026-07-10T00:00:00Z', '2026-07-09T23:59:59Z'], since)).toBe(2);
  });
});

describe('shapeDashboard', () => {
  const now = new Date('2026-07-18T12:00:00Z');
  it('rolls up signups, activation, loads, verdicts, and per-user activity', () => {
    const m = shapeDashboard({
      now,
      authUsers: [
        { id: 'u1', email: 'tester-one@x.com', created_at: '2026-07-17T00:00:00Z', last_sign_in_at: '2026-07-18T09:00:00Z' },
        { id: 'u2', email: 'bill@x.com', created_at: '2026-06-01T00:00:00Z', last_sign_in_at: '2026-07-01T00:00:00Z' },
      ],
      profiles: [
        { id: 'u1', name: 'Tester-One' },
        { id: 'u2', name: 'Bill' },
      ],
      econUserIds: ['u1'],
      loads: [
        { user_id: 'u1', verdict: 'green', created_at: '2026-07-18T10:00:00Z' },
        { user_id: 'u1', verdict: 'red', created_at: '2026-07-12T10:00:00Z' },
        { user_id: 'u2', verdict: 'yellow', created_at: '2026-05-01T10:00:00Z' },
      ],
    });
    expect(m.totalSignups).toBe(2);
    expect(m.newSignups7d).toBe(1);
    expect(m.activatedUsers).toBe(1);
    expect(m.loadsTotal).toBe(3);
    expect(m.loadsToday).toBe(1);
    expect(m.loads7d).toBe(2);
    expect(m.verdicts).toEqual({ green: 1, yellow: 1, red: 1 });
    const u1 = m.users.find((u) => u.id === 'u1')!;
    expect(u1).toMatchObject({ name: 'Tester-One', email: 'tester-one@x.com', loadCount: 2, isTester: true });
    expect(u1.lastLoadAt).toBe('2026-07-18T10:00:00Z');
    expect(m.users[0].id).toBe('u1');
  });
});
