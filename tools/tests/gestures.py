#!/usr/bin/env python3
"""Baseline of every main gesture and navigation piece, on every screen size where it exists today (made 2026-12-29, before the iPhone /
upright iPad / Duo layout work). It performs the gesture in WebKit and checks that the app did what it does now, then prints a table.
A layout change must leave this table as it is: a gesture that stops working, or a navigation piece that disappears, fails here.

  PLAYWRIGHT_BROWSERS_PATH=$HOME/.pw-webkit ~/.shp-sweep/bin/python tools/tests/gestures.py [--only name[,name]] [--size iphone,ipad] [--root <checkout>] [--list]

Server, sign-in and sizes come from tools/sweep/sweep.py and tools/guards.py; the server takes a free port, so it never clashes.
Fingers are made up in the page (touch and pointer events together, like a real one), because WebKit under Playwright can only tap.
They cannot scroll by themselves: where iOS would scroll the page (flicks), the check moves the scroller with the finger."""
import argparse, sys, time, warnings
from pathlib import Path

HERE = Path(__file__).resolve().parent
warnings.simplefilter('ignore', SyntaxWarning)
sys.path[:0] = [str(HERE.parent), str(HERE.parent / 'sweep')]
import sweep, guards                                            # noqa: E402
from playwright.sync_api import sync_playwright                 # noqa: E402

ALL = ['iphone', 'iphone-landscape', 'duo-out', 'ipad-portrait', 'ipad', 'duo-up', 'duo']
BAR = ['ipad-portrait', 'ipad', 'duo-up', 'duo']                # the sizes with the side bar (shortest side 600+)
UPRIGHT_PHONE = ['iphone', 'duo-out']
CHECKS = []
KNOWN = {}                                                      # (name, size): why it fails today. Reported, does not fail the run


def check(*sizes):
    def deco(f): CHECKS.append((f.__name__, list(sizes) or ALL, f)); return f
    return deco


LIB = r"""(() => { if (window.__G) return; const W = ms => new Promise(r => setTimeout(r, ms)), at = (x, y) => document.elementFromPoint(x, y) || document.body;
  const touch = (el, n, pts, ch) => { const e = new Event(n, { bubbles: true, cancelable: true }), T = pts.map((p, i) => ({ identifier: i, target: el, clientX: p[0], clientY: p[1], pageX: p[0], pageY: p[1] }));
    e.touches = e.targetTouches = n === 'touchend' ? [] : T; e.changedTouches = ch ? ch.map(p => ({ identifier: 0, target: el, clientX: p[0], clientY: p[1] })) : T; el.dispatchEvent(e); };
  const ptr = (el, n, p, id) => { try { el.dispatchEvent(new PointerEvent(n, { bubbles: true, cancelable: true, isPrimary: id === 7, pointerId: id, pointerType: 'touch', button: n === 'pointermove' ? -1 : 0, buttons: n === 'pointerup' ? 0 : 1, clientX: p[0], clientY: p[1] })); } catch (e) {} };
  const TAPX = 'button, a, input, select, textarea, label, video, iframe, canvas, [role="button"], [onclick], [data-dial], .hot, .hsc, .bbtn, .ptitle, nav, .pdown, [data-name="Header"], .brand, .hsc, .tlw';
  window.__G = { W, at,
    // wait for a springing scroller to come to rest (a busy machine draws the spring slowly)
    async rest(q) { let a = null, n = 0; for (let i = 0; i < 50 && n < 4; i++) { await W(150); n = a !== null && Math.abs(q.scrollTop - a) < .6 ? n + 1 : 0; a = q.scrollTop; } },
    // one finger: down at a, along to b in ms, then up. el: where it lands (kept for the whole gesture, as on iOS)
    async drag(a, b, o) { o = o || {}; const el = o.el || at(a[0], a[1]), n = o.n || 10, ms = o.ms || 220; ptr(el, 'pointerdown', a, 7); touch(el, 'touchstart', [a]); if (o.hold) await W(o.hold);
      const t0 = performance.now(); for (let i = 1; i <= n; i++) { const p = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]; ptr(el, 'pointermove', p, 7); touch(el, 'touchmove', [p]); if (o.step) o.step(i / n);
        const due = t0 + ms * i / n - performance.now(); if (due > 0) await W(due); }
      if (o.stay) return el; ptr(el, 'pointerup', b, 7); touch(el, 'touchend', [], [b]); return el; },
    // two fingers around (x, y): from d0 apart to d1 apart (half distances)
    async pinch(x, y, d0, d1, el) { el = el || at(x, y); const P = d => [[x - d, y], [x + d, y]]; touch(el, 'touchstart', P(d0)); await W(20);
      for (let i = 1; i <= 8; i++) { touch(el, 'touchmove', P(d0 + (d1 - d0) * i / 8)); await W(20); } touch(el, 'touchend', [], P(d1)); },
    async tap2(x, y) { const el = at(x, y); for (let i = 0; i < 2; i++) { touch(el, 'touchstart', [[x, y]]); await W(10); touch(el, 'touchend', [], [[x, y]]); await W(30); } },
    async hold(el, ms, o) { const r = el.getBoundingClientRect(), p = [r.left + r.width / 2, r.top + r.height / 2]; ptr(el, 'pointerdown', p, 7); await W(ms); if (!(o && o.stay)) ptr(el, 'pointerup', p, 7); return p; },
    // a spot with nothing tappable under it, inside root
    free(root, o) { o = o || {}; const r = root.getBoundingClientRect(), x0 = Math.max(0, r.left), x1 = Math.min(innerWidth, r.right), y0 = Math.max(0, r.top), y1 = Math.min(innerHeight, r.bottom);
      const ok = (x, y) => { const e = document.elementFromPoint(x, y); if (!e || !root.contains(e)) return false; for (let q = e; q && q !== root; q = q.parentElement) if (q.matches(o.not || TAPX) || getComputedStyle(q).cursor === 'pointer') return false; return true; };
      for (const fy of o.fy || [.5, .42, .58, .34, .66, .26, .74, .18, .82, .9, .1]) for (const fx of o.fx || [.5, .4, .6, .3, .7, .2, .8, .12, .88]) { const x = x0 + (x1 - x0) * fx, y = y0 + (y1 - y0) * fy; if (ok(x, y)) return [x, y]; } return null; },
    see(e) { if (!e) return false; const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) return false; if (getComputedStyle(e).visibility === 'hidden') return false;
      let o = 1; for (let p = e; p && p.nodeType === 1; p = p.parentElement) o *= +getComputedStyle(p).opacity; return o > .05; },
    any(q) { return [...document.querySelectorAll(q)].some(__G.see); } }; })()"""


