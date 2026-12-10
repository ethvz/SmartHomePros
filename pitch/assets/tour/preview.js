/* PreView: the 3D Home's AR mode (admins and up for now). Fast Pitch's Tiles | 3D Home | PreView menu turns it on
   (postMessage {fpTourCtl:'pv', on, k}). The house stops drawing; the product carousel stays where it is on every screen, and an
   Object | AR switch sits at the top (AR first).
   - Object: the product alone on a dark backdrop.
   - AR: the iPad's rear camera fills the screen and the product is drawn into it by its own small three.js renderer. The iPad's motion
     sensors keep it pinned in the room while the iPad moves, upright to gravity: wall products stand on a wall in front of the iPad,
     facing it; the others sit on the floor where the middle of the screen meets it (the iPad is taken to be held about 1.3 m up).
     Safari gives web pages no surface tracking, so the wall's distance is set by pinching.
   The same touches in both: one finger turns the product (sideways spins it, up and down tips it), two fingers move it, pinch zooms
   it nearer or farther. Without a camera (a Mac, or camera access refused) AR says how to turn the camera on. */
const T = window.__tour, THREE = T.THREE;
let MOUNT = {}; fetch('../ar/ar.json', { cache: 'no-cache' }).then(r => r.json()).then(j => { for (const k in j) MOUNT[k] = j[k].mount; }).catch(() => {});
const FLOOR = new Set(['icp', 'ysign', 'water', 'fob', 'app']);   // (until ar.json arrives)
const isWall = k => (MOUNT[k] || (FLOOR.has(k) ? 'floor' : 'wall')) === 'wall';
const EYE = 1.3;   // how high the iPad is held, m

const st = document.createElement('style');
st.textContent = `
#pv{position:fixed;inset:0;z-index:2;display:none;background:radial-gradient(120% 90% at 50% 40%,#1d2526,#060808)}
body.pv #pv{display:block}
body.pv > *:not(#pv):not(#rail):not(script):not(style){visibility:hidden!important;pointer-events:none!important}
#pvV{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .35s}
#pv.ar.live #pvV{opacity:1}
#pv.ar:not(.live) #pvC{opacity:0}
#pvC{position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block;transition:opacity .3s}
#pvMode{position:absolute;left:50%;top:calc(var(--ft,0px) + 18px);transform:translateX(-50%);display:flex;padding:4px;border-radius:999px;
  background:rgba(20,22,24,.72);-webkit-backdrop-filter:blur(18px) saturate(1.4);backdrop-filter:blur(18px) saturate(1.4);box-shadow:0 10px 28px rgba(0,0,0,.35)}
#pvMode button{position:relative;height:36px;min-width:92px;padding:0 18px;border:0;border-radius:18px;background:none;color:rgba(255,255,255,.7);font:700 14px/1 inherit;font-family:inherit;cursor:pointer;transition:color .2s,background .25s}
#pvMode button.on{background:rgba(5,229,175,.2);color:#fff}
#pvBar{position:absolute;left:50%;bottom:calc(var(--fb,0px) + 14px);transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:6px;border-radius:999px;
  background:rgba(20,22,24,.78);-webkit-backdrop-filter:blur(18px) saturate(1.4);backdrop-filter:blur(18px) saturate(1.4);box-shadow:0 14px 34px rgba(0,0,0,.4);white-space:nowrap}
#pvBar b{padding:0 6px 0 14px;font-size:15px;font-weight:700}
#pvBar button{width:40px;height:40px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:20px;background:rgba(255,255,255,.1);color:#fff;cursor:pointer;transition:transform 120ms}
#pvBar button:active{transform:scale(.93)}
#pvBar button svg{width:19px;height:19px}
#pvTip{position:absolute;left:50%;top:calc(var(--ft,0px) + 66px);transform:translateX(-50%);padding:9px 15px;border-radius:999px;background:rgba(20,22,24,.66);
  -webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);font-size:13.5px;font-weight:600;color:rgba(255,255,255,.9);white-space:nowrap;max-width:92vw;transition:opacity .4s;pointer-events:none}
#pvTip.gone{opacity:0}
#pvWait{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:15px;font-weight:600;color:rgba(255,255,255,.75);display:none;pointer-events:none}
#pv.ar:not(.live):not(.msg) #pvWait{display:block}
#pvMsg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);max-width:min(420px,80vw);text-align:center;padding:18px 22px;border-radius:20px;background:rgba(20,22,24,.82);
  font-size:15px;line-height:1.35;display:none}
#pvMsg b{display:block;font-size:18px;margin-bottom:4px}
#pvMsg button{margin-top:12px;height:40px;padding:0 18px;border:0;border-radius:20px;background:rgb(5,229,175);color:#062a20;font:700 14px/1 inherit;font-family:inherit}
#pv.ar.msg #pvMsg{display:block}
html.rl body.pv :is(#pvBar,#pvMode,#pvTip,#pvWait,#pvMsg){margin-left:calc(var(--railW,0px)/2)}
@media (max-width:520px){ #pvBar b{font-size:13.5px} #pvTip{font-size:12px;white-space:normal;text-align:center;width:max-content;border-radius:16px} #pvMode button{min-width:78px} }
`;
document.head.appendChild(st);
const root = document.createElement('div'); root.id = 'pv'; root.className = 'ar';
root.innerHTML = `<video id="pvV" playsinline muted autoplay></video><canvas id="pvC"></canvas>
<div id="pvMode" role="group" aria-label="View"><button type="button" data-m="obj">Object</button><button type="button" data-m="ar" class="on">AR</button></div>
<div id="pvTip">One finger turns · Two fingers move · Pinch to zoom</div><div id="pvWait">Starting the camera…</div>
<div id="pvMsg"><b>Show it on the house</b><span>Allow the camera for Fast Pitch, then point the iPad at the home.</span><br><button id="pvTry">Turn on camera</button></div>
<div id="pvBar"><b id="pvName"></b>
 <button id="pvReset" aria-label="Put it back in front of the iPad"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/></svg></button></div>`;
