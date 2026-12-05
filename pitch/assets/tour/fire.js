/* 3D Home: stove fire + smoke for the smoke-alarm demo. Self-contained, no imports (THREE is passed in).
   mkStoveFire(THREE, { pan, ceilingY, drift[, hood: Box3, wallZ, room: Box3] }) -> { group, start, stop, step(now), dispose, intensity, compile(renderer, camera) }
   mkHaze(THREE, { pos, radius[, ceilingY, drift, room: Box3] })   (room: the room's inside bounds; wisps fade out at its walls)                  -> { group, start, stop, step(now), dispose }
   Cheap on purpose (iPad Safari): no lights, no post, no textures loaded. Each effect is a handful of draw calls:
   the smoke, the flames and the embers are each ONE instanced billboard mesh (CPU sim, smoke depth-sorted per frame),
   the fire's light on the room is faked with additive glow planes (backsplash, hood underside, cooktop) and a halo sprite.
   step(now) returns true while anything is still visible; after stop() it returns false once fully faded (then dispose()). */

const SM = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a)/(b - a))); return t*t*(3 - 2*t); };
const rnd = (a, b) => a + Math.random()*(b - a);
/* smooth 1D noise for flicker (sum of incommensurate sines, cheap and never repeats visibly) */
const flick = (t, s) => (Math.sin(t*11.3 + s) * .5 + Math.sin(t*17.9 + s*2.3) * .3 + Math.sin(t*5.1 + s*4.1) * .45) / 1.25;

/* ------------------------------------------------------------------ textures: computed in JS, not canvas gradients
   (WebKit dithers canvas gradients with coloured noise, which showed as speckles once the glow was tinted orange) */
