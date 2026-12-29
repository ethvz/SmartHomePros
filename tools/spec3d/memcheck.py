#!/usr/bin/env python3
"""How much graphics memory each product's 3D view in Specs asks for on each kind of screen, and whether it is inside its budget.
  ~/.shp-sweep/bin/python tools/spec3d/memcheck.py [product ...]
Counted from the scene itself (shapes, pictures, frame buffers), like tools/house/memcheck.py does for the 3D Home, so the two compare.
It is an estimate; a real iPad or iPhone has the last word. Also checks that nothing is left once Specs closes."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sweep')); os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
import sweep
from playwright.sync_api import sync_playwright
DEV = {'phone': (390, 844, 3, True, 12), 'ipad-older': (810, 1080, 2, False, 100), 'ipad': (1180, 820, 2, False, 100), 'ipad-13': (1366, 1024, 2, False, 100), 'computer': (1512, 900, 2, False, 100)}
GO = sys.argv[1:] or ['ocp', 'ocp1', 'dbcp', 'icp', 'lock', 'therm', 'plug', 'keypad', 'motion', 'glass', 'window', 'water', 'smokeco', 'fire', 'pendant', 'fob', 'chime']
sweep.PORT = 0; srv = sweep.serve(); bad = 0
with sync_playwright() as p:
    b = p.webkit.launch()
    for n, (w, h, d, ph, lim) in DEV.items():
        c = b.new_context(viewport={'width': w, 'height': h}, screen={'width': w, 'height': h}, device_scale_factor=d, has_touch=True, user_agent=sweep.UA_PHONE if ph else sweep.UA_IPAD); g = c.new_page(); sweep.sign_in(g); out = []
        for k in GO:
            g.goto('about:blank'); g.goto(sweep.BASE + f'pitch/index.html?art#go={k.replace("ocp1", "ocp")}/specs'); g.wait_for_timeout(2500)
            if k == 'ocp1': g.evaluate("() => { const b = [...document.querySelectorAll(`.page.on [data-specspot='1']`)].find(e => e.offsetWidth && !e.classList.contains('on')); if (!b) throw new Error('no Spotlight switch'); b.click(); }"); g.wait_for_timeout(700)
            g.evaluate("() => { const s = [...document.querySelectorAll('.page.on .fsp [data-fs=s]')].find(e => e.offsetWidth); if (s) s.click(); }")
            try: g.wait_for_function("() => window.SP3 && " + ("SP3.turn()" if ph else "SP3.state()"), timeout=15000)
            except Exception: out.append((k, None)); bad += 1; continue
            if ph:   # no 3D: the packed turn, and at most the canvas plus the next picture while it moves
                g.evaluate("() => { window.__m = 0; const f = () => { const t = SP3.turn(); if (t) { __m = Math.max(__m, t.w * t.h * 8); requestAnimationFrame(f); } }; f(); [...document.querySelectorAll('.page.on .fsp [data-fs=f]')].find(e => e.offsetWidth).click(); }"); g.wait_for_timeout(1500)
                h_, m_ = g.evaluate("() => [SP3.turn().held, __m]"); out.append((k, {'packed': h_ / 1048576, 'moving': m_ / 1048576, 'total': (h_ + m_) / 1048576})); g.evaluate("() => { document.querySelector('.page.on .lpage').scrollTop = 0; }"); g.wait_for_timeout(1300)
                if g.evaluate("() => !!SP3.turn()"): print(n, k, 'STILL HELD after Specs closed'); bad += 1
                continue
            m = g.evaluate("() => { const f = document.querySelector('.sp3 iframe'); return f.contentWindow.SP3I.mem(); }"); out.append((k, m))
            g.evaluate("() => { document.querySelector('.page.on .lpage').scrollTop = 0; }"); g.wait_for_timeout(1300)
            if g.evaluate("() => !!document.querySelector('.sp3 iframe')"): print(n, k, 'STILL OPEN after Specs closed'); bad += 1
        ok = [m['total'] for _, m in out if m]; big = max((x for x in out if x[1]), key=lambda x: x[1]['total']); bad += big[1]['total'] > lim
        print(f"{n:11s} {min(ok):5.1f} to {max(ok):5.1f} MB, most: {big[0]} {({a: round(v, 1) for a, v in big[1].items()})}  budget {lim}  {'ok' if big[1]['total'] <= lim else 'OVER'}", 'never showed: ' + ', '.join(k for k, m in out if not m) if any(not m for _, m in out) else '', flush=True); c.close()
    b.close()
srv.shutdown(); raise SystemExit(bool(bad))
