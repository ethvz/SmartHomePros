#!/usr/bin/env python3
"""Makes the small product models Fast Pitch's Specs sections turn (pitch/assets/spec3d/<k>.l.jpg), from the 3D Home's own models.

  ~/.shp-sweep/bin/python tools/spec3d/bake.py [k ...] [--root <copy of the repo whose 3D Home models to use>]

Opens pitch/assets/tour in a headless browser, builds each product with the page's MODELS, drops the lights and glow, shares equal
corners, joins parts of one material, takes away triangles nobody can see at the size it is shown (meshoptimizer, lib/, MIT) and shrinks
the textures. For iPads and computers (iPhones get pictures of it: turn.py, run it next). Specs then never loads the house (three.js + one small file).
Re-run after changing a product's model (tour/prod/*.js), then bump SP3V in pitch/assets/spec3d/spec3d.js.
File (gzip): uint32 length of the JSON, the JSON ({parts, mats, tex, size}), then the buffers it points at (4-byte aligned)."""
import argparse, base64, functools, gzip, http.server, json, pathlib, threading
import made
from playwright.sync_api import sync_playwright
REPO = pathlib.Path(__file__).resolve().parents[2]; LIB = REPO / 'tools/spec3d/lib'; OUT = REPO / 'pitch/assets/spec3d'
FINE = {'dbcp': .1, 'ocp': .5, 'ocspot': .35, 'lock': .08, 'smokeco': .1, 'plug': .3, 'keypad': .5, 'motion': .25}   # thin layers close together: thinned out less, or one shows through the next
EDGES = {'motion', 'fire'}   # two surfaces meet along an open edge: its corners stay put, or hairline cracks show between them
FOLDS = {'motion'}           # the lens opening is a hair wider than the flat face round it, so the face folds under itself there: dark specks
HEAD = 16   # how far the Outdoor Camera's head looks down, degrees: as in Vivint's own renders (the 3D Home's looks down 30)
WHOLE = {'ocp': 18000, 'ocspot': 18000, 'dbcp': 18000, 'icp': 18000, 'smokeco': 40000, 'motion': 30000}   # glossy black glass: parts this small keep every triangle, thinning them out only leaves creases
KEYS = ['ocspot', 'dbcp', 'icp', 'lock', 'therm', 'plug', 'keypad', 'motion', 'glass', 'window', 'water', 'smokeco', 'fire', 'pendant', 'fob', 'chime', 'garage']
# tier: error (part of the product's size a surface may move), widest texture
TIERS = {'l': (.00016, 1024)}
JS = r"""
async ([k, err, TEX, lock, fold, whole]) => {
  const T = __tour, H = T.THREE, { MeshoptSimplifier: MS } = await import('/__sp/meshopt_simplifier.module.js'); await MS.ready; MS.useExperimentalFeatures = true;
  const m = T.MODELS[k](); await new Promise(r => setTimeout(r, 1500));   /* (printed logos may still be arriving) */
  /* light bars shine as they do in the 3D Home: the Thermostat cooling, the Keypad with the home disarmed (the light on the wall below is sp3.js's) */
  if (k === 'keypad') { const s = m.userData.parts.slot; s.material = new H.MeshBasicMaterial({ color: 0x05E5AF, toneMapped: false }); }
  const root = new H.Group(); root.add(m); root.updateMatrixWorld(true);
  /* the Smart Lock: the keypad on the outside and the inside half, without the levers and the door between them; the inside half
     turned to face the front, up and behind on the right, as in Kwikset's own picture */
  if (k === 'lock') { const out = [], inn = []; for (const c of [...m.children]) { const b = new H.Box3().setFromObject(c); if (b.min.y < -.08 && b.max.y < -.02) { m.remove(c); continue; } (b.max.z < -.02 ? inn : out).push(c); }
    const g = new H.Group(); m.add(g); inn.forEach(c => g.add(c)); g.updateMatrixWorld(true); const c0 = new H.Box3().setFromObject(g), oc = new H.Group(); out.forEach(c => oc.add(c)); m.add(oc); oc.updateMatrixWorld(true); const o0 = new H.Box3().setFromObject(oc);
    g.rotation.y = Math.PI; g.updateMatrixWorld(true); const c1 = new H.Box3().setFromObject(g); g.position.x += o0.max.x - .022 - c1.min.x; g.position.y += o0.min.y + .012 - c1.min.y; g.position.z += o0.min.z - .004 - c1.max.z; }
  /* the Outdoor Camera is this same model without the Spotlight (the parts added after the camera's own): one file for both, so the Spotlight can come and go */
  const own = k === 'ocspot' ? T.MODELS.ocp().children.length : 0, extra = o => { if (!own) return false; while (o.parent !== m) { o = o.parent; if (!o) return false; } return m.children.indexOf(o) >= own; };
  root.updateMatrixWorld(true);
  const bin = [], J = { parts: [], mats: [], tex: [] }; let off = 0;
  const put = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); while (off % 4) { bin.push(new Uint8Array(1)); off++; } const o = off; bin.push(u); off += u.length; return [o, a.length]; };
  /* ---- textures: once each, no wider than TEX (thin strips may be twice that) ---- */
  const TX = new Map();
  const tex = async t => { const id = t.source.uuid; let i = TX.get(id);
    if (i === undefined) { const im = t.image, w = im.width, h = im.height, thin = Math.min(w, h) < Math.max(w, h) / 6, q = Math.min(1, (thin ? TEX * 2 : TEX) / Math.max(w, h)), c = new OffscreenCanvas(Math.max(1, Math.round(w * q)), Math.max(1, Math.round(h * q)));
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: .92 })).arrayBuffer());
      i = J.tex.length; J.tex.push({ b: put(b), w: c.width, h: c.height }); TX.set(id, i); }
    return { i, r: [t.repeat.x, t.repeat.y], o: [t.offset.x, t.offset.y], c: [t.center.x, t.center.y], a: t.rotation, w: [t.wrapS, t.wrapT], f: t.flipY, s: t.colorSpace }; };
  /* ---- materials: only what differs from three's defaults; a material's own shader lines are kept as text ---- */
  const DEF = { MeshPhysicalMaterial: new H.MeshPhysicalMaterial(), MeshStandardMaterial: new H.MeshStandardMaterial(), MeshBasicMaterial: new H.MeshBasicMaterial() };
  const hook = a => { if (!a.onBeforeCompile || a.onBeforeCompile === H.Material.prototype.onBeforeCompile || a.onBeforeCompile.toString().length < 40) return null;
    const inc = ['common', 'begin_vertex', 'clipping_planes_fragment', 'color_fragment', 'roughnessmap_fragment', 'emissivemap_fragment', 'opaque_fragment'];
    const src = inc.map(n => `\n@@${n}\n#include <${n}>\n@@/${n}`).join(''), sh = { uniforms: {}, vertexShader: '@@@' + src, fragmentShader: '@@@' + src }; a.onBeforeCompile(sh, null);
    const cut = s => { const o = { pre: s.slice(0, s.indexOf('@@@')) }; for (const n of inc) { const x = s.split('@@' + n + '\n')[1].split('\n@@/' + n)[0]; if (x !== `#include <${n}>`) o[n] = x; } return o; };
    const u = {}; for (const n in sh.uniforms) { const v = sh.uniforms[n].value; if (v && v.isTexture) throw new Error(k + ': texture uniform ' + n); u[n] = v && v.isColor ? { c: v.toArray() } : v && v.toArray ? { v: v.toArray() } : { n: v }; }
    return { v: cut(sh.vertexShader), f: cut(sh.fragmentShader), u }; };
  const MT = new Map();
  const mat = async (a, x) => { const D = DEF[a.type]; if (!D) throw new Error(k + ': ' + a.type); const o = { t: a.type, p: {} }; if (x) o.x = 1;
    for (const n in D) { const v = a[n], d = D[n]; if (['uuid', 'id', 'name', 'version', 'userData', 'defines', 'envMap', 'type', 'onBeforeCompile', 'customProgramCacheKey'].includes(n) || typeof v === 'function') continue;
      if (v && v.isTexture) { if (v.isRenderTargetTexture || !v.image || !v.image.width) continue; o.p[n] = { x: await tex(v) }; }
      else if (v && v.isColor) { if (!d || !v.equals(d)) o.p[n] = { c: v.toArray() }; }
      else if (v && v.isVector2) { if (!d || !v.equals(d)) o.p[n] = { v: v.toArray() }; }
      else if (Array.isArray(v) ? JSON.stringify(v) !== JSON.stringify(d) : (v !== d && (v === null || typeof v !== 'object'))) o.p[n] = v; }
    for (const n of ['clearcoat', 'iridescence', 'sheen', 'transmission', 'dispersion', 'anisotropy']) if (a.isMeshPhysicalMaterial && a[n] !== D[n]) o.p[n] = a[n];   // (accessors: not own keys)
    const hk = hook(a); if (hk) o.h = hk; const id = JSON.stringify(o); if (!MT.has(id)) { MT.set(id, J.mats.length); J.mats.push(o); } return MT.get(id); };
  /* ---- the parts, in the product's own axes, joined by material (a part with its own shader lines keeps its own axes: they read them) ---- */
  const B = new Map(), all = [];
  m.traverse(o => { if (o.isMesh) { let p = o, vis = true; while (p) { if (!p.visible) vis = false; p = p.parent; } if (vis) all.push(o); } });
  let tri0 = 0;
  for (const o of all) { const g = o.geometry, ms = [].concat(o.material), n = g.index ? g.index.count : g.attributes.position.count, grp = Array.isArray(o.material) ? g.groups : [{ start: 0, count: n, materialIndex: 0 }];
    for (let inst = 0; inst < (o.isInstancedMesh ? o.count : 1); inst++) { const W = o.matrixWorld.clone(); if (o.isInstancedMesh) { const q = new H.Matrix4(); o.getMatrixAt(inst, q); W.multiply(q); }
      for (const gr of grp) { const a = ms[gr.materialIndex]; if (!a || a.visible === false || a.blending === H.AdditiveBlending || a.isShaderMaterial || (a.transparent && a.opacity < .02)) continue;
        const mi = await mat(a, extra(o)), hk = !!J.mats[mi].h, id = hk ? mi + '/' + o.uuid + '/' + inst : mi + '/' + (g.attributes.color && a.vertexColors ? 'c' : '') + (o.renderOrder || 0);
        if (!B.has(id)) B.set(id, { mi, ro: o.renderOrder || 0, M: hk ? W.toArray() : null, P: [], N: [], U: [], C: [], col: !!(g.attributes.color && a.vertexColors), uv: Object.values(J.mats[mi].p).some(v => v && v.x) }); const e = B.get(id);
        const NM = new H.Matrix3().getNormalMatrix(W), v = new H.Vector3(), A = g.attributes; if (!A.normal) g.computeVertexNormals(); const flip = !hk && W.determinant() < 0;
        const end = Math.min(n, gr.start + (gr.count === Infinity ? n : gr.count));
        for (let i = gr.start; i < end; i += 3) { tri0++; for (const j of flip ? [0, 2, 1] : [0, 1, 2]) { const q = g.index ? g.index.getX(i + j) : i + j;
          v.fromBufferAttribute(A.position, q); if (!hk) v.applyMatrix4(W); e.P.push(v.x, v.y, v.z); v.fromBufferAttribute(A.normal, q); if (!hk) v.applyMatrix3(NM); v.normalize(); e.N.push(v.x, v.y, v.z);
          if (e.uv) e.U.push(A.uv ? A.uv.getX(q) : 0, A.uv ? A.uv.getY(q) : 0); if (e.col) e.C.push(A.color.getX(q), A.color.getY(q), A.color.getZ(q), A.color.itemSize > 3 ? A.color.getW(q) : 1); } } } } }
  const size = new H.Box3().setFromObject(m).getSize(new H.Vector3()), dia = size.length(); let tri1 = 0, verts = 0, bb = new H.Box3(), cb = new H.Box3();
  for (const e of B.values()) { let n = e.P.length / 3; const sc = e.M ? new H.Vector3().setFromMatrixScale(new H.Matrix4().fromArray(e.M)).x : 1, q = dia / sc;
    /* a face that folds under itself: the turned-over slivers at the front go, and the surface is smoothed again without them */
    if (fold && e.M) { let zl = 1e9, zh = -1e9; for (let i = 2; i < e.P.length; i += 3) { zl = Math.min(zl, e.P[i]); zh = Math.max(zh, e.P[i]); } const zf = zh - (zh - zl) * .12, X = [], sum = new Map(), at = i => [0, 1, 2].map(c => Math.round(e.P[i*3+c] / q * 2e5)).join(), a = new H.Vector3(), b = new H.Vector3(), c = new H.Vector3(), g = i => new H.Vector3().fromArray(e.P, i * 3);
      for (let i = 0; i < n; i += 3) { const p = g(i); a.copy(g(i + 1)).sub(p); b.copy(g(i + 2)).sub(p); c.crossVectors(a, b); if (c.z < 0 && Math.min(e.P[i*3+2], e.P[i*3+5], e.P[i*3+8]) > zf) continue; for (let j = i; j < i + 3; j++) { X.push(j); const y = at(j); sum.set(y, (sum.get(y) || new H.Vector3()).add(c)); } }
      const N = X.flatMap(j => { const v = sum.get(at(j)); return v.lengthSq() ? v.clone().normalize().toArray() : [0, 0, 1]; }), get = (A, w) => X.flatMap(j => A.slice(j * w, j * w + w)); if (e.uv) e.U = get(e.U, 2); if (e.col) e.C = get(e.C, 4); e.P = get(e.P, 3); e.N = N; n = X.length; }
    /* corners that meet at one point and face nearly the same way (within 22 degrees) share one direction: smooth faces, so they can be thinned out.
       Each counts by the size of its triangle: a flat face stays flat beside its small rounded edge (or the edge tilts it and creases fan out over glossy glass) */
    const big = new Float32Array(n / 3); for (let i = 0; i < n; i += 3) { const a = i * 3, P = e.P, ux = P[a+3]-P[a], uy = P[a+4]-P[a+1], uz = P[a+5]-P[a+2], vx = P[a+6]-P[a], vy = P[a+7]-P[a+1], vz = P[a+8]-P[a+2]; big[i / 3] = Math.hypot(uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx) / q / q + 1e-12; }
    const at0 = new Map(); for (let i = 0; i < n; i++) { const key = Math.round(e.P[i*3] / q * 2e5) + ',' + Math.round(e.P[i*3+1] / q * 2e5) + ',' + Math.round(e.P[i*3+2] / q * 2e5); let L = at0.get(key); if (!L) at0.set(key, L = []);
      const x = e.N[i*3], y = e.N[i*3+1], z = e.N[i*3+2], b = big[i / 3 | 0]; let g = L.find(g => { const l = Math.hypot(g.x, g.y, g.z) || 1; return (g.x * x + g.y * y + g.z * z) / l > .927; }); if (!g) L.push(g = { x: 0, y: 0, z: 0, i: [] }); g.x += x * b; g.y += y * b; g.z += z * b; g.i.push(i); }
    for (const L of at0.values()) for (const g of L) { const l = Math.hypot(g.x, g.y, g.z) || 1; for (const i of g.i) { e.N[i*3] = g.x / l; e.N[i*3+1] = g.y / l; e.N[i*3+2] = g.z / l; } } at0.clear();
    const map = new Map(), idx = new Uint32Array(n), keep = [];
    for (let i = 0; i < n; i++) { let key = ''; for (let c = 0; c < 3; c++) key += Math.round(e.P[i*3+c] / q * 1e6) + ',' + Math.round(e.N[i*3+c] * 60) + ','; if (e.uv) key += Math.round(e.U[i*2] * 4e3) + ',' + Math.round(e.U[i*2+1] * 4e3); if (e.col) key += ',' + Math.round(e.C[i*4] * 99) + ',' + Math.round(e.C[i*4+3] * 99);
      let j = map.get(key); if (j === undefined) { j = keep.length; keep.push(i); map.set(key, j); } idx[i] = j; }
    const S = 3 + (e.uv ? 2 : 0) + (e.col ? 2 : 0), pos = new Float32Array(keep.length * 3), at = new Float32Array(keep.length * S);
    keep.forEach((i, j) => { for (let c = 0; c < 3; c++) { pos[j*3+c] = e.P[i*3+c]; at[j*S+c] = e.N[i*3+c]; } if (e.uv) { at[j*S+3] = e.U[i*2]; at[j*S+4] = e.U[i*2+1]; } if (e.col) { at[j*S+S-2] = e.C[i*4]; at[j*S+S-1] = e.C[i*4+3]; } });
    const xl = [1e9,1e9,1e9], xh = [-1e9,-1e9,-1e9]; for (let i = 0; i < pos.length; i++) { xl[i%3] = Math.min(xl[i%3], pos[i]); xh[i%3] = Math.max(xh[i%3], pos[i]); }
    const ext = Math.max(xh[0]-xl[0], xh[1]-xl[1], xh[2]-xl[2]) || 1, er = Math.min(.05, err * q / ext), wn = er / .08, wu = er / .012;   // the error counts from the part's own size; a normal may turn about 5 degrees, a texture slide about 1%
    let id2 = n < whole ? idx : MS.simplifyWithAttributes(idx, pos, 3, at, S, [wn, wn, wn].concat(e.uv ? [wu, wu] : [], e.col ? [er / .03, er / .03] : []), null, 0, er, lock ? ['LockBorder'] : [])[0];
    const re = new Int32Array(keep.length).fill(-1); let nv = 0; const ix = new Uint32Array(id2.length); for (let i = 0; i < id2.length; i++) { const a = id2[i]; if (re[a] < 0) re[a] = nv++; ix[i] = re[a]; } if (!nv) continue;
    const lo = [1e9,1e9,1e9], hi = [-1e9,-1e9,-1e9]; for (let a = 0; a < keep.length; a++) if (re[a] >= 0) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], pos[a*3+c]); hi[c] = Math.max(hi[c], pos[a*3+c]); }
    const P = new Uint16Array(nv * 4), N = new Int8Array(nv * 4), U = e.uv ? new Float32Array(nv * 2) : null, C = e.col ? new Uint8Array(nv * 4) : null, span = Math.max(hi[0]-lo[0], hi[1]-lo[1], hi[2]-lo[2]) || 1, v = new H.Vector3();
    for (let a = 0; a < keep.length; a++) { const b = re[a]; if (b < 0) continue; const i = keep[a]; for (let c = 0; c < 3; c++) { P[b*4+c] = Math.round((pos[a*3+c] - lo[c]) / span * 65535); N[b*4+c] = Math.round(e.N[i*3+c] * 127); if (C) C[b*4+c] = Math.min(255, Math.round(e.C[i*4+c] * 255)); }
      if (C) C[b*4+3] = Math.max(0, Math.min(255, Math.round(e.C[i*4+3] * 255)));   // how see-through a corner is (the thermostat's light bar fades out at its ends)
     
      if (U) { U[b*2] = e.U[i*2]; U[b*2+1] = e.U[i*2+1]; } v.set(pos[a*3], pos[a*3+1], pos[a*3+2]); if (e.M) v.applyMatrix4(new H.Matrix4().fromArray(e.M)); bb.expandByPoint(v); if (!J.mats[e.mi].x) cb.expandByPoint(v); }
    tri1 += ix.length / 3; verts += nv;
    J.parts.push({ m: e.mi, ro: e.ro, M: e.M, lo, span, P: put(P), N: put(N), U: U && put(U), C: C && put(C), I: put(nv < 65536 ? new Uint16Array(ix) : ix), w: nv < 65536 ? 2 : 4 }); }
  J.c = bb.getCenter(new H.Vector3()).toArray(); J.size = bb.getSize(new H.Vector3()).toArray(); if (own) J.cam = { c: cb.getCenter(new H.Vector3()).toArray(), size: cb.getSize(new H.Vector3()).toArray() };
  const js = new TextEncoder().encode(JSON.stringify(J)), pad = (4 - (js.length + 4) % 4) % 4, out = new Uint8Array(4 + js.length + pad + off); new DataView(out.buffer).setUint32(0, js.length + pad, true); out.set(js, 4); out.fill(32, 4 + js.length, 4 + js.length + pad);
  let q = 4 + js.length + pad; for (const b of bin) { out.set(b, q); q += b.length; } let s = ''; for (let i = 0; i < out.length; i += 0x8000) s += String.fromCharCode.apply(null, out.subarray(i, i + 0x8000));
  return { b: btoa(s), t0: Math.round(tri0), t1: tri1, verts, parts: J.parts.length, mats: J.mats.length, tex: J.tex.map(t => t.w + 'x' + t.h).join(' ') }; }"""

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('keys', nargs='*'); ap.add_argument('--root', default=str(REPO)); a = ap.parse_args(); OUT.mkdir(parents=True, exist_ok=True)
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *x): pass
    http.server.ThreadingHTTPServer.request_queue_size = 256
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=a.root)); threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chromium', args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']); pg = b.new_page(viewport={'width': 1180, 'height': 820})
        pg.route('**/__sp/*', lambda r: r.fulfill(path=str(LIB / r.request.url.rsplit('/', 1)[1]), headers={'content-type': 'text/javascript'}))
        pg.add_init_script("localStorage.setItem('shp_gate', JSON.stringify({u: 'bake'}))"); pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/pitch/assets/tour/index.html?studio=hub&part=nocord&ocppitch={HEAD}')
        pg.wait_for_function('window.__tour && window.__tour.MODELS', timeout=180000); pg.wait_for_timeout(2500)
        for k in a.keys or KEYS:
            for t, (err, tx) in TIERS.items():
                r = pg.evaluate(JS, [k, err * FINE.get(k, 1), tx, k in EDGES, k in FOLDS, WHOLE.get(k, 0)]); d = gzip.compress(base64.b64decode(r['b']), 9, mtime=0); (OUT / f'{k}.{t}.jpg').write_bytes(d)
                print(f"{k:8s} {t}  {r['t0']:7d} -> {r['t1']:6d} triangles  {r['parts']:3d} parts  {len(d)//1024:5d} KB  textures {r['tex']}", flush=True)
            if pathlib.Path(a.root).resolve() == REPO:   # (guard specs_copies_are_made_from_todays_models)
                m = json.loads(made.F.read_text()) if made.F.exists() else {}; c = made.sha(OUT / f"{'ocspot' if k == 'ocp' else k}.l.jpg")
                for n in (['ocp', 'ocspot'] if k == 'ocspot' else [k]): m.setdefault(n, {}).update(model=made.model(n), copy=c)
                made.F.write_text(json.dumps(m, indent=1, sort_keys=True) + '\n')
        b.close()
if __name__ == '__main__': main()