function dataTex(THREE, N, px){
  const t = new THREE.DataTexture(px, N, N, THREE.RGBAFormat); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
function smokeAtlas(THREE){   // 2x2 atlas of soft cloudy puffs: white, the shape lives in alpha; edges reach exactly zero
  const N = 128, W = N*2, acc = new Float32Array(W*W), px = new Uint8Array(W*W*4);
  for(let k = 0; k < 4; k++){
    const ox = (k % 2)*N, oy = Math.floor(k/2)*N;
    for(let i = 0; i < 34; i++){   // many soft gaussian blobs, clustered toward the middle
      const a = Math.random()*Math.PI*2, r = Math.pow(Math.random(), .8)*N*.22, cx = N/2 + Math.cos(a)*r, cy = N/2 + Math.sin(a)*r*.9, R = rnd(N*.06, N*.17), o = rnd(.25, .5);
      const x0 = Math.max(0, Math.floor(cx - R*2)), x1 = Math.min(N - 1, Math.ceil(cx + R*2)), y0 = Math.max(0, Math.floor(cy - R*2)), y1 = Math.min(N - 1, Math.ceil(cy + R*2));
      for(let y = y0; y <= y1; y++) for(let x = x0; x <= x1; x++){ const d2 = ((x - cx)**2 + (y - cy)**2)/(R*R); acc[(oy + y)*W + ox + x] += o*Math.exp(-d2*2.6); } }
    for(let y = 0; y < N; y++) for(let x = 0; x < N; x++){   // overall round falloff: no square edges ever
      const d = Math.hypot(x + .5 - N/2, y + .5 - N/2)/(N/2 - 2), fall = d >= 1 ? 0 : Math.pow(1 - d*d, 1.6), j = (oy + y)*W + ox + x;
      const v = Math.min(1, (1 - Math.exp(-acc[j]*1.3)) * fall * 1.15); px[j*4] = px[j*4 + 1] = px[j*4 + 2] = 255; px[j*4 + 3] = Math.round(v*255); } }
  return dataTex(THREE, W, px); }

function glowTex(THREE, stops){   // radial falloff through (radius, value) stops, smooth, in rgb and alpha
  const N = 128, px = new Uint8Array(N*N*4);
  for(let y = 0; y < N; y++) for(let x = 0; x < N; x++){ const d = Math.min(1, Math.hypot(x + .5 - N/2, y + .5 - N/2)/(N/2)); let v = 0;
    for(let i = 1; i < stops.length; i++){ const [p0, a0] = stops[i - 1], [p1, a1] = stops[i]; if(d <= p1){ const t = (d - p0)/(p1 - p0), s = t*t*(3 - 2*t); v = a0 + (a1 - a0)*s; break; } }
    const j = (y*N + x)*4, b = Math.round(v*255); px[j] = px[j + 1] = px[j + 2] = px[j + 3] = b; }
  return dataTex(THREE, N, px); }

/* ------------------------------------------------------------------ shaders */
const NOISE = `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0., a = .5; for(int i = 0; i < 4; i++){ v += a*vnoise(p); p = p*2.03 + vec2(1.7, 9.2); a *= .5; } return v; }`;

/* smoke / haze: camera-facing quads, per instance pos (xyz), data (size, rotation, atlas cell), colour (rgb, alpha).
   Fades by world position so a puff never shows a hard line where it meets the ceiling, the back wall or the hood. */
const SMOKE_VS = `
  attribute vec3 iPos; attribute vec3 iData; attribute vec4 iCol;
  varying vec2 vUv; varying vec4 vCol; varying vec3 vW; varying float vUp;
  void main(){
    vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float s = sin(iData.y), c = cos(iData.y); vec2 p = position.xy * iData.x; p = vec2(c*p.x - s*p.y, s*p.x + c*p.y);
    vec3 w = iPos + R*p.x + U*p.y; vW = w; vUp = p.y/iData.x;
    vUv = (uv + vec2(mod(iData.z, 2.), floor(iData.z*.5))) * .5; vCol = iCol;
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
  }`;
const SMOKE_FS = `
  uniform sampler2D map; uniform float uCeil, uWallZ, uGlobal; uniform vec3 uBoxMin, uBoxMax, uRoomMin, uRoomMax;
  varying vec2 vUv; varying vec4 vCol; varying vec3 vW; varying float vUp;
  void main(){
    float t = texture2D(map, vUv).a;
    float a = t * vCol.a * uGlobal;
    a *= smoothstep(0., .16, uCeil - vW.y);
    a *= smoothstep(0., .1, vW.z - uWallZ);
    vec3 d = max(uBoxMin - vW, vW - uBoxMax); float sd = length(max(d, 0.)) + min(max(d.x, max(d.y, d.z)), 0.);
    a *= smoothstep(0., .07, sd);
    vec3 ri = min(vW - uRoomMin, uRoomMax - vW); a *= smoothstep(0., .12, min(ri.x, min(ri.y, ri.z)));   // stay inside the room: no hard line on its walls
    if(a < .002) discard;
    gl_FragColor = vec4(vCol.rgb * (.82 + .4*(vUp + .5)) * (1.18 - .42*t), a);   // lit from above, thick cores self-shadowed: billows, not a flat disc
  }`;

/* flames: vertical (cylindrical) billboards, per instance base (xyz), data (width, height, seed, alpha).
   Animated fbm tongues: blue-ish root, white-yellow core, orange body, dark red tips. */
const FLAME_VS = `
  attribute vec3 iPos; attribute vec4 iData;
  varying vec2 vUv; varying float vSeed, vA;
  void main(){
    vec3 R = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0]) + vec3(1e-5, 0., 0.));
    vec3 w = iPos + R * (position.x * iData.x) + vec3(0., (position.y + .5) * iData.y, 0.);
    vUv = uv; vSeed = iData.z; vA = iData.w;
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
  }`;
const FLAME_FS = `
  uniform float uTime; varying vec2 vUv; varying float vSeed, vA;` + NOISE + `
  void main(){
    float y = vUv.y, x = vUv.x*2. - 1., t = uTime*1.0 + vSeed*17.;
    vec2 q = vec2(x*1.3 + vSeed*5., y*1.7 - t*2.4);
    float n = fbm(q), n2 = fbm(q*2.2 + vec2(3.1, -t*1.6));
    x += (n - .5) * .8 * y + sin(t*3.3 + y*5.)*.07*y;
    float width = mix(.6, .05, pow(y, .75));
    float shape = 1. - smoothstep(.25, 1., abs(x)/width);
    float top = 1. - smoothstep(.25, .9, y + (n2 - .5)*.7);
    float f = shape * top * smoothstep(0., .1, y) * smoothstep(1., .7, abs(vUv.x*2. - 1.)) * smoothstep(1., .8, y);   // never touch the quad's edges
    f = clamp(f*1.7 - (1. - n)*.25, 0., 1.);
    float heat = f * (1. - y*.55);
    vec3 col = mix(vec3(.45, .03, .0), vec3(1., .33, .03), smoothstep(.05, .4, heat));
    col = mix(col, vec3(1., .66, .18), smoothstep(.4, .7, heat));
    col = mix(col, vec3(1., .95, .78), smoothstep(.72, .95, heat));
    col = mix(col, vec3(.35, .45, 1.), smoothstep(.14, .0, y) * .35);
    float a = f * vA;
    if(a < .003) discard;
    gl_FragColor = vec4(col * a * 1.25, a * .3);   // blend ONE, ONE_MINUS_SRC_ALPHA: mostly light, a little body
  }`;

/* embers: tiny round billboards, per instance pos (xyz), data (size, heat 0..1) */
const EMBER_VS = `
  attribute vec3 iPos; attribute vec2 iData; varying vec2 vUv; varying float vH;
  void main(){
    vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 w = iPos + (R*position.x + U*position.y) * iData.x; vUv = uv; vH = iData.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
  }`;
const EMBER_FS = `
  varying vec2 vUv; varying float vH;
  void main(){
    float d = length(vUv - .5)*2.; float a = (1. - smoothstep(.0, 1., d)); a *= a * vH;
    if(a < .004) discard;
    vec3 col = mix(vec3(1., .3, .03), vec3(1., .85, .45), smoothstep(.0, .25, 1. - d) * vH);
    gl_FragColor = vec4(col * a * 1.6, a * .2);
  }`;

function quadGeo(THREE, n, attrs){   // instanced unit quad (shared plane), one Float32 attribute per entry
  const base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.index = base.index; g.setAttribute('position', base.getAttribute('position')); g.setAttribute('uv', base.getAttribute('uv'));
  const out = {};
  for(const [k, sz] of attrs){ const a = new THREE.InstancedBufferAttribute(new Float32Array(n*sz), sz); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); out[k] = a; }
  g.instanceCount = 0; return { g, a:out }; }

