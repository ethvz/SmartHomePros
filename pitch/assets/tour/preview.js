/* PreView: the 3D Home's AR mode (admins and up for now). Fast Pitch's Tiles | 3D Home | PreView menu turns it on
   (postMessage {fpTourCtl:'pv', on, k}). The house stops drawing; the product carousel stays where it is on every screen, and an
   Object | AR switch sits on Fast Pitch's header row (AR first); it and the name pill are centred on the screen.
   - Object: the product alone in the Smart Hub's recording booth (pyramid foam).
   - AR: the iPad's rear camera fills the screen and the product is drawn into it by its own small three.js renderer at its real size,
     upright to gravity and facing the iPad, kept in place by the motion sensors while the iPad moves. Safari gives web pages no
     surface tracking (no ARKit, no WebXR), so it cannot find a wall or floor by itself: it appears in the middle of the screen and
     the rep moves and sizes it onto the surface.
   Touch (both): one finger turns it like a ball, two fingers move it with the fingers, pinch nearer / farther, twist turns it on the
   screen, double tap resets. It never leaves the screen. Without a camera AR says how to turn it on.
   The camera button on the name pill takes a snapshot: the screen freezes on a picture of the product on the backdrop, with Share and Back. */
import { RoomEnvironment } from 'three';
const T = window.__tour, THREE = T.THREE;
let MOUNT = {}; fetch('../ar/ar.json', { cache: 'no-cache' }).then(r => r.json()).then(j => { for (const k in j) MOUNT[k] = j[k].mount; }).catch(() => {});
const FLOOR = new Set(['icp', 'ysign', 'water', 'fob', 'app']);   // (until ar.json arrives)
const isWall = k => (MOUNT[k] || (FLOOR.has(k) ? 'floor' : 'wall')) === 'wall';

