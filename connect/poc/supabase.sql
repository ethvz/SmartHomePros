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
  role text not null default 'rep' check (role in ('rep','manager','director','srmanager','regional','srregional','partner','admin','owner')),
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
  alter table public.profiles disable trigger shp_guard; update public.profiles set role = 'rep' where role not in ('rep','manager','director','srmanager','regional','srregional','partner','admin','owner'); alter table public.profiles enable trigger shp_guard;
else update public.profiles set role = 'rep' where role not in ('rep','manager','director','srmanager','regional','srregional','partner','admin','owner'); end if; end $$;
alter table public.profiles add constraint profiles_role_check check (role in ('rep','manager','director','srmanager','regional','srregional','partner','admin','owner'));
-- role tiers (2026-12-12): Rep < Manager < Area Director < Sr Manager < Regional < Sr Regional < Partner < Admin < Owner. Every level from Manager up leads like a Manager.
-- reports_to = who this person reports to (set by an owner in Admin > People in the beta; from Vivint's records in the Snowflake
-- app). A leader's downline is everyone under them at every level (shp_in_downline, further down).
alter table public.profiles add column if not exists reports_to uuid references public.profiles(id) on delete set null;
alter table public.profiles drop constraint if exists profiles_reports_self;
alter table public.profiles add constraint profiles_reports_self check (reports_to is distinct from id);

-- the signed-in person's role and division (null when removed)
create or replace function public.my_role() returns text language sql stable security definer set search_path = public as
$$ select role from public.profiles where id = auth.uid() and not disabled $$;
create or replace function public.my_division() returns text language sql stable security definer set search_path = public as
$$ select division from public.profiles where id = auth.uid() and not disabled $$;

-- ---------- role tiers: the reporting tree (2026-12-12) ----------
-- seniority as a number: rep 0, manager 1 (MGMT Group Leader), area director 2 (the group leader who runs the office),
-- sr manager 3, regional 4, sr regional 5, partner 6, admin 7, owner 8
-- (the levels above Manager are earned: not every organization has each one, so a Manager may report straight to a Regional)
create or replace function public.role_rank(r text) returns int language sql immutable as
$$ select case r when 'rep' then 0 when 'manager' then 1 when 'director' then 2 when 'srmanager' then 3 when 'regional' then 4 when 'srregional' then 5 when 'partner' then 6 when 'admin' then 7 when 'owner' then 8 end $$;
-- is `target` somewhere under `boss` in the reporting tree? (walks up from target; at most 25 levels, so a bad loop can't hang)
create or replace function public.shp_under(boss uuid, target uuid) returns boolean language sql stable security definer set search_path = public as $$
  with recursive up(id, depth) as (
    select reports_to, 1 from public.profiles where id = target
    union all
    select p.reports_to, up.depth + 1 from public.profiles p join up on p.id = up.id where up.depth < 25 and p.reports_to is not null)
  select boss is not null and target is not null and boss <> target and exists (select 1 from up where id = boss) $$;
revoke all on function public.shp_under(uuid, uuid) from public, anon;
grant execute on function public.shp_under(uuid, uuid) to authenticated;
-- is `target` in the signed-in person's downline?
create or replace function public.shp_in_downline(target uuid) returns boolean language sql stable security definer set search_path = public as
$$ select public.my_role() is not null and public.shp_under(auth.uid(), target) $$;
revoke all on function public.shp_in_downline(uuid) from public, anon;
grant execute on function public.shp_in_downline(uuid) to authenticated;

-- who a leader looks after (step 2, 2026-12-12): their whole organization, every level under them (not just direct reports).
-- Day one, before anyone reports to them, a leader keeps the old view: their division. Admins and owners see everyone.
-- everyone under the signed-in person, at every level (walks down; at most 25 levels, so a bad loop can't hang)
create or replace function public.shp_my_downline() returns setof uuid language sql stable security definer set search_path = public as $$
  with recursive d(id, depth) as (
    select id, 1 from public.profiles where reports_to = auth.uid()
    union
    select p.id, d.depth + 1 from public.profiles p join d on p.reports_to = d.id where d.depth < 25)
  select distinct id from d where id is distinct from auth.uid() $$;
revoke all on function public.shp_my_downline() from public, anon;
grant execute on function public.shp_my_downline() to authenticated;
-- everyone whose numbers the signed-in person may see (Insights, Shareable stats): themselves, plus admins and owners everyone,
-- leaders their organization (or, while nobody reports to them yet, their division)
create or replace function public.shp_seen_ids() returns setof uuid language sql stable security definer set search_path = public as $$
  with me as (select public.my_role() as role, public.my_division() as div,
                     exists (select 1 from public.profiles c where c.reports_to = auth.uid()) as has_org)
  select p.id from public.profiles p, me where me.role in ('admin','owner')
  union select auth.uid() from me where me.role is not null
  union select x from public.shp_my_downline() x, me where me.role in ('manager','director','srmanager','regional','srregional','partner') and me.has_org
  union select p.id from public.profiles p, me where me.role in ('manager','director','srmanager','regional','srregional','partner') and not me.has_org and p.division = me.div $$;
revoke all on function public.shp_seen_ids() from public, anon;
grant execute on function public.shp_seen_ids() to authenticated;
-- may the signed-in person turn apps and Tools on or off for `target`? (owners: anyone, through the table as before)
-- admins: anyone below admin; leaders: anyone in their organization below admin. Never their own. Role, Reports to and
-- Remove access stay with owners.
create or replace function public.shp_can_apps(target uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(target is not null and target <> auth.uid() and exists (select 1 from public.profiles t where t.id = target and t.role not in ('admin','owner')
    and (public.my_role() = 'admin' or (public.my_role() in ('manager','director','srmanager','regional','srregional','partner') and public.shp_under(auth.uid(), target)))), false) $$;
revoke all on function public.shp_can_apps(uuid) from public, anon;
grant execute on function public.shp_can_apps(uuid) to authenticated;

-- a new account gets its profile from the sign-up form: the owner's email becomes the owner, everyone else a Rep;
-- Corporate sign-ups start with Fast Pitch only
-- Vivint badge ID: asked at sign-up (accounts from before badge IDs add it once); not asked at sign-in
alter table public.profiles add column if not exists badge text not null default '';
alter table public.profiles drop constraint if exists profiles_badge_fmt;
alter table public.profiles add constraint profiles_badge_fmt check (badge = '' or badge ~ '^[A-Z0-9-]{3,20}$');
-- Corporate (2026-12-01): corporate employees helping build the app, not in a sales division
alter table public.profiles drop constraint if exists profiles_division_check;
alter table public.profiles add constraint profiles_division_check check (division in ('evolution','puma','coalition','triumph','corporate'));
create or replace function public.shp_on_signup() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, name, phone, badge, division, role, apps)
  values (new.id, lower(new.email),
    left(coalesce(new.raw_user_meta_data->>'name', ''), 80),
    left(coalesce(new.raw_user_meta_data->>'phone', ''), 30),
    case when upper(coalesce(new.raw_user_meta_data->>'badge', '')) ~ '^[A-Z0-9-]{3,20}$' then upper(new.raw_user_meta_data->>'badge') else '' end,
    case when new.raw_user_meta_data->>'division' in ('evolution','puma','coalition','triumph','corporate') then new.raw_user_meta_data->>'division' else 'evolution' end,
    case when encode(sha256(convert_to(lower(new.email), 'UTF8')), 'hex') = '09648ebf18df10eea0f01624ed81ab5574b720680ddfd3777d90d800c610f388' then 'owner' else 'rep' end,
    -- Corporate (2026-12-03): Fast Pitch only to start (no Dashboard, Fast Recruit, Pulse or Conveyour); an owner turns more on in Admin
    case when new.raw_user_meta_data->>'division' = 'corporate'
          and encode(sha256(convert_to(lower(new.email), 'UTF8')), 'hex') <> '09648ebf18df10eea0f01624ed81ab5574b720680ddfd3777d90d800c610f388'
      then '{"home":false,"pitch":true,"recruit":false,"pulse":false,"book":false}'::jsonb
      else '{"home":true,"pitch":true,"recruit":true,"pulse":true,"book":true}'::jsonb end)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists shp_on_signup on auth.users;
create trigger shp_on_signup after insert on auth.users for each row execute function public.shp_on_signup();
-- Vivint emails only (2026-12-01): new accounts and email changes must be @vivint.com or @smarthomepros.com. Accounts made
-- before this keep working until they switch (the app makes them switch first); a change can't move one back to a personal email
-- a few outside emails an owner allowed (supabase/outside-emails.sql; the list is only ever edited in the SQL Editor, never in the repo)
create table if not exists public.email_allow (email text primary key check (email = lower(email)), note text not null default '', added_at timestamptz not null default now());
alter table public.email_allow enable row level security;
revoke all on public.email_allow from public, anon, authenticated;
create or replace function public.shp_work_email() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is not null and lower(new.email) !~ '^[^@\s]+@(vivint|smarthomepros)\.com$'
     and not exists (select 1 from public.email_allow a where a.email = lower(trim(new.email)))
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
    new.role := old.role; new.disabled := old.disabled;
    -- an owner may set their own rank and who they report to (an owner can also be, say, an Area Director)
    if coalesce(public.my_role(), '') <> 'owner' then new.rank := old.rank; new.reports_to := old.reports_to; end if;
    if not public.shp_can_apps(new.id) then new.apps := old.apps; end if;
  end if;
  -- a sales rank as the role is also the rank (an admin's or owner's rank is set on its own)
  if new.role in ('rep','manager','director','srmanager','regional','srregional','partner') then new.rank := new.role; end if;
  -- no loops: nobody reports to someone who is already under them
  if new.reports_to is distinct from old.reports_to and new.reports_to is not null and public.shp_under(new.id, new.reports_to) then new.reports_to := old.reports_to; end if;
  -- the profile email only ever follows the sign-in email (shp_on_email)
  if new.email is distinct from old.email and new.email is distinct from (select lower(u.email) from auth.users u where u.id = new.id) then new.email := old.email; end if;
  new.created_at := old.created_at;
  -- a badge ID, once saved, changes only by an owner
  if old.badge <> '' and coalesce(public.my_role(), '') <> 'owner' then new.badge := old.badge; end if;
  if old.role = 'owner' and not old.promoted then new.role := 'owner'; new.disabled := false; end if;
  new.promoted := new.role = 'owner' and (old.promoted or old.role <> 'owner');
  -- "last active" is set only by the server, from real use (shp_track time, usage taps): an old copy of the app left open
  -- on a computer kept writing it every few minutes and showed that person as "Active now" all day
  if new.last_seen is distinct from old.last_seen and coalesce(current_setting('shp.seen', true), '') <> '1' then new.last_seen := old.last_seen; end if;
  return new;
end $$;
drop trigger if exists shp_guard on public.profiles;
create trigger shp_guard before update on public.profiles for each row execute function public.shp_guard();

-- sales rank, kept apart from the app power (Ethan, 2026-12-12): Admin and Owner are app powers, not sales ranks. `role` stays
-- what the app lets someone do (a sales rank, or admin / owner); `rank` is always their sales rank, so an owner or admin can also
-- be, say, an Area Director with an organization under them. While role is a sales rank, rank follows it (shp_guard).
alter table public.profiles add column if not exists rank text not null default 'rep';
alter table public.profiles drop constraint if exists profiles_rank_check;
alter table public.profiles add constraint profiles_rank_check check (rank in ('rep','manager','director','srmanager','regional','srregional','partner'));
do $$ begin
  if exists (select 1 from public.profiles where role in ('rep','manager','director','srmanager','regional','srregional','partner') and rank is distinct from role) then
    alter table public.profiles disable trigger shp_guard;
    update public.profiles set rank = role where role in ('rep','manager','director','srmanager','regional','srregional','partner') and rank is distinct from role;
    alter table public.profiles enable trigger shp_guard;
  end if; end $$;

-- turn apps / Tools on or off for someone (leaders: their organization; admins: anyone below admin). Only the app and Tool
-- keys change, never anything else on the row.
create or replace function public.shp_set_apps(target uuid, p_apps jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare a jsonb;
begin
  if not public.shp_can_apps(target) then raise exception 'Not allowed' using errcode = '42501'; end if;
  update public.profiles set apps = apps || coalesce((select jsonb_object_agg(key, value) from jsonb_each(coalesce(p_apps, '{}'::jsonb))
      where key in ('home','pitch','recruit','pulse','book','cal','calls','forum','doors','rec') and jsonb_typeof(value) = 'boolean'), '{}'::jsonb)
    where id = target returning apps into a;
  return a;
end $$;
revoke all on function public.shp_set_apps(uuid, jsonb) from public, anon;
grant execute on function public.shp_set_apps(uuid, jsonb) to authenticated;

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
    or (public.my_role() in ('manager','director','srmanager','regional','srregional','partner') and aud = 'division' and division = public.my_division())));
-- attachments (photos / files) on an announcement: [{ n: name, u: address, ty: type, sz: bytes }], files in the ann-files bucket
alter table public.announcements add column if not exists files jsonb not null default '[]'::jsonb;
insert into storage.buckets (id, name, public, file_size_limit) values ('ann-files', 'ann-files', true, 26214400)
  on conflict (id) do update set public = true, file_size_limit = 26214400;
drop policy if exists "post announcement files" on storage.objects;
create policy "post announcement files" on storage.objects for insert to authenticated
  with check (bucket_id = 'ann-files' and public.my_role() in ('manager','director','srmanager','regional','srregional','partner','admin','owner'));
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
-- a Dashboard tap, sign-in or app open also sets "last active" (shp_guard keeps the app from writing it directly)
create or replace function public.shp_usage_seen() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform set_config('shp.seen', '1', true);
  update public.profiles set last_seen = least(new.t, now()) where id = new.user_id and (last_seen is null or last_seen < least(new.t, now()));
  return new;
end $$;
drop trigger if exists shp_usage_seen on public.usage;
create trigger shp_usage_seen after insert on public.usage for each row execute function public.shp_usage_seen();

-- last 30 days, counted per person, day and app: admins and the owner see everyone, leaders their organization, others themselves
create or replace function public.usage_summary() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('u', x.user_id, 'd', x.day, 'a', x.a, 'n', x.n)), '[]'::jsonb) from (
    select u.user_id, (u.t at time zone 'America/Denver')::date as day, u.a, count(*)::int as n
    from public.usage u join public.profiles p on p.id = u.user_id
    where u.t > now() - interval '31 days'
      and u.user_id in (select public.shp_seen_ids())
    group by 1, 2, 3) x $$;
revoke all on function public.usage_summary() from anon;
grant execute on function public.usage_summary() to authenticated;