function smokeMat(THREE, map, ceil, wallZ, boxMin, boxMax, room){
  return new THREE.ShaderMaterial({ vertexShader:SMOKE_VS, fragmentShader:SMOKE_FS, transparent:true, depthWrite:false, depthTest:true,
    blending:THREE.NormalBlending, toneMapped:false, fog:false,
    uniforms:{ map:{value:map}, uCeil:{value:ceil}, uWallZ:{value:wallZ}, uGlobal:{value:1}, uBoxMin:{value:boxMin}, uBoxMax:{value:boxMax},
      uRoomMin:{value:room ? room.min.clone() : new THREE.Vector3(-1e5, -1e5, -1e5)}, uRoomMax:{value:room ? room.max.clone() : new THREE.Vector3(1e5, 1e5, 1e5)} } }); }

/* depth-sort live particles far -> near for the camera last seen by onBeforeRender, write the instance buffers */
function writeSmoke(P, live, cam, A, tmp){
  if(cam){ const cx = cam.x, cy = cam.y, cz = cam.z; for(const p of live) p.dz = (p.x - cx)**2 + (p.y - cy)**2 + (p.z - cz)**2; live.sort((a, b) => b.dz - a.dz); }
  const ip = A.iPos.array, id = A.iData.array, ic = A.iCol.array;
  live.forEach((p, i) => { ip[i*3] = p.x; ip[i*3 + 1] = p.y; ip[i*3 + 2] = p.z; id[i*3] = p.size; id[i*3 + 1] = p.rot; id[i*3 + 2] = p.v;
    ic[i*4] = p.r; ic[i*4 + 1] = p.g; ic[i*4 + 2] = p.b; ic[i*4 + 3] = p.a; });
  A.iPos.needsUpdate = A.iData.needsUpdate = A.iCol.needsUpdate = true; }

