#!/usr/bin/env python3
"""Turns the 3D Home's products into AR files (USDZ) for iPad/iPhone AR Quick Look.

Opens pitch/assets/tour in a headless browser, builds each product with the page's own MODELS (the same model the 3D Home
shows, true size in metres), swaps materials USDZ cannot carry for plain PBR ones, and writes pitch/assets/ar/<k>.usdz
plus pitch/assets/ar/ar.json (sizes and how each one mounts).

  ~/.shp-sweep/bin/python tools/ar/export.py [k ...]

Serves the repo itself on a free port. Re-run after changing a product's model.
"""
import argparse, functools, re, http.server, threading, base64, io, json, pathlib, shutil, subprocess, sys, tempfile, zipfile
from playwright.sync_api import sync_playwright
sys.path.append(str(pathlib.Path(__file__).resolve().parents[1])); import silent   # (no sound)

ROOT = pathlib.Path(__file__).resolve().parents[2]
LIB = pathlib.Path(__file__).resolve().parent / 'lib'
OUT = ROOT / 'pitch/assets/ar'

# The Smart Lock is left out: its model is both sides of a door (14 cm deep), which would stand off a wall in AR.
# how each product sits in the room: 'wall' (its back on a wall, facing out) or 'floor' (stands on the floor or a table)
MOUNT = {'hub': 'wall', 'keypad': 'wall', 'dbcp': 'wall', 'ocp': 'wall', 'ocspot': 'wall', 'therm': 'wall',
         'garage': 'wall', 'motion': 'wall', 'window': 'wall', 'glass': 'wall', 'smokeco': 'wall', 'fire': 'wall',
         'pendant': 'wall', 'plug': 'wall', 'chime': 'wall',
         'icp': 'floor', 'ysign': 'floor', 'water': 'floor', 'fob': 'floor', 'app': 'floor'}

JS = r"""
async (keys) => {
  const T = window.__tour, THREE = T.THREE;
  const { USDZExporter } = await import('/__ar/USDZExporter.js');
  /* USDZ carries MeshStandardMaterial only: give every other material a standard one that looks the same */
  const std = m => {
    if (m.isMeshStandardMaterial) {
      const s = m.isMeshPhysicalMaterial ? new THREE.MeshStandardMaterial() : m.clone();
      if (m.isMeshPhysicalMaterial) for (const p of ['color','map','roughness','metalness','roughnessMap','metalnessMap','normalMap','normalScale',
        'emissive','emissiveMap','emissiveIntensity','aoMap','alphaMap','opacity','transparent','side','name']) if (m[p] !== undefined) s[p] = m[p]?.clone && !m[p].isTexture ? m[p].clone() : m[p];
      return s; }
    const s = new THREE.MeshStandardMaterial({ name: m.name || '', roughness: .6, metalness: 0 });
    if (m.color) s.color.copy(m.color);
    if (m.map) s.map = m.map;
    if (m.isMeshBasicMaterial) { s.emissive = (m.color || new THREE.Color(1,1,1)).clone(); s.emissiveMap = m.map || null; s.color.set(0); s.roughness = 1; }
    if (m.transparent) { s.transparent = true; s.opacity = m.opacity; }
    if (m.alphaMap) s.alphaMap = m.alphaMap;
    s.side = m.side;
    return s; };
  /* the models are mostly unindexed triangles: share identical corners so each point is written once */
  const weld = g => {
    const A = g.attributes, names = Object.keys(A).filter(n => ['position','normal','uv','color'].includes(n)), n = A.position.count;
    const src = g.index ? Array.from(g.index.array) : [...Array(n).keys()];
    const map = new Map(), keep = [], idx = new Uint32Array(src.length);
    src.forEach((v, j) => {
      let key = ''; for (const nm of names) { const a = A[nm]; for (let c = 0; c < a.itemSize; c++) key += Math.round(a.getComponent(v, c) * 1e5) + ','; }
      let i = map.get(key); if (i === undefined) { i = keep.length; keep.push(v); map.set(key, i); } idx[j] = i; });
    const h = new THREE.BufferGeometry();
    for (const nm of names) { const a = A[nm], arr = new Float32Array(keep.length * a.itemSize);
      keep.forEach((v, i) => { for (let c = 0; c < a.itemSize; c++) arr[i * a.itemSize + c] = a.getComponent(v, c); });
      h.setAttribute(nm, new THREE.BufferAttribute(arr, a.itemSize)); }
    h.setIndex(new THREE.BufferAttribute(idx, 1));
    for (const gr of g.groups) h.addGroup(gr.start, gr.count, gr.materialIndex);
    if (!h.attributes.normal) h.computeVertexNormals();
    return h; };
  const out = {};
  for (const [k, mount] of keys) {
    let m;
    try { m = T.MODELS[k](); } catch (e) { out[k] = { err: String(e) }; continue; }
    const drop = [], W = new Map();
    m.traverse(o => {
      if (o.isLight || o.isSprite || o.isPoints || o.isLine) { drop.push(o); return; }
      if (!o.isMesh) return;
      if (o.material?.isShaderMaterial && !o.material.isMeshStandardMaterial) { o.material = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: .4 }); return; }
      o.material = Array.isArray(o.material) ? o.material.map(std) : std(o.material);
      if (o.geometry?.attributes?.position) { const u = o.geometry.uuid; if (!W.has(u)) W.set(u, weld(o.geometry)); o.geometry = W.get(u); }
      const mm = Array.isArray(o.material) ? o.material : [o.material];
      if (mm.every(x => x.transparent && x.opacity < .02)) drop.push(o);
    });
    drop.forEach(o => o.parent && o.parent.remove(o));
    const root = new THREE.Group(); root.add(m); root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
    /* wall: back on the plane (z = 0), centred; floor: bottom on the plane (y = 0), centred */
    if (mount === 'wall') m.position.add(new THREE.Vector3(-c.x, -c.y, -box.min.z));
    else m.position.add(new THREE.Vector3(-c.x, -box.min.y, -c.z));
    const ex = new USDZExporter();
    const buf = await ex.parseAsync(root, { quickLookCompatible: true, maxTextureSize: 1024,
      ar: { anchoring: { type: 'plane' }, planeAnchoring: { alignment: mount === 'wall' ? 'vertical' : 'horizontal' } } });
    let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    out[k] = { b64: btoa(s), size: [sz.x, sz.y, sz.z].map(v => Math.round(v * 1000)), mount };
  }
  return out; }
"""

