# TrueMile

**Live app:** https://truemileapp.com

A mobile-first web app for owner-operator truck drivers. Before accepting a load, a driver needs to know whether it actually makes money once fuel, fixed costs, wear, and unpaid deadhead miles are counted. Most drivers judge loads by gross rate per loaded mile. TrueMile calculates the driver's true cost per mile and gives every load a green, yellow, or red verdict based on net profit across all miles driven.

TrueMile is currently being tested by its first drivers.

## Features

- **Load Check.** Enter the rate, loaded miles, deadhead miles, and tolls. The app returns net profit, net per total mile, and a green, yellow, or red verdict. Deadhead miles are prefilled at 12% of loaded miles until the driver enters a number.
- **True cost per mile.** Combines fixed monthly costs (truck note, insurance, permits, subscriptions), fuel (price ÷ MPG), and a maintenance-reserve rate. The cost is shown as a breakdown, not a single number.
- **Mileage lookup.** Gets truck-legal routing from HERE, using the truck's height, weight, length, axles, and hazmat class. Falls back to a labeled Mapbox driving estimate, then to manual entry.
- **GPS.** Shows the driver's current location, can fill the pickup field, and can route the deadhead from the current location to the pickup.
- **Diesel price autofill.** In Settings, fills the fuel price from the EIA's weekly national average for on-highway diesel.
- **Loads list and dashboard.** The loads list tracks each load as passed, quoted, accepted, or completed. The dashboard shows the month's net profit and how the truck is performing.
- **Maintenance reserve.** A repair fund calculated from completed-load miles × the reserve rate, minus repairs paid from the reserve. Includes repair history.
- **Settings.** Truck costs, MPG, monthly miles, verdict thresholds (entered as gross $/loaded mile, the way drivers think, and converted to net $/total mile), and the truck profile.
- **Works offline.** Installable PWA with a service worker. Load Check runs without signal, and saves are queued locally and synced when the connection returns.
- **Passwordless login** with a Supabase email one-time code. Data is scoped to each user with row-level security.
- **Admin dashboard** (`/admin`, limited to an email allow-list) showing signups, activation, loads and verdicts, and per-user last-active time.

## Tech stack

| | Version |
|---|---|
| Node.js | **22 or newer** (`@supabase/supabase-js` requires `>=22`; verified on Node 24.14.1) |
| Next.js (App Router, Server Actions, `proxy.ts`) | 16.2.10 |
| React | 19.2.4 |
| TypeScript | 5.9 |
| Tailwind CSS | 4.3 |
| Supabase (Postgres, Auth, RLS) via `@supabase/supabase-js` / `@supabase/ssr` | 2.110 / 0.12 |
| Vitest (+ v8 coverage) | 4.1.10 |
| ESLint (`eslint-config-next`) | 9.39 |
| External APIs | HERE Routing, Mapbox Directions, EIA Open Data |

**Tests:** 187 unit tests in 17 files. They cover cost-per-mile and verdict math, the reserve, thresholds, routing integrations, the offline queue, settings validation and admin metrics.

## Getting started

```bash
git clone https://github.com/BillCampbell23/truemile.git
cd truemile
npm ci
```

Create `.env.local` with the following variables. Keep every value secret except the `NEXT_PUBLIC_*` ones.

| Variable | Needed for |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase auth and data |
| `SUPABASE_SERVICE_ROLE_KEY` | server-only; the `/admin` dashboard |
| `ADMIN_EMAILS` | comma-separated emails allowed into `/admin` |
| `HERE_API_KEY` | optional: truck-legal routing (falls back to Mapbox) |
| `MAPBOX_TOKEN` | optional: driving-distance fallback and reverse geocoding |
| `EIA_API_KEY` | optional: diesel price autofill |

Run the SQL files in `supabase/migrations/` against your Supabase project. Without any optional keys, the app falls back to manual entry.

```bash
npm run dev    # http://localhost:3000
npm test       # vitest run (pure logic, no database or keys needed)
npm run lint
npm run build
```

## Project layout

```
app/(app)/          Dashboard, Load Check, Loads, Maintenance, Settings
app/admin/          operator dashboard
app/login/          email one-time-code login
lib/economics/      cost-per-mile, load verdict, reserve math (pure functions)
lib/integrations/   HERE, Mapbox, EIA, unit conversions
lib/offline/        offline save queue
supabase/           SQL migrations
```

Routing and GPS details are in [`docs/routing-and-gps.md`](docs/routing-and-gps.md).

---

Built by Bill Campbell with AI coding agents. I direct the work, then test, fix and ship it.