def go(page, url, ready=None, wait=1500):
    page.goto('about:blank'); page.goto(sweep.BASE + url, timeout=90000)
    if ready: page.wait_for_function(ready, timeout=60000)
    page.wait_for_timeout(wait); page.evaluate(LIB)


def pitch(page, where=''): go(page, 'pitch/index.html?art' + ('#go=' + where if where else ''), "() => document.documentElement.classList.contains('booted')", 3000)


def recruit(page, where=''):
    page.goto(sweep.BASE + 'nav/ver.js'); page.evaluate("() => sessionStorage.clear()")      # (or it reopens where it was left)
    go(page, 'recruit/index.html?art' + ('#' + where if where else ''), "() => window.FR && FR.snapshot().boot === 'ready' && FR.snapshot().nav === 'idle'", 3000)


def dash(page): go(page, 'index.html?pick&art', "() => !!document.querySelector('.hfeat .fs') && !!window.shpcGo && !!window.SHPZoom", 3000)


def until(page, js, ms=6000):
    try: page.wait_for_function(js, timeout=ms); return True
    except Exception as e:
        if guards.DIED.match(str(e).split('\n')[0]): raise
        return False


# ---- Fast Pitch ------------------------------------------------------------------------------------------------------------------

@check()
def pitch_home_swipe_changes_category(page):
    """Home: a sideways swipe on the tiles goes to the next / previous category."""
    pitch(page); a = page.evaluate("() => hcat")
    S = "([f, t]) => { const r = document.getElementById('p-home').getBoundingClientRect(), y = r.top + r.height * .5; return __G.drag([r.left + r.width * f, y], [r.left + r.width * t, y]); }"
    page.evaluate("async a => { await (" + S + ")(a); }", [.75, .25]); page.wait_for_timeout(900)
    b = page.evaluate("() => hcat")
    if b == a: return f'a swipe left stayed on {a}'
    page.evaluate("async a => { await (" + S + ")(a); }", [.25, .75]); page.wait_for_timeout(900)
    c = page.evaluate("() => hcat"); return None if c == a else f'a swipe right went to {c}, not back to {a}'


@check()
def pitch_edge_swipe_changes_product(page):
    """Product page: a swipe in from the right / left edge opens the next / previous product."""
    pitch(page, 'therm'); order = page.evaluate("() => [...document.querySelectorAll('#psheet .pi')].map(b => b.dataset.pk)"); i = order.index('therm')
    J = """async side => { const r = document.getElementById('stage').getBoundingClientRect(), NOT = 'button,a,input,select,textarea,[data-dial],#bar,#barRight,#psheet,:not(html):not(body)[class*="shpn"],#lyBox', x = side === 'r' ? r.right - 8 : r.left + 8;
      const y = [.5, .4, .6, .3, .7, .25, .8].map(f => r.top + r.height * f).find(y => { const e = document.elementFromPoint(x, y); return e && !e.closest(NOT); }); if (!y) return 'no free edge on side ' + side;
      await __G.drag([x, y], [side === 'r' ? x - r.width * .5 : x + r.width * .5, y]); return null; }"""
    m = page.evaluate(J, 'r')
    if m: return m
    want = order[(i + 1) % len(order)]
    if not until(page, "() => window.fpHere && fpHere().split('/')[0] === %r" % want): return f'the right edge swipe did not open {want} (on ' + page.evaluate("() => fpHere()") + ')'
    page.wait_for_timeout(1500); m = page.evaluate(J, 'l')
    if m: return m
    return None if until(page, "() => fpHere().split('/')[0] === 'therm'") else 'the left edge swipe did not go back to therm (on ' + page.evaluate("() => fpHere()") + ')'


@check()
def pitch_pinch_and_double_tap_zoom(page):
    """Product page: spreading zooms in, one finger pans, Zoom out resets; a double tap zooms to 2x and back."""
    pitch(page, 'ocp'); Z = "() => { const m = /scale\\(([\\d.]+)/.exec(document.getElementById('p-ocp').style.transform); return m ? +m[1] : 1; }"
    m = page.evaluate("async () => { const p = __G.free(document.getElementById('p-ocp')); if (!p) return 'no free spot'; window.__p = p; await __G.pinch(p[0], p[1], 60, 150); }")
    if m: return m
    page.wait_for_timeout(500); z = page.evaluate(Z)
    if z < 1.8: return f'spreading two fingers left the zoom at {z}'
    if not page.evaluate("() => __G.see(document.getElementById('zoomOut'))"): return 'no Zoom out button while zoomed'
    t0 = page.evaluate("() => document.getElementById('p-ocp').style.transform"); page.evaluate("async () => { const p = __p; await __G.drag(p, [p[0] - 60, p[1] - 40]); }")
    if page.evaluate("() => document.getElementById('p-ocp').style.transform") == t0: return 'one finger did not pan the zoomed page'
    page.evaluate("() => document.getElementById('zoomOut').click()"); page.wait_for_timeout(700); z = page.evaluate(Z)
    if z != 1: return f'Zoom out left the zoom at {z}'
    for want in (2, 1):
        page.evaluate("async () => { await __G.tap2(...__p); }"); page.wait_for_timeout(800); z = page.evaluate(Z)
        if abs(z - want) > .05: return f'a double tap gave {z}x, not {want}x'


@check()
def pitch_pinch_in_goes_home(page):
    """Product page: pinching in shrinks it back to Fast Pitch's home."""
    pitch(page, 'therm'); page.evaluate("async () => { const p = __G.free(document.getElementById('p-therm')) || [innerWidth / 2, innerHeight / 2]; await __G.pinch(p[0], p[1], 150, 60); }")
    return None if until(page, "() => cur === 'home'") else 'still on ' + page.evaluate("() => cur")


