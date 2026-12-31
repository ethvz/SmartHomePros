#!/usr/bin/env python3
"""How much graphics memory the 3D Home asks for on each kind of screen, and whether that is inside its budget.
  ~/.shp-sweep/bin/python tools/house/memcheck.py [--only phone] [--base URL]
Counts every texture the scene holds (real size, format and mip chain), the geometry and the frame buffers. It is an estimate from
the scene itself, so it does not jump about like a browser's own numbers; the simulator or a real iPad has the last word."""
import argparse, functools, http.server, json, os, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
A = argparse.ArgumentParser(); A.add_argument('--day', action='store_true', help='the house opened in daylight'); A.add_argument('--only'); A.add_argument('--base'); A = A.parse_args()
# name: (css width, css height, pixel ratio, touch, budget in MB: at or below what the version before the Dec 2026 redesign used, so it only ever goes down)
DEV = {'phone': (390, 844, 3, True, 150), 'ipad-older': (810, 1080, 2, True, 245), 'ipad': (1180, 820, 2, True, 265), 'ipad-13': (1366, 1024, 2, True, 300), 'desktop': (1512, 900, 2, False, 345)}
JS = """() => { const T = __tour, H = T.THREE, seen = new Set(), by = {}, big = []; let geo = 0; const G = new Set();
  const bpp = t => { const f = t.format, i = t.image || {}; if(t.isCompressedTexture) return null; const k = t.type === H.HalfFloatType ? 8 : t.type === H.FloatType ? 16 : 4; return k; };
  const add = (t, o) => { if(!t || !t.isTexture || seen.has(t.source.uuid + t.format)) return; seen.add(t.source.uuid + t.format); let b = 0, w = 0, h = 0;
    if(t.isCompressedTexture || (t.mipmaps && t.mipmaps.length && t.mipmaps[0].data)){ const half = [37492, 37493, 33776, 33777, 35916, 36196].includes(t.format); for(const m of t.mipmaps) b += Math.max(m.data ? m.data.byteLength : 0, Math.ceil(m.width/4)*Math.ceil(m.height/4)*(half ? 8 : 16)); w = t.mipmaps[0].width; h = t.mipmaps[0].height; }
    else { const im = Array.isArray(t.image) ? t.image[0] : t.image; if(!im) return; w = im.videoWidth || im.width || 0; h = im.videoHeight || im.height || 0; b = w*h*bpp(t)*(t.generateMipmaps && !t.isRenderTargetTexture ? 1.333 : 1)*(Array.isArray(t.image) ? 6 : 1); }
    const k = t.isRenderTargetTexture ? 'reflections' : t.isCompressedTexture ? 'compressed pictures' : 'plain pictures'; by[k] = (by[k] || 0) + b; big.push([Math.round(b/1e5)/10, w + 'x' + h, k[0], (o.material && !Array.isArray(o.material) && o.material.name) || o.name || '']); };
  add(T.scene.environment, {}); add(T.scene.background, {});
  T.scene.traverse(o => { if(o.geometry && !G.has(o.geometry)){ G.add(o.geometry); for(const a of [...Object.values(o.geometry.attributes), o.geometry.index]) if(a) geo += (a.isInterleavedBufferAttribute ? 0 : a.array.byteLength); }
    for(const m of [].concat(o.material || [])) for(const v of [...Object.values(m), ...Object.values(m.uniforms || {}).map(u => u && u.value)]) add(v, o); });
  const c = T.renderer.domElement, px = c.width*c.height, aa = T.renderer.getContext().getContextAttributes().antialias; by.geometry = geo; by['frame buffers'] = px*4*2 + px*4 + (aa ? px*8*4 : 0);
  const mb = v => Math.round(v/1e5)/10; const out = {}; let s = 0; for(const k in by){ out[k] = mb(by[k]); s += by[k]; }
  return { total: mb(s), by: out, canvas: c.width + 'x' + c.height, textures: T.renderer.info.memory.textures, programs: T.renderer.info.programs.length, big: big.sort((a, b) => b[0] - a[0]).slice(0, 8) }; }"""
class Q(http.server.SimpleHTTPRequestHandler):
  def log_message(self, *a): pass
if not A.base:
  http.server.ThreadingHTTPServer.request_queue_size = 256   # (the default, 5, resets connections when a page asks for many files at once)
  s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT)); threading.Thread(target=s.serve_forever, daemon=True).start(); A.base = f'http://127.0.0.1:{s.server_address[1]}'
bad = 0
with sync_playwright() as pw:
  b = pw.chromium.launch(channel='chromium', args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
  c0 = b.new_context(); p0 = c0.new_page(); p0.goto(A.base + '/index.html?art', wait_until='domcontentloaded', timeout=45000)      # the demo sign-in, once; every screen size reuses it
  p0.wait_for_function("localStorage.getItem('shp_gate')", polling=300, timeout=45000); st = c0.storage_state(); c0.close()
  for n, (w, h, d, touch, lim) in DEV.items():
    if A.only and A.only not in n: continue
    cx = b.new_context(storage_state=st, viewport={'width': w, 'height': h}, screen={'width': w, 'height': h}, device_scale_factor=d, has_touch=touch, is_mobile=False); cx.add_init_script("if(%s) Object.defineProperty(navigator, 'maxTouchPoints', {get:() => 5});" % ('true' if touch else 'false'))
    pg = cx.new_page()
    pg.goto(A.base + '/pitch/assets/tour/index.html' + ('?day=1' if A.day else ''), timeout=45000); pg.wait_for_function('window.__warm && window.__tour', polling=300, timeout=60000); pg.wait_for_timeout(1500)
    r = pg.evaluate(JS); ok = r['total'] <= lim; bad += not ok; print(f"{n:11s} {r['total']:6.1f} MB of {lim}  {'ok ' if ok else 'OVER'}  {json.dumps(r['by'])}  canvas {r['canvas']}  programs {r['programs']}"); print('            ', r['big']); cx.close()
  b.close()
raise SystemExit(bad)
