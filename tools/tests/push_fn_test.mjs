/* Runs supabase/functions/shp-push/index.ts in Node with a stand-in for Deno and the database, and a fake push service that
   decrypts what arrives with the http_ece reference library: an event in, a readable notification out; a gone device is removed.
   Run: npm i --prefix /tmp/wp http_ece@1.2.0 && node tools/tests/push_fn_test.mjs */
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import http from 'node:http';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const ece = createRequire((process.env.WP_DIR || '/tmp/wp') + '/')('http_ece');

const dev = crypto.createECDH('prime256v1'); dev.generateKeys(); const auth = crypto.randomBytes(16);
const got = [], calls = [];
const svc = http.createServer((q, s) => { const b = []; q.on('data', (c) => b.push(c)); q.on('end', () => {
  got.push({ path: q.url, h: q.headers, msg: q.url === '/gone' ? null : JSON.parse(ece.decrypt(Buffer.concat(b), { version: 'aes128gcm', privateKey: dev, authSecret: auth }).toString()) });
  s.statusCode = q.url === '/gone' ? 410 : 201; s.end(); }); });
await new Promise((r) => svc.listen(0, r));
const EP = 'http://127.0.0.1:' + svc.address().port;
const sub = (p) => ({ endpoint: EP + p, p256dh: Buffer.from(dev.getPublicKey()).toString('base64url'), auth: auth.toString('base64url') });

let stored = null, handler = null, wnList = null; const fbArgs = [];
const realFetch = fetch;
globalThis.fetch = async (url, o = {}) => {
  url = String(url);
  if (url.includes('/rest/v1/rpc/')) {
    const name = url.split('/rpc/')[1], b = JSON.parse(o.body); calls.push(name);
    assert.equal(o.headers.apikey, 'srk');
    let out = null;
    if (name === 'shp_push_keys') { if (b.p_pub && !stored) stored = { pub: b.p_pub, jwk: b.p_jwk }; out = stored ? [stored] : []; }
    if (name === 'shp_wn_digest') { wnList = b.p_list; out = [{ ...sub('/wn'), msg: { title: '2 new things in Smart Home Pros', body: 'A · B', go: 'shp:wn', kind: 'wn', tag: 'wn-1213' } }]; }
    if (name === 'shp_push_fb') { fbArgs.push(b); out = b.p_id === 5 ? [{ ...sub('/fb'), msg: { title: 'Idea from Rex', body: 'Bird\'s-eye view: a dark map', kind: 'fb', go: 'shp:feedback', tag: 'fb-f5' } }] : []; }
    if (name === 'shp_push_event') out = b.p_t === 'c' ? [{ ...sub('/ok'), msg: { title: 'Jane replied to you', body: 'Ask for the sale', post: 7, kind: 'reply', tag: 'fm-c9' } }, { ...sub('/gone'), msg: { title: 'x', body: '', kind: 'reply', tag: 't' } }] : [];
    return new Response(JSON.stringify(out), { status: 200 });
  }
  if (url.startsWith('https://ethvz.github.io/SmartHomePros/connect/whatsnew.js?t=')) return new Response(fs.readFileSync(new URL('../../connect/whatsnew.js', import.meta.url), 'utf8'), { status: 200 });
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
/* the 7 AM What's new summary: the live list read as data and handed to the database, which picks who gets what */
r = await handler(new Request('https://f/shp-push', { method: 'POST', body: JSON.stringify({ t: 'w' }) }));
assert.deepEqual(await r.json(), { sent: 1, gone: 0, failed: 0 });
const win = {}; new Function('window', fs.readFileSync(new URL('../../connect/whatsnew.js', import.meta.url), 'utf8'))(win);
assert.equal(wnList.length, win.SHP_WN.length);
wnList.forEach((w, i) => { const o = win.SHP_WN[i]; assert.equal(w.d + ' ' + w.t, o.d + ' ' + o.t); assert.equal(w.lv || 0, o.lv || 0); assert.equal(w.div || '', o.div || ''); });
const wn = got.find((g) => g.path === '/wn');
assert.equal(wn.msg.kind, 'wn'); assert.equal(wn.msg.go, 'shp:wn'); assert.equal(wn.h.ttl, '21600'); assert.equal(wn.h.topic, 'wn-1213');
/* new feedback (the owner's push): 'f' form and 'm' page comment go to rpc shp_push_fb, which picks who hears */
r = await handler(new Request('https://f/shp-push', { method: 'POST', body: JSON.stringify({ t: 'f', id: 5 }) }));
assert.deepEqual(await r.json(), { sent: 1, gone: 0, failed: 0 });
const fb = got.find((g) => g.path === '/fb'); assert.equal(fb.msg.kind, 'fb'); assert.equal(fb.msg.go, 'shp:feedback'); assert.equal(fb.h.ttl, '86400');
r = await handler(new Request('https://f/shp-push', { method: 'POST', body: JSON.stringify({ t: 'm', id: 6 }) }));
assert.deepEqual(await r.json(), { sent: 0 });
assert.deepEqual(fbArgs, [{ p_t: 'f', p_id: 5 }, { p_t: 'm', p_id: 6 }]);
r = await handler(new Request('https://f/shp-push', { method: 'POST', body: JSON.stringify({ t: 'f', id: 0 }) })); assert.equal(r.status, 400);
console.log('ok  sender: event -> encrypted push the device can read; gone device removed; bad events and strangers refused; new feedback handed to shp_push_fb; What\'s new list read as data with its role and division rules');
svc.close();