@check()
def pitch_flick_moves_one_section(page):
    """Product page: a short upward flick springs to the next section, a downward one back."""
    pitch(page, 'therm')
    F = """async d => { const b = document.getElementById('thScroll'), r = b.getBoundingClientRect(), y0 = b.scrollTop, y = r.top + r.height * .55, x = r.left + r.width * .5;
      await __G.drag([x, y], [x, y - d * 90], { el: b, ms: 130, n: 6, step: f => { b.scrollTop = y0 + d * 60 * f; } }); await __G.rest(b);
      const secs = [...b.children].filter(c => !c.hidden && c.offsetHeight && c.dataset.t); return [y0, b.scrollTop, secs.map(c => Math.max(0, c.offsetTop - (parseFloat(getComputedStyle(c).scrollMarginTop) || 0)))]; }"""
    y0, y1, tops = page.evaluate(F, 1)
    if y1 < y0 + 100 or min(abs(y1 - t) for t in tops) > 4: return f'a flick up went from {y0:.0f} to {y1:.0f}, sections at {[round(t) for t in tops[:4]]}'
    y2, y3, _ = page.evaluate(F, -1); return None if y3 < 6 else f'a flick down ended at {y3:.0f}, not the first section'


@check()
def pitch_section_menu_jumps(page):
    """Product page: the section menu (bottom row on iPhone, left rail on iPad) jumps to a section and lights it."""
    pitch(page, 'therm'); page.evaluate("() => { const b = [...document.querySelectorAll('#barRight .bbtn')]; b[Math.min(3, b.length - 1)].click(); }"); page.wait_for_timeout(2200)
    r = page.evaluate("() => { const b = [...document.querySelectorAll('#barRight .bbtn')], i = Math.min(3, b.length - 1), on = b.findIndex(x => x.classList.contains('on') || x.classList.contains('act')); return [b.length, i, on, document.getElementById('thScroll').scrollTop]; }")
    return None if r[0] > 3 and r[2] == r[1] and r[3] > 50 else f'{r[0]} buttons, tapped {r[1]}, lit {r[2]}, scrolled {r[3]:.0f}'


@check(*BAR)
def pitch_section_rail_scrub(page):
    """Product page, side rail only: sliding a finger down the section menu runs through the sections."""
    pitch(page, 'therm')
    page.evaluate("""async () => { const b = [...document.querySelectorAll('#barRight .bbtn')], c = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
      await __G.drag(c(b[0]), c(b[b.length - 2]), { ms: 700, n: 20 }); }"""); page.wait_for_timeout(1800)
    r = page.evaluate("() => { const b = [...document.querySelectorAll('#barRight .bbtn')]; return [b.findIndex(x => x.classList.contains('on') || x.classList.contains('act')), b.length - 2, document.getElementById('thScroll').scrollTop]; }")
    return None if r[2] > 300 and abs(r[0] - r[1]) <= 1 else f'let go on button {r[1]}, lit {r[0]}, scrolled {r[2]:.0f}'


@check()
def pitch_photo_gallery_swipe(page):
    """Product Overview: a sideways swipe in the middle goes through the photos; the dots follow."""
    pitch(page, 'ocp'); D = "() => [...document.querySelectorAll('#ocScroll .hg-dots i')].findIndex(d => d.classList.contains('on'))"
    if page.evaluate(D) != 0: return 'did not open on the first dot'
    S = "async ([a, b]) => { const h = document.querySelector('#ocScroll .hgw'), r = h.getBoundingClientRect(), p = __G.free(h, { fx: [a] }); const y = p ? p[1] : r.top + r.height * .5; await __G.drag([r.left + r.width * a, y], [r.left + r.width * b, y]); }"
    page.evaluate(S, [.7, .25]); page.wait_for_timeout(800); i = page.evaluate(D)
    if i != 1: return f'a swipe left lit dot {i}, not 1'
    page.evaluate(S, [.3, .75]); page.wait_for_timeout(800); i = page.evaluate(D); return None if i == 0 else f'a swipe right lit dot {i}, not 0'


@check()
def pitch_history_swipe(page):
    """Outdoor Camera Pro History: a sideways swipe switches Features | Footage (the guard's own check, on every size)."""
    return guards.camera_history_swipes_between_features_and_footage(page)


@check()
def pitch_hub_history_swipe(page):
    """Smart Hub History: a sideways swipe moves through its three panes."""
    pitch(page, 'hub/hist'); page.wait_for_timeout(1500)
    S = "async ([a, b]) => { const s = document.querySelector('#hbScroll .otab[data-t=hist]'), r = s.getBoundingClientRect(), y = r.top + r.height * .45; await __G.drag([r.left + r.width * a, y], [r.left + r.width * b, y]); }"
    x0 = page.evaluate("() => HB.x"); page.evaluate(S, [.75, .25]); page.wait_for_timeout(700); x1 = page.evaluate("() => HB.x")
    if x1 != x0 + 1: return f'a swipe left went from pane {x0} to {x1}'
    page.evaluate(S, [.25, .75]); page.wait_for_timeout(700); x2 = page.evaluate("() => HB.x"); return None if x2 == x0 else f'a swipe right ended on pane {x2}, not {x0}'


@check()
def pitch_about_videos_sign_swipe(page):
    """About | Videos | Yard Sign: a sideways swipe goes to the next / previous of the three."""
    pitch(page, 'about'); S = "async ([a, b]) => { const l = Math.max(0, document.getElementById('stage').getBoundingClientRect().left), w = innerWidth - l, y = innerHeight * .5; await __G.drag([l + w * a, y], [l + w * b, y]); }"   # (#screen is wider than an iPhone)
    page.evaluate(S, [.8, .25])
    if not until(page, "() => cur === 'videos'", 4000): return 'a swipe left on About went to ' + page.evaluate("() => cur")
    page.wait_for_timeout(900); page.evaluate(S, [.25, .8]); return None if until(page, "() => cur === 'about'", 4000) else 'a swipe right on Videos stayed on ' + page.evaluate("() => cur")


