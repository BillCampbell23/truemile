# Operator Dashboard (/admin)

Admin-only usage view: signups, activation, loads + verdicts, per-user/tester last-active.

## Setup
1. `.env.local` (and Vercel → Project → Settings → Environment Variables):
   - `SUPABASE_SERVICE_ROLE_KEY` = Supabase → Settings → API → **service_role** key (secret, server-only — never `NEXT_PUBLIC`).
   - `ADMIN_EMAILS` = comma-separated admin emails.
2. Restart `npm run dev`.
3. Log in as an admin email, visit `/admin`. Non-admins are redirected to `/`.

## Notes
- Reads cross-user data via the service role (bypasses RLS) — server-only, never shipped to the browser.
- Metric windows use UTC day boundaries. Real-time + revenue (post-billing) are future work.
