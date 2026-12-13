/* Smart Home Pros live calendar feed (what "Add to my calendar" subscribes to).
   = the built-in season dates (connect/cal-base.json on GitHub Pages, written by tools/ics.py)
   + the events admins add in the app (table cal_events)
   - the built-in ones admins removed in the app (cal_events rows with `hides`: 'b:<date>:<title>', and 'annr:' / 'annh:' for
     an announcement's own dates).
   ?div=evolution|puma|coalition|triumph|corporate: also that division's events (without it, only events for everyone).
   ?k=<key>: that person's private key (rpc shp_cal_key, role tiers step 3): also the "My organization" events of every leader
   above them (and their own). Without it, no organization events.
   Public (calendar apps send no sign-in): deployed with verify_jwt off. Redeploy with the Supabase MCP / CLI after editing. */
/* rows come from rpc shp_cal_feed (supabase.sql: security definer, calendar fields only), called with the app's public key */
const API = "https://clnfoxrdymusstlmiepi.supabase.co/rest/v1/rpc/shp_cal_feed", KEY = "sb_publishable_N2cKfNspCpd1emcDobTUqw_cRN0Z2_G";
async function rows(k: string): Promise<any[]> {
  const body = /^[0-9a-f]{32,80}$/.test(k) ? JSON.stringify({ p_key: k }) : "{}";
  const r = await fetch(API, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body });
  if (!r.ok) throw new Error(await r.text()); return await r.json();
}

const BASE = "https://ethvz.github.io/SmartHomePros/connect/cal-base.json";
const KIND: Record<string, string> = { post: "Posts", due: "Deadlines", race: "Incentives & competitions", inc: "Incentives & competitions", comp: "Incentives & competitions", blitz: "Blitz", tnt: "Training", train: "Training", event: "Events", pay: "Pay & key dates", hol: "Holidays" };
const DIVS = ["evolution", "puma", "coalition", "triumph", "corporate"];

type Ev = { s: string; e: string; t: string; k: string; st?: string | null; et?: string | null; uid: string };

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const enc = new TextEncoder(), dec = new TextDecoder();
function fold(line: string) {
  const out: string[] = []; let b = enc.encode(line);
  while (b.length > 74) { let cut = 74; while ((b[cut] & 0xc0) === 0x80) cut--; out.push(dec.decode(b.slice(0, cut))); b = new Uint8Array([32, ...b.slice(cut)]); }
  out.push(dec.decode(b)); return out.join("\r\n");
}
const ymd = (s: string) => s.replace(/-/g, "");
function next(s: string) { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); }
async function hash(s: string) { const h = await crypto.subtle.digest("SHA-1", enc.encode(s)); return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 20); }
const TRX = /\s+(\d{1,2})(?::(\d\d))?\s*(am|pm)$/i;   /* a built-in title's time at its end ("Draft Day 7pm"), as the app reads it */
function hhmm(h: number, m: number) { return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0"); }
function plus1h(t: string) { const [h, m] = t.split(":").map(Number); return hhmm(Math.min(h + 1, 23), h + 1 > 23 ? 59 : m); }

let baseCache: { at: number; v: any[] } | null = null;
async function base(): Promise<any[]> {
  if (baseCache && Date.now() - baseCache.at < 10 * 60e3) return baseCache.v;
  try { const r = await fetch(BASE, { headers: { "cache-control": "no-cache" } }); if (r.ok) baseCache = { at: Date.now(), v: await r.json() }; } catch (_) { /* keep the last copy */ }
  return baseCache ? baseCache.v : [];
}

Deno.serve(async (req) => {
  const q = new URL(req.url).searchParams, div = q.get("div") || "", k = q.get("k") || "";
  let b: any[], rs: any[];
  try { [b, rs] = await Promise.all([base(), rows(k)]); } catch (_) { return new Response("Calendar unavailable", { status: 503 }); }

  const hides = new Set((rs || []).filter((r) => r.hides).map((r) => r.hides as string));
  const evs: Ev[] = [];
  for (const x of b) {
    if (hides.has(`b:${x.s}:${x.t}`)) continue;
    if (x.a && (hides.has("annr:" + x.a) || hides.has("annh:" + x.a))) continue;
    const m = x.s === x.e ? TRX.exec(x.t) : null;
    let t = x.t, st: string | null = null;
    if (m) { st = hhmm((+m[1] % 12) + (m[3].toLowerCase() === "pm" ? 12 : 0), +(m[2] || 0)); t = x.t.slice(0, m.index); }
    evs.push({ s: x.s, e: x.e, t, k: x.k, st, et: st ? plus1h(st) : null, uid: await hash(`${x.s}|${x.e}|${x.t}`) });
  }
  for (const r of rs || []) {
    if (r.hides || !r.s) continue;
    const dv: string[] = Array.isArray(r.divs) ? r.divs : [];
    if (dv.length && !(DIVS.includes(div) && dv.includes(div))) continue;
    const label = dv.length ? ` (${dv.map((d) => d[0].toUpperCase() + d.slice(1)).join(", ")})` : "";
    evs.push({ s: r.s, e: r.e || r.s, t: r.title + (dv.length && !div ? label : ""), k: r.kind || "event", st: r.st, et: r.st ? (r.et || plus1h(r.st)) : null, uid: "x" + r.id });
  }
  evs.sort((a, b) => (a.s < b.s ? -1 : a.s > b.s ? 1 : 0));

  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Smart Home Pros//SHP Calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:Smart Home Pros", "X-WR-CALDESC:Season dates\\, incentives\\, blitzes and pay dates", "X-WR-TIMEZONE:America/Denver",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H",
    "BEGIN:VTIMEZONE", "TZID:America/Denver",
    "BEGIN:DAYLIGHT", "TZOFFSETFROM:-0700", "TZOFFSETTO:-0600", "TZNAME:MDT", "DTSTART:19700308T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU", "END:DAYLIGHT",
    "BEGIN:STANDARD", "TZOFFSETFROM:-0600", "TZOFFSETTO:-0700", "TZNAME:MST", "DTSTART:19701101T020000", "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU", "END:STANDARD",
    "END:VTIMEZONE"];
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  for (const e of evs) {
    L.push("BEGIN:VEVENT", `UID:${e.uid}@smarthomepros`, `DTSTAMP:${stamp}`, "SUMMARY:" + esc(e.t), "CATEGORIES:" + esc(KIND[e.k] || "Events"), "TRANSP:TRANSPARENT");
    if (e.st && e.s === e.e) L.push(`DTSTART;TZID=America/Denver:${ymd(e.s)}T${e.st.replace(":", "")}00`, `DTEND;TZID=America/Denver:${ymd(e.s)}T${(e.et || plus1h(e.st)).replace(":", "")}00`);
    else L.push(`DTSTART;VALUE=DATE:${ymd(e.s)}`, `DTEND;VALUE=DATE:${ymd(next(e.e))}`);
    L.push("END:VEVENT");
  }
  L.push("END:VCALENDAR");
  return new Response(L.map(fold).join("\r\n") + "\r\n", {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="smarthomepros.ics"', "Cache-Control": "public, max-age=300", "Access-Control-Allow-Origin": "*" },
  });
});
