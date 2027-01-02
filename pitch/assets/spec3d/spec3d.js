import * as THREE from 'three';
import { RoomEnvironment } from 'three';
/* ?k product, d how many screen dots per page dot (the parent already counted its own zoom and the cap), ly / lp how far it may turn from the
   front (0 = all the way round). Where it stands and which way it faces comes from the page, every frame it moves: SP3I.put. */
const SP3V = 12, Q = new URLSearchParams(location.search), num = (k, d) => { const v = parseFloat(Q.get(k)); return isFinite(v) ? v : d; }, RAD = Math.PI / 180;
const K = Q.get('k'), STUDIO = K === 'ocp' || K === 'ocspot', LY = num('ly', 0) * RAD, LP = num('lp', 60) * RAD;
const tell = (ph, o) => { try { parent.postMessage(Object.assign({ fpSp3: ph, k: K }, o), '*'); } catch (e) {} };
let R = null, freed = false, raf = 0;
const inner = new THREE.Group(), extra = new THREE.Group();   /* the product, and what can be added to it (the Spotlight) */
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, .01, 20), rig = new THREE.Group(); scene.add(rig);

function free() { if (freed) return; freed = true; cancelAnimationFrame(raf); const seen = new Set();
  const tex = t => { if (!t || !t.isTexture || seen.has(t)) return; seen.add(t); const i = t.image; t.dispose(); if (i && i.close) i.close(); };
  scene.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.geometry = null; } for (const m of [].concat(o.material || [])) if (!seen.has(m)) { seen.add(m); for (const k in m) tex(m[k]); m.dispose(); } }); tex(scene.environment); scene.environment = null; if (veil) { veil.s.children[0].geometry.dispose(); veil.d.dispose(); veil.m.dispose(); } scene.clear();
  if (R) { const c = R.domElement; R.renderLists.dispose(); R.dispose(); R.forceContextLoss(); c.width = c.height = 1; c.remove(); R = null; } }
window.__free = free; addEventListener('pagehide', free);
const fail = e => { console.warn('spec3d', K, e); free(); tell('fail'); };

/* ---------- the product file (named .jpg like the 3D Home's packs: every host serves that; tools/spec3d/bake.py) ---------- */
async function load() { const r = await fetch(`./${STUDIO ? 'ocspot' : K}.l.jpg?v=${SP3V}`);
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
  inner.position.set(-J.c[0], -J.c[1], -J.c[2]); rig.add(inner, extra);
  
  for (const p of J.parts) { const g = new THREE.BufferGeometry(), o = new THREE.Mesh(g, mats[p.m]); let P = at(Uint16Array, p.P);
    if (p.M) { const F = new Float32Array(P.length / 4 * 3); for (let i = 0; i < P.length / 4; i++) for (let c = 0; c < 3; c++) F[i * 3 + c] = p.lo[c] + P[i * 4 + c] / 65535 * p.span; g.setAttribute('position', new THREE.BufferAttribute(F, 3)); o.matrixAutoUpdate = false; o.matrix.fromArray(p.M); }   // (its shader lines read real measurements)
    else { g.setAttribute('position', new THREE.BufferAttribute(P, 4, true)); o.position.fromArray(p.lo); o.scale.setScalar(p.span); }
    g.setAttribute('normal', new THREE.BufferAttribute(at(Int8Array, p.N), 4, true)); if (p.U) g.setAttribute('uv', new THREE.BufferAttribute(at(Float32Array, p.U), 2)); if (p.C) g.setAttribute('color', new THREE.BufferAttribute(at(Uint8Array, p.C), 4, true));
    g.setIndex(new THREE.BufferAttribute(at(p.w === 2 ? Uint16Array : Uint32Array, p.I), 1)); o.frustumCulled = false; o.renderOrder = p.ro; (J.mats[p.m].x ? extra : inner).add(o); }
  return J; }

/* ---------- the photo studio (the Outdoor Cameras; the other products follow): light like Vivint's own renders ----------
   One reflection picture: a dark room with a big soft light above, and a tall one on each side with a slanted edge, so the glossy face carries a
   grey sweep that moves as it turns and the dark edges get a bright rim. Two lights, one at each side like those pictures: the side the camera faces
   lights its front, the head's shadow falls past the mount and only the collar shades it, with a wide soft edge (SOFT). */
