-- ---------- Content editors: corporate staff who keep announcements and the calendar up to date (Ethan, 2026-12-30) ----------
-- Two new switches on Admin > Permissions, off for every rank to start, that an owner turns on for one person (or a rank or division):
--   annall  "Manage all announcements": post to Everyone or any division, edit, hide, delete and restore any announcement
--   calall  "Manage the whole calendar": add events for Everyone or any division, edit, delete and restore any event
-- Someone with one of them stays a rep or manager everywhere else: no Admin page, no people, no permissions. (Editing corporate
-- contacts already has its own switch, ccedit, made the same way.) Admins and owners keep what they have.
-- Until an owner turns a switch on, nothing changes for anyone. Run supabase/ann-cal-edit.sql first. Safe to run more than once.
create or replace function public.shp_ann_all() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('admin','owner') or (public.my_role() is not null and public.shp_perm('ann') and public.shp_perm('annall',
    array['role:rep','role:manager','role:director','role:srmanager','role:regional','role:srregional','role:partner'])), false) $$;
create or replace function public.shp_cal_all() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('admin','owner') or (public.my_role() is not null and public.shp_perm('cal') and public.shp_perm('calall',
    array['role:rep','role:manager','role:director','role:srmanager','role:regional','role:srregional','role:partner'])), false) $$;
revoke all on function public.shp_ann_all(), public.shp_cal_all() from public, anon;
grant execute on function public.shp_ann_all(), public.shp_cal_all() to authenticated;

-- announcements
drop policy if exists "read announcements" on public.announcements;
create policy "read announcements" on public.announcements for select to authenticated
  using (public.my_role() is not null and (author = auth.uid() or (public.shp_perm('ann')
    and (public.shp_ann_all() or aud = 'all' or (aud = 'division' and division = public.my_division()) or (aud = 'team' and public.shp_under(author, auth.uid()))))));
drop policy if exists "post announcements" on public.announcements;
create policy "post announcements" on public.announcements for insert to authenticated
  with check (author = auth.uid() and public.shp_perm('ann') and (
    (public.my_role() in ('admin','owner') and public.shp_perm('annpost', array['role:rep']))
    or (public.my_role() not in ('admin','owner') and public.shp_ann_all() and aud in ('all','division'))
    or (aud = 'team' and division is null and public.shp_perm('annpost', array['role:rep'])
        and public.my_role() in ('manager','director','srmanager','regional','srregional','partner'))));
drop policy if exists "edit announcements" on public.announcements;
create policy "edit announcements" on public.announcements for update to authenticated using (public.shp_ann_all()) with check (public.shp_ann_all());
drop policy if exists "deleted announcements" on public.announcements;
create policy "deleted announcements" on public.announcements as restrictive for select to authenticated
  using (deleted_at is null or author = auth.uid() or public.shp_ann_all());
drop policy if exists "post announcement files" on storage.objects;
create policy "post announcement files" on storage.objects for insert to authenticated
  with check (bucket_id = 'ann-files' and (public.shp_ann_all() or public.shp_perm('annpost', array['role:rep'])
    or public.shp_perm('resedit', array['role:rep','role:manager','role:director','role:srmanager','role:regional','role:srregional','role:partner'])));

-- calendar. An announcement editor without the calendar switch still handles the announcements' own dates (kind 'post') and the rows
-- that hide or remove a built-in announcement ('annh:' / 'annr:')
drop policy if exists "read cal" on public.cal_events;
create policy "read cal" on public.cal_events for select to authenticated using (public.my_role() is not null and
  (hides is not null or public.shp_cal_all() or (kind = 'post' and public.shp_ann_all())
    or (org is null and (divs = '[]'::jsonb or divs ? public.my_division()))
    or (org is not null and (org = auth.uid() or public.shp_under(org, auth.uid())))));
drop policy if exists "add cal" on public.cal_events;
create policy "add cal" on public.cal_events for insert to authenticated with check (author = auth.uid() and (public.my_role() in ('admin','owner')
  or (public.shp_cal_all() and org is null and coalesce(hides, '') !~ '^ann')
  or (public.shp_ann_all() and org is null and (hides ~ '^ann[hr]:' or (hides is null and kind = 'post')))
  or (org = auth.uid() and hides is null and divs = '[]'::jsonb and public.shp_perm('caladd')
      and public.my_role() in ('manager','director','srmanager','regional','srregional','partner'))));
drop policy if exists "edit cal" on public.cal_events;
create policy "edit cal" on public.cal_events for update to authenticated
  using (hides is null and deleted_at is null and (public.shp_cal_all() or (kind = 'post' and public.shp_ann_all()) or (org = auth.uid() and author = auth.uid())))
  with check (hides is null and (public.shp_cal_all() or (kind = 'post' and public.shp_ann_all())
    or (org = auth.uid() and author = auth.uid() and divs = '[]'::jsonb and public.shp_perm('caladd')
        and public.my_role() in ('manager','director','srmanager','regional','srregional','partner'))));
drop policy if exists "remove cal" on public.cal_events;
create policy "remove cal" on public.cal_events for delete to authenticated using (public.my_role() in ('admin','owner')
  or (public.shp_cal_all() and coalesce(hides, '') !~ '^ann') or (public.shp_ann_all() and (hides ~ '^ann[hr]:' or (hides is null and kind = 'post')))
  or (org is not null and author = auth.uid()));
drop policy if exists "deleted cal" on public.cal_events;
create policy "deleted cal" on public.cal_events as restrictive for select to authenticated
  using (deleted_at is null or public.shp_cal_all() or (kind = 'post' and public.shp_ann_all()) or (org is not null and author = auth.uid()));

-- Recently deleted: the same people (as supabase/recently-deleted.sql, plus the two switches)
create or replace function public.shp_trash(p_t text, p_id text, p_on boolean default true) returns text
language plpgsql security definer set search_path = public as $$
declare v text; ranks text[] := array['role:rep','role:manager','role:director','role:srmanager','role:regional','role:srregional','role:partner'];
begin
  if auth.uid() is null or public.my_role() is null then return null; end if;
  if p_t = 'ann' then
    update public.announcements a set deleted_at = case when p_on then now() end, deleted_by = case when p_on then auth.uid() end
      where a.id::text = p_id and (a.author = auth.uid() or public.shp_ann_all())
        and (case when p_on then a.deleted_at is null else a.deleted_at is not null end) returning a.id::text into v;
  elsif p_t = 'cal' then
    update public.cal_events c set deleted_at = case when p_on then now() end, deleted_by = case when p_on then auth.uid() end
      where c.id::text = p_id and c.hides is null and (public.shp_cal_all() or (c.kind = 'post' and public.shp_ann_all()) or (c.org is not null and c.author = auth.uid()))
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
