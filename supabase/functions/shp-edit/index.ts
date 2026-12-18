/* Starts the "Edit mode requests" Claude task, only when a Send to Claude request is waiting (supabase/edit-mode.sql,
   supabase/edit-auto-start.sql). The task has no hourly run any more: every start comes through here, so no request = no thread.
   - POST {sweep: true}: from the database (a new edit_requests row, and a check every 15 minutes while one waits). No sign-in needed:
     it only starts the task when rpc shp_edit_due says a request is waiting that no run was started for (so calling it does nothing else).
   - POST {id}: the app's Send to Claude (nav/editmode.js) with the signed-in person's token: marks their request urgent
     (rpc shp_edit_ping: their own new request, an admin or owner, at most 12 an hour), then the same shp_edit_due check.
   The trigger's address and token live only here, as Edge Function secrets EDIT_FIRE_URL and EDIT_FIRE_TOKEN (Supabase dashboard >
   Edge Functions > Secrets); they never reach the app. Without them it answers { ok: false, why: 'not set up' } and nothing starts.
   verify_jwt off: it checks the person's token itself (CORS preflight has none). Redeploy with the Supabase MCP / CLI after editing. */
const API = Deno.env.get("SUPABASE_URL") || "https://clnfoxrdymusstlmiepi.supabase.co";
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const FIRE = Deno.env.get("EDIT_FIRE_URL") || "", TOKEN = Deno.env.get("EDIT_FIRE_TOKEN") || "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const out = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const rpc = (fn: string, body: unknown) => fetch(API + "/rest/v1/rpc/" + fn, { method: "POST",
  headers: { apikey: SRK, Authorization: "Bearer " + SRK, "Content-Type": "application/json" }, body: JSON.stringify(body) });

/* start the task if a request is waiting that no run was started for (shp_edit_due notes the start, one caller at a time) */
async function start(note: string) {
  if (!FIRE || !TOKEN) return out({ ok: false, why: "not set up" });
  const d = await rpc("shp_edit_due", {});
  if (!d.ok) return out({ ok: false, why: "server" }, 500);
  if ((await d.json()) !== true) return out({ ok: true, joined: true });   /* a run started under a minute ago picks it up */
  const f = await fetch(FIRE, { method: "POST", headers: { Authorization: "Bearer " + TOKEN, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
    body: JSON.stringify({ text: note + " Work every request with status new (urgent ones first)." }) });
  if (!f.ok) return out({ ok: false, why: f.status === 429 ? "busy" : "could not start" });
  return out({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return out({ ok: false, why: "post only" }, 405);
  if (!SRK) return out({ ok: false, why: "server" }, 500);
  let b: { id?: unknown; sweep?: unknown } = {}; try { b = (await req.json()) || {}; } catch (_) { /* no body */ }
  if (b.sweep === true) return await start("New Send to Claude request(s) waiting.");
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return out({ ok: false, why: "signed out" }, 401);
  /* who is asking: the person's own sign-in, checked by Supabase Auth */
  const u = await fetch(API + "/auth/v1/user", { headers: { apikey: SRK, Authorization: "Bearer " + jwt } });
  if (!u.ok) return out({ ok: false, why: "signed out" }, 401);
  const uid = (await u.json())?.id as string | undefined;
  const id = Math.floor(Number(b.id));
  if (!uid || !(id > 0)) return out({ ok: false, why: "bad request" }, 400);
  const p = await rpc("shp_edit_ping", { p_user: uid, p_id: id });
  if (!p.ok) return out({ ok: false, why: "server" }, 500);
  const said = await p.json();
  if (said !== "fire") return out({ ok: false, why: said }, said === "not allowed" ? 403 : 429);
  return await start("Send now: edit request #" + id + " is waiting, this one first.");
});
