// Key Fob (Vivint KF01): 29 x 64 x 11 mm. One continuous satin shell, charcoal key end / light-grey ring end split flush at a
// hairline, the same gentle curve front and back with the seam down the middle, three pill keys sitting DOWN in recessed pockets (tops 0.3 mm below the face) with
// printed light-grey legends and red dots, a debossed logo and a stadium key-ring slot with soft rounded edges.
// Lies face-up on the counter (origin on the counter, face toward +y, ring end toward +z), its ring end resting on a steel split
// ring that passes through the slot, with two house keys. Body modelled in mm (face +z), turned to lie flat, scaled to metres.
export default H => { const { THREE, G, add, rslab, rr4, DEC } = H;
  /* ---- module helpers (self-contained copy) ---- */
  const sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  /* profiled solid: loops (one 'outer' outline, through 'hole's, blind 'pocket's), each swept through rings [x,y,z] listed
     back -> front (pockets: floor -> face). prof(x,y,nx,ny) gets an outline point and its normal pointing INTO the material. */
  function solid(loops, m, useCol) {
    const pos = [], col = [], idx = [], info = [];
    for (const L of loops) {
      const p = L.pts.map(q => new THREE.Vector2(q.x, q.y));
      while (p.length > 2 && p[0].distanceTo(p[p.length - 1]) < 1e-6) p.pop();
      if (THREE.ShapeUtils.isClockWise(p)) p.reverse();
      const n = p.length, s = L.type === 'outer' ? 1 : -1;
      const R = p.map((q, i) => { const a = p[(i - 1 + n) % n], b = p[(i + 1) % n], tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1;
        return L.prof(q.x, q.y, -ty / l * s, tx / l * s, i, n); });
      const K = R[0].length, base = pos.length / 3;
      for (let k = 0; k < K; k++) for (let i = 0; i < n; i++) { const v = R[i][k]; pos.push(v[0], v[1], v[2]); const c = L.col ? L.col(k, K, v) : 1; col.push(c, c, c); }
      for (let k = 0; k < K - 1; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = base + k * n + i, b = base + k * n + j, c = a + n, d = b + n;
        if (s > 0) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d); }
      info.push({ L, n, K, base });
    }
    const ring = (I, k) => { const a = []; for (let i = 0; i < I.n; i++) { const o = (I.base + k * I.n + i) * 3; a.push(new THREE.Vector2(pos[o], pos[o + 1])); } return a; };
    const cap = (C, k0, holes, up) => { const pts = [ring(C, k0)], map = []; for (let i = 0; i < C.n; i++) map.push(C.base + k0 * C.n + i);
      for (const [I, k] of holes) { pts.push(ring(I, k)); for (let i = 0; i < I.n; i++) map.push(I.base + k * I.n + i); }
      const all = pts.flat();
      for (let i = 0; i < map.length; i++) { const e = map[i], o = pos.length / 3; pos.push(pos[e * 3], pos[e * 3 + 1], pos[e * 3 + 2]); col.push(col[e * 3], col[e * 3 + 1], col[e * 3 + 2]); map[i] = o; }   // flat caps get their own vertices (crisp normals, no streaks)
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts[0], pts.slice(1))) {
        const A = all[a], B = all[b], D = all[c], cr = (B.x - A.x) * (D.y - A.y) - (B.y - A.y) * (D.x - A.x);
        if ((cr > 0) === up) idx.push(map[a], map[b], map[c]); else idx.push(map[a], map[c], map[b]); } };
    const outer = info.find(I => I.L.type === 'outer'), thru = info.filter(I => I.L.type === 'hole'), pk = info.filter(I => I.L.type === 'pocket');
    if (outer) { cap(outer, 0, thru.map(I => [I, 0]), false);
      if (outer.L.fan) { const c = pos.length / 3, b0 = outer.base + (outer.K - 1) * outer.n; pos.push(...outer.L.fan); col.push(1, 1, 1);   // tiny last ring: fan to a centre vertex
        for (let i = 0; i < outer.n; i++) idx.push(b0 + i, b0 + (i + 1) % outer.n, c); }
      else cap(outer, outer.K - 1, [...thru, ...pk].map(I => [I, I.K - 1]), true); }
    for (const I of pk) cap(I, 0, [], true);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (useCol) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; return x;
  }
  const uni = P => (x, y, nx, ny) => P.map(([d, z]) => [x + nx * d, y + ny * d, z]);
  /* side profile: depth D, back round rb, front round rf (as [inset, z] back -> front) */
  const rrP = (D, rb, rf, st = 7) => { const a = [];
    const T = []; for (let i = 0; i <= st; i++) T.push(i / st); T.splice(1, 0, .03); T.splice(T.length - 1, 0, .97);   // fine first/last steps: tangent joins to the caps
    for (const u of T) { const t = u * Math.PI / 2; a.push([rb * (1 - Math.sin(t)), rb * (1 - Math.cos(t))]); }
    for (const u of T) { const t = u * Math.PI / 2; a.push([rf * (1 - Math.cos(t)), D - rf + rf * Math.sin(t)]); }
    return a; };
  /* the edge: one round from the face down to the middle seam and the same round again to the back. ins(x, y) = how far in it reaches there */
  const pillow = (D, ins, st = 8) => (x, y, nx, ny) => { const a = [], f = ins(x, y);
    for (let i = 0; i <= 2 * st; i++) { const t = (i / st - 1) * Math.PI / 2, d = f * (1 - Math.cos(t)); a.push([x + nx * d, y + ny * d, D / 2 * (1 + Math.sin(t))]); }
    return a; };
  /* both faces are gently domed, the same front and back (Ethan, 2026-12-29: no flat side, face or back; the seam runs down the middle).
     bend() splits long triangles, then squeezes every point toward the mid plane the nearer it is to the outline */
  const bend = (root, hw, hh, D, c, L = 5) => { root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), M = new THREE.Matrix4(), v = new THREE.Vector3();
    root.traverse(o => { if (!o.isMesh) return; let geo = o.geometry = o.geometry.clone(); if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]); if (!geo.attributes.normal) geo.computeVertexNormals();
      const at = Object.entries(geo.attributes).map(([k, a]) => ({ k, s: a.itemSize, v: Array.from(a.array) })), P = at.find(a => a.k === 'position').v, Q = at.find(a => a.k === 'normal').v; let I = Array.from(geo.index.array);
      for (let pass = 0; pass < 7; pass++) { const mid = new Map(), out = []; let hit = false;
        const cut = (a, b) => { if (Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1]) <= L) return -1; const k = a < b ? a + '_' + b : b + '_' + a; let m = mid.get(k);
          if (m == null) { m = P.length / 3; for (const q of at) for (let i = 0; i < q.s; i++) q.v.push((q.v[a * q.s + i] + q.v[b * q.s + i]) / 2); mid.set(k, m); } hit = true; return m; };
        for (let t = 0; t < I.length; t += 3) { let [a, b, d] = [I[t], I[t + 1], I[t + 2]], x = cut(a, b), y = cut(b, d), z = cut(d, a);
          for (let r = 0; r < 2 && !(x >= 0 && (z < 0 || y >= 0)); r++) { [a, b, d] = [b, d, a]; [x, y, z] = [y, z, x]; }      // turn it so the cut edges come first
          if (x < 0) out.push(a, b, d); else if (y < 0) out.push(a, x, d, x, b, d); else if (z < 0) out.push(x, b, y, a, x, y, a, y, d); else out.push(a, x, z, x, b, y, z, y, d, x, y, z); }
        I = out; if (!hit) break; }
      M.multiplyMatrices(inv, o.matrixWorld); const N = M.clone().invert(), n = new THREE.Vector3();
      for (let i = 0; i < P.length; i += 3) { v.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(M); n.set(Q[i], Q[i + 1], Q[i + 2]).transformDirection(M);
        const a = v.x / hw, b = v.y / hh, s = 1 - c * (Math.min(1, a * a) + .55 * Math.min(1, b ** 4)), h = v.z - D / 2;
        const sx = Math.abs(a) < 1 ? -2 * c * a / hw : 0, sy = Math.abs(b) < 1 ? -2.2 * c * b ** 3 / hh : 0, nz = n.z / s;      // the light follows the new curve exactly, no facets
        n.set(n.x - h * sx * nz, n.y - h * sy * nz, nz).normalize().transformDirection(N); v.z = D / 2 + h * s; v.applyMatrix4(N);
        P[i] = v.x; P[i + 1] = v.y; P[i + 2] = v.z; Q[i] = n.x; Q[i + 1] = n.y; Q[i + 2] = n.z; }
      geo = new THREE.BufferGeometry(); for (const q of at) geo.setAttribute(q.k, new THREE.Float32BufferAttribute(q.v, q.s)); geo.setIndex(I); o.geometry = geo; }); };
  const pts = (shape, n) => shape.getSpacedPoints(n);
  const offs = (P, dx, dy) => P.map(q => new THREE.Vector2(q.x + dx, q.y + dy));
  const circ = (cx, cy, r, n = 64) => { const a = []; for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; a.push(new THREE.Vector2(cx + r * Math.cos(t), cy + r * Math.sin(t))); } return a; };
  /* flush colour splits and hairlines on one mesh: L = [{ax, at, B?:colour above, rB?:roughness above, w?:line width, col?, k?}] (geometry units) */
  function lineMat(base, L) {
    const m = base.clone(), f = v => (+v).toFixed(6);
    m.onBeforeCompile = sh => {
      let c = '', r = '';
      L.forEach((l, i) => {
        sh.uniforms['uL' + i] = { value: new THREE.Color(l.col ?? 0x6a6d70) };
        if (l.B != null) sh.uniforms['uB' + i] = { value: new THREE.Color(l.B) };
        c += `{ float sd = vOP.${l.ax} - ${f(l.at)}; float fw = max(fwidth(sd), 1e-7);`;
        if (l.B != null) c += ` diffuseColor.rgb = mix(diffuseColor.rgb, uB${i}, smoothstep(-fw, fw, sd));`;
        if (l.w) c += ` diffuseColor.rgb = mix(diffuseColor.rgb, uL${i}, (1.0 - smoothstep(${f(l.w / 2)} - fw, ${f(l.w / 2)} + fw, abs(sd))) * ${f(l.k ?? .85)}${l.mask ? ' * float(' + l.mask + ')' : ''});`;
        c += ' }\n';
        if (l.rB != null) r += `{ float sd = vOP.${l.ax} - ${f(l.at)}; float fw = max(fwidth(sd), 1e-7); roughnessFactor = mix(roughnessFactor, ${f(l.rB)}, smoothstep(-fw, fw, sd)); }\n`;
      });
      sh.vertexShader = 'varying vec3 vOP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vOP = position;');
      sh.fragmentShader = 'varying vec3 vOP;\n' + L.map((l, i) => `uniform vec3 uL${i};` + (l.B != null ? ` uniform vec3 uB${i};` : '')).join('\n') + '\n' + sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + c)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + r);
    };
    m.customProgramCacheKey = () => 'lm' + JSON.stringify(L);
    return m;
  }
  /* a transparent plane (w x h model units) you draw on with canvas 2D at ppu px per unit; P(x,y) maps units (centre, +y up) to px */
  function plane(w, h, ppu, draw, o = {}) {
    const W = Math.round(w * ppu), Hh = Math.round(h * ppu), c = document.createElement('canvas'); c.width = W; c.height = Hh; const x = c.getContext('2d');
    const P = (mx, my) => [W / 2 + mx * ppu, Hh / 2 - my * ppu];
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const redraw = () => { x.clearRect(0, 0, W, Hh); draw(x, P, ppu); t.needsUpdate = true; };
    redraw();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: o.r ?? .55, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...(o.x || {}) }));
    m.userData.redraw = redraw; return m;
  }
  const whenImg = (tex, fn) => { const ok = () => tex && tex.image && tex.image.width > 0 && (tex.image.complete ?? true);
    if (ok()) return fn(tex.image); const iv = setInterval(() => { if (ok()) { clearInterval(iv); fn(tex.image); } }, 80); setTimeout(() => clearInterval(iv), 30000); };
  /* debossed artwork (white-on-transparent image): shadowed upper wall, lit lower lip, faintly darker floor. cx,cy,w in px; d = wall px */
  function deboss(x, img, cx, cy, w, d, sh = 'rgba(0,0,0,.34)', hi = 'rgba(255,255,255,.6)', fl = 'rgba(0,0,0,.05)') {
    const h = w * img.height / img.width, W = x.canvas.width, Hh = x.canvas.height;
    const mask = (dx, dy) => { const c = document.createElement('canvas'); c.width = W; c.height = Hh; c.getContext('2d').drawImage(img, cx - w / 2 + dx, cy - h / 2 + dy, w, h); return c; };
    const tint = (c, col) => { const g = c.getContext('2d'); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, W, Hh); return c; };
    const T = tint(mask(0, 0), hi), g = T.getContext('2d');
    g.globalCompositeOperation = 'source-atop'; g.drawImage(tint(mask(-d, -d), sh), 0, 0);
    const I = mask(d, d), gi = I.getContext('2d'); gi.globalCompositeOperation = 'destination-in'; gi.drawImage(mask(-d, -d), 0, 0);
    g.globalCompositeOperation = 'destination-out'; g.drawImage(I, 0, 0);
    g.globalCompositeOperation = 'source-over'; g.drawImage(tint(I, fl), 0, 0);
    x.drawImage(T, 0, 0);
  }
  /* ---- end helpers ---- */
  const g = G(), W = 32, L = 64, D = 11, lift = 4.0;                        // ring end lifted 4 mm by the ring wire under it
  const F = G(); F.scale.setScalar(.001); g.add(F);
  const bare = (/[?&](bare|studio)=/.test(location.search) && !/[?&]full/.test(location.search));                          // bare: the fob alone, upright (face +z) for photo matching
  if (!bare) { F.rotation.x = -Math.PI / 2 - Math.atan(lift / L); F.position.y = lift / 2 * .001; }

  /* the logo with heavier strokes: the artwork stamped in a small circle (r = extra stroke, as a fraction of its width) */
  const fat = (img, r) => { const c = document.createElement('canvas'), w = 1200, h = Math.round(w * img.height / img.width), p = Math.ceil(r * w); c.width = w; c.height = h; const x = c.getContext('2d');
    for (let i = 0; i < 16; i++) { const a = i / 8 * Math.PI, q = i % 2 ? p : p / 2; x.drawImage(img, p + q * Math.cos(a), p + q * Math.sin(a), w - 2 * p, h - 2 * p); } x.drawImage(img, p, p, w - 2 * p, h - 2 * p); return c; };
  /* outline with full, slowly blending corners (superellipse): [rx, ry] for the top and the bottom pair */
  const sq = (w, h, [ax, ay], [bx, by], p = 2.4) => { const o = [], q = (cx, cy, rx, ry, a0) => { for (let i = 0; i <= 24; i++) { const a = a0 + i / 24 * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
      o.push(new THREE.Vector2(cx + Math.sign(c) * rx * Math.pow(Math.abs(c), 2 / p), cy + Math.sign(s) * ry * Math.pow(Math.abs(s), 2 / p))); } };
    q(w / 2 - ax, h / 2 - ay, ax, ay, 0); q(-w / 2 + ax, h / 2 - ay, ax, ay, Math.PI / 2); q(-w / 2 + bx, -h / 2 + by, bx, by, Math.PI); q(w / 2 - bx, -h / 2 + by, bx, by, Math.PI * 1.5); return new THREE.Shape(o); };

  /* 1-3. shell */
  const grey = new THREE.MeshPhysicalMaterial({ color: 0xc4c4c4, roughness: .5, envMapIntensity: .5 });
  const shell = lineMat(grey, [{ ax: 'y', at: -10.8, B: 0x5b5b5c, rB: .55, w: 0 }, { ax: 'y', at: -10.9, w: .4, col: 0x1e1e1f, k: 1 }, { ax: 'y', at: -11.2, w: .2, col: 0xf4f4f2, k: .2 },
    { ax: 'z', at: D / 2, w: .28, col: 0x202122, k: .85 }]);
  const pocketP = []; pocketP.push([0, 9.6], [0, 10.4]); for (let i = 1; i <= 6; i++) { const t = i / 6 * Math.PI / 2; pocketP.push([.9 * (1 - Math.cos(t)), 10.4 + .6 * Math.sin(t)]); }
  const keysY = [20.1, 10.2, .2];
  const loops = [{ type: 'outer', pts: pts(sq(W, L, [13.5, 15], [12.5, 13]), 170), prof: pillow(D, (x, y) => 5.2 - 1.3 * sm(12, 24, y) - 1.9 * sm(12, 22, -y)) },
    ...keysY.map(y => ({ type: 'pocket', pts: offs(pts(H.rrShape(19.8, 7.1, 3.5), 64), 0, y), prof: uni(pocketP) })),
    { type: 'hole', pts: offs(pts(H.rrShape(20, 6.2, 2.9), 84), 0, -23), prof: uni(rrP(D, 2.0, 2.0, 8)) }];
  add(F, solid(loops, shell));

  /* 4-6. keys (recessed 0.3 mm), legends, red dots */
  const gapM = new THREE.MeshStandardMaterial({ color: 0x141415, roughness: .9, envMapIntensity: .2 });
  const keyM = new THREE.MeshPhysicalMaterial({ color: 0x545455, roughness: .5 });
  for (const y of keysY) { add(F, rslab(19.0, 6.3, 1.6, 3.14, .5, keyM), 0, y, D - .3 - .8); add(F, rslab(19.7, 7.0, .3, 3.49, .05, gapM), 0, y, 9.95); }
  const leg = plane(24, 28, 50, (x, Pp) => { x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillStyle = '#a9a9aa';
    x.font = '400 140px "Vivint Sans", Helvetica, Arial, sans-serif';
    const fit = (s, x0, x1, y) => { const m = x.measureText(s).width, [a, b] = Pp(x0, y), [c] = Pp(x1, y); x.save(); x.translate(a, b); x.scale((c - a) / m, 1); x.fillText(s, 0, 4); x.restore(); };
    fit('DISARM', -5.6, 5.5, 20.1 - 10.2); fit('STAY', -3.9, 3.0, 0); fit('AWAY', -4.6, 3.6, .2 - 10.2);
    x.fillStyle = '#a82a2c'; for (const y of [20.1 - 10.2, .2 - 10.2]) { const [a, b] = Pp(-7.0, y); x.beginPath(); x.arc(a, b, .8 * 50, 0, Math.PI * 2); x.fill(); } }, { r: .8, x: { envMapIntensity: .3 } });
  add(F, leg, 0, 10.2, D - .3 + .02);

  /* 7. debossed logo on the grey end */
  const logo = plane(40, 12, 40, () => {}); add(F, logo, 0, -15.2, D + .02);
  whenImg(DEC.logo, img => { const x = logo.material.map.image.getContext('2d'); deboss(x, fat(img, .0045), 800, 240, 28 * 40, 7,
    'rgba(10,10,10,.9)', 'rgba(255,255,255,.8)', 'rgba(0,0,0,.12)'); logo.material.map.needsUpdate = true; });

  const spun = F.rotation.x; F.rotation.x = 0; bend(F, W / 2, L / 2, D, .16); F.rotation.x = spun;
  if (bare) return g;
  /* 9. split ring (two coils of flat steel wire) through the slot and under the ring end, leaning over; two house keys on it */
  const steel = new THREE.MeshPhysicalMaterial({ color: 0xcfd1d3, roughness: .2, metalness: 1, clearcoat: .3 });
  const steelD = steel.clone(); steelD.side = THREE.DoubleSide;
  const Rc = 11.5, prof = []; { const a = .5, b = .45, c = .3;                 // flat wire: 2.0 radial x 0.9 axial, rounded
    for (let i = 0; i <= 24; i++) { const t = i / 24 * Math.PI * 2, cs = Math.cos(t), sn = Math.sin(t);
      prof.push(new THREE.Vector2(Rc + (1 - c) * Math.sign(cs) * Math.abs(cs) ** .45 + c * cs, b * Math.sign(sn) * Math.abs(sn) ** .45)); } }
  const coil = new THREE.LatheGeometry(prof.reverse(), 120);
  const piv = G(); piv.position.set(0, .001, .0325); piv.rotation.z = 30 * Math.PI / 180; g.add(piv);
  const RG = G(); RG.scale.setScalar(.001); RG.position.y = Rc * .001; piv.add(RG);
  for (const dx of [-.48, .48]) { const m = new THREE.Mesh(coil, steelD); m.rotation.z = Math.PI / 2; m.position.x = dx; RG.add(m); }
  const brass = new THREE.MeshPhysicalMaterial({ color: 0xb8954f, roughness: .32, metalness: 1 }), nickel = new THREE.MeshPhysicalMaterial({ color: 0xbfc3c6, roughness: .26, metalness: 1 });
  /* a cut house key lying flat, its hole at the origin, the blade along +x (mm, scaled to metres): a round three-lobed head with a raised rim,
     a shoulder, and a blade with a milled groove down both faces and five cuts of different depths, each a flat between two slopes */
  const keyMesh = (m, cuts) => {
    const kg = G(); kg.scale.setScalar(.001); const T = 2;                                       // 2 mm thick
    const slab = (sh, d, y, b = .16) => { const geo = new THREE.ExtrudeGeometry(sh, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 14 });
      geo.rotateX(-Math.PI / 2); geo.translate(0, y + b, 0); const x = new THREE.Mesh(geo, m); x.castShadow = true; kg.add(x); };
    const head = r => { const s = new THREE.Shape(), n = 72, R = []; for (let q = 0; q < n; q++) { const a = q / n * Math.PI * 2, l = 11.4 + 1.15 * Math.cos(3 * (a - Math.PI)) - r; R.push(new THREE.Vector2(5.5 + l * Math.cos(a), l * Math.sin(a) * 1.04)); } s.setFromPoints(R); return s; };
    const H0 = head(0), hole = (s, r) => { const h = new THREE.Path(); h.absarc(0, 0, r, 0, Math.PI * 2, true); s.holes.push(h); return s; };
    slab(hole(H0, 2.6), 1.5, .25);                                                              // the head's plate, then its raised rim on both faces
    for (const y of [0, T - .55]) { const s = head(0), q = new THREE.Path(); q.setFromPoints(head(1.5).getPoints().reverse()); s.holes.push(q); slab(s, .55, y, .12); }
    const x0 = 14.5, xs = 19.5, xe = 47.5, yt = 4.1, yb = -4.1;                                  // shoulder, blade start and tip, back edge, cut edge
    const edge = lim => { const P = [[xe - 3.2, lim(yb + 1.4)]]; for (let q = 4; q >= 0; q--) { const c = xs + 4.2 + q * 4.1, d = yb + cuts[q]; P.push([c + .9 + (d - yb) * .8, lim(yb)], [c + .8, lim(d)], [c - .8, lim(d)], [c - .9 - (d - yb) * .8, lim(yb)]); }
      for (let q = 1; q < P.length; q++) if (P[q][0] > P[q - 1][0]) P[q][0] = P[q - 1][0] = (P[q][0] + P[q - 1][0]) / 2; return P; };
    const poly = P => { const s = new THREE.Shape(); P.forEach(([x, y], q) => q ? s.lineTo(x, y) : s.moveTo(x, y)); return s; };
    slab(poly([[x0, yb - .9], [xs, yb - .9], [xs, yt], [x0, yt + .9]].reverse()), T, 0);           // shoulder
    const gt = 1.9, gb = .5;                                                                     // the groove runs between these
    slab(poly([[x0 + 1, yt], [xe - 2.4, yt], [xe, yt - 2.6], ...edge(v => v), [x0 + 1, yb]].reverse()), .9, .55, .1);         // the blade's core, full outline
    for (const y of [.0, T - .62]) { slab(poly([[x0 + 1, yt], [xe - 2.4, yt], [xe - .3, gt], [x0 + 1, gt]].reverse()), .62, y, .12);      // above the groove
      slab(poly([[x0 + 1, gb], [xe - .9, gb], ...edge(v => Math.min(v, gb - .3)), [x0 + 1, yb]].reverse()), .62, y, .12); }             // below it, with the cuts
    return kg; };
  piv.updateMatrixWorld(true);
  const onRing = t => new THREE.Vector3(0, Rc * Math.sin(t), Rc * Math.cos(t)).applyMatrix4(RG.matrix).applyMatrix4(piv.matrix);
  for (const [t, yaw, m, dy] of [[.05, -1.2, brass, 0], [-.45, -2.1, nickel, -.0008]]) {
    const p = onRing(t), kg = G(); kg.position.copy(p); kg.position.y += dy; g.add(kg);
    const pitch = Math.asin(Math.min(.9, (kg.position.y - .0009) / .042));
    kg.rotation.set(0, yaw, -pitch); const k = keyMesh(m, m === brass ? [1.6, 2.7, 1.1, 2.3, 1.8] : [2.4, 1.3, 2.9, 1.7, 1.0]); k.position.set(0, -.0008, 0); kg.add(k); }
  return g;
};
