-- REPLACED 2026-12-23 by supabase/insights-fast.sql: do not run this file again, its shp_insights is too slow for the team's size.
-- Device mix in Admin > Insights (Ethan, 2026-12-17). Paste into the Supabase SQL Editor and Run.
-- What it changes: the Insights function (shp_insights) also returns 'dmix', each person's time and sessions per device and
-- screen size, so the Admin page can show what share of people use a computer, iPhone, iPhone Duo or iPad, and which sizes.
-- No new table, no data changed, nobody's access changed: it reads the same usage rows Insights already reads, with the same
-- who-can-see-whom rules. Safe to run more than once. (Also in connect/poc/supabase.sql.)

create or replace function public.shp_insights(p_days int default 7) returns jsonb language sql stable security definer set search_path = public as $$
  with me as (select public.my_role() as role, public.my_division() as div, (now() at time zone 'America/Denver')::date as today),
  v as (select u.* from public.usage_daily u join public.profiles p on p.id = u.user_id, me
        where me.role is not null and u.user_id in (select public.shp_seen_ids())),
  r as (select v.* from v, me where v.day > me.today - greatest(1, least(coalesce(p_days, 7), 365)))
  select jsonb_build_object(
    'users', (select coalesce(jsonb_agg(x), '[]') from (select v.user_id as u,
        sum(v.ms) filter (where v.day = me.today) as today,
        sum(v.ms) filter (where v.day >= date_trunc('week', me.today)::date) as week,
        sum(v.ms) as total,
        sum(v.ms) filter (where v.day > me.today - greatest(1, least(coalesce(p_days, 7), 365))) as rng,
        count(distinct v.day) filter (where v.day > me.today - greatest(1, least(coalesce(p_days, 7), 365)) and v.ms > 0) as rdays,
        min(v.day) as first,
        count(distinct v.day) filter (where v.day > me.today - 30) as days30,
        (select coalesce(sum(s.n), 0) from v s where s.user_id = v.user_id and s.kind = 'sess' and s.day > me.today - 30) as sess30,
        (select jsonb_object_agg(a.app, a.ms) from (select app, sum(ms) ms from v t where t.user_id = v.user_id and t.kind = 'time' group by app) a) as apps,
        max(v.day) as last
      from v, me where v.kind = 'time' group by v.user_id, me.today) x),
    'apps', (select coalesce(jsonb_agg(x), '[]') from (select app as a, sum(ms) filter (where kind = 'time') as ms, sum(n) filter (where kind = 'open') as opens,
        count(distinct user_id) filter (where kind = 'time') as users from r group by app) x),
    'secs', (select coalesce(jsonb_agg(x), '[]') from (select app as a, k, sum(n) as n, sum(ms) as ms, count(distinct user_id) as users
        from r where kind = 'sec' group by app, k order by sum(n) desc limit 400) x),
    'flow', (select coalesce(jsonb_agg(x), '[]') from (select k, sum(n) as n, count(distinct user_id) as users from r where kind = 'flow' group by k order by sum(n) desc limit 300) x),
    'taps', (select coalesce(jsonb_agg(x), '[]') from (select k, sum(n) as n, count(distinct user_id) as users from r where kind = 'tap' group by k order by sum(n) desc limit 60) x),
    'devs', (select coalesce(jsonb_agg(x), '[]') from (select k, sum(n) as n, count(distinct user_id) as users from r where kind = 'sess' group by k) x),
    'hours', (select coalesce(jsonb_agg(x), '[]') from (select k, sum(ms) as ms from r where kind = 'hour' group by k) x),
    'daily', (select coalesce(jsonb_agg(x order by x.d), '[]') from (select day as d, sum(ms) as ms, count(distinct user_id) as users
        from v, me where kind = 'time' and day > me.today - 30 group by day) x),
    'errs', (select case when (select role from me) in ('admin','owner') then (select coalesce(jsonb_agg(x), '[]') from (select app as a, k, sum(n) as n, count(distinct user_id) as users
        from r where kind = 'err' group by app, k order by sum(n) desc limit 30) x) else '[]'::jsonb end),
    'sess', (select coalesce(sum(n), 0) from r where kind = 'sess'),
    -- what works and what doesn't: time and sessions per screen size + orientation and per app version, crashes per section,
    -- screen and version (rates are worked out on the Admin page), and the crash reports themselves by place and by screen
    'scr', (select coalesce(jsonb_agg(x), '[]') from (select k, sum(ms) as ms, sum(n) as n, count(distinct user_id) as users from r where kind = 'scr' group by k) x),
    -- device mix (2026-12-17): each person's time and sessions per screen (orientation dropped), so the Admin page can count
    -- every person once, on the device and screen they used most.
    'dmix', (select coalesce(jsonb_agg(x), '[]') from (select user_id as u, regexp_replace(k, ' [LP]$', '') as k,
        sum(ms) as ms, sum(n) as n from r where kind = 'scr' group by 1, 2 order by 1 limit 5000) x),
    'ver', (select coalesce(jsonb_agg(x), '[]') from (select app as a, k, sum(ms) as ms, sum(n) as n, count(distinct user_id) as users from r where kind = 'ver' group by app, k order by sum(ms) desc limit 60) x),
    'crash', (select coalesce(jsonb_agg(x), '[]') from (select app as a, k, sum(n) as n, count(distinct user_id) as users from r where kind = 'crash' group by app, k order by sum(n) desc limit 100) x),
    'cscr', (select coalesce(jsonb_agg(x), '[]') from (select k, sum(n) as n, count(distinct user_id) as users from r where kind = 'cscr' group by k) x),
    'cver', (select coalesce(jsonb_agg(x), '[]') from (select app as a, k, sum(n) as n, count(distinct user_id) as users from r where kind = 'cver' group by app, k) x),
    'fbc', (select case when (select role from me) in ('admin','owner') then (select coalesce(jsonb_agg(x), '[]') from (select f.app as a, coalesce(f.place, '') as k, sum(f.n) as n, count(distinct f.author) as users
        from public.feedback f, me where f.kind = 'crash' and f.last_at > now() - make_interval(days => greatest(1, least(coalesce(p_days, 7), 365))) group by f.app, f.place order by sum(f.n) desc limit 60) x) else '[]'::jsonb end),
    'fbs', (select case when (select role from me) in ('admin','owner') then (select coalesce(jsonb_agg(x), '[]') from (select coalesce(f.info->>'scr', '') as scr, coalesce(f.model, '') as model, coalesce(f.orientation, '') as o, sum(f.n) as n
        from public.feedback f where f.kind = 'crash' and f.last_at > now() - make_interval(days => greatest(1, least(coalesce(p_days, 7), 365))) group by 1, 2, 3 order by sum(f.n) desc limit 60) x) else '[]'::jsonb end),
    'today', (select today from me)
  ) $$;
revoke all on function public.shp_insights(int) from public, anon;
grant execute on function public.shp_insights(int) to authenticated;
