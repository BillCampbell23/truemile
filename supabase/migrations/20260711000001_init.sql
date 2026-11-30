-- TrueMile Phase 1 — initial schema migration
-- Tables: profiles, trucks, truck_economics, loads, expenses, maintenance
-- RLS: owner-only on all six tables
-- Trigger: auto-create profile row on new auth.users insert
-- Safe to run once in the Supabase Dashboard SQL Editor.

-- =========================================================
-- profiles
-- =========================================================
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text,
  role text not null default 'owner_operator'
    check (role in ('owner_operator', 'dispatcher')),
  created_at timestamptz not null default now()
);

-- =========================================================
-- trucks
-- =========================================================
create table public.trucks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  unit_name text not null default 'Truck 1',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- =========================================================
-- truck_economics
-- =========================================================
create table public.truck_economics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  truck_id uuid not null unique references public.trucks (id) on delete cascade,
  -- shape: {truckNote, insurance, permits, subscriptions, other?}
  fixed_monthly_costs jsonb not null,
  avg_mpg numeric not null check (avg_mpg > 0),
  fuel_price numeric not null check (fuel_price >= 0),
  reserve_rate_cpm numeric not null check (reserve_rate_cpm >= 0),
  est_monthly_miles numeric not null check (est_monthly_miles > 0),
  green_min_net_per_mile numeric not null,
  red_max_net_per_mile numeric not null,
  updated_at timestamptz not null default now()
);

-- =========================================================
-- loads
-- =========================================================
create table public.loads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  truck_id uuid not null references public.trucks (id) on delete cascade,
  broker text,
  origin text,
  destination text,
  rate numeric not null check (rate >= 0),
  loaded_miles numeric not null check (loaded_miles > 0),
  deadhead_miles numeric not null default 0 check (deadhead_miles >= 0),
  tolls numeric not null default 0,
  status text not null default 'quoted'
    check (status in ('quoted', 'accepted', 'completed', 'passed')),
  verdict text check (verdict in ('green', 'yellow', 'red')),
  net_profit numeric,
  net_per_total_mile numeric,
  cpm_snapshot jsonb,
  actual_rate numeric,
  actual_loaded_miles numeric,
  actual_deadhead_miles numeric,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index loads_user_truck_status_created_idx
  on public.loads (user_id, truck_id, status, created_at desc);

-- =========================================================
-- expenses (schema-only this phase)
-- =========================================================
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  truck_id uuid not null references public.trucks (id) on delete cascade,
  load_id uuid references public.loads (id) on delete set null,
  category text not null,
  amount numeric not null check (amount >= 0),
  date date not null default current_date,
  odometer numeric,
  note text,
  created_at timestamptz not null default now()
);

-- =========================================================
-- maintenance
-- =========================================================
create table public.maintenance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  truck_id uuid not null references public.trucks (id) on delete cascade,
  item text not null,
  cost numeric not null check (cost >= 0),
  date date not null default current_date,
  odometer numeric,
  paid_from_reserve boolean not null default true,
  next_due text,
  note text,
  created_at timestamptz not null default now()
);

create index maintenance_user_truck_date_idx
  on public.maintenance (user_id, truck_id, date desc);

-- =========================================================
-- RLS
-- =========================================================
alter table public.profiles enable row level security;
alter table public.trucks enable row level security;
alter table public.truck_economics enable row level security;
alter table public.loads enable row level security;
alter table public.expenses enable row level security;
alter table public.maintenance enable row level security;

create policy profiles_owner_all on public.profiles
  for all
  using (id = auth.uid())
  with check (id = auth.uid());

create policy trucks_owner_all on public.trucks
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy truck_economics_owner_all on public.truck_economics
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy loads_owner_all on public.loads
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy expenses_owner_all on public.expenses
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy maintenance_owner_all on public.maintenance
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- =========================================================
-- Trigger: auto-create profile on new auth user
-- =========================================================
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, new.raw_user_meta_data ->> 'name');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
