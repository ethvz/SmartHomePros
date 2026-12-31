// fire: Vivint Smoke & CO Monitor (EC-FF345 alarm listener), 43.4 W x 76.2 H x 25.4 D mm (width from the photo, 0.57 of the height; spec sheet says 38.1). Back on the wall at z = 0, face toward +z.
// Built in millimetres inside a 0.001-scaled group. Outline = rectangle with crisp 45 deg corner chamfers (3 mm legs) through the full
// depth and a shallow 9 x 0.5 mm notch centred in the top edge (photo). The front is ONE smooth height-field surface: a long, even curve
// (side photo) that is fullest toward the bottom and leans back to the top edge, with a full round where it meets the sides. All white. There is no bar, rib or step on
// it: the bright bands in the front photo are only the studio lights mirrored in that curve (Ethan, 2026-12-29).
// A seam runs round the sides near the wall, seven small holes sit on the right side, one countersunk pinhole on the face.
export default H => {
  const { THREE, G, add, ext } = H;
  const outer = G(), g = G(); g.scale.setScalar(.001); outer.add(g);
  const W = 43.4, Ht = 76.2, X = W / 2, Y = Ht / 2, C = 3.0, NW = 4.5, ND = .5;
  const white = new THREE.MeshPhysicalMaterial({ color: 0xe9e9eb, roughness: .24, clearcoat: .85, clearcoatRoughness: .1, envMapIntensity: 1.45 });

  // outline polygon (CCW), with the top notch
  const CH = [[-X + C, -Y], [X - C, -Y], [X, -Y + C], [X, Y - C], [X - C, Y], [NW, Y], [NW, Y - ND], [-NW, Y - ND], [-NW, Y], [-X + C, Y], [-X, Y - C], [-X, -Y + C]];
  // the corner legs' own corners are eased (.7 mm either way), so the sides run round into each other
  const OP = CH.flatMap((p, i) => { if (Math.abs(p[0]) <= NW) return [p]; const a = CH[(i + 11) % 12], b = CH[(i + 1) % 12], at = (q, t) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + (q[0] - p[0]) * t / l, p[1] + (q[1] - p[1]) * t / l]; }, A = at(a, .7), B = at(b, .7);
    return [0, .25, .5, .75, 1].map(t => [0, 1].map(k => (1 - t) * (1 - t) * A[k] + 2 * t * (1 - t) * p[k] + t * t * B[k])); });
  const shape = () => new THREE.Shape(OP.map(p => new THREE.Vector2(p[0], p[1])));
  // nearest point on the outline and signed distance (+ inside)
  const near = (x, y) => { let best = 1e9, bx = 0, by = 0, inside = false;
    for (let i = 0, j = OP.length - 1; i < OP.length; j = i++) { const [x1, y1] = OP[j], [x2, y2] = OP[i];
      if ((y2 > y) !== (y1 > y) && x < (x1 - x2) * (y - y2) / (y1 - y2) + x2) inside = !inside;
      const dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy))), px = x1 + t * dx, py = y1 + t * dy, d = Math.hypot(x - px, y - py);
      if (d < best) { best = d; bx = px; by = py; } }
    return { d: inside ? best : -best, bx, by }; };

  const PH = Y - 27.8, ZF = 24.6;                         // pinhole 27.8 mm below the top; face plane
  const RW = 3.4, RD = 3.4;                                 // the front rolls into the sides on a quarter round that ends 3.4 mm in from each side (the straight light line down both long edges in the photos)
  const LEAN = 56, BACK = 4.4;                              // a subtle slope: the top edge is about 4 mm shallower than the bottom (Ethan, 2026-12-29: 8.6 was too steep)
    const hf = (x, y) => {                                  // height of the front surface (inside the outline)
    let z = ZF; const q = 1 - Math.min(1, Math.max(0, near(x, y).d) / RW), drop = RD * (1 - Math.sqrt(1 - q * q));
    const u = Math.max(0, 1 - (Y - y) / LEAN); z -= BACK * u * u;      // the curve: level from 56 mm down, easing back to the top edge
    z -= drop;
    return z; };

  // the sides: a back shell, a fine seam, then the body up to the front surface's skirt
  const ZB = 13.5, SEAM = 6.2;
  add(g, ext(shape(), SEAM, .4, white)); add(g, ext(shape(), ZB - SEAM - .3, .15, white), 0, 0, SEAM + .3);
  { const core = add(g, ext(shape(), 1, .05, new THREE.MeshStandardMaterial({ color: 0xb9b9bc, roughness: .8 })), 0, 0, SEAM - .4); core.scale.set(.988, .993, 1); }

  // pinhole mask (4 mm square round the hole)
  const mask = (() => { const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, N, N); x.fillStyle = '#000'; x.beginPath(); x.arc(N / 2, N / 2, 1.3 / 4 * N, 0, Math.PI * 2); x.fill();
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.repeat.set(1 / 4, 1 / 4); t.offset.set(2 / 4, (2 - PH) / 4); return t; })();
  const pm = white.clone(); pm.alphaMap = mask; pm.alphaTest = .5;

  // front height field: 0.1-0.8 mm grid; points outside the outline are pulled onto it, so the edge is exact
  // adaptive: fine only where the face has detail (the rolled edges and notch), coarse across the flat middle (iPad GPU budget)
  { const st = .2, pos = [], nor = [], uv = [], idx = [], e = .03;
    const axis = (lo, hi, step) => { const a = [lo]; while (a[a.length - 1] < hi) a.push(Math.min(hi, a[a.length - 1] + step(a[a.length - 1]))); return a; };
    const xs = axis(-X - st, X + st, x => { const ax = Math.abs(x); return ax > X - 1 ? .06 : ax > X - 5 ? .25 : Math.abs(ax - NW) < 1.2 ? .1 : ax > X - 9.8 ? .3 : .8; });
    const ys = axis(-Y - st, Y + st, y => Y - Math.abs(y) < 1.2 ? .07 : Y - Math.abs(y) < 5.2 ? .3 : .8);
    const nx = xs.length - 1, ny = ys.length - 1;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      let x = xs[i], y = ys[j];
      const n = near(x, y); if (n.d < 0) { x = n.bx; y = n.by; }
      const xi = x - Math.sign(x) * 1e-3 * (n.d < 0), yi = y - Math.sign(y) * 1e-3 * (n.d < 0);
      pos.push(x, y, hf(xi, yi)); uv.push(x, y);
      const gx = (hf(xi + e, yi) - hf(xi - e, yi)) / (2 * e), gy = (hf(xi, yi + e) - hf(xi, yi - e)) / (2 * e), l = Math.hypot(gx, gy, 1);
      nor.push(-gx / l, -gy / l, 1 / l); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, b, d, a, d, c); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const face = add(g, new THREE.Mesh(geo, pm)); face.userData.noSelfShadow = true;
    // skirt: the outline's side wall from the body front up to the front surface's edge
    const sp = [], si = []; let n = 0;
    for (let i = 0; i < OP.length; i++) { const [x1, y1] = OP[i], [x2, y2] = OP[(i + 1) % OP.length], L = Math.hypot(x2 - x1, y2 - y1), m = Math.max(1, Math.ceil(L / .2));
      const nx2 = (y2 - y1) / L, ny2 = -(x2 - x1) / L;   // outward normal (CCW outline)
      for (let k2 = 0; k2 <= m; k2++) { const x = x1 + (x2 - x1) * k2 / m, y = y1 + (y2 - y1) * k2 / m;
        sp.push(x, y, hf(x - nx2 * 1e-3, y - ny2 * 1e-3), x, y, ZB - .3);
        if (k2) { const a = n - 2, b = n; si.push(a, a + 1, b, b, a + 1, b + 1); } n += 2; } }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setIndex(si); sg.computeVertexNormals();
    add(g, new THREE.Mesh(sg, new THREE.MeshPhysicalMaterial({ color: 0xe9e9eb, roughness: .24, clearcoat: .85, clearcoatRoughness: .1, envMapIntensity: 1.45, side: THREE.DoubleSide }))); }

  // pinhole: shallow countersink (dia 2.6) into a dark brown 2.0 mm bore (photo), 27.8 mm below the top, square to the curve there
  { const V2 = (r, z) => new THREE.Vector2(r, z), h = add(g, G(), 0, PH, hf(0, PH)); h.rotation.x = -Math.atan((hf(0, PH - 1) - hf(0, PH + 1)) / 2);
    const cs = add(h, new THREE.Mesh(new THREE.LatheGeometry([V2(1.36, .02), V2(1.15, -.06), V2(1.03, -.11), V2(1, -.15)], 40), white)); cs.rotation.x = Math.PI / 2;
    const bore = add(h, new THREE.Mesh(new THREE.LatheGeometry([V2(1, -.15), V2(1, -3), V2(0, -3)], 32),
      new THREE.MeshStandardMaterial({ color: 0x2a1e16, roughness: .9, envMapIntensity: .1, side: THREE.DoubleSide }))); bore.rotation.x = Math.PI / 2; }

  // the two snap openings in the top end, down by the wall (Vivint's ceiling photo)
  { const m = new THREE.MeshStandardMaterial({ color: 0x55565a, roughness: .9, envMapIntensity: .15 });
    for (const x of [-11, 11]) { const o = add(g, new THREE.Mesh(new THREE.PlaneGeometry(5, 1.5), m), x, Y + .42, SEAM - 1.6); o.rotation.x = -Math.PI / 2; } }

  // seven sounder holes on the right side (side photo): one in the middle, six round it, 5 mm apart
  { const c = new THREE.CircleGeometry(.95, 20), m = new THREE.MeshStandardMaterial({ color: 0x3a3634, roughness: .9, envMapIntensity: .1 });
    for (let i = 0; i < 7; i++) { const a = i * Math.PI / 3, r = i < 6 ? 5 : 0, o = add(g, new THREE.Mesh(c, m), X + .03, Y - 43 + Math.cos(a) * r, 13.4 + Math.sin(a) * r); o.rotation.y = Math.PI / 2; } }

  // the big, nearly flat front is lit by direct light only (no self-shadow): a shadow map on it gives acne seams in the house
  outer.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = !o.userData.noSelfShadow; } });
  return outer;
};