/* ================================================================== the stove fire */
export function mkStoveFire(THREE, opts = {}){
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const pan = (opts.pan || V(-6.2, .995, -4.35)).clone(), CEIL = opts.ceilingY ?? 2.85;
  const drift = (opts.drift || V(1, 0, .4)).clone(); drift.y = 0; if(drift.lengthSq() < 1e-6) drift.set(1, 0, 0); drift.normalize();
  /* the range hood and the back wall, relative to the pan unless given (the kitchen's: hood x -6.45..-5.59, y 1.90..2.10, z -4.80..-4.30) */
  const hood = opts.hood ? opts.hood.clone() : new THREE.Box3(V(pan.x - .25, pan.y + .905, pan.z - .45), V(pan.x + .61, pan.y + 1.105, pan.z + .05));
  const wallZ = opts.wallZ ?? (pan.z - .442);   // the backsplash face (measured: -4.792)
  const group = new THREE.Group(); group.name = 'stoveFire';
  const disp = [];   // everything to dispose
  const track = o => { disp.push(o); return o; };

  /* ---------------- the frying pan */
  const panG = new THREE.Group(); panG.position.copy(pan); group.add(panG);
  const prof = [[0, .006], [.098, .006], [.108, .009], [.116, .018], [.127, .044], [.131, .049], [.134, .048], [.124, .036], [.113, .014], [.104, .0], [0, 0]].map(([r, y]) => new THREE.Vector2(r, y));
  const panMat = track(new THREE.MeshStandardMaterial({ color:0x17171a, metalness:.55, roughness:.42, emissive:0xff5a10, emissiveIntensity:0 }));
  const body = new THREE.Mesh(track(new THREE.LatheGeometry(prof, 40)), panMat); panG.add(body);
  const hDir = V(-.55, 0, .83).normalize();   // handle toward the front left, away from the flames
  const handle = new THREE.Mesh(track(new THREE.BoxGeometry(.19, .016, .03)), track(new THREE.MeshStandardMaterial({ color:0x101012, metalness:.2, roughness:.6 })));
  handle.position.copy(hDir).multiplyScalar(.128 + .095); handle.position.y = .052; handle.rotation.y = Math.atan2(-hDir.z, hDir.x); handle.rotateZ(.12); panG.add(handle);
  const rivet = new THREE.Mesh(track(new THREE.BoxGeometry(.04, .03, .036)), handle.material); rivet.position.copy(hDir).multiplyScalar(.135); rivet.position.y = .04; rivet.rotation.y = handle.rotation.y; panG.add(rivet);
  /* burning grease in the pan: a dark disc that glows hot orange under the flames */
  const oilTex = track(glowTex(THREE, [[0, 1], [.45, .8], [.85, .25], [1, 0]]));
  const oil = new THREE.Mesh(track(new THREE.CircleGeometry(.104, 32)), track(new THREE.MeshBasicMaterial({ color:0x1a0c05, toneMapped:false })));
  oil.rotation.x = -Math.PI/2; oil.position.y = .014; panG.add(oil);
  const oilGlow = new THREE.Mesh(track(new THREE.CircleGeometry(.104, 32)), track(new THREE.MeshBasicMaterial({ map:oilTex, color:0xff7a1e, transparent:true, opacity:0,
    blending:THREE.AdditiveBlending, depthWrite:false, toneMapped:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2 })));
  oilGlow.rotation.x = -Math.PI/2; oilGlow.position.y = .0145; oilGlow.renderOrder = 3; panG.add(oilGlow);

  /* ---------------- fake light: additive glow planes on what the fire lights */
  const gT = track(glowTex(THREE, [[0, 1], [.25, .62], [.55, .22], [.8, .06], [1, 0]]));
  const glowMat = (color) => track(new THREE.MeshBasicMaterial({ map:gT, color, transparent:true, opacity:0, blending:THREE.AdditiveBlending, depthWrite:false,
    toneMapped:false, fog:false, polygonOffset:true, polygonOffsetFactor:-4, polygonOffsetUnits:-4 }));
  const plane = track(new THREE.PlaneGeometry(1, 1));
  const wallGlow = new THREE.Mesh(plane, glowMat(0xff6a1a)); wallGlow.position.set(pan.x, pan.y + .45, wallZ + .012); wallGlow.scale.set(1.9, 1.5, 1); group.add(wallGlow);
  const hoodGlow = new THREE.Mesh(plane, glowMat(0xff7a2a)); hoodGlow.rotation.x = Math.PI/2; hoodGlow.position.set(pan.x, hood.min.y - .01, pan.z - .02);
  hoodGlow.scale.set(1.2, .9, 1); group.add(hoodGlow);
  const topGlow = new THREE.Mesh(plane, glowMat(0xff6414)); topGlow.rotation.x = -Math.PI/2; topGlow.position.set(pan.x, pan.y + .003, pan.z); topGlow.scale.set(1.5, 1.2, 1); group.add(topGlow);
  const halo = new THREE.Sprite(track(new THREE.SpriteMaterial({ map:gT, color:0xff7020, transparent:true, opacity:0, blending:THREE.AdditiveBlending, depthWrite:false, toneMapped:false, fog:false })));
  halo.position.set(pan.x, pan.y + .2, pan.z); halo.scale.set(.9, .9, 1); halo.renderOrder = 4; group.add(halo);
  for(const m of [wallGlow, hoodGlow, topGlow]) m.renderOrder = 0;

  /* ---------------- flames (one instanced mesh) */
  const NF = 9, FL = quadGeo(THREE, NF, [['iPos', 3], ['iData', 4]]); track(FL.g);
  const flameMat = track(new THREE.ShaderMaterial({ vertexShader:FLAME_VS, fragmentShader:FLAME_FS, uniforms:{ uTime:{value:0} }, transparent:true, depthWrite:false,
    blending:THREE.CustomBlending, blendSrc:THREE.OneFactor, blendDst:THREE.OneMinusSrcAlphaFactor, side:THREE.DoubleSide, toneMapped:false, fog:false }));
  const flames = new THREE.Mesh(FL.g, flameMat); flames.frustumCulled = false; flames.renderOrder = 5; group.add(flames);
  const FS = [...Array(NF)].map((_, i) => { const a = i/NF*Math.PI*2 + rnd(-.3, .3), r = i === 0 ? 0 : rnd(.03, .085);
    return { ox:Math.cos(a)*r, oz:Math.sin(a)*r, w:rnd(.14, .22) * (i === 0 ? 1.5 : 1), h:rnd(.32, .56) * (i === 0 ? 1.35 : 1), seed:rnd(0, 10), ph:rnd(0, 6) }; });

  /* ---------------- embers (one instanced mesh) */
  const NE = 26, EM = quadGeo(THREE, NE, [['iPos', 3], ['iData', 2]]); track(EM.g);
  const emberMat = track(new THREE.ShaderMaterial({ vertexShader:EMBER_VS, fragmentShader:EMBER_FS, transparent:true, depthWrite:false,
    blending:THREE.CustomBlending, blendSrc:THREE.OneFactor, blendDst:THREE.OneMinusSrcAlphaFactor, toneMapped:false, fog:false }));
  const embers = new THREE.Mesh(EM.g, emberMat); embers.frustumCulled = false; embers.renderOrder = 6; group.add(embers);
  const ES = [...Array(NE)].map(() => ({ live:false }));

  /* ---------------- smoke (one instanced mesh, depth-sorted) */
  const NS = 190, SG = quadGeo(THREE, NS, [['iPos', 3], ['iData', 3], ['iCol', 4]]); track(SG.g);
  const atlas = track(smokeAtlas(THREE));
  const smokeM = track(smokeMat(THREE, atlas, CEIL, wallZ, hood.min.clone(), hood.max.clone(), opts.room || null));
  const smoke = new THREE.Mesh(SG.g, smokeM); smoke.frustumCulled = false; smoke.renderOrder = 2; group.add(smoke);
  let cam = null; smoke.onBeforeRender = (r, s, c) => { cam = c.position; };   // the camera the sort uses next frame
  const SP = [...Array(NS)].map(() => ({ live:false }));
  const exitZ = hood.max.z + .06;   // where smoke spills out from under the hood front

  /* ---------------- state */
  let t0 = 0, tStop = -1, last = 0, T = 0, on = false, spawnAcc = 0, emberAcc = 0, I = 0, smokeFade = 1, alive = false;
  const ease = t => 1 - Math.pow(1 - t, 3);

  function spawnSmoke(k){
    const p = SP.find(q => !q.live); if(!p) return;
    const a = Math.random()*Math.PI*2, r = Math.random()*.06;
    p.live = true; p.age = 0; p.ceil = 0; p.life = rnd(7.5, 10.5);
    p.x = pan.x + Math.cos(a)*r; p.z = pan.z + Math.sin(a)*r; p.y = pan.y + .16 + .2*k + rnd(0, .08);
    p.vx = rnd(-.04, .04); p.vy = rnd(.45, .75); p.vz = rnd(-.02, .06);
    p.s0 = rnd(.14, .22); p.s1 = rnd(.7, 1.1); p.rot = rnd(0, 6.28); p.rv = rnd(-.35, .35); p.v = Math.floor(Math.random()*4);
    p.peak = rnd(.36, .52); p.d0 = rnd(.13, .19); p.d1 = rnd(.5, .62); p.seed = rnd(0, 100); }

  function spawnEmber(){
    const e = ES.find(q => !q.live); if(!e) return;
    const a = Math.random()*Math.PI*2, r = Math.random()*.09;
    e.live = true; e.age = 0; e.life = rnd(.5, 1.3); e.x = pan.x + Math.cos(a)*r; e.z = pan.z + Math.sin(a)*r; e.y = pan.y + rnd(.03, .12);
    e.vx = rnd(-.25, .25); e.vy = rnd(.6, 1.4); e.vz = rnd(-.2, .25); e.s = rnd(.008, .016); e.seed = rnd(0, 50); }

  function stepSmoke(dt){
    const live = [];
    for(const p of SP){ if(!p.live) continue; p.age += dt; if(p.age >= p.life){ p.live = false; continue; }
      const r = p.size || p.s0;
      const underHood = p.x > hood.min.x - .05 && p.x < hood.max.x + .05 && p.z < exitZ && p.y > hood.min.y - .45;
      const atCeil = p.y > CEIL - .55;
      let tvx = 0, tvy = .7, tvz = 0, k = 1.6;
      if(underHood){   // caught by the hood: spreads under it and spills out of the front edge
        tvy = Math.max(-.1, (hood.min.y - .1 - p.y) * 3); tvz = .5; tvx = ((hood.min.x + hood.max.x)/2 - p.x) * .5; k = 3; }
      else if(atCeil){   // rolls along the ceiling in the drift direction, spreading as it goes
        const ex = p.x - pan.x, ez = p.z - exitZ, el = Math.hypot(ex, ez) || 1;
        tvy = (CEIL - .2 - r*.12 - p.y) * 2.2; tvx = drift.x*.55 + ex/el*.22; tvz = drift.z*.55 + ez/el*.22; k = 1.2; }
      else { tvx = drift.x*.05; tvz = drift.z*.05 + .03; tvy = .75 * (1 - SM(0, 2.2, p.age)*.25); }
      const tt = T*.9 + p.seed;   // slow turbulent curl
      tvx += Math.sin(tt + p.y*3.1) * .1; tvz += Math.cos(tt*1.13 + p.x*2.7) * .1; tvy += Math.sin(tt*1.7 + p.z*3.3) * .05;
      const f = Math.min(1, dt*k); p.vx += (tvx - p.vx)*f; p.vy += (tvy - p.vy)*f; p.vz += (tvz - p.vz)*f;
      p.x += p.vx*dt; p.y += p.vy*dt; p.z += p.vz*dt;
      if(p.y > CEIL - .14) p.y = CEIL - .14;
      const gr = 1 - Math.exp(-p.age*.5); p.ceil = atCeil ? Math.min(1, (p.ceil || 0) + dt*.6) : (p.ceil || 0); p.size = (p.s0 + (p.s1 - p.s0)*gr) * (1 + p.ceil*.45);
      p.rot += p.rv*dt;
      const shade = p.d0 + (p.d1 - p.d0)*SM(0, 4, p.age);
      const fireLit = I * Math.exp(-Math.hypot(p.x - pan.x, (p.y - pan.y)*.8, p.z - pan.z)/.45) * .55;   // orange from the flames below
      p.r = shade + fireLit*.95; p.g = shade*.97 + fireLit*.38; p.b = shade*.95 + fireLit*.08;
      p.a = p.peak * SM(0, .45, p.age) * (1 - SM(p.life*.55, p.life, p.age)) * (1 - gr*.3) * (1 - p.ceil*.3);
      live.push(p); }
    writeSmoke(SP, live, cam, SG.a); SG.g.instanceCount = live.length;
    return live.length; }

  function step(now){
    if(!alive) return false;
    const dt = last ? Math.min(.05, Math.max(0, (now - last)/1000)) : 1/60; last = now; T += dt;
    /* envelope */
    const ts = (now - t0)/1000;
    let target = on ? (.22 + .78*ease(SM(0, 2, ts))) : 0;
    if(!on){ const d = (now - tStop)/1000; target = I0 * (1 - SM(0, 1.5, d)); smokeFade = 1 - SM(0, 3, d); }
    I = target;
    const fl = I * (.9 + .1*flick(T*1.3, 1));
    /* flames */
    flameMat.uniforms.uTime.value = T;
    { const ip = FL.a.iPos.array, id = FL.a.iData.array; let n = 0;
      for(const f of FS){ if(fl < .01) break; const s = flick(T*.9, f.ph);
        ip[n*3] = pan.x + f.ox + Math.sin(T*1.7 + f.ph)*.008; ip[n*3 + 1] = pan.y + .006; ip[n*3 + 2] = pan.z + f.oz;
        id[n*4] = f.w * (.55 + .45*fl); id[n*4 + 1] = f.h * fl * (.85 + .22*s); id[n*4 + 2] = f.seed; id[n*4 + 3] = Math.min(1, fl*1.4); n++; }
      FL.a.iPos.needsUpdate = FL.a.iData.needsUpdate = true; FL.g.instanceCount = n; }
    /* glows */
    const g = fl * (.78 + .22*flick(T, 3.7));
    wallGlow.material.opacity = g * .55; hoodGlow.material.opacity = g * .6; topGlow.material.opacity = g * .5; halo.material.opacity = g * .3;
    halo.scale.setScalar(.55 + .45*fl); oilGlow.material.opacity = Math.min(1, fl*1.3) * (.85 + .15*flick(T*2, 9));
    panMat.emissiveIntensity = g * .07;
    /* embers */
    if(on){ emberAcc += dt * 14 * I; while(emberAcc > 1){ emberAcc--; spawnEmber(); } }
    { const ip = EM.a.iPos.array, id = EM.a.iData.array; let n = 0;
      for(const e of ES){ if(!e.live) continue; e.age += dt; if(e.age >= e.life){ e.live = false; continue; }
        e.vx += Math.sin(T*6 + e.seed)*dt*1.2; e.vz += Math.cos(T*5 + e.seed)*dt*1.2; e.vy -= dt*.25; e.vx *= .985; e.vz *= .985;
        e.x += e.vx*dt; e.y += e.vy*dt; e.z += e.vz*dt; if(e.y > hood.min.y - .02 && e.x > hood.min.x && e.x < hood.max.x && e.z < hood.max.z){ e.y = hood.min.y - .02; e.vy = -e.vy*.2; }
        const h = (1 - e.age/e.life) * (.7 + .3*Math.sin(T*30 + e.seed));
        ip[n*3] = e.x; ip[n*3 + 1] = e.y; ip[n*3 + 2] = e.z; id[n*2] = e.s; id[n*2 + 1] = h; n++; }
      EM.a.iPos.needsUpdate = EM.a.iData.needsUpdate = true; EM.g.instanceCount = n; }
    /* smoke: thick while it burns, thinning out after */
    if(I > .02){ spawnAcc += dt * 26 * Math.min(1, I*1.2); while(spawnAcc > 1){ spawnAcc--; spawnSmoke(I); } }
    smokeM.uniforms.uGlobal.value = smokeFade;
    const ns = stepSmoke(dt);
    const busy = on || I > .002 || smokeFade > .002 || EM.g.instanceCount > 0;
    if(!busy){ alive = false; SG.g.instanceCount = 0; group.visible = false; }
    return busy || ns < 0; }

  let I0 = 1;
  const fx = {
    group,
    start(){ const n = performance.now(); t0 = n; on = true; alive = true; tStop = -1; smokeFade = 1; group.visible = true; if(!last) last = 0; },
    stop(){ if(!on) return; on = false; I0 = I; tStop = performance.now(); },
    step,
    dispose(){ alive = false; if(group.parent) group.parent.remove(group); for(const o of disp) o.dispose && o.dispose(); disp.length = 0; },
    /* optional: compile the effect's shaders ahead of time (e.g. while the camera flies to the kitchen) */
    compile(renderer, camera, scene){ const v = group.visible; group.visible = true;
      const p = renderer.compileAsync ? renderer.compileAsync(group, camera, scene || group.parent || undefined) : Promise.resolve(renderer.compile(group, camera));
      return Promise.resolve(p).finally(() => { group.visible = v; }); },
    get intensity(){ return I; }
  };
  group.visible = false;
  return fx; }

