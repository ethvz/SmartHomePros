// Fast Recruit > Products pop-up data, copied from Fast Pitch's product pages (Overview + Highlights).
// Run after Fast Pitch's product page words, pictures or feature lists change:  node tools/frprod.mjs
// Reads pitch/index.html, writes recruit/frprod.json (Ethan 2026-12-18: a copy inside Fast Recruit, not a window onto Pitch).
import fs from 'fs';
const src = fs.readFileSync(new URL('../pitch/index.html', import.meta.url), 'utf8');
/* the literal that starts right after `marker` (an object or array), evaluated on its own */
function lit(marker, from = 0) {
  const at = src.indexOf(marker, from); if (at < 0) throw new Error('not found: ' + marker);
  let i = at + marker.length; while (src[i] !== '{' && src[i] !== '[') i++;
  const open = src[i], close = open === '{' ? '}' : ']'; let d = 0, q = null, j = i;
  for (; j < src.length; j++) { const c = src[j];
    if (q) { if (c === '\\') { j++; continue; } if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === open) d++; else if (c === close && --d === 0) break; }
  return Function('"use strict";return (' + src.slice(i, j + 1) + ')')();
}
const LI = lit('const LI='), IP = lit('const IP=');
src.replace(/\nLI\.(\w+)='([^']*)';/g, (_, k, v) => { LI[k] = v; });
for (let at = 0; (at = src.indexOf('Object.assign(IP,', at)) >= 0; at++) Object.assign(IP, lit('Object.assign(IP,', at));
src.replace(/\nIP\.(\w+)='([^']*)';/g, (_, k, v) => { IP[k] = v; });
const LHERO = lit('const LHERO='); LHERO.fire = ['firefighter', 'Already have<br>hardwired detectors?', 'The Smoke/CO Monitor listens for them and gets Vivint’s 24/7 monitoring on the line.'];
const CNAME = lit('const CNAME='), APPF = lit('const APPF=');
const OCM = lit('{ const M=', src.indexOf('Outdoor Camera Highlights: one list'));
const DBM = lit('{ const M=', src.indexOf('[icon, label, headline, line, product image idx (fv)') - 20);
const ICM = lit('window.ICM=(()=>{ const M=');
const THF = lit('const THF=');
const P = '../pitch/assets/', icons = {}, ic = (lib, k) => { const key = (lib === LI ? 'l_' : 'i_') + k; if (lib[k] == null) throw new Error('icon ' + key); icons[key] = lib[k]; return key; };
const items = {};
const hero = (k, o) => { items[k] = Object.assign({ n: CNAME[k] }, o); };
for (const [k, [ph, h, p]] of Object.entries(LHERO)) hero(k, { h, p, img: `${P}ph/${ph}.webp?v=${ph === 'firefighter' ? 131 : 87}` });
hero('ocp', { h: 'Our most advanced<br>outdoor camera yet.', p: '4K clarity. Smart Deter. Built to stop crime before it starts.', prod: `${P}och/c0.webp?v=87` });
hero('ocspot', { h: 'Our most advanced<br>outdoor camera yet.', p: 'With Spotlight Pro: lights up and follows anyone who shouldn’t be there.', prod: `${P}och/s0.webp?v=87` });
hero('dbcp', { h: 'Rain or shine.<br>Day or night.', p: 'Built for every season, so your porch is protected in any weather, any time.', vid: `${P}db/seasons.mp4?v=62`, img: `${P}db/seasons.jpg?v=62` });
hero('icp', { h: 'Be home.<br>From anywhere.', p: 'Check in, talk to the kids, and see what’s happening, all from your phone.', vid: `${P}p/ic_hero.mp4?v=63`, img: `${P}p/ic_hero_v.jpg?v=63` });
hero('shp2', { h: 'Your home’s<br>command center.', p: 'Security, cameras, locks and climate. One always-on screen.', vid: `${P}hb/hero.mp4?v=73`, img: `${P}hb/hero_v.jpg?v=73`, fit: 'w' });   /* (a wide clip: upright cards show it whole, as Pitch does) */
hero('window', { h: 'Every door<br>and window<br>protected.', p: 'Surface mount or recessed, so it disappears into the frame.', img: `${P}ph/dws_surf.webp?v=1` });
hero('therm', { h: 'Smart &amp;<br>comfortable.', p: 'The thermostat that works with your whole system to keep you comfortable and save you money.', img: `${P}ph/therm2.webp?v=209`, pos: '50% 40%' });
hero('app', { h: 'One smart system.<br>One smart app.', p: 'Rated 4.6 on the App Store and 4.3 on Google Play, with over 1 million downloads.', prod: `${P}p/apphv_day.webp?v=1` });
/* Highlights: [icon, label, headline, line, picture, [app clip, its poster, 'l' = sideways, 'q' = a short upright clip (the phone fades out
   below it), 'h' = Smart Hub screen (no phone)] | null, where the picture goes: [left, top, width, height] from the phone's corner in phone
   widths (Pitch's own, measured by tools/frplace.py), 'b' = the photo fills the whole side, a number = alone in
   the middle at that share of the room (Pitch gives it that much), or null = alone and as large as fits] */
