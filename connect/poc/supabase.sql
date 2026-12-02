-- Smart Home Pros accounts: run this ONCE in your Supabase project (SQL Editor > New query > paste all > Run).
-- It is safe to run again. The owner's account is recognised by its email (stored below only as a SHA-256 fingerprint);
-- everyone else signs up as a Rep, the base role, until an owner raises them.

-- ---------- people ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text not null default '',
  name text not null default '',
  phone text not null default '',
  division text not null default 'evolution' check (division in ('evolution','puma','coalition','triumph','corporate')),
  role text not null default 'rep' check (role in ('rep','manager','admin','owner')),
  apps jsonb not null default '{"pitch":true,"recruit":true,"pulse":true,"book":true}',
  disabled boolean not null default false,
  watch jsonb not null default '[]',
  created_at timestamptz not null default now(),
  last_seen timestamptz
);
alter table public.profiles enable row level security;
-- (projects set up earlier; the Standard role is gone, Rep is the base role)
alter table public.profiles add column if not exists promoted boolean not null default false;   -- an owner made by another owner
alter table public.profiles alter column role set default 'rep';
alter table public.profiles drop constraint if exists profiles_role_check;
do $$ begin if to_regclass('public.profiles') is not null and exists (select 1 from pg_trigger where tgname = 'shp_guard') then
  alter table public.profiles disable trigger shp_guard; update public.profiles set role = 'rep' where role not in ('rep','manager','admin','owner'); alter table public.profiles enable trigger shp_guard;
else update public.profiles set role = 'rep' where role not in ('rep','manager','admin','owner'); end if; end $$;
alter table public.profiles add constraint profiles_role_check check (role in ('rep','manager','admin','owner'));

-- the signed-in person's role and division (null when removed)
create or replace function public.my_role() returns text language sql stable security definer set search_path = public as
$$ select role from public.profiles where id = auth.uid() and not disabled $$;
create or replace function public.my_division() returns text language sql stable security definer set search_path = public as
$$ select division from public.profiles where id = auth.uid() and not disabled $$;

-- a new account gets its profile from the sign-up form: the owner's email becomes the owner, everyone else a Rep
-- Vivint badge ID: asked at sign-up and at every sign-in (the first one saves it; after that it has to match)
alter table public.profiles add column if not exists badge text not null default '';
alter table public.profiles drop constraint if exists profiles_badge_fmt;
alter table public.profiles add constraint profiles_badge_fmt check (badge = '' or badge ~ '^[A-Z0-9-]{3,20}$');
-- Corporate (2026-12-01): corporate employees helping build the app, not in a sales division
alter table public.profiles drop constraint if exists profiles_division_check;
alter table public.profiles add constraint profiles_division_check check (division in ('evolution','puma','coalition','triumph','corporate'));
create or replace function public.shp_on_signup() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, name, phone, badge, division, role)
  values (new.id, lower(new.email),
    left(coalesce(new.raw_user_meta_data->>'name', ''), 80),
    left(coalesce(new.raw_user_meta_data->>'phone', ''), 30),
    case when upper(coalesce(new.raw_user_meta_data->>'badge', '')) ~ '^[A-Z0-9-]{3,20}$' then upper(new.raw_user_meta_data->>'badge') else '' end,
    case when new.raw_user_meta_data->>'division' in ('evolution','puma','coalition','triumph','corporate') then new.raw_user_meta_data->>'division' else 'evolution' end,
    case when encode(sha256(convert_to(lower(new.email), 'UTF8')), 'hex') = '09648ebf18df10eea0f01624ed81ab5574b720680ddfd3777d90d800c610f388' then 'owner' else 'rep' end)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists shp_on_signup on auth.users;
create trigger shp_on_signup after insert on auth.users for each row execute function public.shp_on_signup();
-- Vivint emails only (2026-12-01): new accounts and email changes must be @vivint.com or @smarthomepros.com. Accounts made
-- before this keep working until they switch (the app makes them switch first); a change can't move one back to a personal email
create or replace function public.shp_work_email() returns trigger language plpgsql set search_path = public as $$
begin
  if new.email is not null and lower(new.email) !~ '^[^@\s]+@(vivint|smarthomepros)\.com$'
     and (tg_op = 'INSERT' or new.email is distinct from old.email) then
    raise exception 'SHP_WORK_EMAIL: Use your Vivint email (@vivint.com or @smarthomepros.com)';
  end if;
  return new;
end $$;
drop trigger if exists shp_work_email on auth.users;
create trigger shp_work_email before insert or update of email on auth.users for each row execute function public.shp_work_email();

