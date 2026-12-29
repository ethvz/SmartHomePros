-- ---------- Contacts > Corporate: admin edits and order (Ethan, 2026-12-16) ----------
-- Since 2026-12-28 this table holds the whole corporate list (one row per team): the app's own files carry none, because the
-- list is for signed-in people only. The app keeps the last copy it read on the device, so it still opens offline:
--   id     the team's key: a built-in team's slug (e.g. '1stop') or 'x-<random>' for a team an admin added
--   data   the team as the app shows it: { n name, d what they help with, p keys to press after dialing, w website,
--          c [call-only numbers], t [text-only numbers], e [emails], s main line } (JSON, under 8 KB)
--   ord    its place in the list (the order admins drag the teams into; everyone sees that order)
--   hidden true = an admin removed the team (kept, so it can be put back)
-- Everyone signed in reads it. Only people with the "Edit corporate contacts" switch (ccedit on Admin > Permissions: admins and owners
-- to start, every sales rank off) add or change rows. Nothing is ever deleted from here by the app.
-- Favorites are per person and live in the existing user_prefs table (key 'cc_fav'): no change needed for them.
-- Safe to run more than once.
create table if not exists public.corp_contacts (
  id text primary key check (id ~ '^[a-z0-9-]{1,80}$'),
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 8000),
  ord integer not null default 0,
  hidden boolean not null default false,
  updated_by uuid default auth.uid() references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.corp_contacts enable row level security;
revoke all on public.corp_contacts from anon, authenticated;   -- (Supabase grants every table to authenticated by default, TRUNCATE included, which skips row security)
grant select, insert, update on public.corp_contacts to authenticated;
drop policy if exists "read corp contacts" on public.corp_contacts;
create policy "read corp contacts" on public.corp_contacts for select to authenticated using (public.my_role() is not null);
drop policy if exists "add corp contacts" on public.corp_contacts;
create policy "add corp contacts" on public.corp_contacts for insert to authenticated
  with check (public.shp_perm('ccedit', array['role:rep','role:manager','role:director','role:srmanager','role:regional','role:srregional','role:partner']));
drop policy if exists "edit corp contacts" on public.corp_contacts;
create policy "edit corp contacts" on public.corp_contacts for update to authenticated
  using (public.shp_perm('ccedit', array['role:rep','role:manager','role:director','role:srmanager','role:regional','role:srregional','role:partner']))
  with check (public.shp_perm('ccedit', array['role:rep','role:manager','role:director','role:srmanager','role:regional','role:srregional','role:partner']));
create or replace function public.shp_cc_stamp() returns trigger language plpgsql set search_path = public as $$
  begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $$;
drop trigger if exists corp_contacts_stamp on public.corp_contacts;
create trigger corp_contacts_stamp before insert or update on public.corp_contacts for each row execute function public.shp_cc_stamp();
