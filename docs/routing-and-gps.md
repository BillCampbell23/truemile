# Truck-legal routing + GPS (Load Check)

Load Check's "Look up miles" panel fills **Loaded mi** and **Deadhead mi** from real routing instead of typing and guessing.

## Provider ladder

```
HERE truck routing   truck-legal: bridge heights, weight/length limits, hazmat bans
      ↓ falls back to
Mapbox driving       car distance — an ESTIMATE, always labeled as such
      ↓ falls back to
manual entry         always works, including offline
```

Every result carries a `source` (`'truck' | 'driving'`) and the UI labels it. A car estimate presented as truck miles is worse than no estimate — it routes a 13'6" trailer under a 12'8" bridge with full confidence.

## Setup

1. **`HERE_API_KEY`** — register a free developer account at [HERE](https://www.here.com/get-started) → create a REST API key. Add to `.env.local` and Vercel → Project → Settings → Environment Variables (Production).
   Without it everything transparently falls back to Mapbox, so the app works fine before the key exists.
2. **`MAPBOX_TOKEN`** — already set (Task 20). Still the fallback; do not remove.
3. Run migration `supabase/migrations/20260722000001_truck_profile.sql` in the Supabase SQL Editor.
4. Env vars only apply to deploys made **after** they're set — redeploy.

> `vercel env pull` redacts encrypted secrets to empty strings. Don't use it to check whether a key is set; use `vercel env ls` or the dashboard.

## Truck profile

`public.trucks` carries the physical profile that makes a route legal: `height_in`, `gross_weight_lb`, `length_ft`, `axle_count`, `hazmat`. Editable in **Settings → Truck profile**.

Stored in the units drivers speak (inches / pounds / feet); converted to HERE's centimeters + kilograms only at the integration boundary (`lib/integrations/truckProfile.ts`). Columns are `NOT NULL DEFAULT` with standard 5-axle 53' dry-van values, so existing trucks get a correct profile with no backfill.

`hazmat` mirrors HERE's `vehicle[shippedHazardousGoods]` enum plus a `'none'` sentinel — the CHECK constraint and `HAZMAT_VALUES` in `truckProfile.ts` must stay in sync.

The profile is loaded **server-side** inside the Load Check actions, never sent to the browser: it decides which roads are legal, so a tampered client payload doesn't get to choose it.

## GPS — three distinct outputs

Deliberately separate, so the driver always knows which number came from where:

| Output | What it does | How it's marked |
|---|---|---|
| **Readout** | Names your current position | `📍 You are here — Ardmore, OK`. Fills nothing. |
| **Pickup fill** | Writes that label into Pickup | `from GPS` tag on the field — **clears the instant they type** |
| **Routed deadhead** | Routes current position → pickup | Hint swaps from *"Auto-filled at 12%"* to *"📍 Routed from your location — 84 mi"* |

**The deadhead one matters most.** Deadhead feeds straight into the verdict via `netPerTotalMile`, and it otherwise prefills at 12% of loaded miles — a guess. When the routed number lands, the form sets `deadheadTouched`, which is the *only* thing stopping the 12% prefill from silently overwriting it on the next loaded-miles change.

## Invariants

- **The brain is untouched.** `lib/economics` sees nothing new. Every number enters through the existing `applyLoadedMiles()` / deadhead state — the same path a manual keystroke takes.
- **Never throws.** Missing key, failed geocode, no route, timeout, malformed payload → `null` / an `ok: false` reason. Manual entry always remains available.
- **Offline-safe.** All four network buttons disable when `navigator.onLine` is false and read *"needs signal — enter miles manually."* The verdict still computes offline.
- Geolocation needs a secure context — `truemileapp.com` and `localhost` qualify; plain http reports `unavailable`.

## Files

| File | Role |
|---|---|
| `lib/integrations/mileage.ts` | Facade — picks the provider, attaches `source` |
| `lib/integrations/here.ts` | HERE truck routing, geocode, reverse-geocode |
| `lib/integrations/mapbox.ts` | Mapbox fallback (driving distance + reverse-geocode) |
| `lib/integrations/truckProfile.ts` | Profile type, defaults, row coercion, HERE `vehicle[...]` params |
| `lib/integrations/units.ts` | Pure conversions (m→mi, in→cm, lb→kg, ft→cm, height display) |
| `lib/hooks/useCurrentPosition.ts` | Geolocation wrapper with explicit failure states |
| `lib/hooks/useOnline.ts` | Connectivity flag for gating network-only controls |

## Upgrade ladder

Mapbox (car) → **HERE (truck-legal, current)** → PC\*MILER / Trimble Maps (enterprise; matches the "practical miles" brokers actually bill on). Swap the provider inside `mileage.ts`; nothing above it changes.
