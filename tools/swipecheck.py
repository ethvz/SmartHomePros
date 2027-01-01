#!/usr/bin/env python3
"""Finger swipes through every Fast Pitch product page, down to the last section and back up, on iPad, iPhone and the iPhone Duo.

Why (Ethan 2026-12-31): two swipe faults reached his real Duo and iPhones after every other check had passed. The guards run in WebKit, which cannot
be sent a finger, and no check had iOS's clock column (the Duo's 84 px right margin). This one sends real touch events (Chromium, through the
DevTools protocol) with the margins iOS reports written into the served pages, and looks where the page comes to rest after each swipe.

    ~/.shp-sweep/bin/python tools/swipecheck.py                    every size, every product page (about 25 minutes)
    ~/.shp-sweep/bin/python tools/swipecheck.py --quick            iPad, iPhone and the closed Duo; the four big product pages
    ~/.shp-sweep/bin/python tools/swipecheck.py --sizes duo-closed-strip --pages ocp,dbcp

It fails when a swipe falls back the other way, when the page comes to rest between two sections, when a page can no longer scroll, or when a swipe from three different spots moves nothing and no
live demo is under the finger. Where a live demo takes the finger on purpose (the Smart Hub's 3D Hub and mode buttons, the Vivint App's phone) it
says so and goes on. A swipe that took too long to count as a flick (a busy or slow computer: the Hub's 3D view at 2 frames a second) is tried
again and, if still slow, reported as NOT CHECKED: never read that as a pass. Run it on a quiet computer, and before a launch that touches
pitch/index.html, pitch/rb, pitch/pp, pitch/ipp, pitch/lp or nav/.
"""
import argparse, re, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent / 'sweep'))
import sweep   # (brings `silent` with it: the test browser makes no sound)
from playwright.sync_api import sync_playwright

UA_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'   # (what an iPad's Home Screen app reports)
# name: (width, height, phone, the margins iOS reports)
SIZES = {'ipad': (1180, 820, False, {}), 'ipad-up': (820, 1180, False, {}), 'ipad13': (1366, 1024, False, {}),
         'iphone': (390, 844, True, {'top': 47, 'bottom': 34}), 'iphone-side': (844, 390, True, {'left': 47, 'right': 47, 'bottom': 21}),
         'duo-closed-strip': (461, 678, True, {'right': 84, 'bottom': 34}), 'duo-closed': (382, 678, True, {'bottom': 34}),
         'duo-side-strip': (951, 669, True, {'right': 84, 'bottom': 34}), 'duo-side': (867, 669, True, {'bottom': 34}), 'duo-up': (669, 869, True, {'top': 82, 'bottom': 34})}
QUICK_SIZES = ['ipad', 'iphone', 'duo-closed-strip']; QUICK_PAGES = ['ocp', 'dbcp', 'therm', 'icp']
BOX = "[...document.querySelectorAll('.page.on .lpage')].find(e => e.scrollHeight > e.clientHeight + 50 && e.getBoundingClientRect().width > 0)"
# where the page stands once it has stopped moving: [scrollTop, the last section's stop, overflow-y, how many sections, does it rest on a section
# (at its top, inside one taller than the screen, or at the page's end)]
REST = "async () => { const b = %s; if (!b) return null; let y = -1, n = 0; for (let i = 0; i < 240 && n < 16; i++) { await new Promise(r => setTimeout(r, 50)); const t = Math.round(b.scrollTop); n = t === y && !b.style.overflowY && !b.__jt ? n + 1 : 0; y = t; }" \
       " const cs = [...b.children].filter(c => c.dataset.t && !c.hidden && c.offsetHeight), tops = cs.map(c => c.offsetTop), H = b.clientHeight, end = b.scrollHeight - H;" \
       " const on = y >= end - 45 || cs.some(c => { const m = parseFloat(getComputedStyle(c).scrollMarginTop) || 0, t = c.offsetTop - m, h = c.offsetHeight + m; return Math.abs(y - t) <= 45 || (h > H + 40 && y > t && y <= t + h - H + 45) || c.classList.contains('hum') && y < t + h; });" \
       " return [y, Math.min(end, Math.max(0, ...tops)), getComputedStyle(b).overflowY, tops.length, on]; }" % BOX
# is a live demo (or a control that is dragged) under the finger's path? Those take the finger on purpose
DEMO = "([x, y0, y1]) => { for (let i = 0; i <= 4; i++) { let e = document.elementFromPoint(x, y0 + (y1 - y0) * i / 4); for (; e; e = e.parentElement) { if (e.tagName === 'IFRAME' || e.tagName === 'CANVAS' || (e.matches && e.matches('.appemu, .dch, .cmp-s'))) return e.id || e.className || e.tagName;" \
       " if (getComputedStyle(e).touchAction === 'none') return (e.id || e.className) + ' (a control that is dragged)'; } } return ''; }"