@check()
def pitch_compare_swipe_back(page):
    """Outdoor Camera Pro Compare with a brand open: a swipe to the right goes back to the brand picker."""
    pitch(page, 'ocp/cmp'); page.evaluate("() => { const b = [...document.querySelectorAll('#p-ocp [data-oc]')].find(e => e.dataset.oc !== 'pick' && e.offsetWidth); if (b) b.click(); }")
    page.wait_for_timeout(1500)
    if not page.evaluate("() => OC.arlo && !document.getElementById('ocArlo').hidden"): return 'could not open a brand'
    page.evaluate("async () => { const b = document.getElementById('ocArlo'), r = b.getBoundingClientRect(), y = Math.max(r.top, 0) + Math.min(r.height, innerHeight) * .5; await __G.drag([r.left + r.width * .3, y], [r.left + r.width * .75, y], { ms: 260 }); }")
    return None if until(page, "() => !OC.arlo || document.getElementById('ocArlo').hidden", 4000) else 'the brand stayed open'


@check()
def pitch_arrow_keys_change_product(page):
    """Product page: the Right / Left arrow keys open the next / previous product."""
    pitch(page, 'dbcp'); o = page.evaluate("() => [...document.querySelectorAll('#psheet .pi')].map(b => b.dataset.pk)"); n = o[(o.index('dbcp') + 1) % len(o)]
    page.keyboard.press('ArrowRight')
    if not until(page, "() => fpHere().split('/')[0] === %r" % n): return 'Right arrow did not open ' + n
    page.wait_for_timeout(1500); page.keyboard.press('ArrowLeft'); return None if until(page, "() => fpHere().split('/')[0] === 'dbcp'") else 'Left arrow did not go back'


@check()
def pitch_3d_home_drag_turns_and_wheel_zooms(page):
    """3D Home: dragging turns the house, the wheel / a pinch moves nearer. (A mouse stands in: the 3D view only takes real pointers.)"""
    pitch(page, '3d'); fr = None
    for _ in range(80):
        fr = next((f for f in page.frames if '/tour/' in f.url), None)
        if fr and fr.evaluate("() => !!(window.__tour && __tour.camera && __tour.controls && __tour.controls.enabled && document.querySelector('#loading.done'))"): break
        page.wait_for_timeout(1000)
    else: return 'the 3D Home did not load'
    page.wait_for_timeout(2500); P = "() => { const p = __tour.camera.position, t = __tour.controls.target; return [Math.atan2(p.x - t.x, p.z - t.z), p.distanceTo(t)]; }"
    a = fr.evaluate(P); w, h = page.viewport_size['width'], page.viewport_size['height']
    for y in (h * .5, h * .5 - 60, h * .5 + 65):        # (a drag that starts on a product's ring belongs to the ring: the next spot)
        x = w * .55; page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x + min(160, w * .3), y, steps=8); page.mouse.up(); page.wait_for_timeout(1500); b = fr.evaluate(P)
        if abs(b[0] - a[0]) >= .05: break
    else: return f'a drag did not turn the house ({a[0]:.2f} to {b[0]:.2f})'
    page.mouse.wheel(0, -400); page.wait_for_timeout(1500); c = fr.evaluate(P); return None if abs(c[1] - b[1]) > .05 else f'the wheel did not move nearer ({b[1]:.2f} to {c[1]:.2f})'


# ---- Fast Pitch and Fast Recruit home: pinch to the Dashboard ---------------------------------------------------------------------

def to_dash(page, app):
    held = []; page.route('**/index.html?pick*', lambda r: held.append(r))   # (the real Dashboard would sign the test out: only that it is asked for counts)
    page.evaluate("async () => { const s = document.getElementById('stage') || document.body; await __G.pinch(innerWidth / 2, innerHeight / 2, Math.min(200, innerWidth * .42), Math.min(80, innerWidth * .16), s); }")
    for _ in range(60):
        if held: break
        page.wait_for_timeout(100)
    for r in held:
        try: r.abort()
        except Exception: pass
    return None if held else f'the pinch on {app} home did not go to the Dashboard'


@check()
def pitch_home_pinch_to_dashboard(page):
    """Fast Pitch home: pinching in goes to the Dashboard."""
    pitch(page); return to_dash(page, 'Fast Pitch')


@check()
def recruit_home_pinch_to_dashboard(page):
    """Fast Recruit home: pinching in goes to the Dashboard."""
    recruit(page, 'recruiting-home'); return to_dash(page, 'Fast Recruit')


# ---- Fast Recruit ----------------------------------------------------------------------------------------------------------------

PG = "() => FR.snapshot().page"
FREE = "(() => { return __G.free(document.body, { fy: [.5, .6, .4, .7, .3], not: 'button,a,input,select,textarea,label,.hot,.hsc,[role=\"button\"],[onclick],[data-name=\"Header\"],nav,.pdown,.navmenu,.zoomout' }) || [innerWidth / 2, innerHeight / 2]; })()"


@check()
def recruit_swipe_between_pages(page):
    """Main pages: a sideways swipe goes to the next / previous page."""
    recruit(page, 'why-vivint'); a = page.evaluate(PG)
    S = "async ([a, b]) => { const p = " + FREE + "; await __G.drag([innerWidth * a, p[1]], [innerWidth * b, p[1]], { ms: 260 }); }"
    page.evaluate(S, [.8, .3])
    if not until(page, "() => FR.snapshot().nav === 'idle' && FR.snapshot().page !== %r" % a): return f'a swipe left stayed on {a}'
    b = page.evaluate(PG); page.wait_for_timeout(1200); page.evaluate(S, [.3, .8])
    return None if until(page, "() => FR.snapshot().nav === 'idle' && FR.snapshot().page === %r" % a) else f'a swipe right on {b} did not go back to {a}'


