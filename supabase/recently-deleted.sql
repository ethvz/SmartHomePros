-- ---------- Recently deleted, with 30 days to restore (Ethan, 2026-12-16) ----------
-- Removing a corporate contact, a calendar event or an announcement no longer erases it. It is marked deleted (deleted_at),
-- disappears for everyone, and shows in that Tool's "Recently deleted" list for the people who were allowed to remove it, who can
-- restore it for 30 days. Once a night pg_cron erases what has been deleted for more than 30 days.
--   Announcements: their author, admins and owners (the same people the "delete announcements" rule lets remove one)
--   Calendar:      admins and owners, and a leader for an event they added for their organization (the "remove cal" rule)
--   Corporate contacts: whoever has "Edit corporate contacts" (ccedit on Admin > Permissions)
-- The built-in announcements and calendar dates (in the app's own files) are hidden with cal_events "hides" rows as before; the
-- app lists the ones removed in the last 30 days, and restoring one deletes its hides row (as Undo already did). Built-in corporate
-- teams keep their row after 30 days so they stay gone (their numbers are in the app's own list).
-- Edits are not deletions: an edited calendar event still replaces the old one outright.
-- Safe to run more than once.

alter table public.announcements add column if not exists deleted_at timestamptz, add column if not exists deleted_by uuid references public.profiles(id) on delete set null;
alter table public.cal_events    add column if not exists deleted_at timestamptz, add column if not exists deleted_by uuid references public.profiles(id) on delete set null;
alter table public.corp_contacts add column if not exists deleted_at timestamptz, add column if not exists deleted_by uuid references public.profiles(id) on delete set null;

-- deleted rows: only the people who may restore them can still read them (a restrictive rule, added on top of the read rules)
drop policy if exists "deleted announcements" on public.announcements;
create policy "deleted announcements" on public.announcements as restrictive for select to authenticated
  using (deleted_at is null or author = auth.uid() or public.my_role() in ('admin','owner'));
drop policy if exists "deleted cal" on public.cal_events;
create policy "deleted cal" on public.cal_events as restrictive for select to authenticated
  using (deleted_at is null or public.my_role() in ('admin','owner') or (org is not null and author = auth.uid()));
-- (corp_contacts: everyone keeps reading every row, so a removed built-in team stays removed on every device)

-- move to Recently deleted (p_on true) or restore it (p_on false). t: 'ann' | 'cal' | 'cc'. Returns the row's id, or null when not allowed.
create or replace function public.shp_trash(p_t text, p_id text, p_on boolean default true) returns text
language plpgsql security definer set search_path = public as $$
declare v text; ranks text[] := array['role:rep','role:manager','role:director','role:srmanager','role:regional','role:srregional','role:partner'];
begin
  if auth.uid() is null or public.my_role() is null then return null; end if;
  if p_t = 'ann' then
    update public.announcements a set deleted_at = case when p_on then now() end, deleted_by = case when p_on then auth.uid() end
      where a.id::text = p_id and (a.author = auth.uid() or public.my_role() in ('admin','owner'))
        and (case when p_on then a.deleted_at is null else a.deleted_at is not null end) returning a.id::text into v;
  elsif p_t = 'cal' then
    update public.cal_events c set deleted_at = case when p_on then now() end, deleted_by = case when p_on then auth.uid() end
      where c.id::text = p_id and c.hides is null and (public.my_role() in ('admin','owner') or (c.org is not null and c.author = auth.uid()))
        and (case when p_on then c.deleted_at is null else c.deleted_at is not null end) returning c.id::text into v;
  elsif p_t = 'cc' then
    if not public.shp_perm('ccedit', ranks) then return null; end if;
    update public.corp_contacts c set deleted_at = case when p_on then now() end, deleted_by = case when p_on then auth.uid() end, hidden = false
      where c.id = p_id and (case when p_on then c.deleted_at is null else c.deleted_at is not null end) returning c.id into v;
  end if;
  return v;
end $$;
revoke all on function public.shp_trash(text, text, boolean) from public, anon;
grant execute on function public.shp_trash(text, text, boolean) to authenticated;

-- the nightly clean-up: erase what was deleted more than 30 days ago
create or replace function public.shp_trash_purge() returns void
language sql security definer set search_path = public as $$
  delete from public.announcements where deleted_at < now() - interval '30 days';
  delete from public.cal_events where deleted_at < now() - interval '30 days';
  delete from public.corp_contacts where id like 'x-%' and deleted_at < now() - interval '30 days';   -- (built-in teams keep their row: it keeps them removed)
$$;
revoke all on function public.shp_trash_purge() from public, anon, authenticated;
select cron.schedule('shp-trash-purge', '20 9 * * *', 'select public.shp_trash_purge()');   -- every day 09:20 UTC (2:20 AM Mountain)

-- "Add to my calendar" feed: leave deleted events out (same function as supabase.sql, plus deleted_at is null)
create or replace function public.shp_cal_feed(p_key text default null) returns table(id bigint, title text, kind text, s date, e date, st text, et text, divs jsonb, hides text)
language sql stable security definer set search_path = public as $$
  with who as (select f.user_id from public.cal_feed_keys f join public.profiles p on p.id = f.user_id
               where p_key is not null and length(p_key) >= 32 and f.k = p_key and not p.disabled)
  select c.id, c.title, c.kind, c.s, c.e, c.st, c.et, c.divs, c.hides from public.cal_events c
  where c.deleted_at is null and (c.org is null or exists (select 1 from who where who.user_id = c.org or public.shp_under(c.org, who.user_id)))
  order by c.id limit 5000
$$;