document.body.appendChild(root);
const $ = s => root.querySelector(s), video = $('#pvV'), cv = $('#pvC');

/* ---------- three.js: its own small renderer with a see-through background ---------- */
const R = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, powerPreference: 'high-performance' });
R.setClearColor(0x000000, 0); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(55, 1, .01, 200);
scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3f44, 1.4));
const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-1, 1.4, 1.2);
const fill = new THREE.DirectionalLight(0xdfe8ff, .8); fill.position.set(1.2, .2, .8);
try { if (T.scene && T.scene.environment) { scene.environment = T.scene.environment; scene.environmentIntensity = .7; } } catch (e) {}
cam.add(key, fill); scene.add(cam);   // the lights follow the iPad, like a photographer's light

/* a soft contact shadow under floor products (AR) */
const shadow = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(.55, 'rgba(0,0,0,.22)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = -1; m.visible = false; scene.add(m); return m; })();

/* ---------- the products ---------- */
const cache = new Map();
function build(k) { if (cache.has(k)) return cache.get(k); let m = null; try { m = T.MODELS[k](); } catch (e) { console.warn('pv', k, e); return null; }
  /* the Smart Lock: only the keypad on the outside of the door (its model also holds the inside half and both levers) */
  if (k === 'lock') { m.updateMatrixWorld(true); [...m.children].forEach(c => { const b = new THREE.Box3().setFromObject(c); if (b.max.z < -.02 || b.min.y < -.08) m.remove(c); }); }
  m.traverse(o => { if (o.isLight || o.isSprite || o.isPoints) o.visible = false; });
  const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const inner = new THREE.Group(); m.position.sub(c); inner.add(m);   // turns about its own middle
  const g = new THREE.Group(); g.add(inner); g.userData = { inner, s, h: Math.max(s.x, s.y, s.z) }; cache.set(k, g); return g; }

/* where it is: a point in the room (AR) or in front of the iPad (Object), the surface it is on, and its own turn */
const UP = new THREE.Vector3(0, 1, 0);
const P = { k: null, model: null, pos: new THREE.Vector3(0, 0, -1), n: new THREE.Vector3(0, 0, 1), spin: 0, tilt: 0, wall: true };
const holder = new THREE.Group(); scene.add(holder);
function place() { const g = P.model; if (!g) return; const { inner, s } = g.userData;
  holder.position.copy(P.pos);
  if (mode === 'ar') {
    /* upright to gravity, facing back along the surface normal (wall) or towards the iPad (floor) */
    const f = P.wall ? P.n.clone() : new THREE.Vector3(-P.pos.x, 0, -P.pos.z).normalize();
    holder.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), f.clone().negate(), UP));
    inner.position.set(0, P.wall ? 0 : s.y / 2, P.wall ? s.z / 2 : 0);   // back on the wall / bottom on the floor
    shadow.visible = !P.wall; if (!P.wall) { shadow.position.set(P.pos.x, P.pos.y + .001, P.pos.z); const r = Math.max(s.x, s.z) * 1.6; shadow.scale.set(r, r, 1); }
  } else { holder.quaternion.copy(cam.quaternion); inner.position.set(0, 0, 0); shadow.visible = false; }
  inner.rotation.set(P.tilt, P.spin, 0, 'XYZ'); }
