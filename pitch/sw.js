/* Fast Pitch offline service worker.
   - "Download for offline" (from the menu) precaches every file in offline.json.
   - Pages: network first, cached copy when offline.
   - Code (js, css, json, html): network first, cached copy when offline (so updates show without closing the app).
   - Other assets (pictures, models): exact cached copy if present, otherwise network (and keep a copy); offline falls back to any cached version of the same file.
   - Video/audio: answers Range requests from the cache so iOS can play/scrub offline. */
const CACHE = 'fp-offline-v5'; /* r2: pages always bypass the HTTP cache so updates show on next launch */
const SCOPE = self.registration.scope;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE && k.startsWith('fp-')) await caches.delete(k);
  try { await (await caches.open(CACHE)).delete(SCOPE + 'offline.json', { ignoreSearch: true }); } catch (err) {}   // (a stale saved list)
  await self.clients.claim();
})()));

/* Fast Pitch's own page only: frames it embeds (3D home, hub and app emulators) are documents too, but must never be stored as the
   page; they go through the asset path below (precached from offline.json, exact copy). */
const isPage = req => (req.mode === 'navigate' || req.destination === 'document') && [SCOPE, SCOPE + 'index.html'].includes(bare(req.url));
const bare = url => { const u = new URL(url); u.search = ''; u.hash = ''; return u.href; };
const CODE = /\.(js|mjs|css|json|html|webmanifest)$/i;   /* code and data: network first (below) */

async function rangeFrom(res, req) {
  const range = req.headers.get('range');
  if (!range || !res) return res;
  const buf = await res.blob();   // (a Blob slice reads only the piece asked for, not the whole video into memory)
  const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
  const size = buf.size;
  let start = m[1] === '' || m[1] == null ? NaN : +m[1];
  let end = m[2] === '' || m[2] == null ? NaN : +m[2];
  if (isNaN(start)) { start = Math.max(0, size - (isNaN(end) ? size : end)); end = size - 1; }
  if (isNaN(end) || end >= size) end = size - 1;
  return new Response(buf.slice(start, end + 1), {
    status: 206, statusText: 'Partial Content',
    headers: { 'Content-Type': res.headers.get('Content-Type') || 'application/octet-stream',
      'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' }
  });
}

/* A clip not stored yet: its Range requests go straight to the network so it starts at once (waiting for the whole file before
   answering, once per request, made the camera comparisons slow to start), and one copy of the whole file is stored in the background. */
const filling = new Map();
function fillLater(c, plain) {
  if (filling.has(plain.url)) return filling.get(plain.url);
  return filling.set(plain.url, fetch(plain).then(r => r && r.ok ? c.put(plain, r) : 0).catch(() => {}).finally(() => filling.delete(plain.url))).get(plain.url);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) {
    /* fonts etc.: cache-first */
    e.respondWith((async () => {
      const c = await caches.open(CACHE); const hit = await c.match(req);
      if (hit) return hit;
      try { const r = await fetch(req); if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; } catch (err) { return hit || Response.error(); }
    })());
    return;
  }
  /* the offline list is always the network's (never a saved copy): a stale one made a saved app look out of date, and download again and again */
  if (bare(req.url) === SCOPE + 'offline.json') return;
  if (isPage(req)) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      try {
        const r = await Promise.race([fetch(req, { cache: 'no-store' }), new Promise((_, rej) => setTimeout(() => rej('t'), 4000))]);
        if (r && r.ok) c.put(SCOPE, r.clone());
        return r;
      } catch (err) {
        return (await c.match(SCOPE)) || (await c.match(SCOPE + 'index.html')) || Response.error();
      }
    })());
    return;
  }
  /* the app version (nav/ver.js, the small number in the menu): fetched like the page, fresh when online and the saved copy when not,
     so it always names the build that is running (a cache-first copy would keep showing an old number on a new page) */
  if (bare(req.url) === new URL('../nav/ver.js', SCOPE).href) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE), plain = new Request(bare(req.url));
      try {
        const r = await Promise.race([fetch(plain, { cache: 'no-store' }), new Promise((_, rej) => setTimeout(() => rej('t'), 4000))]);
        if (r && r.ok) c.put(plain, r.clone());
        return r;
      } catch (err) { return (await c.match(plain, { ignoreSearch: true })) || Response.error(); }
    })());
    return;
  }
  /* code (scripts, styles, data, the frames' pages): fresh from the network when online, so an update shows on the next open even
     when a file kept its name; the saved copy only offline or when the network takes over 4 s. Pictures, models and videos below stay
     saved-copy-first (big, and they get new names when they change). */
  if (CODE.test(url.pathname) && !req.headers.get('range')) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE), plain = new Request(req.url, { headers: {} });
      const saved = async () => (await c.match(plain)) || (await c.match(bare(req.url), { ignoreSearch: true }));
      const net = fetch(plain, { cache: 'no-cache' }).then(r => { if (r && r.ok) c.put(plain, r.clone()); return r; });
      net.catch(() => {});   /* (answered from the saved copy first: a late failure is fine) */
      try {
        const r = await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej('t'), 4000))]);
        return r && r.ok ? r : ((await saved()) || r);
      } catch (err) {
        if (err === 't') { const hit = await saved(); if (hit) return hit; try { return await net; } catch (x) {} }
        return (await saved()) || Response.error();
      }
    })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const plain = new Request(req.url, { headers: {} });
    let hit = await c.match(plain);
    if (!hit && req.headers.get('range')) {
      try { const r = await fetch(req); if (r && (r.status === 206 || r.ok)) { e.waitUntil(fillLater(c, plain)); return r; } } catch (err) {}
      hit = await c.match(bare(req.url), { ignoreSearch: true });
      return hit ? rangeFrom(hit, req) : Response.error();
    }
    if (!hit) {
      try {
        const r = await fetch(plain);
        if (r && r.ok) { c.put(plain, r.clone()); return rangeFrom(r, req); }
        hit = await c.match(bare(req.url), { ignoreSearch: true });
        return hit ? rangeFrom(hit, req) : r;
      } catch (err) {
        hit = await c.match(bare(req.url), { ignoreSearch: true });
        if (!hit) return Response.error();
      }
    }
    return rangeFrom(hit, req);
  })());
});

