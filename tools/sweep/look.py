#!/usr/bin/env python3
"""Key-screen screenshots for design reviews (before / after a redesign), every iPad and iPhone size.

  ~/.shp-sweep/bin/python tools/sweep/look.py before
  ~/.shp-sweep/bin/python tools/sweep/look.py after --sizes 1180x820,390x844

Writes tools/sweep/last/look/<label>/<WxH>/<nn>-<screen>.png (WebKit, touch, 2x).
"""
import argparse, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import sweep
from playwright.sync_api import sync_playwright

SIZES = ['1180x820', '820x1180', '390x844', '844x390', '440x956', '956x440']

MENU = """() => { const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const c = [...document.querySelectorAll('.shpn-rmenu, .brand .hbm, .shpn-burger, .iph-bar > *, #menuBtn, .hb, [aria-label="Menu"]')]
    .filter(vis).find(e => e.matches('.shpn-rmenu, .brand .hbm, .shpn-burger, [aria-label="Menu"]') || /menu/i.test(e.textContent || ''));
  if (c) { c.click(); return c.className || c.tagName; } return null; }"""


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('label'); ap.add_argument('--sizes', default=','.join(SIZES)); ap.add_argument('--only', default='', help='dash | pitch | recruit')
    a = ap.parse_args()
    sweep.serve(); B = sweep.BASE
    with sync_playwright() as pw:
        b = pw.webkit.launch()
        for sz in a.sizes.split(','):
            w, h = map(int, sz.split('x')); phone = min(w, h) < 600
            out = sweep.OUT / 'look' / a.label / sz; out.mkdir(parents=True, exist_ok=True)
            ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, device_scale_factor=2,
                                user_agent=sweep.UA_PHONE if phone else sweep.UA_IPAD)
            page = ctx.new_page(); page.set_default_timeout(20000); sweep.sign_in(page)
            n = [0]
            def snap(name):
                page.screenshot(path=str(out / f'{name}.png'))
            def menu(name):
                try:
                    r = page.evaluate(MENU); page.wait_for_timeout(900); snap(name)
                    page.keyboard.press('Escape'); page.evaluate(MENU) if r else None; page.wait_for_timeout(600)
                except Exception as e: print(sz, name, e)
            want = lambda k: not a.only or a.only == k
            try:
              if want('dash'):
                page.goto(B + 'index.html?pick&art'); page.wait_for_timeout(3500); snap('dash-top')
                menu('dash-menu')
                page.goto(B + 'index.html?pick&art'); page.wait_for_timeout(2500)
                page.evaluate("() => { const s = document.scrollingElement; s.scrollTo(0, innerHeight * .9); }"); page.wait_for_timeout(900); snap('dash-scrolled')
              if want('pitch'):
                page.goto(B + 'pitch/index.html?art'); page.wait_for_timeout(4500); snap('pitch-home')
                menu('pitch-menu')
                page.goto(B + 'pitch/index.html?art#go=dbcp'); page.wait_for_timeout(3500); snap('pitch-doorbell')
                page.goto(B + 'pitch/index.html?art#go=packages'); page.wait_for_timeout(3000); snap('pitch-packages')
              if want('recruit'):
                page.goto(B + 'recruit/index.html?art'); page.wait_for_timeout(5500); snap('recruit-home')
                menu('recruit-menu')
                page.goto(B + 'recruit/index.html?art&s=1#why-vivint'); page.wait_for_timeout(4000); snap('recruit-why')
                page.goto(B + 'recruit/index.html?art&s=2#commission-calculator'); page.wait_for_timeout(3500); snap('recruit-calc')
            except Exception as e: print(sz, 'stopped:', e)
            ctx.close()
        b.close()
    print('done', sweep.OUT / 'look' / a.label)


if __name__ == '__main__':
    main()
