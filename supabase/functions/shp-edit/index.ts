/* Edit mode's "Send now" (nav/editmode.js, supabase/edit-mode.sql).
   The app saves the request itself (rpc shp_edit_request), then calls this with the signed-in person's token and the request's id.
   This checks who it is, marks the request urgent (rpc shp_edit_ping: their own new request, an admin or owner, at most 12 an hour)
   and starts the "Edit mode requests" scheduled task in Claude Code at once, through its API trigger.
   The trigger's address and token live only here, as Edge Function secrets EDIT_FIRE_URL and EDIT_FIRE_TOKEN (Supabase dashboard >
   Edge Functions > Secrets); they never reach the app. Without them it answers { ok: false, why: 'not set up' } and the request
   simply waits for the hourly run.
   verify_jwt off: it checks the person's token itself (CORS preflight has none). Redeploy with the Supabase MCP / CLI after editing. */
const API = Deno.env.get("SUPABASE_URL") || "https://clnfoxrdymusstlmiepi.supabase.co";
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const FIRE = Deno.env.get("EDIT_FIRE_URL") || "", TOKEN = Deno.env.get("EDIT_FIRE_TOKEN") || "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const out = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return out({ ok: false, why: "post only" }, 405);
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt || !SRK) return out({ ok: false, why: "signed out" }, 401);
  /* who is asking: the person's own sign-in, checked by Supabase Auth */
  const u = await fetch(API + "/auth/v1/user", { headers: { apikey: SRK, Authorization: "Bearer " + jwt } });
  if (!u.ok) return out({ ok: false, why: "signed out" }, 401);
  const uid = (await u.json())?.id as string | undefined;
  let id = 0; try { id = Math.floor(Number((await req.json())?.id)); } catch (_) { /* no body */ }
  if (!uid || !(id > 0)) return out({ ok: false, why: "bad request" }, 400);
  const p = await fetch(API + "/rest/v1/rpc/shp_edit_ping", { method: "POST", headers: { apikey: SRK, Authorization: "Bearer " + SRK, "Content-Type": "application/json" },
    body: JSON.stringify({ p_user: uid, p_id: id }) });
  if (!p.ok) return out({ ok: false, why: "server" }, 500);
  const said = await p.json();
  if (said === "joined") return out({ ok: true, joined: true });   /* a run started under a minute ago picks it up */
  if (said !== "fire") return out({ ok: false, why: said }, said === "not allowed" ? 403 : 429);
  if (!FIRE || !TOKEN) return out({ ok: false, why: "not set up" });
  const f = await fetch(FIRE, { method: "POST", headers: { Authorization: "Bearer " + TOKEN, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Send now: edit request #" + id + " is waiting (work every request with status new, this one first)." }) });
  if (!f.ok) return out({ ok: false, why: f.status === 429 ? "busy" : "could not start" });
  return out({ ok: true });
});
