/* PreView: the 3D Home's AR mode (admins and up for now). Fast Pitch's Tiles | 3D Home | PreView menu turns it on
   (postMessage {fpTourCtl:'pv', on, k}). The house stops drawing and the iPad's rear camera fills the screen; the product carousel stays
   where it is and a tap on a product puts it in the camera view at its real size, drawn by its own small three.js renderer over the video.
   Drag moves it, pinch brings it closer or farther, two fingers twist it. With motion access it stays pinned where it was put while the
   iPad turns (rotation only: Safari has no wall tracking for web pages). "Place on wall" opens Apple's AR Quick Look, which tracks the wall
   (files: ../ar/<k>.usdz from tools/ar/export.py). Without a camera (a Mac, or camera access refused) it shows the product on a dark
   backdrop and says how to turn the camera on. */
const T = window.__tour, THREE = T.THREE;
const AR_OK = (() => { try { return document.createElement('a').relList.supports('ar'); } catch (e) { return false; } })();
let AR_HAVE = {}; fetch('../ar/ar.json', { cache: 'no-cache' }).then(r => r.json()).then(j => { AR_HAVE = j; paintUI(); }).catch(() => {});

const st = document.createElement('style');
st.textContent = `
#pv{position:fixed;inset:0;z-index:2;display:none;background:radial-gradient(120% 90% at 50% 40%,#1d2526,#060808)}
body.pv #pv{display:block}
body.pv > *:not(#pv):not(#rail):not(script):not(style){visibility:hidden!important;pointer-events:none!important}
#pvV{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .4s}
#pv.live #pvV{opacity:1}
#pvC{position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block}
#pvBar{position:absolute;left:50%;bottom:calc(var(--fb,0px) + 14px);transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:6px;border-radius:999px;
  background:rgba(20,22,24,.78);-webkit-backdrop-filter:blur(18px) saturate(1.4);backdrop-filter:blur(18px) saturate(1.4);box-shadow:0 14px 34px rgba(0,0,0,.4);white-space:nowrap}
#pvBar b{padding:0 10px 0 14px;font-size:15px;font-weight:700}
#pvBar button{height:40px;display:inline-flex;align-items:center;gap:7px;padding:0 15px 0 11px;border:0;border-radius:20px;background:rgba(255,255,255,.1);color:#fff;font:700 13.5px/1 inherit;font-family:inherit;cursor:pointer;transition:transform 120ms,background 150ms}
#pvBar button:active{transform:scale(.95)}
#pvBar button svg{width:19px;height:19px;flex:none}
#pvBar #pvWall{background:rgba(5,229,175,.16)} #pvBar #pvWall svg{color:rgb(5,229,175)}
#pvBar #pvWall[hidden]{display:none}
#pvBar #pvReset{width:40px;padding:0;justify-content:center}
#pvTip{position:absolute;left:50%;top:calc(var(--ft,0px) + 24px);transform:translateX(-50%);padding:10px 16px;border-radius:999px;background:rgba(20,22,24,.7);
  -webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);font-size:14px;font-weight:600;color:rgba(255,255,255,.88);white-space:nowrap;transition:opacity .4s;pointer-events:none}
#pvTip.gone{opacity:0}
#pvMsg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);max-width:min(420px,80vw);text-align:center;padding:18px 22px;border-radius:20px;background:rgba(20,22,24,.8);
  font-size:15px;line-height:1.35;display:none}
#pvMsg b{display:block;font-size:18px;margin-bottom:4px}
#pvMsg button{margin-top:12px;height:40px;padding:0 18px;border:0;border-radius:20px;background:rgb(5,229,175);color:#062a20;font:700 14px/1 inherit;font-family:inherit}
#pv.msg #pvMsg{display:block}
html.rl body.pv #pvBar{left:calc(50% + var(--railW,0px)/2)}
@media (max-width:520px){ #pvBar b{display:none} #pvBar button span{display:none} #pvBar button{width:40px;padding:0;justify-content:center} #pvTip{font-size:12.5px} }
`;
document.head.appendChild(st);
const root = document.createElement('div'); root.id = 'pv';
root.innerHTML = `<video id="pvV" playsinline muted autoplay></video><canvas id="pvC"></canvas><div id="pvTip">One finger turns · Two fingers move · Pinch to zoom</div>
<div id="pvMsg"><b>Show it on the house</b><span>Allow the camera for Fast Pitch, then point the iPad at the home.</span><br><button id="pvTry">Turn on camera</button></div>
<div id="pvBar"><b id="pvName"></b>
 <button id="pvWall" aria-label="Place it on the wall (AR)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M12 7.5l4 2.3v4.4l-4 2.3-4-2.3V9.8z"/><path d="M8 9.8l4 2.3 4-2.3M12 12.1v4.4"/></svg><span>See it on a wall</span></button>
 <button id="pvReset" aria-label="Put it back in the middle"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/></svg></button></div>`;
