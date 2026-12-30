#!/usr/bin/env python3
"""Photographs the Smart Hub's recording booth (pitch/assets/emu) empty, for the backdrop of every other product's Specs section:
pitch/assets/spec3d/booth_w.webp (wide) and booth_t.webp (tall). A picture costs next to nothing; only the product itself is live 3D.
  ~/.shp-sweep/bin/python tools/spec3d/booth.py"""
import functools, http.server, io, pathlib, threading
from PIL import Image
from playwright.sync_api import sync_playwright
REPO = pathlib.Path(__file__).resolve().parents[2]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *x): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(REPO))); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(channel='chromium', args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
    for n, w, h, o in (('w', 1376, 1032, 1600), ('t', 800, 1300, 1000)):
        pg = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=2); pg.add_init_script("localStorage.setItem('shp_gate', JSON.stringify({u: 'bake'}))")
        pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/pitch/assets/emu/index.html'); pg.wait_for_function('window.__emu', timeout=60000); pg.wait_for_timeout(5000)
        pg.evaluate("() => { __emu.frame(1, 0); }"); pg.wait_for_timeout(2500)
        pg.evaluate("""() => { const E = __emu; for (const c of E.scene.children) if (c !== E.BOOTH && !c.isLight && !c.getObjectByProperty('isLight', true)) c.visible = false; E.hub.visible = false; E.stand.visible = false;
          E.scene.traverse(o => { if ((o.isPointLight || o.isSpotLight || o.isRectAreaLight)) { const c = o.color; if (Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) > .25) o.visible = false; } if (o.isMesh && o.material && (o.material.blending === 2)) o.visible = false; });
          E.frame(1, .001); }"""); pg.wait_for_timeout(1200)
        pg.evaluate("() => { const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0]; document.querySelectorAll('body *').forEach(e => e.style.setProperty('visibility', e === c ? 'visible' : 'hidden', 'important')); }")
        im = Image.open(io.BytesIO(pg.screenshot())).convert('RGB'); im.thumbnail((o, o * 2)); im.save(REPO / f'pitch/assets/spec3d/booth_{n}.webp', quality=72, method=6); print(n, im.size, (REPO / f'pitch/assets/spec3d/booth_{n}.webp').stat().st_size // 1024, 'KB')
    b.close()
