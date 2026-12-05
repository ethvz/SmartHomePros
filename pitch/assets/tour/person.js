/* A walking person for the 3D Home's night camera scenes: a soft white illustrative silhouette with real human proportions.
   buildFigure(THREE) -> { root, chestY, aimY, pose(phase, gait, dt), reach(k), flinch(k), setOpacity(o), setLight(v), dispose(), stepLength(gait) }
   root: feet on y = 0, facing +Z, 1.75 m tall. Rigid tapered segments on a joint hierarchy (pelvis > spine > neck > head, shoulder > elbow > wrist,
   hip > knee > ankle > toes). Legs are placed by a foot-plant cycle + two-bone IK, so feet stay planted and knees only bend forwards.
   Phase: 2*PI = one full cycle (two steps). To keep the planted foot still, advance phase by PI for every stepLength(gait) metres walked.
   Two materials (the white body + a depth-only pass used while fading), no lights. */

const TAU = Math.PI*2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a)*t;
const sstep = t => (t = clamp(t, 0, 1), t*t*(3 - 2*t));
const frac = x => x - Math.floor(x);

/* body measurements (m) */
const HIP_Y = .915, HIP_X = .088, THIGH = .43, SHIN = .415, ANKLE_Y = HIP_Y - THIGH - SHIN;   // ankle .07 above the ground
const SPINE_Y = 1.03, NECK_Y = 1.485, HEAD_Y = 1.555, SH_X = .172, SH_Y = 1.40, UARM = .29, FARM = .255;
const LEG = THIGH + SHIN;
const HEEL = { y:-ANKLE_Y, z:-.058 }, BALL = { y:-ANKLE_Y, z:.128 };

/* gait tables: idle (0), walk (1), jog (1.7) */
const GT = {
  step:  [0, .64, 1.02],    // metres per step (PI of phase)
  duty:  [.6, .6, .38],   // share of the cycle a foot is on the ground
  lift:  [0, .085, .2],     // swing foot lift
  kick:  [0, .03, .17],     // extra heel lift early in swing (jog heel kick)
  liftE: [.8, .8, .55],     // how early in swing the lift peaks (smaller = earlier)
  bias:  [0, -.05, -.07],   // where under the body the stance foot sits
  hs:    [0, -.26, -.12],   // heel-strike toe-up pitch
  to:    [0, .62, .7],      // toe-off heel-up pitch
  footX: [.1, .088, .075],
  lean:  [.0, .045, .2],
  crouch:[.0015, .0015, .05],
  arm:   [0, .34, .75],      // shoulder swing
  armB:  [0, .06, .05],     // arms hang a touch behind
  elb:   [.12, .26, 1.5],   // elbow bend
  elbS:  [0, .22, .3],      // extra bend on the forward swing
  twist: [0, .09, .13],     // pelvis yaw
  ctw:   [0, .07, .12],     // shoulders counter-rotate past the pelvis
  roll:  [0, .045, .03],    // pelvis drop on the swing side
  sway:  [0, .018, .008],
  bobH:  [0, 0, .03],       // run: extra height in flight
};
const gv = (k, g) => { const a = GT[k]; return g <= 1 ? lerp(a[0], a[1], clamp(g, 0, 1)) : lerp(a[1], a[2], clamp((g - 1)/.7, 0, 1.15)); };

/* a smooth tube along an axis through rings { p, rx, f, b, cx, cc }: half-width rx, front/back reach f/b from the centre line (offset cc),
   lateral offset cx. Rings are Catmull-Rom subdivided; both ends close to a rounded pole. axis 'y' (front = +z) or 'z' (front = +y). */