document.body.appendChild(root);
const $ = s => root.querySelector(s), video = $('#pvV'), cv = $('#pvC');

/* ---------- three.js: its own small renderer with a see-through background ---------- */
const R = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, powerPreference: 'high-performance' });
R.setClearColor(0x000000, 0); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(55, 1, .01, 200);
scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3f44, 1.4));
const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-1, 1.4, 1.2); scene.add(key);
const fill = new THREE.DirectionalLight(0xdfe8ff, .8); fill.position.set(1.2, .2, .8); scene.add(fill);
try { if (T.scene && T.scene.environment) { scene.environment = T.scene.environment; scene.environmentIntensity = .7; } } catch (e) {}
cam.add(key, fill); scene.add(cam);   // the lights follow the iPad, like a photographer's light

/* where the product is: a direction from the iPad (yaw / pitch), how far, and its own turn */
const P = { k: null, model: null, yaw: 0, pitch: 0, dist: 1.2, turn: 0, tilt: 0 };
const holder = new THREE.Group(); scene.add(holder);
const cache = new Map();
function build(k) { if (cache.has(k)) return cache.get(k); let m = null; try { m = T.MODELS[k](); } catch (e) { console.warn('pv', k, e); return null; }
  const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3());
  const g = new THREE.Group(); m.position.sub(c); g.add(m); g.userData.h = Math.max(...box.getSize(new THREE.Vector3()).toArray()); cache.set(k, g); return g; }
function place() { if (!P.model) return; const d = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(P.pitch, P.yaw, 0, 'YXZ'));
  holder.position.copy(d.multiplyScalar(P.dist)); holder.lookAt(0, 0, 0); holder.rotateY(P.turn); holder.rotateX(P.tilt); }
/* put it straight ahead of where the iPad points, big enough to see (about a third of the screen tall) */
function centre() { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
  P.yaw = Math.atan2(-f.x, -f.z); P.pitch = Math.asin(Math.max(-1, Math.min(1, f.y))); P.turn = 0; P.tilt = 0;
  const h = P.model ? P.model.userData.h : .15; P.dist = Math.min(6, Math.max(.25, h / (2 * Math.tan(cam.fov * Math.PI / 360) * .34))); place(); }
function pick(k) {
  const g = build(k); if (!g) return; if (P.model) holder.remove(P.model); P.k = k; P.model = g; holder.add(g); centre(); paintUI();
  for (const b of document.querySelectorAll('#railIn .pi')) b.setAttribute('aria-current', String(b.dataset.k === k));
  const c = document.querySelector(`#railIn .pi[data-k="${k}"]`); if (c && c.parentElement) { const r = c.closest('#railIn'); if (r) { const rr = r.getBoundingClientRect(), cr = c.getBoundingClientRect();
    r.scrollBy({ left: (cr.left + cr.width / 2) - (rr.left + rr.width / 2), top: (cr.top + cr.height / 2) - (rr.top + rr.height / 2), behavior: 'smooth' }); } }
}
function paintUI() { const n = document.querySelector(`#railIn .pi[data-k="${P.k}"]`); $('#pvName').textContent = n ? n.textContent.trim() : '';
  const a = AR_HAVE[P.k], w = !a || a.mount === 'wall'; $('#pvWall').hidden = !(AR_OK && a);
  $('#pvWall span').textContent = w ? 'See it on a wall' : 'See it on the floor'; $('#pvWall').setAttribute('aria-label', w ? 'See it on a wall with AR' : 'See it on the floor or a table with AR');
  $('#pvTip').textContent = AR_OK ? (w ? 'Tap a product, then point the iPad at a wall' : 'Tap a product, then point the iPad at the floor or a table') : 'One finger turns · Two fingers move · Pinch to zoom'; }