-- people edit their own name, phone, division, watch list and last-seen time; only owners change roles, apps and access
-- (including making other owners); nobody changes their own role or access, and the founding owner can't be demoted or removed
create or replace function public.shp_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(public.my_role(), '') <> 'owner' or new.id = auth.uid() then
    new.role := old.role; new.apps := old.apps; new.disabled := old.disabled;
  end if;
  -- the profile email only ever follows the sign-in email (shp_on_email)
  if new.email is distinct from old.email and new.email is distinct from (select lower(u.email) from auth.users u where u.id = new.id) then new.email := old.email; end if;
  new.created_at := old.created_at;
  -- a badge ID, once saved, changes only by an owner
  if old.badge <> '' and coalesce(public.my_role(), '') <> 'owner' then new.badge := old.badge; end if;
  if old.role = 'owner' and not old.promoted then new.role := 'owner'; new.disabled := false; end if;
  new.promoted := new.role = 'owner' and (old.promoted or old.role <> 'owner');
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

-- what signed-in people may see about everyone else (no email or phone)
drop view if exists public.people;   -- re-runs: the live view has more columns (added further down), and a view can't lose columns
create or replace view public.people as
  select id, name, division, role, disabled, last_seen from public.profiles
  where public.my_role() is not null;
revoke all on public.people from anon;
grant select on public.people to authenticated;

