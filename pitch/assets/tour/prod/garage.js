// Garage Door Controller: Chamberlain myQ Smart Garage Control hub (MYQ-G0401), 98.4 x 98.4 x 31 mm (depth measured from the angled photos; listings say 38 mm incl. the bracket).
// Superellipse outline. A light-grey shell, widest at the front and easing in toward the wall, ends in a thin rim level with the edge of the white,
// gently domed faceplate sits inside that rim behind a fine dark gap (photos 2082, 2084, 0021, 0031 and the isolated render). A smooth dish leads down to a clear glass
// window (mirror streak across it, as in the render) over a 3 x 4 LED board in a deep well; CHAMBERLAIN in its own squared letters, zig-zag vent slots, myQ connected, three near-flush pill buttons
// with hairline grooves, and the ribbed power-cord boot on the right side with the white cord running down the wall.
export default H => {
  const { THREE, G, add, printPlane } = H;
  const g = G(), mm = v => v / 1000;

  /* ---------- helpers ---------- */
  const rrPts = (w, h, r, nc = 10) => { r = Math.max(1e-6, Math.min(r, w / 2, h / 2)); const x = w / 2 - r, y = h / 2 - r, P = [];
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
  const pillow = (w, h, r, hr, er, crown, m, sink = mm(.6)) => { const half = Math.min(w, h) / 2, zf = pillowZ(hr, er, crown, half), rings = [];
    const ring = (d, z) => rrPts(w - 2 * d, h - 2 * d, r - d).map(([x, y]) => [x, y, z]);
    rings.push(ring(0, -sink));
    for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; rings.push(ring(er * (1 - Math.cos(a)), hr - er + er * Math.sin(a))); }
    for (let i = 1; i <= 8; i++) { const d = er + (half - er) * (i / 8) * .985; rings.push(ring(d, zf(d))); }
    const me = ringMesh(rings, m); me.userData.zf = zf; return me; };
  const conform = (pl, zfn, seg = 32) => { const p = pl.geometry.parameters, geo = new THREE.PlaneGeometry(p.width, p.height, seg, seg), a = geo.attributes.position;
    for (let i = 0; i < a.count; i++) a.setZ(i, zfn(a.getX(i), a.getY(i)) + mm(.03)); geo.computeVertexNormals(); pl.geometry.dispose(); pl.geometry = geo; return pl; };
  const sq = (a, t) => { const c = Math.cos(t), s = Math.sin(t); return [a * Math.sign(c) * Math.abs(c) ** (2 / 3), a * Math.sign(s) * Math.abs(s) ** (2 / 3)]; };   // superellipse n = 3
  const FONT = '"Vivint Sans", Helvetica, Arial, sans-serif';

  /* ---------- materials ---------- */
  const grey = new THREE.MeshPhysicalMaterial({ color: 0xb2b4b4, roughness: .5, clearcoat: .1, clearcoatRoughness: .5 });
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf1f1ef, roughness: .4, clearcoat: .15, clearcoatRoughness: .45 });
  const gapM = new THREE.MeshStandardMaterial({ color: 0x26282a, roughness: .9 });
  const boardM = new THREE.MeshStandardMaterial({ color: 0x3e443c, roughness: .7 });
  const ledM = new THREE.MeshPhysicalMaterial({ color: 0xd8ab30, roughness: .35, emissive: 0xffb820, emissiveIntensity: .12, clearcoat: .6 });
  const ledFrameM = new THREE.MeshStandardMaterial({ color: 0xf2f0e8, roughness: .5 });
  const btnM = white.clone(), outlineM = new THREE.MeshStandardMaterial({ color: 0x626466, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const cordM = new THREE.MeshPhysicalMaterial({ color: 0xf4f4f2, roughness: .45, clearcoat: .2 });

  /* ---------- body + face + light well: one watertight shell ---------- */
  const N = 160, A1 = 49.2, ZE = 29.5, RIM = 1.6, GAP = .32, ER = .22, AF = A1 - RIM - GAP - ER, RB = 4.5;   // rim width, dark gap, the faceplate's own small edge round
  const side = z => A1 - 4.4 * Math.max(0, (27 - z) / 27) ** 2;                               // half width of the shell at depth z
  const dome = (x, y) => { const rho = Math.cbrt(Math.abs(x) ** 3 + Math.abs(y) ** 3); return ZE + 1.5 * (1 - Math.min(1, rho / AF) ** 2); };   // mm
  const T = [...Array(N)].map((_, i) => i / N * Math.PI * 2);
  const ringA = (a, z) => T.map(t => { const [x, y] = sq(a, t); return [mm(x), mm(y), mm(z)]; });
  const rings = [];
  { const sh = [], zr = ZE;
    for (let i = 0; i <= 10; i++) { const q = i / 10 * Math.PI / 2, z = RB * (1 - Math.cos(q)); sh.push(ringA(side(z) - RB * (1 - Math.sin(q)), z)); }
    for (const z of [7, 10, 13, 16, 19, 22, 25, 27, zr - .75]) sh.push(ringA(side(z), z));
    for (let i = 1; i <= 6; i++) { const q = i / 6 * Math.PI / 2; sh.push(ringA(A1 - .7 * (1 - Math.cos(q)), zr - .7 + .7 * Math.sin(q))); }
    sh.push(ringA(A1 - RIM + .06, zr), ringA(A1 - RIM, zr - .06)); add(g, ringMesh(sh, grey, false, true));
    add(g, ringMesh([ringA(A1 - RIM, zr - .06), ringA(A1 - RIM, zr - 1.3), ringA(A1 - RIM - GAP - .02, zr - 1.3)], gapM, false, false)); }
  // the white faceplate: its edge comes up out of the gap and rolls onto the dome
  rings.push(ringA(AF + ER, ZE - 1.3), ringA(AF + ER, ZE - ER));
  for (let i = 1; i <= 6; i++) { const q = i / 6 * Math.PI / 2; rings.push(ringA(AF + ER * Math.cos(q), ZE - ER + ER * Math.sin(q))); }
  // dish and window are the body's own rounded-square shape (measured on the isolated render: 34.6 and 26.4 mm across)
  const PC = [0, 0], PA = 17.3, HA = 13.2, HW = HA * 2, inSq = (x, y, a) => Math.cbrt(Math.abs(x - PC[0]) ** 3 + Math.abs(y - PC[1]) ** 3) - a;
  const inRR = (x, y) => inSq(x, y, PA);
  const outer = T.map(t => sq(AF, t));
  const inner = outer.map(([ox, oy]) => { const dx = ox - PC[0], dy = oy - PC[1]; let lo = 0, hi = 1; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; inRR(PC[0] + dx * m, PC[1] + dy * m) < 0 ? lo = m : hi = m; } return [PC[0] + dx * lo, PC[1] + dy * lo]; });
  const FK = 16;
  for (let k = 1; k <= FK; k++) { const s = k / FK, e = s; rings.push(outer.map(([ox, oy], i) => { const x = ox + (inner[i][0] - ox) * e, y = oy + (inner[i][1] - oy) * e; return [mm(x), mm(y), mm(dome(x, y))]; })); }
  // light well: the dish (2.6 mm deep), then the window's crisp edge with near-vertical walls down to the floor
  const ZF = ZE - 8, DD = 2.6, inHole = (x, y) => inSq(x, y, HA);
  const hole = inner.map(([ix, iy]) => { const dx = ix - PC[0], dy = iy - PC[1]; let lo = 0, hi = 1; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; inHole(PC[0] + dx * m, PC[1] + dy * m) < 0 ? lo = m : hi = m; } return [PC[0] + dx * lo, PC[1] + dy * lo]; });
  const top = inner.map(([x, y]) => dome(x, y));
  for (let k = 1; k <= 8; k++) { const t = k / 8, dep = DD * (t * t * (3 - 2 * t) * .8 + t * .2);   // dish: tangent to the face, steepening toward the hole
    rings.push(inner.map(([x, y], i) => [mm(x + (hole[i][0] - x) * t), mm(y + (hole[i][1] - y) * t), mm(top[i] - dep)])); }
  const nBody = rings.length;                                                                // rings so far: shell, face and dish (up to the hole edge)
  for (const [s2, dz] of [[.999, .05], [.996, .22], [.985, 2.4], [.98, 5.4], [.96, 6.0], [.93, 6.4]])   // crisp edge, vertical wall, small floor round
    rings.push(hole.map(([x, y], i) => [mm(PC[0] + (x - PC[0]) * s2), mm(PC[1] + (y - PC[1]) * s2), mm(Math.max(ZF, top[i] - DD - dz))]));
  for (const s2 of [.7, .4, .12]) rings.push(hole.map(([x, y]) => [mm(PC[0] + (x - PC[0]) * s2), mm(PC[1] + (y - PC[1]) * s2), mm(ZF)]));
  add(g, ringMesh(rings.slice(0, nBody), white, false, false));
  { // hole walls and floor: same white plastic, darkened toward the floor (baked ambient occlusion) like the shadowed well in the photos
    const wm = ringMesh(rings.slice(nBody - 1), new THREE.MeshPhysicalMaterial({ color: 0x938d82, roughness: .6, envMapIntensity: .5, vertexColors: true }), true, false);
    const pa = wm.geometry.attributes.position, col = [], zTop = mm(dome(0, PC[1]) - DD);
    const n = hole.length;
    for (let i = 0; i < pa.count; i++) { const t = Math.min(1, Math.max(0, (pa.getZ(i) - mm(ZF)) / (zTop - mm(ZF)))), top = Math.max(0, (pa.getY(i) - mm(PC[1])) / mm(HW / 2));
      let f = (.8 + .2 * t ** 1.5) * (1 - .15 * top * (1 - t * .3));   // top wall reaches ~0x8e8c82                                     // darker toward the floor, and more on the top wall (shadowed from above)
      const ri = Math.floor(i / n), lt = pa.getX(i) < mm(-HW * .25) || pa.getY(i) > mm(PC[1] + HW * .25);
      if ((ri === 1 || ri === 2) && lt) f = .5;                                                                // 0.5 mm dark lip line on the left and top walls                                                                // 0.3 mm dark line right under the hole edge (0x6a6a66 on 0xd4d1c4)
      col.push(f, f, f); }
    wm.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); add(g, wm); }

  /* ---------- LED board, 12 separate SMD packages, clear lens ---------- */
  const parts = { leds: [], buttons: [] };                              // interactive hooks for the 3D Home demo (group.userData.parts)
  const lc = [0, mm(PC[1])], faceC = dome(0, PC[1]);
  add(g, H.rslab(mm(14.6), mm(14.8), mm(.6), mm(.8), mm(.15), boardM), lc[0], lc[1], mm(ZF + .3));
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { const x = mm((c - 1.5) * 3.38), y = lc[1] + mm((1 - r) * 4.62);
    add(g, H.rslab(mm(2.85), mm(3.7), mm(.5), mm(.25), mm(.1), ledFrameM), x, y, mm(ZF + .85));
    parts.leds.push(add(g, H.rslab(mm(2.4), mm(3.0), mm(.2), mm(.2), mm(.05), ledM.clone()), x, y, mm(ZF + 1.06))); }   // own material per LED (light on = emissive up)
  /* the glass over the light: a clear, slightly smoked window set just inside the dish's edge, with the slanted mirror streak of the official render */
  { const GZ = faceC - DD - .35, shape = a => new THREE.Shape(T.map(t => { const [x, y] = sq(a, t); return new THREE.Vector2(mm(x), mm(y)); }));
    const glass = new THREE.Mesh(new THREE.ShapeGeometry(shape(HA + .05)), new THREE.MeshPhysicalMaterial({ color: 0x8b8f90, roughness: .04, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 2, transparent: true, opacity: .2, depthWrite: false }));
    glass.renderOrder = 2; add(g, glass, lc[0], lc[1], mm(GZ));
    const streak = printPlane(mm(27), mm(27), (c, P) => { c.save(); c.beginPath(); T.forEach((t, i) => { const [x, y] = sq(HA - .25, t), [u, v] = P(mm(x), mm(y)); i ? c.lineTo(u, v) : c.moveTo(u, v); }); c.closePath(); c.clip();
      const [x0, y0] = P(mm(-3.2), mm(HA)), [x1, y1] = P(mm(9.6), mm(-HA)), R = P(mm(HA), 0)[0], gr = c.createLinearGradient(x0, 0, R, 0); gr.addColorStop(0, 'rgba(255,255,255,.34)'); gr.addColorStop(1, 'rgba(255,255,255,.12)');
      c.fillStyle = gr; c.beginPath(); c.moveTo(x0, y0); c.lineTo(R, y0); c.lineTo(R, y1); c.lineTo(x1, y1); c.closePath(); c.fill(); c.restore(); });
    streak.material.roughness = .1; streak.renderOrder = 3; add(g, streak, lc[0], lc[1], mm(GZ + .05));
    const rim = shape(HA + .05); rim.holes.push(new THREE.Path(shape(HA - .34).getPoints()));
    add(g, new THREE.Mesh(new THREE.ShapeGeometry(rim), new THREE.MeshPhysicalMaterial({ color: 0x9fa2a2, roughness: .2, clearcoat: .6 })), lc[0], lc[1], mm(GZ + .08)); }   // the glass's polished edge

  /* ---------- printing (conformed to the dome) ---------- */
  const printAt = (cx, cy, w, h, draw) => add(g, conform(printPlane(mm(w), mm(h), draw), (px, py) => mm(dome(cx + px * 1000, cy + py * 1000))), mm(cx), mm(cy), 0);
  printAt(0, 37.8, 50, 6, (c, P) => {                                                         // CHAMBERLAIN in its own letters: squared, soft corners, one even stroke, the E three bars
    const H0 = 27.5, L = { C: [27, p => p('M27 0H7Q0 0 0 7V20.5Q0 27.5 7 27.5H27')], H: [27, p => p('M0 0V27.5M27 0V27.5M0 13.7H27')], A: [27, p => p('M0 27.5V7Q0 0 7 0H20Q27 0 27 7V27.5M0 17.5H27')],
      M: [33, p => p('M0 27.5V7Q0 0 7 0H26Q33 0 33 7V27.5M16.5 0V27.5')], B: [26, p => p('M0 0H18.5Q24.5 0 24.5 6.8Q24.5 13.7 18.5 13.7H0M18.5 13.7Q26 13.7 26 20.6Q26 27.5 19 27.5H0V0')],
      E: [25, p => p('M-2.7 0H25M-2.7 13.7H25M-2.7 27.5H25')], R: [26, p => p('M0 27.5V0H19Q26 0 26 8.2Q26 16.4 19 16.4H0M15.5 16.4L26 27.5')], L: [23, p => p('M0 0V27.5H23')], I: [0, p => p('M0 0V27.5')], N: [27, p => p('M0 27.5V0L27 27.5V0')] };
    const word = [...'CHAMBERLAIN'], gap = 15, tot = word.reduce((a, k) => a + L[k][0] + gap, -gap), k = (436 - 5.5) / tot, [x0, y0] = P(0, 0);
    c.strokeStyle = '#7c7f80'; c.lineWidth = 6.2; c.lineJoin = 'round'; c.lineCap = 'butt'; let cx = x0 - (436 - 5.5) / 2;
    for (const ch of word) { c.save(); c.translate(cx, y0 - H0 / 2); const m = new Path2D(); L[ch][1](d => m.addPath(new Path2D(d), new DOMMatrix([k, 0, 0, 1, 0, 0]))); c.stroke(m);
      if ('HAMIRBLN'.includes(ch)) { c.fillStyle = '#7c7f80'; const ends = { H: [[0, 0], [0, 1], [27, 0], [27, 1]], A: [[0, 1], [27, 1]], M: [[0, 1], [16.5, 1], [33, 1]], I: [[0, 0], [0, 1]], R: [[0, 1]], B: [], L: [[0, 0]], N: [[0, 1], [27, 0]] }[ch]; for (const [ex, bot] of ends) c.fillRect(ex * k - 2.8, bot ? H0 - .1 : -2.8, 5.6, 2.9); }   // stems run the full letter height
      c.restore(); cx += (L[ch][0] + gap) * k; }
    c.fillStyle = '#7c7f80'; c.font = '400 6px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; const [rx, ry] = P(mm(22.7), mm(-1.35)); c.beginPath(); c.arc(rx, ry, 3.2, 0, Math.PI * 2); c.lineWidth = .7; c.stroke(); c.fillText('R', rx, ry + .3); });
  printAt(0, 25, 34, 14, (c, P) => {                                                          // vent slots: light dimples + dark through-holes, zig-zag
    const slot = (x, y, dark, h = 33) => { const [px, py] = P(mm(x), mm(y - 25)); const w = dark ? 11 : 13.4;
      if (dark) { c.fillStyle = '#1a1a1a'; c.beginPath(); c.roundRect(px - w / 2, py - h / 2, w, h, w / 2); c.fill(); c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.roundRect(px - w / 2 + 1, py + h / 2 - 5, w - 2, 4, 2); c.fill(); return; }
      const gr = c.createLinearGradient(px, py - h / 2, px, py + h / 2); gr.addColorStop(0, 'rgba(95,95,93,.9)'); gr.addColorStop(.45, 'rgba(165,165,163,.7)'); gr.addColorStop(1, 'rgba(225,225,223,.35)');
      c.fillStyle = gr; c.beginPath(); c.roundRect(px - w / 2, py - h / 2, w, h, w / 2); c.fill();
      c.strokeStyle = 'rgba(150,150,148,.55)'; c.lineWidth = 1.2; c.stroke(); };
    for (const [x, y] of [[12.1, 27.8], [3.95, 29.4]]) for (const s of [-1, 1]) { slot(s * x, y, false, 27.5); slot(s * x, y - 5.4, false, 35); }
    for (const x of [-8, 0, 8]) slot(x, x ? 26.2 : 26.8, true); });
  printAt(31.0, -.6, 24, 14, (c, P) => {                                                      // myQ connected
    c.fillStyle = '#858585'; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    let [x, y] = P(mm(-7.3), mm(.5)); c.font = '200 56px ' + FONT; c.fillText('my', x, y); const wmy = c.measureText('my').width;
    c.font = '700 60px ' + FONT; c.fillText('Q', x + wmy + 1, y); const wq = c.measureText('Q').width;
    c.font = '400 14px ' + FONT; c.fillText('®', x + wmy + wq + 1, y - 37);
    c.fillStyle = '#8c8c8c'; c.font = '500 23px ' + FONT; c.textAlign = 'center'; [x, y] = P(mm(-.5), mm(-4.3)); c.fillText('connected™', x, y); });

  /* ---------- three near-flush pill buttons ---------- */
  const icon = [
    (c, x, y) => { c.strokeRect(x - 9, y - 9, 18, 18); },
    (c, x, y) => { c.beginPath(); for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2, r = Math.cos(a * 8) > 0 ? 10.5 : 7.6; c.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); } c.closePath(); c.stroke(); },
    (c, x, y) => { c.strokeRect(x - 8, y - 24, 16, 16); c.strokeRect(x - 8, y + 8, 16, 16); }];   // raised in the white plastic, not printed: a soft shade with a light edge
  [-18.4, 0, 18.4].forEach((bx, i) => { const by = -31.4, bz = dome(bx, by);
    const bg = add(g, G(), mm(bx), mm(by), mm(bz));                      // follows the domed face: tilted to its local slope
    bg.rotation.x = Math.atan((dome(bx, by + .5) - dome(bx, by - .5)) / 1); bg.rotation.y = -Math.atan((dome(bx + .5, by) - dome(bx - .5, by)) / 1);
    { const sh = new THREE.Shape(rrPts(mm(5.3), mm(9.4), mm(2.3)).map(([a, b]) => new THREE.Vector2(a, b))), hp = new THREE.Path(rrPts(mm(4.94), mm(9.04), mm(2.12)).map(([a, b]) => new THREE.Vector2(a, b)));
      sh.holes.push(hp); add(bg, new THREE.Mesh(new THREE.ShapeGeometry(sh), outlineM), 0, 0, mm(.03)); }   // single crisp groove line
    const bm = add(bg, pillow(mm(4.94), mm(9.04), mm(2.12), mm(.24), mm(.22), mm(.12), btnM.clone()), 0, 0, mm(-.02)); bm.name = ['btnClose', 'btnLight', 'btnOpen'][i]; parts.buttons.push(bm);
    add(bg, conform(printPlane(mm(9.4), mm(18), (c, P) => { const [x, y] = P(0, 0); c.lineWidth = 2; c.strokeStyle = '#ffffff'; icon[i](c, x + .9, y + .9); c.strokeStyle = '#a2a2a0'; icon[i](c, x, y); }), () => mm(.36)), 0, 0, mm(-.02)).scale.set(.5, .5, 1); });

  /* ---------- power cord: ribbed boot out of the right side, white cord down the wall ---------- */
  { const prof = [[3.05, -1.0], [3.05, 1.0]]; for (let k = 0; k < 5; k++) { const y0 = 1.8 + k * 2.6; prof.push([2.95 - k * .1, y0], [3.3 - k * .1, y0 + .6], [3.3 - k * .1, y0 + 1.3], [2.95 - k * .1, y0 + 1.9]); }
    prof.push([2.3, 15.0], [1.9, 15.7], [1.6, 16.0], [0, 16.1]);
    const boot = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(mm(r), mm(y))), 48), cordM); boot.rotation.z = -Math.PI / 2; boot.castShadow = true;
    add(g, boot, mm(side(12)), mm(-1.5), mm(12));
    const sock = new THREE.Mesh(new THREE.RingGeometry(mm(3.05), mm(3.8), 48), new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    sock.rotation.y = Math.PI / 2 + Math.atan((side(12.5) - side(11.5)) / 1); add(g, sock, mm(side(12) + .06), mm(-1.5), mm(12));   // dark socket round the boot
    const curve = new THREE.CatmullRomCurve3([[64.8, -1.5, 21.8], [68.2, -3.5, 19], [70.7, -11, 12], [71.7, -25, 6], [71.8, -50, 3.6], [71.6, -80, 3.4]].map(([x, y, z]) => new THREE.Vector3(mm(x), mm(y), mm(z))));
    const cord = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, mm(1.5), 16, false), cordM); cord.castShadow = true; cord.scale.z = .55; add(g, cord);   // flat twin-lead
    if (new URLSearchParams(location.search).get('part') === 'nocord') { g.remove(cord); g.remove(boot); g.remove(sock); } }   // DEBUG
  g.userData.parts = parts;
  return g;
};
