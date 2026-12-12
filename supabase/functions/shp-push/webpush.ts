/* Web Push with nothing but WebCrypto (runs the same in Deno / Supabase Edge Functions and in Node 22, where
   tools/tests/webpush_test.mjs checks it against the http_ece reference decryptor).
   - VAPID (RFC 8292): the server's own P-256 key pair. The app subscribes with the public key; every push carries a short
     ES256 token signed with the private key, so Apple / Google / Mozilla know it comes from us.
   - Message encryption (RFC 8291, "aes128gcm" from RFC 8188): only the device that subscribed can read the message. */

const te = new TextEncoder();

export function b64u(b: ArrayBuffer | Uint8Array): string {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b); let s = "";
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function unb64u(s: string): Uint8Array {
  const t = s.replace(/-/g, "+").replace(/_/g, "/"), p = t + "===".slice((t.length + 3) % 4), r = atob(p), u = new Uint8Array(r.length);
  for (let i = 0; i < r.length; i++) u[i] = r.charCodeAt(i);
  return u;
}
function cat(...a: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let o = 0;
  for (const x of a) { out.set(x, o); o += x.length; }
  return out;
}
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}

export type Vapid = { pub: string; jwk: JsonWebKey };   /* pub: the raw public key (65 bytes, base64url), what the app subscribes with */
export type Sub = { endpoint: string; p256dh: string; auth: string };

/* a new VAPID key pair (made once, then kept: changing it ends every device's subscription) */
export async function makeVapid(): Promise<Vapid> {
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  return { pub: b64u(await crypto.subtle.exportKey("raw", k.publicKey)), jwk: await crypto.subtle.exportKey("jwk", k.privateKey) as JsonWebKey };
}

/* Authorization header for one push service (aud = its origin), valid 12 hours */
export async function vapidAuth(endpoint: string, v: Vapid, sub: string, now = Date.now()): Promise<string> {
  const enc = (o: unknown) => b64u(te.encode(JSON.stringify(o)));
  const head = enc({ typ: "JWT", alg: "ES256" }) + "." + enc({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub });
  const key = await crypto.subtle.importKey("jwk", v.jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(head));   /* (WebCrypto gives r||s, what JWS wants) */
  return "vapid t=" + head + "." + b64u(sig) + ", k=" + v.pub;
}

/* the encrypted body for one device (a single aes128gcm record) */
export async function encrypt(plain: Uint8Array, s: Sub, salt = crypto.getRandomValues(new Uint8Array(16))): Promise<Uint8Array> {
  const uaPub = unb64u(s.p256dh), secret = unb64u(s.auth);
  const as = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", as.publicKey));
  const ua = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: ua } as EcdhKeyDeriveParams, as.privateKey, 256));
  const ikm = await hkdf(secret, shared, cat(te.encode("WebPush: info\0"), uaPub, asPub), 32);
  const cek = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, cat(plain, new Uint8Array([2]))));   /* 0x02: the last (only) record */
  const rs = new Uint8Array([0, 0, 16, 0]);   /* record size 4096 */
  return cat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}

/* send one message; returns the push service's HTTP status (201 = taken; 404 / 410 = that subscription is gone) */
export async function send(s: Sub, msg: unknown, v: Vapid, sub: string, opt: { ttl?: number; urgency?: string; topic?: string } = {}): Promise<number> {
  const body = await encrypt(te.encode(JSON.stringify(msg)), s);
  const h: Record<string, string> = { Authorization: await vapidAuth(s.endpoint, v, sub), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
    TTL: String(opt.ttl ?? 86400), Urgency: opt.urgency || "normal" };
  if (opt.topic) h.Topic = opt.topic.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32);   /* (a newer message with the same topic replaces one still waiting) */
  const r = await fetch(s.endpoint, { method: "POST", headers: h, body });
  try { await r.arrayBuffer(); } catch (_) { /* drain */ }
  return r.status;
}
