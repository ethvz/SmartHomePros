import * as THREE from 'three';
import { RoomEnvironment } from 'three';
/* ?k product, d how many screen dots per page dot (the parent already counted its own zoom and the cap), ly / lp how far it may turn from the
   front (0 = all the way round). Where it stands and which way it faces comes from the page, every frame it moves: SP3I.put. */
const SP3V = 4, Q = new URLSearchParams(location.search), num = (k, d) => { const v = parseFloat(Q.get(k)); return isFinite(v) ? v : d; }, RAD = Math.PI / 180;
const K = Q.get('k'), LY = num('ly', 0) * RAD, LP = num('lp', 60) * RAD;
const tell = (ph, o) => { try { parent.postMessage(Object.assign({ fpSp3: ph, k: K }, o), '*'); } catch (e) {} };
let R = null, freed = false, raf = 0;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, .01, 20), rig = new THREE.Group(); scene.add(rig);

function free() { if (freed) return; freed = true; cancelAnimationFrame(raf); const seen = new Set();
  const tex = t => { if (!t || !t.isTexture || seen.has(t)) return; seen.add(t); const i = t.image; t.dispose(); if (i && i.close) i.close(); };
  scene.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.geometry = null; } for (const m of [].concat(o.material || [])) if (!seen.has(m)) { seen.add(m); for (const k in m) tex(m[k]); m.dispose(); } }); tex(scene.environment); scene.environment = null; scene.clear();
  if (R) { const c = R.domElement; R.renderLists.dispose(); R.dispose(); R.forceContextLoss(); c.width = c.height = 1; c.remove(); R = null; } }
window.__free = free; addEventListener('pagehide', free);
const fail = e => { console.warn('spec3d', K, e); free(); tell('fail'); };

/* ---------- the product file (named .jpg like the 3D Home's packs: every host serves that; tools/spec3d/bake.py) ---------- */
async function load() { const r = await fetch(`./${K}.l.jpg?v=${SP3V}`);
  if (!r.ok) throw new Error('file ' + r.status);
  const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); if (freed) return;
  const n = new DataView(buf).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), B = 4 + n, at = (C, [o, c]) => new C(buf.slice(B + o, B + o + c * C.BYTES_PER_ELEMENT));
  const imgs = await Promise.all(J.tex.map(t => createImageBitmap(new Blob([new Uint8Array(buf, B + t.b[0], t.b[1])], { type: 'image/webp' }), { imageOrientation: 'flipY', premultiplyAlpha: 'none' }))); if (freed) { imgs.forEach(i => i.close()); return; }
  const tx = d => { const t = new THREE.Texture(imgs[d.i]); t.repeat.set(...d.r); t.offset.set(...d.o); t.center.set(...d.c); t.rotation = d.a; [t.wrapS, t.wrapT] = d.w; t.colorSpace = d.s; t.flipY = false; t.anisotropy = 4; t.needsUpdate = true; return t; };
  const mats = J.mats.map((d, i) => { const m = new THREE[d.t](); for (const k in d.p) { const v = d.p[k]; if (v && v.x) m[k] = tx(v.x); else if (v && v.c) m[k] = new THREE.Color().fromArray(v.c); else if (v && v.v) m[k] = new THREE.Vector2().fromArray(v.v); else m[k] = v; }
    if (m.transparent && m.map && !m.polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; }   // (printed labels lie on the surface)
    if (d.h) { const put = (s, c) => { for (const n in c) if (n !== 'pre') s = s.replace(`#include <${n}>`, () => c[n]); return (c.pre || '') + s; };
      m.onBeforeCompile = s => { for (const n in d.h.u) { const u = d.h.u[n]; s.uniforms[n] = { value: u.c ? new THREE.Color().fromArray(u.c) : u.v ? (u.v.length === 2 ? new THREE.Vector2(...u.v) : u.v.length === 3 ? new THREE.Vector3(...u.v) : new THREE.Vector4(...u.v)) : u.n }; }
        s.vertexShader = put(s.vertexShader, d.h.v); s.fragmentShader = put(s.fragmentShader, d.h.f); }; m.customProgramCacheKey = () => K + i; } return m; });
  const inner = new THREE.Group(); inner.position.set(-J.c[0], -J.c[1], -J.c[2]); rig.add(inner);
  for (const p of J.parts) { const g = new THREE.BufferGeometry(), o = new THREE.Mesh(g, mats[p.m]); let P = at(Uint16Array, p.P);
    if (p.M) { const F = new Float32Array(P.length / 4 * 3); for (let i = 0; i < P.length / 4; i++) for (let c = 0; c < 3; c++) F[i * 3 + c] = p.lo[c] + P[i * 4 + c] / 65535 * p.span; g.setAttribute('position', new THREE.BufferAttribute(F, 3)); o.matrixAutoUpdate = false; o.matrix.fromArray(p.M); }   // (its shader lines read real measurements)
    else { g.setAttribute('position', new THREE.BufferAttribute(P, 4, true)); o.position.fromArray(p.lo); o.scale.setScalar(p.span); }
    g.setAttribute('normal', new THREE.BufferAttribute(at(Int8Array, p.N), 4, true)); if (p.U) g.setAttribute('uv', new THREE.BufferAttribute(at(Float32Array, p.U), 2)); if (p.C) g.setAttribute('color', new THREE.BufferAttribute(at(Uint8Array, p.C), 4, true));
    g.setIndex(new THREE.BufferAttribute(at(p.w === 2 ? Uint16Array : Uint32Array, p.I), 1)); o.frustumCulled = false; o.renderOrder = p.ro; inner.add(o); }
  return J; }

