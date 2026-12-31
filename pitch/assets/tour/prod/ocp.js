// Outdoor Camera Pro (Gen 3). Wall-mounted: back on the wall at z = 0, face toward +z, origin = centre of the mount footprint.
// Mount measured off the official renders, with a bumpy locking collar; ball + short neck into a recessed slot in the lower back of a
// shallow (42 mm) rounded-square head. Everything below is authored in millimetres inside a group scaled to metres.
export default H => {
  const { THREE, G, add, mat, DEC, decal, dome, ext, rrShape } = H;
  const g = G(), M = add(g, G()); M.scale.setScalar(.001);
  // the thin back layer (owner: like the real one, never a block): the same outline as the front shell, meeting it at a hairline
  // seam 8.5 mm off the wall, where the mount is widest, drawing in a touch from there and rounding 2 mm into the wall
  const DZ = 0, SEAM = 8.5;
  const V2 = (x, y) => new THREE.Vector2(x, y);
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  // ---------------------------------------------------------------- materials
  const shellW = new THREE.MeshPhysicalMaterial({color:0xeeeff0, roughness:.46, clearcoat:.18, clearcoatRoughness:.45, sheen:.35, sheenRoughness:.7, sheenColor:0xffffff});
  const mountW = new THREE.MeshPhysicalMaterial({color:0xecedee, roughness:.62, clearcoat:.08, clearcoatRoughness:.6, sheen:.3, sheenRoughness:.8, sheenColor:0xffffff});
  const bezelK = new THREE.MeshPhysicalMaterial({color:0x080809, roughness:.2, clearcoat:.6, clearcoatRoughness:.12, specularIntensity:.7});
  const glassK = new THREE.MeshPhysicalMaterial({color:0x000000, roughness:.03, specularIntensity:.32, specularColor:0x9a9a9a, envMapIntensity:1});   // near-black; F90 held down so it isn't pale at grazing angles
  const satinK = new THREE.MeshPhysicalMaterial({color:0x0e0e0f, roughness:.5, metalness:0, specularIntensity:.4, envMapIntensity:.15, side:THREE.DoubleSide});   // satin ring: rougher / duller than the glass
  const lensM = new THREE.MeshPhysicalMaterial({color:0x141a26, roughness:.03, metalness:.2, clearcoat:1, clearcoatRoughness:0, envMapIntensity:1.6, iridescence:.25, iridescenceIOR:1.5, iridescenceThicknessRange:[200,320]});
  const dimK = mat(0x1e1e1f, {r:.35});

  // ---------------------------------------------------------------- mount, measured off the official side and from-below renders:
  // one smooth shell, 77 x 98, whose front edge rolls over in a wide curve; the speaker mesh wraps round that curve. z = 0 is the wall.
  const C = { x:0, y:21, zf:47.8, r:19.4 };                 // collar axis, front face, radius
  const MT = 48.45, MB = -49.5, MC = (MT + MB)/2, MH = MT - MB, MR = 18;
  const PROF = [[0,2.25],[.1,1.63],[.25,1.28],[.5,.9],[.8,.63],[1.2,.4],[1.6,.28],[2.1,.23],[3.5,.16],[6,.07],[8.5,0],[11,0],[14.5,.12],[16.5,.3],[18.7,.6],[20.7,1],[22.6,1.75],[24.3,2.9],[25.6,4.4],[26.5,6.1],[27.2,8.1],[27.68,10.4],[27.94,12.7],[28,14.5]];   // [z, inset from the widest outline]
  const profAt = z => { let i = 1; while(i < PROF.length-1 && PROF[i][0] < z) i++; const a = PROF[i-1], b = PROF[i]; return a[1] + (b[1]-a[1])*Math.max(0, Math.min(1, (z-a[0])/(b[0]-a[0]))); };
  const mR = q => Math.max(9, MR - .55*q);                  // plan corner radius at an inset
  { // white shell: rounded-rectangle rings from the wall to the flat front, closed by a cap
    const nA = 14, nS = 6, ringM = q => { const w = 38.5 - q, h = MH/2 - q, rr = mR(q), cs = [[w-rr, h-rr], [-(w-rr), h-rr], [-(w-rr), -(h-rr)], [w-rr, -(h-rr)]], P = [];
      cs.forEach(([ax, ay], k) => { const [bx, by] = cs[(k+1)%4], a0 = k*Math.PI/2, a1 = a0 + Math.PI/2; for(let i=0;i<nA;i++){ const a = a0 + i/nA*Math.PI/2; P.push([ax + rr*Math.cos(a), MC + ay + rr*Math.sin(a)]); }
        for(let i=0;i<nS;i++){ const t = i/nS; P.push([ax + (bx-ax)*t + rr*Math.cos(a1), MC + ay + (by-ay)*t + rr*Math.sin(a1)]); } }); return P; };
    const zs = [0,.1,.25,.5,.8,1.2,1.6,2.1,3.5,6,8.5,11,12,14,15.7,16.7,17.7,18.7,19.7,20.7,21.7,22.7,23.7,24.5,25.2,25.7,26.2,26.6,27,27.3,27.6,27.8,27.95,28], pos = [], idx = [], N = 4*(nA+nS);
    zs.forEach(z => ringM(profAt(z)).forEach(([x, y]) => pos.push(x, y, z)));
    for(let k=0;k<zs.length-1;k++) for(let i=0;i<N;i++){ const a = k*N+i, b = k*N+(i+1)%N, c = a+N, d = b+N; idx.push(a,b,c, b,d,c); }
    const c0 = pos.length/3; pos.push(0, MC, 28); for(let i=0;i<N;i++) idx.push(c0, c0-N+i, c0-N+(i+1)%N);
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); mg.setIndex(idx); mg.computeVertexNormals();
    const m = add(M, new THREE.Mesh(mg, mountW)); m.castShadow = m.receiveShadow = true;
    { const q = [], ix = [], rs = [ringM(-.09), ringM(-.09)]; rs.forEach((R, k) => R.forEach(([x, y]) => q.push(x, y, SEAM + (k ? .11 : -.11)))); for(let i=0;i<N;i++){ const a = i, b = (i+1)%N; ix.push(a,b,a+N, b,b+N,a+N); }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); sg.setIndex(ix); add(M, new THREE.Mesh(sg, new THREE.MeshBasicMaterial({color:0x5f6163, side:THREE.DoubleSide}))); }   // the hairline seam
    const rimS = H.rr4(72.5, MH - 4.5, [16, 16, 16, 16], 0, MC); rimS.holes.push(H.rr4(69.6, MH - 7.4, [14.5, 14.5, 14.5, 14.5], 0, MC)); add(M, ext(rimS, 15.6, .3, mountW), 0, 0, 0); }   // the wall's edge, open behind
  { // speaker mesh: sides and bottom from 9 mm off the wall, round the curve and up the front to y = -4.6; round holes in staggered rows
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = '#d9dadb'; x.fillRect(0,0,64,64); x.fillStyle = '#0d0e0f';
    for(const [u, v] of [[0,0],[64,0],[0,64],[64,64],[32,32]]){ x.beginPath(); x.arc(u, v, 15.5, 0, Math.PI*2); x.fill(); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(1/1.75, 1/1.75);
    const meshM = new THREE.MeshPhysicalMaterial({color:0xffffff, map:t, roughness:.6, sheen:.2, sheenColor:0xffffff}), gapM = new THREE.MeshBasicMaterial({color:0x6d6f71, side:THREE.DoubleSide}), rimM = new THREE.MeshPhysicalMaterial({color:0xe6e7e8, roughness:.6});
    const yG = () => -6.2, nA = 16, nS = 8, nV = 5;      // one straight top edge
    const curve = (z, out, dy = 0) => { const q = profAt(z) - out, w = 38.5 - q, h = MH/2 - q, rr = mR(q), P = [], yb = MC - h + rr; // right side down, round the bottom, up the left side
      for(let i=0;i<nV;i++) P.push([w, yG(z) + dy + (yb - yG(z) - dy)*i/nV]); for(let i=0;i<nA;i++){ const a = -i/nA*Math.PI/2; P.push([w-rr + rr*Math.cos(a), yb + rr*Math.sin(a)]); }
      for(let i=0;i<nS;i++) P.push([(w-rr)*(1 - 2*i/nS), MC - h]); for(let i=0;i<nA;i++){ const a = -Math.PI/2 - i/nA*Math.PI/2; P.push([-(w-rr) + rr*Math.cos(a), yb + rr*Math.sin(a)]); }
      for(let i=0;i<=nV;i++) P.push([-w, yb + (yG(z) + dy - yb)*i/nV]); return P; };
    const sheet = (zs, out, dy, m) => { const pos = [], uv = [], idx = []; let N = 0;
      // hole pattern: flat on the front, and rolled on outward over the edge from there (so the rows run straight round every side)
      const run = z => { let a = 0; for(let i=zs.length-1;i>0 && zs[i] > z + 1e-6;i--) a += Math.hypot(zs[i]-zs[i-1], profAt(zs[i])-profAt(zs[i-1])); return a; };
      zs.forEach(z => { const q = profAt(z), P = curve(z, out, dy), a = run(z) - (profAt(28) - q); N = P.length;
        P.forEach((p, i) => { const f = i < nV ? 0 : i < nV+nA ? -(i-nV)/nA*Math.PI/2 : i < nV+nA+nS ? -Math.PI/2 : i < nV+2*nA+nS ? -Math.PI/2 - (i-nV-nA-nS)/nA*Math.PI/2 : -Math.PI, side = Math.abs(Math.sin(f)) < .01;
          pos.push(p[0], p[1], z + out*Math.min(1, q/6)); uv.push(p[0] + a*Math.cos(f), p[1] + (side ? 0 : a*Math.sin(f))); }); });
      for(let k=0;k<zs.length-1;k++) for(let i=0;i<N-1;i++){ const a = k*N+i, b = a+1, c = a+N, d = c+1; idx.push(a,c,b, b,c,d); }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); sg.setIndex(idx); sg.computeVertexNormals(); return add(M, new THREE.Mesh(sg, m)); };
    const zs = [17,17.7,18.7,19.7,20.7,21.7,22.7,23.7,24.5,25.2,25.7,26.2,26.6,27,27.3,27.6,27.8,27.95,28];
    sheet([15.6, 16.3, ...zs], .06, .2, gapM); sheet([16, 16.4, ...zs], .1, 0, rimM); sheet(zs, .15, -1, meshM);
    const P = curve(28, .1), cap = (dy, z, m) => add(M, new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(curve(28, .1, dy).map(([a, b]) => V2(a, b)))), m), 0, 0, z); cap(0, 28.1, rimM); cap(-1, 28.15, meshM).receiveShadow = true;
    add(M, new THREE.Mesh(new THREE.PlaneGeometry(2*P[0][0], .2), gapM), 0, P[0][1] + .1, 28.05); }
  // back of the mount (open toward the wall, ocp_back_1 / detail_back): floor 15 mm in, thin centre plate (face 6 mm off the wall),
  // four tall U-shaped screw towers with real keyholes, channel walls, the brass insert tube standing 4 mm proud, cable slot
  { const BK = add(M, G()); BK.scale.z = 16.7/14; BK.position.z = -.7 - 2*16.7/14;   // drawn 2..16 off the wall; the screw pads stand .7 proud of the rim, like the real one
    const inner = new THREE.MeshPhysicalMaterial({color:0xd6d7d8, roughness:.6, side:THREE.DoubleSide});
    const dark = mat(0x2e3032, {r:.85});
    add(BK, H.rslab(74.5, 95.5, 1, 16, .3, inner), 0, MC, 15.5);                      // cavity floor
    const plateM = new THREE.MeshPhysicalMaterial({color:0xe7e8e9, roughness:.55, side:THREE.DoubleSide});
    add(BK, H.rslab(42, 65, 2, 6, .5, plateM), 0, 14.5, 7);                               // centre plate, face at z = 6
    add(BK, H.rslab(38, 61, 9, 5, .5, inner), 0, 14.5, 11.5);                             // its supports down to the floor
    const keyhole = (cx, cy) => { const p = new THREE.Path(); p.absarc(cx, cy + 1.6, 2.4, 0, Math.PI, false); p.absarc(cx, cy - 1.6, 2.4, Math.PI, 2*Math.PI, false); p.closePath(); return p; };   // an upright oval
    for(const [bx, by] of [[-28, 33], [28, 29], [-28, -7], [28, -11]]){                // big U clips, 12 x 14, open to the rim
      const sg = Math.sign(bx), sh = H.rr4(13, 14, [6.4, 6.4, 6.4, 6.4], bx + sg*.5, by);
      sh.holes.push(keyhole(bx, by));
      add(BK, ext(sh, 13.2, .6, inner), 0, 0, 2);                                      // tower: z 2 -> 15.2
      add(BK, H.rslab(5, 8.5, .4, 1, .1, mat(0x6a6c6e, {r:.8})), bx, by, 4.2); }      // keyhole backing ~2 mm deep
    for(const rx of [-21.5, 21.5]) add(BK, H.rslab(1.8, 58, 12, .8, .4, inner), rx, 10, 9.3);
    for(const [rx, ry] of [[-34.6, 12], [34.6, 8]]) add(BK, H.rslab(2.2, 24, 12, .8, .4, inner), rx, ry, 9);   // side rails between the pads   // channel walls
    const brass = new THREE.MeshPhysicalMaterial({color:0xd8c48f, roughness:.35, metalness:.9, side:THREE.DoubleSide});
    const tube = new THREE.LatheGeometry([[3.6,0],[3.6,3.6],[3.8,3.8],[4.3,3.8],[4.5,3.6],[4.5,0]].map(([r,y]) => new THREE.Vector2(r, y)), 48);
    { const t = add(BK, new THREE.Mesh(tube, brass), 0, 6, 6); t.rotation.x = -Math.PI/2; }   // brass tube OD 9, 4.5 mm proud of the plate
    add(BK, H.faceZ(new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, .1, 24), mat(0x6b5a34, {r:.6}))), 0, 6, 4);
    { const sl = add(BK, H.rslab(3.5, 10, .2, 1.75, .05, mat(0xb4b6b8, {r:.7})), -8, -8, 5.9); sl.rotation.z = Math.PI/2; g.userData.backSlot = sl; } }
  // microphone pinhole on the +x side, just above the grille, near the 7 mm seam
  { const ph = add(M, new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, .4, 20), dimK), 38.35, -3, 13); ph.rotation.z = Math.PI/2; }

  // ---------------------------------------------------------------- dimpled locking collar (white, small raised bumps, a boss flowing out of the shell)
  {
    const zRoot = 25, zA = 31.7, zB = 45.4, zF = C.zf, R = C.r, bore = 13.55;
    // lathe: plain root band, dark shadow groove, (textured band added separately), plain front band, R1.5 front edge, front face, bore
    const prof = [[R+2, zRoot], [R+1.75, 26.4], [R+1.25, 27.3], [R+.75, 28.2], [R+.32, 29.2], [R+.08, 30.2], [R, 31], [R-.4, 31.1], [R-.4, 31.6], [R, zA]];
    const L1 = new THREE.LatheGeometry(prof.map(([r,z]) => new THREE.Vector2(r, z)), 96);
    const front = [[R, zB]]; for(let i=1;i<=8;i++){ const a = i/8*Math.PI/2; front.push([R-2.4+2.4*Math.cos(a), zF-2.4+2.4*Math.sin(a)]); }
    front.push([bore+.5, zF], [bore+.06, zF-.3], [bore, zF-1.2], [bore, zF-6]);
    const L2 = new THREE.LatheGeometry(front.map(([r,z]) => new THREE.Vector2(r, z)), 96);
    const colM = new THREE.MeshPhysicalMaterial({color:0xeeeff0, roughness:.6, sheen:.3, sheenRoughness:.8, sheenColor:0xffffff});
    for(const L of [L1, L2]){ const m = add(M, new THREE.Mesh(L, colM), C.x, C.y, 0); m.rotation.x = Math.PI/2; m.castShadow = true; }
    add(M, H.faceZ(new THREE.Mesh(new THREE.CylinderGeometry(R+.04, R+.04, .35, 96, 1, true), mat(0x4a4c4e, {r:.9}))), C.x, C.y, 31.35);   // the thin dark seam at its foot
    // the bore floor in shadow
    add(M, H.faceZ(new THREE.Mesh(new THREE.CylinderGeometry(bore, bore, .2, 48), mat(0x6c6e70,{r:.8}))), C.x, C.y, zF-6);
    // dimpled band: 54 dimples round x 8 staggered rows at 1.8 pitch, as a bump + shade texture
    const N = 57, rows = 9, pxP = 20, Wc = N*pxP, Hc = Math.round(rows*1.61/(2*Math.PI*R/N)*pxP);
    const cv = document.createElement('canvas'); cv.width = Wc; cv.height = Hc; const x = cv.getContext('2d');
    const cv2 = document.createElement('canvas'); cv2.width = Wc; cv2.height = Hc; const x2 = cv2.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0,0,Wc,Hc); x2.fillStyle = '#fff'; x2.fillRect(0,0,Wc,Hc);
    const rowH = Hc/rows, rD = pxP*1.2/(2*Math.PI*R/N)/2;
    for(let r=0;r<rows;r++) for(let i=-1;i<=N;i++){
      const cx = (i + (r%2)*.5 + .25)*pxP, cy = (r+.5)*rowH;
      const gr = x.createRadialGradient(cx, cy, 0, cx, cy, rD); gr.addColorStop(0,'#fff'); gr.addColorStop(.55,'#bbb'); gr.addColorStop(1,'#000');
      x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, rD, 0, Math.PI*2); x.fill();
      const g2 = x2.createRadialGradient(cx, cy-rD*.25, 0, cx, cy, rD); g2.addColorStop(0,'#fff'); g2.addColorStop(.62,'#fbfbfb'); g2.addColorStop(.88,'#b4b7ba'); g2.addColorStop(1,'#fff');
      x2.fillStyle = g2; x2.beginPath(); x2.arc(cx, cy, rD, 0, Math.PI*2); x2.fill();
    }
    const bt = new THREE.CanvasTexture(cv); bt.wrapS = THREE.RepeatWrapping; bt.anisotropy = 8;
    const ct = new THREE.CanvasTexture(cv2); ct.wrapS = THREE.RepeatWrapping; ct.colorSpace = THREE.SRGBColorSpace; ct.anisotropy = 8;
    const dimM = new THREE.MeshPhysicalMaterial({color:0xeeeff0, map:ct, bumpMap:bt, bumpScale:7, roughness:.62, sheen:.3, sheenRoughness:.8, sheenColor:0xffffff});
    const band = add(M, new THREE.Mesh(new THREE.CylinderGeometry(R, R, zB-zA, 216, 1, true), dimM), C.x, C.y, (zA+zB)/2);
    band.rotation.x = Math.PI/2; band.castShadow = true;
  }

  // ---------------------------------------------------------------- head shell (head-local mm: face at z = 0, +z out of the glass)
  const Zb = -43.5, Rt = 16, Rs = 17, Rbt = 22, Rc = 17;   // plan corner R17: the corner close-up reads rounder than the R13 spec
  const hwS = z => 42 - .11*Math.max(0, -z-2);
  // side profile (top and bottom) measured off the official side render (ODCP Gen 3 + Spotlight, face 84 tall): the top runs almost
  // level back and rolls into the back over ~20 mm; the bottom stays level two thirds of the way, then a long slant into the neck.
  // both corners measured off the official side render squared to the face: a slow draw-in, then one full round corner into the flat back
  // (lower corner: 3.7 mm in at 35 mm deep, as full as the top one; the neck comes out of it)
  const cor = (k, d0, h, n) => d => { d = Math.max(0, d); return d <= d0 ? k*(d/d0)**2 : k*(2*d/d0 - 1) + h*(1 - Math.pow(Math.max(0, 1 - Math.min(1, (d - d0)/(43.5 - d0))**n), 1/n)); };
  const fT = cor(.65, 15, 22, 3.3), fB = cor(.25, 11, 18, 3.3);
  const yTs = z => 42 - fT(-z);
  const yBs = z => -(42 - fB(-z));
  const ins = (R, z) => z >= Zb+R ? 0 : R - Math.sqrt(Math.max(0, R*R - (z-(Zb+R))**2));
  const sec = z => { const s = ins(Rs, z); return {z, hw: hwS(z)-s, yT: yTs(z), yB: yBs(z), r: Math.max(.6, Math.min(Rc - s, (yTs(z) - yBs(z))/2 - .5))}; };
  const nA = 16, nS = 32;
  const ringPts = ({z, hw, yT, yB, r}) => {           // rounded rect, fixed topology: 4 x (arc nA + side nS) points, CCW from +x
    const cy = (yT+yB)/2, w2 = hw, h2 = (yT-yB)/2; r = Math.min(r, w2-.01, h2-.01);
    const e = Math.min(1.69*r, w2-.02, h2-.02), c = 1 - (8*.2929*r/e - 1)/3, P = [], sg = [[1,1],[-1,1],[-1,-1],[1,-1]];   // eased corners, same cut as an R-r arc
    const pt = (k, t) => { const u = 1-t, near = e*(u*u*u) + 3*u*u*t*e*(1-c), far = e*(t*t*t) + 3*u*t*t*e*(1-c), [sx, sy] = sg[k], [dx, dy] = k % 2 ? [near, far] : [far, near]; return [sx*(w2 - dx), cy + sy*(h2 - dy)]; };
    for(let k=0;k<4;k++){ for(let i=0;i<nA;i++) P.push([...pt(k, i/nA), z]); const a = pt(k, 1), b = pt((k+1)%4, 0); for(let i=0;i<nS;i++){ const t = i/nS; P.push([a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t, z]); } }
    return P; };
  // a square whose corners ease in over e mm (no plain arc), cutting k mm off each corner both ways
  const soft = (w, e, k) => { const h = w/2, c = 1 - (8*k/e - 1)/3, a = e*(1 - c), q = new THREE.Shape(); q.moveTo(h, h-e); q.bezierCurveTo(h, h-a, h-a, h, h-e, h); q.lineTo(-h+e, h); q.bezierCurveTo(-h+a, h, -h, h-a, -h, h-e);
    q.lineTo(-h, -h+e); q.bezierCurveTo(-h, -h+a, -h+a, -h, -h+e, -h); q.lineTo(h-e, -h); q.bezierCurveTo(h-a, -h, h, -h+a, h, -h+e); q.closePath(); return q; };
  const rings = []; let split = 0;
  const R_ = (z, hw, r) => ({z, hw, yT: hw, yB: -hw, r});
  rings.push(R_(-3, 37.4, 12.3), R_(-3, 37.4, 12.3), R_(-.02, 37.5, 12.4), R_(-.02, 37.5, 12.4), R_(0, 37.6, 12.5), R_(0, 39.3, 14.2));   // recess floor, lip, front flat
  for(let i=1;i<=9;i++){ const a = i/9*Math.PI/2; rings.push(R_(-2.7 + 2.7*Math.cos(a), 39.3 + 2.7*Math.sin(a), 14.6 + 2.4*Math.sin(a))); }  // R2.7 front edge, off the side render
  rings.push(sec(-2.75)); split = rings.length - 1;                                                 // flush black/white colour split
  const zs = new Set(); for(let z=-3.5; z>-24; z-=1.6) zs.add(+z.toFixed(3)); for(let z=-24; z>Zb; z-=.4) zs.add(+z.toFixed(3)); for(let i=0;i<26;i++) zs.add(+(Zb + .8*Math.pow(.76, i)).toFixed(4));   // fine rows where the corner turns into the back
  for(const R of [Rt, Rs, Rbt]) for(let i=0;i<=60;i++){ const a = i/60*Math.PI/2; zs.add(+(Zb + R*Math.cos(a)).toFixed(3)); }
  [...zs].sort((a,b) => b-a).forEach(z => { if(z < -2.6 && z >= Zb) rings.push(sec(z)); });
  const last = sec(Zb), yc = (last.yT + last.yB)/2;
  for(let i=1;i<=40;i++){ const f = 1 - i/40*.985; rings.push({z:Zb, hw:last.hw*f, yT: yc + (last.yT-yc)*f, yB: yc + (last.yB-yc)*f, r: Math.max(.3, last.r*f)}); }
  const NP = 4*(nA+nS), pos = [];
  for(const r of rings) for(const p of ringPts(r)) pos.push(...p);
  const capF = pos.length/3; pos.push(0, 0, -3);
  const capB = pos.length/3; pos.push(0, yc, Zb);
  const idxK = [], idxW = [];
  for(let r=0;r<rings.length-1;r++) for(let i=0;i<NP;i++){ const a = r*NP+i, b = r*NP+(i+1)%NP, c = a+NP, d = b+NP; (r < split ? idxK : idxW).push(a,c,b, b,c,d); }
  for(let i=0;i<NP;i++){ idxK.push(capF, i, (i+1)%NP); const o = (rings.length-1)*NP; idxW.push(capB, o+(i+1)%NP, o+i); }
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hg.setIndex([...idxK, ...idxW]); hg.addGroup(0, idxK.length, 0); hg.addGroup(idxK.length, idxW.length, 1);
  hg.computeVertexNormals();
  const head = G();
  const shell = add(head, new THREE.Mesh(hg, [bezelK, shellW])); shell.castShadow = shell.receiveShadow = true;


  const LYc = -14.1, SYc = -28.7;                            // lens and light-sensor heights, off the front render
  // light ring (flush, 74.6 -> 69.5, hairline gaps, its corners parallel to the frame's: about R12.7 / R10.3 inside the frame's R17) and the front glass (its corners the ring's inner ones, holes for the lens and the light sensor)
  // measured off the official front render: 2.5 mm wide, a true red with soft warmer patches where the light sources sit
  { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = '#ff0022'; x.fillRect(0, 0, 64, 64);
    for (const [u, v] of [[14, 2], [44, 2], [2, 16], [2, 44], [62, 14], [62, 40], [20, 62], [46, 62]]) { const q = x.createRadialGradient(u, v, 0, u, v, 13); q.addColorStop(0, 'rgba(255,58,40,1)'); q.addColorStop(1, 'rgba(255,58,40,0)'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); }
    const rt = new THREE.CanvasTexture(cv); rt.colorSpace = THREE.SRGBColorSpace; rt.repeat.set(1/75, 1/75); rt.offset.set(.5, .5);
    const ringM = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: .35, emissive: 0xffffff, emissiveMap: rt, emissiveIntensity: 1, envMapIntensity: .06, toneMapped: false });
    const s = soft(74.6, 18.5, 3.7); s.holes.push(soft(69.5, 18.5, 3));
    add(head, ext(s, 1.2, .12, ringM), 0, 0, -1.3).userData.ring = true;   // demo.js: dark while deter is on, blinks on a detection
    const gs = soft(69.2, 18.4, 3), lh = new THREE.Path(); lh.absarc(0, LYc, 9.84, 0, Math.PI*2, true); gs.holes.push(lh);
    const sh = new THREE.Path(); sh.absarc(0, SYc, 1.7, 0, Math.PI*2, true); gs.holes.push(sh);
    add(head, ext(gs, 1.2, .15, glassK), 0, 0, -1.2); }
  // lens: satin barrel flush to +0.3 with a soft chamfer inward, blue-black glass recessed ~2 mm with a concentric inner ring
  { const lz = (pr, m) => { const b = add(head, new THREE.Mesh(new THREE.LatheGeometry(pr.map(([r,z]) => new THREE.Vector2(r, z)), 72), m), 0, LYc, 0); b.rotation.x = Math.PI/2; return b; };
    const coneM = new THREE.MeshPhysicalMaterial({color:0x262627, roughness:.42, metalness:.3, side:THREE.DoubleSide}), pit = new THREE.MeshBasicMaterial({color:0x020203, side:THREE.DoubleSide});
    lz([[9.45,.25],[9.6,.3],[9.75,.15],[9.82,-1.3]], coneM); lz([[6.6,-1.5],[9.45,.25]], coneM);        // satin cone, 19.6 across, down to the cover glass
    lz([[6.6,-1.5],[6.5,-2.6],[0,-2.6]], pit);
    add(head, dome(6.4, 2.3, lensM), 0, LYc, -2.5); }                                                // one clear dome, almost up to the bezel's rim
  // light / IR sensor (recessed 0.3), mic pinholes, wordmark
  add(head, H.faceZ(new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.65, .4, 32), mat(0x1e1e1f,{r:.4}))), 0, SYc, -.5);
  add(head, H.torus(1.2, .14, mat(0x3a3b3d,{r:.3,m:.4})), 0, SYc, -.3);
  add(head, H.faceZ(new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, .2, 24), mat(0x2a2a2c,{r:.08}))), 0, SYc, -.25);
  for(const sx of [-26, 26]) add(head, H.faceZ(new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, .1, 16), mat(0x2a2a2b,{r:.8}))), sx, -27.1, .02);
  add(head, decal(DEC.logo, 25.7, 6.42, {color:0xe6e6e6, r:.45}), -.05, 2.4, .03); add(head, decal(DEC.logo, 25.7, 6.42, {color:0xe6e6e6, r:.45}), .07, 2.4, .04);   // wordmark ~16 mm above the lens centre (between detail_lens and front_1)

  // ---------------------------------------------------------------- ball, neck and pose
  const B = V3(0, C.y, 51.4), rBall = 13.4, up = 15*Math.PI/180, tilt = +(new URLSearchParams(location.search).get('ocppitch') || 30)*Math.PI/180;   // studio-only ?ocppitch= to match posed photos
  const dN = 40.5, slN = (fB(dN + .2) - fB(dN - .2))/.4, Th = V3(0, yBs(-dN), -dN);              // neck target on the lower-back slant (head-local)
  const nT = V3(0, -1, -slN).normalize(); Th.addScaledVector(nT, -2); Th.y += 6.9;   // the neck comes out of the lower back corner (side render, squared to the wall)
 
  const u = V3(0, Math.sin(up), Math.cos(up)), Dn = 18.4, Tm = B.clone().addScaledVector(u, Dn);
  head.rotation.x = tilt; head.updateMatrix();
  const Gp = Tm.clone().sub(Th.clone().applyEuler(head.rotation));
  // the head + neck swivel on the ball: a pivot at the ball centre (studio-only ?ocpyaw=deg turns it, to match photos with a turned head)
  const piv = add(M, G(), B.x, B.y, B.z), qy = +(new URLSearchParams(location.search).get('ocpyaw') || 0);
  piv.rotation.y = qy*Math.PI/180;
  add(piv, head, Gp.x - B.x, Gp.y - B.y, Gp.z - B.z);
  // the neck runs straight out of the ball along the collar axis (detail_sidejoint, side_2) into the slot on the head's
  // lower back: find where that line meets the head shell, then sink the neck 2 mm into the slot
  const hInv = new THREE.Quaternion().setFromEuler(head.rotation).invert(), toHead = P => P.clone().sub(Gp).applyQuaternion(hInv);
  let tHit = 30; for(let t = 0; t < 60; t += .1){ const h = toHead(B.clone().add(V3(0, 0, t))); if(h.z <= 0 && h.z >= Zb && h.y >= sec(h.z).yB){ tHit = t; break; } }
  const Ln = tHit + 2, hitH = toHead(B.clone().add(V3(0, 0, tHit)));
  let pull;
  { // funnel: the head's lower back flows into the neck with a concave blend (no slot edge, no pad): shell vertices near the
    // neck axis are pulled back along it, 3 mm at the neck, easing (smoothstep) to nothing 13 mm out
    const Ah = toHead(B), dh = V3(0, 0, 1).applyQuaternion(hInv), Pp = hg.attributes.position, w = V3(0, 0, 0);
    pull = P => { w.copy(P).sub(Ah); const t = w.dot(dh); if(t <= 0 || t > tHit + 14) return P; const r = w.clone().addScaledVector(dh, -t).length(); if(r >= 13) return P;
      const u = Math.max(0, (r - 8)/5); return P.addScaledVector(dh, -.6*(1 - u*u*(3 - 2*u))); };
    const q = V3(0, 0, 0); for(let i=0;i<Pp.count;i++){ pull(q.set(Pp.getX(i), Pp.getY(i), Pp.getZ(i))); Pp.setXYZ(i, q.x, q.y, q.z); }
    hg.computeVertexNormals(); }
  { // the flush service panel round the neck: a hairline seam, 17 mm wide, following the head's lower back
    const pa = [], hw = 8.5, z0 = -29.5, z1 = -42.6, q = 2.4; pa.push([-hw, z1], [-hw, z0-q]); for(let i=1;i<=6;i++){ const a = i/6*Math.PI/2; pa.push([-hw+q-q*Math.cos(a), z0-q+q*Math.sin(a)]); } for(let i=0;i<=6;i++){ const a = i/6*Math.PI/2; pa.push([hw-q+q*Math.sin(a), z0-q+q*Math.cos(a)]); } pa.push([hw, z1]);
    const F = []; pa.forEach((p, i) => { if(i){ const a = pa[i-1], n = Math.max(1, Math.round(Math.hypot(p[0]-a[0], p[1]-a[1])/.8)); for(let j=1;j<=n;j++) F.push([a[0]+(p[0]-a[0])*j/n, a[1]+(p[1]-a[1])*j/n]); } else F.push(p); });
    const pos = [], idx = []; F.forEach((p, i) => { const a = F[Math.max(0,i-1)], b = F[Math.min(F.length-1,i+1)], L = Math.hypot(b[0]-a[0], b[1]-a[1]) || 1, nx = -(b[1]-a[1])/L*.11, nz = (b[0]-a[0])/L*.11; for(const k of [-1, 1]){ const z = p[1]+k*nz; const e = pull(V3(p[0]+k*nx, yBs(z), z)); pos.push(e.x, e.y - .06, e.z - .06); } if(i){ const o = 2*i; idx.push(o-2, o-1, o, o-1, o+1, o); } });
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setIndex(idx); add(head, new THREE.Mesh(sg, new THREE.MeshBasicMaterial({color:0x8a8c8e, side:THREE.DoubleSide, polygonOffset:true, polygonOffsetFactor:-6, polygonOffsetUnits:-6}))); }
  const ballM = new THREE.MeshPhysicalMaterial({color:0xeeeff0, roughness:.38, clearcoat:.25, clearcoatRoughness:.35, sheen:.3, sheenColor:0xffffff});
  add(M, new THREE.Mesh(new THREE.SphereGeometry(rBall, 48, 32), ballM), B.x, B.y, B.z).castShadow = true;
  { const L = Ln + .5, pr = [[.01,7],[8.2,7],[8.2,L],[.01,L]];   // straight Ø16.4 neck, no flares
    const nk = add(piv, new THREE.Mesh(new THREE.LatheGeometry(pr.map(([r,y]) => new THREE.Vector2(r, y)), 56), ballM), 0, 0, 0);
    nk.quaternion.setFromUnitVectors(V3(0,1,0), V3(0,0,1)); nk.castShadow = true; }
  g.userData.headPose = { ball: B.clone().setZ(B.z + DZ).multiplyScalar(.001), glass: Gp.clone().setZ(Gp.z + DZ).multiplyScalar(.001) };
  return g;
};
