-- TrueMile — truck profile columns on public.trucks
--
-- Adds the physical profile that makes a route truck-LEGAL rather than
-- merely drivable: height keeps you out from under a low bridge, gross
-- weight off a posted secondary road, hazmat out of banned tunnels.
-- Consumed by lib/integrations/here.ts via HERE Routing v8 vehicle[...] params.
--
-- Stored in the units drivers speak (inches / pounds / feet); converted to
-- HERE's centimeters + kilograms at the integration boundary only.
--
-- Every column is NOT NULL DEFAULT with standard 5-axle 53' dry-van values,
-- so existing trucks get a correct profile with no backfill and no broken
-- reads. RLS on public.trucks is owner-only already; new columns inherit it.
--
-- Safe to run once in the Supabase Dashboard SQL Editor.

alter table public.trucks
  add column if not exists height_in numeric not null default 162,          -- 13'6"
  add column if not exists gross_weight_lb numeric not null default 80000,  -- federal gross limit
  add column if not exists length_ft numeric not null default 53,           -- standard dry van
  add column if not exists axle_count integer not null default 5,
  add column if not exists hazmat text not null default 'none';

-- Sanity bounds. Deliberately generous — oversize and overweight permits are
-- a real thing — but tight enough that a typo can't produce a nonsense route.
--
-- Postgres has no ADD CONSTRAINT IF NOT EXISTS, so each is dropped first.
-- That makes the whole file safely re-runnable, which matters when it's
-- being pasted into a dashboard SQL editor by hand.
alter table public.trucks
  drop constraint if exists trucks_height_in_check,
  drop constraint if exists trucks_gross_weight_lb_check,
  drop constraint if exists trucks_length_ft_check,
  drop constraint if exists trucks_axle_count_check,
  drop constraint if exists trucks_hazmat_check;

alter table public.trucks
  add constraint trucks_height_in_check check (height_in > 0 and height_in <= 200),
  add constraint trucks_gross_weight_lb_check check (gross_weight_lb > 0 and gross_weight_lb <= 200000),
  add constraint trucks_length_ft_check check (length_ft > 0 and length_ft <= 100),
  add constraint trucks_axle_count_check check (axle_count >= 2 and axle_count <= 12),
  -- Mirrors HERE's vehicle[shippedHazardousGoods] enum, plus our own 'none'
  -- sentinel for the overwhelmingly common case. Keep in sync with
  -- HAZMAT_VALUES in lib/integrations/truckProfile.ts.
  add constraint trucks_hazmat_check check (
    hazmat in (
      'none', 'explosive', 'gas', 'flammable', 'combustible', 'organic',
      'poison', 'radioactive', 'corrosive', 'harmfulToWater', 'other'
    )
  );
