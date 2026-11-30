import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAdmin } from './access';

afterEach(() => vi.unstubAllEnvs());

describe('isAdmin', () => {
  it('is true for a listed email (case-insensitive, trimmed)', () => {
    vi.stubEnv('ADMIN_EMAILS', 'owner@example.com, other@x.com');
    expect(isAdmin('Owner@Example.com')).toBe(true);
    expect(isAdmin('  other@x.com  ')).toBe(true);
  });

  it('is false for an unlisted email, null, or unset env', () => {
    vi.stubEnv('ADMIN_EMAILS', 'admin@x.com');
    expect(isAdmin('stranger@x.com')).toBe(false);
    expect(isAdmin(null)).toBe(false);
    expect(isAdmin(undefined)).toBe(false);
    vi.stubEnv('ADMIN_EMAILS', '');
    expect(isAdmin('admin@x.com')).toBe(false);
  });
});
