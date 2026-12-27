#!/usr/bin/env python3
"""Screenshots of every screen (same tour as sweep.py) at one size, for checking layouts by eye.

  ~/.shp-sweep/bin/python tools/sweep/shots.py 844x390                 iPhone landscape, all apps
  ~/.shp-sweep/bin/python tools/sweep/shots.py 844x390 --only recruit  one app
  ... --match why                                                       only screens whose name contains "why"
  ... --rail off                                                        iPads with the side bar hidden (on = shown, the default)
  ... --dom                                                             also write <screen>.json: suspected layout problems (domcheck.js)

Writes tools/sweep/last/shots/<WxH>[-railoff]/<app>-<screen>.png (WebKit, touch, 2x like a real iPhone/iPad).
"""
import argparse, json, os, re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import sweep
from playwright.sync_api import sync_playwright


# where the big visible pieces sit and how faded they are: the same answer three times running = the page has settled
SIG = """() => { let o = ''; for (const e of document.querySelectorAll('h1,h2,h3,p,button,[data-layer],section,img')) { const r = e.getBoundingClientRect();
  if (r.width && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth) { o += Math.round(r.left / 2) + ',' + Math.round(r.top / 2) + ',' + (+getComputedStyle(e).opacity).toFixed(1) + ';'; if (o.length > 6000) break; } } return o; }"""


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('size'); ap.add_argument('--only', choices=['dash', 'pitch', 'recruit'])
    ap.add_argument('--match', default=''); ap.add_argument('--scale', type=float, default=1)
    ap.add_argument('--rail', choices=['on', 'off'], default='on'); ap.add_argument('--dom', action='store_true')
    ap.add_argument('--phone', action='store_true', help='iPhone user agent at any size (the opened iPhone Duo)')
    ap.add_argument('--settle', type=float, default=0, help='extra seconds before each picture (to rule out timing noise)')
    ap.add_argument('--stable', action='store_true', help='wait until nothing on screen moves or fades before each picture (up to 14 s)')
    a = ap.parse_args(); w, h = map(int, a.size.lower().split('x')); phone = min(w, h) < 600 or a.phone
    out = sweep.OUT / 'shots' / (f'{w}x{h}' + ('-phone' if a.phone and min(w, h) >= 600 else '') + ('-railoff' if a.rail == 'off' else '')); out.mkdir(parents=True, exist_ok=True)
    dom = (Path(__file__).parent / 'domcheck.js').read_text() if a.dom else None
    apps = [a.only] if a.only else ['dash', 'pitch', 'recruit']
    srv = sweep.serve(); B = sweep.BASE; n = 0
    skip = [x for x in os.environ.get('SHOTS_SKIP', '').split(',') if x]
    want = lambda s: a.match.lower() in s.lower() and s not in skip
    def snap(page, name):
        nonlocal n
        if a.stable:
            last = None; same = 0
            for _ in range(20):
                try: sig = page.evaluate(SIG)
                except Exception: sig = None
                same = same + 1 if sig and sig == last else 0; last = sig
                if same >= 2: break
                page.wait_for_timeout(700)
        if a.settle: page.wait_for_timeout(int(a.settle * 1000))
        f = re.sub(r'[^\w.-]+', '_', name)
        if dom:
            try: (out / (f + '.json')).write_text(json.dumps(page.evaluate(dom), indent=1))
            except Exception as e: (out / (f + '.json')).write_text(json.dumps([{'k': 'error', 'msg': str(e)[:200]}]))
        for i in range(2):
            try: page.screenshot(path=str(out / (f + '.png')), scale='css' if a.scale < 2 else 'device', timeout=25000); n += 1; break
            except Exception as e: print('shot failed', name, str(e)[:80], flush=True)
    with sync_playwright() as pw:
        b = pw.webkit.launch()
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, device_scale_factor=2, user_agent=sweep.UA_PHONE if phone else sweep.UA_IPAD)
        ctx.add_init_script(f"try {{ localStorage.setItem('shpc_rail', '{a.rail}'); }} catch (e) {{}}")
        page = ctx.new_page(); page.set_default_timeout(20000); sweep.sign_in(page)
        if 'dash' in apps:
            if want('dash-top') or want('dashboard'):
                page.goto(B + 'index.html?pick&art'); page.wait_for_timeout(3000); snap(page, 'dash-top')
                page.evaluate("() => scrollTo(0, innerHeight)"); page.wait_for_timeout(800); snap(page, 'dash-scrolled')
            if want('dash-menu'):
                page.goto(B + 'index.html?pick&art'); page.wait_for_timeout(3000)
                page.evaluate("() => { const b = [...document.querySelectorAll('.shpn-rmn, .hbm')].find(e => e.offsetWidth); if (b) b.click(); }"); page.wait_for_timeout(1500); snap(page, 'dash-menu')
            # the Tools and the Dashboard's own pages, each from a fresh load
            for k in ['cal', 'calls', 'forum', 'doors', 'settings', 'ann', 'account']:
                if not want(f'dash-{k}'): continue
                page.goto(B + 'index.html?pick&art'); page.wait_for_timeout(3000)
                try: page.evaluate("k => window.shpcGo && shpcGo('shp:' + k)", k); page.wait_for_timeout(2000); snap(page, f'dash-{k}')
                except Exception: pass
        if 'pitch' in apps:
            page.goto(B + 'pitch/index.html?art'); page.wait_for_timeout(4000)
            if want('pitch-home'): snap(page, 'pitch-home')
            pages = page.evaluate("() => [...document.querySelectorAll('[id^=\"p-\"]')].map(e => e.id.slice(2)).filter(p => p !== 'home')")
            for p in pages:
                if not want(f'pitch-{p}'): continue
                page.evaluate("p => { location.hash = '#go=' + p; }", p); page.wait_for_timeout(1500); snap(page, f'pitch-{p}')
                tabs = page.evaluate("""() => [...document.querySelectorAll('#barRight button')].map(b => { const k = Object.keys(b.dataset).find(k => /tab$/i.test(k)); return k ? b.dataset[k] : null; }).filter(Boolean)""")
                for t in tabs[1:]:
                    page.evaluate("t => { const b = [...document.querySelectorAll('#barRight button')].find(b => Object.values(b.dataset).includes(t)); if (b) b.click(); }", t)
                    page.wait_for_timeout(1000); snap(page, f'pitch-{p}-{t}')
                page.evaluate("() => { location.hash = '#go=home'; }"); page.wait_for_timeout(500)
            if want('pitch-3d'):
                page.evaluate("() => { location.hash = '#go=3d'; }"); page.wait_for_timeout(6000); snap(page, 'pitch-3d')
        if 'recruit' in apps:
            page.goto(B + 'recruit/index.html?art'); page.wait_for_timeout(5000)
            proto = json.loads((sweep.ROOT / 'recruit' / 'proto.json').read_text())
            for x in dict.fromkeys(sweep.slug(v['name']) for v in proto['artboards'].values() if v.get('name')):
                if not x or not want(f'recruit-{x}'): continue
                page.evaluate("a => { location.hash = '#' + a; }", x)
                try: page.evaluate("() => Promise.race([FR.whenIdle ? FR.whenIdle() : null, new Promise(r => setTimeout(r, 8000))])")
                except Exception: pass
                page.wait_for_timeout(2500); snap(page, f'recruit-{x}')   # (the previous section is still fading out before this)
                if x == 'products':
                    for k in ['dbcp', 'shp2', 'lock', 'app']:
                        if not want(f'recruit-prod-{k}'): continue
                        try:
                            page.evaluate("k => FRPD.open(k)", k); page.wait_for_timeout(2500); snap(page, f'recruit-prod-{k}')
                            page.evaluate("() => { const i = document.querySelector('#frpd .fd-in'); if (i) i.scrollTop = i.clientHeight; }"); page.wait_for_timeout(1800); snap(page, f'recruit-prod-{k}-hl')
                            page.evaluate("() => FRPD.close()"); page.wait_for_timeout(800)
                        except Exception as e: print('frpd', k, str(e)[:80])
        b.close()
    srv.shutdown(); print(f'{n} screenshots in {out}')


if __name__ == '__main__':
    main()