const st = document.createElement('style');
st.textContent = `
#pv{position:fixed;inset:0;z-index:2;display:none;background:radial-gradient(120% 90% at 50% 40%,#1d2526,#060808)}
body.pv #pv{display:block}
body.pv > *:not(#pv):not(#pvShot):not(#rail):not(script):not(style){visibility:hidden!important;pointer-events:none!important}
#pvV{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .35s}
#pv.ar.live #pvV{opacity:1}
#pv.ar:not(.live) #pvC{opacity:0}
#pvC{position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block;transition:opacity .3s}
#pvMode{position:absolute;left:50%;top:var(--pvY,calc(var(--ft,0px) + 40px));transform:translate(-50%,-50%);display:flex;padding:4px;border-radius:999px;
  background:rgba(20,22,24,.72);-webkit-backdrop-filter:blur(18px) saturate(1.4);backdrop-filter:blur(18px) saturate(1.4);box-shadow:0 10px 28px rgba(0,0,0,.35)}
#pvMode button{position:relative;height:36px;min-width:92px;padding:0 18px;border:0;border-radius:18px;background:none;color:rgba(255,255,255,.7);font:700 14px/1 inherit;font-family:inherit;cursor:pointer;transition:color .2s,background .25s}
#pvMode button.on{background:rgba(5,229,175,.2);color:#fff}
#pvBar{position:absolute;left:50%;bottom:calc(var(--fb,0px) + 14px);transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:6px;border-radius:999px;
  background:rgba(20,22,24,.78);-webkit-backdrop-filter:blur(18px) saturate(1.4);backdrop-filter:blur(18px) saturate(1.4);box-shadow:0 14px 34px rgba(0,0,0,.4);white-space:nowrap}
#pvBar b{padding:0 6px 0 14px;font-size:15px;font-weight:700}
html.rl #pvBar{bottom:calc(var(--fb,0px) + 14px)!important}
#pvShot{position:fixed;inset:0;z-index:20;display:none;background:#000}
#pvShot.on{display:block}
#pvShot img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;animation:pvSh .45s cubic-bezier(.22,.9,.2,1)}
@keyframes pvSh{from{transform:scale(1.035)}to{transform:none}}
#pvShot .fl{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none}
#pvShot.on .fl{animation:pvFl .5s ease-out}
@keyframes pvFl{from{opacity:.85}to{opacity:0}}
#pvShot .bt{position:absolute;left:50%;bottom:calc(var(--fb,0px) + 14px);transform:translateX(-50%);display:flex;gap:10px}
#pvShot button{height:46px;padding:0 20px 0 16px;border:0;border-radius:23px;display:inline-flex;align-items:center;gap:8px;font:700 15px/1 inherit;font-family:inherit;color:#fff;
  background:rgba(20,22,24,.78);-webkit-backdrop-filter:blur(18px) saturate(1.4);backdrop-filter:blur(18px) saturate(1.4);box-shadow:0 10px 28px rgba(0,0,0,.4);cursor:pointer;transition:transform 120ms}
#pvShot button.pr{background:#05E5AF;color:#04140f;-webkit-backdrop-filter:none;backdrop-filter:none}
#pvShot button:active{transform:scale(.95)} #pvShot svg{width:19px;height:19px}
body.pv #railIn .pi[data-k="app"]{display:none!important}   /* the Vivint App is not a thing to place (Ethan, Dec 10) */
#pvBar button{width:40px;height:40px;display:inline-flex;align-items:center;justify-content:center;padding:0;border:0;border-radius:20px;background:rgba(255,255,255,.1);color:#fff;cursor:pointer;transition:transform 120ms}
#pvBar button:active{transform:scale(.93)}
#pvBar button svg{width:19px;height:19px}
#pvTip{position:absolute;left:50%;top:calc(var(--pvY,calc(var(--ft,0px) + 40px)) + 34px);transform:translateX(-50%);padding:9px 15px;border-radius:999px;background:rgba(20,22,24,.66);
  -webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);font-size:13.5px;font-weight:600;color:rgba(255,255,255,.9);white-space:nowrap;max-width:92vw;transition:opacity .4s;pointer-events:none}
#pvTip.gone{opacity:0}
#pvWait{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:15px;font-weight:600;color:rgba(255,255,255,.75);display:none;pointer-events:none}
#pv.ar:not(.live):not(.msg) #pvWait{display:block}
#pvMsg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);max-width:min(420px,80vw);text-align:center;padding:18px 22px;border-radius:20px;background:rgba(20,22,24,.82);
  font-size:15px;line-height:1.35;display:none}
#pvMsg b{display:block;font-size:18px;margin-bottom:4px}
#pvMsg button{margin-top:12px;height:40px;padding:0 18px;border:0;border-radius:20px;background:rgb(5,229,175);color:#062a20;font:700 14px/1 inherit;font-family:inherit}
#pv.ar.msg #pvMsg{display:block}
@media (max-width:520px){ #pvBar b{font-size:13.5px} #pvTip{font-size:12px;white-space:normal;text-align:center;width:max-content;border-radius:16px} #pvMode button{min-width:78px} }
`;
document.head.appendChild(st);
const root = document.createElement('div'); root.id = 'pv'; root.className = 'ar';
root.innerHTML = `<video id="pvV" playsinline muted autoplay></video><canvas id="pvC"></canvas>
<div id="pvMode" role="group" aria-label="View"><button type="button" data-m="obj">Object</button><button type="button" data-m="ar" class="on">AR</button></div>
<div id="pvTip">One finger turns · Two fingers move · Pinch to zoom</div><div id="pvWait">Starting the camera…</div>
<div id="pvMsg"><b>Show it on the house</b><span>Allow the camera for Fast Pitch, then point the iPad at the home.</span><br><button id="pvTry">Turn on camera</button></div>
<div id="pvBar"><b id="pvName"></b>
 <button id="pvSnap" aria-label="Take a snapshot"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z"/><circle cx="12" cy="13.2" r="3.6"/></svg></button>
 <button id="pvReset" aria-label="Put it back in front of the iPad"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/></svg></button></div>`;
document.body.appendChild(root);
/* the snapshot: the frozen picture over everything (carousel too) until Share or Back */
const shot = document.createElement('div'); shot.id = 'pvShot';
shot.innerHTML = `<img alt="PreView snapshot"><div class="fl"></div><div class="bt"><button type="button" data-s="back"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg><span>Back</span></button><button type="button" data-s="share" class="pr"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 12v8h14v-8"/></svg><span>Share</span></button></div>`;
document.body.appendChild(shot);
const $ = s => root.querySelector(s), video = $('#pvV'); let cv = $('#pvC');