-- ---------- usage insights (2026-12-02): time, sections, Custom flow, devices (nav/shpnav.js SHPTrack) ----------
-- one row per person, day, app, kind and key; the apps add to it once a minute through shp_track (never written directly).
-- kind: time (active ms in the app), sec (a section's views n and time ms), flow (Custom flow adds), sess (sessions, k = device),
-- open (app opens), hour (active ms by local hour, k = 0..23), tap (Dashboard taps), err (script errors),
-- scr (active ms and sessions per screen size + orientation, k = 'iPad 820x1180 P'), ver (active ms and opens per app version),
-- crash (crashes per section, k = the place), cscr (crashes per screen size + orientation), cver (crashes per app version)
create table if not exists public.usage_daily (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  app text not null check (app in ('home','pitch','recruit')),
  kind text not null check (kind in ('time','sec','flow','sess','open','hour','tap','err','scr','ver','crash','cscr','cver')),
  k text not null default '' check (length(k) <= 80),
  ms bigint not null default 0,
  n int not null default 0,
  primary key (user_id, day, app, kind, k)
);
create index if not exists usage_daily_day on public.usage_daily (day);
alter table public.usage_daily drop constraint if exists usage_daily_kind_check;
alter table public.usage_daily add constraint usage_daily_kind_check check (kind in ('time','sec','flow','sess','open','hour','tap','err','scr','ver','crash','cscr','cver'));
alter table public.usage_daily enable row level security;   -- no policies: only the functions below read and write it
revoke all on public.usage_daily from anon, authenticated;

-- each send carries a batch id: a send the device resends (it never heard back, e.g. the app closed mid-send) is counted once
create table if not exists public.usage_batches (user_id uuid not null references public.profiles(id) on delete cascade, id text not null, at timestamptz not null default now(), primary key (user_id, id));
alter table public.usage_batches enable row level security;
revoke all on public.usage_batches from anon, authenticated;
drop function if exists public.shp_track(jsonb);
create or replace function public.shp_track(rows jsonb, batch text default null) returns void language plpgsql security definer set search_path = public as $$
declare r jsonb; today date := (now() at time zone 'America/Denver')::date; d date; nb int; used boolean := false;
begin
  if public.my_role() is null or jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 500 then return; end if;
  if batch is not null and length(batch) between 8 and 40 then
    insert into public.usage_batches (user_id, id) values (auth.uid(), batch) on conflict do nothing;
    get diagnostics nb = row_count; if nb = 0 then return; end if;
    delete from public.usage_batches where user_id = auth.uid() and at < now() - interval '30 days';
  end if;
  for r in select * from jsonb_array_elements(rows) loop
    begin d := (r->>'day')::date; exception when others then continue; end;
    if d is null or d > today + 1 or d < today - 14 then continue; end if;
    if coalesce(r->>'app','') not in ('home','pitch','recruit') or coalesce(r->>'kind','') not in ('time','sec','flow','sess','open','hour','tap','err','scr','ver','crash','cscr','cver') then continue; end if;
    insert into public.usage_daily as u (user_id, day, app, kind, k, ms, n)
    values (auth.uid(), d, r->>'app', r->>'kind', left(coalesce(r->>'k',''), 80),
            least(greatest(coalesce((r->>'ms')::bigint, 0), 0), 6 * 3600000), least(greatest(coalesce((r->>'n')::int, 0), 0), 5000))
    on conflict (user_id, day, app, kind, k) do update set ms = u.ms + excluded.ms, n = u.n + excluded.n;
    if r->>'kind' = 'time' and coalesce((r->>'ms')::bigint, 0) > 0 and d >= today - 1 then used := true; end if;
  end loop;
  -- time counts only while someone is using the app (a tap, key or scroll in the last 10 minutes), so it also sets "last active"
  if used then perform set_config('shp.seen', '1', true); update public.profiles set last_seen = now() where id = auth.uid(); end if;
end $$;
revoke all on function public.shp_track(jsonb, text) from public, anon;
grant execute on function public.shp_track(jsonb, text) to authenticated;

-- the Admin page's Insights for the last p_days days (1 = today): admins and owners see everyone, leaders their organization,
-- everyone else only themselves. Per person: time today, this week (from Monday) and all time.
create or replace function public.shp_insights(p_days int default 7) returns jsonb language sql stable security definer set search_path = public as $$
  with me as (select public.my_role() as role, public.my_division() as div, (now() at time zone 'America/Denver')::date as today),
  v as (select u.* from public.usage_daily u join public.profiles p on p.id = u.user_id, me
        where me.role is not null and u.user_id in (select public.shp_seen_ids())),
  r as (select v.* from v, me where v.day > me.today - greatest(1, least(coalesce(p_days, 7), 365))),
  -- sessions and time per app for everyone in one pass each. Never look these up per person inside 'users': that reread the whole
  -- log for every person and passed the 8 second limit on 2026-12-23 (444 people), so Admin showed no times at all.
  se as (select v.user_id, sum(v.n) as n from v, me where v.kind = 'sess' and v.day > me.today - 30 group by v.user_id),
  ap as (select t.user_id, jsonb_object_agg(t.app, t.ms) as apps from (select user_id, app, sum(ms) as ms from v where kind = 'time' group by user_id, app) t group by t.user_id)
  select jsonb_build_object(
    'users', (select coalesce(jsonb_agg(x), '[]') from (select v.user_id as u,
        sum(v.ms) filter (where v.day = me.today) as today,
        sum(v.ms) filter (where v.day >= date_trunc('week', me.today)::date) as week,
        sum(v.ms) as total,
        sum(v.ms) filter (where v.day > me.today - greatest(1, least(coalesce(p_days, 7), 365))) as rng,
        count(distinct v.day) filter (where v.day > me.today - greatest(1, least(coalesce(p_days, 7), 365)) and v.ms > 0) as rdays,
        min(v.day) as first,
        count(distinct v.day) filter (where v.day > me.today - 30) as days30,
        coalesce(max(se.n), 0) as sess30,
        ap.apps as apps,
        max(v.day) as last
      from v cross join me left join se on se.user_id = v.user_id left join ap on ap.user_id = v.user_id
      where v.kind = 'time' group by v.user_id, me.today, ap.apps) x),
    'apps', (select coalesce(jsonb_agg(x), '[]') from (select app as a, sum(ms) filter (where kind = 'time') as ms, sum(n) filter (where kind = 'open') as opens,
        count(distinct user_id) filter (where kind = 'time') as users from r group by app) x),
    'secs', (select coalesce(jsonb_agg(x), '[]') from (select app as a, k, sum(n) as n, sum(ms) as ms, count(distinct user_id) as users
        from r where kind = 'sec' group by app, k order by sum(n) desc limit 400) x),
    'flow', (select coalesce(jsonb_agg(x), '[]') from (select k, sum(n) as n, count(distinct user_id) as users from r where kind = 'flow' group by k order by sum(n) desc limit 300) x),
    'taps', (select coalesce(jsonb_agg(x), '[]') from (select k, sum(n) as n, count(distinct user_id) as users from r where kind = 'tap' group by k order by sum(n) desc limit 60) x),
    'devs', (select coalesce(jsonb_agg(x), '[]') from (select k, sum(n) as n, count(distinct user_id) as users from r where kind = 'sess' group by k) x),
    'hours', (select coalesce(jsonb_agg(x), '[]') from (select k, sum(ms) as ms from r where kind = 'hour' group by k) x),
    'daily', (select coalesce(jsonb_agg(x order by x.d), '[]') from (select day as d, sum(ms) as ms, count(distinct user_id) as users
        from v, me where kind = 'time' and day > me.today - 30 group by day) x),
    'errs', (select case when (select role from me) in ('admin','owner') then (select coalesce(jsonb_agg(x), '[]') from (select app as a, k, sum(n) as n, count(distinct user_id) as users
        from r where kind = 'err' group by app, k order by sum(n) desc limit 30) x) else '[]'::jsonb end),
    'sess', (select coalesce(sum(n), 0) from r where kind = 'sess'),
    -- what works and what doesn't: time and sessions per screen size + orientation and per app version, crashes per section,
    -- screen and version (rates are worked out on the Admin page), and the crash reports themselves by place and by screen
    'scr', (select coalesce(jsonb_agg(x), '[]') from (select k, sum(ms) as ms, sum(n) as n, count(distinct user_id) as users from r where kind = 'scr' group by k) x),
    -- device mix (2026-12-17): each person's time and sessions per screen (orientation dropped), so the Admin page can count
    -- every person once, on the device and screen they used most.
    'dmix', (select coalesce(jsonb_agg(x), '[]') from (select user_id as u, regexp_replace(k, ' [LP]$', '') as k,
        sum(ms) as ms, sum(n) as n from r where kind = 'scr' group by 1, 2 order by 1 limit 5000) x),
    'ver', (select coalesce(jsonb_agg(x), '[]') from (select app as a, k, sum(ms) as ms, sum(n) as n, count(distinct user_id) as users from r where kind = 'ver' group by app, k order by sum(ms) desc limit 60) x),
    'crash', (select coalesce(jsonb_agg(x), '[]') from (select app as a, k, sum(n) as n, count(distinct user_id) as users from r where kind = 'crash' group by app, k order by sum(n) desc limit 100) x),
    'cscr', (select coalesce(jsonb_agg(x), '[]') from (select k, sum(n) as n, count(distinct user_id) as users from r where kind = 'cscr' group by k) x),
    'cver', (select coalesce(jsonb_agg(x), '[]') from (select app as a, k, sum(n) as n, count(distinct user_id) as users from r where kind = 'cver' group by app, k) x),
    'fbc', (select case when (select role from me) in ('admin','owner') then (select coalesce(jsonb_agg(x), '[]') from (select f.app as a, coalesce(f.place, '') as k, sum(f.n) as n, count(distinct f.author) as users
        from public.feedback f, me where f.kind = 'crash' and f.last_at > now() - make_interval(days => greatest(1, least(coalesce(p_days, 7), 365))) group by f.app, f.place order by sum(f.n) desc limit 60) x) else '[]'::jsonb end),
    'fbs', (select case when (select role from me) in ('admin','owner') then (select coalesce(jsonb_agg(x), '[]') from (select coalesce(f.info->>'scr', '') as scr, coalesce(f.model, '') as model, coalesce(f.orientation, '') as o, sum(f.n) as n
        from public.feedback f where f.kind = 'crash' and f.last_at > now() - make_interval(days => greatest(1, least(coalesce(p_days, 7), 365))) group by 1, 2, 3 order by sum(f.n) desc limit 60) x) else '[]'::jsonb end),
    'today', (select today from me)
  ) $$;
revoke all on function public.shp_insights(int) from public, anon;
grant execute on function public.shp_insights(int) to authenticated;

-- the Door counter in Admin > Insights (2026-12-11): each person's doors knocked, installs and upgrades over the last p_days days,
-- read from their own saved counter (user_prefs k = 'doors', connect/doors.js: days{'YYYY-MM-DD': {s:{knocked..}, inst, upg}}).
-- Same scope as shp_insights: admins and owners everyone, managers their division, everyone else only themselves. No new table.
create or replace function public.shp_doors_insights(p_days int default 7) returns jsonb language sql stable security definer set search_path = public as $$
  with me as (select public.my_role() as role, public.my_division() as div, (now() at time zone 'America/Denver')::date as today),
  ppl as (select p.id from public.profiles p, me where me.role is not null
          and (me.role in ('admin','owner') or (me.role = 'manager' and p.division = me.div) or p.id = auth.uid())),
  d as (select u.user_id, e.key::date as dy, e.value as v
        from public.user_prefs u join ppl on ppl.id = u.user_id
        cross join lateral jsonb_each(case when jsonb_typeof(u.v->'days') = 'object' then u.v->'days' else '{}'::jsonb end) e, me
        where u.k = 'doors' and e.key ~ '^\d{4}-\d{2}-\d{2}$' and jsonb_typeof(e.value) = 'object'
          and e.key::date > me.today - greatest(1, least(coalesce(p_days, 7), 365)) and e.key::date <= me.today + 1),
  x as (select user_id, dy,
          (select coalesce(sum(case when jsonb_typeof(s.value) = 'number' then (s.value::text)::numeric else 0 end), 0)
             from jsonb_each(case when jsonb_typeof(v->'s') = 'object' then v->'s' else '{}'::jsonb end) s where s.key not in ('nosolicit','vacant')) as doors,
          case when jsonb_typeof(v->'inst') = 'number' then (v->>'inst')::numeric else 0 end as inst,
          case when jsonb_typeof(v->'upg') = 'number' then (v->>'upg')::numeric else 0 end as upg
        from d),
  t as (select user_id, sum(doors) as doors, sum(inst) as inst, sum(upg) as upg,
          count(*) filter (where doors + inst + upg > 0) as days, max(dy) filter (where doors + inst + upg > 0) as last
        from x group by user_id)
  select coalesce(jsonb_agg(jsonb_build_object('u', user_id, 'doors', doors, 'inst', inst, 'upg', upg, 'days', days, 'last', last) order by doors desc), '[]'::jsonb)
  from t where doors + inst + upg > 0
$$;
revoke all on function public.shp_doors_insights(int) from public, anon;
grant execute on function public.shp_doors_insights(int) to authenticated;

-- ---------- social media library: every share, save and caption copy, with who did it (2026-12-04) ----------
-- k: the post (its file path, or social_posts id), th: its picture, cap: the start of its caption, so a removed post still shows
create table if not exists public.social_shares (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  lib text not null default '' check (length(lib) <= 20),
  k text not null check (length(k) between 1 and 300),
  th text not null default '' check (length(th) <= 500),
  cap text not null default '' check (length(cap) <= 140),
  act text not null check (act in ('share', 'save', 'copy')),
  at timestamptz not null default now()
);
create index if not exists social_shares_at on public.social_shares (at);
alter table public.social_shares enable row level security;
revoke all on public.social_shares from anon;
drop policy if exists "log shares" on public.social_shares;
create policy "log shares" on public.social_shares for insert to authenticated with check (user_id = auth.uid() and public.my_role() is not null);
grant insert on public.social_shares to authenticated;
-- per post for the last p_days days: shares, saves, copies, and who (admins and owners: everyone, leaders: their organization)
create or replace function public.shp_social_stats(p_days int default 30) returns jsonb language sql stable security definer set search_path = public as $$
  with me as (select public.my_role() as role, public.my_division() as div),
  s as (select x.*, p.name from public.social_shares x join public.profiles p on p.id = x.user_id, me
        where me.role in ('manager','director','srmanager','regional','srregional','partner','admin','owner') and x.user_id in (select public.shp_seen_ids())
          and x.at > now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365))))
  select coalesce(jsonb_agg(y order by y.shares desc, y.total desc), '[]'::jsonb) from (
    select s.k, max(s.lib) as lib, max(s.th) as th, max(s.cap) as cap, count(*) filter (where act = 'share') as shares,
      count(*) filter (where act = 'save') as saves, count(*) filter (where act = 'copy') as copies, count(*) as total, max(s.at) as last,
      (select jsonb_agg(z order by z.n desc, z.last desc) from (select t.user_id as u, max(t.name) as name, count(*) filter (where t.act = 'share') as sh,
         count(*) as n, max(t.at) as last from s t where t.k = s.k group by t.user_id) z) as who
    from s group by s.k) y $$;