const fwd = () => new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
const flat = v => { const h = new THREE.Vector3(v.x, 0, v.z); if (h.lengthSq() < 1e-4) h.copy(new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion)).setY(0).negate(); return h.normalize(); };
/* put it in front of the iPad: on a wall facing it, on the floor where the middle of the screen meets it, or (Object) floating */
function centre() { P.spin = 0; P.tilt = 0; P.wall = isWall(P.k); const h = P.model ? P.model.userData.h : .15, f = fwd();
  if (mode !== 'ar') { const d = Math.min(6, Math.max(.2, h / (2 * Math.tan(cam.fov * Math.PI / 360) * .4))); P.pos.copy(f).multiplyScalar(d); }
  else if (P.wall) { const hf = flat(f), D = Math.max(.5, Math.min(2.5, h * 6)), y = THREE.MathUtils.clamp(f.y / Math.max(.2, Math.hypot(f.x, f.z)) * D, -EYE + .3, 1.2);
    P.n.copy(hf).negate(); P.pos.copy(hf).multiplyScalar(D).setY(y); }
  else if (!motion) { const d = Math.max(.5, h * 6); P.pos.copy(flat(f)).multiplyScalar(d).setY(-d * Math.tan(cam.fov * Math.PI / 360 * .45)); }   // (no motion sensors yet: just below the middle)
  else { const hf = flat(f); let d = f.y < -.1 ? EYE * Math.hypot(f.x, f.z) / -f.y : 1.6; d = THREE.MathUtils.clamp(d, .5, 5); P.pos.copy(hf).multiplyScalar(d).setY(-EYE); }
  place(); }
function pick(k) {
  const g = build(k); if (!g) return; if (P.model) holder.remove(P.model); P.k = k; P.model = g; holder.add(g); centre(); paintUI();
  for (const b of document.querySelectorAll('#railIn .pi')) b.setAttribute('aria-current', String(b.dataset.k === k));
  const c = document.querySelector(`#railIn .pi[data-k="${k}"]`), r = c && c.closest('#railIn'); if (r) { const rr = r.getBoundingClientRect(), cr = c.getBoundingClientRect();
    r.scrollBy({ left: (cr.left + cr.width / 2) - (rr.left + rr.width / 2), top: (cr.top + cr.height / 2) - (rr.top + rr.height / 2), behavior: 'smooth' }); }
}
function paintUI() { const n = document.querySelector(`#railIn .pi[data-k="${P.k}"]`); $('#pvName').textContent = n ? n.textContent.trim() : '';
  const t = $('#pvTip'); t.textContent = mode === 'ar' ? (isWall(P.k) ? 'Point at a wall · One finger turns · Two fingers move · Pinch to zoom' : 'Point at the floor · One finger turns · Two fingers move · Pinch to zoom') : 'One finger turns · Two fingers move · Pinch to zoom'; }

/* ---------- Object | AR ---------- */
let mode = 'ar';
function setMode(m) { mode = m; root.classList.toggle('ar', m === 'ar'); for (const b of root.querySelectorAll('#pvMode button')) b.classList.toggle('on', b.dataset.m === m);
  if (m === 'ar') { want = true; camOn(); } else { want = false; camOff(); cam.quaternion.identity(); }
  centre(); paintUI(); tip(true); }