def pack(raw, k):
    """three.js writes text USD (one file per part, big): flatten it into one binary .usdc with Apple's usdcat (macOS),
    zip it back with usdzip and run usdchecker --arkit. Without those tools the text version is kept."""
    if not (shutil.which('usdcat') and shutil.which('usdzip')):
        return raw
    with tempfile.TemporaryDirectory() as d:
        d = pathlib.Path(d)
        zipfile.ZipFile(io.BytesIO(raw)).extractall(d)
        # flattening writes texture paths as absolute temp paths: make them relative to the package again, then go binary
        subprocess.run(['usdcat', 'model.usda', '--flatten', '-o', 'flat.usda'], cwd=d, check=True)
        flat = (d / 'flat.usda').read_text()
        for pre in {str(d) + '/', str(d.resolve()) + '/'}:
            flat = flat.replace('@' + pre, '@')
        flat = re.sub(r'doc = """Generated from Composed Stage[^"]*"""', 'doc = "Smart Home Pros 3D Home model (tools/ar/export.py)"', flat)
        assert '@/' not in flat and '/private/' not in flat and '/var/folders' not in flat, 'local path left in ' + k
        (d / 'flat.usda').write_text(flat)
        subprocess.run(['usdcat', 'flat.usda', '-o', f'{k}.usdc'], cwd=d, check=True)
        tex = sorted(str(t.relative_to(d)) for t in (d / 'textures').glob('*')) if (d / 'textures').exists() else []
        subprocess.run(['usdzip', 'out.usdz', f'{k}.usdc', *tex], cwd=d, check=True, capture_output=True)
        if shutil.which('usdchecker'):
            c = subprocess.run(['usdchecker', '--arkit', 'out.usdz'], cwd=d, capture_output=True, text=True)
            if c.returncode:
                print(f'  {k}: usdchecker:', (c.stdout + c.stderr).strip().splitlines()[-3:])
        return (d / 'out.usdz').read_bytes()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('keys', nargs='*')
    a = ap.parse_args()
    keys = a.keys or list(MOUNT)
    OUT.mkdir(parents=True, exist_ok=True)
    meta_p = OUT / 'ar.json'
    meta = json.loads(meta_p.read_text()) if meta_p.exists() else {}
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    port = srv.server_address[1]
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = b.new_page(viewport={'width': 1180, 'height': 820})
        pg.route('**/__ar/*', lambda r: r.fulfill(path=str(LIB / r.request.url.rsplit('/', 1)[1].split('?')[0]),
                                                  headers={'content-type': 'text/javascript'}))
        pg.add_init_script("localStorage.setItem('shp_gate', JSON.stringify({u: 'ar-export'}))")
        pg.on('console', lambda m: m.type == 'error' and print('  page:', m.text[:200]))
        # ?studio= keeps the demo script out; any product works, the page builds them all
        # window.__tour is only set once every prod/<k>.js model has loaded (a slow machine: one more try)
        for n in range(3):
            try:
                pg.goto(f'http://127.0.0.1:{port}/pitch/assets/tour/index.html?studio=hub', wait_until='load')
                pg.wait_for_function('window.__tour && window.__tour.MODELS', timeout=180000)
                break
            except Exception:
                if n == 2: raise
                print('  page slow to load, trying again')
        res = pg.evaluate(JS, [[k, MOUNT[k]] for k in keys])
        b.close()
    bad = 0
    for k in keys:
        r = res.get(k, {})
        if 'err' in r or 'b64' not in r:
            print(f'{k}: FAILED {r.get("err")}'); bad += 1; continue
        data = pack(base64.b64decode(r['b64']), k)
        (OUT / f'{k}.usdz').write_bytes(data)
        meta[k] = {'mount': r['mount'], 'mm': r['size'], 'kb': round(len(data) / 1024)}
        print(f'{k}: {r["mount"]:5} {r["size"]} mm  {len(data)//1024} KB')
    meta_p.write_text(json.dumps(meta, indent=1, sort_keys=True) + '\n')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