revoke all on function public.shp_social_stats(int) from public, anon;
grant execute on function public.shp_social_stats(int) to authenticated;

-- ---------- account settings: profile photo, email changes ----------
alter table public.profiles add column if not exists avatar text not null default '';
alter table public.profiles drop constraint if exists profiles_avatar_len;
alter table public.profiles add constraint profiles_avatar_len check (length(avatar) < 150000);   -- a small square JPEG (data URL)
-- lists carry only a short fingerprint of each photo (avatar_v); the app downloads a photo (people_avatars) only when its fingerprint
-- is new to that device, and keeps it (Dec 2026: the photos inside every people list were most of the project's download use)
alter table public.profiles add column if not exists avatar_v text generated always as (case when avatar = '' then '' else left(md5(avatar), 12) end) stored;
drop view if exists public.people;   -- (a view can't swap a column: avatar -> avatar_v)
create view public.people as
  select id, name, division, role, disabled, last_seen, avatar_v, created_at, reports_to,
    case when public.my_role() in ('admin','owner') or id in (select public.shp_my_downline()) then apps end as apps, rank from public.profiles
  where public.my_role() is not null;
revoke all on public.people from anon;
grant select on public.people to authenticated;
create or replace view public.people_avatars as
  select id, avatar, avatar_v from public.profiles where public.my_role() is not null;
revoke all on public.people_avatars from anon;
grant select on public.people_avatars to authenticated;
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

-- Feedback and crash reports (every app's Feedback form, and crashes sent on their own). Only admins and owners read them
-- (Settings > Feedback). A scheduled Claude task reads new rows: crashes it fixes and ships; ideas and feedback it builds on a
-- branch, sets status 'ready', and waits for the owner's Approve (status 'approved') before it goes live.
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  author uuid default auth.uid() references auth.users on delete set null,
  name text, division text,
  kind text not null check (kind in ('idea','bug','content','other','crash')),
  body text not null default '' check (length(body) <= 4000),
  app text, place text, model text, device text, screen text, orientation text, version text,
  info jsonb not null default '{}'::jsonb,
  sig text, n int not null default 1,
  status text not null default 'new' check (status in ('new','working','ready','approved','fixed','done','declined')),
  note text, branch text
);
create index if not exists feedback_sig on public.feedback (sig) where kind = 'crash';
-- who sent it (stamped by shp_feedback from the signed-in account, never taken from the device)
alter table public.feedback add column if not exists email text;
alter table public.feedback add column if not exists role text;
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
grant select on public.feedback to authenticated;
grant update (status) on public.feedback to authenticated;
drop policy if exists "admins read feedback" on public.feedback;
create policy "admins read feedback" on public.feedback for select to authenticated using (public.my_role() in ('admin','owner'));
drop policy if exists "admins set feedback status" on public.feedback;
create policy "admins set feedback status" on public.feedback for update to authenticated
  using (public.my_role() in ('admin','owner')) with check (public.my_role() in ('admin','owner'));
-- only an owner approves a build for the live site; admins can mark things done or declined
create or replace function public.feedback_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.status = 'approved' and old.status <> 'approved' and coalesce(public.my_role(), '') <> 'owner' then
    raise exception 'Only an owner can approve';
  end if;
  if auth.uid() is not null and new.status is distinct from old.status and new.status not in ('approved','done','declined','new') then raise exception 'Not allowed'; end if;
  return new;
end $$;
drop trigger if exists feedback_guard on public.feedback;
create trigger feedback_guard before update on public.feedback for each row execute function public.feedback_guard();
-- sending: everyone signed in, through this function (a crash already reported and not yet fixed just counts up)
-- (2026-12-29, supabase/crash-hits.sql: a repeated crash also keeps its small 'hit' record, the last 40 in info->'hits')
create or replace function public.shp_feedback(f jsonb) returns bigint language plpgsql security definer set search_path = public as $$
declare k text := f->>'kind'; s text := left(f->>'sig', 300); rid bigint; me public.profiles;
begin
  select * into me from public.profiles where id = auth.uid() and not disabled;
  if me.id is null or k not in ('idea','bug','content','other','crash') then return null; end if;
  if k <> 'crash' and length(trim(coalesce(f->>'body', ''))) = 0 then return null; end if;
  if (select count(*) from public.feedback where author = auth.uid() and created_at > now() - interval '1 hour') >= 30 then return null; end if;
  if k = 'crash' and s is not null then
    update public.feedback set n = n + 1, last_at = now(), info = info || jsonb_build_object('people', (select jsonb_agg(distinct v) from jsonb_array_elements(coalesce(info->'people', '[]'::jsonb) || to_jsonb(coalesce(nullif(me.name, ''), me.email))) v)) || jsonb_build_object('last', case when length((f->'info')::text) > 12000 then to_jsonb(left((f->'info')::text, 12000)) else f->'info' end)
      || jsonb_build_object('hits', (select coalesce(jsonb_agg(h order by o), '[]'::jsonb) from (select h, o from jsonb_array_elements(
           coalesce(info->'hits', '[]'::jsonb) || case when jsonb_typeof(f->'info'->'hit') = 'object' and length((f->'info'->'hit')::text) < 2500 then jsonb_build_array((f->'info'->'hit') || jsonb_build_object('at', now())) else '[]'::jsonb end
         ) with ordinality x(h, o) order by o desc limit 40) y))
      where id = (select id from public.feedback where kind = 'crash' and sig = s and status in ('new','working') order by id desc limit 1) returning id into rid;
    if rid is not null then return rid; end if;
  end if;
  insert into public.feedback (author, name, email, role, division, kind, body, app, place, model, device, screen, orientation, version, info, sig)
  values (auth.uid(), coalesce(nullif(me.name, ''), left(f->>'name', 80)), me.email, me.role, me.division, k, left(coalesce(f->>'body', ''), 4000),
    left(f->>'app', 20), left(f->>'place', 200), left(f->>'model', 120), left(f->>'device', 300), left(f->>'screen', 60),
    left(f->>'orientation', 30), left(f->>'version', 60), case when jsonb_typeof(f->'info') <> 'object' then '{}'::jsonb when length((f->'info')::text) > 30000 then jsonb_build_object('cut', left((f->'info')::text, 30000)) else f->'info' end, s)
  returning id into rid;
  return rid;
end $$;
revoke all on function public.shp_feedback(jsonb) from public, anon;
grant execute on function public.shp_feedback(jsonb) to authenticated;

-- ---------- Forum (Dashboard > Forum): questions and answers for everyone, Reddit style ----------
-- Everyone signed in reads, posts, comments (one level of replies), votes up or down and reports. Authors delete their own;
-- only admins and up delete someone else's (not managers). Scores and comment counts are kept here by triggers, never taken from the device.
-- Reports (profanity, inappropriate, false claim, other) are read by managers and up in the Admin dashboard.
create table if not exists public.forum_posts (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  author uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  topic text not null default 'general' check (topic in ('general','sales','recruiting','products','wins')),
  title text not null check (length(btrim(title)) between 3 and 140),
  body text not null default '' check (length(body) <= 4000),
  score int not null default 0,
  comments int not null default 0
);
create index if not exists forum_posts_new on public.forum_posts (created_at desc);
create index if not exists forum_posts_author on public.forum_posts (author);
create table if not exists public.forum_comments (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  post bigint not null references public.forum_posts(id) on delete cascade,
  parent bigint references public.forum_comments(id) on delete cascade,
  author uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 2000),
  score int not null default 0
);
create index if not exists forum_comments_post on public.forum_comments (post, created_at);
create index if not exists forum_comments_author on public.forum_comments (author);
create table if not exists public.forum_votes (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('post','comment')),
  target bigint not null,
  v smallint not null check (v in (-1, 1)),
  primary key (user_id, kind, target)
);
create index if not exists forum_votes_target on public.forum_votes (kind, target);
create table if not exists public.forum_reports (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  reporter uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('post','comment')),
  target bigint not null,
  post bigint,                                   -- the post it is (or is under), to open it from the Admin dashboard
  about uuid references public.profiles(id) on delete set null,   -- who wrote the reported words
  reason text not null check (reason in ('profanity','inappropriate','false','other')),
  note text not null default '' check (length(note) <= 500),
  snap text not null default '',                 -- the words as they were when reported (kept after a delete)
  status text not null default 'open' check (status in ('open','removed','dismissed')),
  handled_by uuid references public.profiles(id) on delete set null,
  handled_at timestamptz
);
create index if not exists forum_reports_open on public.forum_reports (status, created_at desc);

alter table public.forum_posts enable row level security;
alter table public.forum_comments enable row level security;
alter table public.forum_votes enable row level security;
alter table public.forum_reports enable row level security;
revoke all on public.forum_posts, public.forum_comments, public.forum_votes, public.forum_reports from anon, authenticated;
grant select, delete on public.forum_posts to authenticated;
grant insert (author, topic, title, body) on public.forum_posts to authenticated;
grant select, delete on public.forum_comments to authenticated;
grant insert (author, post, parent, body) on public.forum_comments to authenticated;
grant select, insert, update, delete on public.forum_votes to authenticated;
grant select on public.forum_reports to authenticated;
grant update (status) on public.forum_reports to authenticated;

drop policy if exists "read forum posts" on public.forum_posts;
create policy "read forum posts" on public.forum_posts for select to authenticated using (public.my_role() is not null);
drop policy if exists "add forum posts" on public.forum_posts;
create policy "add forum posts" on public.forum_posts for insert to authenticated with check (author = auth.uid() and public.my_role() is not null);
drop policy if exists "delete forum posts" on public.forum_posts;
-- (Forum and announcement write rules are set again at the end of this file: Permissions, part 2)
create policy "delete forum posts" on public.forum_posts for delete to authenticated using (author = auth.uid() or public.my_role() in ('admin','owner'));
drop policy if exists "read forum comments" on public.forum_comments;
create policy "read forum comments" on public.forum_comments for select to authenticated using (public.my_role() is not null);
drop policy if exists "add forum comments" on public.forum_comments;
create policy "add forum comments" on public.forum_comments for insert to authenticated with check (author = auth.uid() and public.my_role() is not null);
drop policy if exists "delete forum comments" on public.forum_comments;
create policy "delete forum comments" on public.forum_comments for delete to authenticated using (author = auth.uid() or public.my_role() in ('admin','owner'));
drop policy if exists "own forum votes" on public.forum_votes;
create policy "own forum votes" on public.forum_votes for all to authenticated using (user_id = auth.uid() and public.my_role() is not null) with check (user_id = auth.uid() and public.my_role() is not null);
-- admins and up see who voted (tap a score in the Forum); everyone else only their own votes
drop policy if exists "read forum votes" on public.forum_votes;
create policy "read forum votes" on public.forum_votes for select to authenticated using (public.my_role() in ('admin','owner'));
drop policy if exists "managers read forum reports" on public.forum_reports;
create policy "managers read forum reports" on public.forum_reports for select to authenticated using (public.my_role() in ('manager','director','srmanager','regional','srregional','partner','admin','owner'));
drop policy if exists "managers settle forum reports" on public.forum_reports;
create policy "managers settle forum reports" on public.forum_reports for update to authenticated
  using (public.my_role() in ('manager','director','srmanager','regional','srregional','partner','admin','owner')) with check (public.my_role() in ('manager','director','srmanager','regional','srregional','partner','admin','owner'));

-- new posts and comments: start at zero, a daily limit, and a reply to a reply hangs under the same first comment
create or replace function public.forum_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare par public.forum_comments;
begin
  if tg_table_name = 'forum_posts' then
    if (select count(*) from public.forum_posts where author = new.author and created_at > now() - interval '1 day') >= 30 then raise exception 'That is a lot of posts for one day. Try again tomorrow.'; end if;
    new.score := 0; new.comments := 0; new.created_at := now();
  else
    if (select count(*) from public.forum_comments where author = new.author and created_at > now() - interval '1 day') >= 300 then raise exception 'That is a lot of comments for one day. Try again tomorrow.'; end if;
    if not exists (select 1 from public.forum_posts where id = new.post) then raise exception 'That post was removed'; end if;
    if new.parent is not null then
      select * into par from public.forum_comments where id = new.parent;
      if par.id is null or par.post <> new.post then raise exception 'That comment was removed'; end if;
      if par.parent is not null then new.parent := par.parent; end if;
    end if;
    new.score := 0; new.created_at := now();
  end if;
  return new;
end $$;
drop trigger if exists forum_guard on public.forum_posts;
create trigger forum_guard before insert on public.forum_posts for each row execute function public.forum_guard();
drop trigger if exists forum_guard on public.forum_comments;
create trigger forum_guard before insert on public.forum_comments for each row execute function public.forum_guard();
-- a post's comment count
create or replace function public.forum_count() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then update public.forum_posts set comments = comments + 1 where id = new.post; return new; end if;
  update public.forum_posts set comments = greatest(0, comments - 1) where id = old.post; return old;
end $$;
drop trigger if exists forum_count on public.forum_comments;
create trigger forum_count after insert or delete on public.forum_comments for each row execute function public.forum_count();
-- a vote moves the score of what it is on (one vote per person per post or comment; changing or removing it is counted too)
create or replace function public.forum_vote() returns trigger language plpgsql security definer set search_path = public as $$
declare d int; k text; t bigint; n int;
begin
  if tg_op = 'INSERT' then d := new.v; k := new.kind; t := new.target;
  elsif tg_op = 'UPDATE' then
    if new.kind <> old.kind or new.target <> old.target or new.user_id <> old.user_id then raise exception 'Not allowed'; end if;
    d := new.v - old.v; k := new.kind; t := new.target;
  else d := -old.v; k := old.kind; t := old.target; end if;
  if d <> 0 then
    if k = 'post' then update public.forum_posts set score = score + d where id = t;
    else update public.forum_comments set score = score + d where id = t; end if;
    get diagnostics n = row_count;
    if n = 0 and tg_op = 'INSERT' then raise exception 'That was removed'; end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists forum_vote on public.forum_votes;