@check()
def recruit_pinch_in_goes_home(page):
    """Any page but Home: pinching in goes to Fast Recruit's Home."""
    recruit(page, 'experience'); a = page.evaluate(PG); page.evaluate("async () => { const p = " + FREE + "; await __G.pinch(p[0], p[1], 150, 60); }")
    return None if until(page, "() => FR.snapshot().nav === 'idle' && (FR.snapshot().at || {}).fn === 'Main.dc.html'") else f'still on {page.evaluate(PG)} (from {a})'


@check()
def recruit_pinch_and_double_tap_zoom(page):
    """Pages: spreading zooms, one finger pans, Zoom out resets; a double tap zooms and resets."""
    recruit(page, 'why-vivint'); Z = "() => FR.snapshot().zoom"; page.evaluate("async () => { window.__p = " + FREE + "; await __G.pinch(__p[0], __p[1], 60, 130); }"); page.wait_for_timeout(500); z = page.evaluate(Z)
    if z < 1.5: return f'spreading left the zoom at {z}'
    if not page.evaluate("() => __G.see(document.querySelector('.zoomout.on'))"): return 'no Zoom out pill while zoomed'
    page.evaluate("() => document.querySelector('.zoomout').click()"); page.wait_for_timeout(1500); z = page.evaluate(Z)
    if z != 1: return f'Zoom out left the zoom at {z}'
    page.evaluate("async () => { await __G.tap2(...__p); }"); page.wait_for_timeout(700); z = page.evaluate(Z)
    if z < 1.5: return f'a double tap left the zoom at {z}'
    page.evaluate("async () => { const p = " + FREE + "; await __G.tap2(...p); }"); page.wait_for_timeout(700); z = page.evaluate(Z); return None if z == 1 else f'the second double tap left the zoom at {z}'


@check()
def recruit_edge_swipe_opens_menu_and_drag_closes(page):
    """A swipe in from the left edge pulls the menu open; dragging it left closes it."""
    recruit(page, 'why-vivint')
    page.evaluate("async () => { const l = Math.max(0, (window.SHPNav && SHPNav.railW()) || 0), y = innerHeight * .55; await __G.drag([l + 6, y], [l + Math.min(260, innerWidth * .7), y], { ms: 260 }); }"); page.wait_for_timeout(700)
    if page.evaluate("() => FR.snapshot().ui") != 'menu': return 'the edge swipe did not open the menu'
    page.evaluate("async () => { const p = document.querySelector('.dw .dw-panel') || document.querySelector('.dw'), r = p.getBoundingClientRect(), y = r.top + r.height * .6; await __G.drag([r.left + r.width * .85, y], [r.left + r.width * .1, y], { ms: 220 }); }"); page.wait_for_timeout(900)
    u = page.evaluate("() => FR.snapshot().ui"); return None if u == 'none' else 'dragging the menu left did not close it (' + str(u) + ')'


FLICK = """async ([id, d]) => { const s = document.getElementById(id); if (!s) return null; let q = s.parentElement; while (q && !q.__springTo) q = q.parentElement; if (!q) return null;
  const k = q.getBoundingClientRect().height / q.clientHeight, y0 = q.scrollTop, x = innerWidth * .5, y = innerHeight * .6;
  await __G.drag([x, y], [x, y - d * 160], { el: s, ms: 130, n: 8, step: f => { q.scrollTop = y0 + d * 150 / k * f; } }); await __G.rest(q);
  return [...q.querySelectorAll('section[id^="sec-"]')].map(e => [e.id, Math.round(e.getBoundingClientRect().top)]); }"""


@check()
def recruit_flick_moves_one_section(page):
    """Pages: a flick on the first section springs onto the next one, and a flick back returns."""
    recruit(page, 'why-vivint'); ids = page.evaluate("() => [...document.querySelectorAll('section[id^=\"sec-\"]')].map(e => e.id)")
    if len(ids) < 2: return 'no sections'
    r = page.evaluate(FLICK, [ids[0], 1])
    if not r: return 'no scroller'
    if abs(dict(map(tuple, r))[ids[1]]) > 80: return f'a flick up left {ids[1]} at {dict(map(tuple, r))[ids[1]]}'
    r = dict(map(tuple, page.evaluate(FLICK, [ids[1], -1]))); return None if abs(r[ids[0]]) <= 80 else f'a flick down left {ids[0]} at {r[ids[0]]}'


@check()
def recruit_hold_page_link_lists_sections(page):
    """Holding a page's link (header on iPad and sideways iPhone, bottom bar upright) opens that page's sections."""
    recruit(page, 'why-vivint')
    r = page.evaluate("""async () => { const f = [...document.querySelectorAll('#pfoot .ph-l')].filter(__G.see), h = [...document.querySelectorAll('.board .hot[data-name^="("]')].filter(__G.see), el = [...f, ...h].find(e => /Experience/.test(e.textContent) || /Experience/.test(e.dataset.name || '')) || f[1] || h[1];
      if (!el) return 'no page link'; await __G.hold(el, 700); await __G.W(300); return FR.snapshot().ui === 'quickmenu' ? null : 'holding ' + el.textContent.trim() + ' opened ' + FR.snapshot().ui; }"""); return r


@check()
def recruit_section_scrub(page):
    """Sliding along the section rail (iPad, Duo open, sideways iPhone) or the header's dots (upright iPhone, Duo closed) runs through the sections."""
    recruit(page, 'why-vivint')
    r = page.evaluate("""async () => { const dots = [...document.querySelectorAll('#phdr .ph-prog b')].filter(__G.see), L = [...document.querySelectorAll('.board nav a[href^="#sec-"]')].filter(a => a.offsetHeight && __G.see(a)), b = dots.length > 1 ? dots : L; if (b.length < 3) return 'no rail or dots (' + dots.length + ', ' + L.length + ')';
      const c = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }; const s = document.querySelector('section[id^="sec-"]'), y0 = s.getBoundingClientRect().top;
      await __G.drag(c(b[0]), c(b[b.length - 2]), { el: b[0], ms: 700, n: 20 }); await __G.W(1800); const d = y0 - s.getBoundingClientRect().top; return d > innerHeight ? null : 'the page moved only ' + Math.round(d) + 'px'; }"""); return r


