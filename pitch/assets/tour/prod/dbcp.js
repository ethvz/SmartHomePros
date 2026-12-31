// Doorbell Camera Pro (Gen 2): 132 x 43 x 35 mm, wall-mounted (back on the wall at z = 0, face toward +z, centred).
// Built in millimetres inside a 0.001-scaled group. The outline at every depth is measured from the official renders (side view
// angle 6, bottom view angle 7, back view angle 5): INS below. The glass turns over within 1.3 mm, then widens on a gentle taper; the white
// body narrows in one long curve that the back plate carries on into the wall. Check it with tools/house/match/match.py.
export default H => {
  const { THREE, G, add } = H;
  const PI = Math.PI, DS = THREE.DoubleSide;
  const phys = (color, o) => new THREE.MeshPhysicalMaterial({ color, side: DS, ...o });

  /* ---------- helpers (mm) ---------- */
  // rounded-rect ring of points, CCW seen from +z, same count for every size so sections can be lofted
  // r may be [top, bottom] corner radii
  const rrPts = (w, h, r, cy = 0, n = 16) => {
    const cl = v => Math.max(1e-4, Math.min(v, w / 2 - 1e-4, h / 2 - 1e-4)), [rt, rb] = Array.isArray(r) ? r.map(cl) : [cl(r), cl(r)], P = [];
    for (const [sx, sy, a0, rr] of [[1, 1, 0, rt], [-1, 1, PI / 2, rt], [-1, -1, PI, rb], [1, -1, 1.5 * PI, rb]])
      for (let i = 0; i <= n; i++) { const a = a0 + i / n * PI / 2; P.push([sx * (w / 2 - rr) + rr * Math.cos(a), cy + sy * (h / 2 - rr) + rr * Math.sin(a)]); }
    return P;
  };
  const sub = (r, s) => Array.isArray(r) ? r.map(v => v - s) : r - s;
  const rrS = (w, h, r, cx = 0, cy = 0) => new THREE.Shape(rrPts(w, h, r, cy, 14).map(([x, y]) => new THREE.Vector2(x + cx, y)));
  const circ = (x, y, r) => { const p = new THREE.Path(); p.absarc(x, y, r, 0, 2 * PI, true); return p; };
  // loft through rounded-rect sections [z, w, h, r, cy]; flat caps on the ends asked for. groups: 0 = sides, 1 = caps
  function shell(secs, mats, { front = true, back = true, flat = false, on = [0, 0] } = {}) {   // on: the first / last section is only there so the shading runs on past a seam; it is not drawn
    secs = [...secs].sort((a, b) => a[0] - b[0]);
    const rings = secs.map(([z, w, h, r, cy]) => rrPts(w, h, r, cy || 0)), N = rings[0].length, pos = [], idx = [];
    rings.forEach((R, k) => R.forEach(([x, y]) => pos.push(x, y, secs[k][0])));
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < N; i++) { const a = k * N + i, b = k * N + (i + 1) % N, c = a + N, d = b + N; idx.push(a, b, c, b, d, c); }
    const nSide = idx.length;
    const cap = (k, flip) => { const R = rings[k], z = secs[k][0], c0 = pos.length / 3; let cx = 0, cy = 0;
      R.forEach(([x, y]) => { cx += x / N; cy += y / N; }); pos.push(cx, cy, z); R.forEach(([x, y]) => pos.push(x, y, z));
      for (let i = 0; i < N; i++) { const a = c0 + 1 + i, b = c0 + 1 + (i + 1) % N; flip ? idx.push(c0, b, a) : idx.push(c0, a, b); } };
    if (back) cap(0, true); if (front) cap(rings.length - 1, false);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    { const a = on[0] * N * 6, b = on[1] * N * 6; g.addGroup(a, nSide - a - b, 0); } g.addGroup(nSide, idx.length - nSide, 1); g.computeVertexNormals();
    if (flat) { const q = g.attributes.normal; for (let i = 0; i < N; i++) q.setXYZ((rings.length - 1) * N + i, 0, 0, 1); }   // runs on into the flat face without a crease
    return new THREE.Mesh(g, Array.isArray(mats) ? mats : [mats, mats]);
  }
  // lathe round +z: pts [[r, z], ...]
  const lathe = (pts, m, seg = 96) => { const x = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), seg), m); x.rotation.x = PI / 2; return x; };
  const tube = (r, z0, z1, m) => lathe([[r, z0], [r, z1]], m, 48);
  const disc = (r0, r1, m) => new THREE.Mesh(new THREE.RingGeometry(r0, r1, 64), m);
  const pp = (wmm, hmm, draw) => { const p = H.printPlane(wmm / 1000, hmm / 1000, (x, P) => draw(x, (a, b) => P(a / 1000, b / 1000))); p.scale.setScalar(1000); return p; };

  /* ---------- materials ---------- */
  const glass = phys(0x070708, { roughness: .06, specularIntensity: 1, ior: 1.52, envMapIntensity: .8 });
  const white = phys(0xf1f1f1, { roughness: .5 });
  const plate = phys(0xececec, { roughness: .55 });
  const plateL = H.splitMat(plate, plate, 'y', 28.4, .25, 0xa4a6a8);              // arch cap piece / bracket split on the sides
  const tabM = phys(0xf0f0f0, { roughness: .55 });
  const bezel = phys(0x454546, { roughness: .42 });           // satin black trim, not glass
  const smoke = phys(0x484849, { roughness: .55 });
  const voidM = new THREE.MeshBasicMaterial({ color: 0x000000, side: DS });
  const btn = phys(0x040404, { roughness: .2, envMapIntensity: .8 });
  const lip = phys(0x0a0a0a, { roughness: .3 });
  const ringMat = (c, k) => new THREE.MeshStandardMaterial({ color: 0x000000, roughness: .35, emissive: c, emissiveIntensity: k, envMapIntensity: .1, toneMapped: false, side: DS });
  const rgc = document.createElement('canvas'); rgc.width = 4; rgc.height = 128; const rgx = rgc.getContext('2d'), rgg = rgx.createLinearGradient(0, 128, 0, 0);
  for (const [u, c] of [[0, '#ffd08a'], [.1, '#ffb868'], [.2, '#ff7a40'], [.34, '#ff6a32'], [.74, '#ff5f28'], [.9, '#fb3208'], [1, '#c81000']]) rgg.addColorStop(u, c);   // measured across the ring, inside to outside
  rgx.fillStyle = rgg; rgx.fillRect(0, 0, 4, 128); const rgt = new THREE.CanvasTexture(rgc); rgt.colorSpace = THREE.SRGBColorSpace;
  const ringM = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: .35, emissive: 0xffffff, emissiveMap: rgt, emissiveIntensity: 1, envMapIntensity: .1, toneMapped: false, side: DS });
  // the diffuser is a half round tube of light: peach where it faces you, deep red where the light runs through more of it
  ringM.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRr, vRn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRr = normalMatrix * normalize(vec3(position.x, 0., position.z)); vRn = normalMatrix * vec3(0., 1., 0.);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRr, vRn;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    if (totalEmissiveRadiance.r > totalEmissiveRadiance.b * 1.6) { vec3 V = normalize(vViewPosition); float vz = dot(normalize(vRn), V), vr = dot(normalize(vRr), V), sf = (vEmissiveMapUv.y * 2. - 1.) * .8, t2 = max(0., 1. - vz * vz);
      float red = smoothstep(.06, .5, vr * vr * 1.1 - vr * sf * .7), pe = smoothstep(0., .4, t2) * (1. - vr * vr / max(t2, .02)) * (1. - .5 * abs(sf));
      vec3 c = mix(totalEmissiveRadiance, vec3(1., .33, .1), .8 * pe); totalEmissiveRadiance = mix(c, vec3(.56, .004, .008), red); }`); };
  const ringWall = ringMat(0xd8300c, .8), btnRim = phys(0x050505, { roughness: .3, envMapIntensity: .2 });
  const lensM = phys(0x05040a, { roughness: .02, metalness: .2, clearcoat: 1, clearcoatRoughness: 0, iridescence: .25, iridescenceIOR: 1.6, iridescenceThicknessRange: [250, 400], envMapIntensity: .5 });
  const glint = phys(0x2e2e34, { roughness: .05, clearcoat: 1, metalness: .3 });

  const out = G(), g = add(out, G()); g.scale.setScalar(.001);

  /* ---------- the measured outline: depth behind the glass -> how far in from the widest outline [sides, top and bottom] ---------- */
  const ZF = 35, W = 43, HH = 132, R0 = 12.7;
  const INS = [[0, 4.9, 4.8], [.05, 4.35, 4.25], [.14, 3.8, 3.7], [.27, 3.2, 3.1], [.43, 2.65, 2.6], [.6, 2.15, 2.1], [.8, 1.66, 1.62], [1, 1.29, 1.25], [1.25, 1.03, .98], [1.6, .84, .78], [2, .71, .65], [3, .51, .45], [4, .34, .27], [5.5, .13, .1], [7.5, 0, 0],
    [10, .05, .02], [14, .2, .35], [18, .45, .87], [22, .88, 1.57], [25, 1.43, 2.26], [27.1, 2.0, 2.82], [28, 2.29, 3.13], [29, 2.7, 3.57], [30, 3.12, 4.0], [31, 3.68, 4.6], [32, 4.35, 5.25], [32.6, 4.9, 5.8], [33.1, 5.45, 6.35], [33.5, 6.0, 6.85], [33.8, 6.6, 7.4], [33.95, 7.1, 7.9], [34, 7.7, 8.5]];
  // a smooth curve through the measured points (monotone cubic), so the black front rolls away without a crease or a second highlight
  const TG = [1, 2].map(c => { const n = INS.length, D = [], M = []; for (let i = 0; i < n - 1; i++) D.push((INS[i + 1][c] - INS[i][c]) / (INS[i + 1][0] - INS[i][0]));
    for (let i = 0; i < n; i++) { const a = D[i - 1], b = D[i]; M.push(a === undefined ? b : b === undefined ? a : a * b <= 0 ? 0 : 2 * a * b / (a + b)); } return M; });
  const insAt = d => { let i = 1; while (i < INS.length - 1 && INS[i][0] < d) i++; const a = INS[i - 1], b = INS[i], h = b[0] - a[0], t = Math.max(0, Math.min(1, (d - a[0]) / h)), t2 = t * t, t3 = t2 * t;
    return [1, 2].map(c => (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * h * TG[c - 1][i - 1] + (3 * t2 - 2 * t3) * b[c] + (t3 - t2) * h * TG[c - 1][i]); };
  const sec = d => { const [sx, sy] = insAt(d); const t = Math.max(0, Math.min(1, (d - 13) / 20)), w = W - 2 * sx, r0 = R0 - .9 * sx; return [ZF - d, w, HH - 2 * sy, r0 + (w / 2 - .4 - r0) * t * t * (3 - 2 * t), 0]; };   // the back closes in a full arch
  const DD = INS.flatMap((q, i) => i && q[0] > .5 ? [(INS[i - 1][0] + q[0]) / 2, q[0]] : [q[0]]);
  const secs = (d0, d1) => [d0, ...DD.filter(d => d > d0 + 1e-4 && d < d1 - .01), d1].map(sec);

  /* ---------- black glass front: 7.4 mm deep ---------- */
  add(g, shell([...secs(0, 7.4), sec(8.4)], glass, { front: false, back: false, flat: true, on: [1, 0] }));
  const LY = 45.1, BY = -45, F0 = sec(0);
  // flat glass face with real openings: lens, two mic holes, light ring
  const face = new THREE.Shape(rrPts(F0[1], F0[2], F0[3], 0, 16).map(([x, y]) => new THREE.Vector2(x, y)));
  face.holes.push(circ(0, LY, 9.0), circ(-6.2, 20.1, .95), circ(6.2, 20.1, .95), circ(0, BY, 15.35));
  add(g, new THREE.Mesh(new THREE.ShapeGeometry(face, 48), glass), 0, 0, ZF);

  /* ---------- white body: from the glass back to the plate ---------- */
  const zb0 = ZF - 27, zb1 = ZF - 7.6;
  const bodyAt = z => { const q = sec(ZF - z); return { w: q[1], top: q[2] / 2, bot: -q[2] / 2, r: q[3] }; };
  const bS = []; for (let i = 0; i <= 16; i++) bS.push(sec(ZF - zb1 + (zb1 - zb0) * i / 16)); bS.reverse();
  add(g, shell([sec(28), ...bS, sec(6.6)], white, { front: false, back: false, on: [1, 1] }));
  // speaker slots and the release notch: dark recesses laid on the curved bottom, each with its shaded upper lip
  { const stad = (zc, len, wd) => { const p = new THREE.Shape(); p.absarc(len / 2 - wd / 2, zc, wd / 2, -PI / 2, PI / 2, false); p.absarc(-len / 2 + wd / 2, zc, wd / 2, PI / 2, 1.5 * PI, false); return p; };
    const toBot = (geo, dy) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getY(i); p.setXYZ(i, x, bodyAt(z).bot + dy, z); } geo.computeVertexNormals(); return geo; };
    const slotM = phys(0xffffff, { roughness: .75, vertexColors: true }),
      shade = (g, z0, z1, a, b) => { const q = g.attributes.position, c = []; for (let i = 0; i < q.count; i++) { const v = a + (b - a) * (q.getZ(i) - z0) / (z1 - z0); c.push(v, v, v); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
    for (const zc of [22.6, 19.8, 17.1]) { add(g, new THREE.Mesh(shade(toBot(new THREE.ShapeGeometry(stad(zc, 19.5, 1.3), 16), -.03), zc - .65, zc + .65, .012, .34), slotM));   // the near wall of the slot catches light, the far edge falls into the dark
      add(g, new THREE.Mesh(toBot(new THREE.ShapeGeometry(stad(zc - .42, 18.9, .34), 12), -.045), voidM)); }
    const notch = zz => new THREE.Shape(rrPts(6.6, zz, .3, 27.0).map(([x, y]) => new THREE.Vector2(x, y)));
    add(g, new THREE.Mesh(toBot(new THREE.ShapeGeometry(notch(1.3), 4), -.04), voidM)); }
  // dark cores fill the hairline seams so they read as fine dark lines
  const core = (z, m, i, hw = .3) => { add(g, shell([-hw, -hw / 3, hw / 3, hw].map(k => { const q = sec(ZF - z - k); return [z + k, q[1] - 2 * i, q[2] - 2 * i, q[3] - i]; }), m, { front: false, back: false })); };
  core(ZF - 7.5, voidM, .12); core(ZF - 27.09, phys(0x7c7e80, { roughness: .7 }), -.03, .1);

  /* ---------- back plate: carries the curve on into the wall ---------- */
  const ZB = ZF - 34, DB = sec(34);
  add(g, shell([sec(26.2), ...secs(27.17, 34)], [plateL, plate], { front: false, back: false, on: [0, 1] }));
  { const f = new THREE.Shape(rrPts(DB[1], DB[2], DB[3]).map(([x, y]) => new THREE.Vector2(x, y))); f.holes.push(new THREE.Path(rrPts(18.1, 18.4, 6.1, -2.75).reverse().map(([x, y]) => new THREE.Vector2(x, y))));
    const m = add(g, new THREE.Mesh(new THREE.ShapeGeometry(f), plate), 0, 0, ZB), q = m.geometry.attributes.normal; for (let i = 0; i < q.count; i++) q.setZ(i, -1); const ix = m.geometry.index; for (let i = 0; i < ix.count; i += 3) { const u = ix.getX(i); ix.setX(i, ix.getX(i + 2)); ix.setX(i + 2, u); } }   // (turned round for real: seen from behind it was lit as if it faced the front, a grey slab)   // back face, open where the terminals sit in their recess
  // back face: arch cap outline, pads, wire boss
  // arch cap outline: a fine groove line laid on the real plate surface (back face and over the top roll), meeting the y 29 split
  { const inside = (x, y, d) => { const [, w, h, r] = sec(d), dx = Math.max(0, Math.abs(x) - (w / 2 - r)), dy = Math.max(0, Math.abs(y) - (h / 2 - r)); return Math.hypot(dx, dy) <= r; };
    const zOn = (x, y) => { if (inside(x, y, 34)) return ZB; let lo = 27.2, hi = 34; for (let it = 0; it < 24; it++) { const d = (lo + hi) / 2; inside(x, y, d) ? lo = d : hi = d; } return ZF - lo; };
    const pts = [], push = (x, y) => pts.push(new THREE.Vector3(x, y, zOn(x, y) - .02));
    const xe = DB[1] / 2;
    const X = 12.45, Y = 28.2, C = 45.85, q = 1.1, half = [];
    for (let i = 0; i <= 6; i++) half.push([xe + (X + q - xe) * i / 6, Y]);
    for (let i = 1; i <= 5; i++) { const t = i / 5 * PI / 2; half.push([X + q - q * Math.sin(t), Y + q - q * Math.cos(t)]); }
    for (let i = 1; i <= 10; i++) half.push([X, Y + q + (C - Y - q) * i / 10]);
    for (let i = 1; i <= 20; i++) { const t = i / 20 * PI / 2; half.push([X * Math.cos(t), C + X * Math.sin(t)]); }
    half.forEach(([x, y]) => push(-x, y)); half.slice(0, -1).reverse().forEach(([x, y]) => push(x, y));
    add(g, new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', .1), 260, .075, 6, false), phys(0x1d1d1e, { roughness: .8 }))); }
  // wall pads stand 1 mm proud of the back face: small boss round the wire hole, slotted lower pad
  // the two pads touch the wall: a wide soft skirt (2 mm) up to a flat top. The terminals sit the other way, in a soft-edged recess.
  const plateV = phys(0xececec, { roughness: .55, vertexColors: true });      // the soft shadow a raised pad holds round its foot
  const swell = (w, h, r, y, e0, z1) => { const Q = []; for (let i = 0; i <= 12; i++) { const t = i / 12, k = t * t * (3 - 2 * t); Q.push([ZB + (z1 - ZB) * k, w + 2 * e0 * (1 - t), h + 2 * e0 * (1 - t), r + e0 * (1 - t), y]); } const m = shell(Q, plateV, { front: false, back: false }), N = m.geometry.attributes.position.count / 13, c = []; for (let k = 0; k < 13; k++) for (let i = 0; i < N; i++) { const t = (z1 > ZB ? 12 - k : k) / 12, v = 1 - .16 * Math.sin(PI * Math.pow(t, .7)); c.push(v, v, v); }
    m.geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return m; };
  const pad = (w, h, r, y, hw, hh, floor, dp = .45) => { add(g, swell(w, h, r, y, 2, .08)); const p = rrS(w + .1, h + .1, r, 0, y); p.holes.push(new THREE.Path(rrS(hw, hh, Math.min(hw, hh) / 2, 0, y).getPoints().reverse()));
    add(g, H.ext(p, .9, .12, plate), 0, 0, .02); add(g, H.rslab(hw + .3, hh + .3, .3, Math.min(hw, hh) / 2, .05, floor), 0, y, dp); };
  pad(11.6, 10.2, 5, 35.95, 6.6, 4.2, phys(0x0b0b0b, { roughness: .9 }), .8); pad(9.2, 21.2, 4.55, -36.8, 4.4, 14.5, phys(0xc9caca, { roughness: .7 }), .85);
  add(g, swell(13, 13.3, 3.6, -2.75, 2.7, ZB + 1.1)); add(g, H.rslab(13.3, 13.6, .3, 3.6, .05, plate), 0, -2.75, ZB + 1.1);
  add(g, H.ext(rrS(12.75, 7.1, 3.5, 0, -2.75), .5, .15, plate), 0, 0, ZB + .75);
  for (const x of [-2.88, 2.88]) { add(g, disc(.25, 1.55, phys(0xb8b8b9, { roughness: .45 })), x, -2.75, ZB + .74).rotation.y = PI; add(g, disc(0, .25, voidM), x, -2.75, ZB + .73).rotation.y = PI; }

  /* ---------- bottom face: notch, speaker slots, security-screw tab ---------- */
  // security-screw tab: stands .75 mm proud of the curved bottom and leans with it (side view)
  { const t = add(g, G(), 0, -64.25, ZF - 25.9); t.rotation.x = .275;
    const tab = H.ext(rrS(10.6, 9.7, 2.4), 3, .45, tabM); tab.rotation.x = PI / 2; add(t, tab, 0, 3, 0);
    { const P = rrPts(10.85, 9.95, 2.5).filter(q => q[1] < -.7).map(([x, y]) => new THREE.Vector2(x, y)), c = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(P), { depth: 2, bevelEnabled: false }), phys(0x8c8d8f, { roughness: .8 })); c.rotation.x = PI / 2; add(t, c, 0, 2.95, 0); }   // the seam runs round the back of the tab
    const hole = pp(4.4, 4.4, (x, P) => { const [cx, cy] = P(0, 0), [ex] = P(1.95, 0); const R = ex - cx; for (const [k, a, b] of [[1, '#8a8a8a', '#2c2c2c'], [.8, '#454545', '#0c0c0c'], [.56, '#050505', '#000']]) { const q = x.createLinearGradient(0, cy + R * k, 0, cy - R * k); q.addColorStop(0, a); q.addColorStop(1, b); x.fillStyle = q; x.beginPath(); x.arc(cx, cy, R * k, 0, 2 * PI); x.fill(); } }); hole.rotation.x = PI / 2; hole.name = 'screw'; add(t, hole, 0, -.04, 0); }

  /* ---------- lens: proud bezel, smoky window, recessed barrel and element ---------- */
  const L = add(g, G(), 0, LY, ZF);
  const hard = (P, m) => { for (let i = 1; i < P.length; i++) add(L, lathe([P[i - 1], P[i]], m)); };                   // every edge crisp: each face keeps its own shading
  hard([[8.45, .2], [8.45, .82], [8.51, .88], [9.66, .88], [9.85, .69], [9.85, -.6]], bezel); add(L, disc(9.8, 10.06, voidM), 0, 0, .012);      // flat outer ring with a crisp chamfer
  add(L, disc(7.9, 8.5, voidM), 0, 0, .22);                                                                           // black groove
  hard([[4.02, .3], [4.02, .75], [4.07, .8], [8, .8], [8.05, .75], [8.05, .2]], smoke);                      // satin plate, square edges
  add(L, tube(4.03, -1.4, .72, voidM)); add(L, disc(0, 4.05, voidM), 0, 0, -1.2);                                      // black opening
  add(L, H.dome(2.45, 1.0, lensM), 0, 0, -.95); for (const [q, w, z] of [[2.62, .06, -.92], [1.75, .04, -.47], [.95, .035, -.1]]) add(L, H.torus(q, w, glint), 0, 0, z);   // the element and its fine rings, deep in the well
  { const c = add(L, H.dome(3.95, .75, phys(0x000000, { roughness: .02, transparent: true, opacity: .16, depthWrite: false, envMapIntensity: .55 })), 0, 0, .55); c.renderOrder = 2; }   // clear cover, a touch proud of the plate
  add(L, disc(4.0, 9.0, voidM), 0, 0, -.65);

  /* ---------- mic / light-sensor holes (recessed) ---------- */
  for (const x of [-6.2, 6.2]) { add(g, tube(.95, ZF - 1.5, ZF, voidM), x, 20.1, 0); add(g, disc(0, .95, voidM), x, 20.1, ZF - 1.5); }

  /* ---------- wordmark (flush print) ---------- */
  { let at = null; const tex = H.DEC.logo, p = pp(34, 8.5, (x, P) => { at = [x, P]; }), ok = () => tex.image && tex.image.width > 0 && (tex.image.complete ?? true);
    const print = () => { const L0 = tex.image, [x, P] = at, [x0, y0] = P(-17, 4.25), [x1, y1] = P(17, -4.25), k = (x1 - x0) / 34, t = document.createElement('canvas'); t.width = x.canvas.width; t.height = x.canvas.height; const c = t.getContext('2d');
      for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; c.drawImage(L0, x0 + Math.cos(a) * .075 * k, y0 + Math.sin(a) * .075 * k, x1 - x0, y1 - y0); }   // the printed mark is a heavier cut than the flat logo
      c.globalCompositeOperation = 'source-in'; c.fillStyle = '#dcdcdc'; c.fillRect(0, 0, t.width, t.height); x.drawImage(t, 0, 0); p.material.map.needsUpdate = true; };
    // the logo picture may still be loading (a slow device, two homes open): print it when it arrives. Drawing it early threw, and the whole doorbell fell back to the old model
    if (ok()) print(); else { const iv = setInterval(() => { if (ok()) { clearInterval(iv); print(); } }, 80); setTimeout(() => clearInterval(iv), 60000); }
    add(g, p, 0, -19.5, ZF + .01); }

  /* ---------- light ring (flush) + recessed doorbell button ---------- */
  const B = add(g, G(), 0, BY, ZF);
  { const rp = [[13.3, -.12], [13.4, -.03]]; for (let i = 0; i <= 7; i++) rp.push([13.55 + (15.3 - 13.55) * i / 7, -.01]); rp.push([15.42, -.04], [15.45, -.15], [15.45, -1.6]);
    add(B, lathe(rp, ringM)).userData.ring = true; }   // one band: bright inner edge grading to deep red-orange (demo.js: soft white at rest, red in Deter)
  add(B, tube(13.3, -.42, -.12, ringWall)).userData.ring = true;                                             // diffuser inner wall, lit
  add(B, lathe([[0, -2.17], [1.5, -2.15], [4, -1.99], [7, -1.6], [9.5, -1.1], [11.4, -.65], [12.6, -.4]], btn));   // dished button, flat at the pole
  add(B, lathe([[12.6, -.4], [13.05, -.39], [13.25, -.47], [13.3, -.67], [13.3, -2.8]], btnRim));   // button-black rim; only the vertical wall above is lit (review r5)
  add(B, disc(13.25, 15.5, voidM), 0, 0, -1.6);
  g.traverse(o => { if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = false; } });
  return out;
};
