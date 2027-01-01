#!/usr/bin/env python3
"""The small page pictures of the desktop side bar (connect/desk/pv_*.webp + their places in connect/desk/pages.json).
Opens every page of this copy in WebKit at a computer's size with the bar out of the picture and packs them two across, one sheet per app.
Run it after a page's look changes:  ~/.shp-sweep/bin/python tools/desk_previews.py [main|pitch|recruit|tool]"""
import io, math, os, sys, functools, http.server, socketserver, threading
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import desk_pages
ROOT = desk_pages.ROOT; W, H = 1280, 800; CW, CH = 720, 450
TOOL = {'cal': 'cal', 'calls': 'calls', 'forum': 'forum', 'doors': 'doors', 'ann': 'ann', 'res': 'res', 'vid': 'videos', 'soc': 'social'}


def jobs():
    d = desk_pages.pages(); u = lambda a, s: 'pitch/index.html?art#go=' + s if a == 'pitch' else 'recruit/index.html?art#' + s
    return {'main': [('main:home', 'index.html?pick&art', ''), ('main:pitch', 'pitch/index.html?art', ''), ('main:recruit', 'recruit/index.html?art', '')],
            'tool': [('tool:' + k, 'index.html?pick&art', v) for k, v in TOOL.items()],
            'pitch': [('pitch:' + p['s'], u('pitch', p['s']), '') for p in d['pitch'] if p['s'] != 'birdseye'] + [('pitch:' + k, u('pitch', k), '') for k in desk_pages.MORE],   # (Bird's-eye view needs the internet's map)
            'recruit': [('recruit:' + p['s'], u('recruit', p['s']), '') for p in d['recruit'] if not p.get('ph')]}


def shoot(a):
    base, part = a; out = []
    from playwright.sync_api import sync_playwright
    import silent   # (no sound)
    with sync_playwright() as pw:
        b = pw.webkit.launch(); c = b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=1, service_workers='block')
        # the app at its full width, without any bar (as on a tablet with the bar hidden, less its floating buttons); fr_pos: Fast Recruit goes back to
        # where it last was on the same page instead of the section asked for
        c.add_init_script("try{sessionStorage.removeItem('fr_pos');localStorage.setItem('shpc_rail','off');Object.defineProperty(Navigator.prototype,'maxTouchPoints',{get:()=>5});addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='.shpn-rtg,.shpn-rmn,.shpn-rlg,.shpn-rail{display:none!important}';document.head.appendChild(s)})}catch(e){}")
        # every page is the sample copy (?art), frames too: one opened without it would sign the sample out
        js = open(os.path.join(ROOT, 'connect/poc/shp-data.js'), encoding='utf-8').read(); assert js.count('var ART = ') == 1
        c.route('**/poc/shp-data.js*', lambda r: r.fulfill(content_type='text/javascript', body=js.replace('var ART = ', 'var ART = true || ')))
        p = c.new_page(); p.goto(base + 'index.html?pick&art')
        for _ in range(60):
            if p.evaluate("()=>!!localStorage.getItem('shp_gate')&&document.body.classList.contains('pz-in-ok')"): break
            p.wait_for_timeout(250)
        p.wait_for_timeout(1500)
        p.evaluate("()=>{localStorage.setItem('shpc_dlsig','x');localStorage.setItem('shpc_a2hs','1');localStorage.setItem('shpc_betaok','art-owner');localStorage.setItem('shpc_autodl','0')}")
        for k, u, go in part:
            p.goto('about:blank'); p.goto(base + u); p.wait_for_timeout(2500)
            if u.split('?')[0] not in p.url: raise SystemExit('sent back to the sign-in: ' + k)
            try: p.evaluate("()=>document.fonts.ready.then(()=>1)")
            except Exception: pass
            if go: p.evaluate("g=>window.shpcGo&&shpcGo('shp:'+g)", go)
            p.wait_for_timeout(6000 if k == 'pitch:3d' else 2500)
            out.append((k, p.screenshot(type='png')))
        b.close()
    return out


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def main():
    want = sys.argv[1:] or ['main', 'tool', 'pitch', 'recruit']; J = jobs(); pv = dict(desk_pages.write().get('pv', {}))
    socketserver.ThreadingTCPServer.request_queue_size = 256   # (several browsers at once: the usual 5 turns files away)
    s = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT)); s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start(); base = 'http://127.0.0.1:%d/' % s.server_address[1]
    todo = [j for w in want for j in J[w]]; n = 6; got = {}
    with ProcessPoolExecutor(n) as ex:
        for r in ex.map(shoot, [(base, todo[i::n]) for i in range(n) if todo[i::n]]): got.update(r)
    for w in want:
        ks = [j[0] for j in J[w]]; rows = math.ceil(len(ks) / 2); sh = Image.new('RGB', (CW * 2, CH * rows))
        for i, k in enumerate(ks):
            sh.paste(Image.open(io.BytesIO(got[k])).convert('RGB').resize((CW, CH), Image.LANCZOS), (i % 2 * CW, i // 2 * CH)); pv[k] = ['pv_%s.webp' % w, i, rows]
        f = os.path.join(ROOT, 'connect/desk/pv_%s.webp' % w); sh.save(f, quality=68, method=6); print(os.path.basename(f), len(ks), 'pages', os.path.getsize(f) // 1024, 'KB')
    pv = {k: v for k, v in pv.items() if any(k == j[0] for l in J.values() for j in l)}; desk_pages.write(pv); s.shutdown()


if __name__ == '__main__': main()