@check()
def recruit_arrow_keys(page):
    """Right / Left arrow keys change page, Down / Up change section."""
    recruit(page, 'why-vivint'); a = page.evaluate(PG); page.keyboard.press('ArrowRight')
    if not until(page, "() => FR.snapshot().nav === 'idle' && FR.snapshot().page !== %r" % a): return 'Right arrow stayed on ' + a
    page.wait_for_timeout(1000); page.keyboard.press('ArrowLeft')
    if not until(page, "() => FR.snapshot().nav === 'idle' && FR.snapshot().page === %r" % a): return 'Left arrow did not go back'
    page.wait_for_timeout(1000); s = page.evaluate("() => FR.snapshot().section"); page.keyboard.press('ArrowDown')
    return None if until(page, "() => FR.snapshot().section !== %r" % s) else 'Down arrow stayed on ' + str(s)


# ---- Dashboard -------------------------------------------------------------------------------------------------------------------

@check()
def dash_pinch_and_double_tap_zoom(page):
    """Dashboard: a double tap zooms to 2x and back, spreading zooms, Zoom out resets."""
    dash(page); Z = "() => SHPZoom.z"
    m = page.evaluate("async () => { window.__p = __G.free(document.querySelector('main.app')); if (!__p) return 'no free spot'; await __G.tap2(...__p); }")
    if m: return m
    page.wait_for_timeout(600); z = page.evaluate(Z)
    if abs(z - 2) > .05: return f'a double tap gave {z}x'
    page.evaluate("async () => { await __G.tap2(...__p); }"); page.wait_for_timeout(600); z = page.evaluate(Z)
    if z != 1: return f'the second double tap left {z}x'
    page.evaluate("async () => { await __G.pinch(__p[0], __p[1], 60, 130); }"); page.wait_for_timeout(400); z = page.evaluate(Z)
    if z < 1.5: return f'spreading left {z}x'
    if not page.evaluate("() => __G.see(document.querySelector('.shpn-zout.on'))"): return 'no Zoom out pill'
    page.evaluate("() => document.querySelector('.shpn-zout').click()"); page.wait_for_timeout(600); z = page.evaluate(Z); return None if z == 1 else f'Zoom out left {z}x'


@check()
def dash_banner_swipe_and_story_gestures(page):
    """The featured banner swipes to the next one; a tap opens it full screen, where a swipe goes on and a swipe down closes."""
    dash(page); B = "() => +(document.querySelector('.hfeat .fs.on') || {dataset: {}}).dataset.j"; a = page.evaluate(B)
    page.evaluate("async () => { const e = document.querySelector('.hfeat .fs.on'), r = e.getBoundingClientRect(), y = r.top + r.height / 2; await __G.drag([r.left + r.width * .7, y], [r.left + r.width * .3, y], { el: e }); }"); page.wait_for_timeout(900)
    b = page.evaluate(B)
    if b == a: return f'a swipe on the banner stayed on {a}'
    page.wait_for_timeout(500); page.evaluate("() => document.querySelector('.hfeat .fs.on').click()"); page.wait_for_timeout(900)
    r = page.evaluate("""async () => { const st = [...document.querySelectorAll('.on')].find(e => e.querySelector('.nav.nx') && e.querySelector('.nav.pv')); if (!st) return 'a tap on the banner opened no story';
      const pic = () => { const i = [...st.querySelectorAll('img')].find(__G.see); return (i ? i.src : '') + st.textContent.slice(0, 200); }, x = innerWidth / 2, y = innerHeight * .4, el = document.elementFromPoint(x, y), p0 = pic();
      await __G.drag([x + 60, y], [x - 60, y], { el, ms: 160 }); await __G.W(700); if (pic() === p0) return 'a swipe in the story did not go to the next one'; if (!st.classList.contains('on')) return 'the swipe closed the story';
      await __G.drag([x, y], [x, y + 200], { ms: 200 }); await __G.W(700); return st.classList.contains('on') ? 'a swipe down did not close the story' : null; }"""); return r


@check()
def dash_hold_edits_home(page):
    """Holding a Dashboard tile starts Edit home (tiles can be moved and resized)."""
    dash(page); return page.evaluate("async () => { const c = document.querySelector('main.app .card'); await __G.hold(c, 800); await __G.W(400); const on = document.body.classList.contains('wedit'); return on ? null : 'holding an app tile did not start Edit home'; }")


@check()
def dash_calendar_swipe(page):
    """Calendar Tool: a sideways swipe goes to the next / previous month, week or day."""
    dash(page); page.evaluate("() => shpcGo('shp:cal')"); page.wait_for_timeout(1500)
    r = page.evaluate("""async () => { const w = document.querySelector('.wov.on'); if (!w) return 'the calendar did not open'; const t = () => [...w.querySelectorAll('h1,h2,h3,b,strong,button')].filter(__G.see).map(e => e.textContent.trim()).join('|') + w.textContent.replace(/\\s+/g, ' ').slice(0, 600), r = w.querySelector('.wp').getBoundingClientRect(), y = r.top + r.height * .6;
      const a = t(); await __G.drag([r.left + r.width * .75, y], [r.left + r.width * .3, y]); await __G.W(900); const b = t(); if (a === b) return 'a swipe left changed nothing'; await __G.drag([r.left + r.width * .3, y], [r.left + r.width * .75, y]); await __G.W(900); return t() === a ? null : 'a swipe right did not come back'; }"""); return r


@check()
def dash_notifications_swipe(page):
    """Notifications: a sideways swipe on the panel goes to the next pill."""
    dash(page); page.evaluate("() => shpcGo('shp:wn')"); page.wait_for_timeout(1500)
    r = page.evaluate("""async () => { const x = document.querySelector('.annx.on'); if (!x) return 'Notifications did not open'; const T = () => (x.querySelector('button[data-t][aria-selected="true"]') || x.querySelector('button[data-t].on') || { dataset: {} }).dataset.t;
      const p = [...x.querySelectorAll('[role=tabpanel]')].find(__G.see), r = p.getBoundingClientRect(), a = T(), y = Math.max(r.top, 0) + Math.min(r.height, innerHeight - r.top) * .5; await __G.drag([r.left + r.width * .25, y], [r.left + r.width * .8, y]); await __G.W(900); const b = T(); return a && b && a !== b ? null : 'a swipe right stayed on ' + a; }"""); return r