/* ---------- the camera ---------- */
let stream = null, want = false;
function camOn() {
  if (stream || !want) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { root.classList.add('msg'); return; }
  navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } })
    .then(s => { if (!want) { s.getTracks().forEach(t => t.stop()); return; } stream = s; video.srcObject = s; video.play().catch(() => {}); root.classList.add('live'); root.classList.remove('msg'); fit(); })
    .catch(() => root.classList.add('msg'));
}
function camOff() { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; root.classList.remove('live'); }
$('#pvTry').addEventListener('click', () => { root.classList.remove('msg'); camOn(); motionAsk(); });
video.addEventListener('loadedmetadata', fit);

/* the virtual camera matches the real one: the back camera sees about 64° across its 4:3 picture, and the video is cropped to fill */
function fit() {
  const W = innerWidth, H = innerHeight; R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.setSize(W, H, false);
  const vw = video.videoWidth || 4, vh = video.videoHeight || 3, hf = 64 * Math.PI / 180;
  const vfovV = 2 * Math.atan(Math.tan(hf / 2) * vh / vw), s = Math.max(W / vw, H / vh), seen = H / (vh * s);
  cam.fov = 2 * Math.atan(Math.tan(vfovV / 2) * seen) * 180 / Math.PI; cam.aspect = W / H; cam.updateProjectionMatrix(); place();
}
addEventListener('resize', () => { if (on) { fit(); barPlace(); } });
/* the name bar sits just above the carousel when it runs along the bottom (upright), at the bottom when it stands down the side */
function barPlace() { const r = document.getElementById('rail'), b = $('#pvBar'); b.style.bottom = '';
  if (!r || document.documentElement.classList.contains('rl')) return; const t = r.querySelector('#railIn') || r, rr = t.getBoundingClientRect();
  if (rr.height) b.style.bottom = Math.round(innerHeight - rr.top + 12) + 'px'; }

/* ---------- the iPad's motion: the product stays where it was put while the iPad turns ---------- */
let ori = null, motion = false;
const zee = new THREE.Vector3(0, 0, 1), eu = new THREE.Euler(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(-Math.sqrt(.5), 0, 0, Math.sqrt(.5));
const onOri = e => { if (e.alpha == null) return; ori = e; if (!motion) { motion = true; aim(); centre(); } };
function motionAsk() { const D = window.DeviceOrientationEvent; if (!D) return;
  if (typeof D.requestPermission === 'function') D.requestPermission().then(r => { if (r === 'granted') addEventListener('deviceorientation', onOri); }).catch(() => {});
  else addEventListener('deviceorientation', onOri); }
function aim() { if (!ori) return; const d = Math.PI / 180, so = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * d;
  eu.set(ori.beta * d, ori.alpha * d, -ori.gamma * d, 'YXZ'); cam.quaternion.setFromEuler(eu); cam.quaternion.multiply(q1); cam.quaternion.multiply(q0.setFromAxisAngle(zee, -so)); }

/* ---------- touch: drag moves, pinch nears / fars, twist turns ---------- */
const pts = new Map(); let g0 = null;
/* one finger turns the product (sideways spins it, up and down tips it), two fingers move it, pinching zooms it nearer or farther */
const gest = () => { const a = [...pts.values()]; if (a.length < 2) return null; const [p, q] = a; return { d: Math.hypot(q.x - p.x, q.y - p.y), x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; };
cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch (_) {} pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); g0 = gest(); if (!motion && ori === null) motionAsk(); tip(false); });
cv.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p || !P.model) return;
  if (pts.size === 1) { const r = 2.6 / Math.min(innerWidth, innerHeight); P.turn += (e.clientX - p.x) * r; P.tilt = Math.max(-1.3, Math.min(1.3, P.tilt + (e.clientY - p.y) * r)); }
  p.x = e.clientX; p.y = e.clientY;
  if (pts.size >= 2) { const g = gest(); if (g && g0) { const k = cam.fov * Math.PI / 180 / innerHeight;
    P.yaw -= (g.x - g0.x) * k; P.pitch = Math.max(-1.4, Math.min(1.4, P.pitch - (g.y - g0.y) * k));
    P.dist = Math.min(8, Math.max(.15, P.dist * g0.d / Math.max(10, g.d))); g0 = g; } }
  place(); });
