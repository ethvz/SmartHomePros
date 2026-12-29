// Indoor Camera Pro: 106.7 x 66 x 66 mm, stands on a table (base bottom at y = 0, base centre / tilt hinge at x = z = 0, face +z).
// Built in millimetres inside a 0.001-scaled group (V2 renders). Black rounded-square base with a turntable and tilt knuckle, one
// closed stirrup loop of soft bar folded once (leaning back, then vertical behind the head) wrapping a mushroom hub on the head back;
// grey pillow-backed head with a flush gloss-black front.
export default H => {
  const { THREE, G, add } = H;
  const PI = Math.PI, DS = THREE.DoubleSide;
  const phys = (color, o) => new THREE.MeshPhysicalMaterial({ color, side: DS, ...o });

  /* ---------- helpers (mm) ---------- */
  const rrPts = (w, h, r, cy = 0, n = 10) => {
    r = Math.max(1e-4, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4)); const x = w / 2 - r, y = h / 2 - r, P = [];
    for (const [cx, cc, a0] of [[x, y, 0], [-x, y, PI / 2], [-x, -y, PI], [x, -y, 1.5 * PI]])
      for (let i = 0; i <= n; i++) { const a = a0 + i / n * PI / 2; P.push([cx + r * Math.cos(a), cy + cc + r * Math.sin(a)]); }
    return P;
  };
  const rrS = (w, h, r, cx = 0, cy = 0) => new THREE.Shape(rrPts(w, h, r, cy, 14).map(([x, y]) => new THREE.Vector2(x + cx, y)));
  const circ = (x, y, r) => { const p = new THREE.Path(); p.absarc(x, y, r, 0, 2 * PI, true); return p; };
  function shell(secs, mats, { front = true, back = true, skip = null } = {}) {
    secs = [...secs].sort((a, b) => a[0] - b[0]);
    const rings = secs.map(([z, w, h, r, cy]) => rrPts(w, h, r, cy || 0)), N = rings[0].length, pos = [], idx = [];
    rings.forEach((R, k) => R.forEach(([x, y]) => pos.push(x, y, secs[k][0])));
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < N; i++) { if (skip && skip(k, i)) continue; const a = k * N + i, b = k * N + (i + 1) % N, c = a + N, d = b + N; idx.push(a, b, c, b, d, c); }
    const nSide = idx.length;
    const cap = (k, flip) => { const R = rings[k], z = secs[k][0], c0 = pos.length / 3; let cx = 0, cy = 0;
      R.forEach(([x, y]) => { cx += x / N; cy += y / N; }); pos.push(cx, cy, z); R.forEach(([x, y]) => pos.push(x, y, z));
      for (let i = 0; i < N; i++) { const a = c0 + 1 + i, b = c0 + 1 + (i + 1) % N; flip ? idx.push(c0, b, a) : idx.push(c0, a, b); } };
    if (back) cap(0, true); if (front) cap(rings.length - 1, false);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    g.addGroup(0, nSide, 0); g.addGroup(nSide, idx.length - nSide, 1); g.computeVertexNormals();
    return new THREE.Mesh(g, Array.isArray(mats) ? mats : [mats, mats]);
  }
  const lathe = (pts, m, seg = 96) => { const x = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), seg), m); x.rotation.x = PI / 2; return x; };
  const tube = (r, z0, z1, m) => lathe([[r, z0], [r, z1]], m, 32);
  const disc = (r0, r1, m) => new THREE.Mesh(new THREE.RingGeometry(r0, r1, 64), m);
  const pp = (wmm, hmm, draw) => { const p = H.printPlane(wmm / 1000, hmm / 1000, (x, P) => draw(x, (a, b) => P(a / 1000, b / 1000))); p.scale.setScalar(1000); return p; };

  /* ---------- materials ---------- */
  const satin = phys(0x1a1a1b, { roughness: .4, specularIntensity: .8 });
  const foot = phys(0x5a5a5b, { roughness: .62 }), hubM = phys(0x4c4c4e, { roughness: .42, metalness: .3, specularIntensity: .8 });
  const pivot = phys(0x1c1c1d, { roughness: .42, specularIntensity: .8 });
  const grey = phys(0x58585a, { roughness: .42, metalness: .35, specularIntensity: .8 });
  const glass = phys(0x050506, { roughness: .07, clearcoat: 1, clearcoatRoughness: .02, specularIntensity: 1, envMapIntensity: .8 });   // same glass as the doorbell
  const discM = phys(0x2c2c2d, { roughness: .36, metalness: .5 });
  const barrel = phys(0x3a3a3b, { roughness: .45, metalness: .2 });
  const voidM = new THREE.MeshBasicMaterial({ color: 0x000000, side: DS });
  const btnM = phys(0x45464a, { roughness: .55, sheen: .3, sheenColor: 0x8a8c90 });
  const lensM = phys(0x150c22, { roughness: .02, metalness: .3, clearcoat: 1, clearcoatRoughness: 0, iridescence: .45, iridescenceIOR: 1.6, iridescenceThicknessRange: [300, 420], envMapIntensity: .8 });
  const ledM = new THREE.MeshStandardMaterial({ color: 0x9af25e, emissive: 0x9af25e, emissiveIntensity: .95, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });

  const out = G(), g = add(out, G()); g.scale.setScalar(.001);

  /* ---------- base: 65 x 65 R14 body on an inset 60 x 60 foot, turntable on top ---------- */
  const bs = add(g, G()); bs.rotation.x = -PI / 2;                       // loft z -> world y
  // foot (y 0..2): rim ring, inset panel with four T keyholes and two screws
  const rim = rrS(58, 58, 10.5); rim.holes.push(new THREE.Path(rrS(48.6, 48.6, 7.6).getPoints().reverse())); add(bs, H.ext(rim, 2.05, .3, foot));
  const KH = [[-3.5, 1], [3.5, 1], [3.5, -1], [1.25, -1], [1.25, -3], [-1.25, -3], [-1.25, -1], [-3.5, -1]];
  add(bs, H.rslab(49, 49, .2, 7.8, .05, voidM), 0, 0, 2.2);   // the dark channel round the panel
  const panel = rrS(46, 46, 6.4);
  for (const [kx, ky] of [[-12.5, -16.6], [12.5, -16.6], [-12.5, 16.6], [12.5, 16.6]]) { panel.holes.push(new THREE.Path(KH.map(([x, y]) => new THREE.Vector2(kx + x, ky + y * Math.sign(ky) + .5 * Math.sign(ky))).reverse()));
    add(bs, H.rslab(7.4, 4.4, .1, .3, .02, voidM), kx, ky + .5 * Math.sign(ky) - Math.sign(ky) * 1, 1.98); }
  add(bs, H.ext(panel, 1.55, .15, foot), 0, 0, .5);
  for (const y of [-11.2, -10.5, 10.5, 11.2]) add(bs, H.rslab(45.4, .16, .02, .05, .005, phys(0x2c2c2d, { roughness: .8 })), 0, y, .34);   // the two ledges across it
  for (const sy of [-18.4, 18.4]) { add(bs, disc(0, 1.9, phys(0x77787a, { roughness: .4, metalness: .4 })), 0, sy, .49).rotation.y = PI;
    add(bs, pp(4, 4, (x, P) => { x.strokeStyle = '#1a1a1a'; x.lineWidth = 4; x.beginPath(); x.moveTo(...P(-1.1, 0)); x.lineTo(...P(1.1, 0)); x.moveTo(...P(0, -1.1)); x.lineTo(...P(0, 1.1)); x.stroke(); }), 0, sy, .48).rotation.y = PI; }
  // the pebble edge, measured from the side render: height -> how far in from the widest outline
  const bS = [[1.9, 3.1], [2.2, 2.5], [2.7, 1.75], [3.3, 1.05], [4, .5], [5, .1], [6, 0], [7, .12], [8, .45], [9, 1], [10, 1.75], [10.8, 2.6], [11.4, 3.5], [11.8, 4.5], [12, 5.6], [12.05, 6.8]].map(([y, s]) => [y, 65 - 2 * s, 65 - 2 * s, 14 - .6 * s]);
  add(bs, shell(bS, satin));
  add(g, new THREE.Mesh(new THREE.LatheGeometry([[0, 12.1], [14.75, 12.1], [14.9, 12.06], [15, 11.95], [15, 11.6]].map(([r, y]) => new THREE.Vector2(r, y)), 96), satin));
  add(g, disc(15, 15.25, voidM), 0, 12.07, 0).rotation.x = -PI / 2;

  /* ---------- tilt hinge: two rounded cheeks with a grooved pivot, the loop's tongue turning between them ---------- */
  { const ck = d => { const s = new THREE.Shape(), a = 5.35 - d, b = 5.95 - d; s.moveTo(-b, 12); s.lineTo(b, 12); s.lineTo(a, 16.3); s.absarc(0, 16.3, a, 0, PI, false); s.lineTo(-b, 12); return s; };
    for (const sx of [-1, 1]) { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(ck(1.5), { depth: 1.35, bevelEnabled: true, bevelThickness: 1.5, bevelSize: 1.5, bevelSegments: 6, curveSegments: 32 }), satin); m.rotation.y = PI / 2; add(g, m, sx * 9.25 - .67, 0, 0);
      const c = add(g, disc(3.2, 3.42, voidM), sx * 11.44, 16.3, 0); c.rotation.y = sx * PI / 2; const e = add(g, disc(0, 3.2, pivot), sx * 11.43, 16.3, 0); e.rotation.y = sx * PI / 2; }
    const bar = add(g, H.cyl(4.75, 13.7, satin, 48), 0, 16.3, 0); bar.rotation.z = PI / 2;                       // the barrel between the cheeks
    const core = add(g, H.cyl(4.3, 15, voidM, 40), 0, 16.3, 0); core.rotation.z = PI / 2;
    for (const z of [-1, 1]) { add(g, H.rslab(13.7, 3, 2, .4, .3, satin), 0, 13, z * 3.6 - 1); add(g, H.rslab(9.6, .9, .2, .3, .05, voidM), 0, 13.6, z * 4.7 - .1); }
    const tg = add(g, G(), 0, 21.4, -.3); tg.rotation.x = -22 * PI / 180; add(tg, H.rslab(13.7, 8.4, 4.6, 1.6, 1.2, satin), 0, 0, -2.3); }

  /* ---------- the rod loop: one closed stirrup, folded once ---------- */
  const th = 28 * PI / 180, Rb = 27, y0 = 24.7, zV = -17.6, z0 = 1.95;
  const v1 = (-zV - z0 + Rb * (Math.cos(th) - 1)) / Math.sin(th), v2 = v1 + Rb * th;
  const Y1 = y0 + v1 * Math.cos(th), Z1 = -z0 - v1 * Math.sin(th), Y2 = Y1 + Rb * Math.sin(th), HC = 76, vc = v2 + (HC - Y2);
  const fold = v => { if (v <= v1) return [y0 + v * Math.cos(th), -z0 - v * Math.sin(th), th];
    if (v <= v2) { const f = th - (v - v1) / Rb; return [Y1 + Rb * (Math.sin(th) - Math.sin(f)), Z1 + Rb * (Math.cos(th) - Math.cos(f)), f]; }
    return [Y2 + (v - v2), zV, 0]; };
  const P2 = [], seg = (pts) => { for (const p of pts) if (!P2.length || Math.hypot(p[0] - P2[P2.length - 1][0], p[1] - P2[P2.length - 1][1]) > 1e-6) P2.push(p); };
  const line = (a, b, n) => { const r = []; for (let i = 0; i <= n; i++) r.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); return r; };
  const arc = (cx, cy, r, a0, a1, n) => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; };
  const LW = 14.35, CR = 6.6;
  seg(line([-LW + CR, 0], [LW - CR, 0], 30)); seg(arc(LW - CR, CR, CR, -PI / 2, 0, 12));
  seg(line([LW, CR], [LW, vc], 90)); seg(arc(0, vc, LW, 0, PI, 64));
  seg(line([-LW, vc], [-LW, CR], 90)); seg(arc(-LW + CR, CR, CR, PI, 1.5 * PI, 12));
  if (Math.hypot(P2[0][0] - P2[P2.length - 1][0], P2[0][1] - P2[P2.length - 1][1]) < 1e-6) P2.pop();
  const prof = rrPts(5.6, 5.6, 2.79, 0, 6), K = P2.length, NP = prof.length, pos = [], idx = [];
  for (let i = 0; i < K; i++) {
    const [u, v] = P2[i], a = P2[(i + K - 1) % K], b = P2[(i + 1) % K];
    let tu = b[0] - a[0], tv = b[1] - a[1]; const tl = Math.hypot(tu, tv); tu /= tl; tv /= tl;
    const mu = tv, mv = -tu;                                             // in-plane normal
    const [Y, Z, f] = fold(v), ev = [0, Math.cos(f), -Math.sin(f)], N3 = [0, Math.sin(f), Math.cos(f)];
    const M3 = [mu, mv * ev[1], mv * ev[2]];
    for (const [p, q] of prof) pos.push(u + p * M3[0] + q * N3[0], Y + p * M3[1] + q * N3[1], Z + p * M3[2] + q * N3[2]);
  }
  for (let i = 0; i < K; i++) for (let j = 0; j < NP; j++) { const a = i * NP + j, b = i * NP + (j + 1) % NP, c = ((i + 1) % K) * NP + j, d = ((i + 1) % K) * NP + (j + 1) % NP; idx.push(a, c, b, b, c, d); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setIndex(idx); rg.computeVertexNormals();
  add(g, new THREE.Mesh(rg, satin));

  /* ---------- head ---------- */
  const hd = add(g, G(), 0, HC, 0), ZF = 23.8;
  // the head's side profile, measured from the side render: depth behind the face -> how far in from the widest outline
  const HD = [[1.95, 0], [4, .03], [7, .12], [10, .27], [14, .46], [16, .6], [18, .8], [20, 1.05], [22, 1.42], [24, 1.88], [26, 2.42], [28, 3.05], [30, 3.9], [31, 4.42], [32, 5.05], [33, 5.8], [34, 6.7], [35, 7.85], [36, 9.35], [36.8, 11], [37.4, 13], [37.8, 15.4], [38, 18.5]];
  const inB = z => { const d = ZF - z; let i = 1; while (i < HD.length - 1 && HD[i][0] < d) i++; const a = HD[i - 1], b = HD[i]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (d - a[0]) / (b[0] - a[0]))); };
  const gS = HD.map(([d, s]) => [ZF - d, 60 - 2 * s, 60 - 2 * s, 12 - .18 * s, 0]), ZC = 9.8;
  add(hd, shell(gS, grey, { front: false }));
  { const S = new THREE.Shape([[-18, ZC], [18, ZC], [18, 22.5], [-18, 22.5]].map(([x, z]) => new THREE.Vector2(x, z)));
    [8, 9, 10, 11, 10, 9, 8].forEach((n, r) => { for (let i = 0; i < n; i++) S.holes.push(circ((i - (n - 1) / 2) * 2.5, 15.25 + (r - 3) * 2.165, .65)); });
    const toB = (geo, dy) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), -30 + inB(p.getY(i)) + dy, p.getY(i)); geo.computeVertexNormals(); return geo; };
    for (const h of S.holes) { const [q] = h.getPoints(1), cx = q.x - .65, cz = q.y; const o = new THREE.Shape(); o.absarc(cx, cz, .65, 0, 2 * PI, false); add(hd, new THREE.Mesh(toB(new THREE.ShapeGeometry(o, 6), -.02), voidM)); } }
  const cS = [];                                                          // the black front rolls in 2 mm over its last 2 mm
  for (let i = 0; i <= 12; i++) { const t = i / 12, s = 1.3 * (1 - Math.cos(t * PI / 2)), d = 1.9 * (1 - Math.sin(t * PI / 2)); cS.push([ZF - d, 60 - 2 * s, 60 - 2 * s, 12 - s]); }
  add(hd, shell(cS, glass, { front: false, back: false }));   // (open at the back: a closed one cut a glossy wall through the lens dish)
  add(hd, shell([[21.5, 59.8, 59.8, 11.9], [22.1, 59.8, 59.8, 11.9]], voidM, { front: false, back: false }));   // fills the hairline seam
  const face = rrS(57.4, 57.4, 10.7); face.holes.push(circ(0, 0, 16.12), circ(-21.4, 0, .7), circ(21.4, 0, .7));
  add(hd, new THREE.Mesh(new THREE.ShapeGeometry(face, 48), glass), 0, 0, ZF);
  // lens surround: a satin dish sinking 3.2 mm to a flat raised collar round the glass
  add(hd, lathe([[16.13, -.6], [16.13, 0], [16.0, .02], [15.75, -.06], [15.55, -.2]], discM), 0, 0, ZF);
  add(hd, lathe([[15.55, -.2], [12, -1.35], [9.6, -2.3], [8.2, -3]], discM), 0, 0, ZF);
  add(hd, lathe([[8.2, -3], [8.05, -3.02], [8.02, -2.6]], voidM), 0, 0, ZF);
  for (const q of [[[8, -3], [8, -1.35]], [[8, -1.35], [7.8, -1.15]], [[7.8, -1.15], [5.1, -1.15]], [[5.1, -1.15], [5, -1.25]]]) add(hd, lathe(q, barrel), 0, 0, ZF);
  add(hd, tube(5, -3.2, -1.25, voidM), 0, 0, ZF);
  add(hd, disc(0, 4.6, voidM), 0, 0, ZF - 3.1);
  add(hd, H.dome(4.4, 1.5, lensM), 0, 0, ZF - 3);
  for (const [r, z] of [[1.5, -1.52], [2.7, -1.78], [3.7, -2.2]]) add(hd, H.torus(r, .05, phys(0x34343a, { roughness: .05, clearcoat: 1 })), 0, 0, ZF + z);
  { const d = add(hd, disc(0, .85, voidM), 0, -11.6, ZF - 1.44); d.rotation.x = .34; }
  for (const x of [-21.4, 21.4]) { add(hd, tube(.7, ZF - .8, ZF, voidM), x, 0, 0); add(hd, disc(0, .7, voidM), x, 0, ZF - .8); }
  add(hd, new THREE.Mesh(new THREE.CircleGeometry(1, 32), ledM), 0, 21.6, ZF + .01);
  add(hd, H.decal(H.DEC.logo, 23.5, 5.9, { color: 0xcfd0d2, r: .4 }), 0, -21.5, ZF + .01);
  // top button: raised stadium with a hairline gap
  // top button: flush 12 x 6.5 stadium with a crisp 0.3 mm groove
  const tg = add(hd, pp(14, 8.5, (x, P) => { const [a, b] = P(-6, 3.25), [c, d] = P(6, -3.25); x.strokeStyle = '#0c0c0d'; x.lineWidth = 2.5;
    x.beginPath(); x.roundRect(a, b, c - a, d - b, 32.5); x.stroke(); }), 0, 29.8, 9.5);
  tg.rotation.x = -PI / 2;
  // speaker grille (hex holes) and microSD flap on the bottom
  // the port cover: a stadium with a finger tab at the back and a pry notch at the front, the head's own colour inside a fine groove
  const sd = add(hd, pp(17, 11, (x, P) => { const q = (X, Y) => P(X, Y), path = () => { x.beginPath(); const [cx, cy] = q(-4.4, 0), [cx2] = q(4.4, 0), [, ty] = q(0, 2.9), R = cy - ty, [bx] = q(-2.6, 0), [bx2] = q(2.6, 0), [, by] = q(0, -4.3);
      x.moveTo(cx, cy - R); x.lineTo(cx2, cy - R); x.arc(cx2, cy, R, -PI / 2, PI / 2); x.lineTo(bx2, cy + R); x.lineTo(bx2, by - 8); x.quadraticCurveTo(bx2, by, bx2 - 8, by); x.lineTo(bx + 8, by); x.quadraticCurveTo(bx, by, bx, by - 8); x.lineTo(bx, cy + R); x.lineTo(cx, cy + R); x.arc(cx, cy, R, PI / 2, 1.5 * PI); x.closePath(); };
    { const [e, f] = q(-2.4, 3.9), [h, k] = q(2.4, 2.2); x.fillStyle = '#050505'; x.beginPath(); x.roundRect(e, f, h - e, k - f, 7); x.fill(); }
    path(); x.fillStyle = '#38383a'; x.fill(); x.strokeStyle = '#0a0a0b'; x.lineWidth = 3; x.stroke(); }), 0, -30 + inB(1) - .03, 1);
  sd.rotation.x = PI / 2;

  /* ---------- back hub: mushroom pivot holding the loop arch ---------- */
  // fat rounded donut: smooth deep funnel to the socket, full roll round the rim, neck inside the loop arch
  const hb = [[0, -19.4], [4.25, -19.4], [4.5, -20.6], [5.4, -22.2], [6.8, -23.4], [8.6, -24.05], [10.2, -24.2], [11.2, -24.2]];
  hb.push([13.1, -24.2]); for (let i = 1; i <= 8; i++) { const t = -PI / 2 + i / 8 * PI / 2; hb.push([13.1 + 1 * Math.cos(t), -23.2 + Math.sin(t)]); }
  hb.push([14.1, -21.4], [13.7, -20.9], [11.2, -20.8], [11.2, -11.5]);
  add(hd, lathe(hb, hubM));
  add(hd, H.rslab(5, 3.5, .4, .8, .1, voidM), 0, 0, -19.35);

  g.traverse(o => { if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = false; } });
  return out;
};
