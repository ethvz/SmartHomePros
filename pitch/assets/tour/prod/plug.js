// Smart Plug (Vivint V-LPM1): 99 x 53 x 38 mm landscape soap-bar module plugged into the upper receptacle of the wall outlet.
// One satin-white shell with a variable front roll-off (wide at mid-edge, narrow at the corners: the "pinched" face), a flush
// button marked only by a hairline ring, an LED glowing through the shell, vent grooves on the top wall, a 12 mm end collar
// joined by a hairline, and the pass-through receptacle on a raised faceplate on the +x end, with a lamp cord plugged in.
// Modelled in millimetres inside a group scaled to metres. Origin: centre of the outlet plate, back on the wall (z = 0).
export default H => { const { THREE, G, add, rslab, rrShape, rr4 } = H;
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
  const pts = (shape, n) => shape.getSpacedPoints(n);
  const offs = (P, dx, dy) => P.map(q => new THREE.Vector2(q.x + dx, q.y + dy));
  const circ = (cx, cy, r, n = 64) => { const a = []; for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; a.push(new THREE.Vector2(cx + r * Math.cos(t), cy + r * Math.sin(t))); } return a; };
  /* flush colour splits and hairlines on one mesh: L = [{ax, at, B?:colour above, rB?:roughness above, w?:line width, col?, k?}] (geometry units) */
  function lineMat(base, L, cut) {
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
      sh.vertexShader = 'varying vec3 vOP; varying vec3 vON;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vOP = position;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vON = objectNormal;');
      sh.fragmentShader = 'varying vec3 vOP; varying vec3 vON;\n' + L.map((l, i) => `uniform vec3 uL${i};` + (l.B != null ? ` uniform vec3 uB${i};` : '')).join('\n') + '\n' + sh.fragmentShader
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + (cut || ''))
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + c)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + r);
    };
    m.customProgramCacheKey = () => 'lm' + JSON.stringify(L) + (cut || '');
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
  const g = G(), Q = new URLSearchParams(location.search), bare = (/[?&](bare|studio)=/.test(location.search) && !/[?&]full/.test(location.search)), nocord = bare || Q.has('nocord');
  const P = G(); P.scale.setScalar(.001); P.position.y = .006; g.add(P);                  // body sits a little above the plate centre (upper receptacle)
  const W = 96, HH = 53, D = 38, R = 6, crown = 0;   // flat plateau (a ring-indexed crown made an X crease along the diagonals)
  const white = new THREE.MeshPhysicalMaterial({ color: 0xe6e5e7, roughness: .5, clearcoat: .08, clearcoatRoughness: .45, envMapIntensity: .8 });

  /* 1-2. housing + collar: one shell, hairline at x = +36 */
  const hx = W / 2 - R, hy = HH / 2 - R;
  const wOf = (x, y, nx, ny) => {                           // how far the cut round the flat face reaches in: about 6 mm mid-edge (4.7 at the ends), almost nothing at the corners (measured on the front photo)
    const arc = t => { t = Math.min(1, Math.max(0, t)); return 4 * t * (1 - t); }, wl = 1.5 + 4.5 * arc((x + 43) / 86);
    const ws = 1.5 + 3.2 * arc((y + 21.5) / 43);
    return ny * ny * wl + nx * nx * ws; };
  const VX = []; for (let i = 0; i < 15; i++) VX.push(-37.5 + i * 67 / 14);       // vent grooves across the top wall (they notch the silhouette)
  const groove = (x, y) => { if (y < hy || Math.abs(x) > hx) return 0; let gmax = 0; for (const v of VX) gmax = Math.max(gmax, 1 - sm(.6, .85, Math.abs(x - v))); return gmax; };
  const shellProf = (x, y, nx, ny) => { const w = wOf(x, y, nx, ny), h = 1.5 + .36 * (w - 1.5), out = [], g0 = 2.2 * groove(x, y);
    for (let i = 0; i <= 4; i++) { const t = i / 4 * Math.PI / 2, d = 1.5 * (1 - Math.sin(t)) + g0; out.push([x + nx * d, y + ny * d, 1.5 * (1 - Math.cos(t))]); }
    const gv = 2.2 * groove(x, y), zs = D - h, dr = z => 1 * sm(1.5, zs, z);        // 1-2 deg draft: the back is the widest part
    for (const [z, d] of [[1.8, gv], [2.3, gv], [16.4, gv], [17, 0], [zs - 1.6, 0]]) out.push([x + nx * (d + dr(z)), y + ny * (d + dr(z)), z]);
    { const s0 = h / (w - .2), bz = (a, c, b, t) => [0, 1].map(k => (1 - t) * (1 - t) * a[k] + 2 * t * (1 - t) * c[k] + t * t * b[k]), A = [1, zs - 1.3], C = [1, zs], B = [1 + .9, zs + .9 * s0 * .8], E = [w + .7, D], F = [w + .25, D - .12];   // thin rounded lip, a flat slope, then the crisp edge of the face
      for (let i = 0; i <= 7; i++) { const q = bz(A, C, B, i / 7); out.push([x + nx * q[0], y + ny * q[0], q[1]]); }
      for (const t of [.25, .5, .75]) out.push([x + nx * (B[0] + (F[0] - B[0]) * t), y + ny * (B[0] + (F[0] - B[0]) * t), B[1] + (F[1] - B[1]) * t]);
      for (const [d, z] of [F, [w + .45, D - .04], E]) out.push([x + nx * d, y + ny * d, z]); }
    const bx = x + nx * (w + .7), by = y + ny * (w + .7);
    for (let j = 1; j <= 16; j++) { const f = 1 - .97 * Math.pow(j / 16, .8); out.push([bx * f, by * f, D + crown * (1 - f * f)]); }
    return out; };
  const shellMat = lineMat(white, [// one faint moulding seam: round the outlet end and along the top and bottom
    { ax: 'z', at: 25.5, w: .4, col: 0xb4b3b2, k: 1, mask: '(vOP.x > 45.0 || abs(normalize(vON).y) > .7)' }, { ax: 'z', at: 25.85, w: .3, col: 0xffffff, k: .5, mask: '(vOP.x > 45.0 || abs(normalize(vON).y) > .7)' },   // parting line on the outlet end face
    { ax: 'y', at: -13.4, w: .35, col: 0x9a9997, k: 1, mask: 'vOP.x > 45.0 && abs(normalize(vON).x) > .7 && vOP.z > 3.5 && vOP.z < 31.5' }], 'if (vOP.x > 44.0 && abs(vOP.y - .5) < 12.0 && abs(vOP.z - 17.5) < 12.5) discard;');   // line under the faceplate (sets off the "Max. 330W" strip)   // collar joint, drawn on the walls and the front-to-end round, not on the flat face
  { const sh = solid([{ type: 'outer', pts: pts(rr4(W, HH, [4.5, 6, 6, 4.5]), 520), prof: shellProf, fan: [0, 0, D + crown] }], shellMat);
    add(P, sh); }
  const zTop = D + crown;

  /* 4. flush button: hairline ring only.  5. LED glowing through the shell */
  const ringM = new THREE.MeshStandardMaterial({ color: 0x8e8e8e, roughness: .6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  ringM.color.set(0x9a9a98); add(P, new THREE.Mesh(new THREE.RingGeometry(5.0, 5.4, 96), ringM), 0, -1, zTop + .03);
  add(P, new THREE.Mesh(new THREE.RingGeometry(5.4, 5.7, 96, 1, Math.PI, Math.PI), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .3, transparent: true, opacity: .4,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })), 0, -1, zTop + .03);   // lit lip on the lower edge of the groove
  const led = plane(6, 6, 40, (x, Pp) => { const [cx, cy] = Pp(0, 0), gr = x.createRadialGradient(cx, cy, 0, cx, cy, 60);
    gr.addColorStop(0, 'rgba(236,244,255,1)'); gr.addColorStop(.25, 'rgba(221,235,255,.85)'); gr.addColorStop(1, 'rgba(200,222,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 240, 240); },
    { x: { toneMapped: false } });
  if (!/[?&]studio=/.test(location.search)) add(P, led, 0, 9, zTop - .02);          // lit in the house (as in the photos), off in the product renders

  /* printed warning on the top wall, in front of the vents (reads from behind) */
  { const wt = plane(80, 4, 40, (x, Pp) => { x.save(); x.translate(...Pp(0, 0)); x.rotate(Math.PI); x.fillStyle = 'rgba(70,70,70,.6)'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '500 80px "Vivint Sans", Helvetica, Arial, sans-serif'; const t = 'WARNING: DO NOT EXCEED ELECTRICAL RATINGS'; x.scale(72 * 40 / x.measureText(t).width, 1); x.fillText(t, 0, 0); x.restore(); }, { r: .5 });
    wt.rotation.x = -Math.PI / 2 - Math.atan(1.6 / 24); add(P, wt, -1, HH / 2 - 1.28, 22); }
  /* 6. vent grooves on the top wall (back half) */
  const vent = plane(72, 17, 20, (x, Pp) => { for (let i = 0; i < 15; i++) { const vx = -36 + i * 66 / 14 + 3;
      const [ax, ay] = Pp(vx - .75, 7), [bx, by] = Pp(vx + .75, -7), gr = x.createLinearGradient(ax, 0, bx, 0);
      gr.addColorStop(0, 'rgba(95,95,93,.75)'); gr.addColorStop(.55, 'rgba(150,150,148,.55)'); gr.addColorStop(1, 'rgba(255,255,255,.5)');
      x.fillStyle = gr; x.beginPath(); x.roundRect(ax, ay, bx - ax, by - ay, 15); x.fill(); } });
  

  /* 3. receptacle faceplate on the +x end: raised 3 mm, chamfered rim, NEMA 5-15R rotated (slots horizontal, ground toward the wall) */
  { const pp = [[0, 0], [0, 9.9], [.15, 10.15], [.85, 10.85], [1.1, 11]];   // embedded 8 mm, proud 3 mm, a small even chamfer
    const slotProf = [[0, 2], [0, 6], [0, 9], [0, 10.6], [.1, 10.85], [.3, 11]];   // 9 mm deep: the body's end wall is open behind the plate
    const U = []; { const r = 3, u1 = 9.2;   // ground hole 6 x 6 mm, 11.9 mm from the slots like every US outlet
    U.push(new THREE.Vector2(u1 + r, -r), new THREE.Vector2(u1 + r, r));   // photo: the round side faces the slots
      for (let i = 0; i <= 24; i++) { const t = Math.PI / 2 + i / 24 * Math.PI; U.push(new THREE.Vector2(u1 + r * Math.cos(t), r * Math.sin(t))); }
    }
    const dense = a => { const s = new THREE.Shape(a); return pts(s, 90); };
    const deep = (k, K, v) => v[2] > 10.8 ? 1 : .015 + .6 * Math.pow(sm(3, 10.8, v[2]), 2.2);   // the holes fall into the dark
    const loops = [{ type: 'outer', pts: pts(rrShape(28, 27, .8), 160), prof: uni(pp) },
      { type: 'pocket', pts: offs(pts(rrShape(8.6, 2.4, .3), 80), -2.6, 6.35), prof: uni(slotProf), col: deep },
      { type: 'pocket', pts: offs(pts(rrShape(8.6, 2.4, .3), 80), -2.6, -6.35), prof: uni(slotProf), col: deep },
      { type: 'pocket', pts: dense(U), prof: uni(slotProf), col: deep }];
    const bm = white.clone(); bm.vertexColors = true; bm.envMapIntensity = .7; const boss = solid(loops, bm, true);
    boss.rotation.y = Math.PI / 2; add(P, boss, 38.4, .5, 17.5); }   // plate spans z 3.5-31.5

  /* 7. printed text: "Max. 330W / Incandescent" upside down under the faceplate; FCC block on the far end */
  const txt = plane(20, 7, 40, (x, Pp) => { x.save(); x.translate(...Pp(0, 0)); x.rotate(Math.PI); x.fillStyle = '#3a3a3a'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '700 120px "Vivint Sans", Helvetica, Arial, sans-serif';
    x.fillText('Max. 330W', 0, -62); x.fillText('Incandescent', 0, 62); x.restore(); }, { r: .5 });
  txt.rotation.y = Math.PI / 2; txt.scale.x = .92; add(P, txt, W / 2 + .03, -17.6, 14.7);
  const fcc = plane(40, 26, 20, (x) => { x.save(); x.translate(400, 260); x.rotate(-Math.PI / 2); x.fillStyle = 'rgba(30,30,30,.85)'; x.font = '500 25px "Vivint Sans", Helvetica, Arial, sans-serif';
    const L = ['This device complies with Part 15 of the FCC Rules.', 'Operation is subject to the following two', 'conditions: (1) this device may not cause',
      'harmful interference, and (2) this device must', 'accept any interference received, including', 'interference that may cause undesired', 'operation.', 'FCC ID: XQH-LPM1   IC: 9863B-LPM1', 'Made in China'];
    L.forEach((s, i) => x.fillText(s, -235, -215 + i * 52)); x.restore(); }, { r: .5 });
  fcc.rotation.y = -Math.PI / 2; add(P, fcc, -W / 2 - .03, 0, 17);

  /* 8. prongs (into the receptacle, hidden in the wall) */
  const steel = new THREE.MeshStandardMaterial({ color: 0xc9c3b4, roughness: .3, metalness: 1 });
  if (bare) return g;
  for (const x of [-6.35, 6.35]) add(P, new THREE.Mesh(new THREE.BoxGeometry(1.5, 6.3, 15.9), steel), x, 7, -7.9);
  add(P, new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 15.9, 20), steel), 0, -5, -7.9).rotation.x = Math.PI / 2;

  /* lamp cord plugged into the pass-through receptacle (dark brown/black, ribbed strain relief), running down to the floor */
  const cordM = new THREE.MeshPhysicalMaterial({ color: 0x2b2826, roughness: .5, clearcoat: .25, clearcoatRoughness: .4 });
  { const lofted = (w, h, r, S) => solid([{ type: 'outer', pts: pts(rrShape(w, h, r), 96), prof: (x, y) => S.map(([z, sx, sy]) => [x * sx, y * sy, z]) }], cordM), put = (m, x) => { m.rotation.y = Math.PI / 2; add(P, m, x, .5, 20.1); };
    put(lofted(12, 23, 4, [[0, .9, .94], [.5, .97, .98], [1.2, 1, 1], [7, 1, 1], [8, .97, .97], [8.6, .9, .92], [9.2, .84, .86], [13, .78, .7], [16.5, .74, .52], [17.4, .7, .48]]), 49.6);
    { const S = []; for (let i = 0; i < 6; i++) { const z = i * 2.5, k = 1 - i * .07; S.push([z, .72 * k, .72 * k], [z + .25, k, k], [z + 1.45, k * .985, k * .985], [z + 1.7, .72 * k, .72 * k]); } S.push([15.5, .5, .55]); put(lofted(8.4, 10.6, 3, S), 66.6); }
    const C = [[80.5, .5, 20.1], [87, .3, 20.1], [95, -3.4, 20], [100.5, -14, 19]];
    if (!nocord) C.push([103, -45, 16], [105, -120, 13], [106, -200, 12], [109, -219, 13], [118, -224.4, 20], [150, -224.4, 44]);
    /* flat lamp cord: two round wires side by side (across the wall's plane, like the photo) */
    for (const s of [-1.35, 1.35]) { const c2 = new THREE.CatmullRomCurve3(C.map(a => new THREE.Vector3(a[0], a[1], a[2] + s)), false, 'centripetal'); add(P, new THREE.Mesh(new THREE.TubeGeometry(c2, nocord ? 30 : 160, 1.5, 10, false), cordM)); } }
  return g;
};
