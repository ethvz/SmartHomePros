/* Smart Home Pros: offline copy of the app picker only. Fast Pitch (pitch/) and Fast Recruit (recruit/) run their own offline helpers. */
const CACHE = 'shpc-280';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png?v=4', 'icon-512.png?v=4', 'apple-touch-icon.png?v=4', 'favicon-32.png?v=4', 'nav/shpnav.css', 'nav/shpnav.js', 'nav/ver.js',
  'pitch/assets/home2.webp', 'pitch/assets/vl/imagine.webp', 'pitch/assets/icon-192.png', 'recruit/a_470ace19f4f41e262a08af30291d0034.webp', 'recruit/icon.png', 'connect/bg.webp', 'connect/conveyour.jpg', 'connect/pulse_reps.jpg', 'connect/recruit_ho.jpg',
  'pitch/assets/fonts/VivintSans-Light.woff', 'pitch/assets/fonts/VivintSans-Regular.woff', 'pitch/assets/fonts/VivintSans-Medium.woff', 'pitch/assets/fonts/VivintSans-Bold.woff'];
/* announcements (index.html POSTS): the full picture and the small one */
['upgrade', 'drug', 'pulse', 'training', 'drop', 'fs-dth', 'fs-gm', 'race1', 'race2', 'race3', 'race4', 'race5', 'paddock', 'platinum', 'gold', 'silver', 'silver2',
 'smokeco', 'water', 'smartlock', 'appfeat', 'homeview', 'deter', 'comfort'].forEach(id => FILES.push('connect/ann/' + id + '.webp', 'connect/ann/c/' + id + '.webp'));
const ROOT = new URL('./', self.location).href;
/* SHP page extras: hero animation, More contacts (+ every vCard so Save to Contacts works offline) */
<<<<<<< HEAD
FILES.push('connect/shp-mark.png?v=3', 'connect/hero/hero.js?v=12', 'connect/contacts.js?v=10', 'connect/contacts.css?v=10', 'connect/forum.js?v=11', 'connect/forum.css?v=8', 'connect/push.js?v=3', 'connect/doors.js?v=17', 'connect/doors.css?v=12', 'connect/resources.js?v=6', 'connect/resources.css?v=4', 'connect/res/apps/amigo_cov.webp', 'connect/res/apps/amigo_ic.webp', 'connect/res/apps/clerkchat_cov.webp', 'connect/res/apps/clerkchat_ic.webp', 'connect/res/apps/nfs_cov.webp', 'connect/res/apps/nfs_ic.webp', 'connect/res/apps/outlook_cov.webp', 'connect/res/apps/outlook_ic.webp', 'connect/res/apps/pipeline_cov.webp', 'connect/res/apps/pipeline_ic.webp', 'connect/res/apps/streetgenie_cov.webp', 'connect/res/apps/streetgenie_ic.webp', 'connect/res/apps/successfactors_cov.webp', 'connect/res/apps/successfactors_ic.webp', 'connect/res/apps/teams_cov.webp', 'connect/res/apps/teams_ic.webp', 'connect/res/apps/tiled_cov.webp', 'connect/res/apps/tiled_ic.webp', 'connect/res/apps/vivintapp_cov.webp', 'connect/res/apps/vivintapp_ic.webp', 'connect/search.js?v=8', 'connect/search.json?v=1', 'dock.js', 'connect/whatsnew.js?v=84', 'connect/poc/shp-data.js?v=59', 'connect/poc/shp-poc.js?v=81', 'connect/poc/shp-poc.css?v=44');
=======
FILES.push('connect/shp-mark.png?v=3', 'connect/hero/hero.js?v=12', 'connect/contacts.js?v=10', 'connect/contacts.css?v=11', 'connect/forum.js?v=11', 'connect/forum.css?v=9', 'connect/push.js?v=3', 'connect/doors.js?v=17', 'connect/doors.css?v=12', 'connect/resources.js?v=6', 'connect/resources.css?v=4', 'connect/res/apps/amigo_cov.webp', 'connect/res/apps/amigo_ic.webp', 'connect/res/apps/clerkchat_cov.webp', 'connect/res/apps/clerkchat_ic.webp', 'connect/res/apps/nfs_cov.webp', 'connect/res/apps/nfs_ic.webp', 'connect/res/apps/outlook_cov.webp', 'connect/res/apps/outlook_ic.webp', 'connect/res/apps/pipeline_cov.webp', 'connect/res/apps/pipeline_ic.webp', 'connect/res/apps/streetgenie_cov.webp', 'connect/res/apps/streetgenie_ic.webp', 'connect/res/apps/successfactors_cov.webp', 'connect/res/apps/successfactors_ic.webp', 'connect/res/apps/teams_cov.webp', 'connect/res/apps/teams_ic.webp', 'connect/res/apps/tiled_cov.webp', 'connect/res/apps/tiled_ic.webp', 'connect/res/apps/vivintapp_cov.webp', 'connect/res/apps/vivintapp_ic.webp', 'connect/search.js?v=8', 'connect/search.json?v=1', 'dock.js', 'connect/whatsnew.js?v=84', 'connect/poc/shp-data.js?v=58', 'connect/poc/shp-poc.js?v=79', 'connect/poc/shp-poc.css?v=44');
>>>>>>> origin/main
["1stop", "account-arbitration", "account-creation", "add-payment", "amigo", "assets", "backends", "buyouts", "campus-recruiting", "citizens-one", "city-permitting", "claims-damages", "collections", "competitions-and-incentives", "customer-care", "customer-loyalty", "customer-support", "energy-commissions", "fortiva-retail-credit", "friends-and-family", "front-desk", "genie-bar", "housing", "hr", "insurance", "legal", "licensing", "manual-onboarding", "military-customers", "moves", "opportunities", "pay", "qrf-inbox", "retention", "sales-commissions", "sales-support", "screening", "service-desk", "sos", "special-accounts", "state-licensing", "strategic-business-development-sbd", "tax-help", "training", "travel", "vivint-gives-back", "vivint-sales-contacts"].forEach(f => FILES.push('connect/vcf/' + f + '.vcf'));
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('shpc-') && k !== CACHE) await caches.delete(k);   // only its own: the apps keep theirs
  await self.clients.claim();
})()));
let KEYS = null;
/* announcement photos (Supabase ann-files): every file has a new name and is never overwritten, so each phone downloads it once and keeps
   it (Dec 2026: re-downloading them on every open went over Supabase's download limit). Its own cache, kept across app updates; the
   newest 80 are kept. */