const up = e => { pts.delete(e.pointerId); g0 = gest(); };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
$('#pvReset').addEventListener('click', () => { aim(); centre(); });
let tipT = 0; function tip(show) { const t = $('#pvTip'); clearTimeout(tipT); t.classList.toggle('gone', !show); if (show) tipT = setTimeout(() => t.classList.add('gone'), 5000); }

/* Place on wall: AR Quick Look, opened from a link made in the top window (as <model-viewer> does) */
/* the camera is let go first: Apple's viewer needs it, and opened while this page holds it, it only shows the object on white
   (its AR switch greyed out). The page's camera comes back when the rep returns. Wall products look for a wall, the others for the
   floor or a table (the anchoring in each .usdz, tools/ar/export.py), and Apple sizes and angles them to that surface. */
let arOut = 0;
function arOpen(k) { if (!AR_OK || !AR_HAVE[k]) return false; camOff(); arOut = Date.now(); let d = document; try { if (top.document) d = top.document; } catch (_) {}
  const l = d.createElement('a'); l.setAttribute('rel', 'ar'); l.href = new URL('../ar/' + k + '.usdz?v=' + AR_HAVE[k].kb + '#allowsContentScaling=0', location.href).href;
  l.appendChild(d.createElement('img')); l.style.display = 'none'; d.body.appendChild(l); l.click(); setTimeout(() => l.remove(), 4000); return true; }
$('#pvWall').addEventListener('click', () => arOpen(P.k));
const arBack = () => { if (!arOut || Date.now() - arOut < 700) return; arOut = 0; if (on && !hidden && !document.hidden) camOn(); };
addEventListener('focus', arBack); addEventListener('pageshow', arBack); document.addEventListener('visibilitychange', () => { if (!document.hidden) arBack(); });
addEventListener('pointerdown', arBack, true);
/* (a camera that is off with nothing pending comes back after a few seconds too: Quick Look does not always blur the page) */
setInterval(() => { if (arOut && Date.now() - arOut > 2500 && document.hasFocus()) arBack(); }, 1500);

/* ---------- on / off ---------- */
let on = false, raf = 0, hidden = false;
function loop() { raf = 0; if (!on || hidden) return; if (motion) aim(); R.render(scene, cam); raf = requestAnimationFrame(loop); }
function setOn(v, k) {
  if (v) { const pk = k || P.k || (T.state && T.state.focus && T.state.focus.k) || 'dbcp';
    if (!on) { on = true; window.__pvOn = true; window.__paused = true; document.body.classList.add('pv'); want = true; fit(); camOn(); tip(true); }
    pick(pk); barPlace(); setTimeout(barPlace, 400); if (!raf) raf = requestAnimationFrame(loop); }
  else if (on) { on = false; window.__pvOn = false; want = false; camOff(); document.body.classList.remove('pv'); cancelAnimationFrame(raf); raf = 0;
    for (const b of document.querySelectorAll('#railIn .pi')) b.setAttribute('aria-current', String(!!(T.state && T.state.focus && T.state.focus.k === b.dataset.k)));
    if (window.__resume) window.__resume(); else window.__paused = false; }
}
/* in PreView a tap on the carousel puts that product in the camera view (instead of flying the house to it) */
document.getElementById('railIn').addEventListener('click', e => { if (!on) return; const c = e.target.closest('.pi'); if (!c) return; e.stopPropagation(); e.preventDefault(); pick(c.dataset.k); arOpen(c.dataset.k); }, true);
addEventListener('message', e => { const d = e.data; if (!d || !d.fpTourCtl) return;
  if (d.fpTourCtl === 'pv') setOn(!!d.on, d.k);
  /* Fast Pitch pauses the house when it is off screen: the camera goes off too, and comes back with it */
  else if (d.fpTourCtl === 'pause') { hidden = true; if (on) camOff(); }
  else if (d.fpTourCtl === 'resume') { hidden = false; if (on) { window.__paused = true; camOn(); if (!raf) raf = requestAnimationFrame(loop); } } });
document.addEventListener('visibilitychange', () => { if (!on) return; if (document.hidden) camOff(); else if (!hidden) camOn(); });
T.pv = { setOn, pick, get state() { return { on, k: P.k, live: !!stream, motion, fov: cam.fov, P: { ...P, model: !!P.model } }; } };
if (window.parent !== window) parent.postMessage({ fpTour: 'pvReady' }, '*');
