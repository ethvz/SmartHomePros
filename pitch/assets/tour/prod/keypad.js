// Keypad: Vivint wireless keypad, 80.0 x 150.1 x 12-19 mm wedge, face tilted back (depth taken from the photos/renders: the spec sheet's 26.7 mm does not match them). Grey shell curved
// round at the back that comes up the sides to the front, framing the flat white face flush with a thin grey rim. Soft-dome keys only
// 0.8 mm proud with hairline outlines, a flush frosted motion lens, three emergency keys recessed in dark sloped rings with
// dished tops, printed legends and wordmark, downcast-light slot under the bottom, buzzer holes on the right side.
export default H => {
  const { THREE, G, add, splitMat, printPlane } = H;
  const g = G(), mm = v => v / 1000;

  /* ---------- helpers ---------- */
  const rrPts = (w, h, r, nc = 12) => { r = Math.max(1e-6, Math.min(r, w / 2, h / 2)); const x = w / 2 - r, y = h / 2 - r, P = [];
    for (const [cx, cy, a0] of [[x, y, 0], [-x, y, Math.PI / 2], [-x, -y, Math.PI], [x, -y, 1.5 * Math.PI]])
      for (let i = 0; i <= nc; i++) { const a = a0 + i / nc * Math.PI / 2; P.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    return P; };
  const ringMesh = (rings, m, capFront = true, capBack = false) => { const n = rings[0].length, pos = [], idx = [];
    for (const R of rings) for (const p of R) pos.push(...p);
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n, c = a + n, d = b + n; idx.push(a, b, c, b, d, c); }
    const cap = (ri, flip) => { const R = rings[ri]; let cx = 0, cy = 0, cz = 0; for (const p of R) { cx += p[0] / n; cy += p[1] / n; cz += p[2] / n; }
      const base = pos.length / 3; for (const p of R) pos.push(...p); const ci = pos.length / 3; pos.push(cx, cy, cz);
      for (let i = 0; i < n; i++) flip ? idx.push(base + (i + 1) % n, base + i, ci) : idx.push(base + i, base + (i + 1) % n, ci); };
    if (capFront) cap(rings.length - 1, false); if (capBack) cap(0, true);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const me = new THREE.Mesh(geo, m); me.castShadow = me.receiveShadow = true; return me; };
  const pillowZ = (hr, er, crown, half) => d => d < er ? hr - er + Math.sqrt(Math.max(0, er * er - (er - d) ** 2)) : hr + crown * (1 - (1 - Math.min(1, (d - er) / Math.max(1e-6, half - er))) ** 2);
  const pillow = (w, h, r, hr, er, crown, m, sink = mm(.4)) => { const half = Math.min(w, h) / 2, zf = pillowZ(hr, er, crown, half), rings = [];
    const ring = (d, z) => rrPts(w - 2 * d, h - 2 * d, r - d).map(([x, y]) => [x, y, z]);
    rings.push(ring(0, -sink));
    for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; rings.push(ring(er * (1 - Math.cos(a)), hr - er + er * Math.sin(a))); }
    for (let i = 1; i <= 10; i++) { const d = er + (half - er) * (i / 10) * .985; rings.push(ring(d, zf(d))); }
    const me = ringMesh(rings, m); me.userData.zf = zf; return me; };
  const inset = (x, y, w, h, r) => { const qx = Math.abs(x) - (w / 2 - r), qy = Math.abs(y) - (h / 2 - r);
    return -(Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r); };
  const conform = (pl, zfn, seg = 24) => { const p = pl.geometry.parameters, geo = new THREE.PlaneGeometry(p.width, p.height, seg, seg), a = geo.attributes.position;
    for (let i = 0; i < a.count; i++) a.setZ(i, zfn(a.getX(i), a.getY(i)) + mm(.03)); geo.computeVertexNormals(); pl.geometry.dispose(); pl.geometry = geo; return pl; };
  const lathe = (pts, m, seg = 96) => { const geo = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(mm(r), mm(z))), seg);
    const me = new THREE.Mesh(geo, m); me.rotation.x = Math.PI / 2; me.castShadow = me.receiveShadow = true; return me; };
  const FONT = '"Vivint Sans", "Circular Std", "Avenir Next", "Helvetica Neue", Helvetica, Arial, sans-serif';

  /* ---------- materials ---------- */
  const grey = new THREE.MeshPhysicalMaterial({ color: 0xa3a3a0, roughness: .6, envMapIntensity: .35 });
  const white = new THREE.MeshPhysicalMaterial({ color: 0xeeeeed, roughness: .45, clearcoat: .1, clearcoatRoughness: .5 });
    const faceM = white.clone();
  const keyM = new THREE.MeshPhysicalMaterial({ color: 0xefefee, roughness: .35, clearcoat: .3, clearcoatRoughness: .25 }), keyMV = keyM.clone(); keyMV.vertexColors = true;
  const hair = new THREE.MeshStandardMaterial({ color: 0x858585, roughness: .7 }), hairL = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: .7 });
  const ringM = new THREE.MeshStandardMaterial({ color: 0x161617, emissive: 0x4a4c4d, roughness: .9, envMapIntensity: .15, side: THREE.DoubleSide });   // translucent grey ring: an even tone from every angle
  const lensM = new THREE.MeshPhysicalMaterial({ color: 0xc3c4c4, roughness: .5 });
  const lightM = new THREE.MeshPhysicalMaterial({ color: 0xd2d4d1, roughness: .7, emissive: 0x83f4b8, emissiveIntensity: 0 });
  const holeM = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: .9 });

  /* ---------- body ---------- */
  const W = 80.0, Hh = 150.1, FZ = mm(16.0), rings = [];
  const ring = (d, r, z) => rrPts(mm(W - 2 * d), mm(Hh - 2 * d), mm(r)).map(([x, y]) => [x, y, mm(z)]);
  /* grey shell (renders): the back curves round on a big R6.5 into straight grey sides, which run all the way forward and roll
     over a small R1.2 onto the front, where a 0.9 mm flat grey rim frames the white face flush (same plane, no step or lip) */
  const RB = 6.5, RF = 1.2, RIM = .9;
  for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2; const d = RB * (1 - Math.sin(a)); rings.push(ring(d, 14.3 - d, RB * (1 - Math.cos(a)))); }
  for (let i = 1; i <= 4; i++) rings.push(ring(0, 14.3, RB + (16.0 - RF - RB) * i / 4));                // straight grey sides
  for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI / 2, d = RF * (1 - Math.cos(a)); rings.push(ring(d, 14.3 - d, 16.0 - RF + RF * Math.sin(a))); }   // R1.2 roll onto the front
  rings.push(ring(RF + RIM, 14.3 - RF - RIM, 16.0));                                              // flat grey rim, flush with the face
  add(g, ringMesh(rings, grey, false, true));
  // flat face with the three emergency openings
  const ER = 8.55, EY = -52.4, EX = [-21.1, 0, 21.1];
  { const R = rings[rings.length - 1], s = new THREE.Shape(R.map(([x, y]) => new THREE.Vector2(x, y)));
    for (const x of EX) { const h = new THREE.Path(); h.absarc(mm(x), mm(EY), mm(ER), 0, Math.PI * 2, true); s.holes.push(h); }
    const geo = new THREE.ShapeGeometry(s, 48); const f = new THREE.Mesh(geo, faceM); f.receiveShadow = true; add(g, f, 0, 0, FZ); }

  /* ---------- keys ---------- */
  const keyAt = (x, y, w, h, r, label, font, dy = 0) => {
    const ol = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(rrPts(mm(w + .7), mm(h + .7), mm(r + .35)).map(([a, b]) => new THREE.Vector2(a, b)))), hair);
    add(g, ol, mm(x), mm(y), FZ + mm(.03));
    const k = add(g, pillow(mm(w), mm(h), mm(r), mm(.5), mm(.5), mm(w === h ? 1.4 : 1.2), keyMV.clone()), mm(x), mm(y), FZ);   // own material per key so each can light up
    k.name = 'key' + (label || 'lens');
    { // baked shade: ~8% darker over the lower-left 30% of the key top (the dome turns away from the light there)
      const pa = k.geometry.attributes.position, col = [], half = mm(Math.min(w, h) / 2);
      for (let i = 0; i < pa.count; i++) { const p = (-pa.getX(i) / mm(w / 2) - pa.getY(i) / mm(h / 2)) / Math.SQRT2, s = Math.min(1, Math.max(0, (p - .3) / .5)); const f = 1 - .08 * s * s * (3 - 2 * s); col.push(f, f, f); }
      k.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); void half; }
    if (label) add(g, conform(printPlane(mm(Math.min(w, 20)), mm(h * .7), (c, P) => { c.fillStyle = '#4e4f50'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.font = font; c.fillText(label, ...P(0, mm(dy))); }), (px, py) => k.userData.zf(inset(px + 0, py, mm(w), mm(h), mm(r)))), mm(x), mm(y), FZ);
    return k; };
  const parts = { keys: [], statusIcons: [] };                           // interactive hooks for the 3D Home demo (group.userData.parts)
  parts.stay = keyAt(-16.7, 56.6, 23.4, 14.3, 7.15, 'Stay', '400 50px ' + FONT, -1.85);
  parts.away = keyAt(16.7, 56.6, 23.4, 14.3, 7.15, 'Away', '400 50px ' + FONT, -1.85);
  const CX = [-21.1, 0, 21.1], RY = [35.4, 14.3, -6.8, -27.9], D = 14.35;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) parts.keys.push(keyAt(CX[c], RY[r], D, D, D / 2, String(r * 3 + c + 1), '400 64px ' + FONT, -2.25));
  parts.clear = keyAt(CX[0], RY[3], D, D, D / 2, 'Clear', '400 44px ' + FONT, -1.5);
  parts.keys.push(keyAt(CX[1], RY[3], D, D, D / 2, '0', '400 64px ' + FONT, -2.25));   // keys = 1..9, 0
  { // tactile dot above the 5
    const zf = (D / 2 - 3.0); const kz = (mm(.5) + mm(1.4) * (1 - (1 - Math.min(1, (mm(zf) - mm(.5)) / (mm(D / 2) - mm(.5)))) ** 2));
    const dot = new THREE.Mesh(new THREE.SphereGeometry(mm(.4), 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), keyM); dot.rotation.x = Math.PI / 2; dot.scale.set(1, .75, 1);
    add(g, dot, mm(CX[1]), mm(RY[1] + 3.0), FZ + kz - mm(.02)); }
  // motion lens, flush (0.2 mm proud), frosted grey
  { add(g, lathe([[7.15, -.3], [7.15, .05], [6.9, .14], [6.2, .22], [4.5, .29], [2.2, .32], [0, .33]], lensM, 64), mm(CX[2]), mm(RY[3]), FZ);   // 0.3 mm soft dome
    const ol = new THREE.Mesh(new THREE.RingGeometry(mm(7.1), mm(7.35), 64), hairL); add(g, ol, mm(CX[2]), mm(RY[3]), FZ + mm(.03)); }

  /* ---------- emergency keys ---------- */
  const trace = (c, P, ox) => { const [x, y] = P(0, 0), f = .152, X = v => x + (v - ox) * f, Y = v => y + (v - 593) * f, o = {      // outlines in the enlarged render's own pixels
    M(a, b) { c.beginPath(); c.moveTo(X(a), Y(b)); return o; }, L(a, b) { c.lineTo(X(a), Y(b)); return o; }, C(a, b, d, e, p, q) { c.bezierCurveTo(X(a), Y(b), X(d), Y(e), X(p), Y(q)); return o; }, end() { c.closePath(); c.stroke(); } }; return o; };
  const icons = [
    (c, P) => { const at = trace(c, P, 453); at.M(453, 415).C(436, 462, 400, 470, 343, 452).L(313, 483).C(350, 520, 330, 600, 318, 650).C(308, 705, 370, 735, 453, 770)      // police badge with star
      .C(536, 735, 598, 705, 588, 650).C(576, 600, 556, 520, 593, 483).L(563, 452).C(506, 470, 470, 462, 453, 415).end();
      const [x, y] = P(0, 0); c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 4.6 : 9.6; c.lineTo(x + rr * Math.cos(a), y + 1 + rr * Math.sin(a)); } c.closePath(); c.stroke(); },
    (c, P) => { const [x, y] = P(0, 0); c.beginPath();                                                                     // medical plus
      for (const [a, b] of [[-8.5, -26], [8.5, -26], [8.5, -8.5], [26, -8.5], [26, 8.5], [8.5, 8.5], [8.5, 26], [-8.5, 26], [-8.5, 8.5], [-26, 8.5], [-26, -8.5], [-8.5, -8.5]]) c.lineTo(x + a, y + b); c.closePath(); c.stroke(); },
    (c, P) => { const at = trace(c, P, 1345); at.M(1337, 417).C(1395, 440, 1400, 490, 1385, 520).C(1370, 560, 1405, 572, 1420, 518).C(1480, 560, 1500, 640, 1465, 700).C(1420, 792, 1270, 795, 1225, 700)      // flame with inner flame
      .C(1200, 640, 1210, 585, 1243, 545).C(1255, 592, 1300, 590, 1283, 560).C(1265, 510, 1290, 500, 1310, 480).C(1335, 460, 1335, 440, 1337, 417).end();
      at.M(1355, 605).C(1375, 650, 1405, 670, 1405, 705).C(1400, 745, 1380, 768, 1345, 768).C(1300, 765, 1275, 700, 1295, 665).L(1328, 685).C(1328, 650, 1340, 625, 1355, 605).end(); }];
  const dish = r => -.6 - .6 * (1 - Math.min(1, (r / 6.9)) ** 2);
  EX.forEach((x, i) => {
    const ring = add(g, lathe([[ER, .02], [ER - .15, -.04], [7.25, -.6], [7.2, -.72]], ringM.clone()), mm(x), mm(EY), FZ); ring.name = ['police', 'medical', 'fire'][i] + 'Ring'; parts.statusIcons.push(ring);   // glows red when active              // matte grey conical bezel, meets the button
    const prof = [[7.2, -.72], [7.12, -.63], [6.95, -.6]]; for (let k = 1; k <= 10; k++) { const r = 6.9 * (1 - k / 10); prof.push([r, dish(r)]); }
    { const btn = add(g, lathe(prof, keyMV), mm(x), mm(EY), FZ);   // half-strength lower-left shade (about 4%), baked
      const pa = btn.geometry.attributes.position, col = [];
      for (let k = 0; k < pa.count; k++) { const p = (-pa.getX(k) + pa.getZ(k)) / Math.SQRT2 / mm(7.2), s = Math.min(1, Math.max(0, (p - .3) / .5)); const f = 1 - .04 * s * s * (3 - 2 * s); col.push(f, f, f); }
      btn.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); }                                                                       // concave white button
    add(g, conform(printPlane(mm(8.2), mm(8.2), (c, P) => { c.strokeStyle = '#4a4a4a'; c.lineWidth = 2.4; c.lineJoin = c.lineCap = 'round'; icons[i](c, P); }),
      (px, py) => mm(dish(Math.hypot(px, py) * 1000))), mm(x), mm(EY), FZ);
  });

  /* ---------- printing on the face ---------- */
  add(g, printPlane(mm(20), mm(6), (c, P) => { c.fillStyle = '#b4b5b5'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '700 40px ' + FONT; const w = c.measureText('vivint').width; c.save(); c.translate(...P(0, 0)); c.scale(125 / w, 125 / w * .95); c.fillText('vivint', 0, 0); c.restore(); }),
    0, mm(-67.6), FZ + mm(.03));

  /* ---------- downcast light (bottom face) and buzzer holes (right side) ---------- */
  { const sh = new THREE.Shape(rrPts(mm(40), mm(2), mm(1)).map(([a, b]) => new THREE.Vector2(a, b)));
    const geo = new THREE.ExtrudeGeometry(sh, { depth: mm(.2), bevelEnabled: false });
    const m = new THREE.Mesh(geo, lightM); parts.slot = m; m.rotation.x = Math.PI / 2; add(g, m, 0, mm(-75.05 - .02 + .2), mm(10.5)); }   // on the flat underside (z 10.5), 0.02 mm proud
  for (let k = -1; k <= 1; k++) { const h = new THREE.Mesh(new THREE.CylinderGeometry(mm(.5), mm(.5), mm(.6), 20), holeM); h.scale.set(1.6, 1, 1); h.rotation.z = Math.PI / 2; 
    add(g, h, mm(40 - .25), mm(-3 + k * 2.8), mm(10.5)); }
  /* the face tilts back (renders): the body is a slim wedge, 19 mm deep at the bottom and 12 mm at the top, back flat on the wall.
     Every part is remapped z -> z * k(y) in the keypad's own frame (normals by the map's inverse transpose). */
  { const ZB = 19, ZT = 12, H2 = mm(Hh / 2), kf = y => (ZB + (ZT - ZB) * (y + H2) / (2 * H2)) / 16, dk = (ZT - ZB) / (2 * H2) / 16;
    g.updateMatrixWorld(true); const gi = new THREE.Matrix4().copy(g.matrixWorld).invert(), done = new Set();
    g.traverse(o => { if (!o.isMesh || !o.geometry.attributes.position) return;
      if (done.has(o.geometry)) o.geometry = o.geometry.clone(); done.add(o.geometry);
      const rel = new THREE.Matrix4().multiplyMatrices(gi, o.matrixWorld), ri = rel.clone().invert(), nm = new THREE.Matrix3().getNormalMatrix(rel), nmi = new THREE.Matrix3().getNormalMatrix(ri);
      const P = o.geometry.attributes.position, N = o.geometry.attributes.normal, v = new THREE.Vector3(), n = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(rel); const k = kf(v.y), z = v.z;
        if (N) { n.fromBufferAttribute(N, i).applyMatrix3(nm); n.set(n.x, n.y - z * dk / k * n.z, n.z / k).applyMatrix3(nmi).normalize(); N.setXYZ(i, n.x, n.y, n.z); }
        v.z = z * k; v.applyMatrix4(ri); P.setXYZ(i, v.x, v.y, v.z); }
      P.needsUpdate = true; if (N) N.needsUpdate = true; o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere(); }); }
  g.userData.parts = parts;
  return g;
};
