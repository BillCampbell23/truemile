/** True iff `email` is listed in the ADMIN_EMAILS env var (comma-separated,
 *  case-insensitive, whitespace-trimmed). Server-only usage. */
export function isAdmin(email: string | null | undefined): boolean {
  if (!email) return false;
  const allow = (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allow.includes(email.trim().toLowerCase());
}