/* ---------- three.js: its own small renderer with a see-through background ---------- */
/* (crash report #154) an iPhone short of memory can drop the graphics surface while three.js is still setting up on it. The setup then
   throws, but three's own "surface is back" listener stays on the canvas and later wakes that half-made renderer, which throws again. So
   a renderer that never finished never hears it, and PreView tries again on a fresh canvas (every .7 s, 6 times) instead of staying dead. */
async function makeRenderer() {
  for (let n = 1; ; n++) {
    let made = false;
    cv.addEventListener('webglcontextrestored', e => { if (!made) e.stopImmediatePropagation(); }, true);
    try { const r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, powerPreference: 'high-performance' }); made = true; return r; }
    catch (e) { if (n >= 6) { root.remove(); shot.remove(); throw e; } console.warn('pv renderer', n, e); }
    await new Promise(res => setTimeout(res, 700));
    const c = cv.cloneNode(false); cv.replaceWith(c); cv = c;
  }
}
const R = await makeRenderer();
R.setClearColor(0x000000, 0); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(55, 1, .01, 200);
scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3f44, 1.4));
const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-1, 1.4, 1.2);
const fill = new THREE.DirectionalLight(0xdfe8ff, .8); fill.position.set(1.2, .2, .8);
/* its own reflections. The house's environment and room probes are textures of the house's renderer (another WebGL context): drawn
   here they read as empty, so glossy parts (lenses, gloss black, metal) came out black or speckled, and missing on some iPads.
   PreView makes its own studio environment and, while it is on, lends it to the product's glossy materials (given back when it closes). */
const ENV = (() => { try { const pm = new THREE.PMREMGenerator(R), t = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose(); return t; } catch (e) { console.warn('pv env', e); return null; } })();
// (no scene-wide environment: the booth keeps the look it had; only the product gets ENV)
const LENT = new Map();   // material -> [the envMap and envMapIntensity it had in the house]
function lend(o) { if (o && ENV) o.traverse(x => { if (!x.isMesh) return; for (const m of (Array.isArray(x.material) ? x.material : [x.material])) {
  if (!m || !m.isMeshStandardMaterial || m.envMap === ENV) continue;
  LENT.set(m, [m.envMap, m.envMapIntensity]); if (!m.envMap) m.envMapIntensity = .7;   // (parts lit only by the house's room light get PreView's, as before)
  m.envMap = ENV; m.needsUpdate = true; } }); }
function giveBack() { for (const [m, [t, i]] of LENT) if (m.envMap === ENV) { m.envMap = t; m.envMapIntensity = i; m.needsUpdate = true; } LENT.clear(); }
/* Object: the booth is drawn first as a flat picture behind everything, then the product on top with the depth cleared, so
   however far it is pushed back or however small it is pinched it never slips behind the foam (lights and reflections unchanged) */
function draw() { lend(P.model);
  if (!booth || !booth.visible) { R.render(scene, cam); return; }
  R.autoClear = false; R.clear(); holder.visible = false; R.render(scene, cam);
  R.clearDepth(); holder.visible = true; booth.visible = false; R.render(scene, cam); booth.visible = true; R.autoClear = true; }
cam.add(key, fill); scene.add(cam);   // the lights follow the iPad, like a photographer's light

