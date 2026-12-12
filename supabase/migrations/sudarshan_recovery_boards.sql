-- SUDARSHAN Community Recovery boards
-- Apply with: supabase db push (or paste into the Supabase SQL editor).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Missing & found persons
-- ---------------------------------------------------------------------------
create table if not exists public.missing_persons (
  id uuid primary key default gen_random_uuid(),
  report_type text not null check (report_type in ('missing', 'found')),
  person_name text not null,
  age integer check (age is null or (age >= 0 and age <= 120)),
  gender text,
  last_seen_location text not null,
  lat double precision check (lat is null or (lat >= -90 and lat <= 90)),
  lng double precision check (lng is null or (lng >= -180 and lng <= 180)),
  description text,
  photo_url text,
  contact_phone text,
  status text not null default 'open'
    check (status in ('open', 'reunited', 'archived')),
  created_at timestamptz not null default now()
);

create index if not exists missing_persons_status_idx
  on public.missing_persons (status);
create index if not exists missing_persons_type_idx
  on public.missing_persons (report_type);
create index if not exists missing_persons_created_idx
  on public.missing_persons (created_at desc);

alter table public.missing_persons enable row level security;

drop policy if exists "missing_persons public read" on public.missing_persons;
create policy "missing_persons public read"
  on public.missing_persons for select
  using (true);

drop policy if exists "missing_persons public insert" on public.missing_persons;
create policy "missing_persons public insert"
  on public.missing_persons for insert
  with check (true);

drop policy if exists "missing_persons public status update" on public.missing_persons;
create policy "missing_persons public status update"
  on public.missing_persons for update
  using (true)
  with check (true);

grant select, insert on public.missing_persons to anon, authenticated;
revoke update on public.missing_persons from anon, authenticated;
grant update (status) on public.missing_persons to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Road blocks, fallen wires, flooded roads and fallen trees
-- ---------------------------------------------------------------------------
create table if not exists public.hazard_reports (
  id uuid primary key default gen_random_uuid(),
  hazard_type text not null
    check (hazard_type in ('road_block', 'fallen_wire', 'flooded_road', 'tree_down')),
  severity text not null default 'high'
    check (severity in ('medium', 'high', 'critical')),
  location_label text not null,
  lat double precision check (lat is null or (lat >= -90 and lat <= 90)),
  lng double precision check (lng is null or (lng >= -180 and lng <= 180)),
  notes text,
  photo_url text,
  status text not null default 'active'
    check (status in ('active', 'cleared')),
  created_at timestamptz not null default now()
);

create index if not exists hazard_reports_status_idx
  on public.hazard_reports (status);
create index if not exists hazard_reports_type_idx
  on public.hazard_reports (hazard_type);
create index if not exists hazard_reports_created_idx
  on public.hazard_reports (created_at desc);

alter table public.hazard_reports enable row level security;

drop policy if exists "hazard_reports public read" on public.hazard_reports;
create policy "hazard_reports public read"
  on public.hazard_reports for select
  using (true);

drop policy if exists "hazard_reports public insert" on public.hazard_reports;
create policy "hazard_reports public insert"
  on public.hazard_reports for insert
  with check (true);

drop policy if exists "hazard_reports public status update" on public.hazard_reports;
create policy "hazard_reports public status update"
  on public.hazard_reports for update
  using (true)
  with check (true);

grant select, insert on public.hazard_reports to anon, authenticated;
revoke update on public.hazard_reports from anon, authenticated;
grant update (status) on public.hazard_reports to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Relief requests: food, water, medicine and shelter
-- ---------------------------------------------------------------------------
create table if not exists public.relief_requests (
  id uuid primary key default gen_random_uuid(),
  category text not null
    check (category in ('food', 'water', 'medicine', 'shelter')),
  urgency text not null default 'normal'
    check (urgency in ('normal', 'high', 'critical')),
  household_count integer not null default 1
    check (household_count >= 1 and household_count <= 5000),
  location_label text not null,
  lat double precision check (lat is null or (lat >= -90 and lat <= 90)),
  lng double precision check (lng is null or (lng >= -180 and lng <= 180)),
  details text,
  contact_phone text,
  status text not null default 'needed'
    check (status in ('needed', 'dispatched', 'fulfilled')),
  created_at timestamptz not null default now()
);

create index if not exists relief_requests_status_idx
  on public.relief_requests (status);
create index if not exists relief_requests_category_idx
  on public.relief_requests (category);
create index if not exists relief_requests_created_idx
  on public.relief_requests (created_at desc);

alter table public.relief_requests enable row level security;

drop policy if exists "relief_requests public read" on public.relief_requests;
create policy "relief_requests public read"
  on public.relief_requests for select
  using (true);

drop policy if exists "relief_requests public insert" on public.relief_requests;
create policy "relief_requests public insert"
  on public.relief_requests for insert
  with check (true);

drop policy if exists "relief_requests public status update" on public.relief_requests;
create policy "relief_requests public status update"
  on public.relief_requests for update
  using (true)
  with check (true);

grant select, insert on public.relief_requests to anon, authenticated;
revoke update on public.relief_requests from anon, authenticated;
grant update (status) on public.relief_requests to anon, authenticated;

comment on table public.missing_persons is
  'Community missing/found person reports for the SUDARSHAN reunification board.';
comment on table public.hazard_reports is
  'Community road hazards rendered as pins on the Leaflet emergency map.';
comment on table public.relief_requests is
  'Community food, water, medicine and shelter requests for responders.';
