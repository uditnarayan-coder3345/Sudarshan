-- SUDARSHAN emergency contacts
-- Apply to the project used by the app (VITE_SUPABASE_URL), then enable
-- Authentication → Providers → Anonymous sign-ins in Supabase.

create table if not exists public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  email text,
  phone text,
  relationship text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists emergency_contacts_user_idx
  on public.emergency_contacts (user_id);

alter table public.emergency_contacts enable row level security;

drop policy if exists "emergency_contacts owner read" on public.emergency_contacts;
create policy "emergency_contacts owner read"
  on public.emergency_contacts for select
  using (auth.uid() = user_id);

drop policy if exists "emergency_contacts owner insert" on public.emergency_contacts;
create policy "emergency_contacts owner insert"
  on public.emergency_contacts for insert
  with check (auth.uid() = user_id);

drop policy if exists "emergency_contacts owner update" on public.emergency_contacts;
create policy "emergency_contacts owner update"
  on public.emergency_contacts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "emergency_contacts owner delete" on public.emergency_contacts;
create policy "emergency_contacts owner delete"
  on public.emergency_contacts for delete
  using (auth.uid() = user_id);

grant select, insert, update, delete on public.emergency_contacts to authenticated;

comment on table public.emergency_contacts is
  'Private per-user emergency contacts for SOS and I am Safe relays.';