/* a soft contact shadow under floor products (AR) */
const shadow = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(.55, 'rgba(0,0,0,.22)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = -1; m.visible = false; scene.add(m); return m; })();

/* Object: the Smart Hub's acoustic recording booth (pyramid foam, dark oak floor, the same build as Smart Hub > Modes in
   assets/emu), drawn by this renderer, no second scene. It hangs off the camera (Object's camera never moves) in room units where the
   back wall is 1 away; centre() scales it so the back wall sits just behind the product. Built the first time Object opens. */
let booth = null;
function boothMake() { if (booth) return booth; booth = new THREE.Group(); booth.visible = false;
  const X = .95, Y0 = -.8, Y1 = .8, ZB = -1, ZF = .35, CELL = .07, PH = .046, GAP = .004;   /* close in, like Smart Hub's page: only foam in view, no floor */
  const noise = document.createElement('canvas'); noise.width = noise.height = 128; const nx = noise.getContext('2d'), im = nx.createImageData(128, 128);
  for (let i = 0; i < im.data.length; i += 4) { const v = 110 + Math.random() * 120; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } nx.putImageData(im, 0, 0);
  const nt = new THREE.CanvasTexture(noise); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set(3, 3);
  const foam = new THREE.MeshStandardMaterial({ color: 0x101113, roughness: 1, metalness: 0, flatShading: true, bumpMap: nt, bumpScale: .5, envMapIntensity: .15 });
  const pyr = new THREE.ConeGeometry(CELL / Math.SQRT2 * .995, PH, 4, 1, true); pyr.rotateY(Math.PI / 4); pyr.rotateX(Math.PI / 2); pyr.translate(0, 0, PH / 2);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), p3 = new THREE.Vector3();
  const grid = (a0, a1) => { const L = []; for (let i = 0, a = a0 + CELL / 2; a < a1; i++) { L.push(a); a += CELL + ((i % 4) === 3 ? GAP : 0); } return L; };
  const wall = (us, vs, put, rot) => { const mesh = new THREE.InstancedMesh(pyr, foam, us.length * vs.length); let n = 0; q.setFromEuler(rot);
    for (const u of us) for (const v of vs) { put(u, v, p3); m4.compose(p3, q, sc); mesh.setMatrixAt(n++, m4); } mesh.instanceMatrix.needsUpdate = true; booth.add(mesh); };
  wall(grid(-X, X), grid(Y0, Y1), (u, v, p) => p.set(u, v, ZB), new THREE.Euler(0, 0, 0));
  wall(grid(ZB, ZF), grid(Y0, Y1), (u, v, p) => p.set(-X, v, u), new THREE.Euler(0, Math.PI / 2, 0));
  wall(grid(ZB, ZF), grid(Y0, Y1), (u, v, p) => p.set(X, v, u), new THREE.Euler(0, -Math.PI / 2, 0));
  wall(grid(-X, X), grid(ZB, ZF), (u, v, p) => p.set(u, Y1, v), new THREE.Euler(Math.PI / 2, 0, 0));
  const backing = new THREE.MeshStandardMaterial({ color: 0x111113, roughness: 1, side: THREE.DoubleSide });
  const pl = (w, h, x, y, z, ry, rx) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), backing); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, 0); booth.add(m); };
  const D = ZF - ZB, ZC = (ZF + ZB) / 2, HH = Y1 - Y0, YC = (Y1 + Y0) / 2;
  pl(2 * X + .2, HH + .2, 0, YC, ZB - .001); pl(D + .2, HH + .2, -X - .001, YC, ZC, Math.PI / 2); pl(D + .2, HH + .2, X + .001, YC, ZC, -Math.PI / 2); pl(2 * X + .2, D + .2, 0, Y1 + .001, ZC, 0, Math.PI / 2);
  const wc = document.createElement('canvas'); wc.width = wc.height = 512; const w = wc.getContext('2d');
  for (let r = 0; r < 4; r++) { const y = r * 128; let x = -((r * 389) % 320); while (x < 512) { const L = 220 + ((x * 7 + r * 131) % 130), t = 120 + ((x + r * 53) % 19); w.fillStyle = `rgb(${t},${t * .76 | 0},${t * .54 | 0})`; w.fillRect(x, y, L, 128); w.fillStyle = 'rgba(30,18,8,.6)'; w.fillRect(x, y, 2, 128); x += L; } w.fillRect(0, y, 512, 2); }
  const wt = new THREE.CanvasTexture(wc); wt.colorSpace = THREE.SRGBColorSpace; wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(3, 2.6);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * X, D), new THREE.MeshStandardMaterial({ map: wt, color: 0x6d655d, roughness: .6, envMapIntensity: .2 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, Y0 + .001, ZC); booth.add(floor);
  cam.add(booth); return booth; }
function boothFit(d) { const b = mode === 'ar' ? booth : boothMake(); if (!b) return; b.visible = mode !== 'ar'; if (!b.visible) return;
  const h = P.model ? P.model.userData.h : .15; b.scale.setScalar(d + Math.max(h * .35, .02)); }

