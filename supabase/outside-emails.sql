-- Outside emails (Ethan, 2026-12-20). Run once in the Supabase SQL Editor; safe to run again.
--
-- Sign-in is a Vivint email (@vivint.com or @smarthomepros.com) plus a 6-digit code sent to that inbox. This lets an owner allow a
-- few named outside emails too (first: an outside developer working on the app, who has no Vivint email). An allowed email signs
-- up and signs in exactly like everyone else (a code to that inbox) and starts as a Rep, like every new account. Nothing else
-- changes: every other non-Vivint email is still refused, and the old accounts that were switched off stay off.
--
-- The list itself is in the table email_allow. Nobody can read or change it from the app: only here, in the SQL Editor.
-- It never goes in the repo (the repo is public), so add emails with a line like this, run on its own:
--   insert into public.email_allow (email, note) values (lower('name@example.com'), 'who it is') on conflict do nothing;
-- To take one away (they can no longer get a new code; also switch the person off in Admin > People):
--   delete from public.email_allow where email = lower('name@example.com');

create table if not exists public.email_allow (
  email text primary key check (email = lower(email)),
  note text not null default '',
  added_at timestamptz not null default now()
);
alter table public.email_allow enable row level security;          -- (no policies: the app can neither read nor write it)
revoke all on public.email_allow from public, anon, authenticated;

-- one answer for "may this email have an account": a work email, or one on the list
create or replace function public.shp_email_ok(e text) returns boolean language sql stable security definer set search_path = public as $$
  select lower(coalesce(e, '')) ~ '^[^@\s]+@(vivint|smarthomepros)\.com$'
      or exists (select 1 from public.email_allow a where a.email = lower(trim(e)));
$$;
revoke all on function public.shp_email_ok(text) from public, anon, authenticated;

-- the sign-up / email-change rule on auth.users (was in connect/poc/supabase.sql): now also lets in the allowed emails
-- (security definer so the sign-in service may read the list; the check is written out here, not a call to shp_email_ok, which only
-- the database's owner may run)
create or replace function public.shp_work_email() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is not null and lower(new.email) !~ '^[^@\s]+@(vivint|smarthomepros)\.com$'
     and not exists (select 1 from public.email_allow a where a.email = lower(trim(new.email)))
     and (tg_op = 'INSERT' or new.email is distinct from old.email) then
    raise exception 'SHP_WORK_EMAIL: Use your Vivint email (@vivint.com or @smarthomepros.com)';
  end if;
  return new;
end $$;

-- the app asks once after sign-in, so an allowed outside email is not told to switch to a Vivint email (connect/poc/shp-data.js emailOk)
create or replace function public.shp_my_email_ok() returns boolean language sql stable security definer set search_path = public, auth as $$
  select public.shp_email_ok((select u.email from auth.users u where u.id = auth.uid()));
$$;
revoke all on function public.shp_my_email_ok() from public, anon;
grant execute on function public.shp_my_email_ok() to authenticated;
