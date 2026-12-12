/* Checks supabase/functions/shp-push/webpush.ts (the Forum push sender's encryption and VAPID token) against independent code:
   the http_ece reference library decrypts what we encrypt, and Node's own crypto verifies the token's signature.
   Run: npm i --prefix /tmp/wp http_ece@1.2.0 && node tools/tests/webpush_test.mjs   (Node 22.18+, which reads .ts files) */
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const req = createRequire((process.env.WP_DIR || '/tmp/wp') + '/');
const ece = req('http_ece');
const W = await import('../../supabase/functions/shp-push/webpush.ts');

/* a "device": its own P-256 key pair and auth secret, like PushManager.subscribe() makes */
const dev = crypto.createECDH('prime256v1'); dev.generateKeys();
const auth = crypto.randomBytes(16);
const sub = { endpoint: 'https://web.push.apple.com/QGuQyavXut--abc', p256dh: W.b64u(dev.getPublicKey()), auth: W.b64u(auth) };

for (const msg of ['{}', JSON.stringify({ title: 'Jane replied to you', body: 'é ✓ '.repeat(200), post: 42 })]) {
  const body = await W.encrypt(new TextEncoder().encode(msg), sub);
  const out = ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: dev, authSecret: auth });
  assert.equal(out.toString('utf8'), msg);
}
console.log('ok  encryption: http_ece decrypts our aes128gcm body');

const v = await W.makeVapid();
assert.equal(W.unb64u(v.pub).length, 65);
const h = await W.vapidAuth(sub.endpoint, v, 'https://ethvz.github.io/SmartHomePros/', Date.UTC(2026, 11, 12));
const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(h); assert.ok(m, h);
const hd = JSON.parse(Buffer.from(m[1], 'base64url')), pl = JSON.parse(Buffer.from(m[2], 'base64url'));
assert.deepEqual(hd, { typ: 'JWT', alg: 'ES256' });
assert.equal(pl.aud, 'https://web.push.apple.com'); assert.equal(pl.exp, Date.UTC(2026, 11, 12) / 1000 + 43200); assert.equal(m[4], v.pub);
const pub = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: v.jwk.x, y: v.jwk.y }, format: 'jwk' });
assert.ok(crypto.verify('sha256', Buffer.from(m[1] + '.' + m[2]), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(m[3], 'base64url')));
assert.equal(Buffer.from(W.unb64u(v.pub)).toString('hex').slice(2, 66), Buffer.from(v.jwk.x, 'base64url').toString('hex'));
console.log('ok  VAPID: ES256 token verifies with the public key the app subscribes with');
