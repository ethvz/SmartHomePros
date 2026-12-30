-- ---------- Edit everything about an announcement and an event in the app (Ethan, 2026-12-30) ----------
-- Staff keep announcements and the calendar up to date in the app itself, with nobody editing files:
--   1. Admins and owners can also change an announcement's picture and files, and who it goes to. (Until now only its title,
--      words and Urgent could change.)
--   2. A calendar event can be changed in place, by the people who could already delete it: admins and owners any event, a leader
--      the ones they added for their organization. (Until now the app added a new copy and erased the old one, so an admin fixing
--      another leader's event moved it to other people.)
--   3. An event can remember the announcement it belongs to (ann), so renaming, re-dating or deleting the announcement takes its
--      date on the calendar with it.
-- Nothing existing is changed or removed, and nobody gets to change something they couldn't replace before.
-- Safe to run more than once.
grant update (files, aud, division) on public.announcements to authenticated;   -- (the "edit announcements" rule still lets only admins and owners)

alter table public.cal_events add column if not exists ann bigint references public.announcements(id) on delete set null;
create index if not exists cal_events_ann on public.cal_events (ann) where ann is not null;

grant update (title, kind, s, e, st, et, divs, org, ann) on public.cal_events to authenticated;
drop policy if exists "edit cal" on public.cal_events;
create policy "edit cal" on public.cal_events for update to authenticated
  using (hides is null and deleted_at is null and (public.my_role() in ('admin','owner') or (org = auth.uid() and author = auth.uid())))
  with check (hides is null and (public.my_role() in ('admin','owner')
    or (org = auth.uid() and author = auth.uid() and divs = '[]'::jsonb and public.shp_perm('caladd')
        and public.my_role() in ('manager','director','srmanager','regional','srregional','partner'))));