const PLACE = JSON.parse(fs.readFileSync(new URL('./frplace.json', import.meta.url), 'utf8')), BLEED = /\/(ocm\/rain|icm\/life|th\/life_half)\./, ALONE = [[/\/th\/l45\./, 0.77], [/\/dbr\/speaker\./, 0.85]];
const place = k => { const f = items[k].hl.f; if (PLACE[k] && PLACE[k].length !== f.length) throw new Error(k + ': Highlights changed in Pitch, run tools/frplace.py');
  f.forEach((r, i) => { const v = PLACE[k] && PLACE[k][i]; if (r[5] && r[5][2] !== 'h' && !v) throw new Error(`${k} ${r[1]}: no place measured, run tools/frplace.py`); r[6] = r[5] ? v : BLEED.test(r[4]) ? 'b' : (ALONE.find(([x]) => x.test(r[4])) || [0, null])[1]; }); };
/* a picture's size from its file header (WebP or JPEG), so a sideways clip gets a sideways phone, as in Pitch */
function dims(u) {
  const b = fs.readFileSync(new URL('../recruit/' + u.split('?')[0], import.meta.url));
  if (b.toString('ascii', 0, 4) === 'RIFF') { const t = b.toString('ascii', 12, 16);
    if (t === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (t === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (t === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; } }
  for (let i = 2; i < b.length;) { const m = b[i + 1], len = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + len; }
  throw new Error('size? ' + u);
}
const cl = (b, v, po) => { const c = [`${b}.mp4?v=${v}`, po || `${b}_s.webp?v=${v}`]; const [w, h] = dims(c[1]); return w > h ? [...c, 'l'] : h / w < 1.6 ? [...c, 'q'] : c; };   /* [clip, its first-frame picture, 'l' when sideways] */
const clipOc = c => c == null ? null : cl(`${P}oc/ph${c === 1 ? '1u' : c}`, 65);
items.ocp.hl = { t: 'list', f: OCM.map(([i, t, h, p, im, c]) => [ic(LI, i[0]), t, h, p, `${P}${im}.webp?v=4`, clipOc(c)]) };
items.ocspot.hl = items.ocp.hl;
items.dbcp.hl = { t: 'list', f: DBM.map(([i, t, h, p, fv, c]) => [ic(LI, i[0]), t, h, p, `${P}dbr/${fv == null ? 'red34' : fv}.webp?v=277`,
  c == null || c === 'chimes' ? null : c === 'hub' ? [...cl(`${P}hb/m4`, 61, `${P}hb/m4p.jpg?v=60`).slice(0, 2), 'h'] : cl(`${P}db/ph${c}`, 62)]) };
items.icp.hl = { t: 'list', f: ICM.map(([i, t, h, p, im, c]) => [ic(LI, i[0]), t, h, p, `${P}${im}.webp?v=4`, c == null ? null : cl(`${P}p/icph${c}`, 65)]) };
const THP = { duo: 'duo2', save: 'life_half', simple: 'l45', ciq: 'l45', sys: 'sys_end', a_ctrl2: 'ctrl2', a_stay: 'stay', a_zone2: 'zone2', smoke: 'smoke2', only: 'only2' };
items.therm.hl = { t: 'list', f: THF.map(([i, t, h, p, k]) => [ic(IP, i), t, h, p, `${P}th/${THP[k]}.webp?v=211`, null]) };
for (const k of ['ocp', 'dbcp', 'icp', 'therm']) place(k);
/* Smart Lock and Vivint App: Pitch's own section pictures (1376 x 964), the feature buttons at the same spots */
items.lock.pos = '80% 50%'; items.lock.up = 1;   /* (upright cards crop the photo's sides: keep the lock, on its right, whole) */
items.lock.hl = { t: 'stage', img: [0, 1, 2, 3, 4].map(i => `${P}p/l${i}.webp?v=176`), hot: [368, 528, 688, 848, 1006].map(x => [x - 70, 795, 140, 146]),
  lab: ['One Touch Lock and Arm', 'Unlock to Disarm', 'Remote Control', 'SmartActions', 'Colors'], ic: ['touch', 'lock', 'remote', 'calendar', 'palette'].map(k => ic(LI, k)),
  crop: [[80, 190, 1260, 605], [80, 190, 1260, 605], [170, 110, 950, 685], [480, 55, 405, 735], [60, 215, 1255, 470]] };   /* crop: the part of each picture without its drawn buttons (upright phones show that part big, with real buttons under it) */
items.app.hl = { t: 'stage', img: APPF.map((_, i) => `${P}p/app_${i}.webp?v=176`), hot: APPF.map((_, i) => [860 + (i % 3) * 160 - 70, 258 + Math.floor(i / 3) * 163 - 70, 140, 140]), lab: APPF,
  ic: ['person', 'film', 'sparkle', 'moon', 'house', 'search', 'palette', 'energy', 'touch', 'shieldok', 'sliders', 'clips'].map(k => ic(LI, k)), crop: APPF.map(() => [196, 26, 474, 916]),
  note: APPF.map((_, i) => i < 3 ? 'Requires Playback & Premium Video' : i === 5 ? 'Coming soon' : '') };
/* Smart Hub: the What's New & Improved pictures (stills, no emulator) */
const TH = [['wn0', 'Live Video & Two-Way Talk'], ['wn1', 'Weather Forecasts'], ['wn2', 'Customizable Always-on Touchscreen Display'], ['wn3', 'Photo Frame']];
const FT = [['Always-Ready Command Center', 'Control, monitor, and get help from one place.'], ['Security Sensor Alerts', 'Audible notifications for opened doors and windows'], ['Install Anywhere', 'Wall or tabletop mount'], ['Most Powerful Security Panel', 'Up to a 4x faster CPU'], ['Always Connected', 'Cellular and battery backup'], ['Quick Emergency Assistance', 'Connect with 24/7 monitoring support.'], ['Future-Proof', 'Keeps getting new features through software updates']];
items.shp2.hl = { t: 'grid', h: 'What’s New &amp; Improved', pics: TH.map(([k, t]) => [`${P}hb/${k}.webp?v=60`, t]), pts: FT.map(([t, d], i) => [`${P}hb/wi${i}.png?v=60`, t, d]) };
const order = ['ocp', 'dbcp', 'icp', 'ocspot', 'motion', 'glass', 'window', 'shp2', 'lock', 'garage', 'water', 'smokeco', 'fire', 'keypad', 'app', 'therm', 'plug', 'pendant', 'fob', 'chime'];
for (const k of order) if (!items[k]) throw new Error('missing ' + k);
fs.writeFileSync(new URL('../recruit/frprod.json', import.meta.url), JSON.stringify({ icons, items }) + '\n');
console.log('recruit/frprod.json:', order.length, 'products,', Object.keys(icons).length, 'icons');