$('#pvMode').addEventListener('click', e => { const b = e.target.closest('button[data-m]'); if (!b) return; motionAsk(); if (b.dataset.m !== mode) setMode(b.dataset.m); });

/* ---------- the camera ---------- */
let stream = null, want = false;
function camOn() {
  if (stream || !want || !on || hidden) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { root.classList.add('msg'); return; }
  navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } })
    .then(s => { if (!want || !on || hidden) { s.getTracks().forEach(t => t.stop()); return; } stream = s; video.srcObject = s;
      const go = () => { root.classList.add('live'); }; video.addEventListener('playing', go, { once: true }); video.play().then(go).catch(() => {}); root.classList.remove('msg'); fit(); })
    .catch(() => root.classList.add('msg'));
}
function camOff() { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; root.classList.remove('live'); }
$('#pvTry').addEventListener('click', () => { root.classList.remove('msg'); motionAsk(); camOn(); });
video.addEventListener('loadedmetadata', fit);

/* the virtual camera matches the real one: the back camera sees about 64° across its 4:3 picture, and the video is cropped to fill */
function fit() {
  const W = innerWidth, H = innerHeight; R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.setSize(W, H, false);
  const vw = video.videoWidth || (W > H ? 4 : 3), vh = video.videoHeight || (W > H ? 3 : 4), t = Math.tan(32 * Math.PI / 180);   // 64° across the picture's long side
  const tV = vw >= vh ? t * vh / vw : t, s = Math.max(W / vw, H / vh), seen = Math.min(1, H / (vh * s));
  cam.fov = 2 * Math.atan(tV * seen) * 180 / Math.PI; cam.aspect = W / H; cam.updateProjectionMatrix(); place();
}
addEventListener('resize', () => { if (on) { fit(); barPlace(); } });
/* the name bar sits just above the carousel when it runs along the bottom (upright), at the bottom when it stands down the side */
function barPlace() { const r = document.getElementById('rail'), b = $('#pvBar'); b.style.bottom = '';
  if (!r || document.documentElement.classList.contains('rl')) return; const t = r.querySelector('#railIn') || r, rr = t.getBoundingClientRect();
  if (rr.height) b.style.bottom = Math.round(innerHeight - rr.top + 12) + 'px'; }

/* ---------- the iPad's motion (AR): the camera turns with the iPad, so the product stays where it was put ---------- */
let ori = null, motion = false, asked = false;
const zee = new THREE.Vector3(0, 0, 1), eu = new THREE.Euler(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(-Math.sqrt(.5), 0, 0, Math.sqrt(.5));
const onOri = e => { if (e.alpha == null) return; ori = e; if (!motion) { motion = true; if (mode === 'ar') { aim(); centre(); } } };
function motionAsk() { if (asked) return; asked = true; const D = window.DeviceOrientationEvent; if (!D) return;
  if (typeof D.requestPermission === 'function') D.requestPermission().then(r => { if (r === 'granted') addEventListener('deviceorientation', onOri); }).catch(() => { asked = false; });
  else addEventListener('deviceorientation', onOri); }
try { if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission !== 'function') motionAsk(); } catch (e) {}
function aim() { if (!ori || mode !== 'ar') return; const d = Math.PI / 180, so = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * d;
  eu.set(ori.beta * d, ori.alpha * d, -ori.gamma * d, 'YXZ'); cam.quaternion.setFromEuler(eu); cam.quaternion.multiply(q1); cam.quaternion.multiply(q0.setFromAxisAngle(zee, -so)); }