-- ---------- announcements ----------
create table if not exists public.announcements (
  id bigint generated always as identity primary key,
  author uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  aud text not null check (aud in ('all','division')),
  division text check (division in ('evolution','puma','coalition','triumph','corporate')),
  title text not null check (length(title) between 1 and 120),
  body text not null check (length(body) between 1 and 2000),
  urgent boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.announcements enable row level security;
alter table public.announcements drop constraint if exists announcements_division_check;
alter table public.announcements add constraint announcements_division_check check (division in ('evolution','puma','coalition','triumph','corporate'));
drop policy if exists "read announcements" on public.announcements;
create policy "read announcements" on public.announcements for select to authenticated
  using (public.my_role() is not null and (aud = 'all' or division = public.my_division() or author = auth.uid() or public.my_role() in ('admin','owner')));
drop policy if exists "post announcements" on public.announcements;
create policy "post announcements" on public.announcements for insert to authenticated
  with check (author = auth.uid() and (public.my_role() in ('admin','owner')
    or (public.my_role() = 'manager' and aud = 'division' and division = public.my_division())));
-- attachments (photos / files) on an announcement: [{ n: name, u: address, ty: type, sz: bytes }], files in the ann-files bucket
alter table public.announcements add column if not exists files jsonb not null default '[]'::jsonb;
insert into storage.buckets (id, name, public, file_size_limit) values ('ann-files', 'ann-files', true, 26214400)
  on conflict (id) do update set public = true, file_size_limit = 26214400;
drop policy if exists "post announcement files" on storage.objects;
create policy "post announcement files" on storage.objects for insert to authenticated
  with check (bucket_id = 'ann-files' and public.my_role() in ('manager','admin','owner'));
drop policy if exists "delete announcements" on public.announcements;
create policy "delete announcements" on public.announcements for delete to authenticated
  using (author = auth.uid() or public.my_role() in ('admin','owner'));
-- admins and up edit any announcement (title, words, urgent)
drop policy if exists "edit announcements" on public.announcements;
create policy "edit announcements" on public.announcements for update to authenticated
  using (public.my_role() in ('admin','owner')) with check (public.my_role() in ('admin','owner'));
grant update (title, body, urgent) on public.announcements to authenticated;

-- ---------- social media library (menus > Social media): photos and videos reps can post ----------
create table if not exists public.social_posts (
  id bigint generated always as identity primary key,
  author uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  lib text not null check (lib in ('recruit','sell')),
  caption text not null default '' check (length(caption) <= 2000),
  files jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.social_posts enable row level security;
grant select, insert, delete on public.social_posts to authenticated;
drop policy if exists "read social" on public.social_posts;
create policy "read social" on public.social_posts for select to authenticated using (public.my_role() is not null);
drop policy if exists "add social" on public.social_posts;
create policy "add social" on public.social_posts for insert to authenticated with check (author = auth.uid() and public.my_role() in ('admin','owner'));
drop policy if exists "remove social" on public.social_posts;
create policy "remove social" on public.social_posts for delete to authenticated using (author = auth.uid() or public.my_role() = 'owner');
-- the library's order and hidden posts (admins hold a post to edit), one row per library, the same for everyone
create table if not exists public.social_layout (
  lib text primary key check (lib in ('recruit','sell')),
  hide jsonb not null default '[]'::jsonb,
  ord jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.social_layout enable row level security;
grant select, insert, update on public.social_layout to authenticated;
drop policy if exists "read social layout" on public.social_layout;
create policy "read social layout" on public.social_layout for select to authenticated using (public.my_role() is not null);
drop policy if exists "add social layout" on public.social_layout;
create policy "add social layout" on public.social_layout for insert to authenticated with check (public.my_role() in ('admin','owner'));
drop policy if exists "edit social layout" on public.social_layout;
create policy "edit social layout" on public.social_layout for update to authenticated using (public.my_role() in ('admin','owner')) with check (public.my_role() in ('admin','owner'));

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

-- ---------- account settings: profile photo, email changes ----------
alter table public.profiles add column if not exists avatar text not null default '';
alter table public.profiles drop constraint if exists profiles_avatar_len;
alter table public.profiles add constraint profiles_avatar_len check (length(avatar) < 150000);   -- a small square JPEG (data URL)
create or replace view public.people as
  select id, name, division, role, disabled, last_seen, avatar, created_at from public.profiles
  where public.my_role() is not null;
revoke all on public.people from anon;
grant select on public.people to authenticated;
-- the profile email follows the sign-in email when someone changes it
create or replace function public.shp_on_email() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is distinct from old.email then update public.profiles set email = lower(new.email) where id = new.id; end if;
  return new;
end $$;
drop trigger if exists shp_on_email on auth.users;
create trigger shp_on_email after update of email on auth.users for each row execute function public.shp_on_email();
-- change your own sign-in email (checked against your current password) with no confirmation email, which the
-- built-in mailer can't send to most addresses
create or replace function public.shp_change_email(new_email text, current_password text) returns text language plpgsql security definer set search_path = public, extensions, auth as $$
declare e text := lower(trim(new_email)); u auth.users%rowtype;
begin
  if auth.uid() is null then raise exception 'Signed out'; end if;
  select * into u from auth.users where id = auth.uid();
  if u.encrypted_password is null or extensions.crypt(current_password, u.encrypted_password) <> u.encrypted_password then raise exception 'Your current password is wrong'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email'; end if;
  if e !~ '^[^@\s]+@(vivint|smarthomepros)\.com$' then raise exception 'SHP_WORK_EMAIL: Use your Vivint email (@vivint.com or @smarthomepros.com)'; end if;
  if exists (select 1 from auth.users where lower(email) = e and id <> u.id) then raise exception 'That email already has an account'; end if;
  update auth.users set email = e, email_change = '', email_change_token_new = '', email_change_token_current = '', email_change_confirm_status = 0, updated_at = now() where id = u.id;
  update auth.identities set identity_data = identity_data || jsonb_build_object('email', e), updated_at = now() where user_id = u.id and provider = 'email';
  return e;
end $$;
revoke all on function public.shp_change_email(text, text) from public, anon;
grant execute on function public.shp_change_email(text, text) to authenticated;

-- ---------- table access ----------
-- newer Supabase projects no longer open new tables to the app on their own; the rules above still decide which rows
revoke all on public.profiles, public.announcements, public.usage from anon;
grant select, update on public.profiles to authenticated;
grant select, insert, delete on public.announcements to authenticated;
grant insert on public.usage to authenticated;

-- ---------- calendar: events admins add (everyone or chosen divisions), and built-in events they remove ----------
create table if not exists public.cal_events (
  id bigint generated always as identity primary key,
  author uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null default '' check (length(title) <= 120),
  kind text not null default 'event' check (length(kind) <= 20),
  s date, e date,
  divs jsonb not null default '[]'::jsonb,   -- [] = everyone, else division ids
  hides text check (length(hides) <= 200),    -- set: this row removes a built-in event (its key) instead of adding one
  created_at timestamptz not null default now()
);
-- an event's time of day, 'HH:MM' (optional): st starts, et ends
alter table public.cal_events add column if not exists st text check (st ~ '^[0-2][0-9]:[0-5][0-9]$');
alter table public.cal_events add column if not exists et text check (et ~ '^[0-2][0-9]:[0-5][0-9]$');
alter table public.cal_events enable row level security;
grant select, insert, delete on public.cal_events to authenticated;
drop policy if exists "read cal" on public.cal_events;
create policy "read cal" on public.cal_events for select to authenticated using (public.my_role() is not null and
  (hides is not null or divs = '[]'::jsonb or divs ? public.my_division() or public.my_role() in ('admin','owner')));
drop policy if exists "add cal" on public.cal_events;
create policy "add cal" on public.cal_events for insert to authenticated with check (author = auth.uid() and public.my_role() in ('admin','owner'));
drop policy if exists "remove cal" on public.cal_events;
create policy "remove cal" on public.cal_events for delete to authenticated using (public.my_role() in ('admin','owner'));

-- ---------- your own settings, on every device (e.g. Fast Recruit's Custom flow: k = 'fr_flow') ----------
create table if not exists public.user_prefs (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  k text not null check (length(k) <= 40),
  v jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, k)
);
alter table public.user_prefs enable row level security;
grant select, insert, update, delete on public.user_prefs to authenticated;
drop policy if exists "own prefs" on public.user_prefs;
create policy "own prefs" on public.user_prefs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