/* ---------- the photo studio (the Outdoor Cameras; the other products follow): light like Vivint's own renders ----------
   One reflection picture: a dark room with a big soft light above, and a tall one on each side with a slanted edge, so the glossy face carries a
   grey sweep that moves as it turns and the dark edges get a bright rim. A key light throws one soft shadow, so the head shades the mount. */
const STUDIO = K === 'ocp' || K === 'ocspot';
function studio() { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 64, 48), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false,
  vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec3 d; float s(float a, float b, float x) { return smoothstep(a, b, x); }
void main() { vec3 n = normalize(d); float up = degrees(asin(n.y)), az = degrees(atan(n.x, n.z)), a = abs(az);
  float room = mix(.03, .12, s(-60., 60., up));
  float top = s(48., 75., up) * 1.5;
  float t = a - up * .3 + (az < 0. ? 0. : 8.), side = s(107., 112., t) * (1. - s(128., 150., a)) * s(-75., -55., up) * (1. - s(44., 64., up)) * (az < 0. ? 2.6 : 2.3);
  float front = s(-10., 25., up) * (1. - s(30., 70., a)) * .34;
  gl_FragColor = vec4(vec3(room + top + side + front), 1.); }` }))); return s; }
function stage(key, fill) { const r = Math.hypot(...size) / 2; scene.traverse(o => { if (o.isHemisphereLight) o.intensity = .12; if (o.isMesh) { o.castShadow = o.receiveShadow = true; const m = o.material;
    if (m.color && m.roughness < .1 && m.color.getHex() === 0) { m.specularIntensity = 1; m.specularColor.set(0xffffff); m.envMapIntensity = 4; m.roughness = 0; } } });
  key.intensity = 1.25; key.position.set(-1.1, 1.5, 1.5).multiplyScalar(r * 2); fill.intensity = .35; key.castShadow = true; key.shadow.mapSize.set(1024, 1024); const c = key.shadow.camera; c.left = c.bottom = -r * 1.02; c.right = c.top = r * 1.02; c.near = r * .5; c.far = r * 8; key.shadow.normalBias = r * .004; key.shadow.bias = -.0004; key.shadow.radius = 5;
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; }

/* ---------- light, frame, turning ---------- */
/* the product inside one square as wide as the ball it turns in, always seen from the same distance: its starting pictures and the iPhones' turn
   (tools/spec3d/turn.py) are drawn the same way, so one can take the other's place without anything moving */
let size = null, W = 0, H = 0, B = null; const S = { y: 0, p: 0, vy: 0, vp: 0, to: null };
const far = () => Math.hypot(...size) / 2 / Math.sin(cam.fov * RAD / 2) * 1.02;
const clampY = v => LY && B ? Math.max(-LY - B.y, Math.min(LY - B.y, v)) : v, clampP = v => B ? Math.max(-LP - B.p, Math.min(LP - B.p, v)) : v;
function look() { const d = far(); cam.aspect = 1; cam.position.set(0, 0, d); cam.near = d / 20; cam.far = d * 4; }
function fit() { if (!R || !size) return; W = innerWidth; H = innerHeight; if (!W || !H) return; R.setPixelRatio(num('d', 1)); R.setSize(W, H, false); if (B) draw(); }
function draw() { if (!B || !R) return; look(); cam.setViewOffset(B.s, B.s, B.s / 2 - B.x, B.s / 2 - B.cy, W, H); cam.updateProjectionMatrix(); rig.rotation.set(B.p + S.p, B.y + S.y, B.r); R.render(scene, cam); }
let last = 0;
function step(now) { raf = 0; if (freed || !R || document.hidden) return; const dt = Math.min(.04, (now - last) / 1000 || .016); last = now; let go = !!drag;
  if (S.to) { const a = 1 - Math.pow(.8, dt * 60); S.y -= S.y * a; S.p -= S.p * a; if (Math.abs(S.y) + Math.abs(S.p) < .002) { S.y = S.p = 0; S.to = null; } else go = true; }
  else if (!drag && (Math.abs(S.vy) > .02 || Math.abs(S.vp) > .02)) { S.y = clampY(S.y + S.vy * dt); S.p = clampP(S.p + S.vp * dt); const f = Math.exp(-dt * 4.2); S.vy *= f; S.vp *= f; go = true; }
  draw(); if (go) raf = requestAnimationFrame(step); }
function kick() { if (!raf && !freed && R && size && B) { last = performance.now(); raf = requestAnimationFrame(step); } }
let isMoved = false; function moved(v) { if (v !== isMoved) { isMoved = v; tell('moved', { on: v }); } }
function reset() { S.vy = S.vp = 0; drag = null; const turn = Math.PI * 2; S.y = ((S.y + Math.PI) % turn + turn) % turn - Math.PI; S.to = 1; moved(false); kick(); }

/* a finger on the product turns it. Next to it, or two fingers, the page gets the touch (scroll, swipe, pinch) */
let drag = null;
window.SP3I = { reset,
  /* x, cy: the middle of its square in this frame; s: how wide the square is; y, p, r: turn, tilt and roll in degrees. Draws at once. */
  put(o) { if (freed || !size) return false; B = { x: o.x, cy: o.cy, s: o.s, y: o.y * RAD, p: o.p * RAD, r: o.r * RAD }; if (!raf) draw(); return true; },
  down(x, y) { S.to = null; S.vy = S.vp = 0; drag = { x, y, t: performance.now(), x0: x, y0: y }; kick(); },
  move(x, y) { if (!drag) return; const now = performance.now(), dt = Math.max(8, now - drag.t) / 1000, k = .0045,   /* (as fast as the Smart Hub turns) */
     dy = (x - drag.x) * k, dp = (y - drag.y) * k; S.y = clampY(S.y + dy); S.p = clampP(S.p + dp); S.vy = .6 * dy / dt + .4 * S.vy; S.vp = .6 * dp / dt + .4 * S.vp; const top = 7; S.vy = Math.max(-top, Math.min(top, S.vy)); S.vp = Math.max(-top, Math.min(top, S.vp)); drag.x = x; drag.y = y; drag.t = now; if (Math.hypot(x - drag.x0, y - drag.y0) > 6) moved(true); kick(); },
  up() { if (!drag) return; const d = drag; drag = null; if (performance.now() - d.t > 90) S.vy = S.vp = 0; kick(); },
  /* an estimate of the graphics memory it holds, MB (tools/spec3d/memcheck.py) */
  mem: () => { let g = 0, t = 0; const seen = new Set(); if (STUDIO) t += 1024 * 1024 * 8;   /* (the shadow: its picture and its depth) */ scene.traverse(o => { if (o.geometry) for (const a of [...Object.values(o.geometry.attributes), o.geometry.index]) if (a) g += a.array.byteLength; for (const m of [].concat(o.material || [])) for (const k in m) { const x = m[k]; if (x && x.isTexture && x.image && !seen.has(x.image)) { seen.add(x.image); t += x.image.width * x.image.height * 4 * 1.333; } } });
    const e = scene.environment; if (e && e.image) t += e.image.width * e.image.height * 8; const c = R.domElement, f = c.width * c.height * (4 * 2 + 4 + 32); return { shape: g / 1e6, pictures: t / 1e6, frame: f / 1e6, total: (g + t + f) / 1e6 }; },
  /* one picture at one angle, the square filling the frame (tools/spec3d/turn.py) */
  pose: (y, p, r = 0) => { if (!size || freed) return null; look(); cam.clearViewOffset(); cam.updateProjectionMatrix(); rig.rotation.set(p * RAD, y * RAD, r * RAD); R.render(scene, cam); return R.domElement; },
  state: () => ({ y: ((B ? B.y : 0) + S.y) / RAD, p: ((B ? B.p : 0) + S.p) / RAD, turned: isMoved, tris: R ? R.info.render.triangles : 0, geo: R ? R.info.memory.geometries : 0, tex: R ? R.info.memory.textures : 0, w: R ? R.domElement.width : 0, h: R ? R.domElement.height : 0, freed }) };
document.addEventListener('visibilitychange', kick); addEventListener('resize', fit);

(async () => { try {
  R = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'default', failIfMajorPerformanceCaveat: false }); document.body.appendChild(R.domElement);
  R.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!freed) fail('context lost'); });
  R.setClearColor(0, 0); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.outputColorSpace = THREE.SRGBColorSpace; R.debug.checkShaderErrors = false;
  const pm = new THREE.PMREMGenerator(R), room = STUDIO ? studio() : new RoomEnvironment(); scene.environment = pm.fromScene(room, .04).texture; pm.dispose(); room.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); scene.environmentIntensity = STUDIO ? 1 : .5;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3f44, .35)); const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(-1, 1.4, 1.2); const fill = new THREE.DirectionalLight(0xdfe8ff, .3); fill.position.set(1.2, .2, .8); scene.add(key, fill);
  const J = await load(); if (freed || !J) return; size = J.size; if (STUDIO) stage(key, fill); fit(); tell('ready');
} catch (e) { fail(e); } })();