/* ---------- touch: one finger turns, two fingers move, pinch zooms ---------- */
const pts = new Map(); let g0 = null;
const gest = () => { const a = [...pts.values()]; if (a.length < 2) return null; const [p, q] = a; return { d: Math.hypot(q.x - p.x, q.y - p.y), x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; };
cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch (_) {} pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); g0 = gest(); motionAsk(); tip(false); });
cv.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p || !P.model) return;
  if (pts.size === 1) { const r = 2.6 / Math.min(innerWidth, innerHeight); P.spin += (e.clientX - p.x) * r; P.tilt = THREE.MathUtils.clamp(P.tilt + (e.clientY - p.y) * r, -1.3, 1.3); }
  p.x = e.clientX; p.y = e.clientY;
  if (pts.size >= 2) { const g = gest(); if (g && g0) {
    const dist = P.pos.distanceTo(cam.position), px = 2 * Math.tan(cam.fov * Math.PI / 360) * dist / innerHeight, dx = (g.x - g0.x) * px, dy = (g.y - g0.y) * px;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    if (mode === 'ar' && P.wall) { const wr = new THREE.Vector3().crossVectors(UP, P.n).normalize(); P.pos.addScaledVector(wr, dx).addScaledVector(UP, -dy); }   // along the wall
    else if (mode === 'ar') P.pos.addScaledVector(flat(right), dx).addScaledVector(flat(fwd()), -dy * 2);                                                                             // along the floor
    else P.pos.addScaledVector(right, dx).addScaledVector(up, -dy);
    /* pinch: nearer or farther along the line from the iPad (on the floor it stays on the floor) */
    const s = THREE.MathUtils.clamp(g0.d / Math.max(10, g.d), .5, 2), y = P.pos.y; P.pos.multiplyScalar(s);
    if (mode === 'ar' && !P.wall) P.pos.setY(y);
    const L = P.pos.length(); if (L < .12) P.pos.multiplyScalar(.12 / L); if (L > 8) P.pos.multiplyScalar(8 / L);
    g0 = g; } }
  place(); });
const up = e => { pts.delete(e.pointerId); g0 = gest(); };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
$('#pvReset').addEventListener('click', () => { motionAsk(); aim(); centre(); });
let tipT = 0; function tip(show) { const t = $('#pvTip'); clearTimeout(tipT); t.classList.toggle('gone', !show); if (show) tipT = setTimeout(() => t.classList.add('gone'), 6000); }

/* ---------- on / off ---------- */
let on = false, raf = 0, hidden = false;
function loop() { raf = 0; if (!on || hidden) return; if (motion) { aim(); place(); } R.render(scene, cam); raf = requestAnimationFrame(loop); }
function setOn(v, k) {
  if (v) { const pk = k || P.k || (T.state && T.state.focus && T.state.focus.k) || 'dbcp';
    if (!on) { on = true; window.__pvOn = true; window.__paused = true; document.body.classList.add('pv'); fit(); setMode('ar'); }
    pick(pk); barPlace(); setTimeout(barPlace, 400); if (!raf) raf = requestAnimationFrame(loop); }
  else if (on) { on = false; window.__pvOn = false; want = false; camOff(); document.body.classList.remove('pv'); cancelAnimationFrame(raf); raf = 0;
    for (const b of document.querySelectorAll('#railIn .pi')) b.setAttribute('aria-current', String(!!(T.state && T.state.focus && T.state.focus.k === b.dataset.k)));
    if (window.__resume) window.__resume(); else window.__paused = false; }
}
/* in PreView a tap on the carousel shows that product (instead of flying the house to it) */
document.getElementById('railIn').addEventListener('click', e => { if (!on) return; const c = e.target.closest('.pi'); if (!c) return; e.stopPropagation(); e.preventDefault(); motionAsk(); pick(c.dataset.k); tip(true); }, true);
addEventListener('message', e => { const d = e.data; if (!d || !d.fpTourCtl) return;
  if (d.fpTourCtl === 'pv') setOn(!!d.on, d.k);
  /* Fast Pitch pauses the house when it is off screen: the camera goes off too, and comes back with it */
  else if (d.fpTourCtl === 'pause') { hidden = true; if (on) camOff(); }
  else if (d.fpTourCtl === 'resume') { hidden = false; if (on) { window.__paused = true; if (mode === 'ar') { want = true; camOn(); } if (!raf) raf = requestAnimationFrame(loop); } } });
document.addEventListener('visibilitychange', () => { if (!on) return; if (document.hidden) camOff(); else if (!hidden && mode === 'ar') camOn(); });
T.pv = { setOn, pick, setMode, get state() { return { on, mode, k: P.k, live: !!stream, motion, fov: cam.fov, P: { spin: P.spin, tilt: P.tilt, wall: P.wall, pos: P.pos.toArray().map(v => +v.toFixed(3)), model: !!P.model } }; } };
if (window.parent !== window) parent.postMessage({ fpTour: 'pvReady' }, '*');