/* ---------- the products ---------- */
const cache = new Map();
function build(k) { if (cache.has(k)) return cache.get(k); let m = null; try { m = T.MODELS[k](); } catch (e) { console.warn('pv', k, e); return null; }
  /* the Smart Lock: only the keypad on the outside of the door (its model also holds the inside half and both levers) */
  if (k === 'lock') { m.updateMatrixWorld(true); [...m.children].forEach(c => { const b = new THREE.Box3().setFromObject(c); if (b.max.z < -.02 || b.min.y < -.08) m.remove(c); }); }
  m.traverse(o => { if (o.isLight || o.isSprite || o.isPoints) o.visible = false; });
  const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const inner = new THREE.Group(); m.position.sub(c); inner.add(m);   // turns about its own middle
  const g = new THREE.Group(); g.add(inner); g.userData = { inner, s, h: Math.max(s.x, s.y, s.z) }; cache.set(k, g); return g; }

/* where it is: a point in the room (AR, held still by the motion sensors) or in front of the iPad (Object); which way it faces
   (upright to gravity, towards where the iPad was when it was put down) and the rep's own turn of it (q) */
const UP = new THREE.Vector3(0, 1, 0);
const P = { k: null, model: null, pos: new THREE.Vector3(0, 0, -1), face: new THREE.Quaternion(), q: new THREE.Quaternion(), wall: true };
/* what lies on its back in the house (the Key Fob on the counter, the Water Sensor on the floor) stands up here, so it opens showing its
   face like the rest; in AR the Water Sensor stays flat, the way it sits on a floor */
const STAND = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), base = () => P.k === 'fob' || (P.k === 'water' && mode !== 'ar');
const holder = new THREE.Group(); scene.add(holder);
function place() { const g = P.model; if (!g) return; const { inner, s } = g.userData;
  holder.position.copy(P.pos); holder.quaternion.copy(P.face); inner.quaternion.copy(P.q); if (base()) inner.quaternion.multiply(STAND); inner.position.set(0, 0, 0);
  shadow.visible = mode === 'ar' && !P.wall;
  if (shadow.visible) { const b = new THREE.Box3().setFromObject(g); shadow.position.set(P.pos.x, b.min.y - .002, P.pos.z); const r = Math.max(s.x, s.z) * 1.7; shadow.scale.set(r, r, 1); } }
const fwd = () => new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
const flat = v => { const h = new THREE.Vector3(v.x, 0, v.z); if (h.lengthSq() < 1e-4) h.copy(new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion)).setY(0).negate(); return h.normalize(); };
/* how far away a product must be to fill about a third of the screen's short side at its real size */
const spawnDist = () => { const h = P.model ? P.model.userData.h : .15, a = Math.min(innerWidth, innerHeight) / innerHeight;
  return THREE.MathUtils.clamp(h / (2 * Math.tan(cam.fov * Math.PI / 360) * .34 * a), .15, 6); };
/* put it in the middle of the screen, real size, upright and facing the iPad (Object: square to the screen) */
function centre() { P.q.identity(); P.wall = isWall(P.k); const f = fwd();
  const d = spawnDist(); P.pos.copy(cam.position).addScaledVector(f, d); boothFit(d);
  if (mode === 'ar') { const hf = flat(f).negate(); P.face.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), hf.clone().negate(), UP)); }
  else P.face.copy(cam.quaternion);
  place(); }
/* keep it on screen: its middle stays in the open part of the view (clear of the carousel, the name pill and the switch) */
function keepOn() { const v = P.pos.clone().project(cam); if (v.z > 1) { centre(); return; }
  const W = innerWidth, H = innerHeight, nx = x => x / W * 2 - 1, ny = y => 1 - y / H * 2;
  let l = 24, r = W - 24, t = 80, b = H - 24; const bar = $('#pvBar').getBoundingClientRect(), md = $('#pvMode').getBoundingClientRect(), rl = document.getElementById('rail');
  if (bar.height) b = Math.min(b, bar.top - 8); if (md.height) t = Math.max(t, md.bottom + 8);
  if (rl) { const rr = (rl.querySelector('#railIn') || rl).getBoundingClientRect(); if (rr.width && rr.height) { if (document.documentElement.classList.contains('rl')) l = Math.max(l, rr.right + 8); else b = Math.min(b, rr.top - 8); } }
  const cx = THREE.MathUtils.clamp(v.x, nx(l), nx(r)), cy = THREE.MathUtils.clamp(v.y, ny(b), ny(t)); if (cx === v.x && cy === v.y) return;
  const d = P.pos.distanceTo(cam.position); P.pos.copy(new THREE.Vector3(cx, cy, .5).unproject(cam).sub(cam.position).normalize().multiplyScalar(d).add(cam.position)); }
