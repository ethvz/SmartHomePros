// Spotlight Pro (Gen 3): an ATTACHMENT for the Outdoor Camera Pro. The camera (mount, collar, ball, head) is the ocp model
// unchanged; the Spotlight's bracket continues the mount's wall plate down the wall as a band flush with the mount sides, bends
// forward (J) into a thin tongue lying on top of a trapezoid LED light bar. Wall at z = 0, face +z.
// Authored in millimetres inside a group scaled to metres; origin = centre of the camera mount footprint (as in ocp).
export default H => {
  const { THREE, G, add, mat, ext, rr4 } = H;
  const g = H.models.ocp();                                  // identical camera + mount
  const KY = 1.03, M = add(g, G()); M.scale.set(.001, .001*KY, .001); M.position.y = .02*(KY - 1);   // bracket and bar hang 3% longer below y = -20 (side render at the mount's own scale)
  const V2 = (x, y) => new THREE.Vector2(x, y);

  const white = new THREE.MeshPhysicalMaterial({color:0xecedee, roughness:.6, clearcoat:.08, clearcoatRoughness:.6, sheen:.3, sheenRoughness:.8, sheenColor:0xffffff});
  const barW = new THREE.MeshPhysicalMaterial({color:0xeeeff0, roughness:.5, clearcoat:.15, clearcoatRoughness:.45, sheen:.3, sheenRoughness:.7, sheenColor:0xffffff});
  const refl = new THREE.MeshPhysicalMaterial({color:0xf1f2f3, roughness:.7, sheen:.2, sheenColor:0xffffff});
  const capWall = new THREE.MeshPhysicalMaterial({color:0x8f9396, roughness:.7});
  const capFloor = new THREE.MeshPhysicalMaterial({color:0xe6e8e9, roughness:.7});   // housing behind the glass: white, so the curved corners read as one sweep (no seams)

  // ---------------------------------------------------------------- light bar section / plan parameters
  // the bar's own frame: the whole light bar (and the tongue on it) is tipped 13.5 deg nose-down (side render: its top, bottom and
  // faces stay square to each other). Local y = up the bar, local z = out along it; world Y = y cos - z sin, Z = y sin + z cos
  const TH = 13.5*Math.PI/180, cT = Math.cos(TH), sT = Math.sin(TH), W2 = (u, v) => [u*cT + v*sT, v*cT - u*sT];
  const SG = new THREE.Group(); M.add(SG); SG.matrixAutoUpdate = false; SG.matrix.makeRotationX(TH);
  // ---------------------------------------------------------------- light bar section / plan (bar frame, mm). Top 1 mm under the tongue,
  // 56.5 tall; each wing ends in a flat rim with R18.5 corners, 41 out, and the back bulges out behind the two rims (rearmost 28.8 out,
  // half way up the bar), all measured off the Gen 3 side render squared to the bar
  const Wb = 77, zTg = 80, rTg = 6;
  const yT = -62.5, yB = -119, zF = 104.3, lean = 0, leanW = 0, wing = V2(Math.sin(58.8*Math.PI/180), Math.cos(58.8*Math.PI/180)), xC = 57.1, cW = wing.x*xC + wing.y*zF;   // wings 58.8 deg back from the front face; virtual corners x +-57.1
  const yc = (yT + yB)/2;
  const REND = 1.2;   // wing ends round into the back
  const zBack = y => 25.5 + (y > -91 ? .0018 : .00256)*Math.abs(y + 91)**2.61;      // the back at the middle of the bar
  const RIM = 18.5, rimIn = y => { const e = Math.max(0, RIM - Math.min(yT - y, y - yB)); return RIM - Math.sqrt(Math.max(0, RIM*RIM - e*e)); }, zEnd = y => 41 + rimIn(y);   // the wing's end rim

  // ---------------------------------------------------------------- bracket (side render, 19.25 px/mm): a 13 mm band flat on the wall,
  // flush with the mount's sides, bending forward (outer R26.5, inner R13.3, centre 57 mm below the mount centre) into a tongue
  // that runs along the tipped bar top and sits 1 mm proud of it
  const Ro = 24, Ri = 13.3, Tb = 12, Ts = 9, RF = 2.6, Yo = -57, vTg = -60;
  const uO = Ro*cT - Yo*sT, vO = Ro*sT + Yo*cT;                // outer bend centre in the bar frame
  const Zi = Tb + Ri, Yi = (vTg + Ri - Zi*sT)/cT;              // inner bend centre: tangent to the band front and the tongue top
  // one long plate down the wall (rear render): flush with the mount's back and sides, straight down and round the bend into the
  // tongue; no extra block or fillet under the mount
  const aE = 1.5*Math.PI - TH;
  const bShape = (dw, tf) => { const s = new THREE.Shape();
    s.moveTo(dw, -19); s.lineTo(dw, Yo);
    for(let k=1;k<=24;k++){ const a = Math.PI + (aE - Math.PI)*k/24; s.lineTo(Ro + (Ro - dw)*Math.cos(a), Yo + (Ro - dw)*Math.sin(a)); }
    { const [z, y] = W2(uO + 26, vO - Ro + dw); s.lineTo(z, y); }
    { const [z, y] = W2(uO + 26, vTg - (Tb - tf)); s.lineTo(z, y); }
    for(let k=0;k<=24;k++){ const a = aE + (Math.PI - aE)*k/24, q = Zi - tf; s.lineTo(Zi + q*Math.cos(a), Yi + q*Math.sin(a)); }
    s.lineTo(tf, -19); s.lineTo(dw, -19); return s; };   // behind the mount: its back layer (to the seam); 13 mm thick once below it
  // (no separate plate behind the camera mount: the bracket's own band runs straight up into the mount's flat sides and fills its rounded bottom corners.)
  // one solid plate, flat on the wall, full mount width: square to 9 mm (level with the mount's seam), then a wide rounded front edge
  for(const [dw, tf, b] of [[0, Ts, 1], [1, Tb, RF]]){ const j = ext(bShape(dw, tf), Wb - .06, b, white);
    j.geometry.rotateY(-Math.PI/2); j.geometry.translate(Wb/2 - .03, 0, 0); M.add(j); j.castShadow = j.receiveShadow = true; }
  // the tongue: a plate as wide as the band on the bar top, 1 mm proud, rounded front corners, stopping short of the front edge
  { const t = ext(rr4(Wb, zTg - uO, [rTg, rTg, 0, 0], 0, (zTg + uO)/2), 7, RF, white);
    t.geometry.rotateX(Math.PI/2); t.geometry.translate(0, vTg, 0); SG.add(t); t.castShadow = t.receiveShadow = true; }

  // ---------------------------------------------------------------- light bar housing
  const lines = (d, y) => [ [wing.x, wing.y, cW - d[1]], [0, 1, zF - d[0]], [-wing.x, wing.y, cW - d[1]], [0, -1, -zEnd(y)] ];   // d = [centre inset, wing inset]   // CCW by normal angle
  const RC = [12, 12, REND, REND];                                // broad front-to-wing curves (the glass sweeps round them), rounded wing/back ends
  const nC = 10, nE = 36, B = nC + nE, NP = 4*B, GW = 0;   // the window stops where the wing end rounds off (white end cap behind it)        // GW: arc points the glass wraps round each wing end
  const outline = (d, y) => {                                 // rounded convex polygon from half-planes n.p <= c, fixed topology
    const L = lines(d, y), P = [];
    const isect = (a, b) => { const det = a[0]*b[1] - a[1]*b[0]; return [(a[2]*b[1] - b[2]*a[1])/det, (a[0]*b[2] - b[0]*a[2])/det]; };
    const arcs = L.map((a, k) => { const b = L[(k+1)%4], R = RC[k], c = isect([a[0],a[1],a[2]-R], [b[0],b[1],b[2]-R]);
      let a0 = Math.atan2(a[1], a[0]), a1 = Math.atan2(b[1], b[0]); while(a1 < a0) a1 += 2*Math.PI; return {c, R, a0, a1}; });
    arcs.forEach((A, k) => { for(let i=0;i<=nC;i++){ const t = A.a0 + (A.a1-A.a0)*i/nC; P.push([A.c[0] + A.R*Math.cos(t), A.c[1] + A.R*Math.sin(t)]); }
      const Bk = arcs[(k+1)%4], e0 = P[P.length-1], e1 = [Bk.c[0] + Bk.R*Math.cos(Bk.a0), Bk.c[1] + Bk.R*Math.sin(Bk.a0)];
      for(let i=1;i<nE;i++) { const x = e0[0] + (e1[0]-e0[0])*i/nE, z = e0[1] + (e1[1]-e0[1])*i/nE; P.push([x, k === 2 ? z - Math.max(0, zEnd(y) - zBack(y))*(1 - Math.abs(x/e0[0])**2.2) : z]); } });   // the back bulges between the rims
    return P; };
  // how much of the window-band recess each outline point gets: full on the front and wings, fading out just behind the
  // window's rear ends, none round the back (so the rear ends stay one clean round surface)
  const sm = t => t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3 - 2*t);
  // the window runs the full length of each wing and wraps on round its rounded end (owner: "the glass curves around and goes to
  // the edge on the sides"): full recess through the wing/back corner arcs' first half, fading out before the back proper
  // the recess follows the window's own outline: it stops 2 mm before each wing's end round, with the window's R14.7 corners, so
  // no step or wedge shows outside the glass
  const RWIN = 14.7, recessW = (i, y, P) => {
    let dist; if(i <= B + nC) return 1;
    if(i > B + nC && i <= 2*B) dist = Math.hypot(P[i][0] - P[2*B][0], P[i][1] - P[2*B][1]);
    else if(i >= 3*B + nC) dist = Math.hypot(P[i][0] - P[3*B + nC][0], P[i][1] - P[3*B + nC][1]);
    else return 0;
    const dy = Math.max(0, Math.min(wY0 - y, y - wY1)), c = dy < RWIN ? Math.max(0, RWIN - Math.sqrt(RWIN*RWIN - (RWIN - dy)**2) - rimIn(y)/wing.x) : 0;
    return sm((dist - 2 - c)/.8 + .5); };
  const LA = (y, e = 0) => { const t = (yT - y)/(yT - yB); return [lean*t + e, leanW*t + e]; };   // insets [centre, wing] at height y
  const dGlass = .6, dPlate = 1.6, band = 7.5;   // soft LED pockets ~3 mm deep                 // window 0.6 under the lip, reflector face 1 mm behind it, housing behind the plates
  const rTop = 3.5, dTop = 3, rBot = 2.5, wY0 = yT - 4, wY1 = yB + 3;
  const levels = [];                                          // [y, extra inset, recessed band?]
  for(let i=0;i<=10;i++){ const a = i/10*Math.PI/2; levels.push([yT - rTop + rTop*Math.cos(a), dTop - dTop*Math.sin(a), 0]); }      // top edge: a soft 3.5 x 3 round, thin lip over the glass
  levels.push([wY0 + .3, 0, 0], [wY0 + .15, .3, 2], [wY0, band, 1]);   // flag 2 = window-edge step: fades out with the recess (no fin at the rear)
  { const ys = []; for(let k = 1; k <= 16; k++) ys.push(wY0 - k, wY1 + k); for(let y = wY0 - 18; y > wY1 + 17; y -= 4) ys.push(y);   // fine rows through the window's rounded corners
    ys.sort((a, b) => b - a); for(const y of ys) levels.push([y, band, 1]); }
  levels.push([wY1, band, 1], [wY1 - .15, .3, 2], [wY1 - .3, 0, 0]);
  for(let i=0;i<=8;i++){ const a = i/8*Math.PI/2; levels.push([yB + rBot - rBot*Math.sin(a), rBot - rBot*Math.cos(a), 0]); }      // bottom edge R2.5
  const pos = [], idxA = [], idxB = [];
  for(const [y, d, f] of levels){ const P0 = outline(LA(y), y), P1 = outline(LA(y, d), y);
    for(let i=0;i<NP;i++){ const w = f ? recessW(i, y, P0) : 1;   // f 1/2 = recess rows
      const q = d ? [P0[i][0] + (P1[i][0]-P0[i][0])*(f ? w : 1), P0[i][1] + (P1[i][1]-P0[i][1])*(f ? w : 1)] : P0[i];
      pos.push(q[0], y, q[1]); } }
  for(let r=0;r<levels.length-1;r++){ const into = (levels[r][2] === 1 && levels[r+1][2] === 1) ? idxB : idxA;
    for(let i=0;i<NP;i++){ const a = r*NP+i, b = r*NP+(i+1)%NP, c = a+NP, d = b+NP; into.push(a,b,c, b,d,c); } }
  const cTp = pos.length/3; pos.push(0, yT, 80); const cB = pos.length/3; pos.push(0, yB, 75);
  const oB = (levels.length-1)*NP; for(let i=0;i<NP;i++){ idxA.push(cTp, (i+1)%NP, i); idxA.push(cB, oB+i, oB+(i+1)%NP); }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  bg.setIndex([...idxA, ...idxB]); bg.addGroup(0, idxA.length, 0); bg.addGroup(idxA.length, idxB.length, 1); bg.computeVertexNormals();
  const bar = new THREE.Mesh(bg, [barW, capFloor]); bar.castShadow = bar.receiveShadow = true; SG.add(bar);

  // ---------------------------------------------------------------- LED faces: white reflector plate 1 mm behind the window with 3 real
  // capsule recesses (2.5 deep, darker walls, grey floor) x 2 clear TIR domes with a faceted core
  const lensM = new THREE.MeshPhysicalMaterial({color:0xa9adb0, roughness:.04, metalness:0, clearcoat:1, clearcoatRoughness:.02, transparent:true, opacity:.34, specularIntensity:1, envMapIntensity:1, depthWrite:false});   // clear grey glass
  const coreM = new THREE.MeshPhysicalMaterial({color:0xc3c7ca, roughness:.1, metalness:0, transparent:true, opacity:.3, depthWrite:false, flatShading:true});
  const die = mat(0xefe9da, {r:.4, x:{emissive:0x2a2822}});
  const LY = 0;   // LED rows centred on the bar, ~13 mm under the window top
  const domeGeo = new THREE.SphereGeometry(5.85, 40, 16, 0, Math.PI*2, 0, Math.PI/2); domeGeo.scale(1, .78, 1.1);   // lens a touch oval up the face (renders)
  const coneGeo = new THREE.SphereGeometry(4.2, 7, 2, 0, Math.PI*2, 0, Math.PI/2); coneGeo.scale(1, .45, 1);   // reflector inside the lens
  const wallM = new THREE.MeshPhysicalMaterial({vertexColors:true, roughness:.7});          // capsule walls shaded floor -> lip
  const sW = 37.5, fc = V2(xC, zF), wd = V2(wing.y, -wing.x), faces = [
    { n: V2(0, 1), p: V2(0, zF), w: 101, cols: [-27.9, 0, 27.9], ln: lean },
    { n: V2(wing.x, wing.y), p: V2(fc.x + wd.x*sW, fc.y + wd.y*sW), w: 62, cols: [-19.5, 0, 19.5], ln: leanW },
    { n: V2(-wing.x, wing.y), p: V2(-fc.x - wd.x*sW, fc.y + wd.y*sW), w: 62, cols: [-19.5, 0, 19.5], ln: leanW } ];
  /* five light zones, as on the real Spotlight Pro (Timeline 1.MOV): left wing, the front panel's three columns, right wing. Each has its own
     LED material and a fixed aim (g-local metres; the model is authored in mm), so demo.js can hand the light from zone to zone. */
  const zones = [];
  faces.forEach((F, fi) => { F.refl = refl.clone(); F.zone = {}; });
  for(const F of faces){
    const slant = Math.hypot(yT - yB, F.ln), dv = V2(F.ln, yT - yB).normalize();
    const hW = (wY0 - wY1)*slant/(yT - yB) + 4, vMid = (yT - (wY0 + wY1)/2)/(yT - yB)*slant;
    const f = new THREE.Group(); SG.add(f);
    const t = new THREE.Vector3(F.n.y, 0, -F.n.x), nh = new THREE.Vector3(F.n.x, 0, F.n.y);
    const down = nh.clone().multiplyScalar(-dv.x).add(new THREE.Vector3(0, -dv.y, 0)).normalize();
    const up = down.clone().negate(), out = new THREE.Vector3().crossVectors(t, up).normalize();
    f.matrix.makeBasis(t, up, out); f.matrix.setPosition(new THREE.Vector3(F.p.x, yT, F.p.y).addScaledVector(down, vMid)); f.matrixAutoUpdate = false;
    const zp = -dPlate*dv.y, zfl = -band*dv.y;               // plate face, capsule floor (housing band) along the face normal
    const plate = new THREE.Shape(); { const w = F.w/2, h = hW/2, q = 13.5, a = F.n.x < 0 ? q : 0, b = F.n.x > 0 ? q : 0;      // a wing's outer corners are round, inside the window's
      plate.moveTo(-w + a, -h); plate.lineTo(w - b, -h); if(b) plate.absarc(w - b, -h + b, b, -Math.PI/2, 0); plate.lineTo(w, h - b); if(b) plate.absarc(w - b, h - b, b, 0, Math.PI/2);
      plate.lineTo(-w + a, h); if(a) plate.absarc(-w + a, h - a, a, Math.PI/2, Math.PI); plate.lineTo(-w, -h + a); if(a) plate.absarc(-w + a, -h + a, a, Math.PI, 1.5*Math.PI); }
    for(const cx of F.cols){ const p = new THREE.Path(); p.absarc(cx, LY + 11.8, 6.9, 0, Math.PI, false); p.absarc(cx, LY - 11.8, 6.9, Math.PI, 2*Math.PI, false); p.closePath(); plate.holes.push(p); }
    const pg = new THREE.ExtrudeGeometry(plate, {depth:zp - zfl - 2*1.3 + .2, bevelEnabled:true, bevelThickness:1.3, bevelSize:1.3, bevelOffset:-1.3, bevelSegments:5, curveSegments:24});
    { const P = pg.attributes.position, col = new Float32Array(P.count*3), D = zp - zfl + .2, a = new THREE.Color(0xdcdee0), b = new THREE.Color(0xf1f2f3), c = new THREE.Color();
      for(let i=0;i<P.count;i++){ c.copy(a).lerp(b, Math.max(0, Math.min(1, P.getZ(i)/D))); col[3*i] = c.r; col[3*i+1] = c.g; col[3*i+2] = c.b; }
      pg.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    const pm = add(f, new THREE.Mesh(pg, [F.refl, wallM]), 0, 0, zfl - .2); pm.receiveShadow = true;
    for(const cx of F.cols) for(const cy of [LY - 11.8, LY + 11.8]){
      const zk = F === faces[0] ? cx : 'w';
      if(!F.zone[zk]){ const front = F === faces[0], a = front ? cx/28*.45 : 0;   // front columns fan out ~26 deg; wings aim along their face
        const dir = front ? new THREE.Vector3(Math.sin(a), 0, Math.cos(a)) : new THREE.Vector3(F.n.x, 0, F.n.y);
        F.zone[zk] = { die:die.clone(), refl:F.refl, pos:new THREE.Vector3(front ? cx : F.p.x, (yT + yB)/2, front ? zF : F.p.y).applyMatrix4(SG.matrix).multiply(M.scale).add(M.position), dir:dir.transformDirection(SG.matrix) }; zones.push(F.zone[zk]);   // bar frame -> model (tipped with the bar)
        const Z = F.zone[zk], lens = Z.lens = lensM.clone(), core = Z.core = coreM.clone(), W = new THREE.Color(0xfff4e2);
        Z.glow = v => { lens.emissive.copy(W); lens.emissiveIntensity = 3.4*v; lens.opacity = .34 + .66*v; core.opacity = .3 + .7*v; core.emissive.copy(W); core.emissiveIntensity = 7*v; }; }   // lit: the whole lens glows white (the demo video)
      const dmesh = add(f, new THREE.Mesh(domeGeo, F.zone[zk].lens), cx, cy, zfl + .05); dmesh.rotation.x = Math.PI/2; dmesh.renderOrder = 1;
      add(f, new THREE.Mesh(coneGeo, F.zone[zk].core), cx, cy, zfl + .3).rotation.x = Math.PI/2;   // the small inner dome over the LED
      add(f, H.faceZ(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .2, 16), F.zone[zk].die)), cx, cy, zfl + .1); }
  }

  // ---------------------------------------------------------------- clear wraparound window: 0.6 under the lip, R14.7 corners, ends 4 mm before
  // each wing's round back end, 2 mm smoky cut edge all round
  { const chainAt = (d, y) => { const P = outline(d, y), ring = P.concat(P), out = [];
      for(let i = 3*B + nC - GW; i <= 6*B + GW; i++) out.push(ring[i]); return out; };   // round the right wing's end -> front -> round the left wing's end
    const sample = (C, u) => { const L = [0]; for(let i=1;i<C.length;i++) L.push(L[i-1] + Math.hypot(C[i][0]-C[i-1][0], C[i][1]-C[i-1][1]));
      const s = u*L[L.length-1]; let k = 1; while(k < L.length-1 && L[k] < s) k++; const fr = (s - L[k-1])/(L[k]-L[k-1] || 1);
      return [C[k-1][0] + (C[k][0]-C[k-1][0])*fr, C[k-1][1] + (C[k][1]-C[k-1][1])*fr, L[L.length-1]]; };
    const Lall = sample(chainAt(LA(yc), yc), 1)[2], Ltot = Lall - 5, Rw = 14.7, K = 260;   // window length fixed: its ends are vertical lines 7 mm before the wing ends at mid height
    const UW = (Ly, v) => Math.min(1 - 2/Ly, Math.max(2/Ly, .5 + (v - .5)*Ltot/Ly));   // window spot v (0..1) on a row's chain
    const yTopAt = s => wY0 + .2 - (s < Rw ? Rw - Math.sqrt(Rw*Rw - (Rw - s)**2) : 0), yMid = (wY0 + wY1)/2;
    const glass = new THREE.MeshPhysicalMaterial({color:0xf4f6f8, roughness:.03, metalness:0, transparent:true, opacity:.1, clearcoat:1, clearcoatRoughness:.02, specularIntensity:1, envMapIntensity:2.5, side:THREE.DoubleSide, depthWrite:false});
    const smoke = new THREE.MeshPhysicalMaterial({color:0x6f7376, transparent:true, opacity:.72, roughness:.42, metalness:0, envMapIntensity:.7, side:THREE.DoubleSide});   // smoky grey cut edge that rings the whole window (renders)
    const sheet = (rows, d, m, cols) => { const pos = [], idx = []; let R = 0;
      for(const v of cols){ const s = Math.min(v, 1 - v)*Ltot, ys = rows(s); R = ys.length;
        for(const y of ys){ const C = chainAt(LA(y, d), y), Ly = sample(C, 1)[2], u = UW(Ly, v); const [x, z] = sample(C, u); pos.push(x, y, z); } }   // ends 8 mm from the wing's rear edge on every row
      for(let c=0;c<cols.length-1;c++) for(let r=0;r<R-1;r++){ const a = c*R+r, b = a+1, cc = a+R, dd = cc+1; idx.push(a,cc,b, b,cc,dd); }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setIndex(idx); ge.computeVertexNormals();
      const m2 = new THREE.Mesh(ge, m); SG.add(m2); return m2; };
    const U = []; for(let i=0;i<=K;i++){ const v = i/K; U.push(.5 - .5*Math.cos(v*Math.PI)); }
    const span = s => { const t = yTopAt(s), b = 2*yMid - t; return [t, (t + yMid)/2, yMid, (b + yMid)/2, b]; };
    sheet(span, dGlass, glass, U).renderOrder = 2;
    { // smooth bends (owner: no hard lines round the bend): the white reflector face follows the bar's round front-to-wing corners. The flat
      // LED plates stop where the curve starts; a curved strip just proud of them (it hides their end walls) carries the face round the corner.
      const cov = (x, z, m = 1) => faces.some(F => { const n = F.n, dx = x - F.p.x, dz = z - F.p.y; return Math.abs(dx*n.y - dz*n.x) < F.w/2 - m && Math.abs(dx*n.x + dz*n.y) < 20; });
      const rows = []; for(let k = 0; k <= 16; k++) rows.push(wY0 + .3 + (wY1 - .3 - wY0 - .3)*k/16);
      const at = (y, e = -.12) => chainAt(LA(y, dPlate + e), y), mid = at((wY0 + wY1)/2), runs = []; let r0 = -1;
      mid.forEach((p, i) => { const c = cov(p[0], p[1]); if(!c && r0 < 0) r0 = i; if(c && r0 >= 0){ runs.push([r0, i - 1]); r0 = -1; } }); if(r0 >= 0) runs.push([r0, mid.length - 1]);
      faces.forEach(F => { F.refl.side = THREE.DoubleSide; });
      for(let [a, b] of runs){ const isEnd = a === 0 || b === mid.length - 1;
        if(isEnd){ while(a < b && cov(mid[a][0], mid[a][1], -.4)) a++; while(b > a && cov(mid[b][0], mid[b][1], -.4)) b--; }   // wing ends: start just past the plate's edge, clear of its outer LED capsules
        const i0 = isEnd ? Math.max(0, a - (a ? 1 : 0)) : Math.max(0, a - 1), i1 = isEnd ? Math.min(mid.length - 1, b + (b < mid.length - 1 ? 1 : 0)) : Math.min(mid.length - 1, b + 1)   /* also round each wing's end: white behind the glass there, never a see-through bubble */, nc = i1 - i0 + 1, pos = [], idx = [];   // 2 points of overlap onto each plate
        const end = i0 === 0 || i1 === mid.length - 1;   // wing ends: just behind the plate, so it never covers the outer LEDs
        for(const y of rows){ const C = at(y, end ? .3 : .08); for(let i = i0; i <= i1; i++) pos.push(C[i][0], y, C[i][1]); }
        for(let r = 0; r < rows.length - 1; r++) for(let c = 0; c < nc - 1; c++){ const p = r*nc + c, q = p + 1, s = p + nc, t = s + 1; idx.push(p, s, q, q, s, t); }
        const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setIndex(idx); ge.computeVertexNormals();
        const m2 = new THREE.Mesh(ge, faces[0].refl); m2.receiveShadow = true; SG.add(m2); } }
    { // smoky cut edge: one closed 2 mm ribbon swept round the window outline (straight runs, R14.7 corners, vertical ends)
      const L2 = [], push = (a, y) => { const q = L2[L2.length - 1]; if(!q || Math.hypot(q[0] - a, q[1] - y) > 1e-3) L2.push([a, y]); };
      const Ks = 160, vv = i => .5 - .5*Math.cos(Math.PI*i/Ks), bot = s2 => 2*yMid - yTopAt(s2);
      for(let i=0;i<=Ks;i++){ const v = vv(i); push(v*Ltot, yTopAt(Math.min(v, 1 - v)*Ltot)); }      // top, left -> right
      { const t1 = yTopAt(0), b1 = bot(0); for(let k=1;k<8;k++) push(Ltot, t1 + (b1 - t1)*k/8); }    // right end, down
      for(let i=Ks;i>=0;i--){ const v = vv(i); push(v*Ltot, bot(Math.min(v, 1 - v)*Ltot)); }        // bottom, right -> left
      { const t1 = yTopAt(0), b1 = bot(0); for(let k=1;k<8;k++) push(0, b1 + (t1 - b1)*k/8); }       // left end, up
      const n2 = L2.length, map = (sa, y) => { const C = chainAt(LA(y, dGlass - .3), y), Ly = sample(C, 1)[2]; const [x, z] = sample(C, UW(Ly, sa/Ltot)); return [x, y, z]; };
      const pos = [], idx = [];
      for(let i=0;i<n2;i++){ const a = L2[(i - 1 + n2) % n2], b = L2[(i + 1) % n2], tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty) || 1;
        const nx = ty/tl, ny = -tx/tl, P = L2[i];                                            // inward normal of the clockwise loop
        pos.push(...map(P[0], P[1]), ...map(P[0] + 2*nx, P[1] + 2*ny)); }
      for(let i=0;i<n2;i++){ const o = 2*i, o2 = 2*((i + 1) % n2); idx.push(o, o2, o + 1, o2, o2 + 1, o + 1); }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setIndex(idx); ge.computeVertexNormals();
      SG.add(new THREE.Mesh(ge, smoke)); }
  }

  // ---------------------------------------------------------------- the plate lands on the bar's rounded upper back on one grey pad as
  // wide as the plate, two round caps near its foot and a small slot below it (rear render)
  { const pT = -79, pB = -91, wP = 68, y0 = -69, y1 = -91;
    const prof = (ya, yb, off) => { const sd = new THREE.Shape(), n = Math.max(4, Math.round((ya - yb)/1.2));
      for(let i=0;i<=n;i++){ const y = ya + (yb-ya)*i/n; i ? sd.lineTo(zBack(y) - off, y) : sd.moveTo(zBack(y) - off, y); }
      for(let i=n;i>=0;i--){ const y = ya + (yb-ya)*i/n; sd.lineTo(zBack(y) + .4, y); } return sd; };
    const piece = (sh, w, xc, m, b = 1.2) => { const e = ext(sh, w, b, m); e.geometry.rotateY(-Math.PI/2); e.geometry.translate(w/2 + xc, 0, 0); SG.add(e); e.castShadow = true; return e; };
    piece(prof(y0, y1, .1), wP, 0, mat(0xc9ccce, {r:.5}), .3);              // one grey pad on the bar's upper back where the plate lands
    const yP = -86, slope = (zBack(yP + .5) - zBack(yP - .5)), th = Math.atan2(-slope, 1);
    const pnl = new THREE.Group(); SG.add(pnl); pnl.position.set(0, yP, zBack(yP) - .2); pnl.rotation.x = Math.PI - th;   // +z of pnl = out of the saddle
    for(const sx of [-28, 28]) add(pnl, H.faceZ(new THREE.Mesh(new THREE.CylinderGeometry(3, 3, .2, 32), mat(0xc3c6c8, {r:.45}))), sx, 0, .02);
    { const ys = -93, ths = Math.atan2(-(zBack(ys + .5) - zBack(ys - .5)), 1), q = new THREE.Group(); SG.add(q); q.position.set(0, ys, zBack(ys) - .6); q.rotation.x = Math.PI - ths;
      add(q, H.rslab(13, 1.5, .4, .7, .1, mat(0x2c2e30, {r:.8})), 0, 0, -.1); }            // small slot below the panel
    // two Phillips wall screws on the band's back
    const scr = mat(0xb9bbbd, {r:.35, m:.6});
    for(const sx of [-31, 31]){ add(M, H.faceZ(new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, .6, 24), scr)), sx, -26, -.2);
      for(const r of [0, Math.PI/2]){ const sl = add(M, new THREE.Mesh(new THREE.BoxGeometry(2.6, .45, .2), mat(0x55585b,{r:.6})), sx, -26, -.55); sl.rotation.z = r; } }
  }
  if(g.userData.backSlot) g.userData.backSlot.visible = false;                                      // with the bracket the plate has a raised pad instead
  add(M, H.rslab(20, 17, 1.4, 1.5, .4, white), 0, 31.5, 3.65);
  { const b = add(M, H.rslab(11, 4.6, .8, 2.3, .3, white), 0, 46.5, 16); b.rotation.x = -Math.PI/2; }   // the oval button on top of the mount
  zones.sort((a, b) => a.pos.x - b.pos.x); g.userData.spotZones = zones;   // demo.js lights one zone at a time to follow someone
  return g;
};