const ANN = /\/storage\/v1\/object\/public\/ann-files\/.+\.(jpe?g|png|webp|gif|heic)$/i, ANNC = 'shp-ann-1';
async function annPhoto(req, key) {
  const c = await caches.open(ANNC), hit = await c.match(key);
  if (hit) return hit;
  try {
    const r = await fetch(key, { mode: 'cors', credentials: 'omit' });
    if (r && r.ok) { await c.put(key, r.clone()); c.keys().then(ks => { for (const k of ks.slice(0, Math.max(0, ks.length - 80))) c.delete(k); }).catch(() => {}); }
    return r;
  } catch (err) { return fetch(req); }
}
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url); u.search = ''; u.hash = '';
  if (!KEYS) KEYS = new Set(FILES.map(f => { const x = new URL(f, ROOT); x.search = ''; return x.href; }));   // compared without ?v=, like the request
  if (ANN.test(u.href)) { e.respondWith(annPhoto(req, u.href)); return; }
  if (!KEYS.has(u.href)) return;   // everything else (the two apps) is left alone
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try { const r = await fetch(req, { cache: 'no-store' }); if (r && r.ok) c.put(u.href, r.clone()); return r; }
    catch (err) { return (await c.match(u.href, { ignoreSearch: true })) || (await c.match(ROOT)) || Response.error(); }
  })());
});
/* push notifications (connect/push.js, sent by supabase/functions/shp-push): show it, and a tap opens the Forum post it is about
   (the 7 AM What's new summary: its entry's place, or Notifications > What's new; new feedback, owners: Settings > Feedback for the
   form, Notifications > Feedback for a page comment).
   iOS needs every push to show a notification, so one always shows. */
self.addEventListener('push', e => {
  let m = {}; try { m = e.data ? e.data.json() : {}; } catch (x) { m = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(m.title || 'Smart Home Pros', { body: m.body || '', tag: m.tag || undefined, icon: 'icon-192.png?v=4', data: { post: +m.post || 0, kind: m.kind || '', go: m.go || '' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const d = e.notification.data || {}, q = d.kind === 'wn' || d.kind === 'fb' ? '&wngo=' + encodeURIComponent(d.go || (d.kind === 'fb' ? 'shp:feedback' : 'shp:wn')) : d.kind === 'report' ? '&fgo=reports' : d.post ? '&fpost=' + d.post : d.kind === 'test' ? '' : '&pg=forum';
  const url = new URL('index.html?pick' + q, ROOT).href;
  e.waitUntil((async () => {
    const ws = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(w => w.frameType !== 'nested' && w.url.startsWith(ROOT));
    /* the Dashboard already open: bring it up and open the post there */
    const rp = new URL(ROOT).pathname, home = ws.find(w => { const u = new URL(w.url); return (u.pathname === rp || u.pathname === rp + 'index.html') && !/[?&](embed|peek)\b/.test(u.search); });
    if (home) { try { await home.focus(); } catch (x) {} home.postMessage({ shp: 'push', post: d.post || 0, kind: d.kind || '', go: d.go || '' }); return; }
    /* an app open (Fast Pitch, Fast Recruit): over to the Dashboard with the post open */
    for (const w of ws) { try { const f = await w.focus(); if (f && f.navigate && await f.navigate(url)) return; } catch (x) {} }
    if (self.clients.openWindow) await self.clients.openWindow(url);
  })());
});