function pick(k) { if (k === 'app') return;
  const g = build(k); if (!g) return; if (T.near) T.near(k); if (P.model) holder.remove(P.model); P.k = k; P.model = g; holder.add(g); centre(); paintUI();
  for (const b of document.querySelectorAll('#railIn .pi')) b.setAttribute('aria-current', String(b.dataset.k === k));
  const c = document.querySelector(`#railIn .pi[data-k="${k}"]`), r = c && c.closest('#railIn'); if (r) { const rr = r.getBoundingClientRect(), cr = c.getBoundingClientRect();
    r.scrollBy({ left: (cr.left + cr.width / 2) - (rr.left + rr.width / 2), top: (cr.top + cr.height / 2) - (rr.top + rr.height / 2), behavior: 'smooth' }); }
}
function paintUI() { const n = document.querySelector(`#railIn .pi[data-k="${P.k}"]`); $('#pvName').textContent = n ? n.textContent.trim() : '';
  $('#pvTip').textContent = 'Drag to turn · Two fingers move · Pinch to size · Double tap to reset'; }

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
  /* the Object | AR switch sits on Fast Pitch's header row, level with its Tiles | 3D Home | PreView menu */
  try { const f = frameElement, h = parent.document.getElementById('hmode'); if (f && h && h.offsetWidth) { const fr = f.getBoundingClientRect(), hr = h.getBoundingClientRect(), k = innerHeight / (fr.height || innerHeight);
    /* (no room beside the header's menus, as on an upright iPhone: just under that row instead) */
    const kx = innerWidth / (fr.width || innerWidth), mw = ($('#pvMode').offsetWidth || 180) / 2 + 10, cx = innerWidth / 2, hl = (hr.left - fr.left) * kx;
    let lg = null; try { lg = parent.document.querySelector('#bar #barlogo, #bar .logo, #barlogo'); } catch (_) {}
    const lr = lg && lg.offsetWidth ? (lg.getBoundingClientRect().right - fr.left) * kx : -1e9;
    const room = hl > cx + mw && lr < cx - mw;
    root.style.setProperty('--pvY', Math.round(room ? (hr.top + hr.height / 2 - fr.top) * k : (hr.bottom - fr.top) * k + 26) + 'px'); } } catch (_) {}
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
const DUO = /iPhone/.test(navigator.userAgent) && Math.max(screen.width, screen.height) / Math.min(screen.width, screen.height) < 1.7, vx = new THREE.Vector3(), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); let quarter = 0;
function aim() { if (!ori || mode !== 'ar') return; const d = Math.PI / 180, so = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * d;
  eu.set(ori.beta * d, ori.alpha * d, -ori.gamma * d, 'YXZ'); cam.quaternion.setFromEuler(eu); cam.quaternion.multiply(q1); cam.quaternion.multiply(q0.setFromAxisAngle(zee, -so));
  if (!DUO) return;      // an unfolded Duo does not report which way its screen is turned reliably: gravity decides, in quarter turns
  const ux = UP.dot(vx.set(1, 0, 0).applyQuaternion(cam.quaternion)), uy = UP.dot(vx.set(0, 1, 0).applyQuaternion(cam.quaternion));
  if (Math.hypot(ux, uy) > .35) { const a = Math.atan2(-ux, uy) + quarter * Math.PI / 2; if (Math.abs(wrap(a)) > 1.05) quarter = ((quarter - Math.round(wrap(a) / (Math.PI / 2))) % 4 + 4) % 4; }
  if (quarter) cam.quaternion.multiply(q0.setFromAxisAngle(zee, -quarter * Math.PI / 2)); }

/* ---------- touch ----------
   one finger: turns it like a ball under the finger (sideways spins it, up and down tips it toward or away from you)
   two fingers: it follows them across the screen, a pinch brings it nearer (bigger) or farther (smaller) and a twist turns it flat on
   the screen; double tap: back in the middle, facing you. Close to square-on it settles square-on (within 7°). A pinch or a slide never tips it by accident: the twist only starts
   after a clear 12° turn of the fingers. */