function studio() { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 64, 48), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false,
  vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec3 d; float s(float a, float b, float x) { return smoothstep(a, b, x); }
void main() { vec3 n = normalize(d); float up = degrees(asin(n.y)), az = degrees(atan(n.x, n.z)), a = abs(az);
  float room = mix(.03, .12, s(-60., 60., up));
  float top = s(48., 75., up) * 1.5;
  float t = a - up * .3 + (az < 0. ? 0. : 8.), side = s(107., 112., t) * (1. - s(128., 150., a)) * s(-75., -55., up) * (1. - s(44., 64., up)) * (az < 0. ? 2.6 : 2.3);
  float front = s(-10., 25., up) * (1. - s(30., 70., a)) * .27;
  gl_FragColor = vec4(vec3(room + top + side + front), 1.); }` }))); return s; }
function stage(key, fill) { const r = Math.hypot(...size) / 2; scene.traverse(o => { if (o.isHemisphereLight) o.intensity = .12; if (o.isMesh) { o.castShadow = o.receiveShadow = true; const m = o.material;
    if (m.color && m.roughness < .1 && m.color.getHex() === 0) { m.specularIntensity = 1; m.specularColor.set(0xffffff); m.envMapIntensity = 4; m.roughness = 0; } } });
  fill.intensity = key.intensity = KEY[2]; const c0 = Math.cos(KEY[1] * RAD);
  [[key, -1], [fill, 1]].forEach(([l, side]) => { l.color.set(0xffffff); l.position.set(side * Math.sin(KEY[0] * RAD) * c0, Math.sin(KEY[1] * RAD), Math.cos(KEY[0] * RAD) * c0).multiplyScalar(r * 4); l.castShadow = true;
    const h = l.shadow, c = h.camera; h.mapSize.set(768, 768); c.left = c.bottom = -r * 1.05; c.right = c.top = r * 1.05; c.near = r * 2; c.far = r * 6; h.radius = SOFT / (r * 2.1 / 768); h.normalBias = SOFT * .35; h.bias = -.0015; });
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; }
const KEY = [95, 14, 2.5], SOFT = .008;   /* the two lights: degrees round from the front, degrees up, how strong; the shadow's edge in metres */
if (STUDIO) { const n = 'shadowmap_pars_fragment', C = THREE.ShaderChunk, t = C[n], a = t.indexOf('shadow = (', t.indexOf('defined( SHADOWMAP_TYPE_PCF )')), b = t.indexOf('( 1.0 / 17.0 );', a);   /* 28 looks spread over a disc, not 17 on a cross */
  if (a > 0 && b > 0) C[n] = t.slice(0, a) + `shadow = 0.; for (int i = 0; i < 28; i++) { float k = float(i) + .5, q = k * 2.39996323; shadow += texture2DCompare(shadowMap, shadowCoord.xy + vec2(cos(q), sin(q)) * sqrt(k / 28.) * texelSize * shadowRadius, shadowCoord.z); } shadow /= 28.;` + t.slice(b + 15); }

/* ---------- light, frame, turning ---------- */
/* the product inside one square as wide as the ball it turns in, always seen from the same distance: its starting pictures and the iPhones' turn
   (tools/spec3d/turn.py) are drawn the same way, so one can take the other's place without anything moving */
let size = null, W = 0, H = 0, B = null; const S = { y: 0, p: 0, vy: 0, vp: 0, to: null };
const far = () => Math.hypot(...size) / 2 / Math.sin(cam.fov * RAD / 2) * 1.02;
/* the Outdoor Camera with or without the Spotlight (m: 1 or 0, or on the way): the eye and the product never move, only the window onto them does,
   closer and higher for the camera alone. So the camera itself looks exactly the same in both, and the Spotlight can come and go beside it */
let M = K === 'ocp' ? 0 : 1, ENDS = null;
function mix(m) { M = m; const d = Math.max(0, Math.min(1, (m - .22) / .66)), o = d * d * (3 - 2 * d); extra.position.set(inner.position.x, inner.position.y - .03 * (1 - o), inner.position.z); FADE = o; extra.visible = o > .001; }
let FADE = 1, veil = null;
/* that window, as a part of the whole square: its middle across and down, and how wide (y, p in radians) */
function part(m, y, p, r) { if (!ENDS || m === 1) return [0, 0, 1]; const [a, b] = ENDS, e = far(), v = new THREE.Vector3(...a.c).sub(new THREE.Vector3(...b.c)).multiplyScalar(1 - m).applyEuler(new THREE.Euler(p, y, r)), q = e / (e - v.z), h = Math.hypot(...a.size), g = Math.hypot(...b.size), w = 2 * e * Math.tan(cam.fov * RAD / 2); return [v.x * q / w, -v.y * q / w, (h + (g - h) * m) / g * (q + (1 - q) * m)]; }
const clampY = v => LY && B ? Math.max(-LY - B.y, Math.min(LY - B.y, v)) : v, clampP = v => B ? Math.max(-LP - B.p, Math.min(LP - B.p, v)) : v;
function look() { const d = far(); cam.aspect = 1; cam.position.set(0, 0, d); cam.near = d / 20; cam.far = d * 4; }
function fit() { if (!R || !size) return; W = innerWidth; H = innerHeight; if (!W || !H) return; R.setPixelRatio(num('d', 1)); R.setSize(W, H, false); if (B) draw(); }
function draw() { if (!B || !R) return; look(); const [u, v, k] = part(M, B.y + S.y, B.p + S.p, B.r), q = B.s / k; cam.setViewOffset(q, q, q * (.5 + u) - B.x, q * (.5 + v) - B.cy, W, H); cam.updateProjectionMatrix(); rig.rotation.set(B.p + S.p, B.y + S.y, B.r); show(); if (SP3I.onturn) SP3I.onturn(); }
/* the Spotlight fades as one solid thing: everything is drawn, then all that is not the camera is taken down to FADE, with one sheet behind the camera's own shape */
function show() { R.render(scene, cam); if (!ENDS || FADE <= .001 || FADE >= .999) return;
  if (!veil) { veil = { s: new THREE.Scene(), c: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), d: new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), m: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor }) }; const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), veil.m); q.position.z = -.99999; q.frustumCulled = false; veil.s.add(q); }
  veil.m.opacity = FADE; R.autoClear = false; R.shadowMap.autoUpdate = false; R.clearDepth(); extra.visible = false; scene.overrideMaterial = veil.d; R.render(scene, cam); scene.overrideMaterial = null; extra.visible = true; R.render(veil.s, veil.c); R.autoClear = R.shadowMap.autoUpdate = true; }
let last = 0;
function step(now) { raf = 0; if (freed || !R || document.hidden) return; const dt = Math.min(.04, (now - last) / 1000 || .016); last = now; let go = !!drag;
  if (S.to) { const a = 1 - Math.pow(.8, dt * 60); S.y -= S.y * a; S.p -= S.p * a; if (Math.abs(S.y) + Math.abs(S.p) < .002) { S.y = S.p = 0; S.to = null; } else go = true; }
  else if (!drag && (Math.abs(S.vy) > .02 || Math.abs(S.vp) > .02)) { S.y = clampY(S.y + S.vy * dt); S.p = clampP(S.p + S.vp * dt); const f = Math.exp(-dt * 4.2); S.vy *= f; S.vp *= f; go = true; }
  draw(); if (go) raf = requestAnimationFrame(step); else if (SP3I.onrest) SP3I.onrest(); }
function kick() { if (!raf && !freed && R && size && B) { last = performance.now(); raf = requestAnimationFrame(step); } }
let isMoved = false; function moved(v) { if (v !== isMoved) { isMoved = v; tell('moved', { on: v }); } }
function reset() { S.vy = S.vp = 0; drag = null; const turn = Math.PI * 2; S.y = ((S.y + Math.PI) % turn + turn) % turn - Math.PI; S.to = 1; moved(false); kick(); }

/* a finger on the product turns it. Next to it, or two fingers, the page gets the touch (scroll, swipe, pinch) */
let drag = null;
window.SP3I = { reset, fit,
  /* x, cy: the middle of its square in this frame; s: how wide the square is; y, p, r: turn, tilt and roll in degrees. Draws at once. */
  put(o) { if (freed || !size) return false; B = { x: o.x, cy: o.cy, s: o.s, y: o.y * RAD, p: o.p * RAD, r: o.r * RAD }; if (ENDS && o.m != null && o.m !== M) mix(o.m); if (!raf) draw(); return true; },
  down(x, y) { S.to = null; S.vy = S.vp = 0; drag = { x, y, t: performance.now(), x0: x, y0: y }; kick(); },
  move(x, y) { if (!drag) return; const now = performance.now(), dt = Math.max(8, now - drag.t) / 1000, k = .0045,   /* (as fast as the Smart Hub turns) */
     dy = (x - drag.x) * k, dp = (y - drag.y) * k; S.y = clampY(S.y + dy); S.p = clampP(S.p + dp); S.vy = .6 * dy / dt + .4 * S.vy; S.vp = .6 * dp / dt + .4 * S.vp; const top = 7; S.vy = Math.max(-top, Math.min(top, S.vy)); S.vp = Math.max(-top, Math.min(top, S.vp)); drag.x = x; drag.y = y; drag.t = now; if (Math.hypot(x - drag.x0, y - drag.y0) > 6) moved(true); kick(); },
  up() { if (!drag) return; const d = drag; drag = null; if (performance.now() - d.t > 90) S.vy = S.vp = 0; kick(); },
  /* an estimate of the graphics memory it holds, MB (tools/spec3d/memcheck.py) */
  mem: () => { let g = 0, t = 0; const seen = new Set(); if (STUDIO) t += 2 * 768 * 768 * 8;   /* (the two shadows: a picture and a depth each) */ scene.traverse(o => { if (o.geometry) for (const a of [...Object.values(o.geometry.attributes), o.geometry.index]) if (a) g += a.array.byteLength; for (const m of [].concat(o.material || [])) for (const k in m) { const x = m[k]; if (x && x.isTexture && x.image && !seen.has(x.image)) { seen.add(x.image); t += x.image.width * x.image.height * 4 * 1.333; } } });
    const e = scene.environment; if (e && e.image) t += e.image.width * e.image.height * 8; const c = R.domElement, f = c.width * c.height * (4 * 2 + 4 + 32); return { shape: g / 1e6, pictures: t / 1e6, frame: f / 1e6, total: (g + t + f) / 1e6 }; },
  /* one picture at one angle, the square filling the frame (tools/spec3d/turn.py) */
  pose: (y, p, r = 0) => { if (!size || freed) return null; look(); const [u, v, k] = part(M, y * RAD, p * RAD, r * RAD), n = 1000; cam.setViewOffset(n, n, n * (.5 + u - k / 2), n * (.5 + v - k / 2), n * k, n * k); cam.updateProjectionMatrix(); rig.rotation.set(p * RAD, y * RAD, r * RAD); show(); return R.domElement; },
  /* the outline as it stands now: n bands from top to bottom, each [top, bottom, left, right] in this frame's px (sp3.js: only the product takes a finger) */
  bands(n) { if (!B || !size || freed) return []; look(); scene.updateMatrixWorld(true); cam.updateMatrixWorld(); const mv = new THREE.Matrix4(), v = new THREE.Vector3(), L = []; let lo = 1e9, hi = -1e9;
    scene.traverseVisible(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position, ix = o.geometry.index, q = new Float32Array(p.count * 2); mv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(o.matrixWorld); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mv); q[2 * i] = (v.x + 1) / 2 * W; const y = q[2 * i + 1] = (1 - v.y) / 2 * H; if (y < lo) lo = y; if (y > hi) hi = y; } L.push([q, ix ? ix.array : null, p.count]); });
    const h = (hi - lo) / n, R = Array.from({ length: n }, (_, i) => [lo + i * h, lo + (i + 1) * h, 1e9, -1e9]); if (!(h > 0)) return [];
    for (const [q, ix, c] of L) { const m = ix ? ix.length : c; for (let i = 0; i < m; i += 3) for (let k = 0; k < 3; k++) { const a = ix ? ix[i + k] : i + k, b = ix ? ix[i + (k + 1) % 3] : i + (k + 1) % 3; let x0 = q[2 * a], y0 = q[2 * a + 1], x1 = q[2 * b], y1 = q[2 * b + 1]; if (y0 > y1) [x0, y0, x1, y1] = [x1, y1, x0, y0];
      for (let j = Math.max(0, Math.floor((y0 - lo) / h)); j < n && R[j][0] <= y1; j++) { const r = R[j], f = y => y1 === y0 ? x0 : x0 + (x1 - x0) * (Math.min(y1, Math.max(y0, y)) - y0) / (y1 - y0), u = f(r[0]), w = f(r[1]); r[2] = Math.min(r[2], u, w); r[3] = Math.max(r[3], u, w); } } }
    return R.filter(r => r[3] > r[2]); },
  /* where the camera alone stands in the picture with the Spotlight, at one angle: across, down, how big (tools/spec3d/turn.py) */
  where: (y, p) => part(0, y * RAD, p * RAD, 0),
  state: () => ({ m: M, y: ((B ? B.y : 0) + S.y) / RAD, p: ((B ? B.p : 0) + S.p) / RAD, turned: isMoved, tris: R ? R.info.render.triangles : 0, geo: R ? R.info.memory.geometries : 0, tex: R ? R.info.memory.textures : 0, progs: R && R.info.programs ? R.info.programs.length : 0, warm: window.__warm || null, w: R ? R.domElement.width : 0, h: R ? R.domElement.height : 0, freed }) };
document.addEventListener('visibilitychange', kick); addEventListener('resize', fit);

/* The shaders and pictures are made one at a time, with a pause between, before the product shows. This frame shares its thread with Fast
   Pitch, and Safari waits for a shader on that thread whatever it is told (WebKit bug 251514): made all at once on the first frame, they
   left the page deaf to every tap and turn for a moment each time Specs opened (Ethan, 2027-01-01, iPad). The still photo stands until
   then, as before. ?nowarm = the old way, for comparison. __warm = how it went. */
const pause = () => new Promise(r => setTimeout(r, 0));
async function warm() { const st = window.__warm = { n: 0, tex: 0, steps: 0, max: 0, done: false }; if (Q.get('nowarm') !== null) return; look(); cam.updateProjectionMatrix();
  const seen = new Set(), list = [], all = [], tex = new Set(), progs = R.info.programs || []; let at = progs.length, t = performance.now();
  const rest = async () => { const d = performance.now() - t; if (d > st.max) st.max = Math.round(d); st.steps++; await pause(); t = performance.now(); };
  const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };   /* (what is hidden now, the Spotlight, is made when it comes, as before) */
  scene.traverse(o => { if (!o.isMesh || !o.material || !o.geometry) return; all.push([o, o.visible]); if (!shown(o)) return; const k = o.material.uuid + '|' + Object.keys(o.geometry.attributes).sort(); if (!seen.has(k)) { seen.add(k); list.push(o); } });
  /* each surface is really drawn once, alone, onto a single dot of the picture: a graphics chip finishes a shader only when something is drawn with it */
  fit(); R.setScissor(0, 0, 1, 1); R.setScissorTest(true); all.forEach(([o]) => { o.visible = false; });   /* (the picture keeps its real size: what a see-through surface is drawn through is made once, at the size of that moment, and at one dot the Chime Extender then drew nothing) */
  try { for (const o of list) { if (freed) return; for (const k in o.material) { const x = o.material[k]; if (!x || !x.isTexture || tex.has(x)) continue; tex.add(x); try { R.initTexture(x); } catch (e) {} st.tex++; await rest(); if (freed) return; }
      o.visible = true; try { R.render(scene, cam); } catch (e) {} o.visible = false; for (; at < progs.length; at++) { try { progs[at].getUniforms(); } catch (e) {} st.n++; } await rest(); } }
  finally { all.forEach(([o, v]) => { o.visible = v; }); if (R) { R.setScissorTest(false); R.clear(); } }
  st.p = progs.length; st.done = true; }
(async () => { try {
  R = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'default', failIfMajorPerformanceCaveat: false }); document.body.appendChild(R.domElement);
  R.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!freed) fail('context lost'); });
  R.setClearColor(0, 0); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.outputColorSpace = THREE.SRGBColorSpace; R.debug.checkShaderErrors = false;
  const pm = new THREE.PMREMGenerator(R), room = STUDIO ? studio() : new RoomEnvironment(); await pause(); if (freed) return; scene.environment = pm.fromScene(room, .04).texture; pm.dispose(); await pause(); if (freed) return; room.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); scene.environmentIntensity = STUDIO ? 1 : .5;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3f44, .35)); const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(-1, 1.4, 1.2); const fill = new THREE.DirectionalLight(0xdfe8ff, .3); fill.position.set(1.2, .2, .8); scene.add(key, fill);
  await pause(); const J = await load(); if (freed || !J) return; size = J.size; if (STUDIO) { ENDS = [J.cam, J]; stage(key, fill); mix(M); } await warm(); if (freed) return; fit(); tell('ready');
} catch (e) { fail(e); } })();