create trigger forum_vote after insert or update or delete on public.forum_votes for each row execute function public.forum_vote();
-- deleted: its votes go, and its open reports are settled as removed
create or replace function public.forum_gone() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'forum_posts' then
    delete from public.forum_votes where kind = 'post' and target = old.id;
    update public.forum_reports set status = 'removed', handled_by = auth.uid(), handled_at = now() where status = 'open' and ((kind = 'post' and target = old.id) or post = old.id);
  else
    delete from public.forum_votes where kind = 'comment' and target = old.id;
    update public.forum_reports set status = 'removed', handled_by = auth.uid(), handled_at = now() where status = 'open' and kind = 'comment' and target = old.id;
  end if;
  return old;
end $$;
drop trigger if exists forum_gone on public.forum_posts;
create trigger forum_gone after delete on public.forum_posts for each row execute function public.forum_gone();
drop trigger if exists forum_gone on public.forum_comments;
create trigger forum_gone after delete on public.forum_comments for each row execute function public.forum_gone();
-- reporting: everyone signed in, through this function (who wrote it and the words are stamped here; one open report per person per thing)
create or replace function public.shp_forum_report(p_kind text, p_target bigint, p_reason text, p_note text default '') returns bigint language plpgsql security definer set search_path = public as $$
declare me public.profiles; rid bigint; a uuid; pid bigint; sn text;
begin
  select * into me from public.profiles where id = auth.uid() and not disabled;
  if me.id is null or p_kind not in ('post','comment') or p_reason not in ('profanity','inappropriate','false','other') then return null; end if;
  if p_kind = 'post' then select author, id, left(title || E'\n' || body, 600) into a, pid, sn from public.forum_posts where id = p_target;
  else select author, post, left(body, 600) into a, pid, sn from public.forum_comments where id = p_target; end if;
  if pid is null then raise exception 'That was already removed'; end if;
  select id into rid from public.forum_reports where reporter = auth.uid() and kind = p_kind and target = p_target and status = 'open' limit 1;
  if rid is not null then return rid; end if;
  if (select count(*) from public.forum_reports where reporter = auth.uid() and created_at > now() - interval '1 day') >= 50 then return null; end if;
  insert into public.forum_reports (reporter, kind, target, post, about, reason, note, snap)
  values (auth.uid(), p_kind, p_target, pid, a, p_reason, left(coalesce(p_note, ''), 500), coalesce(sn, '')) returning id into rid;
  return rid;
end $$;
revoke all on function public.shp_forum_report(text, bigint, text, text) from public, anon;
grant execute on function public.shp_forum_report(text, bigint, text, text) to authenticated;
-- settling a report from the Admin dashboard: only Dismiss (or reopen); "removed" is set here when the post or comment is deleted
create or replace function public.forum_report_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() > 1 then return new; end if;   -- (forum_gone settling it)
  if auth.uid() is not null and new.status is distinct from old.status then
    if new.status not in ('open','dismissed') then raise exception 'Not allowed'; end if;
    new.handled_by := case when new.status = 'open' then null else auth.uid() end;
    new.handled_at := case when new.status = 'open' then null else now() end;
  end if;
  return new;
end $$;
drop trigger if exists forum_report_guard on public.forum_reports;
create trigger forum_report_guard before update on public.forum_reports for each row execute function public.forum_report_guard();

-- forum notifications (Notifications > Forum): what others did with your posts and comments in the last 21 days. Votes carry a time for it.
alter table public.forum_votes add column if not exists created_at timestamptz not null default now();
create or replace function public.shp_forum_activity() returns table (kind text, at timestamptz, actor uuid, post bigint, title text, snip text, n int)
language sql stable security definer set search_path = public as $$
  with me as (select id, role from public.profiles where id = auth.uid() and not disabled),
  since as (select now() - interval '21 days' as t)
  select * from (
    select 'reply'::text, c.created_at, c.author, c.post, p.title, left(c.body, 160), 1
      from public.forum_comments c join public.forum_comments par on par.id = c.parent join public.forum_posts p on p.id = c.post, me, since
      where par.author = me.id and c.author <> me.id and c.created_at > since.t
    union all
    select 'comment', c.created_at, c.author, c.post, p.title, left(c.body, 160), 1
      from public.forum_comments c join public.forum_posts p on p.id = c.post left join public.forum_comments par on par.id = c.parent, me, since
      where p.author = me.id and c.author <> me.id and (par.id is null or par.author <> me.id) and c.created_at > since.t
    union all
    select 'up', max(v.created_at), case when me.role in ('admin','owner') then (array_agg(v.user_id order by v.created_at desc))[1] end, p.id, p.title, '', count(*)::int      -- actor: the latest upvoter, named to admins and up only
      from public.forum_votes v join public.forum_posts p on v.kind = 'post' and p.id = v.target, me, since
      where p.author = me.id and v.user_id <> me.id and v.v = 1 and v.created_at > since.t group by p.id, p.title, me.role
    union all
    select 'up', max(v.created_at), case when me.role in ('admin','owner') then (array_agg(v.user_id order by v.created_at desc))[1] end, c.post, p.title, left(c.body, 160), count(*)::int
      from public.forum_votes v join public.forum_comments c on v.kind = 'comment' and c.id = v.target join public.forum_posts p on p.id = c.post, me, since
      where c.author = me.id and v.user_id <> me.id and v.v = 1 and v.created_at > since.t group by c.id, c.post, p.title, c.body, me.role
    union all
    select 'post', p.created_at, p.author, p.id, p.title, left(p.body, 160), 1
      from public.forum_posts p, me, since where p.author <> me.id and p.created_at > since.t
    union all
    select 'report', r.created_at, r.reporter, r.post, coalesce(p.title, ''), left(r.snap, 160), 1
      from public.forum_reports r left join public.forum_posts p on p.id = r.post, me, since
      where me.role in ('manager','director','srmanager','regional','srregional','partner','admin','owner') and r.status = 'open' and r.reporter is distinct from me.id and r.created_at > since.t
  ) x (kind, at, actor, post, title, snip, n) order by at desc limit 150;
$$;
revoke all on function public.shp_forum_activity() from public, anon;
grant execute on function public.shp_forum_activity() to authenticated;

-- the public calendar feed (Supabase function shp-ics, "Add to my calendar"): public.shp_cal_feed(p_key), in role tiers step 3 below

-- ---------- personal contacts (Contacts > Customers / Prospects / Recruits; connect/contacts.js) ----------
-- Each rep's own contacts. Only the rep who made a row can read or change it: managers, admins and owners can't see them.
-- The app keeps a copy on the device and syncs both ways: id is made on the device, updated_at is the device's edit time
-- (the newer edit wins), synced_at is the server's own time (what the app asks for since its last pull). Removing one keeps
-- a row with deleted = true, so other devices remove it too. Later (Pulse): a sale adds a 'customer' row with source 'sale'
-- and ext_id = the account, and it reaches the rep's devices the same way (port/pulse/dashboard/DATA_CONTRACT.md, section 7).
create table if not exists public.personal_contacts (
  id uuid primary key,
  owner uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('customer','prospect','recruit')),
  name text not null default '' check (length(name) <= 120),
  phone text not null default '' check (length(phone) <= 40),
  email text not null default '' check (length(email) <= 200),
  address text not null default '' check (length(address) <= 300),
  notes text not null default '' check (length(notes) <= 4000),
  source text not null default 'manual' check (source in ('manual','import','sale')),
  ext_id text check (length(ext_id) <= 80),
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  synced_at timestamptz not null default now()
);
create index if not exists personal_contacts_owner_synced on public.personal_contacts (owner, synced_at);
create or replace function public.shp_pc_stamp() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then return null; end if;   -- an older edit arriving late never replaces a newer one
  new.synced_at := clock_timestamp();
  if tg_op = 'UPDATE' then new.owner := old.owner; new.created_at := old.created_at; end if;
  return new;
end $$;
drop trigger if exists personal_contacts_stamp on public.personal_contacts;
create trigger personal_contacts_stamp before insert or update on public.personal_contacts for each row execute function public.shp_pc_stamp();
alter table public.personal_contacts enable row level security;
revoke all on public.personal_contacts from anon, authenticated;   -- no deleting: removing one keeps a row with deleted = true
grant select, insert, update on public.personal_contacts to authenticated;
drop policy if exists "own contacts" on public.personal_contacts;
create policy "own contacts" on public.personal_contacts for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());

-- ---------- rep locations (Admin > People; nav/shpnav.js SHPWhere) ----------
-- A rep's general location: the nearest US city (15,000+ people) and state, worked out on the device from the Location permission the
-- app already has for its maps (Bird's-eye view, Contacts' location pin). Exact coordinates are never sent or stored. One row per
-- person; it is removed when they turn off Settings > Share my city or turn Location off. Who reads it: the person, managers for
-- their division's reps, admins and owners everyone (the same people who see that person on the Admin page).
create table if not exists public.rep_locations (
  user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  city text not null default '' check (length(city) <= 80),
  state text not null default '' check (state = '' or state ~ '^[A-Z]{2}$'),
  at timestamptz not null default now()
);
create or replace function public.shp_loc_stamp() returns trigger language plpgsql set search_path = public as $$
begin new.at := now(); return new; end $$;   -- the server's own time
drop trigger if exists rep_locations_stamp on public.rep_locations;
create trigger rep_locations_stamp before insert or update on public.rep_locations for each row execute function public.shp_loc_stamp();
alter table public.rep_locations enable row level security;
revoke all on public.rep_locations from anon, authenticated;
grant select, insert, update, delete on public.rep_locations to authenticated;
drop policy if exists "own location" on public.rep_locations;
create policy "own location" on public.rep_locations for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.my_role() is not null);
-- (security definer: a manager can't read other people's profiles directly)
create or replace function public.shp_leads(target uuid) returns boolean language sql stable security definer set search_path = public as
$$ select coalesce(public.my_role() in ('admin','owner'), false)
     or (public.my_role() in ('manager','director','srmanager','regional','srregional','partner') and target <> auth.uid() and exists (select 1 from public.profiles p where p.id = target and not p.disabled
       and (public.shp_under(auth.uid(), target)
         or (p.role = 'rep' and p.division = public.my_division() and not exists (select 1 from public.profiles c where c.reports_to = auth.uid()))))) $$;
revoke all on function public.shp_leads(uuid) from public, anon;
grant execute on function public.shp_leads(uuid) to authenticated;
drop policy if exists "leaders read locations" on public.rep_locations;
create policy "leaders read locations" on public.rep_locations for select to authenticated using (public.shp_leads(user_id));

-- ---------- push notifications (Forum: on the lock screen even with the app closed; connect/push.js, supabase/functions/shp-push) ----------
-- A device that turns notifications on saves its Web Push subscription here (one row per device, the newest sign-in on it owns it).
-- Each new comment, question, upvote and report calls the shp-push function (pg_net, after the row is saved). The function asks
-- shp_push_event who should hear about it (the same people and kinds as Notifications > Forum in the app, minus the kinds each
-- person turned off in Settings > Forum notifications, which follow the account in user_prefs 'settings') and sends to their devices.
-- Each event is sent once (push_sent). The function's VAPID key pair is made by the function itself the first time and kept in
-- push_keys, which only the server can read. Nothing here is readable by the app except through the two functions below.
create extension if not exists pg_net with schema extensions;
create table if not exists public.push_subs (
  endpoint text primary key check (length(endpoint) <= 1000),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'web' check (kind in ('web','apns')),   -- apns: the native app later (a device token in endpoint)
  p256dh text not null default '' check (length(p256dh) <= 200),
  auth text not null default '' check (length(auth) <= 100),
  ua text not null default '' check (length(ua) <= 300),
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  check (kind <> 'web' or endpoint ~ '^https://')
);
create index if not exists push_subs_user on public.push_subs (user_id);
create table if not exists public.push_sent (k text primary key, at timestamptz not null default now());
create table if not exists public.push_keys (id smallint primary key default 1 check (id = 1), pub text not null, jwk jsonb not null, created_at timestamptz not null default now());
alter table public.push_subs enable row level security;
alter table public.push_sent enable row level security;
alter table public.push_keys enable row level security;
revoke all on public.push_subs, public.push_sent, public.push_keys from anon, authenticated;

