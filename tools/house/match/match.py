"""Put a 3D Home product model beside its official renders at the same camera angle.

  ~/.shp-sweep/bin/python tools/house/match/match.py <product> <folder of transparent PNG renders> <out folder> [--only text] [--base URL]

For every render it finds the camera (direction, tilt, distance, lens, framing) that lines the model's outline up with the render's,
then saves render | model | difference, and prints how much of the outline agrees (IoU). The renders are never copied into the repo.
Serves the repo itself; one headless browser."""
import sys, os, glob, json, base64, io, argparse, functools, http.server, threading
import numpy as np
from PIL import Image, ImageDraw, ImageChops
from playwright.sync_api import sync_playwright
A = argparse.ArgumentParser(); A.add_argument('product'); A.add_argument('refs'); A.add_argument('out'); A.add_argument('--only'); A.add_argument('--near', type=float, default=1.0); A.add_argument('--query', default='');   # --near: closest the camera may stand, in model sizes (a series is shot from one distance; too close fakes depth)
#   # e.g. '&ocppitch=10': pose a moving part like the picture
A.add_argument('--fresh', action='store_true'); A.add_argument('--hints', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hints.json')); A = A.parse_args()
os.makedirs(A.out, exist_ok=True)
FIT = 128; SHOW = 900
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..'))
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer.request_queue_size = 256   # (the default, 5, resets connections when a page asks for many files at once)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start(); BASE = f'http://localhost:{srv.server_address[1]}'
JS = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fit.js')).read()
def classes(im, n):                      # 0 = background, 1 = dark part, 2 = light part, 3 = coloured light, 4 = could be a glare on the dark part or shade on the light part
    im = im.copy(); k = n / max(im.size); im = im.resize((max(1, round(im.width*k)), max(1, round(im.height*k))), Image.LANCZOS)
    a = np.asarray(im).astype(float); lum = a[..., :3] @ [.2126, .7152, .0722]
    return im.size, np.where(a[..., 3] < 128, 0, np.where((a[..., :3].max(-1) > 150) & (a[..., :3].max(-1) - a[..., :3].min(-1) > 110), 3, np.where(lum < 85, 1, np.where(lum > 170, 2, 4)))).astype(int)
HINTS = json.load(open(A.hints)).get(A.product, {})   # render name part -> [azimuth, elevation (degrees), log scale, shift y]: a rough start for each
cams_f = os.path.join(A.out, 'cams.json'); cams = json.load(open(cams_f)) if os.path.exists(cams_f) and not A.fresh else {}
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chromium', args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']); pg = b.new_page(viewport={'width': 900, 'height': 900})
    pg.on('pageerror', lambda e: print('page error', e)); pg.goto(BASE + '/index.html?art', wait_until='domcontentloaded')   # the checks' demo account
    pg.wait_for_function("localStorage.getItem('shp_gate')", polling=300, timeout=45000)
    pg.goto(f'{BASE}/pitch/assets/tour/index.html?studio={A.product}{A.query}', timeout=45000)
    pg.wait_for_function('window.__studioReady', timeout=60000); pg.evaluate(f'window.__near = {float(np.log(A.near))}'); pg.evaluate(JS); print('gpu', pg.evaluate('__match.gpu()'), 'size', pg.title())
    rows = []
    for f in sorted(glob.glob(os.path.join(A.refs, '*.png'))):
        nm = os.path.basename(f)[:-4]
        if A.only and A.only not in nm: continue
        ref = Image.open(f).convert('RGBA'); bb = ref.getchannel('A').point(lambda v: 255 if v > 100 else 0).getbbox(); mg = round(max(bb[2] - bb[0], bb[3] - bb[1])*.05)
        ref = ref.crop((max(0, bb[0] - mg), max(0, bb[1] - mg), min(ref.width, bb[2] + mg), min(ref.height, bb[3] + mg))); ref.thumbnail((SHOW, SHOW), Image.LANCZOS)
        (w, h), c = classes(ref, FIT)
        r = pg.evaluate('([w,h,c,s,q]) => __match.fit(w,h,c,s,q)', [w, h, c.ravel().tolist(), cams[nm] if nm in cams and cams[nm][3] >= np.log(A.near) else None, next((v for k, v in HINTS.items() if k in nm), None)])
        if os.environ.get('MAPS'):
            pal = np.array([[0,0,0],[90,90,90],[255,255,255],[255,0,0],[0,90,200]], np.uint8); m = np.array(pg.evaluate('([w,h,p]) => __match.map(w,h,p)', [w, h, r['p']])).reshape(h, w)
            Image.fromarray(np.hstack([pal[c], pal[m]])).resize((w*8, h*4), 0).save(os.path.join(A.out, nm + '_map.png'))
        cams[nm] = r['p']; json.dump(cams, open(cams_f, 'w'), indent=1)
        shot = pg.evaluate('([w,h,p]) => __match.shot(w,h,p)', [ref.width, ref.height, r['p']])
        mod = Image.open(io.BytesIO(base64.b64decode(shot.split(',')[1]))).convert('RGBA')
        bg = Image.new('RGBA', ref.size, (150, 152, 155, 255)); L = Image.alpha_composite(bg, ref).convert('RGB'); R = Image.alpha_composite(bg, mod).convert('RGB')
        D = ImageChops.difference(L, R); a1, a2 = np.asarray(ref)[..., 3] > 128, np.asarray(mod)[..., 3] > 128; iou = (a1 & a2).sum() / max(1, (a1 | a2).sum())
        S = Image.new('RGB', (ref.width*3, ref.height + 20), (30, 30, 30))
        for i, x in enumerate((L, R, D)): S.paste(x, (i*ref.width, 20))
        q = r['p']; lab = f"{nm}   outline {iou*100:.2f}%   mean diff {np.asarray(D)[a1 | a2].mean():.1f}/255   az {q[0]*57.3:.1f} el {q[1]*57.3:.1f} roll {q[2]*57.3:.1f}"
        ImageDraw.Draw(S).text((6, 4), lab, fill=(255, 255, 255)); S.save(os.path.join(A.out, nm + '.jpg'), quality=90); print(lab, 'loss %.4f' % r['l'], flush=True)
    b.close()
