/* Smart Home Pros: offline copy of the app picker only. Fast Pitch (pitch/) and Fast Recruit (recruit/) run their own offline helpers. */
const CACHE = 'shpc-243';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png?v=4', 'icon-512.png?v=4', 'apple-touch-icon.png?v=4', 'favicon-32.png?v=4', 'nav/shpnav.css', 'nav/shpnav.js', 'nav/ver.js',
  'pitch/assets/home2.webp', 'pitch/assets/vl/imagine.webp', 'pitch/assets/icon-192.png', 'recruit/a_470ace19f4f41e262a08af30291d0034.webp', 'recruit/icon.png', 'connect/bg.webp', 'connect/conveyour.jpg', 'connect/pulse_reps.jpg', 'connect/recruit_ho.jpg',
  'pitch/assets/fonts/VivintSans-Light.woff', 'pitch/assets/fonts/VivintSans-Regular.woff', 'pitch/assets/fonts/VivintSans-Medium.woff', 'pitch/assets/fonts/VivintSans-Bold.woff'];
/* announcements (index.html POSTS): the full picture and the small one */
['upgrade', 'drug', 'pulse', 'training', 'drop', 'fs-dth', 'fs-gm', 'race1', 'race2', 'race3', 'race4', 'race5', 'paddock', 'platinum', 'gold', 'silver', 'silver2',
 'smokeco', 'water', 'smartlock', 'appfeat', 'homeview', 'deter', 'comfort'].forEach(id => FILES.push('connect/ann/' + id + '.webp', 'connect/ann/c/' + id + '.webp'));
const ROOT = new URL('./', self.location).href;
/* SHP page extras: hero animation, More contacts (+ every vCard so Save to Contacts works offline) */
FILES.push('connect/shp-mark.png?v=3', 'connect/hero/hero.js?v=12', 'connect/contacts.js?v=9', 'connect/contacts.css?v=8', 'connect/forum.js?v=7', 'connect/forum.css?v=6', 'connect/doors.js?v=11', 'connect/doors.css?v=10', 'connect/rec.js?v=1', 'connect/rec.css?v=1', 'connect/rec-asr.js?v=1', 'connect/search.js?v=7', 'connect/search.json?v=1', 'dock.js', 'connect/whatsnew.js?v=73', 'connect/poc/shp-data.js?v=37', 'connect/poc/shp-poc.js?v=59', 'connect/poc/shp-poc.css?v=34');
["1stop", "account-arbitration", "account-creation", "add-payment", "amigo", "assets", "backends", "buyouts", "campus-recruiting", "citizens-one", "city-permitting", "claims-damages", "collections", "competitions-and-incentives", "customer-care", "customer-loyalty", "customer-support", "energy-commissions", "fortiva-retail-credit", "friends-and-family", "front-desk", "genie-bar", "housing", "hr", "insurance", "legal", "licensing", "manual-onboarding", "military-customers", "moves", "opportunities", "pay", "qrf-inbox", "retention", "sales-commissions", "sales-support", "screening", "service-desk", "sos", "special-accounts", "state-licensing", "strategic-business-development-sbd", "tax-help", "training", "travel", "vivint-gives-back", "vivint-sales-contacts"].forEach(f => FILES.push('connect/vcf/' + f + '.vcf'));
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('shpc-') && k !== CACHE) await caches.delete(k);   // only its own: the apps keep theirs
  await self.clients.claim();
})()));
let KEYS = null;
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url); u.search = ''; u.hash = '';
  if (!KEYS) KEYS = new Set(FILES.map(f => { const x = new URL(f, ROOT); x.search = ''; return x.href; }));   // compared without ?v=, like the request
  if (!KEYS.has(u.href)) return;   // everything else (the two apps) is left alone
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try { const r = await fetch(req, { cache: 'no-store' }); if (r && r.ok) c.put(u.href, r.clone()); return r; }
    catch (err) { return (await c.match(u.href, { ignoreSearch: true })) || (await c.match(ROOT)) || Response.error(); }
  })());
});