/* ================================================================== haze arriving at the detector */
export function mkHaze(THREE, opts = {}){
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const pos = (opts.pos || V(4.8, 2.6, -.29)).clone(), R = opts.radius ?? 1.2, CEIL = opts.ceilingY ?? (pos.y + .25);
  const drift = (opts.drift || V(1, 0, .4)).clone(); drift.y = 0; if(drift.lengthSq() < 1e-6) drift.set(1, 0, 0); drift.normalize();
  const side = V(-drift.z, 0, drift.x);
  const group = new THREE.Group(); group.name = 'smokeHaze'; group.visible = false;
  const N = 30, HG = quadGeo(THREE, N, [['iPos', 3], ['iData', 3], ['iCol', 4]]);
  const atlas = smokeAtlas(THREE);
  const far = V(1e5, 1e5, 1e5);
  const mat = smokeMat(THREE, atlas, CEIL, -1e5, far.clone(), far.clone().addScalar(1), opts.room || null);
  const mesh = new THREE.Mesh(HG.g, mat); mesh.frustumCulled = false; mesh.renderOrder = 2; group.add(mesh);
  let cam = null; mesh.onBeforeRender = (r, s, c) => { cam = c.position; };
  const P = [...Array(N)].map(() => ({}));
  const reset = (p, prewarm) => {   // each wisp drifts in from upstream, across the detector, and out
    p.life = rnd(7, 11); p.age = prewarm ? rnd(0, p.life) : 0;
    p.u = rnd(-1.4, -.05) * R; p.w = rnd(-.8, .8) * R; p.sp = rnd(.07, .13);
    p.h = rnd(-.14, .06); p.s = rnd(.55, .95) * Math.max(.6, R*.7); p.rot = rnd(0, 6.28); p.rv = rnd(-.12, .12); p.v = Math.floor(Math.random()*4);
    p.peak = rnd(.2, .3); p.sh = rnd(.36, .5); p.seed = rnd(0, 100); };
  P.forEach(p => reset(p, true));
  let on = false, alive = false, tOn = 0, tOff = 0, last = 0, T = 0, G = 0;
  function step(now){
    if(!alive) return false;
    const dt = last ? Math.min(.05, Math.max(0, (now - last)/1000)) : 1/60; last = now; T += dt;
    G = on ? SM(0, 1.5, (now - tOn)/1000) : G0 * (1 - SM(0, 3, (now - tOff)/1000));
    mat.uniforms.uGlobal.value = G;
    const live = [];
    for(const p of P){ p.age += dt; if(p.age >= p.life) reset(p, false);
      const u = p.u + p.sp*p.age, tt = T*.35 + p.seed, w = p.w + Math.sin(tt)*.12*R;
      p.x = pos.x + drift.x*u + side.x*w + Math.sin(tt*1.3)*.05; p.z = pos.z + drift.z*u + side.z*w + Math.cos(tt*1.1)*.05;
      p.y = Math.min(CEIL - .1, pos.y + p.h + Math.sin(tt*.8)*.03);
      p.size = p.s * (1 + p.age/p.life*.35); p.rot += p.rv*dt;
      const edge = 1 - SM(R*.85, R*1.3, Math.hypot(drift.x*u + side.x*w, drift.z*u + side.z*w));
      p.r = p.sh; p.g = p.sh*.98; p.b = p.sh*.97;
      p.a = p.peak * Math.sin(Math.PI * p.age/p.life) * edge;
      live.push(p); }
    writeSmoke(P, live, cam, HG.a); HG.g.instanceCount = live.length;
    if(!on && G < .002){ alive = false; group.visible = false; return false; }
    return true; }
  let G0 = 1;
  return {
    group,
    start(){ on = true; alive = true; tOn = performance.now(); group.visible = true; },
    stop(){ if(!on) return; on = false; G0 = G; tOff = performance.now(); },
    step,
    dispose(){ alive = false; if(group.parent) group.parent.remove(group); HG.g.dispose(); mat.dispose(); atlas.dispose(); } };
}