const pts = new Map(); let g0 = null, lastTap = 0, tw0 = 0, twOn = false;
const gest = () => { const a = [...pts.values()]; if (a.length < 2) return null; const [p, q] = a; return { d: Math.hypot(q.x - p.x, q.y - p.y), a: Math.atan2(q.y - p.y, q.x - p.x), x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; };
const turnBy = (axis, ang) => { /* a turn about an axis seen from the iPad, applied to the product's own turn */
  const w = axis.clone().applyQuaternion(cam.quaternion), local = w.applyQuaternion(P.face.clone().invert()).normalize();
  P.q.premultiply(new THREE.Quaternion().setFromAxisAngle(local, ang)); };
const toScreen = (x, y, d) => { const r = cv.getBoundingClientRect(); return new THREE.Vector3((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1, .5).unproject(cam).sub(cam.position).normalize().multiplyScalar(d).add(cam.position); };
cv.addEventListener('pointerdown', e => { if (e.isPrimary) pts.clear(); /* a finger whose lift was never reported must not turn every drag into a two finger one */ tw0 = 0; twOn = false; try { cv.setPointerCapture(e.pointerId); } catch (_) {} pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() }); g0 = gest(); motionAsk(); tip(false); });
cv.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p || !P.model) return;
  if (pts.size === 1) { const r = 3.2 / Math.min(innerWidth, innerHeight); turnBy(new THREE.Vector3(0, 1, 0), (e.clientX - p.x) * r); turnBy(new THREE.Vector3(1, 0, 0), (e.clientY - p.y) * r); }
  p.x = e.clientX; p.y = e.clientY;
  if (pts.size >= 2) { const g = gest(); if (g && g0) {
    let d = P.pos.distanceTo(cam.position);
    const sd = spawnDist(); d = THREE.MathUtils.clamp(d * g0.d / Math.max(10, g.d), Math.max(.1, sd * .5), Math.max(1.5, sd * 4));                      // pinch: nearer / farther, staying under the fingers
    const a = toScreen(g0.x, g0.y, d), b = toScreen(g.x, g.y, d), off = P.pos.clone().sub(cam.position).normalize().multiplyScalar(d).add(cam.position);
    P.pos.copy(off).add(b.sub(a));                                                         // follows the fingers
    let tw = g.a - g0.a; if (tw > Math.PI) tw -= 2 * Math.PI; if (tw < -Math.PI) tw += 2 * Math.PI; if (!twOn) { tw0 += tw; if (Math.abs(tw0) > .21) twOn = true; } else turnBy(new THREE.Vector3(0, 0, 1), -tw);   // twist
    keepOn(); g0 = g; } }
  place(); });
const up = e => { const p = pts.get(e.pointerId); pts.delete(e.pointerId); g0 = gest();
  if (p && !pts.size) { const now = performance.now(), tap = Math.hypot(p.x - p.x0, p.y - p.y0) < 8 && now - p.t < 300;
    if (tap && now - lastTap < 350) { lastTap = 0; aim(); centre(); return; } if (tap) lastTap = now;
    if (P.q.angleTo(new THREE.Quaternion()) < 7 * Math.PI / 180) { P.q.identity(); place(); } } };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
$('#pvReset').addEventListener('click', () => { motionAsk(); aim(); centre(); });
/* snapshot: the live backdrop (camera picture, cropped the way it shows) with the product drawn over it, frozen on screen */
let shotBlob = null, shotUrl = '';
function snap() { if (!on || !P.model) return; const W = innerWidth, H = innerHeight, k = Math.min(devicePixelRatio || 1, 2);
  const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); const x = c.getContext('2d');
  if (mode === 'ar' && stream && video.videoWidth) { const vw = video.videoWidth, vh = video.videoHeight, sc = Math.max(c.width / vw, c.height / vh);
    x.drawImage(video, (c.width - vw * sc) / 2, (c.height - vh * sc) / 2, vw * sc, vh * sc); }
  else { const g = x.createRadialGradient(c.width / 2, c.height * .4, 0, c.width / 2, c.height * .4, Math.max(c.width, c.height) * .7); g.addColorStop(0, '#1d2526'); g.addColorStop(1, '#060808'); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); }
  draw(); x.drawImage(cv, 0, 0, c.width, c.height);   // (same task as the render, so the picture is still in the canvas)
  const img = shot.querySelector('img'); if (shotUrl) URL.revokeObjectURL(shotUrl); shotBlob = null;
  c.toBlob(b => { if (!b) return; shotBlob = b; shotUrl = URL.createObjectURL(b); img.src = shotUrl; shot.classList.remove('on'); void shot.offsetWidth; shot.classList.add('on'); }, 'image/jpeg', .92); }