-- this device's subscription, for whoever is signed in on it now (at most 10 devices a person: the oldest go)
create or replace function public.shp_push_save(p_endpoint text, p_p256dh text, p_auth text, p_ua text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is null then raise exception 'Not signed in'; end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 or length(coalesce(p_p256dh, '')) not between 60 and 200 or length(coalesce(p_auth, '')) not between 10 and 100 then raise exception 'Bad subscription'; end if;
  insert into public.push_subs (endpoint, user_id, kind, p256dh, auth, ua) values (p_endpoint, auth.uid(), 'web', p_p256dh, p_auth, left(coalesce(p_ua, ''), 300))
    on conflict (endpoint) do update set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth, ua = excluded.ua, seen_at = now();
  delete from public.push_subs where user_id = auth.uid() and endpoint in (select endpoint from public.push_subs where user_id = auth.uid() order by seen_at desc offset 10);
end $$;
create or replace function public.shp_push_drop(p_endpoint text) returns void language sql security definer set search_path = public as
$$ delete from public.push_subs where endpoint = p_endpoint and user_id = auth.uid() $$;
revoke all on function public.shp_push_save(text, text, text, text), public.shp_push_drop(text) from public, anon;
grant execute on function public.shp_push_save(text, text, text, text), public.shp_push_drop(text) to authenticated;

-- a Forum notification kind this person wants (Settings > Forum notifications: shpc_fmn '{"up":0}' = upvotes off).
-- New posts ('post') are opt-in (Ethan 2026-12-12): only '{"post":1}' turns them on; every other kind is on until set to 0.
create or replace function public.shp_fmn_on(p_user uuid, p_kind text) returns boolean language plpgsql stable set search_path = public as $$
declare s text;
begin
  select v->'v'->>'shpc_fmn' into s from public.user_prefs where user_id = p_user and k = 'settings';
  if p_kind = 'post' then
    if s is null or s = '' then return false; end if;
    return coalesce(s::jsonb ->> 'post', '') = '1';
  end if;
  if s is null or s = '' then return true; end if;
  return coalesce(s::jsonb ->> p_kind, '') <> '0';
exception when others then return p_kind <> 'post';
end $$;
-- may hear about it: has the Forum, not removed, wants this kind (reports: managers and up)
create or replace function public.shp_push_ok(p_user uuid, p_kind text) returns boolean language sql stable set search_path = public as $$
  select exists (select 1 from public.profiles pr where pr.id = p_user and not pr.disabled and coalesce(pr.apps->>'forum', '') <> 'false'
    and (p_kind <> 'report' or pr.role in ('manager','director','srmanager','regional','srregional','partner','admin','owner'))) and public.shp_fmn_on(p_user, p_kind) $$;

-- who hears about one event, and what it says. p_t: 'c' comment, 'p' new post, 'v' upvote (p_id = target, p_kind post|comment,
-- p_user = voter), 'r' report, 't' a test to p_user's own devices. Returns nothing a second time, or for anything older than 10 minutes.
create or replace function public.shp_push_event(p_t text, p_id bigint, p_kind text default null, p_user uuid default null)
returns table (endpoint text, p256dh text, auth text, msg jsonb) language plpgsql security definer set search_path = public as $$
declare who text; a uuid; pa uuid; pt text; v_body text; v_post bigint; v_pid bigint; par uuid; n int; rsn text;
begin
  if random() < 0.02 then delete from public.push_sent where at < now() - interval '30 days'; end if;
  if p_t = 'c' then
    select c.author, c.post, c.parent into a, v_post, v_pid from public.forum_comments c where c.id = p_id and c.created_at > now() - interval '10 minutes';
    if a is null then return; end if;
    insert into public.push_sent (k) values ('c:' || p_id) on conflict do nothing; if not found then return; end if;
    select coalesce(nullif(name, ''), 'Someone') into who from public.profiles where id = a;
    select p.author into pa from public.forum_posts p where p.id = v_post;
    select c.body into v_body from public.forum_comments c where c.id = p_id;
    if v_pid is not null then select c.author into par from public.forum_comments c where c.id = v_pid; end if;
    return query select s.endpoint, s.p256dh, s.auth, jsonb_build_object('title', r.title, 'body', left(regexp_replace(v_body, '\s+', ' ', 'g'), 180), 'post', v_post, 'kind', r.kind, 'tag', 'fm-c' || p_id)
      from (select par as uid, 'reply'::text as kind, who || ' replied to you' as title where par is not null and par <> a
            union all select pa, 'comment', who || ' commented on your post' where pa is not null and pa <> a and par is distinct from pa) r
      join public.push_subs s on s.user_id = r.uid and s.kind = 'web' where public.shp_push_ok(r.uid, r.kind);
  elsif p_t = 'p' then
    select p.author, p.title into a, pt from public.forum_posts p where p.id = p_id and p.created_at > now() - interval '10 minutes';
    if a is null then return; end if;
    insert into public.push_sent (k) values ('p:' || p_id) on conflict do nothing; if not found then return; end if;
    select coalesce(nullif(name, ''), 'Someone') into who from public.profiles where id = a;
    return query select s.endpoint, s.p256dh, s.auth, jsonb_build_object('title', 'New post from ' || who, 'body', pt, 'post', p_id, 'kind', 'post', 'tag', 'fm-p' || p_id)
      from public.push_subs s where s.kind = 'web' and s.user_id <> a and public.shp_push_ok(s.user_id, 'post');
  elsif p_t = 'v' and p_kind in ('post','comment') and p_user is not null then
    if not exists (select 1 from public.forum_votes v where v.user_id = p_user and v.kind = p_kind and v.target = p_id and v.v = 1) then return; end if;
    if p_kind = 'post' then select p.author, p.id, p.title into a, v_post, v_body from public.forum_posts p where p.id = p_id;
    else select c.author, c.post, c.body into a, v_post, v_body from public.forum_comments c where c.id = p_id; end if;
    if a is null or a = p_user then return; end if;
    insert into public.push_sent (k) values ('v:' || p_kind || ':' || p_id || ':' || p_user) on conflict do nothing; if not found then return; end if;
    select count(*) into n from public.forum_votes v where v.kind = p_kind and v.target = p_id and v.v = 1;
    select coalesce(nullif(name, ''), 'Someone') into who from public.profiles where id = p_user;
    return query select s.endpoint, s.p256dh, s.auth, jsonb_build_object(
        'title', case when pr.role in ('admin','owner') then who || case when n > 1 then ' and ' || (n - 1) || case when n = 2 then ' other' else ' others' end else '' end || ' upvoted your ' || p_kind   -- names only to admins and up, like the app
                      when n > 1 then 'Your ' || p_kind || ' has ' || n || ' upvotes' else 'Your ' || p_kind || ' got an upvote' end,
        'body', left(regexp_replace(v_body, '\s+', ' ', 'g'), 180), 'post', v_post, 'kind', 'up', 'tag', 'fm-up-' || p_kind || p_id)
      from public.push_subs s join public.profiles pr on pr.id = s.user_id where s.kind = 'web' and s.user_id = a and public.shp_push_ok(a, 'up');
  elsif p_t = 'r' then
    select r.reporter, r.post, r.reason, r.snap into a, v_post, rsn, v_body from public.forum_reports r where r.id = p_id and r.created_at > now() - interval '10 minutes';
    if rsn is null then return; end if;
    insert into public.push_sent (k) values ('r:' || p_id) on conflict do nothing; if not found then return; end if;
    return query select s.endpoint, s.p256dh, s.auth, jsonb_build_object('title', 'New report to review',
        'body', case rsn when 'profanity' then 'Profanity' when 'inappropriate' then 'Inappropriate' when 'false' then 'False claim' else 'Something else' end || ': ' || left(regexp_replace(v_body, '\s+', ' ', 'g'), 150),
        'post', v_post, 'kind', 'report', 'tag', 'fm-r' || p_id)
      from public.push_subs s where s.kind = 'web' and s.user_id is distinct from a and public.shp_push_ok(s.user_id, 'report');
  elsif p_t = 't' and p_user is not null then
    insert into public.push_sent (k) values ('t:' || p_user || ':' || floor(extract(epoch from now()) / 20)) on conflict do nothing; if not found then return; end if;
    return query select s.endpoint, s.p256dh, s.auth, jsonb_build_object('title', 'Notifications are on', 'body', 'Answers, replies and upvotes on your Forum posts show up here.', 'kind', 'test', 'tag', 'fm-test')
      from public.push_subs s where s.kind = 'web' and s.user_id = p_user;
  end if;
end $$;
-- the function's own key pair: kept the first time, the stored one returned after that
create or replace function public.shp_push_keys(p_pub text, p_jwk jsonb) returns table (pub text, jwk jsonb) language plpgsql security definer set search_path = public as $$
begin
  if p_pub is not null and p_jwk is not null then insert into public.push_keys (id, pub, jwk) values (1, p_pub, p_jwk) on conflict (id) do nothing; end if;
  return query select k.pub, k.jwk from public.push_keys k where k.id = 1;
end $$;
-- a device the push service says is gone (the app was deleted, or notifications turned off)
create or replace function public.shp_push_gone(p_endpoint text) returns void language sql security definer set search_path = public as
$$ delete from public.push_subs where endpoint = p_endpoint $$;
revoke all on function public.shp_fmn_on(uuid, text), public.shp_push_ok(uuid, text), public.shp_push_event(text, bigint, text, uuid), public.shp_push_keys(text, jsonb), public.shp_push_gone(text) from public, anon, authenticated;
grant execute on function public.shp_fmn_on(uuid, text), public.shp_push_ok(uuid, text), public.shp_push_event(text, bigint, text, uuid), public.shp_push_keys(text, jsonb), public.shp_push_gone(text) to service_role;

-- every new comment, question, upvote and report calls the sender (after the row is saved; a failure never stops the post)
create or replace function public.shp_push_fire() returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare b jsonb;
begin
  if tg_table_name = 'forum_comments' then b := jsonb_build_object('t', 'c', 'id', new.id);
  elsif tg_table_name = 'forum_posts' then b := jsonb_build_object('t', 'p', 'id', new.id);
  elsif tg_table_name = 'forum_reports' then b := jsonb_build_object('t', 'r', 'id', new.id);
  elsif tg_table_name = 'forum_votes' then
    if new.v <> 1 or (tg_op = 'UPDATE' and old.v = 1) then return null; end if;
    b := jsonb_build_object('t', 'v', 'id', new.target, 'kind', new.kind, 'user', new.user_id);
  else return null; end if;
  begin
    perform net.http_post(url := 'https://clnfoxrdymusstlmiepi.supabase.co/functions/v1/shp-push', body := b, headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 10000);
  exception when others then null;
  end;
  return null;
end $$;
revoke all on function public.shp_push_fire() from public, anon, authenticated;
drop trigger if exists push_comment on public.forum_comments;
create trigger push_comment after insert on public.forum_comments for each row execute function public.shp_push_fire();
drop trigger if exists push_post on public.forum_posts;
create trigger push_post after insert on public.forum_posts for each row execute function public.shp_push_fire();
drop trigger if exists push_vote on public.forum_votes;
create trigger push_vote after insert or update of v on public.forum_votes for each row execute function public.shp_push_fire();
drop trigger if exists push_report on public.forum_reports;
create trigger push_report after insert on public.forum_reports for each row execute function public.shp_push_fire();

-- ---------- What's new on the lock screen: one summary a day at 7 AM (2026-12-12; connect/whatsnew.js, supabase/functions/shp-push) ----------
-- Every 30 minutes the schedule below calls shp-push {t:'w'}; the function reads the live connect/whatsnew.js and asks
-- shp_wn_digest who gets a summary now: people with push on a device, whose local time (the newest device's time zone, saved
-- by the app; Mountain time until a device has sent one) is 7 AM, who haven't had one today, haven't turned it off (Settings >
-- What's new: shpc_wnpush '0' in user_prefs 'settings'), and have entries they can see (lv = lowest role level, div = that division
-- only, admins and up see all, the same rule as the app) that are newer than both the last one they read in the app (user_prefs
-- 'wn_seen') and the newest one already sent (push_wn.last). At most the last 7 days. Nothing new = no push. Entries dated today wait for
-- tomorrow's summary: the app's list shows them from then too (shp-poc.js wnList), so What's new changes once a day.
alter table public.push_subs add column if not exists tz text not null default '' check (length(tz) <= 64);
create table if not exists public.push_wn (user_id uuid primary key references public.profiles(id) on delete cascade, last text not null default '', day date, at timestamptz not null default now());
alter table public.push_wn enable row level security;
revoke all on public.push_wn from anon, authenticated;
-- shp_push_save now also keeps the device's time zone (a name Postgres knows, else the one it had)
drop function if exists public.shp_push_save(text, text, text, text);
create or replace function public.shp_push_save(p_endpoint text, p_p256dh text, p_auth text, p_ua text default '', p_tz text default '')
returns void language plpgsql security definer set search_path = public as $$
declare z text := '';
begin
  if public.my_role() is null then raise exception 'Not signed in'; end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 or length(coalesce(p_p256dh, '')) not between 60 and 200 or length(coalesce(p_auth, '')) not between 10 and 100 then raise exception 'Bad subscription'; end if;
  if coalesce(p_tz, '') <> '' and length(p_tz) <= 64 and exists (select 1 from pg_timezone_names where name = p_tz) then z := p_tz; end if;
  insert into public.push_subs (endpoint, user_id, kind, p256dh, auth, ua, tz) values (p_endpoint, auth.uid(), 'web', p_p256dh, p_auth, left(coalesce(p_ua, ''), 300), z)
    on conflict (endpoint) do update set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth, ua = excluded.ua, seen_at = now(),
      tz = case when excluded.tz <> '' then excluded.tz else public.push_subs.tz end;
  delete from public.push_subs where user_id = auth.uid() and endpoint in (select endpoint from public.push_subs where user_id = auth.uid() order by seen_at desc offset 10);
end $$;
revoke all on function public.shp_push_save(text, text, text, text, text) from public, anon;
grant execute on function public.shp_push_save(text, text, text, text, text) to authenticated;

-- the morning summary still wanted (Settings > What's new > Morning summary; on until turned off)
create or replace function public.shp_wn_on(p_user uuid) returns boolean language plpgsql stable set search_path = public as $$
begin
  return coalesce((select v->'v'->>'shpc_wnpush' from public.user_prefs where user_id = p_user and k = 'settings'), '') <> '0';
exception when others then return true;
end $$;

-- p_list: the What's new entries, newest first [{d, t, s, go, lv, div}]. Returns the devices to send to and what each says.
create or replace function public.shp_wn_digest(p_list jsonb)
returns table (endpoint text, p256dh text, auth text, msg jsonb) language plpgsql security definer set search_path = public as $$
declare u record; z text; today date; lvl int; vis jsonb; seen text; lst text; mark text; e jsonb; k text; n int; ttl text[]; one jsonb; pi int; pj int; mp int;
begin
  if jsonb_typeof(p_list) <> 'array' then return; end if;
  for u in
    select pr.id, pr.role, pr.division, (select s.tz from public.push_subs s where s.user_id = pr.id and s.kind = 'web' order by (s.tz <> '') desc, s.seen_at desc limit 1) as tz
      from public.profiles pr
      where not pr.disabled and exists (select 1 from public.push_subs s where s.user_id = pr.id and s.kind = 'web')
  loop
    z := coalesce(nullif(u.tz, ''), 'America/Denver');
    begin today := (now() at time zone z)::date; if extract(hour from now() at time zone z) <> 7 then continue; end if;
    exception when others then continue; end;
    if exists (select 1 from public.push_wn w where w.user_id = u.id and w.day = today) or not public.shp_wn_on(u.id) then continue; end if;
    lvl := case u.role when 'rep' then 0 when 'admin' then 2 when 'owner' then 3 else 1 end;
    select coalesce(jsonb_agg(x || jsonb_build_object('_i', i) order by i), '[]'::jsonb) into vis from jsonb_array_elements(p_list) with ordinality t(x, i)
      where x->>'d' < to_char(today, 'YYYY-MM-DD')   -- once a day: an entry shows (in the app too) from 7 AM the morning after its date
        and (coalesce(x->>'lv', '') = '' or lvl >= (x->>'lv')::int) and (coalesce(x->>'div', '') = '' or lvl >= 2 or x->>'div' = u.division)
        -- deleted for everyone by an admin, or about something switched off for this person (part 2, below)
        and not exists (select 1 from public.wn_hidden h where h.k = (x->>'d') || ' ' || (x->>'t'))
        and (coalesce(x->>'f', '') = '' or public.shp_feat_ok(u.id, x->>'f')) and public.shp_go_ok(u.id, x->>'go');
    if jsonb_array_length(vis) = 0 then continue; end if;
    select p.v #>> '{}' into seen from public.user_prefs p where p.user_id = u.id and p.k = 'wn_seen';
    select w.last into lst from public.push_wn w where w.user_id = u.id;
    seen := nullif(seen, ''); lst := nullif(lst, '');
    -- the later of the two marks (the one higher in the whole list, hidden ones too; an entry since removed: by its date)
    if seen is null or lst is null then mark := coalesce(seen, lst);
    else
      select min(i) into pi from jsonb_array_elements(p_list) with ordinality t(x, i) where (x->>'d') || ' ' || (x->>'t') = seen;
      select min(i) into pj from jsonb_array_elements(p_list) with ordinality t(x, i) where (x->>'d') || ' ' || (x->>'t') = lst;
      mark := case when pi is not null and pj is not null then case when pi <= pj then seen else lst end
                   when left(seen, 10) >= left(lst, 10) then seen else lst end;
    end if;
    k := (vis->0->>'d') || ' ' || (vis->0->>'t');
    if mark is null then   -- never read nor sent anything: start from here, no flood of old entries
      insert into public.push_wn (user_id, last, day) values (u.id, k, null) on conflict (user_id) do update set last = excluded.last, at = now();
      continue;
    end if;
    n := 0; ttl := '{}'; one := null;
    select min(i) into mp from jsonb_array_elements(p_list) with ordinality t(x, i) where (x->>'d') || ' ' || (x->>'t') = mark;
    for e in select x from jsonb_array_elements(vis) with ordinality t(x, i) order by i loop
      -- stop at the mark (by its place in the whole list, so a mark that was since deleted for everyone still holds), or by date
      if (mp is not null and (e->>'_i')::int >= mp) or (mp is null and e->>'d' < left(mark, 10)) or (e->>'d')::date < today - 7 then exit; end if;
      n := n + 1; ttl := ttl || (e->>'t'); if n = 1 then one := e; end if;
    end loop;
    if n = 0 then continue; end if;
    -- once a day: whoever records today's first sends it
    insert into public.push_wn as w (user_id, last, day) values (u.id, k, today)
      on conflict (user_id) do update set last = excluded.last, day = excluded.day, at = now() where w.day is distinct from excluded.day;
    if not found then continue; end if;
    return query select s.endpoint, s.p256dh, s.auth, jsonb_build_object(
        'title', case when n = 1 then 'New: ' || (one->>'t') else n || ' new things in Smart Home Pros' end,
        'body', left(case when n = 1 then coalesce(one->>'s', '') else array_to_string(ttl[1:6], ' · ') || case when n > 6 then ' and more' else '' end end, 230),
        'go', case when n = 1 then coalesce(one->>'go', 'shp:wn') else 'shp:wn' end, 'kind', 'wn', 'tag', 'wn-' || to_char(today, 'MMDD'))
      from public.push_subs s where s.user_id = u.id and s.kind = 'web';
  end loop;
end $$;
revoke all on function public.shp_wn_on(uuid), public.shp_wn_digest(jsonb) from public, anon, authenticated;
grant execute on function public.shp_wn_on(uuid), public.shp_wn_digest(jsonb) to service_role;

-- the schedule: every 30 minutes (so 7 AM is caught in every time zone, half-hour ones too)
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('shp-wn-digest', '0,30 * * * *', $c$ select net.http_post(url := 'https://clnfoxrdymusstlmiepi.supabase.co/functions/v1/shp-push', body := '{"t":"w"}'::jsonb, headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 60000) $c$);

-- ---------- permissions: what each role and each division sees (Admin > Permissions, 2026-12-12) ----------
-- One row per switch an owner moved away from its default: feature (an app, Tool or feature key from FEATS in shp-data.js) +
-- scope ('role:<role>' or 'div:<division>') + allowed. No row = the default (on). A person sees a feature only when their role
-- AND their division allow it AND their own apps switch is on; owners always see everything (worked out in the app, shp-data.js).
-- Everyone signed in reads the rules (each device needs them); only owners add, change or remove them.
create table if not exists public.perm_rules (
  feature text not null check (feature ~ '^[a-z0-9_]{1,24}$'),
  scope text not null check (scope ~ '^(role|div):[a-z0-9_]{1,24}$'),
  allowed boolean not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references public.profiles(id) on delete set null,
  primary key (feature, scope)
);
create or replace function public.shp_perm_stamp() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $$;   -- the server's own time and the real owner
drop trigger if exists perm_rules_stamp on public.perm_rules;
create trigger perm_rules_stamp before insert or update on public.perm_rules for each row execute function public.shp_perm_stamp();
alter table public.perm_rules enable row level security;
revoke all on public.perm_rules from anon, authenticated;
grant select, insert, update, delete on public.perm_rules to authenticated;
drop policy if exists "read perms" on public.perm_rules;
create policy "read perms" on public.perm_rules for select to authenticated using (public.my_role() is not null);
drop policy if exists "owners add perms" on public.perm_rules;
create policy "owners add perms" on public.perm_rules for insert to authenticated with check (public.my_role() = 'owner');
drop policy if exists "owners change perms" on public.perm_rules;
create policy "owners change perms" on public.perm_rules for update to authenticated using (public.my_role() = 'owner') with check (public.my_role() = 'owner');
drop policy if exists "owners remove perms" on public.perm_rules;
create policy "owners remove perms" on public.perm_rules for delete to authenticated using (public.my_role() = 'owner');

-- ---------- Permissions, part 2 (Ethan, 2026-12-12) ----------
-- 1. One person's own setting: a rule whose scope is user:<their id> wins over their rank and division (Admin > People > a card >
--    Permissions). Only that person, admins and owners read those rows; only owners write any rule (unchanged).
-- 2. shp_perm(feature, default_off): the same rule the app uses (connect/poc/shp-data.js applyPerms), on the server, so the
--    switches that guard writing really hold: Forum > Post and comment (fmpost), Forum > Delete other people's posts and comments
--    (fmdel, Managers and up to start), Announcements (ann) and Announcements > Post announcements (annpost, every rank but Rep).
--    Owners: always. A person's own setting, then: admins the Admins column; everyone else their rank AND their division.
--    default_off lists where it starts off with no rule (must match `off:` in FEATS).
-- Safe to run more than once.
alter table public.perm_rules drop constraint if exists perm_rules_scope_check;
alter table public.perm_rules add constraint perm_rules_scope_check
  check (scope ~ '^(role|div):[a-z0-9_]{1,24}$' or scope ~ '^user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
drop policy if exists "read perms" on public.perm_rules;
create policy "read perms" on public.perm_rules for select to authenticated
  using (public.my_role() is not null and (scope not like 'user:%' or scope = 'user:' || auth.uid()::text or public.my_role() in ('admin','owner')));

alter table public.profiles add column if not exists rank text not null default 'rep';   -- (role tiers step 2b; already there)
create or replace function public.shp_perm(f text, def_off text[] default '{}') returns boolean language sql stable security definer set search_path = public as $$
  with me as (
    select id, role, division,
      case when role in ('rep','manager','director','srmanager','regional','srregional','partner') then role else rank end as rk
    from public.profiles where id = auth.uid() and not disabled),
  r as (select scope, allowed from public.perm_rules where feature = f)
  select coalesce((select case
    when me.role = 'owner' then true
    when exists (select 1 from r where r.scope = 'user:' || me.id::text) then (select allowed from r where r.scope = 'user:' || me.id::text)
    when me.role = 'admin' then coalesce((select allowed from r where r.scope = 'role:admin'), not ('role:admin' = any(def_off)))
    else coalesce((select allowed from r where r.scope = 'role:' || me.rk), not (('role:' || me.rk) = any(def_off)))
     and coalesce((select allowed from r where r.scope = 'div:' || me.division), not (('div:' || me.division) = any(def_off)))
    end from me), false) $$;
revoke all on function public.shp_perm(text, text[]) from public, anon;
grant execute on function public.shp_perm(text, text[]) to authenticated;

-- Forum: everyone deletes their own; someone else's needs fmdel. Posting and commenting need fmpost.
drop policy if exists "add forum posts" on public.forum_posts;
create policy "add forum posts" on public.forum_posts for insert to authenticated with check (author = auth.uid() and public.my_role() is not null and public.shp_perm('fmpost'));
drop policy if exists "delete forum posts" on public.forum_posts;
create policy "delete forum posts" on public.forum_posts for delete to authenticated using (author = auth.uid() or public.shp_perm('fmdel', array['role:rep']));
drop policy if exists "add forum comments" on public.forum_comments;
create policy "add forum comments" on public.forum_comments for insert to authenticated with check (author = auth.uid() and public.my_role() is not null and public.shp_perm('fmpost'));
drop policy if exists "delete forum comments" on public.forum_comments;
create policy "delete forum comments" on public.forum_comments for delete to authenticated using (author = auth.uid() or public.shp_perm('fmdel', array['role:rep']));

-- Announcements: seeing them needs ann (your own always show); posting needs ann and annpost. Who an announcement can go to is
-- unchanged: admins and owners anyone, everyone else their own division.
drop policy if exists "read announcements" on public.announcements;
create policy "read announcements" on public.announcements for select to authenticated
  using (public.my_role() is not null and (author = auth.uid() or (public.shp_perm('ann')
    and (aud = 'all' or division = public.my_division() or public.my_role() in ('admin','owner')))));
drop policy if exists "post announcements" on public.announcements;
create policy "post announcements" on public.announcements for insert to authenticated
  with check (author = auth.uid() and public.shp_perm('ann') and public.shp_perm('annpost', array['role:rep'])
    and (public.my_role() in ('admin','owner') or (aud = 'division' and division = public.my_division())));
drop policy if exists "post announcement files" on storage.objects;
create policy "post announcement files" on storage.objects for insert to authenticated
  with check (bucket_id = 'ann-files' and (public.my_role() in ('admin','owner') or public.shp_perm('annpost', array['role:rep'])));

-- ---------- Resources page (Dashboard menu > Resources, connect/resources.js; Ethan 2026-12-12) ----------
-- Five sections: apps (App Downloads), docs (Documents), comp (Compliance), hs (Health & Safety), hr (HR). Each row is one item in
-- a section: kind app (an app to download), doc (a document or link), note (the coloured banner at the top of a section),
-- block (a heading with words, bullet points, buttons and an optional QR picture), person (a contact card). What it shows is in
-- data (jsonb, written by the app); ord is its place in the section. Reading needs the page's switch (res) and the section's
-- (res_<sec>) on Admin > Permissions. Adding, editing and removing needs resedit: admins and owners, unless an owner turns it on
-- for someone else on Admin > Permissions.
create table if not exists public.resources (
  id bigint generated always as identity primary key,
  sec text not null check (sec in ('apps','docs','comp','hs','hr')),
  kind text not null check (kind in ('app','doc','note','block','person')),
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 20000),
  ord integer not null default 0,
  author uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.resources enable row level security;
grant select, insert, update, delete on public.resources to authenticated;
drop policy if exists "read resources" on public.resources;
create policy "read resources" on public.resources for select to authenticated
  using (public.my_role() is not null and ((public.shp_perm('res') and public.shp_perm('res_' || sec))
    or public.shp_perm('resedit', array['role:rep','role:manager','role:director','role:srmanager','role:regional','role:srregional','role:partner'])));
drop policy if exists "add resources" on public.resources;
create policy "add resources" on public.resources for insert to authenticated
  with check (public.shp_perm('resedit', array['role:rep','role:manager','role:director','role:srmanager','role:regional','role:srregional','role:partner']));
drop policy if exists "edit resources" on public.resources;
create policy "edit resources" on public.resources for update to authenticated
  using (public.shp_perm('resedit', array['role:rep','role:manager','role:director','role:srmanager','role:regional','role:srregional','role:partner']))
  with check (public.shp_perm('resedit', array['role:rep','role:manager','role:director','role:srmanager','role:regional','role:srregional','role:partner']));
drop policy if exists "remove resources" on public.resources;
create policy "remove resources" on public.resources for delete to authenticated
  using (public.shp_perm('resedit', array['role:rep','role:manager','role:director','role:srmanager','role:regional','role:srregional','role:partner']));
create or replace function public.shp_res_stamp() returns trigger language plpgsql set search_path = public as $$
  begin new.updated_at := now(); return new; end $$;
drop trigger if exists resources_stamp on public.resources;
create trigger resources_stamp before update on public.resources for each row execute function public.shp_res_stamp();
-- files for Resources (documents, app icons, contact photos, QR pictures) go in the same ann-files bucket: whoever has resedit may upload
drop policy if exists "post announcement files" on storage.objects;
create policy "post announcement files" on storage.objects for insert to authenticated
  with check (bucket_id = 'ann-files' and (public.my_role() in ('admin','owner') or public.shp_perm('annpost', array['role:rep'])
    or public.shp_perm('resedit', array['role:rep','role:manager','role:director','role:srmanager','role:regional','role:srregional','role:partner'])));
-- ---------- What's new, part 2 (Ethan, 2026-12-12) ----------
-- 1. Admins and owners swipe left on an entry to delete it for everybody (Notifications > What's new). It is a hide, never an erase:
--    the entry's key ("<d> <t>") goes in wn_hidden and Undo takes it out again. Everyone signed in reads the list (each device
--    needs it); only admins and owners add or remove rows. Hidden entries never go out in the 7 AM summary.
-- 2. Anything switched off for a person is invisible to them, so the summary also leaves out entries about a feature they can't
--    see: the entry's own switch (f) and the place it opens (go), worked out per person the same way as the app
--    (connect/poc/shp-data.js applyPerms + goOff). Safe to run more than once.
create table if not exists public.wn_hidden (
  k text primary key check (length(k) between 12 and 200),
  by uuid default auth.uid() references public.profiles(id) on delete set null,
  at timestamptz not null default now()
);
alter table public.wn_hidden enable row level security;
revoke all on public.wn_hidden from anon, authenticated;
grant select, insert, delete on public.wn_hidden to authenticated;
drop policy if exists "read wn hidden" on public.wn_hidden;
create policy "read wn hidden" on public.wn_hidden for select to authenticated using (public.my_role() is not null);
drop policy if exists "admins hide wn" on public.wn_hidden;
create policy "admins hide wn" on public.wn_hidden for insert to authenticated with check (public.my_role() in ('admin','owner') and by = auth.uid());
drop policy if exists "admins unhide wn" on public.wn_hidden;
create policy "admins unhide wn" on public.wn_hidden for delete to authenticated using (public.my_role() in ('admin','owner'));

-- where a feature starts off with no rule: must match `off:` in FEATS (connect/poc/shp-data.js)
create or replace function public.shp_feat_off(f text) returns text[] language sql immutable as $$
  select case f
    when 'annpost' then '{role:rep}'::text[]
    when 'fmdel' then '{role:rep}'::text[]
    when 'rcalc' then '{div:puma,div:coalition,div:triumph,div:corporate}'::text[]
    when 'frsoon' then '{role:rep,role:manager,role:director,role:srmanager,role:regional,role:srregional,role:partner}'::text[]
    when 'fbpush' then '{role:rep,role:manager,role:director,role:srmanager,role:regional,role:srregional,role:partner,role:admin}'::text[]
    else '{}'::text[] end $$;
-- can this person see feature f (an app, Tool, page or feature switch)? The app's own rule (applyPerms) for anyone, not only auth.uid():
-- their own switch off = off; owners see everything else; then their own setting; admins the Admins column; everyone else rank AND division.
-- fppv / fpbe follow the old fpx switch's rules until they have their own (INH in shp-data.js).
create or replace function public.shp_feat_ok(p_user uuid, f text) returns boolean language plpgsql stable security definer set search_path = public as $$
declare pr record; rk text; d text[] := public.shp_feat_off(f); inh text := case f when 'fppv' then 'fpx' when 'fpbe' then 'fpx' else null end; v boolean;
begin
  select p.id, p.role, p.rank, p.division, p.apps into pr from public.profiles p where p.id = p_user and not p.disabled;
  if not found then return false; end if;
  if coalesce(pr.apps->>f, '') = 'false' then return false; end if;
  if pr.role = 'owner' then return true; end if;
  select allowed into v from public.perm_rules where feature = f and scope = 'user:' || pr.id::text;
  if v is not null then return v; end if;
  if pr.role = 'admin' then
    return coalesce((select allowed from public.perm_rules where feature = f and scope = 'role:admin'),
                    (select allowed from public.perm_rules where feature = inh and scope = 'role:admin'), not ('role:admin' = any(d)));
  end if;
  rk := case when pr.role in ('rep','manager','director','srmanager','regional','srregional','partner') then pr.role else pr.rank end;
  -- (no rank or no division: that side doesn't limit, like the app)
  return (coalesce(rk, '') = '' or coalesce((select allowed from public.perm_rules where feature = f and scope = 'role:' || rk),
                  (select allowed from public.perm_rules where feature = inh and scope = 'role:' || rk), not (('role:' || rk) = any(d))))
     and (coalesce(pr.division, '') = '' or coalesce((select allowed from public.perm_rules where feature = f and scope = 'div:' || pr.division),
                  (select allowed from public.perm_rules where feature = inh and scope = 'div:' || pr.division), not (('div:' || pr.division) = any(d))));
end $$;
-- the place an entry opens, switched off for this person? (SHPData.goOff)
create or replace function public.shp_go_ok(p_user uuid, go text) returns boolean language plpgsql stable set search_path = public as $$
declare m text[]; t text;
begin
  m := regexp_match(coalesce(go, ''), '^(pitch|recruit|shp):([\w-]+)');
  if m is null then return true; end if;
  t := m[2];
  if m[1] = 'pitch' then
    if not public.shp_feat_ok(p_user, 'pitch') then return false; end if;
    return public.shp_feat_ok(p_user, case t when '3d' then 'fp3d' when 'preview' then 'fppv' when 'birdseye' then 'fpbe'
      else left('fp_' || regexp_replace(lower(t), '[^a-z0-9]+', '_', 'g'), 24) end);
  elsif m[1] = 'recruit' then
    return public.shp_feat_ok(p_user, 'recruit') and public.shp_feat_ok(p_user, left('fr_' || regexp_replace(lower(t), '[^a-z0-9]+', '_', 'g'), 24));
  end if;
  if t = 'social' then return public.shp_feat_ok(p_user, 'fpsoc') or public.shp_feat_ok(p_user, 'frsoc'); end if;
  if t = 'newann' then return public.shp_feat_ok(p_user, 'ann') and public.shp_feat_ok(p_user, 'annpost'); end if;
  if t in ('cal','calls','forum','doors','rec') then return public.shp_feat_ok(p_user, t); end if;
  return true;
end $$;
revoke all on function public.shp_feat_off(text), public.shp_feat_ok(uuid, text), public.shp_go_ok(uuid, text) from public, anon, authenticated;
grant execute on function public.shp_feat_off(text), public.shp_feat_ok(uuid, text), public.shp_go_ok(uuid, text) to service_role;

-- ---------- Role tiers, step 3 (Ethan, 2026-12-12): "My organization" announcements and calendar events ----------
-- Every leader (Manager and up) posts announcements and adds calendar events that only their organization sees: everyone under
-- them in the reporting tree (reports_to), at every level. Posting still needs Announcements > Post announcements (annpost),
-- adding events needs Calendar > Add to calendar (caladd), as set on Admin > Permissions. Admins and owners keep every audience.
-- The calendar feed ("Add to my calendar") gets a private key per person (cal_feed_keys) so their own feed can carry their
-- leaders' events; without a key it shows what it always did. Safe to run more than once.
alter table public.announcements drop constraint if exists announcements_aud_check;
alter table public.announcements add constraint announcements_aud_check check (aud in ('all','division','team'));
drop policy if exists "read announcements" on public.announcements;
create policy "read announcements" on public.announcements for select to authenticated
  using (public.my_role() is not null and (author = auth.uid() or (public.shp_perm('ann')
    and (aud = 'all' or (aud = 'division' and division = public.my_division()) or (aud = 'team' and public.shp_under(author, auth.uid()))
      or public.my_role() in ('admin','owner')))));
drop policy if exists "post announcements" on public.announcements;
create policy "post announcements" on public.announcements for insert to authenticated
  with check (author = auth.uid() and public.shp_perm('ann') and public.shp_perm('annpost', array['role:rep'])
    and (public.my_role() in ('admin','owner') or (aud = 'division' and division = public.my_division())
      or (aud = 'team' and division is null and public.my_role() in ('manager','director','srmanager','regional','srregional','partner'))));

-- a calendar event for one leader's organization: org = that leader (null = everyone or the divisions in divs, as before)
alter table public.cal_events add column if not exists org uuid references public.profiles(id) on delete cascade;
drop policy if exists "read cal" on public.cal_events;
create policy "read cal" on public.cal_events for select to authenticated using (public.my_role() is not null and
  (hides is not null or public.my_role() in ('admin','owner')
    or (org is null and (divs = '[]'::jsonb or divs ? public.my_division()))
    or (org is not null and (org = auth.uid() or public.shp_under(org, auth.uid()))) ));
drop policy if exists "add cal" on public.cal_events;
create policy "add cal" on public.cal_events for insert to authenticated with check (author = auth.uid() and (public.my_role() in ('admin','owner')
  or (org = auth.uid() and hides is null and divs = '[]'::jsonb and public.shp_perm('caladd')
      and public.my_role() in ('manager','director','srmanager','regional','srregional','partner'))));
drop policy if exists "remove cal" on public.cal_events;
create policy "remove cal" on public.cal_events for delete to authenticated
  using (public.my_role() in ('admin','owner') or (org is not null and author = auth.uid()));

-- each person's private calendar feed key (only through shp_cal_key / shp_cal_feed: no one reads the table directly)
create table if not exists public.cal_feed_keys (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  k text not null unique default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  created_at timestamptz not null default now()
);
alter table public.cal_feed_keys enable row level security;
revoke all on public.cal_feed_keys from anon, authenticated;
create or replace function public.shp_cal_key() returns text language plpgsql volatile security definer set search_path = public as $$
declare r text;
begin
  if public.my_role() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  insert into public.cal_feed_keys (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  select k into r from public.cal_feed_keys where user_id = auth.uid();
  return r;
end $$;
revoke all on function public.shp_cal_key() from public, anon;
grant execute on function public.shp_cal_key() to authenticated;
-- the public feed: with someone's key, also the events of every leader above them (and their own, if they lead)
drop function if exists public.shp_cal_feed();
create or replace function public.shp_cal_feed(p_key text default null)
returns table (id bigint, title text, kind text, s date, e date, st text, et text, divs jsonb, hides text)
language sql stable security definer set search_path = public as $$
  with who as (select f.user_id from public.cal_feed_keys f join public.profiles p on p.id = f.user_id
               where p_key is not null and length(p_key) >= 32 and f.k = p_key and not p.disabled)
  select c.id, c.title, c.kind, c.s, c.e, c.st, c.et, c.divs, c.hides from public.cal_events c
  where c.org is null or exists (select 1 from who where who.user_id = c.org or public.shp_under(c.org, who.user_id))
  order by c.id limit 5000
$$;
revoke all on function public.shp_cal_feed(text) from public;
grant execute on function public.shp_cal_feed(text) to anon, authenticated;

-- ---------- Role tiers, step 3b (Ethan, 2026-12-12): leaders post to their organization only ----------
-- Only admins and owners post announcements to Everyone or a division; a leader (Manager and up) posts to their own organization
-- (aud 'team'). Calendar events were already that way (step 3). Safe to run more than once.
drop policy if exists "post announcements" on public.announcements;
create policy "post announcements" on public.announcements for insert to authenticated
  with check (author = auth.uid() and public.shp_perm('ann') and public.shp_perm('annpost', array['role:rep'])
    and (public.my_role() in ('admin','owner')
      or (aud = 'team' and division is null and public.my_role() in ('manager','director','srmanager','regional','srregional','partner'))));

-- ---------- Edit mode (Ethan, 2026-12-15) ----------
-- Admins and owners turn on Edit mode (the small pencil pill, nav/editmode.js), tap any part of the app and type what should change.
-- Each request is one row here: the words, the part tapped (a CSS selector, its text, its box), where it was (app, page, address),
-- the device (size, orientation, model, app version) and an optional picture. A scheduled Claude task reads new rows every hour and
-- works them; "Send now" asks the edge function shp-edit to start that task at once.
-- Only admins and owners send or read requests (and only while Admin > Permissions > Edit mode is on for them; owners always).
-- Nothing here changes any existing table. Safe to run more than once.
create table if not exists public.edit_requests (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  author uuid default auth.uid() references auth.users on delete set null,
  name text, email text, role text,
  body text not null check (length(body) between 1 and 4000),
  app text, place text, url text,
  target jsonb not null default '{}'::jsonb,   -- selector, tag, text, label, box, html snippet, frame
  device jsonb not null default '{}'::jsonb,   -- viewport, screen, orientation, model, version, view-as, app state
  shot text check (shot is null or (shot like 'data:image/%' and length(shot) <= 900000)),   -- optional picture from Photos
  urgent boolean not null default false,       -- Send now
  pinged_at timestamptz,                       -- when Send now started the task
  status text not null default 'new' check (status in ('new','working','ready','done','held','declined')),
  note text, pr text
);
create index if not exists edit_requests_new on public.edit_requests (created_at) where status = 'new';
alter table public.edit_requests enable row level security;
revoke all on public.edit_requests from anon, authenticated;
grant select on public.edit_requests to authenticated;
grant update (status) on public.edit_requests to authenticated;
drop policy if exists "admins read edit requests" on public.edit_requests;
create policy "admins read edit requests" on public.edit_requests for select to authenticated
  using (public.my_role() in ('admin','owner'));
-- the person who sent it can call it off while nobody has started on it
drop policy if exists "authors cancel edit requests" on public.edit_requests;
create policy "authors cancel edit requests" on public.edit_requests for update to authenticated
  using (author = auth.uid() and status = 'new') with check (author = auth.uid() and status = 'declined');

-- sending: through this function only, so who sent it comes from the signed-in account, never from the device
create or replace function public.shp_edit_request(r jsonb) returns bigint language plpgsql security definer set search_path = public as $$
declare me public.profiles; rid bigint; s text := r->>'shot';
begin
  select * into me from public.profiles where id = auth.uid() and not disabled;
  if me.id is null or me.role not in ('admin','owner')
     or not public.shp_perm('editmode', array['role:rep','role:manager','role:director','role:srmanager','role:regional','role:srregional','role:partner'])
  then raise exception 'not allowed' using errcode = '42501'; end if;
  if length(trim(coalesce(r->>'body', ''))) = 0 then return null; end if;
  if (select count(*) from public.edit_requests where author = auth.uid() and created_at > now() - interval '1 hour') >= 40 then
    raise exception 'too many requests this hour' using errcode = '54000'; end if;
  if s is not null and (s not like 'data:image/%' or length(s) > 900000) then s := null; end if;
  insert into public.edit_requests (author, name, email, role, body, app, place, url, target, device, shot)
  values (auth.uid(), coalesce(nullif(me.name, ''), me.email), me.email, me.role, left(r->>'body', 4000),
    left(r->>'app', 20), left(r->>'place', 200), left(r->>'url', 600),
    case when jsonb_typeof(r->'target') = 'object' and length((r->'target')::text) <= 20000 then r->'target' else '{}'::jsonb end,
    case when jsonb_typeof(r->'device') = 'object' and length((r->'device')::text) <= 40000 then r->'device' else '{}'::jsonb end, s)
  returning id into rid;
  return rid;
end $$;
revoke all on function public.shp_edit_request(jsonb) from public, anon;
grant execute on function public.shp_edit_request(jsonb) to authenticated;

-- Send now (edge function shp-edit, service role): mark one of the caller's own new requests as urgent, at most 12 a person an hour,
-- and say whether the task should be started (not when it was started for someone in the last minute: that run picks this one up too)
create or replace function public.shp_edit_ping(p_user uuid, p_id bigint) returns text language plpgsql security definer set search_path = public as $$
declare me public.profiles; recent boolean;
begin
  select * into me from public.profiles where id = p_user and not disabled;
  if me.id is null or me.role not in ('admin','owner') then return 'not allowed'; end if;
  if not exists (select 1 from public.edit_requests where id = p_id and author = p_user and status = 'new') then return 'not found'; end if;
  if (select count(*) from public.edit_requests where author = p_user and pinged_at > now() - interval '1 hour') >= 12 then return 'too many'; end if;
  recent := exists (select 1 from public.edit_requests where pinged_at > now() - interval '1 minute');
  update public.edit_requests set urgent = true, pinged_at = now(), updated_at = now() where id = p_id;
  return case when recent then 'joined' else 'fire' end;
end $$;
revoke all on function public.shp_edit_ping(uuid, bigint) from public, anon, authenticated;
grant execute on function public.shp_edit_ping(uuid, bigint) to service_role;

-- ---------- Feedback on any spot (Ethan, 2026-12-15) ----------
-- Managers and up (and any rep an owner switches Feedback on for in Admin > People / Permissions) tap the Feedback button (side bar,
-- above Settings; every menu's Feedback link), tap any part of the app (or General feedback) and leave a specific comment about it
-- (nav/editmode.js). This replaces the old Feedback form for people; crash reports still go to public.feedback as before. Comments are private: the person who wrote one sees it, and admins and owners see
-- all of them (Notifications > Feedback, badges on the Dashboard app tiles and the apps' menus, nav/comments.js).
-- Admins and owners Delete a comment, or Apply it: an editable prompt that becomes a Claude request (public.edit_requests,
-- supabase/edit-mode.sql, which must run first). Who wrote it, their role and division come from the signed-in account.
-- Nothing here changes any existing table. Safe to run more than once.
create table if not exists public.spot_comments (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  author uuid default auth.uid() references auth.users on delete set null,
  name text, role text, division text,
  body text not null check (length(body) between 1 and 2000),
  app text, place text, url text,
  go text,                                      -- where a tap takes an admin: pitch/index.html#go=..., recruit/index.html#<section>, index.html?pick
  spot jsonb not null default '{}'::jsonb,      -- the menu item it belongs to: Fast Pitch {go}, Fast Recruit {fn, sid}
  target jsonb not null default '{}'::jsonb,    -- selector, tag, text, label, box, html snippet, frame
  device jsonb not null default '{}'::jsonb,    -- viewport, screen, orientation, model, version
  shot text check (shot is null or (shot like 'data:image/%' and length(shot) <= 900000)),
  status text not null default 'open' check (status in ('open','applied','deleted')),
  seen uuid[] not null default '{}',            -- admins who have opened it (each admin's badges clear on their own)
  request bigint references public.edit_requests(id) on delete set null,
  done_by uuid, done_at timestamptz
);
create index if not exists spot_comments_open on public.spot_comments (created_at desc) where status = 'open';
alter table public.spot_comments enable row level security;
revoke all on public.spot_comments from anon, authenticated;
grant select on public.spot_comments to authenticated;
drop policy if exists "own or admin reads comments" on public.spot_comments;
create policy "own or admin reads comments" on public.spot_comments for select to authenticated
  using (author = auth.uid() or public.my_role() in ('admin','owner'));

-- adding: managers and up, plus reps switched on in Admin > Permissions (Feedback, key 'comments'), 30 an hour
create or replace function public.shp_comment_add(r jsonb) returns bigint language plpgsql security definer set search_path = public as $$
declare me public.profiles; rid bigint; s text := r->>'shot';
begin
  select * into me from public.profiles where id = auth.uid() and not disabled;
  if me.id is null or not public.shp_perm('comments', array['role:rep']) then raise exception 'not allowed' using errcode = '42501'; end if;
  if length(trim(coalesce(r->>'body', ''))) = 0 then return null; end if;
  if (select count(*) from public.spot_comments where author = auth.uid() and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'too many comments this hour' using errcode = '54000'; end if;
  if s is not null and (s not like 'data:image/%' or length(s) > 900000) then s := null; end if;
  insert into public.spot_comments (author, name, role, division, body, app, place, url, go, spot, target, device, shot, seen)
  values (auth.uid(), coalesce(nullif(me.name, ''), split_part(me.email, '@', 1)), me.role, me.division, left(r->>'body', 2000),
    left(r->>'app', 20), left(r->>'place', 200), left(r->>'url', 600),
    case when (r->>'go') ~ '^(pitch|recruit)/index\.html#[A-Za-z0-9=/_-]*$|^index\.html\?pick#shp=\w+$' then r->>'go' else null end,
    case when jsonb_typeof(r->'spot') = 'object' and length((r->'spot')::text) <= 400 then r->'spot' else '{}'::jsonb end,
    case when jsonb_typeof(r->'target') = 'object' and length((r->'target')::text) <= 20000 then r->'target' else '{}'::jsonb end,
    case when jsonb_typeof(r->'device') = 'object' and length((r->'device')::text) <= 40000 then r->'device' else '{}'::jsonb end,
    s, array[auth.uid()])
  returning id into rid;
  return rid;
end $$;
revoke all on function public.shp_comment_add(jsonb) from public, anon;
grant execute on function public.shp_comment_add(jsonb) to authenticated;

-- an admin opened these: their badges for them clear (only theirs)
create or replace function public.shp_comment_seen(ids bigint[]) returns void language sql security definer set search_path = public as $$
  update public.spot_comments set seen = array_append(seen, auth.uid())
  where id = any(ids) and not (auth.uid() = any(seen)) and public.my_role() in ('admin','owner') $$;
revoke all on function public.shp_comment_seen(bigint[]) from public, anon;
grant execute on function public.shp_comment_seen(bigint[]) to authenticated;

-- Delete: admins and owners any comment, the writer their own while it is still open
create or replace function public.shp_comment_del(p_id bigint) returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.spot_comments set status = 'deleted', done_by = auth.uid(), done_at = now(), updated_at = now()
  where id = p_id and status = 'open' and (public.my_role() in ('admin','owner') or author = auth.uid());
  return found;
end $$;
revoke all on function public.shp_comment_del(bigint) from public, anon;
grant execute on function public.shp_comment_del(bigint) to authenticated;

-- Apply: an admin's (edited) prompt becomes a Claude request carrying the comment's spot, device and picture; returns its id
-- (the app then asks shp-edit to start the task when it was Send now)
create or replace function public.shp_comment_apply(p_id bigint, p_body text) returns bigint language plpgsql security definer set search_path = public as $$
declare me public.profiles; c public.spot_comments; rid bigint;
begin
  select * into me from public.profiles where id = auth.uid() and not disabled;
  if me.id is null or me.role not in ('admin','owner')
     or not public.shp_perm('editmode', array['role:rep','role:manager','role:director','role:srmanager','role:regional','role:srregional','role:partner'])
  then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into c from public.spot_comments where id = p_id and status = 'open';
  if c.id is null then return null; end if;
  if length(trim(coalesce(p_body, ''))) = 0 then return null; end if;
  if (select count(*) from public.edit_requests where author = auth.uid() and created_at > now() - interval '1 hour') >= 40 then
    raise exception 'too many requests this hour' using errcode = '54000'; end if;
  insert into public.edit_requests (author, name, email, role, body, app, place, url, target, device, shot)
  values (auth.uid(), coalesce(nullif(me.name, ''), me.email), me.email, me.role, left(p_body, 4000), c.app, c.place, c.url,
    c.target || jsonb_build_object('comment', c.id, 'comment_by_role', c.role), c.device, c.shot)
  returning id into rid;
  update public.spot_comments set status = 'applied', request = rid, done_by = auth.uid(), done_at = now(), updated_at = now(),
    seen = case when auth.uid() = any(seen) then seen else array_append(seen, auth.uid()) end where id = p_id;
  return rid;
end $$;
revoke all on function public.shp_comment_apply(bigint, text) from public, anon;
grant execute on function public.shp_comment_apply(bigint, text) to authenticated;

-- ---------- Feedback push (Ethan, 2026-12-18; supabase/feedback-push.sql): a lock-screen notification to the owner when someone sends
-- the Feedback form or leaves a page comment. Admin > Permissions "Feedback push" (fbpush, off for every rank and the Admins column),
-- admins and owners only, Settings > Feedback turns it off (shpc_fbpush '0'). Crashes and automatic Return checks never send one.
-- may this person hear about new feedback: admin or owner, the fbpush switch on for them, and not turned off in Settings > Feedback
create or replace function public.shp_fbp_ok(p_user uuid) returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profiles where id = p_user and not disabled and role in ('admin','owner')) then return false; end if;
  if not public.shp_feat_ok(p_user, 'fbpush') then return false; end if;
  return coalesce((select v->'v'->>'shpc_fbpush' from public.user_prefs where user_id = p_user and k = 'settings'), '') <> '0';
exception when others then return false;
end $$;

-- who hears about one new piece of feedback, and what it says. p_t: 'f' the Feedback form (public.feedback), 'm' a page comment
-- (public.spot_comments). Once per row, and only while it is fresh (10 minutes), so a call made by anyone else sends nothing new.
create or replace function public.shp_push_fb(p_t text, p_id bigint)
returns table (endpoint text, p256dh text, auth text, msg jsonb) language plpgsql security definer set search_path = public as $$
declare a uuid; who text; k text; b text; pl text; ap text; ttl text; go text;
begin
  if p_t = 'f' then
    select f.author, f.name, f.kind, f.body, f.place, f.app into a, who, k, b, pl, ap from public.feedback f
      where f.id = p_id and f.created_at > now() - interval '10 minutes' and f.kind in ('idea','bug','content','other')
        and not (f.kind = 'other' and f.info ? 'returnCheck');
    if k is null then return; end if;
    ttl := case k when 'idea' then 'Idea' when 'bug' then 'Problem' when 'content' then 'Wrong info' else 'Feedback' end
      || ' from ' || coalesce(nullif(who, ''), 'someone');
    go := 'shp:feedback';
  elsif p_t = 'm' then
    select c.author, c.name, c.body, c.place, c.app into a, who, b, pl, ap from public.spot_comments c
      where c.id = p_id and c.created_at > now() - interval '10 minutes' and c.status = 'open';
    if b is null then return; end if;
    ttl := coalesce(nullif(who, ''), 'Someone') || ' left a comment'
      || coalesce(' on ' || nullif(case ap when 'pitch' then 'Fast Pitch' when 'recruit' then 'Fast Recruit' when 'home' then 'the Dashboard' else '' end, ''), '');
    go := 'shp:cm';
  else return; end if;
  insert into public.push_sent (k) values ('fb:' || p_t || ':' || p_id) on conflict do nothing; if not found then return; end if;
  return query select s.endpoint, s.p256dh, s.auth, jsonb_build_object('title', ttl,
      'body', left(regexp_replace(coalesce(nullif(pl, '') || ': ', '') || coalesce(b, ''), '\s+', ' ', 'g'), 180),
      'kind', 'fb', 'go', go, 'tag', 'fb-' || p_t || p_id)
    from public.push_subs s where s.kind = 'web' and s.user_id is distinct from a and public.shp_fbp_ok(s.user_id);
end $$;
revoke all on function public.shp_fbp_ok(uuid), public.shp_push_fb(text, bigint) from public, anon, authenticated;
grant execute on function public.shp_fbp_ok(uuid), public.shp_push_fb(text, bigint) to service_role;

-- every new Feedback form and page comment calls the sender (after the row is saved; crashes never)
create or replace function public.shp_push_fire_fb() returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare b jsonb;
begin
  if tg_table_name = 'feedback' then
    if new.kind not in ('idea','bug','content','other') or (new.kind = 'other' and new.info ? 'returnCheck') then return null; end if;
    b := jsonb_build_object('t', 'f', 'id', new.id);
  elsif tg_table_name = 'spot_comments' then b := jsonb_build_object('t', 'm', 'id', new.id);
  else return null; end if;
  begin
    perform net.http_post(url := 'https://clnfoxrdymusstlmiepi.supabase.co/functions/v1/shp-push', body := b, headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 10000);
  exception when others then null;
  end;
  return null;
end $$;
revoke all on function public.shp_push_fire_fb() from public, anon, authenticated;
drop trigger if exists push_feedback on public.feedback;
create trigger push_feedback after insert on public.feedback for each row execute function public.shp_push_fire_fb();
drop trigger if exists push_spot_comment on public.spot_comments;
create trigger push_spot_comment after insert on public.spot_comments for each row execute function public.shp_push_fire_fb();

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

-- ---------- Send to Claude: start only when a request is waiting (Ethan, 2026-12-18) ----------
-- Before: the "Edit mode requests" Claude task ran every hour, 6 AM to 11 PM, and every run opened a new (mostly empty) thread.
-- Now the database starts it: a new row in edit_requests (Send to Claude, or Apply on a page comment) asks the edge function shp-edit
-- to start the task at once, and a check every 15 minutes catches any request that is still waiting. No request = no run = no thread.
-- shp-edit starts the task only when shp_edit_due() says so: a request no run has been started for yet, or one still waiting an hour
-- after its last start (tried at most 3 times), never twice in the same minute (that run picks up everything waiting).
-- Needs the edge function secrets EDIT_FIRE_URL / EDIT_FIRE_TOKEN (the task's API trigger). Safe to run more than once.
alter table public.edit_requests add column if not exists fires int not null default 0;   -- how many times a run was started for it

create table if not exists public.edit_fire (id int primary key default 1 check (id = 1), at timestamptz);
insert into public.edit_fire (id, at) values (1, null) on conflict (id) do nothing;
alter table public.edit_fire enable row level security;
revoke all on public.edit_fire from anon, authenticated;

-- true = start the task now (and it is noted as started); service role only (shp-edit)
create or replace function public.shp_edit_due() returns boolean language plpgsql security definer set search_path = public as $$
declare last timestamptz;
begin
  select at into last from public.edit_fire where id = 1 for update;   -- one caller at a time
  if last is not null and last > now() - interval '1 minute' then return false; end if;
  if not exists (select 1 from public.edit_requests where status = 'new'
                 and (fires = 0 or (fires < 3 and (last is null or last < now() - interval '1 hour')))) then return false; end if;
  update public.edit_fire set at = now() where id = 1;
  update public.edit_requests set fires = fires + 1 where status = 'new' and fires < 3;
  return true;
end $$;
revoke all on function public.shp_edit_due() from public, anon, authenticated;
grant execute on function public.shp_edit_due() to service_role;

-- Send now no longer decides on its own: it marks the request urgent and shp_edit_due() decides (so the two never start two runs)
create or replace function public.shp_edit_ping(p_user uuid, p_id bigint) returns text language plpgsql security definer set search_path = public as $$
declare me public.profiles;
begin
  select * into me from public.profiles where id = p_user and not disabled;
  if me.id is null or me.role not in ('admin','owner') then return 'not allowed'; end if;
  if not exists (select 1 from public.edit_requests where id = p_id and author = p_user and status = 'new') then return 'not found'; end if;
  if (select count(*) from public.edit_requests where author = p_user and pinged_at > now() - interval '1 hour') >= 12 then return 'too many'; end if;
  update public.edit_requests set urgent = true, pinged_at = now(), updated_at = now() where id = p_id;
  return 'fire';
end $$;
revoke all on function public.shp_edit_ping(uuid, bigint) from public, anon, authenticated;
grant execute on function public.shp_edit_ping(uuid, bigint) to service_role;

-- a new request asks shp-edit to start the task (sent after the row is saved)
create or replace function public.shp_edit_kick() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(url := 'https://clnfoxrdymusstlmiepi.supabase.co/functions/v1/shp-edit', body := '{"sweep":true}'::jsonb,
    headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 10000);
  return null;
end $$;
drop trigger if exists edit_requests_kick on public.edit_requests;
create trigger edit_requests_kick after insert on public.edit_requests for each statement execute function public.shp_edit_kick();

-- every 15 minutes: only when something is still waiting (otherwise nothing is called)
select cron.unschedule('shp-edit-sweep') where exists (select 1 from cron.job where jobname = 'shp-edit-sweep');
select cron.schedule('shp-edit-sweep', '*/15 * * * *', $c$ select net.http_post(url := 'https://clnfoxrdymusstlmiepi.supabase.co/functions/v1/shp-edit',
  body := '{"sweep":true}'::jsonb, headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 10000)
  where exists (select 1 from public.edit_requests where status = 'new' and fires < 3) $c$);
