/* Smart Home Pros push sender: Forum notifications on the lock screen, even with the app closed (Web Push; iPhone / iPad need
   iOS 16.4+ and the Home Screen app).
   - POST {t, id, kind?, user?}: one Forum event, sent by the database itself (supabase.sql shp_push_fire, through pg_net) after a
     comment, new post, upvote or report is saved. Who hears about it, and what it says, comes from rpc shp_push_event, which also
     makes sure each event goes out once and only while it is fresh, so a call made by anyone else can't send anything new.
   - POST {op: 'test'} with the person's sign-in (Authorization: Bearer <access token>): "Notifications are on" to their own devices.
   - POST {t: 'w'}: the What's new summary, called every 30 minutes by the database's schedule (supabase.sql, pg_cron "shp-wn-digest").
     The entries come from the live connect/whatsnew.js (read as data, wnlist.ts); rpc shp_wn_digest picks the people whose
     local time is 7 AM, who haven't had today's yet and have entries they can see and haven't seen, and records each one sent,
     so calling it again (or by anyone else) sends nothing new.
   - POST {t: 'f' | 'm', id}: new feedback (the Feedback form, or a page comment), sent by the database (supabase/feedback-push.sql,
     shp_push_fire_fb). rpc shp_push_fb picks who hears (admins and owners with the Admin > Permissions "Feedback push" switch on:
     owners only to start) and sends each row once, only while fresh. Crashes never come here.
   - GET ?key: the public VAPID key the app subscribes with (connect/push.js).
   The VAPID key pair is made here the first time and kept in push_keys (only the server can read it): no secret to set by hand.
   Deployed with verify_jwt off (the database's call carries no sign-in). Redeploy with the Supabase MCP / CLI after editing. */
import { makeVapid, send, type Vapid } from "./webpush.ts";
import { parseWN } from "./wnlist.ts";

const API = Deno.env.get("SUPABASE_URL") || "https://clnfoxrdymusstlmiepi.supabase.co";
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const SUB = Deno.env.get("PUSH_SUB") || "https://ethvz.github.io/SmartHomePros/";   /* who to contact about these pushes (VAPID "sub") */
const WN_URL = Deno.env.get("WN_URL") || "https://ethvz.github.io/SmartHomePros/connect/whatsnew.js";   /* What's new, as reps have it */
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });

function hdr(tok?: string): Record<string, string> {
  const h: Record<string, string> = { apikey: SRK, "Content-Type": "application/json" };
  const bearer = tok || (SRK.startsWith("eyJ") ? SRK : "");   /* (the new sb_secret_ keys go in apikey only) */
  if (bearer) h.Authorization = "Bearer " + bearer;
  return h;
}
async function rpc(name: string, body: unknown) {
  const r = await fetch(`${API}/rest/v1/rpc/${name}`, { method: "POST", headers: hdr(), body: JSON.stringify(body) });
  const t = await r.text(); if (!r.ok) throw new Error(`${name}: ${r.status} ${t}`);
  return t ? JSON.parse(t) : null;
}

let KEYS: Vapid | null = null;
async function keys(): Promise<Vapid> {
  if (KEYS) return KEYS;
  let r = await rpc("shp_push_keys", { p_pub: null, p_jwk: null });
  if (!r || !r.length) { const k = await makeVapid(); r = await rpc("shp_push_keys", { p_pub: k.pub, p_jwk: k.jwk }); }   /* (two at once: the first one kept wins for both) */
  KEYS = { pub: r[0].pub, jwk: r[0].jwk };
  return KEYS;
}

type Row = { endpoint: string; p256dh: string; auth: string; msg: { title: string; body: string; post?: number; go?: string; kind: string; tag: string } };   /* kind: reply comment post up report test wn fb */
async function deliver(rows: Row[]) {
  const v = await keys(); let sent = 0, gone = 0, failed = 0;
  for (let i = 0; i < rows.length; i += 40) {
    await Promise.all(rows.slice(i, i + 40).map(async (r) => {
      try {
        const st = await send(r, r.msg, v, SUB, { ttl: r.msg.kind === "test" ? 600 : r.msg.kind === "wn" ? 21600 : 86400, topic: r.msg.kind === "up" || r.msg.kind === "wn" ? r.msg.tag : undefined });
        if (st === 404 || st === 410) { gone++; await rpc("shp_push_gone", { p_endpoint: r.endpoint }); }
        else if (st >= 200 && st < 300) sent++;
        else { failed++; console.log("push", st, new URL(r.endpoint).host); }
      } catch (e) { failed++; console.log("push error", String(e)); }
    }));
  }
  return { sent, gone, failed };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    if (req.method === "GET") return json({ key: (await keys()).pub });
    if (req.method !== "POST") return json({ error: "method" }, 405);
    const b = await req.json().catch(() => ({}));
    if (b && b.op === "test") {
      const tok = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const u = tok ? await fetch(`${API}/auth/v1/user`, { headers: hdr(tok) }) : null;
      const me = u && u.ok ? await u.json() : null;
      if (!me || !me.id) return json({ error: "Sign in first" }, 401);
      return json(await deliver(await rpc("shp_push_event", { p_t: "t", p_id: 0, p_kind: null, p_user: me.id }) || []));
    }
    if (b && b.t === "w") {
      const r = await fetch(WN_URL + "?t=" + Date.now(), { headers: { "Cache-Control": "no-cache" } });
      if (!r.ok) throw new Error("whatsnew " + r.status);
      const list = parseWN(await r.text());
      const rows = list.length ? await rpc("shp_wn_digest", { p_list: list }) || [] : [];
      return json(rows.length ? await deliver(rows) : { sent: 0 });
    }
    if (b && /^[fm]$/.test(b.t) && +b.id > 0) {   /* new feedback (form 'f', page comment 'm'): owners, rpc shp_push_fb */
      const rows = await rpc("shp_push_fb", { p_t: b.t, p_id: +b.id }) || [];
      return json(rows.length ? await deliver(rows) : { sent: 0 });
    }
    if (!b || !/^[cpvr]$/.test(b.t) || !(+b.id > 0)) return json({ error: "bad event" }, 400);
    const rows = await rpc("shp_push_event", { p_t: b.t, p_id: +b.id, p_kind: b.kind || null, p_user: b.user || null }) || [];
    return json(rows.length ? await deliver(rows) : { sent: 0 });
  } catch (e) {
    console.log("shp-push", String(e));
    return json({ error: "failed" }, 500);
  }
});
