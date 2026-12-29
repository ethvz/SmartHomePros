-- Crash reports keep every hit (Ethan, 2026-12-29: crashes are the #1 priority). Paste into the Supabase SQL Editor and Run.
-- What it changes: only the function that receives feedback and crash reports (shp_feedback). A crash that repeats used to keep
-- the first report and the latest one, so the 116 in between left no detail. Now each repeat also adds its small "hit" record
-- (when, which device and screen, which page, how long it had been open, what the live 3D held) to the row's info->'hits',
-- newest last, at most 40 per crash row. The first report keeps its own in info->'hit'.
-- No new table, no data changed or removed, nobody's access changed. Safe to run more than once. (Also in connect/poc/supabase.sql.)

create or replace function public.shp_feedback(f jsonb) returns bigint language plpgsql security definer set search_path = public as $$
declare k text := f->>'kind'; s text := left(f->>'sig', 300); rid bigint; me public.profiles;
begin
  select * into me from public.profiles where id = auth.uid() and not disabled;
  if me.id is null or k not in ('idea','bug','content','other','crash') then return null; end if;
  if k <> 'crash' and length(trim(coalesce(f->>'body', ''))) = 0 then return null; end if;
  if (select count(*) from public.feedback where author = auth.uid() and created_at > now() - interval '1 hour') >= 30 then return null; end if;
  if k = 'crash' and s is not null then
    update public.feedback set n = n + 1, last_at = now(), info = info || jsonb_build_object('people', (select jsonb_agg(distinct v) from jsonb_array_elements(coalesce(info->'people', '[]'::jsonb) || to_jsonb(coalesce(nullif(me.name, ''), me.email))) v)) || jsonb_build_object('last', case when length((f->'info')::text) > 12000 then to_jsonb(left((f->'info')::text, 12000)) else f->'info' end)
      || jsonb_build_object('hits', (select coalesce(jsonb_agg(h order by o), '[]'::jsonb) from (select h, o from jsonb_array_elements(
           coalesce(info->'hits', '[]'::jsonb) || case when jsonb_typeof(f->'info'->'hit') = 'object' and length((f->'info'->'hit')::text) < 2500 then jsonb_build_array((f->'info'->'hit') || jsonb_build_object('at', now())) else '[]'::jsonb end
         ) with ordinality x(h, o) order by o desc limit 40) y))
      where id = (select id from public.feedback where kind = 'crash' and sig = s and status in ('new','working') order by id desc limit 1) returning id into rid;
    if rid is not null then return rid; end if;
  end if;
  insert into public.feedback (author, name, email, role, division, kind, body, app, place, model, device, screen, orientation, version, info, sig)
  values (auth.uid(), coalesce(nullif(me.name, ''), left(f->>'name', 80)), me.email, me.role, me.division, k, left(coalesce(f->>'body', ''), 4000),
    left(f->>'app', 20), left(f->>'place', 200), left(f->>'model', 120), left(f->>'device', 300), left(f->>'screen', 60),
    left(f->>'orientation', 30), left(f->>'version', 60), case when jsonb_typeof(f->'info') <> 'object' then '{}'::jsonb when length((f->'info')::text) > 30000 then jsonb_build_object('cut', left((f->'info')::text, 30000)) else f->'info' end, s)
  returning id into rid;
  return rid;
end $$;
revoke all on function public.shp_feedback(jsonb) from public, anon;
grant execute on function public.shp_feedback(jsonb) to authenticated;