@check()
def dash_contacts_pinch_and_swipe_down_close(page):
    """Contacts Tool: pinching in closes it, and so does a swipe down from its header."""
    dash(page)
    for how in ('pinch', 'swipe down'):
        page.evaluate("() => shpcGo('shp:calls')"); page.wait_for_timeout(1500)
        if not page.evaluate("() => !!document.querySelector('.mc.on')"): return 'Contacts did not open'
        if how == 'pinch': page.evaluate("async () => { const r = document.querySelector('.mc-pn').getBoundingClientRect(); await __G.pinch(r.left + r.width / 2, r.top + r.height / 2, 130, 50); }")
        else: page.evaluate("async () => { const h = document.querySelector('.mc-hd'), p = __G.free(h, { not: 'input,button,.mc-f,.pc-sec' }) || [h.getBoundingClientRect().left + 30, h.getBoundingClientRect().top + 14]; await __G.drag(p, [p[0], p[1] + innerHeight * .5], { el: h, ms: 200 }); }")
        if not until(page, "() => !document.querySelector('.mc.on')", 4000): return f'the {how} did not close Contacts'
        page.wait_for_timeout(900)


@check()
def door_counter_gestures(page):
    """Door counter Tool: pinching in shrinks it to the small tile, a quick flick tucks the tile into that edge, a tap on the tab brings it back,
    spreading the tile opens the full counter; holding Doors knocked offers -1."""
    dash(page); page.evaluate("() => { localStorage.removeItem('shpc_dpill'); if (window.shpcWidget) shpcWidget.close(true); shpcDoors.open(); }"); page.wait_for_timeout(1300)
    C = "const r = document.querySelector('%s').getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;"
    page.evaluate("async () => { " + C % '.wov.on .wp' + " await __G.pinch(x, y, 130, 60); }")
    if not until(page, "() => document.querySelector('.shpn-dpill.in') && !document.querySelector('.wov.on')", 4000): return 'pinching in did not shrink the counter to its tile'
    page.wait_for_timeout(900); page.evaluate("async () => { " + C % '.shpn-dpill' + " await __G.drag([x, y], [x + 120, y], { el: document.querySelector('.shpn-dpill'), ms: 110, n: 5 }); }")
    if not until(page, "() => document.querySelector('.shpn-dpill').classList.contains('dkr')", 3000): return 'a quick flick right did not tuck the tile into the right edge'
    page.wait_for_timeout(700); t = page.locator('.shpn-dpt').bounding_box(); page.mouse.click(t['x'] + t['width'] / 2, t['y'] + t['height'] / 2)
    if not until(page, "() => { const p = document.querySelector('.shpn-dpill'); return p && !p.classList.contains('dk') || !!document.querySelector('.wov.on .dt-full'); }", 3000): return 'a tap on the tab did not bring it back'
    page.wait_for_timeout(700)
    if not page.evaluate("() => !!document.querySelector('.wov.on .dt-full')"):
        page.evaluate("async () => { " + C % '.shpn-dpill' + " await __G.pinch(x, y, 40, 70, document.querySelector('.shpn-dpill')); }")
        if not until(page, "() => !!document.querySelector('.wov.on .dt-full')", 4000): return 'spreading the tile did not open the full counter'
    page.wait_for_timeout(900)
    return page.evaluate("async () => { const b = [...document.querySelectorAll('.wov.on [data-hold]')].find(__G.see); if (!b) return 'nothing to hold'; await __G.hold(b, 650); await __G.W(300); return document.querySelector('.dt-pop [data-dtp]') ? null : 'holding did not offer -1'; }")


# ---- navigation --------------------------------------------------------------------------------------------------------------------

@check(*BAR)
def side_bar_hold_edits(page):
    """Side bar: holding an icon 2 seconds starts editing it; a tap elsewhere ends that."""
    dash(page); page.evaluate("async () => { await __G.hold(document.querySelector('.shpn-rail .shpn-ra[data-ra]'), 2300); }")
    if not page.evaluate("() => document.documentElement.classList.contains('shpn-redit')"): return 'a 2 second hold did not start editing the bar'
    page.evaluate("async () => { await __G.drag([innerWidth * .6, innerHeight * .5], [innerWidth * .6, innerHeight * .5]); }")
    return 'a tap elsewhere did not end it' if page.evaluate("() => document.documentElement.classList.contains('shpn-redit')") else None


@check()
def back_returns_to_the_page_before(page):
    """Back (the side bar's on iPad and the open Duo, the Back pill on iPhone and the closed Duo) returns from a page opened inside another."""
    pitch(page, 'about'); q = '.shpn-rback' if page._size in BAR else '#bkPill'
    page.evaluate("() => document.querySelector('#p-about [data-go=\"awards\"]').click()")
    if not until(page, "() => cur === 'awards'"): return 'the Awards tile on About did not open Awards'
    page.wait_for_timeout(1000)
    if not page.evaluate("q => __G.any(q)", q): return 'no Back on Awards'
    page.evaluate("q => [...document.querySelectorAll(q)].find(__G.see).click()", q); return None if until(page, "() => cur === 'about'") else 'Back went to ' + page.evaluate("() => cur")


