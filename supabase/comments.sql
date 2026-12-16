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
