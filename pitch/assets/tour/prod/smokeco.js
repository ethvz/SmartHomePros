// smokeco: Vivint Smoke & CO Detector (VS-SMKCO2-345), 142 mm dia x ~71 mm (spec sheet says 61; the official pictures show a deeper body and taller cage). Wall/ceiling side at z = 0, room side toward +z.
// The depths come from the two official pictures solved together (front, and the angled one, which is turned a quarter), with their perspective taken
// out: things on the face measure 5% smaller than they look in the front picture (KF). What stands on the face, from the middle out: a domed cap with a thin
// edge, ONE white funnel with a single soft step that ends in a rounded rim, a dark mesh band under the rim, the body. Six arms are fins grown onto the funnel.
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
  // ZB: body side 6 mm taller than the spec sheet (the pictures show a deeper body).
  // Face annulus RL..RF: a small rounded lip rolls down into the dark band round the funnel, then the gentle dome out to RF.
  const KF = .95, RL = 38.6, LR = 1, DL = 40, RF = 67, ZB = 6, SH = 61, SHD = 11;   // SH, SHD: the face rolls into the side in one big round (10 mm in, 11 mm down), as in the official render
  const lipD = r => r >= RL + LR ? 0 : LR - Math.sqrt(Math.max(0, LR * LR - (RL + LR - r) ** 2));
  const faceZ = r => ZB + 36.3 + 2.4 * (1 - Math.min(1, Math.max(0, (r - DL) / (RF - DL))) ** 2) - lipD(r) - (r > SH ? SHD * (1 - Math.sqrt(1 - Math.min(1, (r - SH) / (71 - SH)) ** 2)) : 0);
  // the raised hood at 9 o'clock: a flat round top standing 1.5 mm above the face beside its opening (2.6 mm at the outer end, where the face falls away),
  // a soft flank all round, and a clean step on the inner side, where the slot opens under it
  const HD = { x: -44.8, R: 13.6, foot: 15.9, up: 1.5, r: 44.1 }, ss = q => { q = Math.min(1, Math.max(0, q)); return q * q * (3 - 2 * q); };
  const surfZ = (x, y) => { const r = Math.hypot(x, y), z = faceZ(Math.max(r, RL)), d = Math.hypot(x - HD.x, y); if (d >= HD.foot || r <= HD.r) return z;
    const top = faceZ(HD.r) + HD.up; return z + (top - z) * ss((HD.foot - d) / (HD.foot - HD.R)) * ss((r - HD.r) / .45); };

  /* ---------- body lathe: back, base seam, straight side, fillet into the face */
  const prof = [V2(0, 0), V2(69.6, 0), V2(70.7, .25), V2(71, 1), V2(71, 9.35), V2(70.7, 9.4), V2(70.7, 9.6), V2(71, 9.65)];
  for (let i = 0; i <= 22; i++) { const q = i / 22 * Math.acos((RF - SH) / (71 - SH)), r = SH + (71 - SH) * Math.cos(q); prof.push(V2(r, i === 22 ? faceZ(RF) : faceZ(r))); }   // straight side, then the big round up to the face
  const bodyM = splitMat(white, white, 'y', 9.5, .3, 0xb0b0b0);
  const body = add(g, new THREE.Mesh(new THREE.LatheGeometry(prof, 144), bodyM));
  body.rotation.x = Math.PI / 2;

  /* ---------- openings (outline polygons in face XY, mm) */
  const rrPts = (u0, u1, v0, v1, R, phi) => {             // rounded rect in a radial frame: u radial, v tangential; R=[u0v0,u1v0,u1v1,u0v1]
    const c = Math.cos(phi * D2R), s = Math.sin(phi * D2R), out = [];
    const C = [[u0 + R[0], v0 + R[0], Math.PI], [u1 - R[1], v0 + R[1], 1.5 * Math.PI], [u1 - R[2], v1 - R[2], 0], [u0 + R[3], v1 - R[3], .5 * Math.PI]];
    C.forEach(([cu, cv, a0], i) => { const r = R[i]; for (let k = 0; k <= 10; k++) { const a = a0 + k / 10 * Math.PI / 2;
      const u = cu + r * Math.cos(a), v = cv + r * Math.sin(a); out.push([u * c - v * s, u * s + v * c]); } });
    return out; };
  // the sounder at 3 o'clock is one circle (centre 42.8, radius 11.3) cut by a white bar: a curved slot inside it, a D outside it
  const SO = { c: 42.8, R: 11.3 }, onC = r => Math.acos((r * r + SO.c ** 2 - SO.R ** 2) / (2 * r * SO.c)), pol = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
  const run = (n, fn) => Array.from({ length: n }, (_, i) => fn(i / n)), ring = (r, a0, a1, n) => run(n, q => pol(r, a0 + (a1 - a0) * q));
  const onArc = (p, q, n) => { const a = Math.atan2(p[1], p[0] - SO.c), b = Math.atan2(q[1], q[0] - SO.c); return run(n, u => [SO.c + SO.R * Math.cos(a + (b - a) * u), SO.R * Math.sin(a + (b - a) * u)]); };
  const slotPts = (() => { const a = onC(41.7), b = onC(46.7); return [...ring(46.7, -b, b, 40), ...onArc(pol(46.7, b), pol(41.7, a), 10), ...ring(41.7, a, -a, 40), ...onArc(pol(41.7, -a), pol(46.7, -b), 10)]; })();
  const dPts = (() => { const a = onC(48.5); return [...onArc(pol(48.5, -a), pol(48.5, a), 56), ...ring(48.5, a, -a, 40)]; })();
  // the hood's slot: its inner side on the circle with sharp ends, the outer corners in big rounds
  const hoodPts = (() => { const Y = 12, r0 = HD.r, r1 = 48.6, ye = 8.4, xe = -Math.sqrt(r1 * r1 - ye * ye), xt = -44.9, a = Math.asin(Y / r0), b = Math.asin(ye / r1), P = [];
    const rnd = s => run(12, u => { const q = u * Math.PI / 2; return [xt + (xe - xt) * Math.sin(q), s * (ye + (Y - ye) * Math.cos(q))]; });
    P.push([-r0 * Math.cos(a), Y], ...rnd(1), ...run(30, u => { const q = b - 2 * b * u; return [-r1 * Math.cos(q), r1 * Math.sin(q)]; }), ...rnd(-1).reverse(), [-r0 * Math.cos(a), -Y], ...run(40, u => { const q = -a + 2 * a * u; return [-r0 * Math.cos(q), r0 * Math.sin(q)]; }).slice(1)); return P; })();
  const holes = [
    { pts: Array.from({ length: 28 }, (_, i) => { const q = i / 28 * Math.PI * 2; return [.2 + 1.9 * Math.cos(q), -65.2 + 1.9 * Math.sin(q)]; }), deep: 4, plain: 1 },
    { pts: slotPts, deep: 3.2, rim: .2, skin: 1, fl: 1 }, { pts: dPts, deep: 3.2, rim: .2, skin: 1, fl: 1 }, { pts: hoodPts, deep: 4, rim: .2, skin: 1, fl: 1, well: 1 },
  ];

  /* ---------- canvases: printed map + hole mask, planar over the 142 mm disc */
  const SZ = 142, N = 1536, k = N / SZ, P = (x, y) => [N / 2 + x * k, N / 2 - y * k];
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d');
  const MK = 1536, mk = document.createElement('canvas'); mk.width = mk.height = MK; const m = mk.getContext('2d');   // hole mask (anti-aliased via alphaToCoverage; 2048 keeps iPad memory sane)
  x.fillStyle = '#f6f6f6'; x.fillRect(0, 0, N, N); m.fillStyle = '#fff'; m.fillRect(0, 0, MK, MK);
  const pathPts = (c, pts, sc) => { c.beginPath(); pts.forEach(([px, py], i) => { const X = MK / 2 + px * sc, Y = MK / 2 - py * sc; i ? c.lineTo(X, Y) : c.moveTo(X, Y); }); c.closePath(); };
  // The two buttons: their sides run parallel to the LED window's long side (119.5 deg), not to the centre; the ends lie on the circles r 45.5 and 56.1;
  // three corners are sharp, the fourth is one big round. in: how far inside the opening (inner side: inn), c: the corners' radius there
  const PD = [Math.cos(119.5 * D2R), Math.sin(119.5 * D2R)], btnPts = (B, C, big, inn = 0, inEnd = 0, c = .12, cA = .12) => {
    const s = C[0] < B[0] ? 1 : -1, nx = PD[1] * -s, ny = PD[0] * s, r0 = 45.5 + inEnd, r1 = 56.1 - inn, hit = (p, r) => { const b = p[0] * PD[0] + p[1] * PD[1]; const q = -b + Math.sqrt(b * b - p[0] * p[0] - p[1] * p[1] + r * r); return [p[0] + PD[0] * q, p[1] + PD[1] * q]; };
    const b0 = [B[0] + nx * inn, B[1] + ny * inn], c0 = [C[0] - nx * inn, C[1] - ny * inn], q = [hit(b0, r0), hit(b0, r1), hit(c0, r1), hit(c0, r0)], an = p => Math.atan2(p[1], p[0]);
    const lin = (p, w, n) => run(n, u => [p[0] + (w[0] - p[0]) * u, p[1] + (w[1] - p[1]) * u]), arc = (p, w, r, n) => run(n, u => pol(r, an(p) + (an(w) - an(p)) * u));
    const E = [lin(q[0], q[1], 60), arc(q[1], q[2], r1, 60), lin(q[2], q[3], 60), arc(q[3], q[0], r0, 60)], R = [c, cA, big, c], out = [], D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    E.forEach((e, i) => { const k0 = q[i], k1 = q[(i + 1) % 4], m = e.filter(p => D(p, k0) >= R[i] && D(p, k1) >= R[(i + 1) % 4]), nx2 = E[(i + 1) % 4].find(p => D(p, k1) >= R[(i + 1) % 4]), l = m[m.length - 1]; out.push(...m);
      const nn = R[(i + 1) % 4] > 1 ? 14 : 4, w = R[(i + 1) % 4] > 4 ? 1.08 : 1; for (let j = 1; j < nn; j++) { const u = j / nn, v = 1 - u, d = v * v + 2 * u * v * w + u * u; out.push([0, 1].map(a => (v * v * l[a] + 2 * u * v * w * k1[a] + u * u * nx2[a]) / d)); } });
    return out; };
  const COB = [[-26.55, 36.9], [-34.95, 29.1], 7.6], FIB = [[-18.45, 41.6], [-7.6, 44.85], 7.6], coPts = btnPts(...COB), fiPts = btnPts(...FIB);
  const LEDC = [-24.39, 42.59], ledRR = (l, w, r) => rrPts(-l / 2, l / 2, -w / 2, w / 2, [r, r, r, r], 119.5).map(([a, b]) => [a + LEDC[0], b + LEDC[1]]), ledPts = ledRR(7.08, 5.44, 1.4);
  for (const p of [coPts, fiPts, ledPts]) holes.push({ pts: p, deep: 1.6, rim: .06 });
  m.fillStyle = '#000'; for (const h of holes) { pathPts(m, h.pts, MK / SZ); m.fill(); }
  // soft contact shading where the layers meet (official picture): round the chamber, under each arm's foot and round the smoked lenses.
  // Drawn as the shadow of a shape parked off the canvas (Safari has no canvas blur)
  { const off = 4 * N, soft = (blur, al, dx, dy, path) => { x.save(); x.shadowColor = `rgba(52,54,60,${al})`; x.shadowBlur = blur * k; x.shadowOffsetX = off + dx * k; x.shadowOffsetY = dy * k; x.translate(-off, 0); x.fillStyle = '#000'; x.beginPath(); path(); x.fill(); x.restore(); };
    soft(11, .8, 0, .6, () => x.arc(N / 2, N / 2, 40.4 * k, 0, Math.PI * 2));
    for (const a of [90, 30, -30, -90, 150, 210]) soft(5, .8, .4, 1, () => { const c = Math.cos(a * D2R), s = Math.sin(a * D2R);
      [[38, -4.3], [48, -4.3], [48, 4.3], [38, 4.3]].forEach(([u, v], i) => { const q = P(u * c - v * s, u * s + v * c); i ? x.lineTo(...q) : x.moveTo(...q); }); });
    for (const p of [coPts, fiPts, ledPts]) soft(2, .7, .2, .4, () => p.forEach((q, i) => i ? x.lineTo(...P(...q)) : x.moveTo(...P(...q)))); }
  // printed text: every line follows the circle, letters' tops toward the centre. r and cap (letter height) as they look in the front picture; a0..a1 =
  // where the line starts and ends (deg), read off that picture unrolled, so the letters are set to fill exactly that length
  const txt = (s, r, a0, a1, cap, col = '#5e6062') => { const R = r * KF * k, px = cap * KF * k / .72; x.save(); x.font = `400 ${px.toFixed(1)}px "Helvetica Neue", Helvetica, Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    const ch = [...s], w = ch.map((_, i) => x.measureText(ch.slice(0, i + 1).join('')).width), L = Math.abs(a1 - a0) * D2R * R, cond = L / w[w.length - 1], e = Math.max(.8, cap * .03 * k);
    for (const [d, c] of [[e, 'rgba(255,255,255,.9)'], [0, col]]) { x.fillStyle = c; ch.forEach((q, i) => { const m = (w[i] + (i ? w[i - 1] : 0)) / 2 / w[w.length - 1], a = (a0 + (a1 - a0) * m) * D2R; x.setTransform(1, 0, 0, 1, 0, 0); x.translate(N / 2 + R * Math.cos(a), N / 2 - R * Math.sin(a) + d);
      x.rotate(-a - Math.PI / 2); x.scale(cond, 1); x.fillText(q, 0, cap * KF * k / 2); }); } x.restore(); };
  txt('RED - ALARM ROUGE - ALARME', 59.9, 137, 161.5, 1.5); txt('YLW - FAULT JUANE - PANNE', 57, 137.7, 161.5, 1.5); txt('GREEN/VERT - OK', 54.1, 140.4, 155.8, 1.5);
  txt('CO', 60.8, 127.5, 130.1, 1.65); txt('FIRE/FEU', 60.9, 106, 114.5, 1.65); txt('TEST/SILENCIEUX', 57.1, 87, 101.5, 1.5); txt('TEST/ HUSH', 54.2, 87, 97.3, 1.5);
  txt('MONOXYDE DE CARBONE - 4 BIPS', 59.8, 3.7, 30.2, 1.5); txt('FEU ALARME - 3 BIPS', 56.3, 12.8, 30.2, 1.5); txt('ENTRERIEN - 1 BIP', 52.8, 13.9, 30.2, 1.5);   // (spelled as on the official picture)
  txt('CARBON MONOXIDE ALARM - 4 BEEPS', 59.6, -29.8, 0, 1.5); txt('FIRE ALARM - 3 BEEPS', 56.1, -29.8, -11.2, 1.5); txt('SERVICE - 1 BEEP', 52.6, -29.8, -13.9, 1.5);
  txt('MARKINGS ON BACK', 58.6, 281.3, 318.7, 3.3, '#56585a'); txt('ADDITIONAL', 52.6, 287.7, 312.3, 3.3, '#56585a'); txt('CAUTION', 46.4, 288.2, 311.9, 3.9, '#56585a');
  txt('SUPPL\u00c9MENTAIRE AU DOS', 58.7, 218.8, 260.7, 2.85, '#56585a'); txt('NOTICE', 52.6, 231.4, 246.7, 3.3, '#56585a'); txt('ATTENTION', 46.4, 223.2, 255.9, 3.9, '#56585a');
  // no-paint icon (centre r 51.8, ring 8.3 in the front picture, 60 deg): a paintbrush tilted ~27 deg -
  // roller-like bar with a knob on top, a dark head with a white paint "crown" in it, a short neck and a tear-drop handle with a hole -
  // crossed by the slash from 10 to 4 o'clock
  { const [cx, cy] = P(51.8 * KF * Math.cos(60 * D2R), 51.8 * KF * Math.sin(60 * D2R)), R = 8.3 * KF * k, u = k * .915; x.save(); x.translate(cx, cy);
    x.strokeStyle = x.fillStyle = '#3a3c3f'; x.lineWidth = 1.3 * k; x.beginPath(); x.arc(0, 0, R - .65 * k, 0, Math.PI * 2); x.stroke();
    x.save(); x.beginPath(); x.arc(0, 0, R - 1.2 * k, 0, Math.PI * 2); x.clip(); x.rotate(27 * D2R);
    x.beginPath(); x.roundRect(-3.4 * u, -5.9 * u, 7.2 * u, 1.5 * u, .7 * u); x.fill(); x.beginPath(); x.arc(-3.5 * u, -5.15 * u, 1.05 * u, 0, Math.PI * 2); x.fill();   // top bar + knob
    x.fillRect(-2.9 * u, -4.0 * u, 6 * u, 3.0 * u);                                                                                             // head
    x.fillStyle = '#f6f6f6'; x.beginPath(); x.moveTo(-2.2 * u, -1.6 * u); x.lineTo(-2.2 * u, -3.0 * u); x.lineTo(-1.3 * u, -2.2 * u); x.lineTo(-.3 * u, -3.4 * u);
    x.lineTo(.7 * u, -2.3 * u); x.lineTo(1.6 * u, -3.2 * u); x.lineTo(2.4 * u, -2.1 * u); x.lineTo(2.4 * u, -1.6 * u); x.closePath(); x.fill();   // paint crown
    x.fillStyle = '#3a3c3f'; x.fillRect(-.55 * u, -1.1 * u, 1.3 * u, 2.2 * u);                                                                   // neck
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
  const wallM = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: .8, side: THREE.DoubleSide }), floorM = mat(0x303030, { r: .85 }), skinM = new THREE.MeshStandardMaterial({ color: 0xe4e4e4, roughness: .5, side: THREE.DoubleSide });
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
    if (h.skin) { for (const p of rimPts) p[2] = Math.min(p[2], cz + (h.deep - .6)); const sp = [], si = []; rimPts.forEach(([X, Y, Z], i) => { const a = 2 * i, b = 2 * ((i + 1) % n), z1 = surfZ(...pts[i]) - RIM; sp.push(X, Y, z1, X, Y, z1 - h.skin); si.push(a, a + 1, b, b, a + 1, b + 1); rimPts[i][2] = z1 - h.skin; });   // the shell's own thickness, white
      const sgm = new THREE.BufferGeometry(); sgm.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sgm.setIndex(si); sgm.computeVertexNormals(); add(g, new THREE.Mesh(sgm, skinM)); }
    for (const [X, Y, Z] of rimPts) pos.push(X, Y, Z, X, Y, cz);
    for (let i = 0; i < n; i++) { const a = 2 * i, b = 2 * ((i + 1) % n); idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wg.setIndex(idx); wg.computeVertexNormals();
    add(g, new THREE.Mesh(wg, wallM));
    const fs = new THREE.Shape(rimPts.map(p => V2(p[0], p[1])));
    if (h.well) {   // under the hood: a dark shelf at each end, a deep black window between them, and the pale chamber wall you only see from an angle
      const sh = q => new THREE.Shape(rimPts.filter(p => q > 0 ? p[1] >= 7.4 : p[1] <= -7).map(p => V2(p[0], p[1])));
      for (const q of [1, -1]) add(g, new THREE.Mesh(new THREE.ShapeGeometry(sh(q)), floorM), 0, 0, cz + 3.2);
      add(g, new THREE.Mesh(new THREE.PlaneGeometry(16, 64), new THREE.MeshBasicMaterial({ color: 0x000000 })), -46, -10, cz - 13);
      const w = add(g, new THREE.Mesh(new THREE.PlaneGeometry(7, 12), new THREE.MeshStandardMaterial({ color: 0x8c8b88, roughness: .8 })), -46.4, -6, cz - 6.2); w.rotation.x = -Math.PI / 2 - .16; continue; }
    const fl = add(g, new THREE.Mesh(new THREE.ShapeGeometry(fs), h.fl ? floorM : dark)); fl.position.z = cz;
  }

  /* ---------- the three smoked buttons: solid glossy caps that stand out of their openings (1.7 mm), softly rounded over at the edge and slightly
     crowned, their two inner corners rounded; the small one shows its pale tile through the top */
  { const lensM = new THREE.MeshPhysicalMaterial({ color: 0x45484d, roughness: .55, clearcoat: .15, clearcoatRoughness: .12 }), tileM = new THREE.MeshPhysicalMaterial({ color: 0x7b7e82, roughness: .55, clearcoat: .15, clearcoatRoughness: .1 });
    // pts: outline, up: how far it stands out (less at the outer end), w x h: the soft roll-over at its edge, dn: how deep its side goes
    const lens = (pts, up, w, h, mt, dn = 4) => { const n = pts.length, cx = pts.reduce((s, p) => s + p[0], 0) / n, cy = pts.reduce((s, p) => s + p[1], 0) / n; let ar = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % n]; ar += p[0] * q[1] - q[0] * p[1]; });
      const P0 = ar > 0 ? pts : [...pts].reverse(), away = (X, Y) => { let m = 1e9; for (let i = 0; i < n; i++) { const [ax, ay] = P0[i], [bx, by] = P0[(i + 1) % n], dx = bx - ax, dy = by - ay, u = Math.min(1, Math.max(0, ((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(ax + dx * u - X, ay + dy * u - Y)); } return m; };
      const Z = (X, Y) => { const q = 1 - Math.min(1, away(X, Y) / w); return surfZ(X, Y) + up * (.35 + .65 * Math.min(1.1, (56.1 - Math.hypot(X, Y)) / 9)) - h * (1 - Math.sqrt(1 - q * q)); };
      const F = [1, .988, .974, .957, .938, .915, .89, .86, .82, .74, .5], pos = [], nor = [], idx = [], e = .06;
      for (const s of [0, 1]) P0.forEach(([X, Y], i) => { const a = P0[(i + n - 1) % n], b = P0[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; pos.push(X, Y, Z(X, Y) - (s ? 0 : dn)); nor.push((b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0); });
      const top = (X, Y) => { const gx = (Z(X + e, Y) - Z(X - e, Y)) / (2 * e), gy = (Z(X, Y + e) - Z(X, Y - e)) / (2 * e), l = Math.hypot(gx, gy, 1); pos.push(X, Y, Z(X, Y)); nor.push(-gx / l, -gy / l, 1 / l); };
      for (const f of F) P0.forEach(p => { const u = f === 1 ? .997 : f; const X = cx + (p[0] - cx) * u, Y = cy + (p[1] - cy) * u; top(X, Y); });
      for (let i = 0; i < n; i++) { const o = 2 * n + i; pos[3 * o] = P0[i][0]; pos[3 * o + 1] = P0[i][1]; }
      const T = F.length + 2; for (let j = 0; j < T - 1; j++) { if (j === 1) continue; for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; idx.push(a, b, b + n, a, b + n, a + n); } }
      top(cx, cy); const c0 = pos.length / 3 - 1; for (let i = 0; i < n; i++) idx.push((T - 1) * n + i, (T - 1) * n + (i + 1) % n, c0);
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); ge.setIndex(idx); add(g, new THREE.Mesh(ge, mt)); };
    for (const b of [COB, FIB]) lens(btnPts(...b, .16, .35, 1.2, .3).filter((_, i) => i % 2 === 0), 2.1, 1.35, .8, lensM);
    lens(ledRR(6.8, 5.16, 1.3), 1.7, .9, .55, lensM); lens(ledRR(4.9, 2.6, .25), 1.73, .1, .01, tileM, .1); }

  /* ---------- the dark band under the rim: fine mesh beside the rim, plain black beside the body with a grey tab in every gap between two arms */
  const ARMS = [90, 30, -30, -90, 210, 150], Z0 = faceZ(RL) - 3.2, ZR = 55.4;                     // floor of the band, underside of the rim
  { const RB = 36.4, W = 3072, pm = W / (2 * Math.PI * RB), BH = ZR - Z0 + 1.2, Hh = Math.round(BH * pm), c = document.createElement('canvas'); c.width = W; c.height = Hh; const y = c.getContext('2d'), my = Hh * .5;
    y.fillStyle = '#1c1d1e'; y.fillRect(0, 0, W, Hh); y.fillStyle = '#4c4e50'; y.fillRect(0, 0, W, my); y.fillStyle = '#17181a'; const pitch = .62 * pm;
    for (let u = 0; u < W; u += W / Math.round(W / pitch)) for (let v = pitch * .3; v < my - pitch * .6; v += pitch) y.fillRect(u, v, pitch * .56, pitch * .56);
    y.fillStyle = '#6d6f72'; for (let i = 0; i < 6; i++) { const a = (i >> 1) * 120 + (i % 2 ? 35.5 : 1.5); y.beginPath(); y.roundRect(a / 360 * W, my + .35 * pm, 23 / 360 * W, 3 * pm, .6 * pm); y.fill(); }
    const tx = tex(c); tx.colorSpace = THREE.SRGBColorSpace; const mg = new THREE.CylinderGeometry(RB, RB, BH, 120, 1, true); mg.rotateX(Math.PI / 2); mg.translate(0, 0, Z0 + BH / 2);
    const mesh = add(g, new THREE.Mesh(mg, new THREE.MeshStandardMaterial({ map: tx, roughness: .75, metalness: .1 }))); mesh.rotation.z = -Math.PI / 2;
    const fl = [V2(RB, Z0), V2(RL, Z0), V2(RL, faceZ(RL) + .02)].reverse(); const w = add(g, new THREE.Mesh(new THREE.LatheGeometry(fl, 144), wallM)); w.rotation.x = Math.PI / 2; }

  /* ---------- the funnel: one white piece from the rounded rim, up a wide slope, over one soft step, up under the cap. The soft shading of its inside corners and beside
     each arm is in its vertex colours (no AO in the renderer) */
  const cupM = white.clone(); cupM.vertexColors = true; cupM.roughness = .32; cupM.clearcoat = .5;
  { const cp = [V2(35.8, ZR), V2(37.4, ZR), V2(38.2, ZR + .25), V2(38.6, ZR + .85), V2(38.55, ZR + 1.5), V2(38.1, ZR + 2), V2(36.5, ZR + 2.7), V2(32.1, ZR + 4.9), V2(31.5, ZR + 5.35), V2(31.15, ZR + 6), V2(30.9, ZR + 6.5), V2(30.2, ZR + 7.1), V2(27.4, ZR + 10.4), V2(24.6, ZR + 12.4), V2(20, ZR + 12.5)];
    const rs = [cp[0]]; for (let i = 1; i < cp.length; i++) { const a = cp[i - 1], b = cp[i], n = Math.max(1, Math.ceil(a.distanceTo(b) / 1)); for (let q = 1; q <= n; q++) rs.push(a.clone().lerp(b, q / n)); }
    const NA = 180, lg = new THREE.LatheGeometry(rs, NA), cc = [], sm = (a, b, v) => { const q = Math.min(1, Math.max(0, (v - a) / (b - a))); return q * q * (3 - 2 * q); };
    for (let i = 0; i <= NA; i++) { const th = i / NA * 360, da = Math.abs(((th + 30) % 60 + 60) % 60 - 30);   // degrees from the nearest arm (one every 60)
      for (const { x: r, y: z } of rs) { const v = z < ZR + .3 ? .5 : (.34 + .56 * sm(25.5, 38, r)) * (1 - .1 * Math.exp(-(((r - 31.7) / .5) ** 2))) * (.72 + .28 * sm(6, 19, da * r / 38)); cc.push(v, v, v); } }
    lg.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); const ch = add(g, new THREE.Mesh(lg, cupM)); ch.rotation.x = Math.PI / 2; }

  /* ---------- the cap (TEST/HUSH button): a dome 7 mm high on a thin edge, with a shallow dimple in the middle */
  const RC = 26.8, ZC = 68.3;
  { const h = 7.2, S = (RC * RC + h * h) / (2 * h), dome = r => ZC + .8 + h - S + Math.sqrt(S * S - r * r), cp = [V2(0, ZC - .6), V2(RC - 1.2, ZC - .3), V2(RC - .35, ZC), V2(RC, ZC + .35)];
    for (let i = 0; i <= 5; i++) { const r = RC - .55 * i / 5; cp.push(V2(r, dome(r) - .35 * (1 - i / 5) ** 2)); } for (let r = 25; r > 5; r -= 2) cp.push(V2(r, dome(r)));
    for (const [r, d] of [[4.4, 0], [4.05, .03], [3.8, .14], [3.6, .3], [3.3, .38], [2.4, .4], [0, .4]]) cp.push(V2(r, dome(r) - d));
    const cap = add(g, new THREE.Mesh(new THREE.LatheGeometry(cp, 160), capM)); cap.rotation.x = Math.PI / 2; }

  /* ---------- six arms: fins that leave the cap's edge, run out in one gentle arc and drop to the face over a rounded shoulder; solid down to the funnel. 4.2 mm wide at the cap, 8.3 at the foot */
  { const zf = faceZ(47.5) - 1, bz = (P0, P1, P2, P3, t) => { const u = 1 - t; return [0, 1].map(q => u*u*u*P0[q] + 3*u*u*t*P1[q] + 3*u*t*t*P2[q] + t*t*t*P3[q]); };
    const top = []; for (let i = 0; i <= 16; i++) top.push(bz([25.6, ZC + .5], [32.5, ZC - 2.2], [40, 60.4], [45.6, 52.6], i / 16)); for (let i = 1; i <= 8; i++) top.push(bz([45.6, 52.6], [47.2, 50.4], [47.9, 49.4], [48, 47], i / 8)); top.push([48, zf]);
    const core = [[23, ZC - 1], [28, ZR + 5], [34, ZR + 1], [34.5, zf]], inn = q => { const f = q * 3, i = Math.min(2, Math.floor(f)), w = f - i; return [0, 1].map(d => core[i][d] * (1 - w) + core[i + 1][d] * w); };
    const pos = [], idx = [], sec = []; for (const sx of [-1, 1]) { const s = []; for (let i = 0; i <= 5; i++) { const a = (1 - i / 5) * Math.PI / 2; s.push([sx * Math.cos(a), Math.sin(a)]); } sec.push(...(sx < 0 ? s.reverse() : s).map(q => [sx, ...q])); }
    const J = top.length, M = sec.length + 2; top.forEach((O, j) => { const I = inn(j / (J - 1)), h = Math.hypot(O[0] - I[0], O[1] - I[1]), ux = (O[0] - I[0]) / h, uy = (O[1] - I[1]) / h, e = Math.max(0, (j - 20) / 4), w = 2.1 + 2.05 * Math.min(1, Math.max(0, (O[0] - 25.6) / 21)) - .3 * Math.min(1, e) ** 2, r = .75;
      const put = (d, z) => pos.push(O[0] - ux * d, O[1] - uy * d, z); put(h, -w - .5); for (const [sx, c, s] of sec) put(r * (1 - s), sx * (w - r) + r * c); put(h, w + .5); });
    for (let j = 0; j < J - 1; j++) for (let i = 0; i < M - 1; i++) { const a = j * M + i, b = a + 1; idx.push(a, a + M, b, b, a + M, b + M); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setIndex(idx); sg.computeVertexNormals();
    const spM = white.clone(); spM.side = THREE.DoubleSide;
    for (const a of ARMS) { const c = Math.cos(a * D2R), sn = Math.sin(a * D2R), sp = add(g, new THREE.Mesh(sg, spM)); sp.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(c, sn, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(sn, -c, 0))); } }

  outer.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return outer;
};