# what each page shows today: a piece named here must be on screen (every selector separated by a comma counts as the same piece)
def pieces(s):
    bar, up = s in BAR, s in UPRIGHT_PHONE
    rail = {'side bar': '.shpn-rail', 'show / hide the bar': 'body > .shpn-rtg:not(.shpn-rbk)', 'menu button': '.shpn-rmn'}
    d = {'app tiles': 'main.app .card', 'banner': '.hfeat .fs'}
    d.update({**rail, 'Settings photo': '.shpn-rme', 'More': '.shpn-rmore'} if bar else {'menu button': '.hbm', 'Settings photo': '.meb', 'Notifications bell': '.annb'})
    h = {'Tiles | 3D Home | PreView': '#hmode', 'category pill': '#barRight', 'product tiles': '#p-home .ht'}
    h.update({**rail, 'About | Videos | Yard Sign': '#homeX'} if bar else {'menu button': '#burger', 'Vivint logo': '#barlogo'})
    p = {'section menu': '#barRight .bbtn', 'photo dots': '.hg-dots', 'Tiles | 3D Home | PreView': '#tourBack', "Bird's-eye view": '#fpTools'}
    p.update({**rail, 'All Products': '#prodBtn', 'next-section arrow': '.nxa'} if bar else {'menu button': '#burger'})
    if s == 'iphone-landscape': p['next-section arrow'] = '.nxa'
    r = {'Guide': '.board [aria-label="Open the recruiting guide"], .ph-p', 'next-section arrow': '.secdn'}
    r.update(rail if bar else {'menu button': '.shpn-burger', 'Vivint logo': '.shpn-logo, #phdr .ph-logo'})
    r.update({'page links (bottom bar)': '#pfoot .ph-l', 'section button': '.ph-sec', 'section dots': '.ph-prog b'} if up else {'page links (header)': '.board .hot[data-name^="("]', 'section menu': 'nav[aria-label$=" sections"]', 'Create Custom Flow': '.pgflow'})
    return [('Dashboard', dash, '', d), ('Fast Pitch home', pitch, '', h), ('product page', pitch, 'ocp', p), ('Fast Recruit page', recruit, 'why-vivint', r)]


def missing(page, size):
    out = []
    for name, op, where, want in pieces(size):
        op(page, where) if where else op(page)
        m = page.evaluate("async w => { let l = []; for (let i = 0; i < 6; i++) { l = Object.keys(w).filter(k => !__G.any(w[k])); if (!l.length) break; await __G.W(700); } return l; }", want)
        out += [f'{name}: no {x}' for x in m]
    return '; '.join(out) or None


@check()
def navigation_pieces_are_there(page):
    """The menu button, side bar, Back, logo, page links, section menu, dots and pills each size has today are all on screen."""
    return missing(page, page._size)


@check()
def menu_button_opens_and_closes_the_menu(page):
    """The menu button opens the menu and closes it again (its X, or the button itself) in all three apps."""
    ON = "() => document.documentElement.classList.contains('shpn-open') || document.body.classList.contains('menu') || !!document.querySelector('.dw.on')"
    for app, op, b in (('Dashboard', dash, '.shpn-rmn' if page._size in BAR else '.hbm'), ('Fast Pitch', pitch, '.shpn-rmn' if page._size in BAR else '#burger'), ('Fast Recruit', recruit, '.shpn-rmn' if page._size in BAR else '.shpn-burger')):
        op(page); page.evaluate("q => [...document.querySelectorAll(q)].find(__G.see).click()", b)
        if not until(page, ON, 3000): return app + ': the menu did not open'
        page.wait_for_timeout(900); page.keyboard.press('Escape')
        if not until(page, "() => !(" + ON + ")()", 3000): return app + ': the menu did not close'


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--only', default='', help='only checks whose name contains this (comma separated)'); ap.add_argument('--size', default='', help='only these sizes (comma separated)')
    ap.add_argument('--root', help='check another copy of the repo'); ap.add_argument('--list', action='store_true'); a = ap.parse_args()
    only = [x.strip().lower() for x in a.only.split(',') if x.strip()]; want = [x.strip() for x in a.size.split(',') if x.strip()]
    todo = [(n, [s for s in z if not want or s in want], f) for n, z, f in CHECKS if not only or any(o in n.lower() for o in only)]
    if a.list:
        for n, z, f in todo: print(f'{n}: {" ".join((f.__doc__ or "").split())} [{" ".join(z)}]')
        return
    if a.root: sweep.ROOT = Path(a.root).resolve()
    sweep.PORT = 0; srv = sweep.serve(); res, bad, n, t0 = {}, [], 0, time.time()
    with sync_playwright() as pw:
        b = pw.webkit.launch()
        for name, sizes, f in todo:
            for s in sizes:
                if n and n % 30 == 0: b.close(); b = pw.webkit.launch()      # (WebKit stops opening pages after 63 contexts: guards.py)
                w, h, phone = guards.SIZES[s]; n += 1; msg = None
                for turn in (1, 2):       # a second try only for a slow machine or a dead browser; a pass on it is shown as such
                    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, device_scale_factor=1, user_agent=sweep.UA_PHONE if phone else sweep.UA_IPAD); page = ctx.new_page(); page._size = s; page.set_default_timeout(45000)
                    try: sweep.sign_in(page); msg = f(page); dead = False
                    except Exception as e: why = str(e).split('\n')[0]; msg = 'crashed: ' + why[:160]; dead = bool(guards.DIED.match(why)) or not b.is_connected()
                    if dead:
                        try: b.close()
                        except Exception: pass
                        b = pw.webkit.launch()
                    else: ctx.close()
                    if not msg: break
                known = KNOWN.get((name, s)); res[name, s] = 'ok' if not msg and turn == 1 else 'ok*' if not msg else 'today' if known else 'FAIL'
                if msg and not known: bad.append(f'{name} [{s}]: {msg}')
                print(f'{res[name, s]:<5} {name} [{s}]' + (f': {msg}' if msg else ''), flush=True)
        b.close()
    srv.shutdown(); cols = [s for s in ALL if any((n_, s) in res for n_, _, _ in todo)]
    print('\n' + 'gesture'.ljust(48) + ''.join(c.replace('landscape', 'side').replace('portrait', 'up').rjust(13) for c in cols))
    for name, _, _ in todo: print(name.ljust(48) + ''.join(res.get((name, c), '-').rjust(13) for c in cols))
    print(f"\n{n} checks, {len(bad)} failed, {sum(v == 'today' for v in res.values())} fail today, {sum(v == 'ok*' for v in res.values())} passed on the second try, {time.time() - t0:.0f} s  (- = does not exist on that size)")
    for x in bad: print('FAIL ' + x)
    sys.exit(1 if bad else 0)


if __name__ == '__main__': main()
