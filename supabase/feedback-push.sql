-- ---------- Feedback push (Ethan, 2026-12-18): a lock-screen notification when someone leaves feedback, owners only ----------
-- Paste into the Supabase SQL Editor and Run. (Also in connect/poc/supabase.sql.)
-- What it changes:
--   * When someone sends the Feedback form (an idea, a problem, wrong info, other) or leaves a page comment (Feedback on any spot),
--     the database calls the shp-push function, which sends a notification to the owner's devices that have Push notifications on.
--     Crash reports and the app's automatic "Return check" reports never send one.
--   * Who gets it: the Admin > Permissions switch "Feedback push" (key fbpush). It starts off for every rank and for the Admins
--     column, so only owners get it; on top of that only admins and owners can ever get it (they are the only ones who may read
--     feedback), and nobody is told about their own feedback. Each person can turn it off in Settings > Feedback
--     (shpc_fbpush '0', follows the account).
--   * No table changes, no data changed. Two triggers added (after a row is saved; a failure never stops the feedback being saved).
-- Safe to run more than once. Needs the shp-push function redeployed (it learns the two new events, 'f' and 'm').

-- where a feature starts off with no rule: must match `off:` in FEATS (connect/poc/shp-data.js)
create or replace function public.shp_feat_off(f text) returns text[] language sql immutable as $$
  select case f
    when 'annpost' then '{role:rep}'::text[]
    when 'fmdel' then '{role:rep}'::text[]
    when 'rcalc' then '{div:puma,div:coalition,div:triumph,div:corporate}'::text[]
    when 'frsoon' then '{role:rep,role:manager,role:director,role:srmanager,role:regional,role:srregional,role:partner}'::text[]
    when 'fbpush' then '{role:rep,role:manager,role:director,role:srmanager,role:regional,role:srregional,role:partner,role:admin}'::text[]
    else '{}'::text[] end $$;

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
