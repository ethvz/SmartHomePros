// smokeco: Vivint Smoke & CO Detector (VS-SMKCO2-345), 142 mm dia x ~71 mm (spec sheet says 61; the reference photos show a deeper body and taller cage). Wall/ceiling side at z = 0, room side toward +z.
// Built in millimetres inside a 0.001-scaled group. Body = lathe (base seam hairline, fillet), face annulus = a polar grid whose
// height follows a gentle dome plus the half-moon scoop; holes (sounder openings) are cut by an alpha mask, and the flush pads,
// LED window, icon and printing are one planar canvas map, so every colour change is flush with the surface.
export default H => {
  const { THREE, G, add, mat, splitMat, maxAniso } = H;
  const outer = G(), g = G(); g.scale.setScalar(.001); outer.add(g);
  const D2R = Math.PI / 180, V2 = (r, z) => new THREE.Vector2(r, z);

  /* ---------- materials */
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf6f6f6, roughness: .2, clearcoat: 1, clearcoatRoughness: .08 });
  const capM = new THREE.MeshPhysicalMaterial({ color: 0xf8f8f8, roughness: .22, clearcoat: 1, clearcoatRoughness: .08 });
  const dark = mat(0x111111, { r: .8 }), fin = mat(0x0c0c0c, { r: .8 }), inner = mat(0x343536, { r: .8 });

  /* ---------- face surface: dome + scoop (mm) */
  // ZB: body side 3 mm taller than the spec sheet (photos show a deeper body); LIFT: chamber/cage/cap raised to the photos' proportions.
  // Face annulus RL..RF: a rounded R2.5 lip rolls from r 45.5 (where the pads begin, photo) down into the chamber well at r 43, then the
  // gentle dome out to RF.
  const RL = 43, LR = 2.5, DL = 43, RF = 67, LIFT = 7, ZB = 3, SH = 61, SHD = 11;   // SH, SHD: the face rolls into the side in one big round (10 mm in, 11 mm down), as in the official render
  const lipD = r => r >= RL + LR ? 0 : LR - Math.sqrt(Math.max(0, LR * LR - (RL + LR - r) ** 2));
  const faceZ = r => ZB + 36.3 + 2.4 * (1 - Math.min(1, Math.max(0, (r - DL) / (RF - DL))) ** 2) - lipD(r) - (r > SH ? SHD * (1 - Math.sqrt(1 - Math.min(1, (r - SH) / (71 - SH)) ** 2)) : 0);
  const SC = { x: -48.5, y: 0, R: 13.5, d: 4.5 };       // half-moon scoop at 9 o'clock (crisp outer arc)
  const surfZ = (x, y) => { const r = Math.hypot(x, y); let z = faceZ(Math.max(r, RL));
    const q = ((x - SC.x) ** 2 + (y - SC.y) ** 2) / SC.R ** 2; if (q < 1) { const ed = SC.R * (1 - Math.sqrt(q)), w = Math.min(1, ed / .8); z -= SC.d * (1 - q) ** .5 * w * w * (3 - 2 * w); } return z; };   // 0.8 mm rounded rim

  /* ---------- body lathe: back, base seam, straight side, fillet into the face */
  const prof = [V2(0, 0), V2(69.6, 0), V2(70.7, .25), V2(71, 1), V2(71, 2.85), V2(70.7, 2.9), V2(70.7, 3.1), V2(71, 3.15)];
  for (let i = 0; i <= 22; i++) { const q = i / 22 * Math.acos((RF - SH) / (71 - SH)), r = SH + (71 - SH) * Math.cos(q); prof.push(V2(r, i === 22 ? faceZ(RF) : faceZ(r))); }   // straight side, then the big round up to the face
  const bodyM = splitMat(white, white, 'y', 3, .3, 0xb0b0b0);
  const body = add(g, new THREE.Mesh(new THREE.LatheGeometry(prof, 144), bodyM));
  body.rotation.x = Math.PI / 2;

  /* ---------- openings (outline polygons in face XY, mm) */
  const rrPts = (u0, u1, v0, v1, R, phi) => {             // rounded rect in a radial frame: u radial, v tangential; R=[u0v0,u1v0,u1v1,u0v1]
    const c = Math.cos(phi * D2R), s = Math.sin(phi * D2R), out = [];
    const C = [[u0 + R[0], v0 + R[0], Math.PI], [u1 - R[1], v0 + R[1], 1.5 * Math.PI], [u1 - R[2], v1 - R[2], 0], [u0 + R[3], v1 - R[3], .5 * Math.PI]];
    C.forEach(([cu, cv, a0], i) => { const r = R[i]; for (let k = 0; k <= 10; k++) { const a = a0 + k / 10 * Math.PI / 2;
      const u = cu + r * Math.cos(a), v = cv + r * Math.sin(a); out.push([u * c - v * s, u * s + v * c]); } });
    return out; };
  // sounder D at 3 o'clock: a circular segment (flat side inward at r 51.3, 24 mm chord, 7.3 mm deep, photo), corners eased
  const dPts = (() => { const u0 = 51.3, h = 7.3, c = 12, R = (c * c + h * h) / (2 * h), uc = u0 + h - R, a = Math.asin(c / R), out = [], e = .9;
    for (let i = 0; i <= 40; i++) { const t = -a + (2 * a) * i / 40; out.push([uc + R * Math.cos(t), R * Math.sin(t)]); }
    const end = out[out.length - 1]; out.push([u0 + e * .4, c - e]); out.push([u0, c - e * 1.6]); out.push([u0, -c + e * 1.6]); out.push([u0 + e * .4, -c + e]);
    return out; })();
  // bend a (u radial, v tangential) outline round the centre so its inner and outer sides are concentric arcs (photo slots are curved)
  const bend = (pts, phi, um) => pts.map(([x0, y0]) => { const c = Math.cos(phi * D2R), s = Math.sin(phi * D2R), v = -x0 * s + y0 * c; let u = x0 * c + y0 * s; const a = phi * D2R + v / um; u -= v * v * .0085;   // (a little more curved than the ring itself, like the official front picture)
    return [u * Math.cos(a), u * Math.sin(a)]; });
  const holes = [
    { pts: Array.from({ length: 28 }, (_, i) => { const q = i / 28 * Math.PI * 2; return [4.9 + 1.9 * Math.cos(q), -65.2 + 1.9 * Math.sin(q)]; }), deep: 4, plain: 1 },
    { pts: bend(rrPts(44.2, 50.2, -11.7, 11.7, [1.2, 1.2, 1.2, 1.2], 0), 0, 47.2), phi: 0, u: [44.2, 50.2], v: 11.7 },
    { pts: bend(dPts, 0, 51.3), phi: 0, u: [51.3, 58.6], v: 12, d: 1 },
    { pts: bend(rrPts(44, 50.4, -12.5, 12.5, [1.2, 1.2, 1.2, 1.2], 180), 180, 47.2), phi: 180, u: [44, 50.4], v: 12.5 },
  ];

  /* ---------- canvases: printed map + hole mask, planar over the 142 mm disc */
  const SZ = 142, N = 1536, k = N / SZ, P = (x, y) => [N / 2 + x * k, N / 2 - y * k];
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d');
  const MK = 1536, mk = document.createElement('canvas'); mk.width = mk.height = MK; const m = mk.getContext('2d');   // hole mask (anti-aliased via alphaToCoverage; 2048 keeps iPad memory sane)
  x.fillStyle = '#f6f6f6'; x.fillRect(0, 0, N, N); m.fillStyle = '#fff'; m.fillRect(0, 0, MK, MK);
  const pathPts = (c, pts, sc) => { c.beginPath(); pts.forEach(([px, py], i) => { const X = MK / 2 + px * sc, Y = MK / 2 - py * sc; i ? c.lineTo(X, Y) : c.moveTo(X, Y); }); c.closePath(); };
  // polar "quarter-tab" pad: r0..r1, a0..a1 (deg), corner radii [r0a0, r1a0, r1a1, r0a1] (mm)
  const polarPad = (r0, r1, a0, a1, R) => { const pts = [], seg = (fn, n) => { for (let i = 0; i <= n; i++) pts.push(fn(i / n)); };
    const pol = (r, a) => [r * Math.cos(a * D2R), r * Math.sin(a * D2R)];
    // walk the polar rectangle as a dense polyline, then round corners by cutting and curving
    const edge = []; const n = 40;
    for (let i = 0; i < n; i++) edge.push(pol(r0, a0 + (a1 - a0) * i / n));
    for (let i = 0; i < n; i++) edge.push(pol(r0 + (r1 - r0) * i / n, a1));
    for (let i = 0; i < n; i++) edge.push(pol(r1, a1 + (a0 - a1) * i / n));
    for (let i = 0; i < n; i++) edge.push(pol(r1 + (r0 - r1) * i / n, a0));
    const corners = [0, n, 2 * n, 3 * n], Rc = [R[0], R[3], R[2], R[1]];
    const L = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    const res = [];
    for (let ci = 0; ci < 4; ci++) { const s0 = corners[ci], s1 = corners[(ci + 1) % 4] || 4 * n, r = Rc[ci], rn = Rc[(ci + 1) % 4];
      const c0 = edge[s0 % (4 * n)], c1 = edge[(s1) % (4 * n)];
      let a = s0, b = s1;                                  // skip the points inside each corner radius
      while (a < b && L(edge[a % (4 * n)], c0) < r) a++;
      const segEnd = []; let bb = b; while (bb > a && L(edge[bb % (4 * n)], c1) < rn) bb--;
      // corner curve into this edge start
      const prevEnd = res.length ? res[res.length - 1] : null;
      if (prevEnd) { const cc = c0, e = edge[a % (4 * n)]; for (let t = 1; t <= 8; t++) { const T = t / 8, u = 1 - T;
        res.push([u * u * prevEnd[0] + 2 * u * T * cc[0] + T * T * e[0], u * u * prevEnd[1] + 2 * u * T * cc[1] + T * T * e[1]]); } }
      for (let i = a; i <= bb; i++) res.push(edge[i % (4 * n)]);
    }
    { const prevEnd = res[res.length - 1], cc = edge[0], e = res[0]; for (let t = 1; t < 8; t++) { const T = t / 8, u = 1 - T;
      res.push([u * u * prevEnd[0] + 2 * u * T * cc[0] + T * T * e[0], u * u * prevEnd[1] + 2 * u * T * cc[1] + T * T * e[1]]); } }
    return res; };
  const drawPts = (pts) => { x.beginPath(); pts.forEach(([px, py], i) => i ? x.lineTo(...P(px, py)) : x.moveTo(...P(px, py))); x.closePath(); };
  // CO pad (big round corner outer / away from the LED), LED window, FIRE pad (mirror); they start right where the lip rolls over (photo)
  const coPts = polarPad(45.5, 59.3, 124.6, 138.6, [1.2, 1.4, 7, 1.2]);
  const fiPts = polarPad(45.5, 59.3, 100.8, 115.2, [1.2, 7, 1.4, 1.2]);
  const ledPts = polarPad(47.8, 55.9, 116.8, 122.8, [1.4, 1.4, 1.4, 1.4]);
  for (const p of [coPts, fiPts, ledPts]) holes.push({ pts: p.filter((_, i) => i % 2 === 0), deep: 1.6, plain: 1, rim: .28 });
  m.fillStyle = '#000'; for (const h of holes) { pathPts(m, h.pts, MK / SZ); m.fill(); }
  // soft contact shading where the layers meet (official picture): round the chamber, under each arm's foot and round the smoked lenses.
  // Drawn as the shadow of a shape parked off the canvas (Safari has no canvas blur)
  { const off = 4 * N, soft = (blur, al, dx, dy, path) => { x.save(); x.shadowColor = `rgba(52,54,60,${al})`; x.shadowBlur = blur * k; x.shadowOffsetX = off + dx * k; x.shadowOffsetY = dy * k; x.translate(-off, 0); x.fillStyle = '#000'; x.beginPath(); path(); x.fill(); x.restore(); };
    soft(7, .75, .5, 1, () => x.arc(N / 2, N / 2, 44.2 * k, 0, Math.PI * 2));
    for (const a of [90, 30, -30, -90, 150, 210]) soft(5, .8, .8, 1.4, () => { const c = Math.cos(a * D2R), s = Math.sin(a * D2R);
      [[43, -6], [50.6, -6], [50.6, 6], [43, 6]].forEach(([u, v], i) => { const q = P(u * c - v * s, u * s + v * c); i ? x.lineTo(...q) : x.moveTo(...q); }); });
    for (const p of [coPts, fiPts, ledPts]) soft(2, .7, .2, .4, () => p.forEach((q, i) => i ? x.lineTo(...P(...q)) : x.moveTo(...P(...q)))); }
  // printed text: straight lines tangent to the circle, letters' tops toward the centre, condensed caps
  const txt = (s, r, phi, cap, w = 400, col = '#8b8d8f', cond = .86) => { const [px, py] = P(r * Math.cos(phi * D2R), r * Math.sin(phi * D2R));
    x.save(); x.translate(px, py); x.rotate(Math.atan2(-Math.cos(phi * D2R), -Math.sin(phi * D2R))); x.scale(cond, 1);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `${w} ${Math.round(cap * k / .72)}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    const M = x.getTransform(), e = Math.max(1, cap * .045 * k);          // cut into the plastic: a lit lower lip, a shaded upper wall, then the grey floor
    for (const [d, c] of [[e, '#ffffff'], [-e * .5, '#6c6e70'], [0, col]]) { x.setTransform(M.a, M.b, M.c, M.d, M.e + d * .6, M.f + d); x.fillStyle = c; x.fillText(s, 0, 0); } x.restore(); };
  txt('CO', 61.8, 131.5, 2.4); txt('FIRE/FEU', 61.6, 111.5, 2.2);
  txt('TEST/ HUSH', 54.6, 93, 1.9); txt('TEST/SILENCIEUX', 57.6, 93.5, 1.9);
  txt('GREEN/VERT - OK', 51.6, 154, 1.6); txt('YLW - FAULT JUANE - PANNE', 54.1, 154, 1.6); txt('RED - ALARM ROUGE - ALARME', 56.6, 154, 1.6);
  txt('ENTRETIEN - 1 BIP', 52, 22, 1.75); txt('FEU ALARME - 3 BIPS', 54.7, 22.5, 1.75); txt('MONOXYDE DE CARBONE - 4 BIPS', 57.4, 23, 1.75);
  txt('SERVICE - 1 BEEP', 52, -22, 1.75); txt('FIRE ALARM - 3 BEEPS', 54.7, -22.5, 1.75); txt('CARBON MONOXIDE ALARM - 4 BEEPS', 57.4, -23, 1.75);
  txt('ATTENTION', 46.4, 239, 3.8, 400, '#7d7f81', .96); txt('NOTICE', 51.3, 239.5, 2.9, 400, '#7d7f81', .96); txt('SUPPLÉMENTAIRE AU DOS', 55.8, 240, 2.8, 400, '#7d7f81', .96);
  txt('CAUTION', 46.4, 299.5, 3.8, 400, '#7d7f81', .96); txt('ADDITIONAL', 51.3, 299.5, 2.9, 400, '#7d7f81', .96); txt('MARKINGS ON BACK', 55.8, 299, 2.8, 400, '#7d7f81', .96);
  // no-paint icon (photo: centre r 52, 60 deg from the top spoke; ring 8.6 mm radius, 1.3 mm line): a paintbrush tilted ~27 deg -
  // roller-like bar with a knob on top, a dark head with a white paint "crown" in it, a short neck and a tear-drop handle with a hole -
  // crossed by the slash from 10 to 4 o'clock
  { const [cx, cy] = P(52 * Math.cos(60 * D2R), 52 * Math.sin(60 * D2R)), R = 8.6 * k, u = k; x.save(); x.translate(cx, cy);
    x.strokeStyle = x.fillStyle = '#55575a'; x.lineWidth = 1.3 * k; x.beginPath(); x.arc(0, 0, R - .65 * k, 0, Math.PI * 2); x.stroke();
    x.save(); x.beginPath(); x.arc(0, 0, R - 1.2 * k, 0, Math.PI * 2); x.clip(); x.rotate(27 * D2R);
    x.beginPath(); x.roundRect(-3.4 * u, -5.9 * u, 7.2 * u, 1.5 * u, .7 * u); x.fill(); x.beginPath(); x.arc(-3.5 * u, -5.15 * u, 1.05 * u, 0, Math.PI * 2); x.fill();   // top bar + knob
    x.fillRect(-2.9 * u, -4.0 * u, 6 * u, 3.0 * u);                                                                                             // head
    x.fillStyle = '#f6f6f6'; x.beginPath(); x.moveTo(-2.2 * u, -1.6 * u); x.lineTo(-2.2 * u, -3.0 * u); x.lineTo(-1.3 * u, -2.2 * u); x.lineTo(-.3 * u, -3.4 * u);
    x.lineTo(.7 * u, -2.3 * u); x.lineTo(1.6 * u, -3.2 * u); x.lineTo(2.4 * u, -2.1 * u); x.lineTo(2.4 * u, -1.6 * u); x.closePath(); x.fill();   // paint crown
    x.fillStyle = '#55575a'; x.fillRect(-.55 * u, -1.1 * u, 1.3 * u, 2.2 * u);                                                                   // neck
    x.beginPath(); x.moveTo(-.55 * u, .9 * u); x.lineTo(.75 * u, .9 * u); x.bezierCurveTo(2.3 * u, 2.4 * u, 2 * u, 5.4 * u, .1 * u, 5.4 * u);
    x.bezierCurveTo(-1.8 * u, 5.4 * u, -2.1 * u, 2.4 * u, -.55 * u, .9 * u); x.fill();                                                          // tear-drop handle
    x.fillStyle = '#f6f6f6'; x.beginPath(); x.arc(.1 * u, 4.2 * u, .38 * u, 0, Math.PI * 2); x.fill();
    x.restore(); const sa = 22 * D2R; x.lineWidth = 1.3 * k; x.beginPath(); x.moveTo(-R * Math.cos(sa), -R * Math.sin(sa)); x.lineTo(R * Math.cos(sa), R * Math.sin(sa)); x.stroke(); x.restore(); }
  const tex = c => { const t = new THREE.CanvasTexture(c); t.anisotropy = Math.min(8, maxAniso); return t; };
  const mapT = tex(cv); mapT.colorSpace = THREE.SRGBColorSpace; const maskT = tex(mk);

  /* ---------- face grid r = RL..RF, z from surfZ, planar UVs, analytic-ish normals */
  { const NR = 72, NA = 540, pos = [], nor = [], uv = [], idx = [], e = .05;
    for (let i = 0; i <= NR; i++) { const r = RL + (RF - RL) * (i / NR) ** 1.6;
      for (let j = 0; j <= NA; j++) { const a = j / NA * Math.PI * 2, X = r * Math.cos(a), Y = r * Math.sin(a), Z = surfZ(X, Y);
        pos.push(X, Y, Z); uv.push(X / SZ + .5, Y / SZ + .5);
        const dx = (surfZ(X + e, Y) - surfZ(X - e, Y)) / (2 * e), dy = (surfZ(X, Y + e) - surfZ(X, Y - e)) / (2 * e), l = Math.hypot(dx, dy, 1);
        nor.push(-dx / l, -dy / l, 1 / l); } }
    for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + 1, c = a + NA + 1, d = c + 1; idx.push(a, d, b, a, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const fm = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: mapT, alphaMap: maskT, alphaTest: .5, roughness: .3, clearcoat: .5, clearcoatRoughness: .2, side: THREE.DoubleSide, alphaToCoverage: true });
    add(g, new THREE.Mesh(geo, fm)); }

  /* ---------- sounder openings: 0.6 mm rounded white rim, dark wall, near-black floor and two deep fins */
  const wallM = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: .8, side: THREE.DoubleSide });
  for (const h of holes) { const pts = h.pts, n = pts.length; let ar = 0;
    for (let i = 0; i < n; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % n]; ar += x1 * y2 - x2 * y1; }
    const sg = ar > 0 ? 1 : -1, inn = pts.map((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n]; let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1;
      return [-ty / l * sg, tx / l * sg]; });                // inward unit normal per point
    const cz = Math.min(...pts.map(p => surfZ(...p))) - (h.deep || 5.2), rimPts = [], rp = [], ri = [], RIM = h.rim || .6, NS = 4;
    for (let i = 0; i < n; i++) { const [X, Y] = pts[i], [nx, ny] = inn[i], z0 = surfZ(X, Y);
      rp.push(X - nx * .2, Y - ny * .2, z0 - .04);            // tucked under the face edge, so the anti-aliased hole edge only ever shows the rim
      for (let k2 = 0; k2 <= NS; k2++) { const t = k2 / NS * Math.PI / 2; rp.push(X + nx * RIM * Math.sin(t), Y + ny * RIM * Math.sin(t), z0 - .01 - RIM * (1 - Math.cos(t))); }
      rimPts.push([X + nx * RIM, Y + ny * RIM, z0 - RIM]); }
    for (let i = 0; i < n; i++) { const a = i * (NS + 2), b = ((i + 1) % n) * (NS + 2); for (let k2 = 0; k2 <= NS; k2++) ri.push(a + k2, a + k2 + 1, b + k2, b + k2, a + k2 + 1, b + k2 + 1); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setIndex(ri); rg.computeVertexNormals();
    add(g, new THREE.Mesh(rg, new THREE.MeshPhysicalMaterial({ color: 0xf6f6f6, roughness: .2, clearcoat: 1, clearcoatRoughness: .08, side: THREE.DoubleSide })));
    const pos = [], idx = [];
    for (const [X, Y, Z] of rimPts) pos.push(X, Y, Z, X, Y, cz);
    for (let i = 0; i < n; i++) { const a = 2 * i, b = 2 * ((i + 1) % n); idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wg.setIndex(idx); wg.computeVertexNormals();
    add(g, new THREE.Mesh(wg, wallM));
    const fl = add(g, new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(rimPts.map(p => V2(p[0], p[1])))), dark)); fl.position.z = cz;
    if (h.plain) continue;
    const c = Math.cos(h.phi * D2R), s = Math.sin(h.phi * D2R), um = (h.u[0] + h.u[1]) / 2, ul = h.u[1] - h.u[0] - 1.6;
    for (const f of [-.5, .5]) { const v = f * h.v * (h.d ? .6 : 1), X = um * c - v * s, Y = um * s + v * c, top = surfZ(X, Y) - 4.2;
      const b = add(g, new THREE.Mesh(new THREE.BoxGeometry(ul, 1.6, 2.2), fin), X, Y, top - 1.1); b.rotation.z = h.phi * D2R; } }

  /* ---------- the smoked lenses: solid glossy caps standing in their openings, rounded over at the edge and slightly crowned, with a
     lower lip along the inner side; the small LED window sits below the surface with its lit tile inside */
  { const lensM = new THREE.MeshPhysicalMaterial({ color: 0x696b70, roughness: .34, clearcoat: .45, clearcoatRoughness: .1 }), tileM = new THREE.MeshPhysicalMaterial({ color: 0x8d9195, roughness: .3, clearcoat: 1, clearcoatRoughness: .1 });
    const lens = (raw, gap, up, crown, mt, dn = 2) => { const P0 = raw.filter((_, i) => i % 2 === 0), n = P0.length; let ar = 0, cx = 0, cy = 0;
      P0.forEach((p, i) => { const q = P0[(i + 1) % n]; ar += p[0] * q[1] - q[0] * p[1]; cx += p[0] / n; cy += p[1] / n; }); const sg = ar > 0 ? 1 : -1;
      const nn = P0.map((p, i) => { const a = P0[(i + n - 1) % n], b = P0[(i + 1) % n], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1; return [-ty / l * sg, tx / l * sg]; });
      // one smooth crowned top (height and direction from the same formula, so its reflection has no creases), rounded over into straight sides
      const Z = (X, Y) => surfZ(X, Y) + up - crown * ((X - cx) ** 2 + (Y - cy) ** 2) / 40, pos = [], nor = [], idx = [], e = .05;
      const put = (X, Y, dz, i, q) => { const z = Z(X, Y), gx = (Z(X + e, Y) - Z(X - e, Y)) / (2 * e), gy = (Z(X, Y + e) - Z(X, Y - e)) / (2 * e), l = Math.hypot(gx, gy, 1), s = Math.sin(q), c = Math.cos(q), o = i < 0 ? [0, 0] : nn[i];
        pos.push(X, Y, z - dz); nor.push(-gx / l * s - o[0] * c, -gy / l * s - o[1] * c, s / l); };
      const RD = .5, R = [[gap, dn, 0], ...[0, .25, .5, .75, 1].map(u => { const q = u * Math.PI / 2; return [gap + RD * (1 - Math.cos(q)), RD * (1 - Math.sin(q)), q]; })];
      for (const [d, dz, q] of R) P0.forEach((p, i) => put(p[0] + nn[i][0] * d, p[1] + nn[i][1] * d, dz, i, q));
      for (const f of [.75, .45]) P0.forEach((p, i) => { const d = gap + RD; put(cx + (p[0] + nn[i][0] * d - cx) * f, cy + (p[1] + nn[i][1] * d - cy) * f, 0, -1, Math.PI / 2); });
      const T = R.length + 2; for (let j = 0; j < T - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n, c = a + n, d = b + n; sg > 0 ? idx.push(a, b, d, a, d, c) : idx.push(a, d, b, a, c, d); }
      const c0 = pos.length / 3; put(cx, cy, 0, -1, Math.PI / 2); for (let i = 0; i < n; i++) { const a = (T - 1) * n + i, b = (T - 1) * n + (i + 1) % n; sg > 0 ? idx.push(a, b, c0) : idx.push(b, a, c0); }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); ge.setIndex(idx); add(g, new THREE.Mesh(ge, mt)); };
    for (const [a0, a1, big, sm1] of [[124.6, 138.6, 7, 1.2], [100.8, 115.2, 1.2, 7]]) { const co = a0 > 120;
      lens(polarPad(47.3, 59.3, a0, a1, co ? [.5, 1.4, 7, .5] : [.5, 7, 1.4, .5]), .34, .55, .3, lensM); lens(polarPad(45.7, 47.9, a0 + .1, a1 - .1, [.6, .3, .3, .6]), .34, .02, 0, lensM); }
    lens(ledPts, .36, -.45, 0, lensM, 1.1); lens(polarPad(49.4, 54.2, 118, 121.6, [.7, .7, .7, .7]), 0, -.3, 0, tileM, .4); }

  // the cup inside the lip is white plastic with soft shading in its inside corners (no AO in the renderer, so it is baked into vertex colours)
  const cupM = white.clone(); cupM.vertexColors = true;
  const wellM = white.clone(); wellM.color.multiplyScalar(.42);
  /* ---------- well lip, well wall + floor (dark below), insect mesh band, chamber rings, dark interior */
  { const f = faceZ(RL), lp = [V2(30, 33.6 + ZB), V2(43.6, 33.6 + ZB), V2(44.3, 33.9 + ZB), V2(RL, Math.min(f, 34.6 + ZB)), V2(RL, f + .02)].reverse();   // well wall under the lip
    const lip = add(g, new THREE.Mesh(new THREE.LatheGeometry(lp, 180), wellM)); lip.rotation.x = Math.PI / 2; }
  { // fine square-weave mesh, with the light grey tabs behind it at each spoke gap
    const W = 4096, circ = 2 * Math.PI * 40.5, pxmm = W / circ, Hh = Math.round(9 * pxmm), c = document.createElement('canvas'); c.width = W; c.height = Hh; const y = c.getContext('2d');
    y.fillStyle = '#2a2b2c'; y.fillRect(0, 0, W, Hh);
    for (let i = 0; i < 6; i++) { const u = ((i * 60 + 0) / 360) * W; y.fillStyle = '#7a7a7a'; y.fillRect(u - 1.5 * pxmm, Hh * .14, 3 * pxmm, 6 * pxmm); }
    y.strokeStyle = 'rgba(95,96,97,.6)'; y.lineWidth = .14 * pxmm; const pitch = .5 * pxmm;   // >= 8 px pitch: no moire with mipmaps
    for (let u = 0; u < W; u += pitch) { y.beginPath(); y.moveTo(u, 0); y.lineTo(u, Hh); y.stroke(); }
    for (let v = 0; v < Hh; v += pitch) { y.beginPath(); y.moveTo(0, v); y.lineTo(W, v); y.stroke(); }
    const t = tex(c); t.colorSpace = THREE.SRGBColorSpace;
    const mg = new THREE.CylinderGeometry(40.5, 40.5, 9, 180, 1, true); mg.rotateX(Math.PI / 2); mg.translate(0, 0, ZB + 33.6 + 4.5);   // top 2 mm lower: hidden under the lip
    // cylinder UV u starts at +z (pre-rotation) i.e. -y here; rotate so the tabs sit at 0, 60, 120 ... degrees
    const mesh = add(g, new THREE.Mesh(mg, new THREE.MeshStandardMaterial({ map: t, roughness: .75, metalness: .1 }))); mesh.rotation.z = -Math.PI / 2; }
  // chamber: base ring A (r 37-43), stepped ring, ring B pulled in to r 31.5 with its top 1 mm under the cap (only a thin shadow line
  // straight on); the grey insect-mesh disc inside it (#9a9c9e, so the slot reads as shade, not a black line) shows only at an angle
  { const cp = [V2(41, 47), V2(42.2, 47.1), V2(42.6, 47.5), V2(42.6, 48.1), V2(42.3, 48.7), V2(41.6, 49.1), V2(36, 51.3), V2(35.3, 51.8), V2(35.0, 52.6), V2(34.9, 55.4), V2(34.6, 56), V2(34, 56.2),
      V2(32.2, 56.5), V2(31.7, 56.9), V2(31.5, 57.6), V2(31.5, 60.6), V2(31.3, 61.3), V2(31, 61.5), V2(30.6, 61.3), V2(30.4, 60.7), V2(30.35, 60)];   // one wide sloped ring, a step at r 35, then the wall up to 1 mm under the cap
    const rs = [cp[0]];
    for (let i = 1; i < cp.length; i++) { const a = cp[i - 1], b = cp[i], n = Math.max(1, Math.ceil(a.distanceTo(b) / 1)); for (let k2 = 1; k2 <= n; k2++) rs.push(a.clone().lerp(b, k2 / n)); }
    const AO0 = .86;                                       // linear vertex colours: the studio's tone curve needs ~0.6 for the photo's ~220 ring tops
    const CR = [[V2(35.2, 52), 3], [V2(31.6, 56.9), 3.2]], ao = rs.map(p => Math.min(...CR.map(([c, L]) => AO0 * (.6 + .4 * Math.min(1, p.distanceTo(c) / L)))));
    const lg = new THREE.LatheGeometry(rs, 144), cc = [];
    // darker toward the cap that hangs over it, and beside each arm (soft shading between the layers, as in the official picture)
    for (let i = 0; i <= 144; i++) { const th = i / 144 * 360, da = Math.abs(((th + 30) % 60 + 60) % 60 - 30);   // degrees from the nearest arm (the arms stand every 60)
      for (let j = 0; j < rs.length; j++) { const r = rs[j].x, q = Math.min(1, Math.max(0, (r - 30.8) / 10.5)), w = Math.min(1, da / 13), v = ao[j] * (.34 + .66 * q * q * (3 - 2 * q)) * (.58 + .42 * w * w * (3 - 2 * w)); cc.push(v, v, v); } }
    lg.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
    const ch = add(g, new THREE.Mesh(lg, cupM)); ch.rotation.x = Math.PI / 2;
    const mc = document.createElement('canvas'); mc.width = mc.height = 256; const mx = mc.getContext('2d'); mx.fillStyle = '#9a9c9e'; mx.fillRect(0, 0, 256, 256);
    mx.strokeStyle = 'rgba(70,71,72,.6)'; mx.lineWidth = 1.2; for (let i = 0; i < 256; i += 4) { mx.beginPath(); mx.moveTo(i, 0); mx.lineTo(i, 256); mx.moveTo(0, i); mx.lineTo(256, i); mx.stroke(); }
    const mt = tex(mc); mt.colorSpace = THREE.SRGBColorSpace; mt.wrapS = mt.wrapT = THREE.RepeatWrapping; mt.repeat.set(3, 3);
    const dk = [V2(30.35, 50), V2(30, 49.2), V2(0, 49.2)];
    const di = add(g, new THREE.Mesh(new THREE.LatheGeometry(dk.map(p => V2(p.x, p.y + ZB + LIFT)), 120), new THREE.MeshStandardMaterial({ map: mt, roughness: .8 }))); di.rotation.x = Math.PI / 2; }

  /* ---------- floating cap (TEST/HUSH button) with a shallow centre dimple */
  // a drum: 6 mm straight side (r 30.1), R2 into a top domed +1 mm at the centre, 9 mm centre dish 0.9 deep with a crisp R0.3 edge
  { const cp = [V2(0, 52.5), V2(28.5, 52.5), V2(29.5, 52.7), V2(30, 53.2), V2(30.1, 54)];
    for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; cp.push(V2(28.1 + 2 * Math.cos(a), 58.5 + 2 * Math.sin(a))); }
    cp.push(V2(22, 60.8), V2(16, 61.1), V2(10, 61.32), V2(5.1, 61.43), V2(4.75, 61.4), V2(4.55, 61.28), V2(4.4, 61.0), V2(3.9, 60.74), V2(2.6, 60.6), V2(0, 60.55));
    const cap = add(g, new THREE.Mesh(new THREE.LatheGeometry(cp.map(p => V2(p.x, p.y + ZB + LIFT)), 160), capM)); cap.rotation.x = Math.PI / 2; }

  /* ---------- six arched spokes: foot on the face, arc up and in, joining the cap rim */
  // each spoke leaves the cap's side wall below its top (inner end buried in the cap) and drops in one convex arc to its foot on the lip;
  // nothing stands outside the cap at cap height. Chunky strap: 4.5-4.8 mm radial.
  { const f0 = faceZ(44.6) - 1.5, f1 = faceZ(49.6) - 1.2, W0 = 11.2;
    // one even bowl in side view: the outer edge runs diagonally from the foot to the cap side, meeting it ~1.5 mm under the cap face
    const bz = (P0, P1, P2, P3, t) => { const u = 1 - t; return [0, 1].map(k => u*u*u*P0[k] + 3*u*u*t*P1[k] + 3*u*t*t*P2[k] + t*t*t*P3[k]); };
    // a rounded strap swept from the foot to the cap: 11 mm wide at the foot, 6 at the cap (official front picture), its outer face a little narrower than the underside
    const N = 22, pos = [], idx = [], sec = []; for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 5; i++) { const a = (a0 + i / 5) * Math.PI / 2; sec.push([sx, sy, Math.cos(a), Math.sin(a)]); }
    const M = sec.length; for (let j = 0; j <= N; j++) { const t = j / N, O = bz([49.6, f1], [48.5, f1 + 7], [38, 67.8], [27, 69.5], t), I = t < .08 ? [44.6, f0 + 3 * t / .08] : bz([44.6, f0 + 3], [44.6, 60], [37, 64.5], [27, 65], (t - .08) / .92);
      const h = Math.hypot(O[0] - I[0], O[1] - I[1]), ux = (O[0] - I[0]) / h, uy = (O[1] - I[1]) / h, w = W0 / 2 * (1 - .46 * t), r = Math.min(.8, h * .3);
      for (const [sx, sy, c, s] of sec) { const v = sy * (h / 2 - r) + r * s, hw = w - .9 * (v / h + .5), z = sx * (hw - r) + r * c; pos.push(I[0] + ux * (v + h / 2), I[1] + uy * (v + h / 2), z); } }
    for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const a = j * M + i, b = j * M + (i + 1) % M; idx.push(a, a + M, b, b, a + M, b + M); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setIndex(idx); sg.computeVertexNormals();
    const spM = white.clone(); spM.side = THREE.DoubleSide;
    for (const a of [90, 30, -30, -90, 150, 210]) { const c = Math.cos(a * D2R), sn = Math.sin(a * D2R);
      const M = new THREE.Matrix4().makeBasis(new THREE.Vector3(c, sn, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(sn, -c, 0));
      const sp = add(g, new THREE.Mesh(sg, spM)); sp.applyMatrix4(M); } }

  outer.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return outer;
};
