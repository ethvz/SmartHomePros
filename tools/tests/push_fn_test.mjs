/* Runs supabase/functions/shp-push/index.ts in Node with a stand-in for Deno and the database, and a fake push service that
   decrypts what arrives with the http_ece reference library: an event in, a readable notification out; a gone device is removed.
   Run: npm i --prefix /tmp/wp http_ece@1.2.0 && node tools/tests/push_fn_test.mjs */
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import http from 'node:http';
import assert from 'node:assert/strict';
const ece = createRequire((process.env.WP_DIR || '/tmp/wp') + '/')('http_ece');

const dev = crypto.createECDH('prime256v1'); dev.generateKeys(); const auth = crypto.randomBytes(16);
const got = [], calls = [];
const svc = http.createServer((q, s) => { const b = []; q.on('data', (c) => b.push(c)); q.on('end', () => {
  got.push({ path: q.url, h: q.headers, msg: q.url === '/gone' ? null : JSON.parse(ece.decrypt(Buffer.concat(b), { version: 'aes128gcm', privateKey: dev, authSecret: auth }).toString()) });
  s.statusCode = q.url === '/gone' ? 410 : 201; s.end(); }); });
await new Promise((r) => svc.listen(0, r));
const EP = 'http://127.0.0.1:' + svc.address().port;
const sub = (p) => ({ endpoint: EP + p, p256dh: Buffer.from(dev.getPublicKey()).toString('base64url'), auth: auth.toString('base64url') });

let stored = null, handler = null;
const realFetch = fetch;
globalThis.fetch = async (url, o = {}) => {
  url = String(url);
  if (url.includes('/rest/v1/rpc/')) {
    const name = url.split('/rpc/')[1], b = JSON.parse(o.body); calls.push(name);
    assert.equal(o.headers.apikey, 'srk');
    let out = null;
    if (name === 'shp_push_keys') { if (b.p_pub && !stored) stored = { pub: b.p_pub, jwk: b.p_jwk }; out = stored ? [stored] : []; }
    if (name === 'shp_push_event') out = b.p_t === 'c' ? [{ ...sub('/ok'), msg: { title: 'Jane replied to you', body: 'Ask for the sale', post: 7, kind: 'reply', tag: 'fm-c9' } }, { ...sub('/gone'), msg: { title: 'x', body: '', kind: 'reply', tag: 't' } }] : [];
    return new Response(JSON.stringify(out), { status: 200 });
  }
  if (url.includes('/auth/v1/user')) return new Response(JSON.stringify(o.headers.Authorization === 'Bearer good' ? { id: 'u1' } : {}), { status: o.headers.Authorization === 'Bearer good' ? 200 : 401 });
  return realFetch(url, o);
};
globalThis.Deno = { env: { get: (k) => ({ SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'srk' })[k] }, serve: (h) => { handler = h; } };
await import('../../supabase/functions/shp-push/index.ts');

let r = await handler(new Request('https://f/shp-push?key=1')); const key = (await r.json()).key;
assert.equal(Buffer.from(key, 'base64url').length, 65);
r = await handler(new Request('https://f/shp-push', { method: 'POST', body: JSON.stringify({ t: 'c', id: 9 }) }));
assert.deepEqual(await r.json(), { sent: 1, gone: 1, failed: 0 });
const ok = got.find((g) => g.path === '/ok');
assert.deepEqual(ok.msg, { title: 'Jane replied to you', body: 'Ask for the sale', post: 7, kind: 'reply', tag: 'fm-c9' });
assert.match(ok.h.authorization, new RegExp('^vapid t=.+, k=' + key + '$'));
assert.equal(ok.h['content-encoding'], 'aes128gcm'); assert.equal(ok.h.ttl, '86400');
assert.ok(calls.includes('shp_push_gone'));
r = await handler(new Request('https://f/shp-push', { method: 'POST', body: JSON.stringify({ t: 'x', id: 1 }) })); assert.equal(r.status, 400);
r = await handler(new Request('https://f/shp-push', { method: 'POST', headers: { Authorization: 'Bearer bad' }, body: JSON.stringify({ op: 'test' }) })); assert.equal(r.status, 401);
r = await handler(new Request('https://f/shp-push', { method: 'POST', headers: { Authorization: 'Bearer good' }, body: JSON.stringify({ op: 'test' }) })); assert.equal(r.status, 200);
console.log('ok  sender: event -> encrypted push the device can read; gone device removed; bad events and strangers refused');
svc.close();
