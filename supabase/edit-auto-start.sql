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