def run(pw, size, pages):
    w, h, phone, V = SIZES[size]; out = []; bad = 0; slow = 0
    br = pw.chromium.launch(); ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, has_touch=True, is_mobile=phone, user_agent=sweep.UA_PHONE if phone else UA_MAC)
    page = ctx.new_page(); page.set_default_timeout(30000)
    def swap(route):   # (a test browser cannot fake env(): the pages are served with iOS's numbers in its place)
        try:
            r = route.fetch(); route.fulfill(response=r, body=re.sub(r'env\(safe-area-inset-(top|right|bottom|left)\s*(,[^()]*(\([^()]*\))?)?\)', lambda m: f'{V.get(m[1], 0)}px', r.text()))
        except Exception: pass
    page.route(re.compile(r'(\.html(\?[^/]*)?|nav/shpnav\.(css|js)(\?.*)?)$'), swap)
    sweep.sign_in(page); page.goto(sweep.BASE + 'pitch/index.html?art&sp3=0', timeout=60000); page.wait_for_timeout(4500)
    cdp = ctx.new_cdp_session(page)
    ids = page.evaluate("() => [...new Set(['ocp', 'dbcp', 'hub', 'therm', 'monitoring'].concat(Object.keys(PRB)).concat(typeof SENS !== 'undefined' ? SENS : []))]")
    if pages: ids = [i for i in ids if i in pages]

    def swipe(d, fx):   # one flick: d 1 = toward lower sections. Returns (where it rests, seconds the gesture took, demo under the finger)
        x = round(w * fx); y = round(h * (.78 if d > 0 else .25)); y1 = y - d * 8 * round(h * .06); demo = page.evaluate(DEMO, [x, y, y1]); t = time.time()
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
        for _ in range(8):
            y -= d * round(h * .06); cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y}]}); page.wait_for_timeout(16)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); t = time.time() - t
        return page.evaluate(REST), t, demo

    for k in ids:
        try:
            page.evaluate("k => ({ ocp: 1, dbcp: 1, hub: 1, therm: 1, monitoring: 1 })[k] ? go(k) : openPr(k)", k); page.wait_for_timeout(3500)
            r = page.evaluate(REST)
            if not r: out.append(f'-     {k}: no page of sections'); continue
            path = [r[0]]; notes = []; fails = []
            for d in (1, -1):
                for _ in range(r[3] + 4):
                    if (d > 0 and r[0] >= r[1] - 45) or (d < 0 and r[0] <= 5): break
                    p = r[0]; moved = False; demos = []; times = []
                    for fx in (.3, .08, .62, .3, .62):   # (three spots, then two more tries: a first swipe on a busy computer is often too slow to be a flick)
                        r, t, demo = swipe(d, fx); times.append(t)
                        if demo: demos.append(str(demo)[:40])
                        if d * (r[0] - p) > 40: moved = True; break
                        if d * (r[0] - p) < -40: break
                        if not demo and t < .45 and len(times) >= 3: break
                    way = 'down' if d > 0 else 'up'
                    if r[2] == 'visible': fails.append(f'the page can no longer scroll (after a swipe {way} at {p})')
                    if moved and not r[4]: fails.append(f'a swipe {way} at {p} left the page BETWEEN SECTIONS at {r[0]}')
                    if d * (r[0] - p) < -40: fails.append(f'a swipe {way} at {p} FELL BACK to {r[0]}')
                    elif not moved:
                        if demos: notes.append(f'{way} at {p}: a live demo takes the finger ({demos[0]})')
                        elif min(times) > .45: notes.append(f'{way} at {p}: NOT CHECKED, the swipe took {min(times):.1f} s here (computer too slow)'); slow += 1
                        else: fails.append(f'a swipe {way} at {p} moved nothing, from three spots')
                        page.evaluate("([p, d]) => { const b = %s; b.scrollTop = Math.max(0, p + d * b.clientHeight); }" % BOX, [p, d]); r = page.evaluate(REST)   # (step over it and go on)
                    path.append(r[0])
                path.append('|') if d > 0 else None
            bad += len(fails)
            out.append(('FAIL  ' if fails else 'note  ' if notes else 'ok    ') + f'{k}: ' + ' '.join(map(str, path)) + ''.join('\n        ' + f for f in fails + notes))
        except Exception as e:
            bad += 1; out.append(f'FAIL  {k}: the check itself broke: ' + str(e).split('\n')[0][:160])
    br.close(); return out, bad, slow


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--sizes'); ap.add_argument('--pages'); ap.add_argument('--quick', action='store_true'); a = ap.parse_args()
    sizes = a.sizes.split(',') if a.sizes else QUICK_SIZES if a.quick else list(SIZES); pages = a.pages.split(',') if a.pages else QUICK_PAGES if a.quick else None
    srv = sweep.serve(); bad = slow = 0
    with sync_playwright() as pw:
        for s in sizes:
            out, b, sl = run(pw, s, pages); bad += b; slow += sl
            print(f'== {s} {SIZES[s][0]}x{SIZES[s][1]} {SIZES[s][3] or ""}'); print('\n'.join(out)); sys.stdout.flush()
    srv.shutdown()
    print('SWIPE CHECK ' + ('FAILED: ' + str(bad) + ' faults' if bad else 'PASSED') + (f'; {slow} swipes NOT CHECKED (computer too slow: run it again when it is quiet)' if slow else ''))
    sys.exit(1 if bad else 2 if slow else 0)


if __name__ == '__main__':
    main()