/* precache everything in offline.json, reporting progress to the page */
let running = null;
self.addEventListener('message', e => {
  const d = e.data || {};
  if (d.type === 'download') { if (!running) running = download().finally(() => { running = null; prog = null; }); e.waitUntil(running); }
  if (d.type === 'status') e.waitUntil(status());
});
async function post(msg) { for (const cl of await self.clients.matchAll({ includeUncontrolled: true })) cl.postMessage(msg); }
async function list() {
  const r = await fetch(SCOPE + 'offline.json', { cache: 'no-store' });
  const j = await r.json(), h = {};
  /* h: each file's content fingerprint (tools/navstamp.py): a file saved with the same one is current and is not asked for again */
  for (const f in (j.h || {})) h[f === 'index.html' ? SCOPE : new URL(f, SCOPE).href] = j.h[f];
  return { v: j.v, files: j.files.map(f => new URL(f, SCOPE).href), h };
}
/* the saved copy for any page that asks: its version, how many of today's files are saved (n of N), or the running download's progress */
let prog = null;
async function status() {
  if (running && prog) return post({ type: 'progress', n: prog.n, N: prog.N });
  try {
    const c = await caches.open(CACHE); const done = await (await c.match(SCOPE + '__offline'))?.text();
    let n = 0, N = 0, v = null;
    try {
      const L = await list(), { files, h } = L; v = L.v;
      const m = await c.match(SCOPE + '__hashes'), got = m ? await m.json() : {};
      N = files.length + 1; for (const u of [SCOPE, ...files]) if (h[u] && got[u === SCOPE ? SCOPE : bare(u)] === h[u]) n++;
    } catch (err) {}
    await post({ type: 'status', done: done || null, n, N, v });
  } catch (err) { await post({ type: 'status', done: null }); }
}
async function download() {
  try {
    const c = await caches.open(CACHE);
    const { v, files, h } = await list();
    const all = [SCOPE, ...files];
    /* what is saved, by fingerprint (__hashes): an update fetches only new and changed files, and a download that was cut off (the
       app closed, or another app opened) picks up where it stopped instead of starting again */
    let got = {}; try { const m = await c.match(SCOPE + '__hashes'); if (m) got = await m.json(); } catch (err) {}
    const keep = () => c.put(SCOPE + '__hashes', new Response(JSON.stringify(got)));
    let n = 0, fail = 0, fresh = 0; const N = all.length;
    prog = { n, N }; await post({ type: 'progress', n, N });
    const q = all.slice();
    const worker = async () => {
      while (q.length) {
        const u = q.shift(), key = u === SCOPE ? SCOPE : bare(u), want = h[u];
        try {
          const old = await c.match(key);
          if (want && got[key] === want && old) {}   // saved and unchanged: nothing to fetch
          else {
            /* a file saved before fingerprints were kept is asked for with its ETag / Last-Modified; a 304 (unchanged) keeps the copy */
            const et = old && !got[key] && old.headers.get('ETag'), lm = old && !got[key] && old.headers.get('Last-Modified'), hd = {};
            if (et) hd['If-None-Match'] = et; else if (lm) hd['If-Modified-Since'] = lm;
            const r = await fetch(u, et || lm ? { cache: 'no-store', headers: hd } : { cache: 'reload' });
            if (r.status === 304 || r.ok) { if (r.ok) await c.put(key, r); if (want) { got[key] = want; if (++fresh % 25 === 0) await keep(); } }
            else fail++;
          }
        } catch (err) { fail++; }
        n++; prog = { n, N }; if (n % 4 === 0 || n === N) await post({ type: 'progress', n, N });
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    await keep();
    if (fail > N * 0.02) { await post({ type: 'error', fail, N }); return; }
    await c.put(SCOPE + '__offline', new Response(String(v)));
    await post({ type: 'done', v, fail });
  } catch (err) { await post({ type: 'error', msg: String(err) }); }
}
