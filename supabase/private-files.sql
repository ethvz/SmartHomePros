-- ---------- Private files (Ethan, 2026-12-28) ----------
-- Some files are for signed-in people only (Fast Recruit's pay scale pages that "Save pay scales" hands over). They are not
-- among the app's own files: they sit in this storage bucket, which is not public, and the app asks for them with the person's
-- sign-in (nav/shpnav.js SHPPrivate; a file is kept on the device after the first download, so it also opens offline).
--   read    anyone signed in whose account is not turned off (my_role() is null for a turned-off account)
--   write   admins and owners (to replace a page when the pay scales change)
-- The corporate contacts list is not a file: it is rows of public.corp_contacts (supabase/corp-contacts.sql), read the same way.
-- Safe to run more than once.
insert into storage.buckets (id, name, public, file_size_limit) values ('private', 'private', false, 5242880)
  on conflict (id) do update set public = false, file_size_limit = 5242880;
drop policy if exists "read private files" on storage.objects;
create policy "read private files" on storage.objects for select to authenticated
  using (bucket_id = 'private' and public.my_role() is not null);
drop policy if exists "add private files" on storage.objects;
create policy "add private files" on storage.objects for insert to authenticated
  with check (bucket_id = 'private' and public.my_role() in ('admin','owner'));
drop policy if exists "replace private files" on storage.objects;
create policy "replace private files" on storage.objects for update to authenticated
  using (bucket_id = 'private' and public.my_role() in ('admin','owner'))
  with check (bucket_id = 'private' and public.my_role() in ('admin','owner'));
drop policy if exists "remove private files" on storage.objects;
create policy "remove private files" on storage.objects for delete to authenticated
  using (bucket_id = 'private' and public.my_role() in ('admin','owner'));
-- a leftover from Dec 13 (an upload slot that ended that day and lets nothing through any more)
drop policy if exists "temp resources upload 2" on storage.objects;
