-- Smart Home Pros accounts: run this ONCE in your Supabase project (SQL Editor > New query > paste all > Run).
-- It is safe to run again. The FIRST account created after this becomes the owner (the only person with the Admin page),
-- so sign up yourself right after running it.

-- ---------- people ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text not null default '',
  name text not null default '',
  phone text not null default '',
  division text not null default 'evolution' check (division in ('evolution','puma','coalition','triumph')),
  role text not null default 'rep' check (role in ('rep','manager','admin','owner')),
  apps jsonb not null default '{"pitch":true,"recruit":true,"pulse":true,"book":true}',
  disabled boolean not null default false,
  watch jsonb not null default '[]',
  created_at timestamptz not null default now(),
  last_seen timestamptz
);
alter table public.profiles enable row level security;

-- the signed-in person's role and division (null when removed)
create or replace function public.my_role() returns text language sql stable security definer set search_path = public as
$$ select role from public.profiles where id = auth.uid() and not disabled $$;
create or replace function public.my_division() returns text language sql stable security definer set search_path = public as
$$ select division from public.profiles where id = auth.uid() and not disabled $$;

-- a new account gets its profile from the sign-up form; the very first account is the owner
create or replace function public.shp_on_signup() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, name, phone, division, role)
  values (new.id, lower(new.email),
    left(coalesce(new.raw_user_meta_data->>'name', ''), 80),
    left(coalesce(new.raw_user_meta_data->>'phone', ''), 30),
    case when new.raw_user_meta_data->>'division' in ('evolution','puma','coalition','triumph') then new.raw_user_meta_data->>'division' else 'evolution' end,
    case when exists (select 1 from public.profiles) then 'rep' else 'owner' end)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists shp_on_signup on auth.users;
create trigger shp_on_signup after insert on auth.users for each row execute function public.shp_on_signup();

-- people edit their own name, phone, division, watch list and last-seen time; only the owner changes role, apps and access;
-- nobody can make a second owner, and the owner cannot be demoted or removed
create or replace function public.shp_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(public.my_role(), '') <> 'owner' then
    new.role := old.role; new.apps := old.apps; new.disabled := old.disabled;
  end if;
  new.email := old.email; new.created_at := old.created_at;
  if new.role = 'owner' and old.role <> 'owner' then new.role := old.role; end if;
  if old.role = 'owner' then new.role := 'owner'; new.disabled := false; end if;
  return new;
end $$;
drop trigger if exists shp_guard on public.profiles;
create trigger shp_guard before update on public.profiles for each row execute function public.shp_guard();

drop policy if exists "read profiles" on public.profiles;
create policy "read profiles" on public.profiles for select to authenticated
  using (id = auth.uid() or public.my_role() in ('admin','owner'));
drop policy if exists "update profiles" on public.profiles;
create policy "update profiles" on public.profiles for update to authenticated
  using ((id = auth.uid() and public.my_role() is not null) or public.my_role() = 'owner');

-- what everyone signed in may see about everyone else (no email or phone)
create or replace view public.people as
  select id, name, division, role, disabled, last_seen from public.profiles where public.my_role() is not null;
revoke all on public.people from anon;
grant select on public.people to authenticated;

-- ---------- announcements ----------
create table if not exists public.announcements (
  id bigint generated always as identity primary key,
  author uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  aud text not null check (aud in ('all','division')),
  division text check (division in ('evolution','puma','coalition','triumph')),
  title text not null check (length(title) between 1 and 120),
  body text not null check (length(body) between 1 and 2000),
  urgent boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.announcements enable row level security;
drop policy if exists "read announcements" on public.announcements;
create policy "read announcements" on public.announcements for select to authenticated
  using (public.my_role() is not null and (aud = 'all' or division = public.my_division() or author = auth.uid() or public.my_role() in ('admin','owner')));
drop policy if exists "post announcements" on public.announcements;
create policy "post announcements" on public.announcements for insert to authenticated
  with check (author = auth.uid() and (public.my_role() in ('admin','owner')
    or (public.my_role() = 'manager' and aud = 'division' and division = public.my_division())));
drop policy if exists "delete announcements" on public.announcements;
create policy "delete announcements" on public.announcements for delete to authenticated
  using (author = auth.uid() or public.my_role() = 'owner');

-- ---------- app usage ----------
create table if not exists public.usage (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  a text not null check (length(a) <= 40),
  t timestamptz not null default now()
);
create index if not exists usage_user_t on public.usage (user_id, t);
alter table public.usage enable row level security;
drop policy if exists "log usage" on public.usage;
create policy "log usage" on public.usage for insert to authenticated with check (user_id = auth.uid() and public.my_role() is not null);

-- last 30 days, counted per person, day and app: admins and the owner see everyone, managers their division, others themselves
create or replace function public.usage_summary() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('u', x.user_id, 'd', x.day, 'a', x.a, 'n', x.n)), '[]'::jsonb) from (
    select u.user_id, (u.t at time zone 'America/Denver')::date as day, u.a, count(*)::int as n
    from public.usage u join public.profiles p on p.id = u.user_id
    where u.t > now() - interval '31 days'
      and (public.my_role() in ('admin','owner') or (public.my_role() = 'manager' and p.division = public.my_division()) or u.user_id = auth.uid())
    group by 1, 2, 3) x $$;
revoke all on function public.usage_summary() from anon;
grant execute on function public.usage_summary() to authenticated;
