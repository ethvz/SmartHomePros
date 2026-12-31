#!/usr/bin/env python3
"""Makes the pictures that stand in for the live 3D in Fast Pitch's Specs sections, from the same small 3D models (bake.py):

  ~/.shp-sweep/bin/python tools/spec3d/turn.py

  pitch/assets/fs/t_<k>_<f|s>.webp   the product as Hardware (f) and Specs (s) show it. Everyone sees these first; live 3D takes their place
                                     without anything moving, because both are drawn at the same angle, distance and light.
  pitch/assets/spec3d/turn_<n>.jpg   iPhones and the Duo, which have no live 3D: STEPS small pictures of the turn between the two.
  the G line in sp3.js               each product's two angles, and where it stands in its square at each (written here).
Re-run after bake.py, then bump TV in sp3.js and FST in index.html.
turn_<n>.jpg: uint32 length of the JSON, the JSON {k: {o, l, f: [[at, length] ...], w, h}} (o / l: where the product's pictures are after the
JSON), then the pictures (WebP)."""
import base64, io, json, os, pathlib, re, struct, sys
from playwright.sync_api import sync_playwright
from PIL import Image
REPO = pathlib.Path(__file__).resolve().parents[2]; OUT = REPO / 'pitch/assets/spec3d'; FS = REPO / 'pitch/assets/fs'; sys.path[:0] = [str(REPO / 'tools/sweep'), str(REPO / 'tools/spec3d')]; os.chdir(REPO)
import sweep, made
STEPS, SQ, SHARP, SMALL = 15, 1600, 1200, 480
# (the Outdoor Camera has the same angles with and without the Spotlight: adding it only zooms)
# product: (Hardware: turn, tilt), (Specs: turn, tilt), roll. Hardware's labels point at spots on the product: change its angle and check them
POSE = {'ocp': ((-46, 6), (41, 7)), 'ocspot': ((-46, 6), (41, 7)), 'dbcp': ((-9, 0), (32, 4)), 'icp': ((0, 0), (-28, 16)), 'lock': ((-8, 3), (-32, 6)), 'therm': ((0, 0), (32, -12)),
        'plug': ((-40, 8), (28, 14)), 'keypad': ((0, 0), (-30, 6)), 'motion': ((0, 0), (-34, 8)), 'glass': ((0, 0), (-34, 6)), 'window': ((0, 0), (32, 6), 90), 'water': ((0, 88), (-30, 22)),
        'smokeco': ((0, 0), (-34, 14)), 'fire': ((0, 0), (-32, 8)), 'pendant': ((0, 0), (-32, 6)), 'fob': ((0, 0), (-32, 6)), 'chime': ((0, 0), (70, 6)), 'garage': ((0, 0), (-32, 8))}
PACKS = [['ocp', 'ocspot'], ['dbcp', 'chime', 'icp', 'lock'], ['therm', 'plug', 'keypad', 'motion', 'glass', 'window'], ['water', 'smokeco', 'fire', 'pendant', 'fob', 'garage']]

def webp(im, q): b = io.BytesIO(); im.save(b, 'WEBP', quality=q, alpha_quality=90, method=6); return b.getvalue()

def product(g, k):
    (y0, p0), (y1, p1), *r = POSE[k]; r = r[0] if r else 0; ims = []
    g.goto(sweep.BASE + f'pitch/assets/spec3d/index.html?k={k}&d=1'); g.wait_for_function('!!(window.SP3I && SP3I.pose(0, 0))', timeout=30000)
    for i in range(STEPS):
        t = i / (STEPS - 1); d = g.evaluate('([y, p, r]) => SP3I.pose(y, p, r).toDataURL()', [y0 + (y1 - y0) * t, p0 + (p1 - p0) * t, r]); ims.append(Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGBA'))
    bb = [m.getchannel('A').point(lambda v: 255 * (v > 24)).getbbox() for m in ims]; L, T, R, B = min(b[0] for b in bb) - 4, min(b[1] for b in bb) - 4, max(b[2] for b in bb) + 4, max(b[3] for b in bb) + 4
    still = 0
    for n, m, b in (('f', ims[0], bb[0]), ('s', ims[-1], bb[-1])):
        w, h = b[2] - b[0], b[3] - b[1]; q = min(1, SHARP / max(w, h)); d = webp(m.crop(b).resize((round(w * q), round(h * q)), Image.LANCZOS), 84); (FS / f't_{k}_{n}.webp').write_bytes(d); still += len(d)
    if k == 'ocspot': cam = [[round(v, 5) for v in g.evaluate('a => SP3I.where(...a)', list(a))] for a in ((y0, p0), (y1, p1))]
    q = SMALL / max(R - L, B - T); sz = (round((R - L) * q), round((B - T) * q)); f, body = [], b''
    for m in ims: d = webp(m.crop((L, T, R, B)).resize(sz, Image.LANCZOS), 74); f.append([len(body), len(d)]); body += d
    print(f'{k:8s} two stills {still / 1024:5.0f} KB   turn {len(body) / 1024:5.0f} KB', flush=True); fr = lambda b: [round(v / SQ, 5) for v in b]
    return {'l': len(body), 'f': f, 'w': sz[0], 'h': sz[1]}, body, {'a': fr(bb[0]), 'b': fr(bb[-1]), 'u': fr((L, T, R, B)), 'p': [y0, p0, y1, p1, r], **({'v': cam} if k == 'ocspot' else {})}, still

def main():
    sweep.PORT = 0; srv = sweep.serve(); tot = stills = 0; G = {}
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chromium', args=['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']); g = b.new_page(viewport={'width': SQ, 'height': SQ})
        for n, ks in enumerate(PACKS, 1):
            J, body = {}, b''
            for k in ks: j, d, G[k], s = product(g, k); G[k]['n'] = n; stills += s; j['o'] = len(body); J[k] = j; body += d
            js = json.dumps(J, separators=(',', ':')).encode(); d = struct.pack('<I', len(js)) + js + body; (OUT / f'turn_{n}.jpg').write_bytes(d); tot += len(d)
        b.close()
    srv.shutdown(); f = OUT / 'sp3.js'; s = f.read_text(); s, c = re.subn(r'(?m)^  const G = .*$', lambda m: '  const G = ' + json.dumps(G, separators=(',', ':')) + ';', s); assert c == 1; f.write_text(s); m = json.loads(made.F.read_text())
    for k in G: m[k]['turn'] = made.sha(OUT / f"{'ocspot' if k == 'ocp' else k}.l.jpg")   # (what these pictures show: guard specs_copies_are_made_from_todays_models)
    made.F.write_text(json.dumps(m, indent=1, sort_keys=True) + '\n')
    print(f'stills {stills / 1024:.0f} KB, {len(PACKS)} turn files {tot / 1024:.0f} KB')
if __name__ == '__main__': main()
