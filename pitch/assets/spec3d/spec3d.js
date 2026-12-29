import * as THREE from 'three';
import { RoomEnvironment } from 'three';
/* ?k product, t size (s | l), d how many screen dots per page dot (the parent already counted its own zoom and the cap), y / p the angle it
   rests at (degrees), ly / lp how far it may turn from the front (0 = all the way round), f how much of the frame it fills */
const SP3V = 1, Q = new URLSearchParams(location.search), num = (k, d) => { const v = parseFloat(Q.get(k)); return isFinite(v) ? v : d; }, RAD = Math.PI / 180;
const K = Q.get('k'), T = Q.get('t') === 's' ? 's' : 'l', Y0 = num('y', 0) * RAD, P0 = num('p', 0) * RAD, LY = num('ly', 0) * RAD, LP = num('lp', 60) * RAD, FILL = num('f', .9);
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
async function load() { const get = t => fetch(`./${K}.${t}.jpg?v=${SP3V}`); let r = await get(T); if (!r.ok && T === 's') r = await get('l');   // (the artifact has no room for the phone copies: tools/art.py)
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

/* ---------- light, frame, turning ---------- */
let EXT = null, size = null, W = 0, H = 0, live = false; const S = { y: Y0, p: P0, vy: 0, vp: 0, to: null };
const clampY = v => LY ? Math.max(-LY, Math.min(LY, v)) : v, clampP = v => Math.max(-LP, Math.min(LP, v));
function fit() { if (!R || !size) return; W = innerWidth; H = innerHeight; if (!W || !H) return; R.setPixelRatio(num('d', 1)); R.setSize(W, H, false); cam.aspect = W / H;
  /* far enough that the product fits the frame at rest; a turn may use the air around it */
  const e = new THREE.Euler(P0, Y0, 0), m = new THREE.Matrix4().makeRotationFromEuler(e), v = new THREE.Vector3(); let x = 0, y = 0, z = 0; for (let i = 0; i < 8; i++) { v.set((i & 1 ? 1 : -1) * size[0] / 2, (i & 2 ? 1 : -1) * size[1] / 2, (i & 4 ? 1 : -1) * size[2] / 2).applyMatrix4(m); x = Math.max(x, Math.abs(v.x)); y = Math.max(y, Math.abs(v.y)); z = Math.max(z, Math.abs(v.z)); }
  const t = Math.tan(cam.fov * RAD / 2), d = Math.max(y / FILL / t, x / FILL / t / cam.aspect) + z * .6; cam.position.set(0, 0, d); cam.near = d / 20; cam.far = d * 4; cam.updateProjectionMatrix(); const near = d - z * .6; EXT = { w: Math.min(1, x / (t * cam.aspect * near)), h: Math.min(1, y / (t * near)) }; kick(); }
function draw() { rig.rotation.set(S.p, S.y, 0); R.render(scene, cam); }
let last = 0;
function step(now) { raf = 0; if (freed || !R || document.hidden) return; const dt = Math.min(.04, (now - last) / 1000 || .016); last = now; let go = !!drag;
  if (S.to) { const a = 1 - Math.exp(-dt * 9), dy = S.to.y - S.y, dp = S.to.p - S.p; S.y += dy * a; S.p += dp * a; if (Math.abs(dy) + Math.abs(dp) < .002) { S.y = S.to.y; S.p = S.to.p; S.to = null; moved(false); } else go = true; }
  else if (!drag && (Math.abs(S.vy) > .02 || Math.abs(S.vp) > .02)) { S.y = clampY(S.y + S.vy * dt); S.p = clampP(S.p + S.vp * dt); const f = Math.exp(-dt * 4.2); S.vy *= f; S.vp *= f; go = true; }
  draw(); if (!live) { live = true; tell('live', EXT); } if (go) raf = requestAnimationFrame(step); }
function kick() { if (!raf && !freed && R && size) { last = performance.now(); raf = requestAnimationFrame(step); } }
let isMoved = false; function moved(v) { if (v !== isMoved) { isMoved = v; tell('moved', { on: v }); } }
function reset() { S.vy = S.vp = 0; const turn = Math.PI * 2; S.y = Y0 + ((S.y - Y0 + Math.PI) % turn + turn) % turn - Math.PI; S.to = { y: Y0, p: P0 }; kick(); }

/* a finger on the product turns it. Next to it, or two fingers, the page gets the touch (scroll, swipe, pinch) */
let drag = null, tap = 0; const ray = new THREE.Raycaster(), sph = new THREE.Vector3();
const hit = (x, y) => { ray.setFromCamera(new THREE.Vector2(x / W * 2 - 1, 1 - y / H * 2), cam); rig.updateMatrixWorld(true); const b = new THREE.Box3(new THREE.Vector3(...size).multiplyScalar(-.5), new THREE.Vector3(...size).multiplyScalar(.5)).expandByScalar(Math.max(...size) * .08), r = ray.ray.clone().applyMatrix4(rig.matrixWorld.clone().invert()); return !!r.intersectBox(b, sph); };
window.SP3I = { hit: (x, y) => !!size && !freed && hit(x, y), reset,
  down(x, y) { S.to = null; S.vy = S.vp = 0; drag = { x, y, t: performance.now(), x0: x, y0: y }; kick(); },
  move(x, y) { if (!drag) return; const now = performance.now(), dt = Math.max(8, now - drag.t) / 1000, k = 3.4 / Math.max(220, Math.min(W, H)), dy = (x - drag.x) * k, dp = (y - drag.y) * k; S.y = clampY(S.y + dy); S.p = clampP(S.p + dp); S.vy = .6 * dy / dt + .4 * S.vy; S.vp = .6 * dp / dt + .4 * S.vp; const top = 7; S.vy = Math.max(-top, Math.min(top, S.vy)); S.vp = Math.max(-top, Math.min(top, S.vp)); drag.x = x; drag.y = y; drag.t = now; if (Math.hypot(x - drag.x0, y - drag.y0) > 6) moved(true); kick(); },
  up() { if (!drag) return; const d = drag; drag = null; if (performance.now() - d.t > 90) S.vy = S.vp = 0; const now = Date.now(); if (Math.hypot(d.x - d.x0, d.y - d.y0) < 8) { if (now - tap < 320) { tap = 0; reset(); } else tap = now; } kick(); },
  /* an estimate of the graphics memory it holds, MB (tools/spec3d/memcheck.py) */
  mem: () => { let g = 0, t = 0; const seen = new Set(); scene.traverse(o => { if (o.geometry) for (const a of [...Object.values(o.geometry.attributes), o.geometry.index]) if (a) g += a.array.byteLength; for (const m of [].concat(o.material || [])) for (const k in m) { const x = m[k]; if (x && x.isTexture && x.image && !seen.has(x.image)) { seen.add(x.image); t += x.image.width * x.image.height * 4 * 1.333; } } });
    const e = scene.environment; if (e && e.image) t += e.image.width * e.image.height * 8; const c = R.domElement, f = c.width * c.height * (4 * 2 + 4 + 32); return { shape: g / 1e6, pictures: t / 1e6, frame: f / 1e6, total: (g + t + f) / 1e6 }; },
  state: () => ({ y: S.y / RAD, p: S.p / RAD, tris: R ? R.info.render.triangles : 0, geo: R ? R.info.memory.geometries : 0, tex: R ? R.info.memory.textures : 0, w: R ? R.domElement.width : 0, h: R ? R.domElement.height : 0, freed }) };
document.addEventListener('visibilitychange', kick); addEventListener('resize', fit);

(async () => { try {
  R = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'default', failIfMajorPerformanceCaveat: false }); document.body.appendChild(R.domElement);
  R.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!freed) fail('context lost'); });
  R.setClearColor(0, 0); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.outputColorSpace = THREE.SRGBColorSpace; R.debug.checkShaderErrors = false;
  const pm = new THREE.PMREMGenerator(R), room = new RoomEnvironment(); scene.environment = pm.fromScene(room, .04).texture; pm.dispose(); room.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); scene.environmentIntensity = .5;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3f44, .35)); const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(-1, 1.4, 1.2); const fill = new THREE.DirectionalLight(0xdfe8ff, .3); fill.position.set(1.2, .2, .8); scene.add(key, fill);
  const J = await load(); if (freed || !J) return; size = J.size; fit();
} catch (e) { fail(e); } })();
