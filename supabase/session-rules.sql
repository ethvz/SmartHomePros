-- Sign-out rules (Ethan, 2026-12-17). Run once in the Supabase SQL Editor; safe to run again.
--
-- Signing in is the Vivint email plus a 6-digit code sent to that inbox (no passwords). Two rules end a sign-in, so people keep
-- proving they still have their Vivint inbox (someone who left the company cannot get a new code):
--   1. Not used for 3 days: a device whose app has not been online for 3 days is signed out.
--   2. 30 days old: every sign-in ends 30 days after its code was entered, however much it is used.
-- Checked every hour. A device ends up signed out the next time it reaches the server; with no signal it keeps working until
-- then. Accounts, roles, permissions and saved data are untouched.
--
-- To change the numbers: edit the two intervals below and run this file again.
-- To stop it:  select cron.unschedule('shp-session-rules');
-- To end every sign-in right now (e.g. after a security scare):  delete from auth.sessions;

create extension if not exists pg_cron;

create or replace function public.shp_session_rules() returns integer language plpgsql security definer set search_path = auth, public as $$
declare n integer;
begin
  delete from auth.sessions                                                   -- (refresh tokens go with them: auth.refresh_tokens.session_id cascades)
   where coalesce(refreshed_at, updated_at, created_at) < now() - interval '3 days'   -- 1. not used (the app renews its sign-in about hourly while online)
      or created_at < now() - interval '30 days';                                     -- 2. too old
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.shp_session_rules() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'shp-session-rules';
select cron.schedule('shp-session-rules', '7 * * * *', 'select public.shp_session_rules()');   -- every hour at :07
