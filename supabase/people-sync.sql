-- People list: download only what changed (Ethan, 2026-12-18; Supabase free plan download limit).
-- The app keeps the list of everyone on the device and asks only for rows changed since its copy (updated_at), so each
-- profile row gets a time the server stamps whenever anything on it really changes. Safe to run more than once.
alter table public.profiles add column if not exists updated_at timestamptz not null default now();
create index if not exists profiles_updated_at on public.profiles (updated_at);
-- runs after shp_guard (triggers fire by name), so a change shp_guard put back is not counted
create or replace function public.shp_profile_stamp() returns trigger language plpgsql set search_path = public as $$
begin   -- (avatar_v is left out: a generated column is still empty inside a before-trigger)
  new.updated_at := old.updated_at;
  if to_jsonb(new) - 'avatar_v' is distinct from to_jsonb(old) - 'avatar_v' then new.updated_at := now(); end if; return new; end $$;
drop trigger if exists shp_stamp on public.profiles;
create trigger shp_stamp before update on public.profiles for each row execute function public.shp_profile_stamp();
-- the public list carries the time too (same view as before plus updated_at at the end; keep avatar_v, never avatar)
create or replace view public.people as
  select id, name, division, role, disabled, last_seen, avatar_v, created_at, reports_to,
    case when public.my_role() in ('admin','owner') or id in (select public.shp_my_downline()) then apps end as apps, rank, updated_at from public.profiles
  where public.my_role() is not null;
revoke all on public.people from anon;
grant select on public.people to authenticated;