function tube(THREE, rings, { axis = 'y', seg = 18, sub = 3, mirror = 1, cap = .8 } = {}){
  const R = rings.map(r => ({ p:r[0], rx:r[1], f:r[2], b:r[3] ?? r[2], cx:(r[4] || 0)*mirror, cc:r[5] || 0 }));
  const keys = ['p', 'rx', 'f', 'b', 'cx', 'cc'], S = [];
  for(let i = 0; i < R.length - 1; i++){
    const a = R[Math.max(0, i - 1)], b = R[i], c = R[i + 1], d = R[Math.min(R.length - 1, i + 2)];
    for(let s = 0; s < sub; s++){ const t = s/sub, t2 = t*t, t3 = t2*t, o = {};
      for(const k of keys) o[k] = .5*((2*b[k]) + (-a[k] + c[k])*t + (2*a[k] - 5*b[k] + 4*c[k] - d[k])*t2 + (-a[k] + 3*b[k] - 3*c[k] + d[k])*t3);
      o.rx = Math.max(o.rx, .001); o.f = Math.max(o.f, .001); o.b = Math.max(o.b, .001); S.push(o); } }
  S.push(R[R.length - 1]);
  // round both ends off with a short elliptical dome (cap = dome depth as a share of the end radius)
  const dome = (r, nb, front) => { const dir = Math.sign(r.p - nb.p) || 1, e = Math.min(r.rx, (r.f + r.b)/2)*cap, out = [];
    for(const th of [.42, .82, 1.18]){ const k = Math.cos(th); out.push({ p:r.p + dir*e*Math.sin(th), rx:r.rx*k, f:r.f*k, b:r.b*k, cx:r.cx, cc:r.cc }); }
    return { rings:front ? out.reverse() : out, pole:{ p:r.p + dir*e, cx:r.cx, cc:r.cc } }; };
  const d0 = dome(S[0], S[1], true), d1 = dome(S[S.length - 1], S[S.length - 2], false);
  S.unshift(...d0.rings); S.push(...d1.rings);
  const pos = [], idx = [], put = (p, x, fa) => axis === 'y' ? pos.push(x, p, fa) : pos.push(x, fa, p);
  for(const r of S) for(let j = 0; j < seg; j++){ const a = j/seg*TAU, c = Math.cos(a), s = Math.sin(a);
    put(r.p, r.cx + r.rx*s, r.cc + (c >= 0 ? r.f : r.b)*c); }
  const n = S.length, p0 = n*seg, p1 = p0 + 1;
  put(d0.pole.p, d0.pole.cx, d0.pole.cc); put(d1.pole.p, d1.pole.cx, d1.pole.cc);
  for(let i = 0; i < n - 1; i++) for(let j = 0; j < seg; j++){ const j1 = (j + 1)%seg, a = i*seg + j, b = i*seg + j1, c = (i + 1)*seg + j, d = (i + 1)*seg + j1;
    idx.push(a, b, c, b, d, c); }
  for(let j = 0; j < seg; j++){ const j1 = (j + 1)%seg; idx.push(p0, j1, j); idx.push(p1, (n - 1)*seg + j, (n - 1)*seg + j1); }
  // wind outwards: test the first quad's normal against the ring centre
  const v = i => [pos[i*3], pos[i*3 + 1], pos[i*3 + 2]], A = v(seg*5), B = v(seg*5 + 1), C = v(seg*6);
  const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
  const nx = e1[1]*e2[2] - e1[2]*e2[1], ny = e1[2]*e2[0] - e1[0]*e2[2], nz = e1[0]*e2[1] - e1[1]*e2[0];
  const r2 = S[5], cen = axis === 'y' ? [r2.cx, r2.p, r2.cc] : [r2.cx, r2.cc, r2.p];
  if(nx*(A[0] - cen[0]) + ny*(A[1] - cen[1]) + nz*(A[2] - cen[2]) < 0) for(let i = 0; i < idx.length; i += 3){ const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/* ring tables, in each joint's own frame (y down the limb, front = +z) */
const SHAPES = {
  // pelvis, relative to the hip joint height
  pelvis: [[-.11, .12, .075, .08], [-.07, .16, .09, .108], [-.02, .175, .092, .118], [.03, .17, .092, .104],
           [.075, .152, .09, .09], [.12, .136, .088, .082], [.15, .13, .086, .078]],
  // chest, relative to the spine joint
  chest: [[-.04, .13, .085, .078], [.03, .132, .088, .08], [.1, .142, .096, .084], [.18, .16, .108, .09], [.25, .174, .116, .094],
          [.31, .184, .112, .094], [.355, .182, .1, .09], [.39, .17, .084, .082], [.42, .14, .07, .07], [.445, .092, .058, .058], [.465, .056, .05, .05]],
  neck: [[-.03, .058, .054, .054, 0, -.005], [.02, .05, .048, .05, 0, -.002], [.055, .047, .047, .045, 0, .006], [.075, .045, .045, .04, 0, .012]],
  head: [[-.05, .048, .05, .048, 0, 0], [-.035, .053, .066, .05, 0, .018], [-.02, .06, .086, .058, 0, .012], [0, .066, .097, .072, 0, .006],
         [.03, .071, .102, .09, 0, .0], [.065, .075, .102, .1, 0, -.006], [.1, .074, .096, .1, 0, -.01], [.135, .064, .08, .086, 0, -.012]],
  // upper arm from the shoulder joint (deltoid cap, biceps, elbow)
  uarm: [[.02, .042, .042, .044, .004], [-.01, .058, .055, .056, .008], [-.06, .054, .05, .05, .006], [-.12, .046, .048, .042],
         [-.2, .04, .041, .038], [-.27, .036, .036, .036], [-.295, .033, .033, .034]],
  farm: [[0, .034, .035, .035], [-.05, .04, .04, .037], [-.11, .036, .035, .032], [-.19, .028, .026, .024], [-.25, .024, .019, .02]],
  // hand: thin across (x), wide front-back (z), fingers together
  hand: [[0, .02, .026, .024], [-.04, .022, .044, .038], [-.085, .019, .046, .04, 0, .002], [-.12, .016, .04, .034, 0, .004], [-.15, .012, .028, .024, 0, .006]],
  thigh: [[.03, .074, .076, .076], [0, .08, .085, .085, .004], [-.06, .084, .09, .084, .006], [-.16, .077, .084, .074, .005], [-.27, .064, .07, .06, .002],
          [-.36, .052, .056, .048], [-.42, .047, .051, .045]],
  shin: [[.01, .044, .048, .042], [-.05, .048, .044, .056, .002], [-.11, .05, .04, .066, .004], [-.17, .046, .038, .058, .002],
         [-.25, .037, .034, .04], [-.33, .031, .03, .031], [-.4, .029, .032, .034], [-.43, .026, .028, .03]],
  // foot along z from the heel (front = +y, i.e. the top of the foot), ankle-centred
  foot: [[-.06, .03, .034, .026, 0, -.042], [-.03, .034, .05, .04, 0, -.03], [.0, .036, .054, .042, 0, -.026],
         [.04, .041, .038, .034, 0, -.036], [.09, .046, .026, .026, 0, -.046], [.13, .047, .02, .022, 0, -.05]],
  toe: [[-.01, .044, .015, .012, 0, .012], [.02, .044, .014, .011, 0, .01], [.05, .036, .011, .01, 0, .009]],
};
const SHAPE_OPT = { pelvis:{ cap:.35 }, head:{ cap:.75, seg:20 }, hand:{ cap:.7, seg:14 }, foot:{ axis:'z', seg:14, cap:.6 }, toe:{ axis:'z', seg:12, cap:.7 }, thigh:{ cap:.6 }, shin:{ cap:.6 } };

export function buildFigure(THREE, opts = {}){
  const geos = [];
  const U = { uRim:{ value:.55 }, uRimColor:{ value:new THREE.Color(0xdfeaff) } };
  const COL0 = new THREE.Color(opts.color ?? 0xf4f7fb), EM0 = new THREE.Color(opts.emissive ?? 0xc9d4e2), WARM = new THREE.Color(0xfff0d6), RIM0 = U.uRimColor.value.clone();
  const EI0 = opts.emissiveIntensity ?? .62;
  const mat = new THREE.MeshStandardMaterial({ color:COL0.clone(), emissive:EM0.clone(), emissiveIntensity:EI0, roughness:.62, metalness:0, transparent:true, opacity:1 });
  mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRimColor;\nuniform float uRim;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float fr = 1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0); totalEmissiveRadiance += uRimColor*(uRim*pow(fr, 2.4)); }`); };
  mat.customProgramCacheKey = () => 'shp-person-rim-1';
  // depth-only pass while fading, so overlapping limbs don't show through each other (drawn after every opaque mesh, before the transparent ones)
  const dmat = new THREE.MeshBasicMaterial({ colorWrite:false, depthWrite:true });
  dmat.visible = false;

  const root = new THREE.Group(); root.name = 'person';
  const J = (par, x, y, z, order = 'XYZ') => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.order = order; par.add(g); return g; };
  const skin = (par, key, o) => { const geo = tube(THREE, SHAPES[key], { ...SHAPE_OPT[key], ...o }); geos.push(geo);
    const m = new THREE.Mesh(geo, mat), d = new THREE.Mesh(geo, dmat); d.renderOrder = 999; par.add(m, d); return m; };

  const hips = J(root, 0, HIP_Y, 0, 'YZX'); skin(hips, 'pelvis');
  const spine = J(hips, 0, SPINE_Y - HIP_Y, 0, 'YXZ'); skin(spine, 'chest');
  const neck = J(spine, 0, NECK_Y - SPINE_Y, -.006, 'YXZ'); skin(neck, 'neck');
  const head = J(neck, 0, HEAD_Y - NECK_Y, .022, 'YXZ'); skin(head, 'head');
  const arms = [1, -1].map(side => {   // +1 = left (+X), -1 = right
    const sh = J(spine, side*SH_X, SH_Y - SPINE_Y, -.008, 'ZXY'); skin(sh, 'uarm', { mirror:side });
    const el = J(sh, 0, -UARM, 0, 'XYZ'); skin(el, 'farm', { mirror:side });
    const wr = J(el, 0, -FARM, 0, 'XYZ'); skin(wr, 'hand', { mirror:side });
    return { side, sh, el, wr, sh0:sh.position.clone() }; });
  const legs = [1, -1].map(side => {
    const hip = J(hips, side*HIP_X, 0, 0, 'ZXY'); skin(hip, 'thigh', { mirror:side });
    const kn = J(hip, 0, -THIGH, 0, 'XYZ'); skin(kn, 'shin', { mirror:side });
    const an = J(kn, 0, -SHIN, 0, 'XYZ'); skin(an, 'foot');
    const toe = J(an, 0, -ANKLE_Y + .012, BALL.z, 'XYZ'); skin(toe, 'toe');
    return { side, hip, kn, an, toe }; });

  /* ---- gait ---- */
  const st = { g:null, t:0, phase:0, reach:0, flinch:0, light:0 };
  const P = {}; const KEYS = Object.keys(GT);
  const loadP = g => { for(const k of KEYS) P[k] = gv(k, g); };
  const F = { z:0, y:0, p:0, toe:0, on:false };
  // ankle position (root space z/y), foot pitch and toe bend for a leg at cycle position s (0 = heel strike)
  function foot(s, out){
    const d = P.duty, exc = P.step*2*d, z0 = P.bias + exc/2;
    const stance = (u, o) => { const zf = z0 - u*exc; let p = 0, pv = null;
      if(u < .16){ const k = 1 - u/.16; p = P.hs*k*k; pv = HEEL; }
      else if(u > .55){ const k = sstep((u - .55)/.45); p = P.to*k; pv = BALL; }
      o.z = zf; o.y = ANKLE_Y; o.p = p; o.toe = pv === BALL ? -p : 0;
      if(pv){ const c = Math.cos(p), sn = Math.sin(p); o.y += pv.y - (pv.y*c - pv.z*sn); o.z += pv.z - (pv.y*sn + pv.z*c); }
      return o; };
    if(s < d){ stance(s/d, out); out.on = true; return out; }
    const v = (s - d)/(1 - d), A = stance(1, { }), B = stance(0, { }), e = .5 - .5*Math.cos(Math.PI*v);
    out.on = false; out.z = lerp(A.z, B.z, e);
    out.y = lerp(A.y, B.y, v) + P.lift*Math.sin(Math.PI*Math.pow(v, P.liftE)) + P.kick*Math.sin(Math.PI*clamp(v*1.7, 0, 1));
    const pe = sstep(v/.75); out.p = lerp(A.p, B.p, pe) - .12*Math.sin(Math.PI*v)*Math.min(1, P.step*3);
    out.toe = lerp(A.toe, 0, sstep(v/.35));
    return out; }
  // smooth pelvis height over the cycle: low-passed (harmonics 0/2/4) "highest the stance legs allow", then lowered so every stance leg reaches
  const HN = 32, hc = new Float32Array(HN), hcache = { g:-1, c:null };
  function heightCurve(g){
    if(Math.abs(g - hcache.g) < .004 && hcache.c) return hcache.c;
    const L = LEG*.999, H0 = HIP_Y - P.crouch, tmp = {};
    for(let i = 0; i < HN; i++){ const ph = i/HN; let h = 9;
      for(const off of [0, .5]){ foot(frac(ph + off), tmp); if(!tmp.on) continue; const dz = tmp.z, dx = HIP_X - P.footX;
        h = Math.min(h, tmp.y + Math.sqrt(Math.max(0, L*L - dz*dz - dx*dx))); }
      hc[i] = h > 8 ? H0 + P.bobH : Math.min(h, H0 + P.bobH); }
    const c = [0, 0, 0, 0, 0];   // a0, a2, b2, a4, b4
    for(let i = 0; i < HN; i++){ const a = i/HN*TAU; c[0] += hc[i]; c[1] += hc[i]*Math.cos(2*a); c[2] += hc[i]*Math.sin(2*a); c[3] += hc[i]*Math.cos(4*a); c[4] += hc[i]*Math.sin(4*a); }
    c[0] /= HN; for(let k = 1; k < 5; k++) c[k] *= 2/HN;
    let over = -9; for(let i = 0; i < HN; i++){ const a = i/HN*TAU; over = Math.max(over, evalH(c, a) - hc[i]); }
    c[0] -= Math.max(0, over) + .0005; hcache.g = g; hcache.c = c; return c; }
  const evalH = (c, a) => c[0] + c[1]*Math.cos(2*a) + c[2]*Math.sin(2*a) + c[3]*Math.cos(4*a) + c[4]*Math.sin(4*a);

  const q = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4(), inv = new THREE.Matrix4(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  function apply(){
    const g = st.g ?? 0, ph = st.phase, t = st.t, R = st.reach, Fl = st.flinch; loadP(g);
    const mv = Math.min(1, g), s = ph/TAU;
    const breath = Math.sin(t*TAU/4.2), shift = Math.sin(t*TAU/7.3);
    // pelvis
    const H = evalH(heightCurve(g), ph) - .035*Fl - .02*R;
    const pc = Math.cos(ph), ps = Math.sin(ph - .45);
    const idle = 1 - mv;
    hips.position.set(P.sway*ps + idle*.016*shift, H, 0);
    hips.rotation.set(.03*mv + .05*P.lean, -P.twist*pc, P.roll*ps*(g > 1.2 ? .6 : 1) + idle*.022*shift);
    // spine / chest
    spine.rotation.set(P.lean*.85 + .005*breath*idle + .14*Fl + .13*R, (P.twist + P.ctw)*pc*(1 - .7*R) + .16*R, -hips.rotation.z*.7);
    spine.scale.set(1 + .006*breath, 1, 1 + .01*breath);
    // neck + head: keep the gaze level, small bob damping, flinch turns away
    const tilt = hips.rotation.x + spine.rotation.x;
    neck.rotation.set(-tilt*.35 + .1*Fl, -spine.rotation.y*.3 + .35*Fl, -spine.rotation.z*.4 - .06*Fl);
    head.rotation.set(-tilt*.4 + .05 + .02*idle*Math.sin(t*.5) + .22*Fl + .12*R, -spine.rotation.y*.4 - hips.rotation.y*.5 + .5*Fl + .06*idle*Math.sin(t*.23), .08*Fl);
    // arms
    for(const a of arms){ const fwd = -a.side*P.arm*pc;   // left arm forward when the right leg is
      let sx = -(fwd - P.armB), sz = a.side*(.075 + .02*idle + .05*Math.min(1, g - 1 > 0 ? (g - 1)*1.4 : 0)), sy = 0;
      let ex = -(P.elb + P.elbS*Math.max(0, fwd)/Math.max(.01, P.arm) + .03*idle*breath), wx = .08, wz = 0, wy = 0;
      if(a.side < 0 && R > 0){ const k = sstep(R);   // right hand reaches forward-down for a door handle
        sx = lerp(sx, -.72, k); sz = lerp(sz, -.06, k); sy = lerp(sy, .15, k); ex = lerp(ex, -.3, k); wx = lerp(wx, -.25, k); wy = lerp(wy, -.6, k); }
      if(Fl > 0){ const k = sstep(Fl);
        if(a.side > 0){ sx = lerp(sx, -1.1, k); sz = lerp(sz, -.42, k); sy = lerp(sy, -.55, k); ex = lerp(ex, -2.0, k); wx = lerp(wx, .2, k); wy = lerp(wy, -.4, k); }
        else { sx = lerp(sx, -.6, k); sz = lerp(sz, .12, k); sy = lerp(sy, .6, k); ex = lerp(ex, -1.75, k); wy = lerp(wy, .3, k); } }
      a.sh.rotation.set(sx, sy, sz); a.el.rotation.set(ex, 0, 0); a.wr.rotation.set(wx, wy, wz);
      a.sh.position.copy(a.sh0); a.sh.position.y += .035*Fl + .003*breath*idle; a.sh.position.z += .015*Fl; }
    // legs: foot targets in root space, two-bone IK in the pelvis frame
    hips.updateMatrix(); inv.copy(hips.matrix).invert();
    for(const L of legs){ foot(frac(s + (L.side > 0 ? 0 : .5)), F);
      v3.set(L.side*P.footX, F.y, F.z).applyMatrix4(inv); v3.x -= L.side*HIP_X;
      const dist = clamp(v3.length(), .2, LEG - .0006), nx = v3.x/v3.length(), ny = v3.y/v3.length(), nz = v3.z/v3.length();
      const beta = Math.acos(clamp((THIGH*THIGH + dist*dist - SHIN*SHIN)/(2*THIGH*dist), -1, 1));
      const knee = Math.PI - Math.acos(clamp((THIGH*THIGH + SHIN*SHIN - dist*dist)/(2*THIGH*SHIN), -1, 1));
      const th = -Math.asin(clamp(nz, -1, 1)) - beta, gam = Math.atan2(nx, -ny);
      L.hip.rotation.set(th, 0, gam); L.kn.rotation.set(knee, 0, 0);
      L.an.rotation.set(F.p - (hips.rotation.x + th + knee), 0, -gam*.6); L.toe.rotation.set(F.toe, 0, 0); }
  }

  function pose(phase = 0, gait = 1, dt = 0){
    const h = dt > 0 ? Math.min(dt, .1) : 1/60; st.t += h; st.phase = ((phase%TAU) + TAU)%TAU;
    if(st.g == null) st.g = gait; else { st.g += (gait - st.g)*(1 - Math.exp(-h*5)); if(Math.abs(gait - st.g) < 1e-3) st.g = gait; }
    apply(); }
  const F_ = {
    root, chestY:1.3, aimY:.55,
    pose,
    reach(k){ st.reach = clamp(k, 0, 1); apply(); },
    flinch(k){ st.flinch = clamp(k, 0, 1); apply(); },
    setOpacity(o){ o = clamp(o, 0, 1); mat.opacity = o; mat.depthWrite = o > .98; dmat.visible = o > .004 && o <= .98; root.visible = o > .002; },
    setLight(v){ v = clamp(v, 0, 1); st.light = v; mat.color.copy(COL0).lerp(WARM, v*.6); mat.emissive.copy(EM0).lerp(WARM, v);
      mat.emissiveIntensity = EI0 + v*.38; U.uRimColor.value.copy(RIM0).lerp(WARM, v); U.uRim.value = .55 + v*.35; },
    /* metres covered per PI of phase (one step) at this gait: advance phase by PI*distance/stepLength(gait) to keep feet planted */
    stepLength(g = 1){ return gv('step', g); },
    dispose(){ root.removeFromParent(); geos.forEach(x => x.dispose()); mat.dispose(); dmat.dispose(); },
  };
  pose(0, 0, 0); return F_;
}
