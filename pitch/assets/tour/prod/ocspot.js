// Spotlight Pro (Gen 3): an ATTACHMENT for the Outdoor Camera Pro. The camera (mount, collar, ball, head) is the ocp model
// unchanged; the Spotlight's bracket continues the mount's wall plate down the wall as a band flush with the mount sides, bends
// forward (J) into a thin tongue lying on top of a trapezoid LED light bar. Wall at z = 0, face +z.
// Authored in millimetres inside a group scaled to metres; origin = centre of the camera mount footprint (as in ocp).
export default H => {
  const { THREE, G, add, mat, ext, rr4 } = H;
  const g = H.models.ocp();                                  // identical camera + mount
  // the Spotlight's backing runs straight up behind the camera mount (product renders): the camera sits 4 mm forward on it
  const TP = 4; for(const c of g.children) c.position.z += TP/1000;
  { const hp = g.userData.headPose; if(hp){ hp.ball.z += TP/1000; hp.glass.z += TP/1000; } }
  const M = add(g, G()); M.scale.setScalar(.001);
  const V2 = (x, y) => new THREE.Vector2(x, y);

  const white = new THREE.MeshPhysicalMaterial({color:0xecedee, roughness:.6, clearcoat:.08, clearcoatRoughness:.6, sheen:.3, sheenRoughness:.8, sheenColor:0xffffff});
  const barW = new THREE.MeshPhysicalMaterial({color:0xeeeff0, roughness:.5, clearcoat:.15, clearcoatRoughness:.45, sheen:.3, sheenRoughness:.7, sheenColor:0xffffff});
  const refl = new THREE.MeshPhysicalMaterial({color:0xf3f3f4, roughness:.7, sheen:.2, sheenColor:0xffffff});
  const capWall = new THREE.MeshPhysicalMaterial({color:0x8f9396, roughness:.7});
  const capFloor = new THREE.MeshPhysicalMaterial({color:0xe6e8e9, roughness:.7});   // housing behind the glass: white, so the curved corners read as one sweep (no seams)

  // ---------------------------------------------------------------- light bar section / plan parameters
  // top at y = -85 (at z = 20) sloping down toward the front (the whole bar, tongue and saddle are sheared, slope S), bottom
  // y = -152, faces leaning back 13 mm toward the bottom, near-semicircular back (rearmost z = 8), big round wing/back corners
  const zF = 93, yT = -85, yB = -152, lean = 13, leanW = 6, S = .12, wing = V2(.93, .37).normalize(), cW = wing.x*61 + wing.y*zF;   // centre face 122 at the top, wings ~68 deg to the wall
  const yc = (yT + yB)/2, ry = (yT - yB)/2;
  const zBack = y => 8 + 14*(1 - Math.sqrt(Math.max(0, 1 - ((y - yc)/ry)**2)));   // near-semicircular back
  const Wb = 77, Tb = 10, Ro = 30, Ri = Ro - Tb, tT = 4, zTg = 74, yTop = -49.4;   // band starts just inside the mount's rim (no notch)

  // sheared group for everything that sits on / is the bar: y' = y - S*(z - 20)
  const SG = new THREE.Group(); M.add(SG); SG.matrixAutoUpdate = false;
  SG.matrix.set(1,0,0,0, 0,1,-S,20*S, 0,0,1,0, 0,0,0,1);

  // ---------------------------------------------------------------- bracket: vertical band (flush with the mount's 76.2 mm plate) + J bend
  const yTg = yT - S*(Ro - 20);                               // tongue underside where the bend meets it (sheared bar top)
  { const s = new THREE.Shape();                              // profile in (u = z, v = y)
    s.moveTo(0, yTop); s.lineTo(0, yTg + Ro);
    s.absarc(Ro, yTg + Ro, Ro, Math.PI, 1.5*Math.PI, false);
    s.lineTo(Ro + 6, yTg - S*6); s.lineTo(Ro + 6, yTg - S*6 + tT); s.lineTo(Ro, yTg + tT);
    s.absarc(Ro, yTg + tT + Ri, Ri, 1.5*Math.PI, Math.PI, true);
    s.lineTo(Tb, yTop); s.lineTo(0, yTop);
    const j = ext(s, Wb, 3, white);
    j.geometry.rotateY(-Math.PI/2); j.geometry.translate(Wb/2, 0, 0); M.add(j); j.castShadow = j.receiveShadow = true;
    { const bp = new THREE.Shape(), w = 38.5, r = 10, yt = 44, yb = -56;   // backing plate behind the mount: the band's back face carried up to the mount's top, R10 top corners like the mount
      bp.moveTo(-w, yb); bp.lineTo(w, yb); bp.lineTo(w, yt - r); bp.absarc(w - r, yt - r, r, 0, Math.PI/2, false); bp.lineTo(-w + r, yt); bp.absarc(-w + r, yt - r, r, Math.PI/2, Math.PI, false); bp.lineTo(-w, yb);
      { const hw = 35.5, hy0 = -2.75 - 43.75, hy1 = -2.75 + 43.75, hr = 7, h = new THREE.Path();   // open in the middle like the mount's back (the cavity with the screw panel shows from behind)
        h.moveTo(-hw + hr, hy0); h.absarc(-hw + hr, hy0 + hr, hr, -Math.PI/2, -Math.PI, true); h.lineTo(-hw, hy1 - hr); h.absarc(-hw + hr, hy1 - hr, hr, Math.PI, Math.PI/2, true);
        h.lineTo(hw - hr, hy1); h.absarc(hw - hr, hy1 - hr, hr, Math.PI/2, 0, true); h.lineTo(hw, hy0 + hr); h.absarc(hw - hr, hy0 + hr, hr, 0, -Math.PI/2, true); bp.holes.push(h); }
      const pe = ext(bp, TP - .3, .3, white); M.add(pe); pe.castShadow = pe.receiveShadow = true; }
    add(M, H.rslab(77, 7, 7, 3, 1, white), 0, -53, 3.5);   // transition block under the mount: R1 wall-side edges like the plate, so no notch where band and mount meet
    { const f7 = new THREE.Shape(), r7 = 7; f7.moveTo(Tb - .5, -49.4); f7.lineTo(Tb + r7, -49.4);   // R7 concave fillet: band front meets the mount's bottom end
      for(let k=1;k<=10;k++){ const a = Math.PI/2*k/10; f7.lineTo(Tb + r7 - r7*Math.sin(a), -49.4 - r7 + r7*Math.cos(a)); }
      f7.lineTo(Tb - .5, -49.4 - r7); f7.lineTo(Tb - .5, -49.4);
      const g7 = new THREE.ExtrudeGeometry(f7, {depth:Wb - 2, bevelEnabled:false, curveSegments:12}); g7.rotateY(-Math.PI/2); g7.translate((Wb - 2)/2, 0, 0); M.add(new THREE.Mesh(g7, white)); }
    // thin tongue lying on the sloped bar top: plan rounded rectangle, R10 front corners, 4 mm thick (a real step), to z = 74
    const t = ext(rr4(Wb, zTg - Ro + 2, [10, 10, 0, 0], 0, (zTg + Ro - 2)/2), tT, 1.2, white);
    t.geometry.rotateX(Math.PI/2); t.geometry.translate(0, yT + tT, 0);
    { const Pt = t.geometry.attributes.position;                // taper: 4 mm thick, thinning to 2 mm over the last 15 mm
      for(let i=0;i<Pt.count;i++){ const z = Pt.getZ(i); if(z > zTg - 15){ const f = 1 - .5*(z - (zTg - 15))/15; Pt.setY(i, yT + (Pt.getY(i) - yT)*f); } }
      t.geometry.computeVertexNormals(); }
    SG.add(t); t.castShadow = t.receiveShadow = true;
    // true R10 fillet (rolling ball) where the outer bend meets the saddle on the bar's back: no ledge or fin from behind
    { const Cb = V2(Ro, yTg + Ro), rf = 10, sad = yu => { const z = zBack(yu) - 2.5; return V2(z, yu - S*(z - 20)); };
      let best = null;
      for(let yu = yT + 1; yu > -112; yu -= .05){ const P = sad(yu), Q = sad(yu - .05), T = Q.clone().sub(P).normalize(); let N = V2(-T.y, T.x); if(N.x > 0) N.negate();
        const Fc = P.clone().addScaledVector(N, rf); if(Fc.distanceTo(Cb) >= Ro + rf){ best = {P, Fc}; } else if(best) break; }
      let Pc = null; for(let th = Math.PI; th < 1.5*Math.PI; th += .002){ const b = V2(Ro + Ro*Math.cos(th), yTg + Ro + Ro*Math.sin(th)), yu = b.y + S*(b.x - 20); if(b.x >= zBack(yu) - 2.5){ Pc = b; break; } }
      if(best && Pc){ const { P, Fc } = best, T1 = Cb.clone().add(Fc.clone().sub(Cb).multiplyScalar(Ro/(Ro + rf)));
        let a0 = Math.atan2(P.y - Fc.y, P.x - Fc.x), a1 = Math.atan2(T1.y - Fc.y, T1.x - Fc.x); while(a1 - a0 > Math.PI) a1 -= 2*Math.PI; while(a0 - a1 > Math.PI) a1 += 2*Math.PI;
        const fs = new THREE.Shape(); fs.moveTo(T1.x, T1.y); fs.lineTo(Pc.x + .3, Pc.y + .3); fs.lineTo(P.x, P.y);
        for(let k=1;k<=16;k++){ const a = a0 + (a1 - a0)*k/16; fs.lineTo(Fc.x + rf*Math.cos(a), Fc.y + rf*Math.sin(a)); }
        const gf = new THREE.ExtrudeGeometry(fs, {depth:Wb - 2, bevelEnabled:false, curveSegments:12}); gf.rotateY(-Math.PI/2); gf.translate((Wb - 2)/2, 0, 0); M.add(new THREE.Mesh(gf, white)); } }
  }

  // ---------------------------------------------------------------- light bar housing
  const lines = (d, y) => [ [wing.x, wing.y, cW - d[1]], [0, 1, zF - d[0]], [-wing.x, wing.y, cW - d[1]], [0, -1, -zBack(y)] ];   // d = [centre inset, wing inset]   // CCW by normal angle
  const RC = [18, 18, 16, 16];                                // broad front-to-wing curves (the glass sweeps round them), rounded wing/back ends
  const nC = 10, nE = 14, B = nC + nE, NP = 4*B, GW = 5;        // GW: arc points the glass wraps round each wing end
  const outline = (d, y) => {                                 // rounded convex polygon from half-planes n.p <= c, fixed topology
    const L = lines(d, y), P = [];
    const isect = (a, b) => { const det = a[0]*b[1] - a[1]*b[0]; return [(a[2]*b[1] - b[2]*a[1])/det, (a[0]*b[2] - b[0]*a[2])/det]; };
    const arcs = L.map((a, k) => { const b = L[(k+1)%4], R = RC[k], c = isect([a[0],a[1],a[2]-R], [b[0],b[1],b[2]-R]);
      let a0 = Math.atan2(a[1], a[0]), a1 = Math.atan2(b[1], b[0]); while(a1 < a0) a1 += 2*Math.PI; return {c, R, a0, a1}; });
    arcs.forEach((A, k) => { for(let i=0;i<=nC;i++){ const t = A.a0 + (A.a1-A.a0)*i/nC; P.push([A.c[0] + A.R*Math.cos(t), A.c[1] + A.R*Math.sin(t)]); }
      const Bk = arcs[(k+1)%4], e0 = P[P.length-1], e1 = [Bk.c[0] + Bk.R*Math.cos(Bk.a0), Bk.c[1] + Bk.R*Math.sin(Bk.a0)];
      for(let i=1;i<nE;i++) P.push([e0[0] + (e1[0]-e0[0])*i/nE, e0[1] + (e1[1]-e0[1])*i/nE]); });
    return P; };
  // how much of the window-band recess each outline point gets: full on the front and wings, fading out just behind the
  // window's rear ends, none round the back (so the rear ends stay one clean round surface)
  const sm = t => t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3 - 2*t);
  // the window runs the full length of each wing and wraps on round its rounded end (owner: "the glass curves around and goes to
  // the edge on the sides"): full recess through the wing/back corner arcs' first half, fading out before the back proper
  const recessW = i => { if(i <= 2*B + GW) return 1; if(i < 2*B + nC) return sm((2*B + nC - 1 - i)/(nC - 1 - GW));
    if(i < 3*B) return 0; if(i < 3*B + nC - GW) return sm((i - 3*B - 1)/(nC - 1 - GW)); return 1; };
  const LA = (y, e = 0) => { const t = (yT - y)/(yT - yB); return [lean*t + e, leanW*t + e]; };   // insets [centre, wing] at height y
  const dGlass = .6, dPlate = 1.6, band = 3.9;                 // window 0.6 under the lip, reflector face 1 mm behind it, housing behind the plates
  const wY0 = yT - 4.5, wY1 = yB + 4.5;
  const levels = [];                                          // [y, extra inset, recessed band?]
  for(let i=0;i<=8;i++){ const a = i/8*Math.PI/2; levels.push([yT - 4 + 4*Math.cos(a), 4 - 4*Math.sin(a), 0]); }      // top edge R4
  levels.push([wY0 + .3, 0, 0], [wY0 + .15, .3, 2], [wY0, band, 1]);   // flag 2 = window-edge step: fades out with the recess (no fin at the rear)
  for(let y = wY0 - 4; y > wY1 + 1; y -= 4) levels.push([y, band, 1]);
  levels.push([wY1, band, 1], [wY1 - .15, .3, 2], [wY1 - .3, 0, 0]);
  for(let i=0;i<=8;i++){ const a = i/8*Math.PI/2; levels.push([yB + 4 - 4*Math.sin(a), 4 - 4*Math.cos(a), 0]); }      // bottom edge R4
  const pos = [], idxA = [], idxB = [];
  for(const [y, d, f] of levels){ const P0 = outline(LA(y), y), P1 = outline(LA(y, d), y);
    for(let i=0;i<NP;i++){ const w = f ? recessW(i) : 1;   // f 1/2 = recess rows
      const q = d ? [P0[i][0] + (P1[i][0]-P0[i][0])*(f ? w : 1), P0[i][1] + (P1[i][1]-P0[i][1])*(f ? w : 1)] : P0[i];
      pos.push(q[0], y, q[1]); } }
  for(let r=0;r<levels.length-1;r++){ const into = (levels[r][2] === 1 && levels[r+1][2] === 1) ? idxB : idxA;
    for(let i=0;i<NP;i++){ const a = r*NP+i, b = r*NP+(i+1)%NP, c = a+NP, d = b+NP; into.push(a,b,c, b,d,c); } }
  const cT = pos.length/3; pos.push(0, yT, 55); const cB = pos.length/3; pos.push(0, yB, 50);
  const oB = (levels.length-1)*NP; for(let i=0;i<NP;i++){ idxA.push(cT, (i+1)%NP, i); idxA.push(cB, oB+i, oB+(i+1)%NP); }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  bg.setIndex([...idxA, ...idxB]); bg.addGroup(0, idxA.length, 0); bg.addGroup(idxA.length, idxB.length, 1); bg.computeVertexNormals();
  const bar = new THREE.Mesh(bg, [barW, capFloor]); bar.castShadow = bar.receiveShadow = true; SG.add(bar);

  // ---------------------------------------------------------------- LED faces: white reflector plate 1 mm behind the window with 3 real
  // capsule recesses (2.5 deep, darker walls, grey floor) x 2 clear TIR domes with a faceted core
  const lensM = new THREE.MeshPhysicalMaterial({color:0xc3c8cc, roughness:.03, metalness:.05, clearcoat:1, clearcoatRoughness:.02, transparent:true, opacity:.4, specularIntensity:1, envMapIntensity:2, depthWrite:false});   // clear grey glass
  const coreM = new THREE.MeshPhysicalMaterial({color:0x6b7075, roughness:.2, metalness:.3, clearcoat:1});
  const die = mat(0xefe9da, {r:.4, x:{emissive:0x2a2822}});
  const domeGeo = new THREE.SphereGeometry(5.1, 40, 16, 0, Math.PI*2, 0, Math.PI/2); domeGeo.scale(1, .56, 1);
  const coneGeo = new THREE.ConeGeometry(2.6, 1.8, 24, 1, true);
  const wallM = new THREE.MeshPhysicalMaterial({vertexColors:true, roughness:.7});          // capsule walls shaded floor -> lip
  const sW = 37, fc = V2(61, zF), wd = V2(wing.y, -wing.x), faces = [
    { n: V2(0, 1), p: V2(0, zF), w: 100, cols: [-28, 0, 28], ln: lean },
    { n: V2(wing.x, wing.y), p: V2(fc.x + wd.x*sW, fc.y + wd.y*sW), w: 42, cols: [-14, 0, 14], ln: leanW },
    { n: V2(-wing.x, wing.y), p: V2(-fc.x - wd.x*sW, fc.y + wd.y*sW), w: 42, cols: [-14, 0, 14], ln: leanW } ];
  /* five light zones, as on the real Spotlight Pro (Timeline 1.MOV): left wing, the front panel's three columns, right wing. Each has its own
     LED material and a fixed aim (g-local metres; the model is authored in mm), so demo.js can hand the light from zone to zone. */
  const zones = [];
  faces.forEach((F, fi) => { F.refl = refl.clone(); F.zone = {}; });
  for(const F of faces){
    const slant = Math.hypot(yT - yB, F.ln), dv = V2(F.ln, yT - yB).normalize();
    const hW = (wY0 - wY1)*slant/(yT - yB) + 2, vMid = (yT - (wY0 + wY1)/2)/(yT - yB)*slant;
    const f = new THREE.Group(); SG.add(f);
    const t = new THREE.Vector3(F.n.y, 0, -F.n.x), nh = new THREE.Vector3(F.n.x, 0, F.n.y);
    const down = nh.clone().multiplyScalar(-dv.x).add(new THREE.Vector3(0, -dv.y, 0)).normalize();
    const up = down.clone().negate(), out = new THREE.Vector3().crossVectors(t, up).normalize();
    f.matrix.makeBasis(t, up, out); f.matrix.setPosition(new THREE.Vector3(F.p.x, yT, F.p.y).addScaledVector(down, vMid)); f.matrixAutoUpdate = false;
    const zp = -dPlate*dv.y, zfl = -band*dv.y;               // plate face, capsule floor (housing band) along the face normal
    const plate = new THREE.Shape(); { const w = F.w/2, h = hW/2; plate.moveTo(-w, -h); plate.lineTo(w, -h); plate.lineTo(w, h); plate.lineTo(-w, h); plate.lineTo(-w, -h); }
    for(const cx of F.cols){ const p = new THREE.Path(); p.absarc(cx, 12, 6.2, 0, Math.PI, false); p.absarc(cx, -12, 6.2, Math.PI, 2*Math.PI, false); p.closePath(); plate.holes.push(p); }
    const pg = new THREE.ExtrudeGeometry(plate, {depth:zp - zfl - 2*.5 + .2, bevelEnabled:true, bevelThickness:.5, bevelSize:.5, bevelOffset:-.5, bevelSegments:3, curveSegments:24});
    { const P = pg.attributes.position, col = new Float32Array(P.count*3), D = zp - zfl + .2, a = new THREE.Color(0x8f9396), b = new THREE.Color(0xe6e7e8), c = new THREE.Color();
      for(let i=0;i<P.count;i++){ c.copy(a).lerp(b, Math.max(0, Math.min(1, P.getZ(i)/D))); col[3*i] = c.r; col[3*i+1] = c.g; col[3*i+2] = c.b; }
      pg.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    const pm = add(f, new THREE.Mesh(pg, [F.refl, wallM]), 0, 0, zfl - .2); pm.receiveShadow = true;
    for(const cx of F.cols) for(const cy of [-12, 12]){
      const zk = F === faces[0] ? cx : 'w';
      if(!F.zone[zk]){ const front = F === faces[0], a = front ? cx/28*.45 : 0;   // front columns fan out ~26 deg; wings aim along their face
        const dir = front ? new THREE.Vector3(Math.sin(a), 0, Math.cos(a)) : new THREE.Vector3(F.n.x, 0, F.n.y);
        F.zone[zk] = { die:die.clone(), refl:F.refl, pos:new THREE.Vector3((front ? cx : F.p.x)/1000, (yT + yB)/2000, (front ? zF : F.p.y)/1000), dir }; zones.push(F.zone[zk]);
        const Z = F.zone[zk], lens = Z.lens = lensM.clone(), core = Z.core = coreM.clone(), W = new THREE.Color(0xfff4e2);
        Z.glow = v => { lens.emissive.copy(W); lens.emissiveIntensity = 3.4*v; lens.opacity = .4 + .55*v; core.emissive.copy(W); core.emissiveIntensity = 7*v; }; }   // lit: the whole lens glows white (the demo video)
      const dmesh = add(f, new THREE.Mesh(domeGeo, F.zone[zk].lens), cx, cy, zfl + .05); dmesh.rotation.x = Math.PI/2; dmesh.renderOrder = 1;
      add(f, new THREE.Mesh(coneGeo, F.zone[zk].core), cx, cy, zfl + 1.0).rotation.x = Math.PI/2;   // faceted core, apex up inside the dome
      add(f, H.faceZ(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .2, 16), F.zone[zk].die)), cx, cy, zfl + .1); }
  }

  // ---------------------------------------------------------------- clear wraparound window: 0.6 under the lip, R10 corners, ends 4 mm before
  // each wing's round back end, 2 mm smoky cut edge all round
  { const chainAt = (d, y) => { const P = outline(d, y), ring = P.concat(P), out = [];
      for(let i = 3*B + nC - GW; i <= 6*B + GW; i++) out.push(ring[i]); return out; };   // round the right wing's end -> front -> round the left wing's end
    const sample = (C, u) => { const L = [0]; for(let i=1;i<C.length;i++) L.push(L[i-1] + Math.hypot(C[i][0]-C[i-1][0], C[i][1]-C[i-1][1]));
      const s = u*L[L.length-1]; let k = 1; while(k < L.length-1 && L[k] < s) k++; const fr = (s - L[k-1])/(L[k]-L[k-1] || 1);
      return [C[k-1][0] + (C[k][0]-C[k-1][0])*fr, C[k-1][1] + (C[k][1]-C[k-1][1])*fr, L[L.length-1]]; };
    const Lall = sample(chainAt(LA(yc), yc), 1)[2], Ltot = Lall - 4, Rw = 16, K = 260;   // window length fixed: its ends are vertical lines 7 mm before the wing ends at mid height
    const yTopAt = s => wY0 + .2 - (s < Rw ? Rw - Math.sqrt(Rw*Rw - (Rw - s)**2) : 0), yMid = (wY0 + wY1)/2;
    const glass = new THREE.MeshPhysicalMaterial({color:0xeef2f5, roughness:.03, metalness:0, transparent:true, opacity:.3, clearcoat:1, clearcoatRoughness:.02, specularIntensity:1, envMapIntensity:2.5, side:THREE.DoubleSide, depthWrite:false});
    const smoke = new THREE.MeshPhysicalMaterial({color:0xb4b8bb, roughness:.22, metalness:.55, clearcoat:.8, side:THREE.DoubleSide});   // bright silver cut edge (renders)
    const sheet = (rows, d, m, cols) => { const pos = [], idx = []; let R = 0;
      for(const v of cols){ const s = Math.min(v, 1 - v)*Ltot, ys = rows(s); R = ys.length;
        for(const y of ys){ const C = chainAt(LA(y, d), y), Ly = sample(C, 1)[2], u = 2/Ly + v*(1 - 4/Ly); const [x, z] = sample(C, u); pos.push(x, y, z); } }   // ends 8 mm from the wing's rear edge on every row
      for(let c=0;c<cols.length-1;c++) for(let r=0;r<R-1;r++){ const a = c*R+r, b = a+1, cc = a+R, dd = cc+1; idx.push(a,cc,b, b,cc,dd); }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setIndex(idx); ge.computeVertexNormals();
      const m2 = new THREE.Mesh(ge, m); SG.add(m2); return m2; };
    const U = []; for(let i=0;i<=K;i++){ const v = i/K; U.push(.5 - .5*Math.cos(v*Math.PI)); }
    const span = s => { const t = yTopAt(s), b = 2*yMid - t; return [t, (t + yMid)/2, yMid, (b + yMid)/2, b]; };
    sheet(span, dGlass, glass, U).renderOrder = 2;
    { // smooth bends (owner: no hard lines round the bend): the white reflector face follows the bar's round front-to-wing corners. The flat
      // LED plates stop where the curve starts; a curved strip just proud of them (it hides their end walls) carries the face round the corner.
      const cov = (x, z, m = 3) => faces.some(F => { const n = F.n, dx = x - F.p.x, dz = z - F.p.y; return Math.abs(dx*n.y - dz*n.x) < F.w/2 - m && Math.abs(dx*n.x + dz*n.y) < 20; });
      const rows = []; for(let k = 0; k <= 16; k++) rows.push(wY0 + .3 + (wY1 - .3 - wY0 - .3)*k/16);
      const at = (y, e = -.12) => chainAt(LA(y, dPlate + e), y), mid = at((wY0 + wY1)/2), runs = []; let r0 = -1;
      mid.forEach((p, i) => { const c = cov(p[0], p[1]); if(!c && r0 < 0) r0 = i; if(c && r0 >= 0){ runs.push([r0, i - 1]); r0 = -1; } }); if(r0 >= 0) runs.push([r0, mid.length - 1]);
      faces.forEach(F => { F.refl.side = THREE.DoubleSide; });
      for(let [a, b] of runs){ const isEnd = a === 0 || b === mid.length - 1;
        if(isEnd){ while(a < b && cov(mid[a][0], mid[a][1], -.4)) a++; while(b > a && cov(mid[b][0], mid[b][1], -.4)) b--; }   // wing ends: start just past the plate's edge, clear of its outer LED capsules
        const i0 = isEnd ? Math.max(0, a - (a ? 1 : 0)) : Math.max(0, a - 2), i1 = isEnd ? Math.min(mid.length - 1, b + (b < mid.length - 1 ? 1 : 0)) : Math.min(mid.length - 1, b + 2)   /* also round each wing's end: white behind the glass there, never a see-through bubble */, nc = i1 - i0 + 1, pos = [], idx = [];   // 2 points of overlap onto each plate
        const end = i0 === 0 || i1 === mid.length - 1;   // wing ends: just behind the plate, so it never covers the outer LEDs
        for(const y of rows){ const C = at(y, end ? .3 : -.12); for(let i = i0; i <= i1; i++) pos.push(C[i][0], y, C[i][1]); }
        for(let r = 0; r < rows.length - 1; r++) for(let c = 0; c < nc - 1; c++){ const p = r*nc + c, q = p + 1, s = p + nc, t = s + 1; idx.push(p, s, q, q, s, t); }
        const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setIndex(idx); ge.computeVertexNormals();
        const m2 = new THREE.Mesh(ge, faces[0].refl); m2.receiveShadow = true; SG.add(m2); } }
    { // smoky cut edge: one closed 2 mm ribbon swept round the window outline (straight runs, R10 corners, vertical ends)
      const L2 = [], push = (a, y) => { const q = L2[L2.length - 1]; if(!q || Math.hypot(q[0] - a, q[1] - y) > 1e-3) L2.push([a, y]); };
      const Ks = 160, vv = i => .5 - .5*Math.cos(Math.PI*i/Ks), bot = s2 => 2*yMid - yTopAt(s2);
      for(let i=0;i<=Ks;i++){ const v = vv(i); push(v*Ltot, yTopAt(Math.min(v, 1 - v)*Ltot)); }      // top, left -> right
      { const t1 = yTopAt(0), b1 = bot(0); for(let k=1;k<8;k++) push(Ltot, t1 + (b1 - t1)*k/8); }    // right end, down
      for(let i=Ks;i>=0;i--){ const v = vv(i); push(v*Ltot, bot(Math.min(v, 1 - v)*Ltot)); }        // bottom, right -> left
      { const t1 = yTopAt(0), b1 = bot(0); for(let k=1;k<8;k++) push(0, b1 + (t1 - b1)*k/8); }       // left end, up
      const n2 = L2.length, map = (sa, y) => { const C = chainAt(LA(y, dGlass - .05), y), Ly = sample(C, 1)[2]; const [x, z] = sample(C, 2/Ly + (sa/Ltot)*(1 - 4/Ly)); return [x, y, z]; };
      const pos = [], idx = [];
      for(let i=0;i<n2;i++){ const a = L2[(i - 1 + n2) % n2], b = L2[(i + 1) % n2], tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty) || 1;
        const nx = ty/tl, ny = -tx/tl, P = L2[i];                                            // inward normal of the clockwise loop
        pos.push(...map(P[0], P[1]), ...map(P[0] + 2*nx, P[1] + 2*ny)); }
      for(let i=0;i<n2;i++){ const o = 2*i, o2 = 2*((i + 1) % n2); idx.push(o, o2, o + 1, o2, o2 + 1, o + 1); }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setIndex(idx); ge.computeVertexNormals();
      SG.add(new THREE.Mesh(ge, smoke)); }
  }

  // ---------------------------------------------------------------- saddle: the band's foot wraps 2.5 mm thick over the bar's rounded upper
  // back, a little wider than the band; recessed grey screw panel with two flush caps and a small slot below it (detail_backbar)
  { const Ws = 85, pT = -93.5, pB = -105.5, wP = 62, y0 = yT - 2, y1 = -110;   // saddle starts just below the bar's top edge (no corner poking above it)
    const prof = (ya, yb, off) => { const sd = new THREE.Shape(), n = Math.max(4, Math.round((ya - yb)/1.2));
      for(let i=0;i<=n;i++){ const y = ya + (yb-ya)*i/n; i ? sd.lineTo(zBack(y) - off, y) : sd.moveTo(zBack(y) - off, y); }
      for(let i=n;i>=0;i--){ const y = ya + (yb-ya)*i/n; sd.lineTo(zBack(y) + .4, y); } return sd; };
    const piece = (sh, w, xc, m, b = 1.2) => { const e = ext(sh, w, b, m); e.geometry.rotateY(-Math.PI/2); e.geometry.translate(w/2 + xc, 0, 0); SG.add(e); e.castShadow = true; return e; };
    piece(prof(y0, pT, 2.5), Ws, 0, white, 2); piece(prof(pB, y1, 2.5), Ws, 0, white, 2);
    const sw = (Ws - wP)/2; for(const sg of [-1, 1]) piece(prof(pT, pB, 2.5), sw, sg*(wP/2 + sw/2), white, .8);
    piece(prof(pT + .2, pB - .2, 1.5), wP - .4, 0, mat(0xaeb1b4, {r:.55}), .4);              // grey screw panel, 1 mm below the saddle skin
    const yP = (pT + pB)/2, slope = (zBack(yP + .5) - zBack(yP - .5)), th = Math.atan2(-slope, 1);
    const pnl = new THREE.Group(); SG.add(pnl); pnl.position.set(0, yP, zBack(yP) - 1.5); pnl.rotation.x = Math.PI - th;   // +z of pnl = out of the saddle
    for(const sx of [-24, 24]) add(pnl, H.faceZ(new THREE.Mesh(new THREE.CylinderGeometry(3, 3, .2, 32), mat(0xc3c6c8, {r:.45}))), sx, 0, .02);
    { const ys = -108, ths = Math.atan2(-(zBack(ys + .5) - zBack(ys - .5)), 1), q = new THREE.Group(); SG.add(q); q.position.set(0, ys, zBack(ys) - 2.5); q.rotation.x = Math.PI - ths;
      add(q, H.rslab(10, 1.5, .4, .7, .1, mat(0x2c2e30, {r:.8})), 0, 0, -.1); }            // small slot below the panel
    // two Phillips wall screws on the band's back
    const scr = mat(0xb9bbbd, {r:.35, m:.6});
    for(const sx of [-27, 27]){ add(M, H.faceZ(new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, .6, 24), scr)), sx, -56, -.2);
      for(const r of [0, Math.PI/2]){ const sl = add(M, new THREE.Mesh(new THREE.BoxGeometry(2.6, .45, .2), mat(0x55585b,{r:.6})), sx, -56, -.55); sl.rotation.z = r; } }
  }
  zones.sort((a, b) => a.pos.x - b.pos.x); g.userData.spotZones = zones;   // demo.js lights one zone at a time to follow someone
  return g;
};