function shotClose() { shot.classList.remove('on'); }
async function shotShare() { if (!shotBlob) return; const name = 'Vivint ' + ($('#pvName').textContent || 'PreView') + '.jpg', f = new File([shotBlob], name, { type: 'image/jpeg' });
  try { if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = shotUrl; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
$('#pvSnap').addEventListener('click', e => { e.stopPropagation(); snap(); });
shot.addEventListener('click', e => { const b = e.target.closest('button[data-s]'); if (!b) return; if (b.dataset.s === 'share') shotShare(); else shotClose(); });
let tipT = 0; function tip(show) { const t = $('#pvTip'); clearTimeout(tipT); t.classList.toggle('gone', !show); if (show) tipT = setTimeout(() => t.classList.add('gone'), 6000); }

/* ---------- on / off ---------- */
let on = false, raf = 0, hidden = false;
function loop() { raf = 0; if (!on || hidden) return; if (motion) { aim(); place(); } draw(); raf = requestAnimationFrame(loop); }
function setOn(v, k) {
  if (v) { let pk = k || P.k || (T.state && T.state.focus && T.state.focus.k) || 'dbcp'; if (pk === 'app') pk = 'dbcp';
    if (!on) { on = true; window.__pvOn = true; window.__paused = true; document.body.classList.add('pv'); fit(); setMode('ar'); }
    pick(pk); barPlace(); setTimeout(barPlace, 400); if (!raf) raf = requestAnimationFrame(loop); }
  else if (on) { on = false; shotClose(); giveBack(); window.__pvOn = false; want = false; camOff(); document.body.classList.remove('pv'); cancelAnimationFrame(raf); raf = 0;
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
/* (for tools/guards.py) push the product to m times its start distance, draw, and read the screen's colour at its middle */
function probe(m) { const d = spawnDist() * m; P.pos.copy(cam.position).addScaledVector(fwd(), d); place();
  const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'), v = P.pos.clone().project(cam);
  const X = Math.round((v.x + 1) / 2 * c.width) - 4, Y = Math.round((1 - v.y) / 2 * c.height) - 4;
  const grab = () => { draw(); x.clearRect(0, 0, c.width, c.height); x.drawImage(cv, 0, 0); return [...x.getImageData(X, Y, 9, 9).data]; };
  const a = grab(); P.model.visible = false; const b = grab(); P.model.visible = true; centre();
  let diff = 0; for (let i = 0; i < a.length; i++) diff += Math.abs(a[i] - b[i]); return diff / (a.length / 4); }   // 0 = the product is not on screen
T.pv = { setOn, pick, setMode, probe, /* which way the product's face and top point on the screen */ get look() { const c = cam.quaternion.clone().invert(), m = holder.quaternion.clone().multiply(P.q); if (base()) m.multiply(STAND); const L = P.k === 'fob' || P.k === 'water', f = L ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1), u = L ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0); return { face: f.applyQuaternion(m).applyQuaternion(c).toArray(), up: u.applyQuaternion(m).applyQuaternion(c).toArray() }; }, get model() { return P.model; }, /* (for tools/guards.py) */ get state() { return { on, mode, k: P.k, live: !!stream, motion, fov: cam.fov, P: { turn: +(P.q.angleTo(new THREE.Quaternion()) * 180 / Math.PI).toFixed(1), dist: +P.pos.distanceTo(cam.position).toFixed(3), wall: P.wall, pos: P.pos.toArray().map(v => +v.toFixed(3)), model: !!P.model } }; } };
if (window.parent !== window) parent.postMessage({ fpTour: 'pvReady' }, '*');
