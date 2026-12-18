-- ---------- Edit mode (Ethan, 2026-12-15) ----------
-- Admins and owners turn on Edit mode (the small pencil pill, nav/editmode.js), tap any part of the app and type what should change.
-- Each request is one row here: the words, the part tapped (a CSS selector, its text, its box), where it was (app, page, address),
-- the device (size, orientation, model, app version) and an optional picture. A Claude task works new rows; it starts only when one arrives
-- (supabase/edit-auto-start.sql: the database asks the edge function shp-edit to start it; no hourly run).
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
