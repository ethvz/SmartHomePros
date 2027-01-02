#!/usr/bin/env python3
"""Guards: one check per thing that broke before and must never break again. Runs in WebKit (Safari's engine) in about a minute.

  ~/.shp-sweep/bin/python tools/guards.py              every guard
  ~/.shp-sweep/bin/python tools/guards.py hub          only guards whose name contains "hub"
  ... --root /path/to/checkout                         check another copy of the app (default: this one)

Exits 1 when a guard fails. tools/ship.sh runs it before anything goes live.

Adding a guard: when Ethan reports something that broke, write a function below named after what must stay true, decorate it with
@guard('<sizes>'), and return None when it holds or a short plain sentence saying what is wrong. Never delete or loosen a guard to
get a change through; fix the change.
"""
import argparse, json, re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent / 'sweep'))
import sweep
from playwright.sync_api import sync_playwright

SIZES = {'ipad': (1180, 820, False), 'ipad-portrait': (820, 1180, False), 'iphone': (390, 844, True), 'iphone-landscape': (844, 390, True),
         'duo': (867, 669, True),
         'duo-up': (669, 869, True),
         'duo-out': (461, 678, True),   # (the iPhone Duo, sizes and margins read off real ones; duo_out() / duo_up() fake what iOS reports)
         'desktop': (1440, 900, False), 'desktop-big': (2560, 1440, False), 'desktop-wide': (3840, 1080, False), 'desktop-ultrawide': (5120, 1440, False)}   # (a Mac with a mouse: no touch, so the desktop hover looks run)   # (the opened iPhone Duo held upright: guards for it fake its tall status bar with duo_up())   # (the opened iPhone Duo held sideways: an iPhone at iPad size, as on Ethan's screenshot of Dec 11 2026)
GUARDS = []


def guard(sizes='ipad ipad-portrait iphone'):
    def add(f):
        GUARDS.append((f.__name__, sizes.split(), f)); return f
    return add


def pitch(page, where, wait=2500):
    page.goto(sweep.BASE + 'pitch/index.html?art#go=' + where); page.wait_for_timeout(wait)


# ---- guards -------------------------------------------------------------------------------------------------------------------

@guard('ipad iphone')
def pitch_back_returns_to_the_product_you_left(page):
    """2026-12-28: Fast Pitch, Smart Lock > All Products > Motion Sensor: the first Back did nothing and the lock never came back (the
    back list only said "a product page", not which one). Back must return to the first product, then Home; opening the product you
    are already on adds no step."""
    pitch(page, 'lock', 3500)
    at = lambda: page.evaluate("() => cur === 'prod' ? PR.id + ' / ' + document.getElementById('prScroll').dataset.id : cur")
    go = lambda k: (page.evaluate("k => document.querySelector('#psheet .pi[data-pk=' + k + ']').click()", k), page.wait_for_timeout(900))
    if at() != 'lock / lock': return 'could not open the Smart Lock: ' + at()
    go('motion'); go('motion'); go('water')
    for want in ('motion / motion', 'lock / lock', 'home'):
        page.evaluate("() => fpBack()"); page.wait_for_timeout(900)
        if at() != want: return f'Back went to "{at()}" instead of "{want}"'
    return None


@guard('iphone-landscape')
def pitch_home_tiles_clear_the_notch_sideways(page):
    """2026-12-28: on an iPhone held sideways Fast Pitch's home tiles ran 12px from the edge, under the camera cutout. Every tile of the
    All grid and of the three category pages must start and end inside the safe margin, with its name inside the tile."""
    page.goto(sweep.BASE + 'pitch/index.html?art'); page.wait_for_timeout(3000)
    for c in ('all', 'sensors', 'smart', 'cams'):
        page.evaluate("c => { if (c !== 'all') flipTo(c); }", c); page.wait_for_timeout(1000)
        bad = page.evaluate("""c => { const box = c === 'all' ? document.getElementById('allTiles') : document.querySelector('#homeTrack .hcat[data-c=' + c + ']');
          const ts = [...box.querySelectorAll('.ht[data-k]')].filter(t => t.offsetWidth); if (ts.length < 4) return 'no tiles'; const L = 50, R = innerWidth - 50;
          for (const t of ts) { const r = t.getBoundingClientRect(); if (r.left < L || r.right > R) return t.dataset.k + ' runs from ' + Math.round(r.left) + ' to ' + Math.round(r.right);
            const n = t.querySelector('.cl'); if (n && n.offsetWidth) { const g = document.createRange(); g.selectNodeContents(n); const q = g.getBoundingClientRect(); if (q.width && (q.left < r.left + 1 || q.right > r.right - 1)) return 'the name of ' + t.dataset.k + ' leaves its tile'; } } }""", c)
        if bad: return f'{c}: {bad}'
    return None


@guard('iphone-landscape')
def pitch_full_screen_photos_reach_both_edges_sideways(page):
    """2026-12-28: on an iPhone held sideways the full-screen photos (Professional Installation, NRG, Monitoring, Military) stopped 15px
    short of both edges in black strips: the scroller was narrower than the phone and cut them. It must span the phone, with the page
    label still in line with the page."""
    for pg in ('install', 'nrg', 'monitoring'):
        pitch(page, pg, 2500)
        bad = page.evaluate("""pg => { const s = document.getElementById('screen').getBoundingClientRect(), p = document.getElementById('p-' + pg).getBoundingClientRect(), g = document.querySelector('#gTitle span').getBoundingClientRect();
          if (s.left > 1 || s.right < innerWidth - 1) return 'the photo is cut at ' + Math.round(s.left) + ' and ' + Math.round(s.right) + ' of ' + innerWidth;
          if (Math.abs(p.left + p.right - innerWidth) > 2) return 'the page is off centre'; if (g.width && g.left < p.left + 30) return 'the page label left the page margin'; }""", pg)
        if bad: return f'{pg}: {bad}'
    return None


@guard('ipad-portrait')
def smart_hub_history_pill_clears_the_list_upright(page):
    """2026-12-28: upright iPad with the side bar hidden, Smart Hub > History: the Historical / What's New / Internet Outage pill covered
    the list's last two rows. With the bar open or hidden the pill must sit under the last row and above the footer."""
    for rail in ('off', 'on'):
        page.add_init_script("try{localStorage.setItem('shpc_rail','%s')}catch(e){}" % rail)
        page.goto('about:blank'); pitch(page, 'hub/hist', 4500)
        bad = page.evaluate("""() => { const p = document.querySelector('#hbScroll .hb3pill').getBoundingClientRect();
          const e = Math.max(...[...document.querySelectorAll('#hbHist .hbt > *')].filter(x => x.offsetWidth).map(x => x.getBoundingClientRect().bottom));
          if (p.top < e + 4) return 'the pill starts at ' + Math.round(p.top) + ', the list ends at ' + Math.round(e); if (p.bottom > innerHeight - 70) return 'the pill runs into the footer'; }""")
        if bad: return f'side bar {rail}: {bad}'
    return None


@guard('ipad ipad-portrait iphone')
def pitch_small_buttons_have_finger_sized_tap_areas(page):
    """2026-12-28: Fast Pitch's Tiles | 3D Home | PreView, home category row, Compare pills and two-way switches are drawn 24 to 40px tall and
    took taps only there. Each takes taps over at least 43px of height (an unseen area above and below; nothing looks different)."""
    for where in ('home', 'ocp/hist', 'ocp/specs', 'hub/hist'):
        pitch(page, where, 4000)
        bad = page.evaluate("""() => { let n = 0; const out = []; document.querySelectorAll('#hmode button,#tourBack button,#bar.home #barRight .bbtn,.cpill,.htog button,.fsp button,.hb3pill button,#prodBtn,#xBtn').forEach(b => {
          const r = b.getBoundingClientRect(); if (!r.width || r.top < 8 || r.bottom > innerHeight - 8 || r.left < 0 || r.right > innerWidth) return; const x = r.left + r.width / 2, y = r.top + r.height / 2, hit = Y => { const e = document.elementFromPoint(x, Y); return e && b.contains(e); };
          if (!hit(y)) return; n++; let u = 0, d = 0; while (u < 60 && hit(y - u - .5)) u += .5; while (d < 60 && hit(y + d + .5)) d += .5; if (u + d < 43) out.push((b.textContent.trim() || b.className) + ' ' + Math.round(u + d)); });
          return !n ? 'found no buttons to measure' : out.length ? 'too short to tap: ' + out.join(', ') : ''; }""")
        if bad: return f'{where}: {bad}'
    return None


@guard('ipad')
def pitch_reduce_motion_holds_still(page):
    """2026-12-28: with Reduce Motion on, Fast Pitch ran every looping animation at a hundredth of a second instead of stopping it: rows
    of cards jumped about 700px every frame. Nothing may loop."""
    page.emulate_media(reduced_motion='reduce')
    for where in ('reviews', 'ai', 'lock'):
        pitch(page, where, 3000)
        bad = page.evaluate("""() => {
          const l = document.getAnimations().filter(a => a.effect && a.effect.getComputedTiming().iterations === Infinity && a.playState === 'running' && a.effect.target && a.effect.target.closest('.page.on')); return l.length ? l.length + ' animations still loop: ' + [...new Set(l.map(a => a.animationName || a.id))].join(', ') : ''; }""")
        if bad: return f'{where}: {bad}'
    return None


@guard('desktop')
def pitch_opens_products_from_a_keyboard(page):
    """2026-12-28: with a keyboard no Fast Pitch product could be opened (tiles, About, questions and videos were plain boxes: no Tab, no
    name, no Enter) and the selected tab showed no focus ring. A tile takes Tab, says its name and opens on Enter; a question opens on
    Space; the selected tab shows a ring."""
    page.goto(sweep.BASE + 'pitch/index.html?art'); page.wait_for_timeout(3500)
    bad = page.evaluate("""() => { const t = [...document.querySelectorAll('#allTiles .ht[data-k]')]; const b = t.filter(e => e.getAttribute('role') !== 'button' || e.tabIndex !== 0 || !e.getAttribute('aria-label'));
      if (t.length < 15 || b.length) return b.length + ' of ' + t.length + ' product tiles are not buttons'; const off = [...document.querySelectorAll('#homeTrack .hcat .ht')].filter(e => e.tabIndex === 0); if (off.length) return 'tiles off screen take Tab';
      document.querySelector('#allTiles .ht[data-k=lock]').focus(); }""")
    if bad: return bad
    page.keyboard.press('Enter'); page.wait_for_timeout(1500)
    if page.evaluate("() => cur + PR.id") != 'prodlock': return 'Enter on the Smart Lock tile opened ' + page.evaluate("() => cur")
    page.keyboard.press('Tab')
    ring = page.evaluate("""() => { const b = document.querySelector('#barRight .bbtn.on'); b.focus({ focusVisible: true }); const c = getComputedStyle(b); return c.outlineStyle + ' ' + c.outlineWidth; }""")
    if ring != 'solid 2px': return 'no focus ring on the selected tab: ' + ring
    was = page.evaluate("() => { const q = document.querySelectorAll('#prScroll .xf-q')[1]; q.focus(); return q.getAttribute('aria-expanded'); }")
    page.keyboard.press('Space'); page.wait_for_timeout(700)
    if was != 'false' or page.evaluate("() => document.querySelectorAll('#prScroll .xf-q')[1].getAttribute('aria-expanded')") != 'true': return 'Space did not open a question'
    return None


@guard('iphone iphone-landscape ipad-portrait')
def pitch_nothing_overlaps_on_small_screens(page):
    """2026-12-28: iPhone upright: the round map button covered the last Compare pill of the Outdoor Camera's History, and the price pills
    of Moving Options touched the text. Sideways: the page name sat on the edge of the Reviews photo and the map lost the top of the
    country. Upright iPad: two prices on the Pricing cards stood 11px apart and read as one number. A History table that grew after it was
    fitted (a picture that loads late) ended up under the iPhone's tab bar."""
    P, B = "const R = q => document.querySelector(q).getBoundingClientRect(); ", page.evaluate("() => innerWidth")
    if B < 500:
        T = [('ocp/hist', "const a = [...document.querySelectorAll('#ocHist .cpill')].pop().getBoundingClientRect(), b = R('#fpTools button'); if (b.width && a.right > b.left + 1 && a.bottom > b.top + 1) return 'the map button covers the last Compare pill'"),
             ('ocp/hist', "const h = document.querySelector('#ocHist .hgrid .hd'); h.style.paddingBottom = '40px'; return new Promise(ok => setTimeout(() => { const n = R('#ocHist .dbhfn').bottom, t = R('#fpTools button').bottom; h.style.paddingBottom = ''; ok(n > t + 2 ? 'a picture that loads late pushes the last line of the History table under the tab bar' : null); }, 600))"),
             ('moves', "for (const c of document.querySelectorAll('#p-moves .mcard')) if (c.querySelector('p').getBoundingClientRect().top - c.querySelector('.price').getBoundingClientRect().bottom < 3) return 'a price pill touches the text'")]
    elif B < 1000 and page.evaluate("() => innerHeight < innerWidth"):
        T = [('reviews', "if (R('#gTitle span').bottom > R('#p-reviews .rv2-hero').top) return 'the page name sits on the photo'"),
             ('map', "const m = R('#usmC'); if (m.top < 0 || m.bottom > innerHeight) return 'the map runs from ' + Math.round(m.top) + ' to ' + Math.round(m.bottom) + ' of ' + innerHeight")]
    else:
        T = [('pricing', "for (const k of document.querySelectorAll('#p-pricing .kit')) { const v = [...k.querySelectorAll('.kc .v')].map(e => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); }).filter(r => r.width); for (const a of v) for (const b of v) if (b.left > a.left + 60 && Math.abs(a.top - b.top) < 5 && b.left - a.right < 16) return 'two prices are ' + Math.round(b.left - a.right) + 'px apart'; }")]
    for pg, js in T:
        pitch(page, pg, 4500); bad = page.evaluate('() => { ' + P + js + ' }')
        if bad: return f'{pg}: {bad}'
    return None


@guard('ipad')
def product_pages_swipe_one_section_at_a_time(page):
    """2026-12-30 (Ethan: "very buggy when I'm trying to scroll between sections on the product page ... not landing on the right place"): on every size but
    the phone a swipe up went straight to Overview. Each quick swipe lands on the very next section, down and up."""
    F = """d => { const b = document.querySelector('.page.on .lpage'), t = b.children[0], ev = (k, y, end) => { const e = new Event(k, { bubbles: true, cancelable: true }), p = { clientX: 200, clientY: y, identifier: 1, target: t };
      e.touches = end ? [] : [p]; e.changedTouches = [p]; t.dispatchEvent(e); };
      ev('touchstart', 400 + d * 60); ev('touchmove', 400); ev('touchmove', 400 - d * 60); ev('touchend', 400 - d * 60, 1); }"""
    S = """() => { const b = document.querySelector('.page.on .lpage'), y = Math.round(b.scrollTop), T = [...b.children].filter(c => !c.hidden && c.offsetHeight && c.dataset.t).map(c => [c.dataset.t, Math.max(0, c.offsetTop - (parseFloat(getComputedStyle(c).scrollMarginTop) || 0)), c.offsetHeight]);
      const e = b.scrollHeight - b.clientHeight; let x = T[0]; T.forEach(t => { if (Math.min(t[1], e) <= y + 3) x = t; }); return { at: x[0], off: Math.round(y - Math.min(x[1], e)), all: T.filter(t => t[1] < e + 3).map(t => t[0]), tall: T.filter(t => t[2] > b.clientHeight + 40 || (t[0] === 'hero' && [...b.querySelectorAll(':scope>.hum')].some(e => !e.hidden && e.offsetHeight))).map(t => t[0]) }; }"""
    for name, w, h, go in (('open Duo', 951, 669, 'icp'), ('iPad', 1180, 820, 'icp'), ('iPad', 1180, 820, 'dbcp')):
        page.set_viewport_size({'width': w, 'height': h}); page.goto('about:blank'); page.goto(sweep.BASE + f'pitch/index.html?art&sp3=0#go={go}', timeout=60000); page.wait_for_timeout(4500)
        r = page.evaluate(S); A, run = [], []   # (a section taller than the screen, or Overview with its scroll animation, scrolls freely: the longest row of sections without one)
        for k in r['all']: run = [] if k in r['tall'] else run + [k]; A = max(A, run, key=len)
        if len(A) < 4: return f'{name}, {go}: only {len(A)} sections to swipe through ({r})'
        page.evaluate("k => { const b = document.querySelector('.page.on .lpage'), c = b.querySelector(`:scope>[data-t=${k}]`); b.scrollTop = c.offsetTop - (parseFloat(getComputedStyle(c).scrollMarginTop) || 0); }", A[0]); page.wait_for_timeout(1200)
        for d, want in [(1, k) for k in A[1:]] + [(-1, k) for k in A[-2::-1]]:
            page.evaluate(F, d); page.wait_for_timeout(1500); r = page.evaluate(S)
            for _ in range(20):   # (a busy computer is still on its way)
                if r['at'] == want and abs(r['off']) <= 3: break
                page.wait_for_timeout(400); r = page.evaluate(S)
            if r['at'] != want or abs(r['off']) > 3: return f'{name}, {go}: a swipe {"up" if d > 0 else "down"} should land on {want}, it stands at {r["at"]} {r["off"]:+d} px'


@guard('ipad iphone iphone-landscape')
def history_and_compatibility_rest_at_their_very_end(page):
    """2026-12-30 (caught before it went live): with the one-section swipe fix, scrolling to the bottom of History or Compatibility sprang back
    by the footer's height, so the last line stood dimmed under the footer."""
    for go, box in (('compat', '.cpS'), ('history', '.hyS')):
        page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art#go=' + go, timeout=60000); page.wait_for_timeout(4500)
        r = page.evaluate("""async s => { const b = [...document.querySelectorAll('.page.on ' + s)].find(x => x.clientHeight > 200), W = t => new Promise(r => setTimeout(r, t)); if (!b) return null;
          const e = b.scrollHeight - b.clientHeight; b.scrollTop = e - 200; await W(30); b.scrollTop = e; await W(3500); return { left: Math.round(e - b.scrollTop), pad: b.lastElementChild.offsetHeight }; }""", box)
        if not r: return f'{go}: its page did not open'
        if r['left'] > 3: return f"{go}: let go at the very end, the page springs back {r['left']}px (its last line sits under the footer)"


@guard('iphone iphone-landscape')
def a_menu_tap_after_a_swipe_stays_where_it_landed(page):
    """2026-12-30 (caught before it went live): a swipe inside a section taller than the screen remembers that section's end as its stop. A tap on
    the section menu ends that, or the next small shift of the page threw it back to the section it had left."""
    page.goto(sweep.BASE + 'pitch/index.html?art#go=history', timeout=60000); page.wait_for_timeout(4500)
    r = page.evaluate("""async () => { const W = t => new Promise(r => setTimeout(r, t)), b = [...document.querySelectorAll('.page.on .hyS')].find(x => x.clientHeight > 200), S = [...b.children].filter(c => c.dataset.t && !c.hidden && c.offsetHeight), Y = c => Math.max(0, c.offsetTop - (parseFloat(getComputedStyle(c).scrollMarginTop) || 0));
      const tall = S.find((c, i) => c.offsetHeight > b.clientHeight + 40 && i < S.length - 2), M = [...document.querySelectorAll('#barRight [data-hytab]')], last = S.filter(c => M.some(m => m.dataset.hytab === c.dataset.t)).pop(); if (!tall || !last) return null;
      b.scrollTop = Y(tall); await W(1000);
      const ev = (k, y, end) => { const e = new Event(k, { bubbles: true, cancelable: true }), p = { clientX: 200, clientY: y, identifier: 1, target: tall }; e.touches = end ? [] : [p]; e.changedTouches = [p]; tall.dispatchEvent(e); };
      ev('touchstart', 300); ev('touchmove', 260); ev('touchmove', 200); ev('touchend', 200, 1); await W(600);
      M.find(m => m.dataset.hytab === last.dataset.t).click(); const end = Math.min(Y(last), b.scrollHeight - b.clientHeight);
      for (let i = 0; i < 80 && Math.abs(b.scrollTop - end) > 4; i++) await W(100);
      const landed = Math.round(b.scrollTop - end); await W(900); b.scrollTop -= 6; await W(2500); return { landed, off: Math.round(b.scrollTop - end) }; }""")
    if not r: return 'History has no tall section to try'
    if abs(r['landed']) > 4: return f"a tap on the section menu stopped {r['landed']}px from its section"
    if abs(r['off']) > 12: return f"after a tap on the section menu the page was thrown {r['off']}px away from it"


@guard('ipad iphone')
def pitch_choosing_an_option_never_moves_a_menu(page):
    """2026-12-28 (Ethan): choosing an option never moves or resizes the menu's own buttons. On an iPhone every tap on the section menu
    re-spaced all its tabs; Outdoor Camera History's Features | Footage switch changed size with the page; in the 3D Home the arrows and
    the X slid sideways with each product (and the X left the iPhone's screen)."""
    MENU = """q => { const m = document.querySelector(q), s = m.getBoundingClientRect(), k = s.width / m.offsetWidth; const b = [...m.querySelectorAll('button,.bbtn')].filter(e => e.offsetWidth);
      return [[s.left, s.top, s.width, s.height], ...b.map(e => { const r = e.getBoundingClientRect(); return [r.left - s.left + m.scrollLeft * k, r.top - s.top, r.width, r.height]; })]; }"""
    CARD = """() => { const w = document.querySelector('#tour3d iframe').contentWindow, r = i => { const b = w.document.getElementById(i).getBoundingClientRect(); return [b.left, b.width]; }; return [r('prev'), r('next'), r('cX'), [w.innerWidth, 0]]; }"""
    off = lambda a, b: len(a) != len(b) or max(abs(x - y) for p, q in zip(a, b) for x, y in zip(p, q)) > .5
    for pg, q in (('dbcp', '#barRight'), ('compat', '#barRight'), ('ocp/hist', '#ocHist .htog'), ('pricing', '#p-pricing :is(.p4-tog,.pp-p4)'), ('home', '#barRight')):
        pitch(page, pg, 4500); a = page.evaluate(MENU, q)
        for i in range(len(a) - 1):
            page.evaluate("([q, i]) => [...document.querySelector(q).querySelectorAll('button,.bbtn')].filter(e => e.offsetWidth)[i].click()", [q, i]); page.wait_for_timeout(900)
            b = page.evaluate(MENU, q)
            if off(a, b): return f'{pg}: choosing option {i + 1} of {q} moved the menu'
    pitch(page, '3d', 3000)
    page.wait_for_function("() => { const f = document.querySelector('#tour3d iframe'), w = f && f.contentWindow; return !!(w && w.__tour && w.document.querySelector('#loading.done')); }", timeout=120000)
    a = None
    for k in ('icp', 'ocspot', 'plug'):
        page.evaluate("k => document.querySelector('#tour3d iframe').contentWindow.__tour.focus(k)", k); page.wait_for_timeout(7000)
        b = page.evaluate(CARD)
        if b[2][0] + b[2][1] > b[3][0]: return f'3D Home, {k}: the X is off the screen'
        if a and off(a, b): return f'3D Home, {k}: the arrows moved'
        a = b
    return None


@guard('iphone')
def pitch_section_jump_always_lands(page):
    """2026-12-28: a jump to a far section (a menu tab, a What's New link) could stop half way on a page that re-laid itself during the
    scroll. It must end on the section."""
    pitch(page, 'ocp/hist', 5000)
    d = page.evaluate("() => { const b = document.getElementById('ocScroll'), x = b.querySelector(':scope > [data-t=hist]'); return Math.round(x.getBoundingClientRect().top - b.getBoundingClientRect().top); }")
    return None if abs(d) < 60 else f'the jump to History ended {d}px away'


# ---- (end of the 2026-12-28 Fast Pitch guards) ----

@guard('ipad ipad-portrait iphone')
def about_nrg_tile_opens_the_nrg_page(page):
    """2026-12-16: Fast Pitch > About's NRG tile ("Backed by NRG") did nothing when tapped: it had no link and ignored taps, so the
    NRG page could only be found in the menu. Every About tile must take taps and go somewhere (but the patents one, Ethan 2026-12-30:
    about_arrows_only_on_tiles_that_open), and the NRG tile must open NRG."""
    pitch(page, 'about', 3500)
    bad = page.evaluate("""() => [...document.querySelectorAll('#p-about .ab:not([data-still])')].filter(t => { const r = t.getBoundingClientRect();
      const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !t.dataset.go || !(e && t.contains(e)); })
      .map(t => (t.textContent || '').trim().slice(0, 30) || t.className)""")
    if bad: return 'About tiles that do nothing when tapped: ' + ', '.join(bad)
    r = page.evaluate("() => { const t = document.querySelector('#p-about .nrgt'); if (!t) return null; const b = t.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }")
    if not r: return 'no NRG tile on About'
    page.mouse.click(r[0], r[1]); page.wait_for_timeout(1500)
    if not page.evaluate("() => { const p = document.getElementById('p-nrg'); return !!(p && p.classList.contains('on')); }"):
        return 'tapping the NRG tile on About did not open the NRG page'
    return None


@guard('iphone')
def smart_hub_compare_table_fades_at_the_right_edge(page):
    """2026-12-17: Fast Pitch Smart Hub > Compare on an upright iPhone: the six-rival table slides sideways, but it was hard-cut
    at the right screen edge (the 4th column cut in half, no fade, no hint there was more). A table wider than its box must fade
    softly at the right edge, and when slid to the end the last column must sit clear of that fade."""
    pitch(page, 'hub/cmp', 4000)
    return page.evaluate("""() => { const t = document.querySelector('#hbCmp .hbt'); if (!t) return 'no Compare table';
      if (t.scrollWidth <= t.clientWidth + 1) return null;
      const cs = getComputedStyle(t), m = cs.webkitMaskImage || cs.maskImage || '';
      if (!/gradient/.test(m) || !/transparent|rgba\\(0, 0, 0, 0\\)/.test(m)) return 'Compare table runs past the screen with no right-edge fade (mask: ' + m + ')';
      t.scrollLeft = 1e5; const b = t.getBoundingClientRect(), l = t.lastElementChild.getBoundingClientRect(), k = b.width / t.offsetWidth;
      const pad = parseFloat(cs.paddingRight) * k; t.scrollLeft = 0;
      if (l.right > b.right - pad + 1) return 'last Compare column ends under the fade (' + Math.round(b.right - l.right) + 'px from the edge, fade ' + Math.round(pad) + 'px)';
      if (pad < 20 * k) return 'right-edge fade too thin to read as a fade'; return null; }""")


@guard('iphone iphone-landscape ipad ipad-portrait')
def dashboard_menu_more_names_are_never_cut(page):
    """2026-12-18 (nightly design sweep): the Dashboard's new menu cut "Shareable content" in its More rows to "Shareable c..." on an
    upright iPhone and "Shareable conte..." sideways. Every More row's name must show whole (a second line is fine), inside its row
    and inside the menu."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3000)
    page.evaluate("""() => { const b = [...document.querySelectorAll('.shpn-rmn, .hbm')].find(e => e.offsetParent || getComputedStyle(e).position === 'fixed'); b && b.click(); }""")
    page.wait_for_timeout(1200)
    return page.evaluate("""() => { const rows = [...document.querySelectorAll('.shpn-sg .shpn-s')].filter(e => e.getBoundingClientRect().width > 0);
      if (!rows.length) return 'the Dashboard menu showed no More rows';
      const bad = rows.filter(r => { const s = r.querySelector('span'), b = s.getBoundingClientRect(), o = r.getBoundingClientRect();
        return s.scrollWidth > s.clientWidth + 1 || s.scrollHeight > s.clientHeight + 1 || b.right > o.right + 1 || b.bottom > o.bottom + 1 || o.right > innerWidth; })
        .map(r => r.textContent.trim());
      return bad.length ? 'Dashboard menu names cut or outside their row: ' + bad.join(', ') : null; }""")


@guard('iphone-landscape ipad')
def protection_more_card_fits_the_screen(page):
    """2026-12-17: Fast Pitch > Protection on an iPhone held sideways: the "Prefer more protection?" card was taller than the screen,
    so its sideways label was cut mid-word and its + sat below the bottom edge. The card, its label and its + must all be on screen,
    the label clear of the +, and the opened coverage card still tall enough for its table."""
    pitch(page, 'protection', 3500)
    r = page.evaluate("""() => { const t = document.querySelector('#p-protection > .ptab'); if (!t) return 'no card';
      const B = e => e.getBoundingClientRect(), c = B(t), l = B(t.querySelector('.lbl')), s = t.querySelectorAll('svg'), p = B(s[s.length - 1]);
      if (c.top < 0 || c.bottom > innerHeight - 40) return 'card runs off the screen (' + Math.round(c.top) + '..' + Math.round(c.bottom) + ' of ' + innerHeight + ')';
      if (l.bottom > p.top) return 'label runs into the + button';
      if (p.bottom > c.bottom) return '+ button outside the card';
      return null; }""")
    if r: return r
    page.evaluate("() => cov(1)"); page.wait_for_timeout(1500)
    r = page.evaluate("""() => { const c = document.querySelector('#covTbl .cv-card'), t = document.querySelector('#covT');
      if (!c || !t) return null; return t.getBoundingClientRect().bottom > c.getBoundingClientRect().bottom + 2 ? 'coverage table runs out of the open card' : null; }""")
    page.evaluate("() => cov(0)"); page.wait_for_timeout(800)
    return r

@guard('ipad')
def hdr_photos_never_dim_the_app_in_safari(page):
    """2026-12-17: on Ethan's iPad the Dashboard looked muted in Safari (greyish blacks, dimmer whites) but right in the Home Screen
    app. Safari 26 shows HDR photos (iPhone shots in announcements) brighter than white and dims everything else beside them.
    Every app page's appLock block must keep html{dynamic-range-limit:standard} so HDR pictures show like normal ones."""
    bad = []
    for u in ('index.html?pick&art', 'pitch/index.html?art', 'recruit/index.html?art', 'recruit/social.html?art', 'connect/site/index.html?art',
              'pitch/assets/tour/index.html?art', 'pitch/assets/emu/index.html?art', 'pitch/assets/appemu/index.html?art', 'pitch/assets/cover/index.html?art'):
        try: page.goto(sweep.BASE + u, wait_until='domcontentloaded')
        except Exception: pass   # (a page that moves on by itself as it opens)
        page.wait_for_timeout(1200)
        ok = page.evaluate("""() => [...document.querySelectorAll('style')].some(s => /html\\{dynamic-range-limit:standard\\}/.test(s.textContent))""")
        if not ok or u.split('?')[0] not in page.url: bad.append(u.split('?')[0])
    if bad: return 'HDR photos can dim the app in Safari (no dynamic-range-limit:standard) on ' + ', '.join(bad)


@guard('ipad')
def dark_mode_extensions_leave_the_app_alone(page):
    """2026-12-17: in iPad Safari the whole app looked muted (black turned blue-grey) because the Noir dark-mode extension recoloured it;
    the Home Screen app runs no extensions. Every app page must say it is already dark the way such extensions look for it:
    an @media (prefers-color-scheme: dark) rule in its appLock block."""
    bad = []
    for u in ('index.html?pick&art', 'pitch/index.html?art', 'recruit/index.html?art', 'recruit/social.html?art', 'connect/site/index.html?art',
              'pitch/assets/tour/index.html?art', 'pitch/assets/emu/index.html?art', 'pitch/assets/appemu/index.html?art', 'pitch/assets/cover/index.html?art'):
        try: page.goto(sweep.BASE + u, wait_until='domcontentloaded')
        except Exception: pass
        page.wait_for_timeout(1200)
        ok = page.evaluate("""() => [...document.querySelectorAll('style')].some(s => s.textContent.includes('@media (prefers-color-scheme:dark){html{color-scheme:dark only}}'))""")
        if not ok or u.split('?')[0] not in page.url: bad.append(u.split('?')[0])
    if bad: return 'dark-mode extensions (Noir) can recolour the app on ' + ', '.join(bad)


@guard()
def smart_hub_modes_is_the_3d_hub_with_demo_pill(page):
    """2026-12-10: Modes showed a flat video panel with sound tiles instead of the interactive 3D Hub on its foam background,
    after the app had closed on the 3D Hub a few times. The 3D Hub must always be there, and Alarm must show the Demo pill."""
    # a device that has 'crashed' on the 3D Hub several times must still get the 3D Hub
    page.evaluate("() => { localStorage.setItem('fpEmuDied', '5|' + Date.now()); }")
    pitch(page, 'hub/modes', 4000)
    st = page.evaluate("""() => { const f = document.getElementById('emuF'); if (!f) return 'no 3D Hub frame (#emuF) on Modes';
      const r = f.getBoundingClientRect(); if (r.width < 100 || r.height < 100 || getComputedStyle(f).visibility === 'hidden') return '3D Hub frame is not on screen';
      if (/flat/.test(f.src || '')) return '3D Hub frame opened flat (' + f.src + ')';
      const v = document.querySelector('#hbPanel video'); if (v && v.getBoundingClientRect().width > 50) return 'the old video panel shows on Modes';
      return null; }""")
    if st: return st
    page.evaluate("() => { try { HB.m = 3; hbRender(); } catch (e) {} }"); page.wait_for_timeout(600)
    return page.evaluate("""() => { const b = document.getElementById('hbDemo');
      if (!b || !b.classList.contains('on') || b.getBoundingClientRect().width < 20) return 'no Demo pill above the Modes menu on Alarm'; return null; }""")


@guard('ipad ipad-portrait iphone duo')
def smart_hub_modes_open_on_cameras_first(page):
    """2026-12-12: Ethan asked for Cameras to be the first Smart Hub mode and the one Modes opens on (it was fifth, after Alarm, and
    Disarmed opened). The menu must read Cameras, Disarmed, Armed Away, Panic, Alarm, Always On, Photo Frame, open on Cameras with
    the 3D Hub showing Cameras, and each button must still open its own mode."""
    pitch(page, 'hub/modes', 5000)
    want = ['Cameras', 'Disarmed', 'Armed Away', 'Panic', 'Alarm', 'Always On', 'Photo Frame']
    r = page.evaluate("""() => { const b = [...document.querySelectorAll('#hbModes .hbm')];
      return { names: b.map(x => x.textContent.trim()), on: b.filter(x => x.classList.contains('on')).map(x => x.textContent.trim()),
        m: HB.m, ids: b.map(x => +x.dataset.hbm) }; }""")
    if r['names'] != want: return 'the Modes menu reads ' + ', '.join(r['names'])
    if r['on'] != ['Cameras'] or r['m'] != 4: return 'Modes opened on ' + (', '.join(r['on']) or 'nothing') + ' instead of Cameras'
    if r['ids'] != [4, 0, 1, 2, 3, 5, 6]: return 'a Modes button opens the wrong mode: ' + str(r['ids'])
    return page.evaluate("""() => { const b = [...document.querySelectorAll('#hbModes .hbm')].find(x => x.textContent.trim() === 'Disarmed'); b.click();
      const on = [...document.querySelectorAll('#hbModes .hbm.on')].map(x => x.textContent.trim());
      return HB.m === 0 && on.join() === 'Disarmed' ? null : 'tapping Disarmed lit ' + on.join() + ' (mode ' + HB.m + ')'; }""")


@guard('ipad ipad-portrait iphone duo')
def smart_hub_reset_view_is_tappable_and_stays_on_modes(page):
    """2026-12-11: on Fast Pitch > Smart Hub Pro 2 > Modes, tapping Reset view (it shows after you turn the 3D Hub) jumped to the
    next section: the down arrow's invisible tap area reached over it, and on bigger iPads, iPhone and the Duo the Modes menu covered
    it. Reset view must show fully on screen with nothing over it, and a tap on it must reset the view and stay on Modes."""
    pitch(page, 'hub/modes', 8000)
    hp = page.evaluate("""() => { const f = document.getElementById('emuF'); if (!f || !f.contentDocument) return null; const fr = f.getBoundingClientRect(), kf = fr.height / f.offsetHeight;
      const s = f.contentDocument.getElementById('scr'); if (!s) return null; const q = s.getBoundingClientRect();
      return { x: fr.left + (q.left + q.width * .5) * kf, y: fr.top + (q.bottom + q.height * .12) * kf }; }""")
    if not hp: return 'the 3D Hub did not load on Modes'
    page.mouse.move(hp['x'], hp['y']); page.mouse.down()
    for i in range(1, 13):
        page.mouse.move(hp['x'] + i * 10, hp['y'] + i * 2); page.wait_for_timeout(30)
    page.mouse.up(); page.wait_for_timeout(1200)
    r = page.evaluate("""() => { const f = document.getElementById('emuF'), d = f.contentDocument, fb = d.getElementById('front'); if (!fb) return { err: 'no Reset view button' };
      if (!fb.classList.contains('on')) return { err: 'Reset view did not appear after turning the 3D Hub' };
      const fr = f.getBoundingClientRect(), kf = fr.height / f.offsetHeight, q = fb.getBoundingClientRect();
      const R = [fr.left + q.left * kf, fr.top + q.top * kf, fr.left + q.right * kf, fr.top + q.bottom * kf];
      if (R[0] < 0 || R[1] < 0 || R[2] > innerWidth || R[3] > innerHeight) return { err: 'Reset view runs off the screen' };
      for (const [fx, fy] of [[.5, .5], [.15, .5], [.85, .5], [.5, .15], [.5, .85]]) { const x = R[0] + (R[2] - R[0]) * fx, y = R[1] + (R[3] - R[1]) * fy;
        const t = document.elementFromPoint(x, y); if (t !== f) return { err: 'something covers Reset view: ' + (t ? (t.id || t.className || t.tagName) : 'nothing') };
        const i = d.elementFromPoint((x - fr.left) / kf, (y - fr.top) / kf); if (!i || !i.closest('#front')) return { err: 'something in the 3D Hub covers Reset view' }; }
      return { x: (R[0] + R[2]) / 2, y: (R[1] + R[3]) / 2 }; }""")
    if r.get('err'): return r['err']
    page.mouse.click(r['x'], r['y']); page.wait_for_timeout(1500)
    return page.evaluate("""() => { if (HB.tab !== 'modes') return 'tapping Reset view went to ' + HB.tab + ' instead of staying on Modes';
      if (document.getElementById('emuF').contentDocument.getElementById('front').classList.contains('on')) return 'tapping Reset view did not reset the view';
      return null; }""")


@guard()
def opportunity_never_flashes_old_photos(page):
    """2026-12-11: on a real iPad, swiping through Opportunity sometimes flashed a section's old photo behind the looping clips.
    A section that a quick swipe scrolls in before its clip is ready showed its own old background. Every Opportunity section on
    screen must keep its own background hidden at every moment of a swipe, and the section that lands must get its clip."""
    page.goto(sweep.BASE + 'recruit/index.html?art'); page.wait_for_timeout(4000)
    page.evaluate("() => { location.hash = '#opportunity'; }"); page.wait_for_timeout(6000)
    chk = """() => { const l = document.querySelector('.layer[data-fn="Opportunity.dc.html"]'); if (!l) return 'Opportunity did not open';
      if (!l.classList.contains('pinon')) return null;   // (safe mode: plain photos, no clips)
      for (const s of l.querySelectorAll('.board section[id^="sec-"]')) { const r = s.getBoundingClientRect(); if (r.bottom <= 0 || r.top >= innerHeight) continue;
        const bg = [...s.children].find(c => (c.dataset.name || '').startsWith('Background (stays')); if (!bg) continue;
        const cs = getComputedStyle(bg); if (cs.display !== 'none' && cs.visibility !== 'hidden') return s.id + ' shows its own old photo while swiping'; }
      return null; }"""
    for f in (0.5, 2.5, 4.0, 1.3, 6.0):   # quick jumps several sections ahead (and back), checked mid-swipe before anything settles
        page.evaluate("f => { const sc = document.querySelector('.layer[data-fn=\"Opportunity.dc.html\"]')._inst.scroller; sc.scrollTop += sc.clientHeight * f; }", f)
        for _ in range(3):
            page.wait_for_timeout(40); st = page.evaluate(chk)
            if st: return st
        page.wait_for_timeout(900)
    page.wait_for_timeout(1500)
    return page.evaluate("""() => { const on = document.querySelector('.layer[data-fn="Opportunity.dc.html"] .pinbg .pbsec.on');
      if (!on) return 'no background showing after the swipe'; if (!on.querySelector('video.bgv')) return 'the landed section has no looping clip'; return null; }""")


@guard('ipad')
def recruit_every_calculator_box_changes_a_number(page):
    """2026-12-28: Override Calculator > Area Director: Average PRMR and Rookies % took a number and changed nothing (their code had ended
    up inside a comment). Every number box on Fast Recruit's calculators and the 3 Year Plan must change something on its page."""
    page.goto(sweep.BASE + 'recruit/index.html?art#commission-calculator'); page.wait_for_function("() => window.FR && FR.snapshot().boot === 'ready'")
    bad = []; n = 0
    for h, sec in (('commission-calculator', 'pay-scales'), ('override-calculator', 'override-calculator'), ('retirement-calculator', 'wealth-multiplier'), ('3-year-plan', 'three-year-plan')):
        page.evaluate("h => { location.hash = '#' + h; }", h); page.wait_for_timeout(2000)
        page.wait_for_function("i => { const s = document.getElementById(i); return s && Math.abs(s.getBoundingClientRect().top) < 6 && s.querySelector('input'); }", arg='sec-' + sec)
        for l in page.evaluate("""async id => { const w = ms => new Promise(r => setTimeout(r, ms)), out = [], S = () => document.getElementById(id), vis = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';   // (the plan hides rows a position does not use)
          const setv = (i, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); };
          const L = () => [...S().querySelectorAll('input')].filter(e => vis(e) && !e.readOnly), T = () => S().innerText.replace(/\\s+/g, ' ') + L().map(i => i.placeholder).join();
          const tabs = [...S().querySelectorAll('button')].map(b => b.textContent.trim()).filter(t => /^(Sales Rep|Leader|MGMT Group|Area Director)$/.test(t));
          for (const t of tabs.length ? tabs : ['']) { if (t) { [...S().querySelectorAll('button')].find(b => b.textContent.trim() === t).click(); await w(350); }
            for (let k = 0; k < L().length; k++) { const o = L()[k].value, n = t + ' ' + (L()[k].getAttribute('aria-label') || 'box ' + k), a = T(); let ok = false;
              for (const v of ['37', '900', '6000']) { setv(L()[k], v); for (let j = 0; j < 8 && !ok; j++) { await w(100); ok = T() !== a; } if (ok) break; }
              out.push([n, ok]); setv(L()[k], o); await w(150); } }
          return out; }""", 'sec-' + sec):
            n += 1
            if not l[1]: bad.append(h + ' ' + l[0])
    return 'typing a number changes nothing in: ' + '; '.join(bad) if bad else None if n >= 14 else f'only {n} number boxes found'


@guard('ipad')
def recruit_income_pages_agree_with_each_other(page):
    """2026-12-28: numbers and links that had drifted apart: 5 Streams > Recruiting Overrides opened the Commission Calculator, and a manager's $250,000 stopped counting at $249,679."""
    page.goto(sweep.BASE + 'recruit/index.html?art#averages'); page.wait_for_function("() => window.FR && FR.snapshot().boot === 'ready'"); page.wait_for_timeout(4500)
    m = page.evaluate("""async () => { const w = ms => new Promise(r => setTimeout(r, ms)), T = id => (document.getElementById(id) || {}).innerText || '';
      const a = T('sec-averages').replace(/\\s+/g, ' '), hit = [...a.matchAll(/\\$([\\d,]+) ([\\d.]+)×/g)]; if (hit.length !== 4) return 'Averages: 4 numbers not found';
      if (!/\\$38,000 .*\\$74,000 .*\\$170,000 .*\\$250,000 /.test(a)) return 'Averages at rest does not show $38,000, $74,000, $170,000 and $250,000 (a count-up that stopped early?)';
      location.hash = '#summer-job-comparison'; await w(3500);
      if (!/12,056/.test(T('sec-summer-jobs'))) return 'Summer Job Comparison at rest: the last job does not reach $12,056 (its count-up stops early)';
      location.hash = '#5-streams-of-income'; await w(3500); const S = document.getElementById('sec-six-streams'); [...S.querySelectorAll('button')].find(b => /^02/.test(b.textContent)).click(); await w(900);
      const b = [...S.querySelectorAll('button')].find(b => /^Open /.test(b.textContent) && getComputedStyle(b).visibility !== 'hidden'); if (!b || !/Override/.test(b.textContent)) return 'Recruiting Overrides offers: ' + (b && b.textContent);
      b.click(); let y = 1e4; for (let i = 0; i < 24 && Math.abs(y) > 6; i++) { await w(400); const o = document.getElementById('sec-override-calculator'); if (o) y = o.getBoundingClientRect().top; } return Math.abs(y) > 6 ? 'Open Override Calculator did not go there' : null; }""")
    if m: return m


@guard('ipad')
def recruit_calculator_boxes_show_the_number_they_use(page):
    """2026-12-28: an age box left empty (or 70) and an emptied Total downline kept showing that while the result used another number.
    Leaving the box must show the number the page works with."""
    page.goto(sweep.BASE + 'recruit/index.html?art#retirement-calculator'); page.wait_for_function("() => window.FR && FR.snapshot().boot === 'ready'"); page.wait_for_timeout(4000)
    BOX = "async ([l, v]) => { const i = document.querySelector('input[aria-label=\"' + l + '\"]'); if (!i) return 'no box ' + l; i.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 400)); i.blur(); await new Promise(r => setTimeout(r, 200)); return i.value; }"
    for v, want in (('30', '30'), ('', '30'), ('70', '64')):
        g = page.evaluate(BOX, ['Your age', v])
        if g != want: return f'age: typed "{v}", the box shows "{g}", not {want}'
    page.evaluate("() => { location.hash = '#3-year-plan'; }"); page.wait_for_timeout(4000)
    for v, want in (('500', '500'), ('', '300')):
        g = page.evaluate(BOX, ['Year 2 total downline', v])
        if g != want: return f'Year 2 total downline: typed "{v}", the box shows "{g}", not {want}'


@guard('iphone iphone-landscape')
def recruit_product_popup_reads_on_phones(page):
    """2026-12-28: Products pop-up on an iPhone: Smart Lock's and Vivint App's Highlights shrank to a strip with 3pt labels (upright), and
    Smart Hub's headline was drawn over the hub's screen (sideways)."""
    page.goto(sweep.BASE + 'recruit/index.html?art#products'); page.wait_for_function("() => window.FRPD && window.FR && FR.snapshot().boot === 'ready'"); page.wait_for_timeout(1500)
    if page.viewport_size['width'] > page.viewport_size['height']:
        page.evaluate("() => FRPD.open('shp2')"); page.wait_for_timeout(1800)
        return page.evaluate("""() => { const v = document.querySelector('#frpd .ov-m').getBoundingClientRect(), h = document.querySelector('#frpd .ov-t h1'), r = document.createRange(); r.selectNodeContents(h);
          const s = Math.max(v.width / 1376, v.height / 1032), hub = v.left + (v.width - 1376 * s) / 2 + .27 * 1376 * s, t = Math.max(...[...r.getClientRects()].map(q => q.right));   // (the hub's left edge in the clip)
          return t > hub ? 'the headline runs ' + Math.round(t - hub) + 'px over the hub' : null; }""")
    for k in ('lock', 'app'):
        page.evaluate("k => FRPD.open(k)", k); page.wait_for_timeout(1500)
        m = page.evaluate("""async () => { const i = document.querySelector('#frpd .fd-in'), s = i.querySelector('.hl'), w = ms => new Promise(r => setTimeout(r, ms)); i.scrollTo(0, s.offsetTop); await w(500);
          const b = [...s.querySelectorAll('.hl-b button')].filter(x => x.offsetWidth); if (b.length < 5) return 'no feature buttons'; const cd = document.querySelector('#frpd .fd-cd').getBoundingClientRect();
          for (const x of b) { x.click(); await w(60); const im = s.querySelector('.st-w img.on').closest('.st-c').getBoundingClientRect(), q = b[0].getBoundingClientRect();
            if (parseFloat(getComputedStyle(x).fontSize) < 10 || !x.textContent.trim()) return 'a feature name is too small';
            if (im.width < 60 || (im.width < cd.width * .8 && im.height < cd.height * .25)) return 'the picture is only ' + Math.round(im.width) + 'x' + Math.round(im.height);
            if (im.bottom > q.top + 1 || im.top < s.querySelector('.hl-h').getBoundingClientRect().bottom - 1) return x.textContent + ': the picture runs into the words or buttons'; }
          return null; }""")
        if m: return k + ': ' + m
        page.evaluate("() => FRPD.close()"); page.wait_for_timeout(500)


@guard('ipad-portrait iphone')
def recruit_three_year_plan_is_big_enough_to_use(page):
    """2026-12-28: on an upright iPad the 3 Year Plan's boxes were 18pt tall and touched each other with half the page empty; on an iPhone
    the position "MGMT Group Leader" was cut off in its box."""
    page.goto(sweep.BASE + 'recruit/index.html?art#3-year-plan'); page.wait_for_function("() => window.FR && FR.snapshot().boot === 'ready'"); page.wait_for_timeout(4000)
    return page.evaluate("""() => { const S = document.getElementById('sec-three-year-plan'), L = [...S.querySelectorAll('[data-name="Plan year"] :is(input, select)')].filter(e => e.offsetWidth && getComputedStyle(e).visibility !== 'hidden'); if (L.length < 20) return 'plan boxes missing';
      const k = document.createElement('canvas').getContext('2d');
      for (const e of L) { const r = e.getBoundingClientRect(), n = e.getAttribute('aria-label'); if (r.height < 29) return n + ' is only ' + Math.round(r.height) + 'px tall';
        if (e.tagName === 'SELECT') { const g = getComputedStyle(e); k.font = g.fontWeight + ' ' + g.fontSize + ' ' + g.fontFamily; const ls = parseFloat(g.letterSpacing) || 0;
          for (const o of e.options) if (k.measureText(o.text).width + ls * o.text.length > e.clientWidth - parseFloat(g.paddingLeft) - parseFloat(g.paddingRight) + 1) return n + ': "' + o.text + '" does not fit'; } }
      for (const q of S.querySelectorAll('[data-name="Row labels"] > div > div')) if (q.scrollHeight > q.parentElement.clientHeight + 4) return 'the row name ' + q.textContent + ' runs out of its row';
      const c = S.querySelector('[data-name="Glass card"]').getBoundingClientRect(); return innerWidth > 600 && c.bottom > S.getBoundingClientRect().bottom - 60 ? 'the plan runs into the footer row' : null; }""")


@guard('ipad ipad-portrait iphone iphone-landscape')
def recruit_choosing_an_option_never_moves_a_menu(page):
    """2026-12-28 (Ethan): selecting an option never moves or resizes the buttons of its menu. Pro Spotlight's reps rose 6px, the Recruiting
    Guide's steps got wider, and the section menu's current name grew from 16 to 20. Every choice in these menus is measured before and after."""
    page.goto(sweep.BASE + 'recruit/index.html?art#commission-calculator'); page.wait_for_function("() => window.FR && FR.snapshot().boot === 'ready'"); page.wait_for_timeout(3500)
    MOVE = """async ([id, rx]) => { const w = ms => new Promise(r => setTimeout(r, ms)), S = document.getElementById(id), re = new RegExp(rx); if (!S) return 'section missing: ' + id;
      const B = () => [...S.querySelectorAll('button')].filter(b => b.offsetWidth && re.test((b.getAttribute('aria-label') || b.textContent).trim()));
      const snap = () => { const s = S.getBoundingClientRect(); return B().map(b => { const r = b.getBoundingClientRect(); return [r.left - s.left, r.top - s.top, r.width, r.height]; }); };
      const n = B().length; if (n < 2) return 'menu missing in ' + id + ' (' + n + ')'; B()[0].click(); await w(700); const a = snap();
      for (let i = 1; i < n; i++) { B()[i].click(); await w(600); const c = snap(); for (let k = 0; k < n; k++) for (let j = 0; j < 4; j++) if (Math.abs(a[k][j] - c[k][j]) > .5)
        return id + ': choosing "' + B()[i].textContent.trim().slice(0, 20) + '" moved or resized option ' + (k + 1) + ' by ' + Math.abs(a[k][j] - c[k][j]).toFixed(1) + 'px'; }
      return null; }"""
    for h, sec, rx in (('commission-calculator', 'pay-scales', '^(Sales Rep|Leader)$'), ('override-calculator', 'override-calculator', '^(Recruiter|MGMT Group|Area Director)$'),
                       ('5-streams-of-income', 'six-streams', '^0[1-5]'), ('path-to-progression', 'positions', '^LEVEL')):
        page.evaluate("h => { location.hash = '#' + h; }", h)
        for _ in range(24):
            page.wait_for_timeout(300)
            if page.evaluate("i => { const s = document.getElementById(i); return !!s && Math.abs(s.getBoundingClientRect().top) < 8 && FR.snapshot().nav === 'idle' && !!s.querySelector('button'); }", 'sec-' + sec): break
        page.wait_for_timeout(500); m = page.evaluate(MOVE, ['sec-' + sec, rx])
        if m: return m
    m = page.evaluate("""() => { const L = [...document.querySelectorAll('.layer')].pop(), s = [...L.querySelectorAll('.board nav a[href^="#sec-"] > span:last-child')].map(e => getComputedStyle(e)).map(c => c.fontSize + ' ' + c.fontWeight + ' ' + c.lineHeight);
      const soon = new Set(s); return s.length < 5 ? 'no section menu' : soon.size > 1 ? 'the section menu draws the current name in another size: ' + [...soon].join(' | ') : null; }""")
    if m: return m
    page.evaluate("() => { location.hash = '#recruiting-guide'; }"); page.wait_for_selector('.pg-rail a'); page.wait_for_timeout(1500)
    return page.evaluate("""async () => { const w = ms => new Promise(r => setTimeout(r, ms)), R = document.querySelector('.pg-rail'), as = [...R.querySelectorAll('a')];
      const snap = () => { const o = R.getBoundingClientRect(); return as.map(a => { const r = a.getBoundingClientRect(); return [r.left - o.left + R.scrollLeft, r.top - o.top + R.scrollTop, r.width, r.height]; }); }, a = snap();
      const ln = document.querySelector('.pg-ln').getBoundingClientRect(); if (Math.max(ln.width, ln.height) < 200) return "the guide's line is not drawn";
      const g = getComputedStyle(as[5].querySelector('b')).backgroundColor.match(/[\\d.]+/g).map(Number); if (g[0] + g[1] + g[2] < 300) return "the guide's coming steps are dark dots on a dark card";
      for (const i of [1, 4, 9]) { as[i].click(); await w(1500); const c = snap(); for (let k = 0; k < as.length; k++) for (let j = 0; j < 4; j++) if (Math.abs(a[k][j] - c[k][j]) > .5) return 'Recruiting Guide: choosing ' + as[i].textContent + ' moved ' + as[k].textContent + ' by ' + Math.abs(a[k][j] - c[k][j]).toFixed(1) + 'px'; }
      return null; }""")


@guard('ipad ipad-portrait iphone iphone-landscape')
def recruit_words_never_sit_on_a_bright_photo(page):
    """2026-12-28: Keys to Success and Awards (iPad), Awards (iPhone) and Travel (sideways iPhone) had their small words on a bright photo with no
    shade; Housing's city line sat on the brightest part of each card; Environment's paragraph ran over the faces on a sideways iPhone."""
    w, h = page.viewport_size['width'], page.viewport_size['height']; land = w > h and h < 500; phone = min(w, h) < 500
    SH = """([sid, lay]) => { const l = [...document.querySelectorAll('#sec-' + sid + ' > [data-name^="Background"] > [data-name="' + lay + '"]')]; if (!l.length) return sid + ': no shade layer';
      const c = getComputedStyle(l[0]), t = c.backgroundColor + ' ' + c.backgroundImage, a = (t.match(/rgba\\(0, 0, 0, ([\\d.]+)\\)/g) || []).map(x => +x.match(/([\\d.]+)\\)$/)[1]), flat = /rgba\\(0, 0, 0, 0\\)/.test(c.backgroundColor) ? a[1] : a[0];
      return c.display === 'none' || !(flat >= .4) ? sid + ': the shade over its bright photo is off (' + c.display + ', ' + flat + ')' : null; }"""
    for hs, sid, lay, on in (('keys-to-success', 'matts-big-3', 'Scrim', not phone), ('awards', 'awards', 'Blend to black', not land), ('travel', 'travel', 'Blend to black', land or not phone)):
        if not on: continue
        page.goto(sweep.BASE + 'nav/ver.js'); page.goto(sweep.BASE + 'recruit/index.html?art#' + hs, timeout=60000); page.wait_for_function("() => window.FR && FR.snapshot().boot === 'ready'"); page.wait_for_timeout(3500)
        m = page.evaluate(SH, [sid, lay])
        if m: return m
    page.goto(sweep.BASE + 'nav/ver.js'); page.goto(sweep.BASE + 'recruit/index.html?art#housing', timeout=60000); page.wait_for_function("() => window.FR && FR.snapshot().boot === 'ready'"); page.wait_for_timeout(3500)
    m = page.evaluate("""() => { for (const c of document.querySelectorAll('#sec-housing [data-name="Housing card"]')) { const f = c.querySelector('[aria-hidden="true"][style*="linear-gradient"]'); if (!f) return 'housing: no fade on a card';
        if (!/rgba\\(8, ?10, ?10, ?0?\\.62\\) 38%/.test(f.getAttribute('style'))) return "housing: the card's fade starts under the city line";
        const n = c.querySelector('div[style*="top: 120px"]'); if (n && c.closest('html').classList.contains('pstack') && (n.getBoundingClientRect().right > c.getBoundingClientRect().right || n.scrollWidth > n.offsetWidth + 1)) return 'housing: a name is cut off at its card'; } return null; }""")
    if m or not land: return m
    page.evaluate("() => { location.hash = '#environment'; }"); page.wait_for_timeout(5000)
    return page.evaluate("""() => { const p = document.querySelector('#sec-environment [data-name="Environment intro"]').getBoundingClientRect(); return p.right > innerWidth / 2 + 6 ? 'environment: the paragraph runs over the faces, ' + Math.round(p.right) + ' of ' + innerWidth : null; }""")


@guard('ipad ipad-portrait iphone-landscape')
def recruit_small_buttons_take_a_finger(page):
    """2026-12-28: the star, Sales rules, Guide and Create custom flow took taps on 22 to 27 points only. Each answers to a finger-tall area (looks unchanged)."""
    land = page.viewport_size['height'] < 500
    page.goto(sweep.BASE + 'recruit/index.html?art#housing', timeout=60000); page.wait_for_function("() => window.FR && FR.snapshot().boot === 'ready'"); page.wait_for_timeout(4000)
    page.mouse.move(400, 200)
    return page.evaluate("""land => { const L = [...document.querySelectorAll('.layer')].pop(), S = L.querySelector('section.frcur') || document.getElementById('sec-housing');
      const B = [['star', S.querySelector('.favw .fstar')], ['Sales rules', S.querySelector('.favw .ffp')]]; if (land) B.push(['Guide', L.querySelector('.board [aria-label="Open the recruiting guide"]')], ['Create custom flow', L.querySelector('.board .pgflow')]);
      for (const [n, e] of B) { if (!e || !e.offsetWidth) return n + ': not there'; const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, hit = d => { const t = document.elementFromPoint(x, y + d); return !!t && (t === e || e.contains(t)); };
        let a = 0, b = 0; while (a < 40 && hit(-a - 1)) a++; while (b < 40 && y + b + 1 < innerHeight && hit(b + 1)) b++; const T = a + b + 1; if (T < 40) return n + ': takes taps on ' + T + ' points only'; }
      return null; }""", land)


@guard('ipad')
def recruit_home_menu_opens_from_a_keyboard(page):
    """2026-12-28: with a keyboard the home menu's four names (and the header's page names) could not be reached or opened"""
    page.goto(sweep.BASE + 'recruit/index.html?art', timeout=60000); page.wait_for_function("() => window.FR && FR.snapshot().boot === 'ready'"); page.wait_for_timeout(3000)
    m = page.evaluate("""() => { const l = ['ph3', 'ph6', 'ph4', 'ph7'].map(i => document.getElementById(i)); const b = l.find(e => !e || e.tabIndex !== 0 || e.getAttribute('role') !== 'button'); if (b !== undefined) return (b ? b.dataset.name : 'a name') + ' is not reachable by keyboard'; l[2].focus(); return document.activeElement === l[2] ? null : 'it does not take the focus'; }""")
    if m: return m
    page.keyboard.press('Enter')
    for _ in range(20):
        page.wait_for_timeout(300)
        if page.evaluate("() => !!document.getElementById('sec-opportunity') || !!document.getElementById('sec-pay-scales')"): return None
    return 'Enter on Opportunity did not open it'


@guard('iphone')
def recruit_phone_arrow_and_message_stay_off_the_words(page):
    """2026-12-28: the blinking down arrow rested on top of a line of text, and "Added to My flow" covered the tab bar's names"""
    page.goto(sweep.BASE + 'recruit/index.html?art#freedom', timeout=60000); page.wait_for_function("() => window.FR && FR.snapshot().boot === 'ready'"); page.wait_for_timeout(4000)
    for y in (0, 40, 80, 120, 160, 200):
        page.evaluate("y => { const s = document.getElementById('sec-freedom').closest('.stk-sc') || document.querySelector('.stk-sc'); if (y) s.scrollTop += 40; }", y); page.wait_for_timeout(1100)
        m = page.evaluate("""() => { const b = [...document.querySelectorAll('.secdn')].find(e => !e.classList.contains('gone')); if (!b || b.classList.contains('off')) return null; const l = b.offsetLeft + 8, t = b.offsetTop + 10, r = l + b.offsetWidth - 16, d = t + b.offsetHeight - 20, g = document.createRange();
          const w = document.createTreeWalker(document.getElementById('sec-freedom'), NodeFilter.SHOW_TEXT); let x; while ((x = w.nextNode())) { if (!x.data.trim()) continue; g.selectNodeContents(x); for (const q of g.getClientRects()) if (q.right > l && q.left < r && q.bottom > t && q.top < d) return 'the arrow sits on "' + x.data.trim().slice(0, 30) + '"'; } return null; }""")
        if m: return m
    page.evaluate("() => document.querySelector('#phdr .ph-fav .fstar').click()"); page.wait_for_timeout(700)
    return page.evaluate("""() => { const t = document.querySelector('.ftoast.on'), f = document.getElementById('pfoot'); if (!t) return 'no message after a star'; const gap = f.getBoundingClientRect().top - t.getBoundingClientRect().bottom; return gap < 2 ? 'the message covers the tab bar (' + gap.toFixed(0) + ')' : null; }""")


@guard('iphone-landscape')
def recruit_half_photos_fade_in_on_sideways_iphones(page):
    """2026-12-17: Fast Recruit > Environment on an iPhone held sideways: the team photo on the right half began in a hard straight
    line against the black left half. The phone rule that turns off photo shades also turned off the half photo's fade-in from
    the left. Photos never end in a hard line: the right-half photo must keep its soft fade."""
    page.goto(sweep.BASE + 'recruit/index.html?art#environment'); page.wait_for_timeout(6000)
    return page.evaluate("""() => { const ph = document.querySelector('#sec-environment .lbg-half'); if (!ph) return 'the Environment photo is not a right-half photo';
      const r = ph.getBoundingClientRect(); if (r.width < 2) return 'the Environment photo is not showing';
      const a = getComputedStyle(ph, '::after'); if (a.display === 'none' || a.content === 'none' || !/gradient/.test(a.backgroundImage))
        return 'the Environment photo starts in a hard line (no fade in from the left)'; return null; }""")


@guard('ipad iphone')
def one_3d_scene_at_a_time(page):
    """2026-12-10 (crash report #33): iOS closed Fast Pitch with the 3D Home still loaded under the Smart Hub's 3D on iPads (only
    iPhones let the house go), plus a hidden copy of the Dashboard. Only one 3D scene may be loaded at a time, and the hidden
    Dashboard frame must be gone while one is."""
    q = """() => { const t = document.querySelector('#tour3d>iframe'), h = document.getElementById('emuF'), hs = h && h.getAttribute('src');
      return { house: !!t, hub: !!hs && hs !== 'about:blank', emb: !!document.querySelector('iframe.shpn-emb:not(.on)') }; }"""
    pitch(page, '3d', 7000)
    a = page.evaluate(q)
    if not a['house']: return 'the 3D Home did not load'
    if a['hub']: return 'the Smart Hub 3D is still loaded in the 3D Home'
    if a['emb']: return 'the hidden Dashboard frame is still loaded in the 3D Home'
    page.evaluate("() => { location.hash = '#go=hub/modes'; }"); page.wait_for_timeout(4000)
    b = page.evaluate(q)
    if not b['hub']: return 'the Smart Hub 3D did not load on Modes'
    if b['house']: return 'the 3D Home is still loaded under the Smart Hub 3D'
    if b['emb']: return 'the hidden Dashboard frame is still loaded under the Smart Hub 3D'
    return None


@guard('ipad iphone')
def the_3d_home_uses_compressed_textures(page):
    """2026-12-12 (crash report #37): iPhones still ran out of memory about a minute into the 3D Home on v449. The house's
    lightmaps, floor/roof/grass pictures and furniture now load as compressed GPU textures (KTX2, pitch/assets/tour/ktx.jpg and
    the k/ entries in house.jpg), which take about a third less memory. They must keep loading compressed, with no loader errors."""
    errs = []
    page.on('console', lambda m: errs.append(m.text) if m.type in ('error', 'warning') and ('ktx' in m.text.lower() or 'RGBA32' in m.text) else None)
    page.on('pageerror', lambda e: errs.append(str(e)))
    pitch(page, '3d', 7000)
    warm = False
    for _ in range(60):
        warm = page.evaluate("() => { const f = document.querySelector('#tour3d>iframe'); try { return !!(f && f.contentWindow.__warm); } catch(e) { return false; } }")
        if warm: break
        page.wait_for_timeout(1500)
    if not warm: return 'the 3D Home did not finish loading'
    page.wait_for_timeout(1500)
    r = page.evaluate("""() => { const w = document.querySelector('#tour3d>iframe').contentWindow, T = w.__tour, seen = new Set(); let c = 0, lm = 0;
      T.scene.traverse(o => { for (const m of (o.material ? [].concat(o.material) : [])) for (const k in m) { const t = m[k];
        if (t && t.isCompressedTexture && !seen.has(t)) { seen.add(t); c++; if ((t.userData.ktx || '').startsWith('bake/')) lm++; } } });
      return { c, lm }; }""")
    if r['c'] < 30: return f"only {r['c']} compressed textures in the 3D Home (expected 40+): the KTX2 pictures did not load"
    if r['lm'] < 3: return f"only {r['lm']} of the 3 lightmaps loaded compressed"
    bad = [e for e in errs if 'ktx' in e.lower() or 'RGBA32' in e]
    return ('3D Home texture loader: ' + bad[0][:150]) if bad else None


@guard('ipad iphone')
def scenes_show_one_hub_screen_in_the_corner_never_a_copy(page):
    """2026-12-17 (Ethan: a rep presses Scenes in the 3D Home, the screen goes white and the app closes, on iPhone and iPad). An
    automation showed a copy of the Smart Hub screen in the corner: a second frame holding a copy of the live hub page, on top of
    the live one and the house. A lighter copy (PR 324) was not enough (another iPad crash the same evening), so Ethan chose one hub
    screen: while an automation plays away from the hub, the one real hub frame sits in the corner, and no second hub page exists."""
    pitch(page, '3d', 7000)
    warm = False
    for _ in range(60):
        warm = page.evaluate("() => { const f = document.querySelector('#tour3d>iframe'); try { return !!(f && f.contentWindow.__warm && f.contentWindow.__demo); } catch(e) { return false; } }")
        if warm: break
        page.wait_for_timeout(1500)
    if not warm: return 'the 3D Home did not finish loading'
    q = """() => { const w = document.querySelector('#tour3d>iframe').contentWindow, d = w.document, h = d.querySelector('#dmHub'), r = h.getBoundingClientRect();
      const fr = [...d.querySelectorAll('iframe')], hubs = fr.filter(f => { try { return !!f.contentDocument.getElementById('gB'); } catch(e) { return false; } });
      return { run: !!w.__demo.MODE.run, hubs: hubs.length, frames: fr.length, inHub: hubs.length === 1 && hubs[0].parentElement === h, pip: h.classList.contains('pip'), vis: h.classList.contains('vis'),
        op: +getComputedStyle(h).opacity, x: r.left, y: r.top, w: r.width, r: r.right, W: w.innerWidth, H: w.innerHeight, copy: !!d.querySelector('#dmHubM') }; }"""
    start = "() => { document.querySelector('#tour3d>iframe').contentWindow.__demo.automation('stay'); }"
    skip = "() => { const b = document.querySelector('#tour3d>iframe').contentWindow.document.querySelector('#dmSkip'); if (b) b.click(); }"
    r = None
    for attempt in range(3):   # a run whose hub page took over 3 s to load plays without it (by design): the next run has it loaded
        page.evaluate(start); shown = False
        for _ in range(40):
            r = page.evaluate(q)
            if r['hubs'] and r['pip'] and r['vis'] and r['op'] > .9: shown = True; break
            page.wait_for_timeout(700)
        if shown or r['copy'] or r['hubs'] > 1: break
        page.evaluate(skip)
        for _ in range(40):
            if not page.evaluate(q)['run']: break
            page.wait_for_timeout(700)
    if not r['hubs']: return 'an automation did not load the Smart Hub screen'
    if r['hubs'] != 1 or r['copy']: return f"an automation holds a second Smart Hub page ({r['hubs']} live, copy frame {r['copy']}): there must be exactly one hub screen and no copy"
    if not r['inHub']: return 'the one Smart Hub page is not the live hub frame'
    if not (r['pip'] and r['vis'] and r['op'] > .9): return 'the hub screen never showed in the corner while the automation played'
    if not (r['w'] > 150 and r['x'] > r['W'] * .3 and r['r'] <= r['W'] + 1 and 0 <= r['y'] < r['H'] * .3): return f"the corner hub screen is not in the top right corner ({round(r['x'])},{round(r['y'])} width {round(r['w'])} on {r['W']}x{r['H']})"
    page.evaluate(skip)
    for _ in range(40):
        r = page.evaluate(q)
        if not r['run'] and not r['pip']: break
        page.wait_for_timeout(700)
    if r['run']: return 'the automation did not end after Skip'
    if r['pip']: return 'the hub screen stayed in the corner after the automation ended'
    return None


@guard('ipad iphone')
def phones_skip_the_3d_home_room_reflections(page):
    """2026-12-12 (crash report #37, still on v450): iPhones ran out of memory in the 3D Home. Phones and the older 2-3 GB iPads skip
    the room reflection probes, which doubled the shader programs; newer iPads keep them."""
    w, h = page.viewport_size['width'], page.viewport_size['height']; phone = w < 600
    page.add_init_script("try{ Object.defineProperty(Navigator.prototype,'maxTouchPoints',{get:()=>5});"   # (the test browser's
        f" Object.defineProperty(Screen.prototype,'width',{{get:()=>{w}}}); Object.defineProperty(Screen.prototype,'height',{{get:()=>{h}}}); }}catch(e){{}}")   # screen is a desktop's)
    pitch(page, '3d', 7000)
    warm = False
    for _ in range(60):
        warm = page.evaluate("() => { const f = document.querySelector('#tour3d>iframe'); try { return !!(f && f.contentWindow.__warm); } catch(e) { return false; } }")
        if warm: break
        page.wait_for_timeout(1500)
    if not warm: return 'the 3D Home did not finish loading'
    page.wait_for_timeout(1500)
    r = page.evaluate("() => { const T = document.querySelector('#tour3d>iframe').contentWindow.__tour; return { slim: T.SLIM, programs: T.renderer.info.programs.length }; }")
    if phone and not r['slim']: return 'the phone 3D Home is not in light mode (room reflections are on)'
    if phone and r['programs'] > 160: return f"the phone 3D Home compiled {r['programs']} shader programs (light mode should stay under 160)"
    if not phone and r['slim']: return 'a newer iPad got the light 3D Home (only phones and older iPads should)'
    return None


@guard('ipad iphone')
def the_3d_home_shares_repeated_shapes(page):
    """2026-12-12 (crash report #37): the 3D Home kept 65 MB of shapes on an iPhone, 20 MB of it the same product parts stored
    hundreds of times over. Identical shapes must be shared and normals packed (slimGeo), keeping it under 45 MB."""
    pitch(page, '3d', 7000)
    warm = False
    for _ in range(60):
        warm = page.evaluate("() => { const f = document.querySelector('#tour3d>iframe'); try { return !!(f && f.contentWindow.__warm); } catch(e) { return false; } }")
        if warm: break
        page.wait_for_timeout(1500)
    if not warm: return 'the 3D Home did not finish loading'
    r = page.evaluate("""() => { const w = document.querySelector('#tour3d>iframe').contentWindow, T = w.__tour, gs = new Set(); let n = 0;
      T.scene.traverse(o => { const g = o.geometry; if (!g || gs.has(g)) return; gs.add(g);
        for (const k in g.attributes) { const a = g.attributes[k], arr = a.array || (a.data && a.data.array); if (arr) n += arr.byteLength; } if (g.index) n += g.index.array.byteLength; });
      /* the same shape kept twice: equal corners under another name (freed ones are gone, nothing to compare) */
      const seen = new Set(); let twice = 0, bytes = 0; for (const g of gs) { const p = g.attributes.position, arr = p && p.array; if (!arr || arr.length < 9) continue;
        let h = 2166136261; const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength), step = Math.max(1, u.length >> 14); for (let i = 0; i < u.length; i += step) h = Math.imul(h ^ u[i], 16777619);
        const nm = g.attributes.normal && g.attributes.normal.array, uv = g.attributes.uv && g.attributes.uv.array; for (const a of [nm, uv, g.index && g.index.array]) if (a) { const s = Math.max(1, a.length >> 12); for (let i = 0; i < a.length; i += s) h = Math.imul(h ^ Math.round(a[i] * 1000), 16777619); }
        const k = h + '|' + arr.length + '|' + (g.index ? g.index.count : 0) + '|' + Object.keys(g.attributes).join(); if (seen.has(k)) { twice++; bytes += arr.byteLength; } else seen.add(k); }
      return { mb: Math.round(n / 1048576), shared: (w.__slim || {}).shared || 0, twice, kb: Math.round(bytes / 1024), kept: gs.size }; }""")
    # (until 2026-12-30 this asked for 300 shared shapes: most were the old neighborhood's fences and homes, now one shape with nothing to share.
    #  Copies left over are counted themselves instead)
    if r['shared'] < 100: return f"only {r['shared']} repeated shapes were shared in the 3D Home (is slimGeo still running?)"
    if r['twice'] > 60 or r['kb'] > 1024: return f"{r['twice']} shapes ({r['kb']} KB) are kept more than once in the 3D Home"
    if r['mb'] > 45: return f"the 3D Home keeps {r['mb']} MB of shapes (should stay under 45 MB)"
    return None


@guard('ipad')
def the_3d_home_survives_a_failed_plan_read(page):
    """2026-12-17 (crash report #104): on an iPad the 3D Home's floor plan (mdl/ranch.json, read from the downloaded bundle) failed to
    read once and the tour died with "null is not an object (evaluating 'RJ.FL')". A failed read must be tried again and, if it still
    fails, show the loader's failure card with Try again, never a script error."""
    errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    page.add_init_script("""(() => { const f = window.fetch; window.fetch = function(u){ const s = String(u && u.url || u);
      if (/assets\\/tour\\//.test(location.pathname) && s.startsWith('blob:')) return Promise.reject(new TypeError('Load failed'));
      return f.apply(this, arguments); }; })()""")
    pitch(page, '3d', 9000)
    st = None
    for _ in range(10):
        st = page.evaluate("""() => { const f = document.querySelector('#tour3d>iframe'); try { const d = f.contentDocument;
          return { fail: !!d.querySelector('#loading.fail'), retry: !!d.getElementById('ldRetry') }; } catch(e) { return null; } }""")
        if st and st['fail']: break
        page.wait_for_timeout(1000)
    bad = [e for e in errs if 'RJ' in e or 'ranch' in e]
    if bad: return '3D Home script error when the plan could not be read: ' + bad[0][:150]
    if not st: return 'the 3D Home frame did not open'
    if not st['fail'] or not st['retry']: return 'the 3D Home did not show its failure card with Try again when the plan could not be read'
    return None


@guard('ipad')
def the_doorbell_sits_on_the_stone_with_its_goof_plate(page):
    """2026-12-30 (Ethan: "the doorbell camera is floating off of the rock ... make sure the goof plate sits flush on the stone"): it hung 2 cm in
    front of the wall. The plate must meet the stone, the doorbell must meet the plate, and the doorbell on its own (PreView, Specs) has no plate."""
    pitch(page, '3d', 7000)
    for _ in range(60):
        if page.evaluate("() => { const f = document.querySelector('#tour3d>iframe'); try { return !!(f && f.contentWindow.__warm); } catch(e) { return false; } }"): break
        page.wait_for_timeout(1500)
    else: return 'the 3D Home did not finish loading'
    r = page.evaluate("""() => { const T = document.querySelector('#tour3d>iframe').contentWindow.__tour, H = T.THREE; let plate = null;
      T.byKey.dbcp.model.traverse(o => { if (o.userData.goof) plate = o; }); if (!plate) return 'the doorbell has no goof plate';
      let alone = 0; T.MODELS.dbcp().traverse(o => { if (o.userData.goof) alone++; }); if (alone) return 'the doorbell on its own shows the goof plate too';
      const m = plate.parent, b = new H.Box3().setFromObject(plate), d = new H.Box3(); m.updateMatrixWorld(true); m.children.forEach(c => { if (c !== plate) d.union(new H.Box3().setFromObject(c)); });
      const solid = []; T.scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh) solid.push(o); });
      for (const [x, y] of [[b.min.x - .02, (b.min.y + b.max.y)/2], [b.max.x + .02, (b.min.y + b.max.y)/2], [(b.min.x + b.max.x)/2, b.min.y - .02], [(b.min.x + b.max.x)/2, b.max.y + .02]]) {
        const h = new H.Raycaster(new H.Vector3(x, y, b.max.z + .3), new H.Vector3(0, 0, -1), 0, .6).intersectObjects(solid, false).filter(h => h.object.visible && h.object.material && h.object.material.visible !== false && !h.object.material.transparent && h.object !== plate)[0];
        if (!h) return 'no wall found beside the plate'; const gap = b.min.z - h.point.z; if (gap > .0005) return 'the goof plate stands ' + (gap*1000).toFixed(1) + ' mm off the wall'; if (b.max.z - h.point.z < .002) return 'the goof plate is sunk into the wall'; }
      const g = d.min.z - b.max.z; if (g > .0015) return 'the doorbell stands ' + (g*1000).toFixed(1) + ' mm off its goof plate'; if (g < -.004) return 'the doorbell is sunk into its goof plate by ' + (-g*1000).toFixed(1) + ' mm';
      return null; }""")
    return r


@guard('ipad')
def the_3d_home_never_shows_an_old_product(page):
    """2026-12-29 (Ethan: "the new doorbell camera reverted back to an old version"): when pictures loaded slowly the Doorbell drew its logo
    before the picture was there, threw, and the old simple model silently took its place. With every picture 4 s late, no product may fall back."""
    page.add_init_script("""(() => { if (!/assets\\/tour\\//.test(location.pathname)) return; const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); window.__late = 0;
      Object.defineProperty(HTMLImageElement.prototype, 'src', { get() { return d.get.call(this); }, set(v) { if (/^blob:/.test(v)) { __late++; setTimeout(() => d.set.call(this, v), 4000); } else d.set.call(this, v); } }); })()""")
    warn = []; page.on('console', lambda m: warn.append(m.text[:160]) if m.text.startswith('prod/') else None)
    pitch(page, '3d', 9000)
    st = None
    for _ in range(25):
        st = page.evaluate("""() => { const f = document.querySelector('#tour3d>iframe'); try { const w = f.contentWindow; return { up: !!w.__tour, late: w.__late, bad: w.__prodBad || [] }; } catch(e) { return null; } }""")
        if warn or (st and (st['up'] or st['bad'])): break
        page.wait_for_timeout(1000)
    if warn or (st and st['bad']): return 'a product fell back to its old model: ' + (warn[0] if warn else ', '.join(st['bad']))
    if not st or not st['up']: return 'the 3D Home did not open with slow pictures'
    if not st['late']: return 'the test did not slow any picture down (it checks nothing)'
    return None


@guard('ipad')
def bathroom_mirrors_reflect_the_room_and_let_go(page):
    """2026-12-30 (Ethan: "I want it to be consistent"): bathroom mirrors were flat gray panels, plain walls had smudges. A mirror in view must show the
    room (many different colours), the picture behind it must be given back after leaving, and walls must read their light smoothly."""
    pitch(page, '3d', 9000)
    fr = next((x for x in page.frames if 'assets/tour/index.html' in x.url), None)
    if not fr: return 'the 3D Home did not open'
    fr.wait_for_function('() => window.__tour && window.__warm', timeout=60000)
    page.wait_for_timeout(6000)      # (its opening view settles first)
    see = """([x, y, z, a, b, c]) => { const T = __tour; T.controls.minDistance = 0; T.state.idleAt = 1e12; T.controls.target.set(a, b, c); T.camera.position.set(x, y, z); T.camera.near = .01; T.camera.updateProjectionMatrix(); }"""
    fr.evaluate(see, [8.4, 1.6, -3.2, 6.87, 1.4, -3.2]); page.wait_for_timeout(2500)
    r = fr.evaluate("""() => { const T = __tour, M = T.MIR, rt = M && M.rt; let n = 0; if (rt) { const w = rt.width, h = rt.height, b = new Uint16Array(4*w*h), s = new Set();
        T.renderer.readRenderTargetPixels(rt, 0, 0, w, h, b); for (let i = 0; i < b.length; i += 4*37) s.add((b[i] >> 6) + ',' + (b[i+1] >> 6) + ',' + (b[i+2] >> 6)); n = s.size; }
        let sm = false; T.scene.traverse(o => { if (o.isMesh && o.material && o.material.defines && 'SMOOTHLM' in o.material.defines) sm = true; }); return { rt: !!rt, n, sm, slim: !!T.SLIM }; }""")
    if not r['rt'] or r['n'] < 40: return f'the bathroom mirror shows no room ({r})'
    if not r['slim'] and not r['sm']: return 'walls no longer read their light smoothly (smudges come back)'
    fr.evaluate(see, [0, 1.6, 0, 1, 1.5, 0]); page.wait_for_timeout(4000)
    if fr.evaluate('() => !!__tour.MIR.rt'): return 'the mirror picture stays in memory after leaving the bathroom'
    return None


@guard('ipad')
def two_open_3d_homes_are_not_a_crash(page):
    """2026-12-29 (Ethan: the Indoor Camera lost its reflections): a second 3D Home in another tab took the first one for a crash and showed the
    plainer house for 30 days. A second open home must leave the full look on; a home that really died (its mark is left, its page is gone) must not."""
    pitch(page, '3d', 6000)
    q = "() => { const f = document.querySelector('#tour3d>iframe'); try { return !!f.contentWindow.__tour; } catch(e) { return false; } }"
    def up(p):
        for _ in range(25):
            if p.evaluate(q): return True
            p.wait_for_timeout(1000)
        return False
    if not up(page): return 'the first 3D Home did not open'
    if not page.evaluate("localStorage.getItem('fpTourOpen')"): return 'an open 3D Home leaves no mark, so a crash would go unnoticed'
    two = page.context.new_page(); two.set_viewport_size(page.viewport_size)
    pitch(two, '3d', 6000)
    if not up(two): return 'the second 3D Home did not open'
    if page.evaluate("localStorage.getItem('fpTourLite')"): return 'a second open 3D Home was taken for a crash (plainer look for a month)'
    page.goto('about:blank'); page.wait_for_timeout(500)
    if not two.evaluate("localStorage.getItem('fpTourOpen')"): return 'closing one 3D Home wiped the mark of the other'
    two.evaluate("localStorage.setItem('fpTourOpen', JSON.stringify({gone: Date.now()}))")
    pitch(page, '3d', 6000); lite = None
    for _ in range(15):
        lite = page.evaluate("localStorage.getItem('fpTourLite')")
        if lite: break
        page.wait_for_timeout(1000)
    two.close()
    return None if lite else 'a 3D Home that died on screen no longer brings the lighter house'


@guard('ipad')
def offline_helper_without_a_worker_is_no_crash(page):
    """2026-12-10 (crash report #36): a service worker registration with no worker in it made nav/shpnav.js throw
    "null is not an object (evaluating 'w.addEventListener')". It must fail quietly instead."""
    errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    page.add_init_script("""(() => { window.__shpnDlReal = true; if (!navigator.serviceWorker) return; const sw = navigator.serviceWorker;
      const fake = { scope: location.origin + '/pitch/', active: null, waiting: null, installing: null, addEventListener() {}, update: () => Promise.reject(new Error('x')) };
      sw.getRegistration = () => Promise.resolve(fake); sw.register = () => Promise.resolve(fake); })()""")
    pitch(page, 'home', 6000)
    bad = [e for e in errs if 'addEventListener' in e]
    return ('nav/shpnav.js threw: ' + bad[0][:150]) if bad else None


@guard()
def recorder_stays_removed(page):
    """2026-12-13: Vivint Legal denied the Recorder Tool, so it was taken out. Nothing may ask for the microphone, no Recorder
    button / widget / menu entry may come back, and recordings a device kept from before are wiped on the next open
    (the 'shp-rec' IndexedDB and the shprec_* keys, nav/shpnav.js)."""
    page.add_init_script("""(() => { window.__gum = 0; const md = navigator.mediaDevices; if (md) md.getUserMedia = () => { window.__gum++; return Promise.reject(new DOMException('test', 'NotAllowedError')); };
      if (!sessionStorage.getItem('__recseed')) { sessionStorage.setItem('__recseed', '1'); localStorage.removeItem('shp_recgone');
        localStorage.setItem('shprec_live', '{"id":"x"}'); const r = indexedDB.open('shp-rec', 1); r.onupgradeneeded = () => r.result.createObjectStore('recs'); r.onsuccess = () => r.result.close(); } })()""")
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(1000)
    page.reload(); page.wait_for_timeout(4000)
    return page.evaluate("""async () => {
      if (window.__gum) return 'something asked for the microphone';
      if (window.SHPRec || document.querySelector('#secRec, [data-k="rec"], .shpn-rrec, [data-ra="rec"], script[src*="connect/rec"], link[href*="connect/rec"]')) return 'the Recorder is back';
      if (Object.keys(localStorage).some(k => k.indexOf('shprec_') === 0)) return 'old Recorder keys were not cleared';
      if (indexedDB.databases) { const d = await indexedDB.databases(); if (d.some(x => x.name === 'shp-rec')) return 'old recordings (IndexedDB shp-rec) were not wiped'; }
      return null; }""")


@guard()
def door_tracker_plus_minus_are_centred(page):
    """2026-12-11: on Ethan's iPad the - and + in the Door tracker's round buttons sat left of centre (grid centring alone did
    not hold in iPad Safari). Each round button must centre its icon with flex and an auto margin, and the icon must sit dead centre."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3000)
    out = []
    for mode in ('set:inst', 'main'):
        page.evaluate("(m) => { if (window.shpcWidget) shpcWidget.close(true); window.shpcDoors && shpcDoors.open(m); }", mode); page.wait_for_timeout(900)
        r = page.evaluate("""() => { const bs = [...document.querySelectorAll('.wov .dt-pb, .wov .dt-back')]; if (!bs.length) return 'no round buttons in the Door tracker';
          for (const b of bs) { const cs = getComputedStyle(b), sv = b.querySelector('svg'); if (!sv) continue;
            if (cs.display !== 'flex' || cs.justifyContent !== 'center' || cs.alignItems !== 'center') return (b.getAttribute('aria-label') || 'a button') + ' does not centre with flex (' + cs.display + ')';
            if (getComputedStyle(sv).marginLeft !== getComputedStyle(sv).marginRight) return 'the icon in ' + (b.getAttribute('aria-label') || 'a button') + ' has no auto margin';
            const a = b.getBoundingClientRect(), c = sv.getBoundingClientRect();
            if (Math.abs((c.left + c.width / 2) - (a.left + a.width / 2)) > 1 || Math.abs((c.top + c.height / 2) - (a.top + a.height / 2)) > 1) return 'the icon in ' + (b.getAttribute('aria-label') || 'a button') + ' is off centre'; }
          return null; }""")
        if r: out.append(mode + ': ' + r)
    return '; '.join(out) or None


@guard()
def door_tracker_past_day_tap_keeps_strip_still(page):
    """2026-12-11: tapping a past date in the Door tracker's Past days made the date strip jump (it was rebuilt and slid back
    to today's end). The strip must open with today at the right end and stay exactly where it is when a day is tapped."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3000)
    page.evaluate("() => { if (window.shpcWidget) shpcWidget.close(true); window.shpcDoors && shpcDoors.open('hist'); }"); page.wait_for_timeout(900)
    return page.evaluate("""async () => { const q = () => document.querySelector('.wov .dt-days'); let s = q(); if (!s) return 'no Past days strip';
      const end = s.scrollWidth - s.clientWidth; if (end > 4 && Math.abs(s.scrollLeft - end) > 4) return 'the strip did not open at today (' + s.scrollLeft + ' of ' + end + ')';
      s.style.scrollBehavior = 'auto'; s.scrollLeft = Math.max(0, end - 200); s.style.scrollBehavior = ''; await new Promise(r => setTimeout(r, 300));
      const at = q().scrollLeft, R = q().getBoundingClientRect();
      const b = [...q().querySelectorAll('button')].find(x => { const r = x.getBoundingClientRect(); return r.left > R.left + 20 && r.right < R.right - 20 && !x.classList.contains('on'); });
      if (!b) return 'no day to tap'; b.click();
      for (let i = 0; i < 30; i++) { await new Promise(r => requestAnimationFrame(r)); if (Math.abs(q().scrollLeft - at) > 1) return 'the strip moved from ' + at + ' to ' + q().scrollLeft + ' after a tap'; }
      return q().querySelector('.on') && q().querySelector('.on').dataset.dt === b.dataset.dt ? null : 'the tapped day was not chosen'; }""")


@guard()
def door_counter_minimize_pill(page):
    """2026-12-11 (new): the Door counter's minimize button turns it into a pill floating over the app (nav/shpnav.js pillMake);
    since 2026-12-12 (Ethan) a small tile, not a long bar, with no buttons overlapping.
    It must close the counter, show the pill inside the open part of the screen (never over the side bar), log a knock with a
    tap, tuck away at the right edge leaving a tab when dragged there, come back on a tap of the tab, and go away with X."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3000)
    page.evaluate("() => { localStorage.removeItem('shpc_dpill'); if (window.shpcWidget) shpcWidget.close(true); window.shpcDoors && shpcDoors.open(); }"); page.wait_for_timeout(900)
    if not page.query_selector('.wov.on .dt-min'): return 'no minimize button in the open counter'
    page.click('.wov.on .dt-min'); page.wait_for_timeout(900)
    r = page.evaluate("""() => { const p = document.querySelector('.shpn-dpill.in'); if (!p) return 'no pill after minimize';
      if (document.querySelector('.wov.on')) return 'the counter stayed open';
      const b = p.getBoundingClientRect(), rw = (window.SHPNav && SHPNav.railW()) || 0;
      if (b.left < rw || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight) return 'the pill is off the open screen ' + JSON.stringify(b);
      for (const s of ['.shpn-dpg', '.shpn-dpk', '.shpn-dpi', '.shpn-dpu', '.shpn-dpe', '.shpn-dpx']) if (!p.querySelector(s) || !p.querySelector(s).getBoundingClientRect().width) return 'the pill is missing ' + s;
      if (b.width > 240 || b.width / b.height > 1.6) return 'minimized, the counter is a long bar again, not a small tile (Ethan, Dec 12 2026) ' + Math.round(b.width) + 'x' + Math.round(b.height);
      const k = [...p.querySelectorAll(':scope > button:not(.shpn-dpt), .shpn-dpc')].map(e => e.getBoundingClientRect());
      for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) { const a = k[i], c = k[j]; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) return 'two buttons on the tile overlap'; }
      return null; }""")
    if r: return r
    n0 = page.evaluate("() => +document.querySelector('.shpn-dpk b').textContent")
    page.click('.shpn-dpk'); page.wait_for_timeout(300)
    r = page.evaluate("""(n0) => { const n = +document.querySelector('.shpn-dpk b').textContent; if (n !== n0 + 1) return 'a tap on the pill did not log a knock (' + n0 + ' -> ' + n + ')';
      const D = shpcDoors.data(), d = new Date(), k = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
      return D.days[k] && D.days[k].s.knocked === n ? null : 'the Dashboard counter did not get the knock'; }""", n0)
    if r: return r
    g = page.locator('.shpn-dpg').bounding_box(); page.mouse.click(g['x'] + 10, g['y'] + 20); page.wait_for_timeout(700)   # (Ethan: a plain tap on the handle tucks it right)
    r = page.evaluate("() => document.querySelector('.shpn-dpill').classList.contains('dkr') ? null : 'a tap on the handle did not tuck the pill into a tab on the right'")
    if r: return r
    t = page.locator('.shpn-dpt').bounding_box(); page.mouse.click(t['x'] + 10, t['y'] + 20); page.wait_for_timeout(700)
    g = page.locator('.shpn-dpg').bounding_box(); vw = page.viewport_size['width']
    page.mouse.move(g['x'] + 10, g['y'] + 20); page.mouse.down(); page.mouse.move(g['x'] - 60, g['y'] - 40, steps=6); page.mouse.move(vw + 40, g['y'] - 40, steps=10); page.mouse.up(); page.wait_for_timeout(700)
    r = page.evaluate("""() => { const p = document.querySelector('.shpn-dpill'); if (!p.classList.contains('dkr')) return 'dragged past the right edge, the pill did not tuck away';
      const t = p.querySelector('.shpn-dpt').getBoundingClientRect(); return t.width >= 20 && t.right <= innerWidth + 1 && t.left >= innerWidth - 40 ? null : 'no tab at the right edge ' + JSON.stringify(t); }""")
    if r: return r
    t = page.locator('.shpn-dpt').bounding_box(); page.mouse.click(t['x'] + 10, t['y'] + 20); page.wait_for_timeout(700)
    r = page.evaluate("() => { const p = document.querySelector('.shpn-dpill'); const b = p.getBoundingClientRect(); return !p.classList.contains('dk') && b.right <= innerWidth ? null : 'a tap on the tab did not bring the pill back'; }")
    if r: return r
    page.click('.shpn-dpx'); page.wait_for_timeout(500)
    return page.evaluate("() => document.querySelector('.shpn-dpill') ? 'X did not put the pill away' : (JSON.parse(localStorage.getItem('shpc_dpill') || '{}').on ? 'X did not save the pill as closed' : null)")


@guard('ipad iphone')
def door_counter_tile_touch_while_fading_never_crashes(page):
    """2026-12-20 (crash report #139, a rep on iPhone): a finger landing on the small Door counter tile in the quarter second it fades
    away after X (or after it grows into the full counter) threw "null is not an object (evaluating 'pill.classList')", because the
    tile's touch handlers read the live tile, already let go. Touches on a tile that is going away must do nothing."""
    errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3000)
    page.evaluate("() => { localStorage.removeItem('shpc_dpill'); SHPNav.doorsMin(); }"); page.wait_for_timeout(1600)
    if not page.query_selector('.shpn-dpill.in'): return 'no small tile after shrinking the counter'
    page.evaluate("""() => { const p = document.querySelector('.shpn-dpill'); p.querySelector('.shpn-dpx').click();
      for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) p.dispatchEvent(new Event(t, { bubbles: true, cancelable: true })); }""")
    page.wait_for_timeout(500)
    bad = [e for e in errs if 'pill' in e]
    return 'a touch on the fading tile threw: ' + bad[0] if bad else None


@guard('ipad')
def view_transition_skips_are_not_crash_reports(page):
    """2026-12-20 (crash report #140, reps on iPad): Safari drops its own app-switch blend when the iPad turns mid-switch and reports
    "Skipping view transition because viewport size changed" as an unhandled promise rejection. Nothing breaks, so it must not be
    sent as a crash; a real unhandled rejection still is."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3000)
    page.evaluate("""() => { localStorage.removeItem('shpf_seen');
      Promise.reject(new DOMException('Skipping view transition because viewport size changed.', 'InvalidStateError'));
      Promise.reject(new Error('Guard check rejection')); }""")
    page.wait_for_timeout(800)
    seen = page.evaluate("() => Object.keys(JSON.parse(localStorage.getItem('shpf_seen') || '{}')).join(' | ')")
    if 'Guard check rejection' not in seen: return 'a real unhandled rejection was not caught as a crash, so this check cannot tell (seen: ' + seen + ')'
    return 'a skipped view transition was sent as a crash report' if 'Skipping view transition' in seen else None


@guard('iphone')
def an_app_that_closes_by_itself_reports_what_it_was_doing(page):
    """2026-12-29 (crash report #37, Ethan: crashes are the #1 priority): "The app closed by itself" came back after four memory
    fixes, and the report kept too little to say why (no timing, nothing about the live 3D, one report per 6 hours). Every one
    must now carry a "hit": how the page came back (gap, nav, same session), how long the page had been open, the place, the
    big canvases and the longest stall, and a second one from the same device must be sent too."""
    page.add_init_script("""(() => { try { const a = sessionStorage.getItem('gd_alive'); if (a && window.top === window) { const o = JSON.parse(a); o.t = Date.now() - 1500; o.s = o.t - 60000; o.ok = false;
      localStorage.setItem('shpf_alive', JSON.stringify(o)); } } catch (e) {} })()""")
    pitch(page, 'home', 6500)
    a = page.evaluate("() => JSON.parse(localStorage.getItem('shpf_alive') || 'null')")
    if not a or a.get('app') != 'pitch': return 'Fast Pitch left no sign-of-life note (shpf_alive): ' + json.dumps(a)[:120]
    miss = [k for k in ('ps', 'vs', 'lag') if k not in a]
    if miss: return 'the sign-of-life note lacks ' + ', '.join(miss) + ' (how long the place and this time on screen lasted, the longest stall)'
    for turn in (1, 2):
        page.evaluate("() => { sessionStorage.setItem('gd_alive', localStorage.getItem('shpf_alive')); if (" + str(turn) + " === 1) { localStorage.removeItem('shpf_local'); localStorage.removeItem('shpf_seen'); } }")
        page.reload(); page.wait_for_timeout(5000)
        rows = page.evaluate("() => (JSON.parse(localStorage.getItem('shpf_local') || '[]')).filter(r => r.kind === 'crash' && /closed by itself/.test(r.body))")
        if not rows: return 'a page that died on screen and came back 1.5 s later sent no "closed by itself" report'
        if turn == 1:
            h = (rows[0].get('info') or {}).get('hit')
            if not h: return 'the "closed by itself" report carries no hit record'
            miss = [k for k in ('t', 'gap', 'nav', 'same', 'up', 'p', 'd', 'scr') if h.get(k) is None]
            if miss: return 'the hit record lacks ' + ', '.join(miss)
            if not (500 <= h['gap'] <= 9000): return 'the hit says the page came back after %s ms, the check made it about 1500' % h['gap']
            if not (55 <= h['up'] <= 65): return 'the hit says the page had been open %s s, the check made it 60' % h['up']
        elif (rows[0].get('n') or 1) < 2: return 'a second close on the same device was held back (one per 6 hours): every one must be sent'
    return None


@guard('desktop')
def a_second_window_is_not_a_closed_by_itself_report(page):
    """2026-12-29 (crash report #37, the Computer rows): two windows of Fast Pitch in one browser share the sign-of-life note, so
    the second one took the first, still open, for a page that had died and reported "The app closed by itself". A page that
    another open window answers must report nothing; a page that really died (no window left to answer) still reports."""
    pitch(page, 'home', 9000)
    page.evaluate("() => { localStorage.removeItem('shpf_local'); localStorage.removeItem('shpf_seen'); }")
    two = page.context.new_page(); two.goto(sweep.BASE + 'pitch/index.html?art#go=home'); two.wait_for_timeout(6000)
    rows = two.evaluate("() => (JSON.parse(localStorage.getItem('shpf_local') || '[]')).filter(r => r.kind === 'crash' && /closed by itself/.test(r.body)).length")
    if rows: two.close(); return 'opening Fast Pitch in a second window while the first is open sent a "closed by itself" report'
    note = two.evaluate("() => localStorage.getItem('shpf_alive')"); two.close(); page.goto('about:blank')
    page.wait_for_timeout(3000)   # the window just closed writes its own "closed properly" note up to a second late: planted earlier, the dead note below was overwritten by it one run in three (traced 2026-12-29: the test's timing, not the recorder)
    page.add_init_script("""(() => { try { const a = sessionStorage.getItem('gd_alive2') || %s; if (window.top === window && /pitch/.test(location.pathname)) { const o = JSON.parse(a); o.t = Date.now() - 1500; o.s = o.t - 60000; o.ok = false;
      localStorage.setItem('shpf_alive', JSON.stringify(o)); } } catch (e) {} })()""" % json.dumps(note))
    pitch(page, 'home', 6000)
    rows = page.evaluate("() => (JSON.parse(localStorage.getItem('shpf_local') || '[]')).filter(r => r.kind === 'crash' && /closed by itself/.test(r.body)).length")
    return None if rows else 'with no other window open, a page that died on screen sent no report: the second-window rule hides real crashes'


@guard('iphone')
def the_app_reloading_itself_is_not_a_closed_by_itself_report(page):
    """2026-12-29 (crash reports #35, #37): the app reloads itself for a new version and for Back to another place on the same
    page. Those must say goodbye first (SHPFeedback.bye), so the next page never reports "The app closed by itself", and no later
    sign-of-life note may undo it while the reload is on its way."""
    src = (sweep.ROOT / 'nav' / 'shpnav.js').read_text(encoding='utf8')
    for m in re.finditer(r'location\.reload\(\)', src):
        if 'SHPFeedback.bye()' not in src[max(0, m.start() - 220):m.start()]: return 'nav/shpnav.js reloads the page without SHPFeedback.bye() first: ' + src[max(0, m.start() - 90):m.end()].strip()[:130]
    pitch(page, 'home', 5500)
    if not page.evaluate("() => !!(window.SHPFeedback && SHPFeedback.bye)"): return 'SHPFeedback.bye is missing'
    page.evaluate("() => SHPFeedback.bye()"); page.wait_for_timeout(6000)
    a = page.evaluate("() => JSON.parse(localStorage.getItem('shpf_alive') || 'null')")
    return None if a and a.get('ok') is True else 'after the goodbye the sign-of-life note says the page is still open (ok: %s), so its own reload would be reported as a crash' % (a and a.get('ok'))


@guard('ipad ipad-portrait')
def door_counter_button_lit_while_small(page):
    """2026-12-17 (Ethan): the side bar's Counter button stays lit while the counter is shrunk to its small tile, as it is while the
    full counter is open, and a tap on it then puts the tile away (it does not open the full counter), in an app and on the Dashboard."""
    for url in ('pitch/index.html?art', 'index.html?pick&art'):
        where = ' in ' + url.split('?')[0]
        page.goto(sweep.BASE + url); page.wait_for_timeout(3500)
        page.evaluate("() => localStorage.removeItem('shpc_dpill')")
        if not page.query_selector('.shpn-rdoor'): return 'no Counter button on the side bar' + where
        page.evaluate("() => SHPNav.doorsMin()"); page.wait_for_timeout(1600)
        r = page.evaluate("""() => { const p = document.querySelector('.shpn-dpill.in'); if (!p || p.classList.contains('off')) return 'no small tile after shrinking';
          const b = document.querySelector('.shpn-rdoor'), c = getComputedStyle(b).color, h = getComputedStyle(document.querySelector('.shpn-rcal') || b.parentNode).color;
          return /\\b229\\b/.test(c) && c !== h ? null : 'the Counter button is not lit while the small tile is out (' + c + ')'; }""")
        if r: return r + where
        page.click('.shpn-rdoor'); page.wait_for_timeout(1200)
        r = page.evaluate("""() => { if (document.querySelector('.shpn-dpill')) return 'a tap on the lit Counter button did not put the small tile away';
          if (document.documentElement.classList.contains('shpn-embon') || document.querySelector('.wov.on[data-k="doors"]')) return 'a tap on the lit Counter button opened the full counter instead of closing it';
          if (JSON.parse(localStorage.getItem('shpc_dpill') || '{}').on) return 'the tile was not saved as closed';
          return /\\b229\\b/.test(getComputedStyle(document.querySelector('.shpn-rdoor')).color) ? 'the Counter button stayed lit after closing' : null; }""")
        if r: return r + where
    return None


@guard('ipad ipad-portrait iphone')
def door_counter_stays_put_switching_apps(page):
    """2026-12-17 (Ethan): "if I have door counter open and switch from one microapp to another, it fades away and reopens when the new
    app opens. I want it to stay on the screen unchanged in all sizes including when it's an edge tab." Leaving, the page notes the
    tile as it is (nav/shpnav.js pillCache); the next page's head draws that copy from its very first frame (shpdp), above the app's
    black cover, named shpn-dp for the blend, and the live tile takes its place in the same spot with no fade-in. On iPads the full
    counter comes along too: its frame is named shpn-dc for the blend and the next app opens it again under the held picture."""
    page.add_init_script("""if (/\\/recruit\\//.test(location.pathname)) { window.__dpre = null; window.__dcdim = false;
      new MutationObserver(function (ms) { ms.forEach(function (m) { [].forEach.call(m.addedNodes, function (d) { if (d.nodeType !== 1 || !d.classList) return;
        if (d.classList.contains('shpn-dpre') && !window.__dpre) window.__dpre = { t: d.style.transform, c: d.className, body: !!document.body };
        if (d.classList.contains('shpn-dcdim')) window.__dcdim = !document.body; }); }); }).observe(document, { childList: true, subtree: true }); }""")
    # (the switch lands on recruit/index.html without ?art, so the Dashboard frames it makes would sign the test out: keep them on ?art)
    page.route('**/index.html?pick&peek*', lambda r: r.abort())
    gate = page.evaluate("() => localStorage.getItem('shp_gate')")
    for dock in ('', 'r'):
        page.goto(sweep.BASE + 'pitch/index.html?art'); page.wait_for_timeout(3500)
        page.evaluate("() => { localStorage.removeItem('shpc_dpill'); SHPNav.doorsMin(); }"); page.wait_for_timeout(1500)
        if dock: page.click('.shpn-dpm'); page.wait_for_timeout(1000)
        was = page.evaluate("""() => { const p = document.querySelector('.shpn-dpill'); return p && { t: p.style.transform, c: p.className, n: getComputedStyle(p).viewTransitionName }; }""")
        if not was: return 'no small tile in Fast Pitch'
        if 'view' in page.evaluate("() => typeof CSS !== 'undefined' && CSS.supports('view-transition-name: a') ? 'view' : ''") and was['n'] != 'shpn-dp':
            return 'the tile is not named for the blend between the apps (' + str(was['n']) + ')'
        with page.expect_navigation(timeout=90000):
            page.evaluate("(g) => { localStorage.setItem('shp_gate', g); window.__shpKeyGo('recruit'); }", gate)
        page.wait_for_timeout(4000)
        r = page.evaluate("""(was) => { const what = was.c.indexOf('dk') >= 0 ? 'the edge tab' : 'the tile';
          if (!window.__dpre) return what + ' was not drawn from the first frame of Fast Recruit';
          if (window.__dpre.body) return what + ' was drawn only once the page had started, not from its first frame';
          if (window.__dpre.t !== was.t) return what + ' was drawn somewhere else in Fast Recruit (' + window.__dpre.t + ' vs ' + was.t + ')';
          if (document.querySelector('.shpn-dpre')) return 'the first-frame copy of ' + what + ' was left behind';
          const p = document.querySelector('.shpn-dpill'); if (!p || !p.classList.contains('in')) return what + ' is gone after the switch';
          if (p.style.transform !== was.t) return what + ' moved after the switch (' + p.style.transform + ' vs ' + was.t + ')';
          if ((p.className.indexOf('dk') >= 0) !== (was.c.indexOf('dk') >= 0)) return what + ' changed between tile and tab';
          return null; }""", was)
        if r: return r
    # the full counter (iPads: the side bar's Counter button)
    page.goto(sweep.BASE + 'pitch/index.html?art'); page.wait_for_timeout(3500)
    page.evaluate("(g) => localStorage.setItem('shp_gate', g)", gate)
    if not page.is_visible('.shpn-rail .shpn-rdoor'): return None   # (phones: no side bar, so no full counter over the apps)
    if page.query_selector('.shpn-dpill'): page.click('.shpn-rdoor'); page.wait_for_timeout(800)   # (the tile from above: this tap puts it away)
    page.click('.shpn-rdoor'); page.wait_for_timeout(5000)
    if not page.evaluate("() => { const f = document.querySelector('.shpn-emb.on'); return !!(f && f.contentDocument.querySelector('.wov.on[data-k=\"doors\"]')); }"): return 'the full counter did not open over Fast Pitch'
    page.add_init_script("addEventListener('pageswap', () => { try { const f = document.querySelector('.shpn-emb'); sessionStorage.setItem('dcg', JSON.stringify({ on: !!(f && f.classList.contains('on')), n: f && f.style.viewTransitionName, dim: !!document.querySelector('.shpn-dcdim') })); } catch (e) {} });")
    with page.expect_navigation(timeout=90000):
        page.click('.shpn-rail [data-ra="recruit"]')
    page.wait_for_timeout(1500)
    g = page.evaluate("() => JSON.parse(sessionStorage.getItem('dcg') || 'null')")
    if g and (not g['on'] or g['n'] != 'shpn-dc' or not g['dim']): return 'leaving with the full counter open, it was closed or not named for the blend ' + str(g)
    if not page.evaluate("() => +sessionStorage.getItem('shpn_dcopen') > 0 || !!document.querySelector('.shpn-emb.on')"): return 'leaving, the open full counter was not passed on to Fast Recruit'
    # (arriving: here on ?art, so the counter's Dashboard frame stays signed in in this test)
    page.evaluate("(g) => { sessionStorage.setItem('shpn_dcopen', String(Date.now())); localStorage.setItem('shp_gate', g); }", gate)
    page.goto(sweep.BASE + 'recruit/index.html?art'); page.wait_for_timeout(9000)
    return page.evaluate("""() => { const g = JSON.parse(sessionStorage.getItem('dcg') || 'null');
      if (!window.__dcdim) return 'Fast Recruit did not draw the counter backdrop from its first frame';
      const f = document.querySelector('.shpn-emb.on'); if (!f || !f.contentDocument.querySelector('.wov.on[data-k="doors"]')) return 'the full counter did not come along to Fast Recruit';
      if (document.querySelector('.shpn-dcdim')) return 'the stand-in backdrop stayed after the counter opened';
      return null; }""")


@guard()
def door_counter_every_size_has_every_button(page):
    """2026-12-11 (Ethan): every Door counter tile size (small, medium, large) has the same buttons and numbers: Past days,
    the Doors / Installs / Upgrades rings, every tracked counter and Knock, each inside the tile."""
    out = []
    for z in ('s', 'm', 'l'):
        page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(400)
        page.evaluate("(z) => localStorage.setItem('shpc_wsz', JSON.stringify({ doors: z }))", z)
        page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(2500)
        r = page.evaluate("""() => { const s = document.querySelector('#secDoors'); if (!s) return 'no Door counter tile';
          const R = s.getBoundingClientRect(), have = new Set([...s.querySelectorAll('.wf [data-dt]')].map(b => b.dataset.dt));
          if (s.querySelector('.wf [data-dt="min"]')) return 'the tile still has a shrink button (Ethan took it off the tiles)';
          const want = ['hist', 'set:doors', 'set:inst', 'set:upg', 's:knocked'].concat(shpcDoors.data().rows.map(r => 'c:' + r.id));
          const miss = want.filter(k => !have.has(k)); if (miss.length) return 'missing ' + miss.join(', ');
          for (const b of s.querySelectorAll('.wf [data-dt]')) { if (b.closest('.dt-cl')) continue; const r = b.getBoundingClientRect();
            if (!r.width || r.left < R.left - 1 || r.right > R.right + 1 || r.top < R.top - 1 || r.bottom > R.bottom + 1) return b.dataset.dt + ' sits outside the tile'; }
          return null; }""")
        if r: out.append(z + ': ' + r)
    return '; '.join(out) or None


@guard()
def door_counter_tile_list_stays_put(page):
    """2026-12-11 (Ethan): tapping one of the lower counters in the Door counter tile scrolled its list back to the top. The list
    must stay exactly where it is after a tap (and the count must go up)."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(400)
    page.evaluate("""() => { localStorage.setItem('shpc_wsz', JSON.stringify({ doors: 'm' })); }""")
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(2500)
    page.evaluate("""() => { const D = shpcDoors.data(); ['laugh', 'pkg', 'dm', 'credit', 'c1', 'c2'].forEach((id, i) => { if (!D.rows.some(r => r.id === id)) D.rows.push({ id, l: 'Counter ' + i }); });
      shpcDoors.open(); shpcWidget.close(true); }""")
    page.wait_for_timeout(900)
    return page.evaluate("""async () => { const cl = document.querySelector('#secDoors .dt-cl'); if (!cl) return 'no counter list in the tile';
      if (cl.scrollHeight <= cl.clientHeight + 4) return 'the list does not scroll (test setup)';
      cl.scrollTop = cl.scrollHeight; await new Promise(r => setTimeout(r, 200)); const at = cl.scrollTop;
      const b = [...cl.querySelectorAll('.dt-chip')].pop(), n0 = +b.querySelector('b').textContent; b.click(); await new Promise(r => setTimeout(r, 300));
      const c2 = document.querySelector('#secDoors .dt-cl'), b2 = [...c2.querySelectorAll('.dt-chip')].pop();
      if (+b2.querySelector('b').textContent !== n0 + 1) return 'the tap did not count';
      return Math.abs(c2.scrollTop - at) <= 1 ? null : 'the list jumped from ' + at + ' to ' + c2.scrollTop + ' after a tap'; }""")


@guard()
def door_counter_hold_lifts_into_pill(page):
    """2026-12-11 (Ethan, new): holding the open Door counter shrinks it into the floating pill under the finger, which follows
    it. Let go without moving: the full counter bounces back. Drag it: the pill stays where it was dropped, and the next
    minimize lands in that same spot."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3000)
    page.evaluate("() => { localStorage.removeItem('shpc_dpill'); if (window.shpcWidget) shpcWidget.close(true); shpcDoors.open(); }"); page.wait_for_timeout(900)
    h = page.locator('.wov.on .dt-h').bounding_box(); x, y = h['x'] + 40, h['y'] + h['height'] / 2
    page.mouse.move(x, y); page.mouse.down(); page.wait_for_timeout(750)
    r = page.evaluate("() => document.querySelector('.shpn-dpill') ? null : 'holding the counter did not lift it into the pill'")
    if r: page.mouse.up(); return r
    page.mouse.up(); page.wait_for_timeout(800)
    r = page.evaluate("() => document.querySelector('.shpn-dpill') ? 'let go without moving, the pill stayed' : (document.querySelector('.wov.on .dt-full') ? null : 'let go without moving, the counter did not come back')")
    if r: return r
    page.mouse.move(x, y); page.mouse.down(); page.wait_for_timeout(750)
    vs = page.viewport_size; page.mouse.move(x + 20, y + 40, steps=4); page.mouse.move(110, vs['height'] / 2, steps=8); page.mouse.up(); page.wait_for_timeout(900)
    r = page.evaluate("""() => { const p = document.querySelector('.shpn-dpill.in'); if (!p) return 'dragged, but no pill';
      if (document.querySelector('.wov.on')) return 'dragged, but the counter stayed open';
      if (p.classList.contains('off')) return 'dragged, but the pill is hidden';
      const b = p.getBoundingClientRect(), rw = (window.SHPNav && SHPNav.railW()) || 0;
      if (b.left < rw || b.right > innerWidth + 1 || b.top < 0 || b.bottom > innerHeight + 1) return 'the dropped pill is off the open screen ' + JSON.stringify([b.left, b.top, b.width, innerWidth, innerHeight, p.className, localStorage.getItem('shpc_dpill')]);
      window.__dp = { x: b.left, y: b.top }; return null; }""")
    if r: return r
    page.click('.shpn-dpe'); page.wait_for_timeout(1200)
    page.evaluate("() => { if (!document.querySelector('.wov.on')) shpcDoors.open(); }"); page.wait_for_timeout(900)
    page.click('.wov.on .dt-min'); page.wait_for_timeout(1300)
    return page.evaluate("""() => { const p = document.querySelector('.shpn-dpill.in'); if (!p) return 'no pill after minimize';
      const b = p.getBoundingClientRect(); return Math.abs(b.left - __dp.x) <= 2 && Math.abs(b.top - __dp.y) <= 2 ? null : 'minimize landed at ' + Math.round(b.left) + ',' + Math.round(b.top) + ', not where the pill was left (' + Math.round(__dp.x) + ',' + Math.round(__dp.y) + ')'; }""")


@guard()
def door_counter_minus_resize_and_edges(page):
    """2026-12-12 (Ethan, new): the open Door counter and its tile each have a − left of X that tucks it into a tab on the right edge
    (from full size a tap on the tab brings the full counter back), and X / − / shrink as icons with no circle behind them.
    Later the same day (Ethan): only two sizes. The corner arc switches between them (full -> tile, tile -> full), it never resizes;
    the tile's handle sits top left and its expand button just left of −, as on the full counter. Tabs go on the left, right or bottom edge only: never the top, and never over iOS's home bar in the middle of
    the bottom. Dragged to the top it stays a tile."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3000)
    page.evaluate("() => { localStorage.removeItem('shpc_dpill'); localStorage.removeItem('shpc_dtsz'); if (window.shpcWidget) shpcWidget.close(true); shpcDoors.open(); }"); page.wait_for_timeout(1000)
    r = page.evaluate("""() => { for (const s of ['.wov.on .dt-tuck', '.wov.on .dt-min', '.wov.on .x', '.wov.on .dt-rsz', '.wov.on .dt-grab']) if (!document.querySelector(s)) return 'the open counter is missing ' + s;
      for (const s of ['.wov.on .dt-tuck', '.wov.on .dt-min', '.wov.on .x']) { const b = getComputedStyle(document.querySelector(s)).backgroundColor; if (b !== 'rgba(0, 0, 0, 0)' && b !== 'transparent') return s + ' has a circle behind it (' + b + ')'; }
      const t = document.querySelector('.wov.on .dt-tuck').getBoundingClientRect(), x = document.querySelector('.wov.on .x').getBoundingClientRect();
      return t.right <= x.left + 1 && Math.abs((t.top + t.bottom) / 2 - (x.top + x.bottom) / 2) < 12 ? null : 'the − is not just left of X'; }""")
    if r: return r
    z = page.locator('.wov.on .dt-rsz').bounding_box()
    page.mouse.move(z['x'] + 20, z['y'] + 20); page.mouse.down(); page.mouse.move(z['x'] - 120, z['y'] - 100, steps=6); page.mouse.up(); page.wait_for_timeout(1300)
    if page.query_selector('.wov.on .dt-full') or not page.query_selector('.shpn-dpill.in'): return 'dragged in, the corner arc did not shrink the open counter into the tile'
    r = page.evaluate("() => { const p = document.querySelector('.shpn-dpill'); return p.style.getPropertyValue('--dz') ? 'the tile still has its own size (' + p.style.getPropertyValue('--dz') + ')' : null; }")
    if r: return r
    z = page.locator('.shpn-dpz').bounding_box()
    page.mouse.move(z['x'] + z['width'] / 2, z['y'] + z['height'] / 2); page.mouse.down(); page.mouse.move(z['x'] + 70, z['y'] + 60, steps=6); page.mouse.up(); page.wait_for_timeout(1300)
    if not page.query_selector('.wov.on .dt-full'): return 'dragged out, the corner arc on the tile did not open the full counter'
    if page.evaluate("() => !!(document.querySelector('.wov.on .wp').style.width)"): return 'the full counter kept a resized width'
    page.click('.wov.on .dt-tuck'); page.wait_for_timeout(1000)
    r = page.evaluate("() => { const p = document.querySelector('.shpn-dpill'); return p && p.classList.contains('dkr') && !document.querySelector('.wov.on') ? null : 'the − on the open counter did not tuck it into the right edge'; }")
    if r: return r
    t = page.locator('.shpn-dpt').bounding_box(); page.mouse.click(t['x'] + 10, t['y'] + 20); page.wait_for_timeout(1300)
    if not page.query_selector('.wov.on .dt-full'): return 'tucked from full size, a tap on the tab did not bring the full counter back'
    page.click('.wov.on .dt-min'); page.wait_for_timeout(1300)
    r = page.evaluate("""() => { const p = document.querySelector('.shpn-dpill.in'); if (!p) return 'no tile';
      for (const s of ['.shpn-dpe', '.shpn-dpm', '.shpn-dpx']) { const b = getComputedStyle(p.querySelector(s)).backgroundColor; if (b !== 'rgba(0, 0, 0, 0)' && b !== 'transparent') return 'on the tile ' + s + ' has a circle behind it'; }
      const R = s => p.querySelector(s).getBoundingClientRect(), g = R('.shpn-dpg'), e = R('.shpn-dpe'), m = R('.shpn-dpm'), x = R('.shpn-dpx'), P = p.getBoundingClientRect();
      if (m.right > x.left + 1) return 'the − on the tile is not left of X';
      if (e.right > m.left + 1) return 'the expand button on the tile is not left of −';
      if (g.right > e.left + 1 || g.left - P.left > 16 || g.top - P.top > 8) return 'the handle is not in the top left corner of the tile';
      return null; }""")
    if r: return r
    vs = page.viewport_size; g = page.locator('.shpn-dpg').bounding_box()
    page.mouse.move(g['x'] + 20, g['y'] + 12); page.mouse.down(); page.mouse.move(vs['width'] / 2, vs['height'] / 2, steps=6); page.mouse.up(); page.wait_for_timeout(600)
    g = page.locator('.shpn-dpg').bounding_box(); page.mouse.move(g['x'] + 20, g['y'] + 12); page.mouse.down(); page.mouse.move(vs['width'] / 2, -80, steps=8); page.mouse.up(); page.wait_for_timeout(600)
    r = page.evaluate("() => { const p = document.querySelector('.shpn-dpill'); return p.classList.contains('dk') ? 'dragged to the top, it turned into a tab (' + p.className + ')' : (p.getBoundingClientRect().top < 0 ? 'dragged to the top, it went off screen' : null); }")
    if r: return r
    g = page.locator('.shpn-dpg').bounding_box(); page.mouse.move(g['x'] + 20, g['y'] + 12); page.mouse.down(); page.mouse.move(vs['width'] / 2, vs['height'] + 80, steps=10); page.mouse.up(); page.wait_for_timeout(700)
    r = page.evaluate("""() => { const p = document.querySelector('.shpn-dpill'); if (!p.classList.contains('dkb')) return 'dragged past the bottom, no tab (' + p.className + ')';
      const t = p.querySelector('.shpn-dpt').getBoundingClientRect(), m = innerWidth / 2, k = Math.min(innerWidth, innerHeight) < 600 ? 84 : 174; return t.right <= m - k || t.left >= m + k ? null : 'the bottom tab sits over the home bar in the middle ' + JSON.stringify([t.left, t.right, innerWidth]); }""")
    if r: return r
    t = page.locator('.shpn-dpt').bounding_box(); page.mouse.click(t['x'] + 40, t['y'] + 10); page.wait_for_timeout(700)
    page.click('.shpn-dpm'); page.wait_for_timeout(900)
    return page.evaluate("() => document.querySelector('.shpn-dpill').classList.contains('dkr') ? null : 'the − on the tile did not tuck it into the right edge'")


@guard()
def door_counter_shrink_is_smooth(page):
    """2026-12-12 (Ethan, screen recording: "the minimize animation is clunky and stutters"): the shrink from the open Door counter to
    the tile may animate only transform and opacity (iOS runs those on the GPU; a border radius or size animation runs on the main
    thread and stutters), the card must shrink evenly (no squashed scale(x, y)), and the tile has no frosted blur while it morphs."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(2500)
    page.evaluate("() => { localStorage.removeItem('shpc_dpill'); if (window.shpcWidget) shpcWidget.close(true); shpcDoors.open(); }"); page.wait_for_timeout(1200)
    return page.evaluate("""() => { const before = new Set(document.getAnimations()); document.querySelector('.wov.on .dt-min').click();
      const c = document.querySelector('.wov .wp'), p = document.querySelector('.shpn-dpill'); if (!p) return 'no tile after the shrink';
      const ok = new Set(['transform', 'opacity', 'offset', 'easing', 'composite', 'computedOffset']);
      const mine = document.getAnimations().filter(a => !before.has(a) && a.effect && (a.effect.target === c || a.effect.target === p));
      if (mine.filter(a => a.effect.target === c).length === 0 || mine.filter(a => a.effect.target === p).length === 0) return 'the card and the tile should both animate';
      for (const a of mine) for (const k of a.effect.getKeyframes()) for (const n of Object.keys(k)) {
        if (!ok.has(n)) return 'the shrink animates ' + n + ' (only transform and opacity run smoothly on iOS)';
        if (n === 'transform') { const m = /scale\(([-\d.e]+)\s*,\s*([-\d.e]+)\)/.exec(k[n]); if (m && Math.abs(+m[1] - +m[2]) > 0.001) return 'the card is squashed while it shrinks: ' + k[n]; } }
      const bf = getComputedStyle(p).webkitBackdropFilter || getComputedStyle(p).backdropFilter;
      if (bf && bf !== 'none') return 'the tile keeps its frosted blur while it morphs (' + bf + ')';
      return null; }""")


@guard('ipad ipad-portrait')
def door_counter_first_expand_does_not_blink(page):
    """2026-12-12 (Ethan): in Fast Pitch with the small Door counter tile out, the FIRST expand to the full counter blinked the whole
    page. The counter opens in the Dashboard's see-through frame, made on that first open, and WebKit paints a frame that is still
    loading solid white over the app. The frame must stay unseen until the Dashboard inside has loaded, then show the counter."""
    held, hold = [], [True]
    page.route('**/index.html?pick&embed=*', lambda r: held.append(r) if hold[0] else r.continue_())   # (the frame's page is held back, like a slow network)
    try:
        page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(600)
        page.evaluate("() => localStorage.setItem('shpc_dpill', JSON.stringify({ on: 1 }))")
        pitch(page, 'home', 3000)
        if not page.query_selector('.shpn-dpill .shpn-dpe'): return 'no Door counter tile over Fast Pitch'
        page.click('.shpn-dpill .shpn-dpe'); page.wait_for_timeout(400)
        r = page.evaluate("""() => { const f = document.querySelector('.shpn-emb'); if (!f) return 'expanding made no counter frame';
          const cs = getComputedStyle(f); return cs.visibility === 'hidden' || +cs.opacity === 0 ? null
            : 'the counter frame shows while it is still loading (WebKit paints it white over the whole app)'; }""")
        if r: return r
    finally:
        hold[0] = False
        for r in held:
            try: r.continue_()
            except Exception: pass
    page.wait_for_timeout(3000); page.unroute('**/index.html?pick&embed=*')
    return page.evaluate("""() => { const f = document.querySelector('.shpn-emb'); if (!f || getComputedStyle(f).visibility !== 'visible' || +getComputedStyle(f).opacity < .99) return 'the counter frame never showed once loaded';
      const w = f.contentDocument && f.contentDocument.querySelector('.wov.on[data-k="doors"]'); return w ? null : 'the full counter did not open once the frame loaded'; }""")


@guard('ipad')
def door_counter_pill_corner_tap_has_no_script_error(page):
    """Crash 53/54 (Dec 12 2026): a tap on the Door counter tile's corner arc opens the full counter and lets the tile go; the tile's
    own finger-up check then read the tile that was gone ("null is not an object (evaluating 'pill.classList')"). No script error."""
    errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(600)
    page.evaluate("() => localStorage.setItem('shpc_dpill', JSON.stringify({ on: 1 }))")
    pitch(page, 'home', 6000)
    z = page.query_selector('.shpn-dpill.in .shpn-dpz')
    if not z: return 'the Door counter tile did not show over Fast Pitch'
    b = z.bounding_box(); x, y = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
    errs.clear(); page.mouse.move(x, y); page.mouse.down(); page.mouse.up(); page.wait_for_timeout(1200)
    return ('a tap on the tile corner threw: ' + errs[0]) if errs else None


@guard('ipad iphone')
def door_counter_tuck_has_no_script_error(page):
    """Crash 65/66 (Dec 13 2026): tucking the full Door counter into the edge (its - button, a tap on the grabber or a swipe) threw
    "Can't find variable: ao" half a second later, so the card's slide was never cleaned up. Tucking must raise no script error."""
    errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(sweep.BASE + 'index.html?pick'); page.wait_for_timeout(2500)
    page.evaluate("() => shpcDoors.open()"); page.wait_for_timeout(1200)
    if not page.query_selector('.wov.on .dt-tuck'): return 'the full Door counter did not open (no - button)'
    errs.clear(); page.evaluate("() => document.querySelector('.wov.on .dt-tuck').click()"); page.wait_for_timeout(1500)
    return ('tucking the counter threw: ' + errs[0]) if errs else None


@guard('ipad iphone')
def door_counter_tap_outside_in_app_makes_pill(page):
    """2026-12-11 (Ethan): with the full Door counter open over Fast Pitch, a tap outside it must shrink it into the floating pill
    (not close it). The counter's frame must close and the pill must show over the app."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(600)
    page.evaluate("() => localStorage.removeItem('shpc_dpill')")
    pitch(page, 'home', 6000)
    page.evaluate("() => SHPNav.doors()")
    page.wait_for_timeout(2500)
    f = next((x for x in page.frames if 'embed=' in x.url), None)
    if not f: return 'the Door counter frame did not open over Fast Pitch'
    f.evaluate("() => { if (!document.querySelector('.wov.on')) shpcDoors.open(); }"); page.wait_for_timeout(1200)
    if not f.query_selector('.wov.on .dt-full'): return 'the full Door counter did not open'
    f.evaluate("() => document.querySelector('.wov.on .scrim').click()"); page.wait_for_timeout(1500)
    return page.evaluate("""() => { const p = document.querySelector('.shpn-dpill.in'); if (!p) return 'a tap outside did not shrink the counter into the pill';
      if (p.classList.contains('off')) return 'the pill is hidden after a tap outside';
      return document.documentElement.classList.contains('shpn-embon') ? 'the counter frame stayed open' : null; }""")

@guard()
def highlights_phones_wear_the_drawn_iphone(page):
    """The Highlights phone clips had an old iPhone baked into the video. The clips are now cropped to the screen and the app draws
    one iPhone (thin bezels, Dynamic Island) around them: every phone box has the frame, its clip sits inside the frame's screen,
    and the enlarge button stays on the screen (Ethan, Dec 11 2026)."""
    for where, box in (('ocp/feat', '#ocmPhone'), ('dbcp/feat', '#dbmPhone')):
        pitch(page, where, 5000)
        r = page.evaluate("""(sel)=>{ const el=document.querySelector(sel); if(!el) return 'no phone box';
          if(!el.classList.contains('iph')) return 'no drawn iPhone';
          if(el.querySelectorAll(':scope>.iph-di').length!==1||el.querySelectorAll(':scope>.iph-f').length!==1) return 'frame parts missing';
          const b=el.getBoundingClientRect(), v=el.querySelector('video').getBoundingClientRect(), z=el.querySelector(':scope>.hlz');
          if(!b.width) return null;
          const m=Math.min(b.width,b.height)*0.02;
          if(v.left<b.left+m||v.top<b.top+m||v.right>b.right-m) return 'the clip runs under the frame';
          if(z){ const q=z.getBoundingClientRect(); if(q.width&&(q.left<v.left||q.top<v.top||q.right>v.right||q.bottom>v.bottom)) return 'the enlarge button is off the screen'; }
          return null; }""", box)
        if r:
            return f'{where}: {r}'
    return None


@guard()
def highlights_phones_never_show_a_black_screen(page):
    """Ethan, Dec 12 2026: the Highlights phones sometimes showed a black screen while their clips loaded. Each phone now has the
    clip's first frame as a still under the video. With every clip held back (as on a slow connection), each phone must still
    show a loaded picture filling its screen."""
    page.route('**/*.mp4*', lambda r: r.abort())
    try:
        for where, box, steps in (('ocp/feat', '#ocmPhone', ((None, 'oc/ph2_s'), ('[data-ocm="4"]', 'oc/ph3_s'))),
                                  ('dbcp/feat', '#dbmPhone', ((None, 'db/ph1_s'), ('[data-dbm="2"]', 'db/ph1fov3_s'))), ('icp/feat', '#icmPhone', ((None, 'p/icph0_s'),))):
            pitch(page, where, 4500)
            for step, want in steps:
                if step:
                    page.evaluate("s => document.querySelector(s).click()", step); page.wait_for_timeout(900)
                r = page.evaluate("""([sel,want])=>{ const el=document.querySelector(sel); if(!el) return 'no phone box';
                  const b=el.getBoundingClientRect(); if(!b.width) return 'phone box not on screen';
                  const im=el.querySelector(':scope>.iph-ps'); if(!im) return 'no loading still in the phone';
                  if(!im.complete||!im.naturalWidth) return 'loading still did not load ('+(im.getAttribute('src')||'no src')+')';
                  if(!im.src.includes('/assets/'+want)) return 'still is not the clip on screen ('+im.src+', want '+want+')';
                  if(+getComputedStyle(im).opacity<.9||getComputedStyle(im).visibility!=='visible') return 'loading still is hidden';
                  const q=im.getBoundingClientRect(); if(q.width<b.width*.85||q.height<b.height*.75) return 'loading still does not fill the screen';
                  return null; }""", [box, want])
                if r:
                    return f'{where}{" after a tap" if step else ""}: {r}'
    finally:
        page.unroute('**/*.mp4*')
    return None


def duo_env(page, url, wait=5000, **V):
    """Open url with these safe-area insets (px). WebKit can't fake env(), so the pages are served with the numbers in place of it."""
    page._duoV = V; page._duoN = getattr(page, '_duoN', 0) + 1   # (its own address for the shared script at each open: the browser can hand out its copy with the last open's margin)
    if not getattr(page, '_duoenv', 0):
        page._duoenv = 1
        def swap(route):
            r = route.fetch()
            route.fulfill(response=r, body=re.sub(r'env\(safe-area-inset-(top|right|bottom|left)\s*(,[^()]*(\([^()]*\))?)?\)', lambda m: f'{page._duoV.get(m[1], 0)}px', re.sub(r'(shpnav\.(?:js|css)\?v=\w+)', lambda m: f'{m[1]}&_o={page._duoN}', r.text())))
        page.route(re.compile(r'(\.html(\?[^/]*)?|nav/shpnav\.(css|js)(\?.*)?)$'), swap)
    page.goto('about:blank'); page.goto(sweep.BASE + url, timeout=60000); page.wait_for_timeout(wait)


def duo_up(page, url, rail='off'):
    """Open url as the upright opened iPhone Duo's Home Screen app: iOS keeps the top 82 px (its clock and battery; a tap there never arrives)."""
    page.evaluate("r => localStorage.setItem('shpc_rail', r)", rail)
    duo_env(page, url, top=82, bottom=34)


@guard('duo-up')
def duo_upright_menu_button_opens_the_menu_and_side_bar(page):
    """2026-12-30 (Ethan): the open Duo held upright has no resting side bar, whatever was saved. The menu button stands top left, just below the 82 px
    iOS keeps for its clock (taps there never arrive), nothing to tap is up there, and a tap opens the app's own menu with the side bar beside it;
    a second tap closes both."""
    for url in ('pitch/index.html?art', 'index.html?pick&art', 'recruit/index.html?art'):
        n = url.split('?')[0]
        for rail in ('off', 'on'):
            duo_up(page, url, rail);
            if page.evaluate("() => document.documentElement.classList.contains('shpn-railon')"): return n + ': the side bar rests open (saved ' + rail + ')'
            b = page.locator('body > .shpn-rtg:not(.shpn-rbk)').bounding_box()
            if not b or b['x'] > 40 or not 82 <= b['y'] <= 96: return n + ': the menu button is not top left just below the clock: ' + str(b)
            m = page.evaluate("""() => { const hit = new Set(); for (let x = 6; x < innerWidth; x += 9) for (let y = 4; y < 82; y += 6) { let e = document.elementFromPoint(x, y); e = e && e.closest('button, a, [role=button], .fstar'); if (!e) continue;
              const r = e.getBoundingClientRect(); if (r.width > 280 || r.height > 220 || r.top > 76) continue; hit.add((e.getAttribute('aria-label') || e.textContent || e.id).trim().slice(0, 30)); } return [...hit].join(', '); }""")
            if m: return n + ': under the clock: ' + m
            on = "() => document.documentElement.classList.contains('shpn-railon') && [...document.querySelectorAll('.shpn-dw, #drawer, .dw')].some(e => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && r.width > 100 && r.height > 300; })"
            page.touchscreen.tap(b['x'] + 22, b['y'] + 22); page.wait_for_timeout(1300)
            if not page.evaluate(on): return n + ': the menu button did not open the menu with the side bar'
            b = page.locator('body > .shpn-rtg:not(.shpn-rbk)').bounding_box(); page.touchscreen.tap(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2); page.wait_for_timeout(1300)
            if page.evaluate("() => document.documentElement.classList.contains('shpn-railon')"): return n + ': the side bar stayed after the menu closed'
    return None


DUOPILL = """() => { const e = [...document.querySelectorAll('.hfoot, #duoStrip, #duoMore, #pfoot.on')].find(x => { const c = getComputedStyle(x); return c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > .5 && x.getBoundingClientRect().height; }); if (!e) return null;
  const r = e.getBoundingClientRect(), b = [...e.querySelectorAll('button')].filter(x => x.offsetHeight).map(x => x.getBoundingClientRect()); return { c: (r.left + r.right) / 2, l: r.left, t: r.top, b: r.bottom, w: r.width, h: r.height, min: Math.min(...b.map(q => Math.min(q.width, q.height))), n: b.length }; }"""


@guard('duo-out duo')
def duo_strip_pills_share_the_clock_column(page):
    """2026-12-30 (Ethan): on the closed Duo and the open one held sideways every pill (Dashboard, Fast Pitch home and pages, Fast Recruit home and
    pages) stands in the right strip under iOS's clock and battery, all on iOS's own center line (48 from the right), whole on screen,
    with 44 px buttons; and pictures run on behind it to the screen's edge, with no black strip."""
    import cv2, numpy as np
    W, H = (461, 678) if page.viewport_size['width'] < 500 else (951, 669); top = 206 if W < 500 else 178
    for url in ('index.html?pick&art', 'pitch/index.html?art', 'pitch/index.html?art#go=ocp', 'pitch/index.html?art#go=monitoring', 'recruit/index.html?art', 'recruit/index.html?art#averages'):
        duo_out(page, url); page.evaluate("() => window.SHPMenuWake && SHPMenuWake()"); page.wait_for_timeout(1000); r = page.evaluate(DUOPILL)   # (left alone it fades and shrinks: duo_side_menu_steps_back_into_its_corner)
        home = url == 'recruit/index.html?art'   # (its home page has its own menu, no pill)
        if home: r = dict(h=400, w=64, c=W - 48, t=top, b=H, min=44)
        if not r: return url + ': no pill'
        if r['h'] < r['w'] * 2: return url + ': the pill does not stand up: ' + str(r)
        if abs(r['c'] - (W - 48)) > 1.5: return f"{url}: the pill's middle is at {r['c']:.0f}, iOS's clock at {W - 48}"
        if r['t'] < top or r['b'] > H: return f"{url}: the pill runs {r['t']:.0f} to {r['b']:.0f} of {H}, under the battery or off the screen"
        if r['min'] < 44: return f"{url}: a button in the pill is only {r['min']:.0f}"
        if not home:
            # Ethan 2027-01-01: "more like apples duo design guide recommendation", "keep it on the right with no labels". Apple's own bars: symbols only, closed and open alike, 24 from the bottom, 12 apart
            if abs(r['w'] - 54) > 1: return f"{url}: the pill is {r['w']:.0f} wide, iOS's own pill above it 54"   # (his choice, Dec 30)
            g = page.evaluate("""() => { const e = [...document.querySelectorAll('.hfoot, #duoStrip, #duoMore, #pfoot.on')].find(x => getComputedStyle(x).display !== 'none' && x.offsetHeight), p = e.getBoundingClientRect(), t = [...document.querySelectorAll('#duoTool.on, #duoMore.on')].find(x => x !== e), q = t && t.getBoundingClientRect(), i = e.querySelector('button svg').getBoundingClientRect();
              return { names: [...e.querySelectorAll('button')].filter(b => !b.textContent.trim() || [...b.querySelectorAll('span')].some(s => parseFloat(getComputedStyle(s).fontSize) > 0)).length, end: innerHeight - (q || p).bottom, gap: q ? q.top - p.bottom : 12, icon: Math.max(i.width, i.height), over: e.scrollHeight - e.clientHeight }; }""")
            if g['names']: return f"{url}: {g['names']} buttons show a name (or have none for VoiceOver)"
            if abs(g['end'] - 24) > 1 or abs(g['gap'] - 12) > 1 or g['icon'] < 20 or (g['over'] > 1 and not (W < 500 and 'ocp' in url)): return f"{url}: not on Apple's side bar sizes (ends 24 above the bottom, 12 apart, icons 24, nothing to scroll): {g}"
        if url in ('index.html?pick&art', 'pitch/index.html?art#go=monitoring', 'recruit/index.html?art'):
            im = cv2.imdecode(np.frombuffer(page.screenshot(), np.uint8), 1); k = im[20:170, -8:].reshape(-1, 3).max(1)
            if (k > 14).mean() < .25: return url + ': the strip beside the picture is black'


@guard('duo-out duo')
def duo_back_stands_at_the_top_of_the_strip(page):
    """2027-01-01 (Ethan): "Move the back button to the top of the right strip with apples design recommendations": round, just under iOS's battery, on its center line, above every
    menu and clear of it; only one Back; a tap goes back; gone where there is nowhere to go and while the menu is open."""
    W = 461 if page.viewport_size['width'] < 500 else 951; top = 206 if W < 500 else 152
    B = """() => { const q = s => [...document.querySelectorAll(s)].filter(e => e.checkVisibility({opacityProperty: true, visibilityProperty: true}) && e.offsetWidth), b = q('body > .shpn-rbk')[0]; if (!b) return null; const r = b.getBoundingClientRect(), m = Math.min(...q('#duoStrip, #duoMore, #duoTool, #pfoot').map(e => e.getBoundingClientRect().top), 9999), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, t: r.top, w: r.width, h: r.height, gap: m - r.bottom, hit: b.contains(h), other: q('#bkPill, .dbback').filter(e => e.getBoundingClientRect().width && document.body.classList.contains('hasbk')).length }; }"""
    def look(where):
        r = page.evaluate(B)
        if not r: return where + ': no Back'
        if abs(r['x'] - (W - 48)) > 1 or abs(r['w'] - 54) > 1 or abs(r['h'] - 54) > 1 or r['t'] < top or r['t'] > top + 12: return f'{where}: Back is not under the battery on its center line: {r}'
        if r['gap'] < 11 or not r['hit'] or r['other']: return f'{where}: Back touches a menu, lies under something, or shows twice: {r}'
    duo_out(page, 'pitch/index.html?art')
    for k in ('ocp', 'about'):
        page.evaluate("k => go(k)", k); page.wait_for_timeout(1600); e = look('Fast Pitch ' + k)
        if e: return e
        if k == 'ocp':   # (choosing a section that is in view never moves the menu's buttons, also where the long menu scrolls: closed, eight sections)
            Y = "() => [...document.querySelectorAll('#duoStrip button')].map(b => Math.round(b.getBoundingClientRect().top))"; page.evaluate("() => SHPMenuWake()"); page.wait_for_timeout(500); y0 = page.evaluate(Y)
            for i in (3, 1):
                page.locator('#duoStrip button').nth(i).click(); page.wait_for_timeout(1300); page.evaluate("() => SHPMenuWake()"); page.wait_for_timeout(500)
                if page.evaluate(Y) != y0: return f'the section menu moves when section {i} is chosen: {y0} to {page.evaluate(Y)}'
        r = page.evaluate(B); page.touchscreen.tap(r['x'], r['y']); page.wait_for_timeout(1300)
        if page.evaluate("() => cur") != 'home': return f'a tap on Back in {k} does not go back'
    duo_out(page, 'recruit/index.html?art'); page.evaluate("() => { location.hash = 'averages'; }"); page.wait_for_timeout(2500)
    if page.evaluate("() => FRNAV.can()"):
        e = look('Fast Recruit')
        if e: return e


@guard('duo-out duo')
def duo_pitch_categories_lie_along_the_bottom(page):
    """2027-01-01 (Ethan): "On duo, the category menus should be back on the bottom again with no icons, and bring back horizontal swipe for categories instead
    of vertical". Words only, clear of the tiles and of the side pill; a sideways swipe changes the category, up / down doesn't; no button moves; nothing of the next category shows at rest."""
    duo_out(page, 'pitch/index.html?art')
    C = "() => [hcat, (document.querySelector('#barRight .bbtn.on') || {}).textContent]"; B = "() => [...document.querySelectorAll('#barRight .bbtn')].map(b => { const r = b.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); })"
    REST = """() => { const W = innerWidth - 84, bs = [...document.querySelectorAll('#barRight .bbtn')].map(b => b.getBoundingClientRect()), top = Math.min(...bs.map(r => r.top + r.height / 2 - 9));
      if (bs.length !== 4) return bs.length + ' categories'; if (bs.some(r => r.right > W + 1 || r.bottom > innerHeight)) return 'the categories run off the page';
      if ([...document.querySelectorAll('#barRight .bbtn svg')].some(e => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().width > 1)) return 'a category shows an icon';
      for (const t of document.querySelectorAll('#homeTrack .ht')) { const r = t.getBoundingClientRect(); if (!r.width || r.right < 1 || r.left >= innerWidth) continue; if (r.left > W - 40) return 'a tile of the next category shows at the edge: ' + t.dataset.k; if (r.bottom > top) return t.dataset.k + ' tile stands under the category menu'; } return null; }"""
    def drag(x0, y0, x1, y1):
        page.mouse.move(x0, y0); page.mouse.down()
        for i in range(1, 9): page.mouse.move(x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8); page.wait_for_timeout(16)
        page.mouse.up(); page.wait_for_timeout(1000)
    a, b0 = page.evaluate(C), page.evaluate(B); m = page.evaluate(REST)
    if m: return m
    W = page.viewport_size['width'] - 84; drag(W * .8, 300, W * .15, 300); b = page.evaluate(C)
    if a[0] == b[0] or a[1] == b[1]: return f'a sideways swipe did not change the category: {a} to {b}'
    m = page.evaluate(REST)
    if m: return f'{b[0]}: {m}'
    if page.evaluate(B) != b0: return 'the buttons moved'
    drag(200, 560, 200, 130)
    if page.evaluate(C) != b: return 'a swipe up changed the category'
    drag(W * .15, 300, W * .8, 300)
    if page.evaluate(C) != a: return f'a swipe back did not go back: {page.evaluate(C)}'
    page.locator('#barRight .bbtn').nth(1).click(); page.wait_for_timeout(1000)
    if page.evaluate(C) != b: return 'a tap did not pick the category'
    if page.evaluate(B) != b0: return 'the buttons moved on a tap'
    # a tap on the small, faded side pill lands on the button under the finger (it grows back only after the tap); Products goes back to the tiles
    for k, pg in ((1, 'p-about'), (3, 'p-sign'), (0, 'p-home')):
        page.wait_for_timeout(2900); r = page.evaluate("k => { const r = document.querySelectorAll('#duoMore button')[k].getBoundingClientRect(); return [r.left + r.width / 2, r.top + 5, document.documentElement.classList.contains('shp-midle')]; }", k)
        if not r[2]: return 'the menu did not step back'
        page.mouse.move(r[0], r[1]); page.mouse.down(); page.wait_for_timeout(180); page.mouse.up(); page.wait_for_timeout(1400)
        at = page.evaluate("() => [(document.querySelector('.page.on') || {}).id, [...document.querySelectorAll('#duoMore button')].findIndex(b => b.classList.contains('on'))]")
        if at != [pg, k]: return f'a tap on button {k} of the small side pill: {at}'


@guard('duo-out duo')
def duo_side_menu_steps_back_into_its_corner(page):
    """2026-12-30 (Ethan): left alone for 2 s the Duo's side menu fades and gets smaller, the round Bird's-eye button with it as one group, toward its
    foot; a scroll brings it back. 2027-01-01 (Ethan): "stay centered with the iOS menu icons, even when it shrinks": it keeps the clock's center line. Fast Pitch home's side pill is Products, About, Videos, Yard Sign, and stays put between them."""
    S = """() => [...document.querySelectorAll('.hfoot, #duoStrip, #duoTool.on, #duoMore.on, #pfoot.on')].filter(x => getComputedStyle(x).display !== 'none' && x.offsetHeight).map(e => { const r = e.getBoundingClientRect(); return { c: innerWidth - (r.left + r.right) / 2, b: r.bottom, t: r.top, w: r.width / e.offsetWidth, o: +getComputedStyle(e).opacity }; })"""
    for url in ('index.html?pick&art', 'pitch/index.html?art', 'pitch/index.html?art#go=ocp', 'recruit/index.html?art#averages'):
        duo_out(page, url); page.evaluate("() => SHPMenuWake()"); page.wait_for_timeout(700); a = page.evaluate(S)
        m = page.evaluate("() => new Promise(ok => { const t0 = performance.now(); let w = 0; const f = () => { for (const e of document.querySelectorAll('.hfoot, #duoStrip, #duoTool.on, #duoMore.on, #pfoot.on')) { const r = e.getBoundingClientRect(); if (r.width) w = Math.max(w, Math.abs(innerWidth - (r.left + r.right) / 2 - 48)); } performance.now() - t0 < 2600 ? requestAnimationFrame(f) : ok(w); }; f(); })"); b = page.evaluate(S)
        if m > 1: return f"{url}: {m:.1f} px off the clock's center line while it shrinks"
        if not a or len(a) != len(b): return f'{url}: menu {a} then {b}'
        if any(q['o'] < .95 or abs(q['w'] - 1) > .02 for q in a): return f'{url}: not whole when in use: {a}'
        if any(q['o'] > .7 or q['w'] > .9 for q in b): return f'{url}: does not step back after 2 s: {b}'
        if abs(max(q['b'] for q in a) - max(q['b'] for q in b)) > 1.5 or any(abs(q['c'] - 48) > 1 for q in a + b): return f"{url}: not toward its foot on the center line of iOS's clock (48 from the right edge): {a} then {b}"
        if len(b) == 2:
            b.sort(key=lambda q: q['t'])
            if not 4 < b[1]['t'] - b[0]['b'] < 13: return f'{url}: the menu and the round button drift apart: {b}'
        page.mouse.move(200, 400); page.mouse.wheel(0, 60); page.wait_for_timeout(900) if 'averages' in url or '#go' in url else page.evaluate("() => SHPMenuWake()") or page.wait_for_timeout(700)
        if any(q['o'] < .95 for q in page.evaluate(S)): return url + ': a scroll does not bring it back'
        if url == 'pitch/index.html?art':
            t = page.evaluate("() => [...document.querySelectorAll('#duoMore button')].map(b => b.getAttribute('aria-label') || b.textContent.trim())")
            if not all(any(k in x for x in t) for k in ('About', 'Videos', 'Yard Sign')): return f'home menu: {t}'
            P = "() => { SHPMenuWake(); return new Promise(ok => setTimeout(ok, 900)).then(() => [...document.querySelectorAll('#duoMore button')].map(b => { const r = b.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); })); }"
            p0 = page.evaluate(P)
            for k in ('about', 'videos', 'about'):
                page.locator(f'#duoMore button[data-go={k}]').click(); page.wait_for_timeout(1500)
                if page.evaluate("() => (document.querySelector('.page.on') || {}).id") != 'p-' + k: return f'{k} does not open from its pill'
                if page.evaluate(P) != p0: return f'the buttons move when {k} opens'
            if page.evaluate("() => { const e = document.querySelector('#homeX'); return !!e && e.checkVisibility(); }"): return 'About / Videos / Yard Sign show twice'


@guard('duo')
def duo_pages_use_the_left_side(page):
    """2026-12-30 (Ethan): "a lot of empty space on the left side ... now since we moved the menu". On the open Duo held sideways a page's words start near the
    left edge, not where the old menu stood."""
    for go in ('ocp', 'lock', 'compat', 'history'):
        duo_out(page, 'pitch/index.html?art#go=' + go)
        if go == 'history': page.evaluate("() => { const b = document.querySelector('.page.on .lpage, .page.on .hyS') || document.querySelector('.hyP').parentElement; b.style.scrollBehavior = 'auto'; document.querySelector('.hyP').scrollIntoView(); }"); page.wait_for_timeout(1200)
        x = page.evaluate(r"""() => { let m = 1e9; const w = document.createTreeWalker(document.querySelector('.page.on'), 4); let n; while (n = w.nextNode()) { if (!n.data.trim()) continue; const g = document.createRange(); g.selectNodeContents(n); const r = g.getBoundingClientRect();
          if (r.width < 12 || r.left < 0 || r.top < 60 || r.bottom > innerHeight - 40 || !n.parentElement.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue; m = Math.min(m, r.left); } return Math.round(m); }""")
        if not 20 <= x <= 72: return f'{go}: the words start {x} from the left edge'


@guard('ipad iphone')
def light_look_has_no_drop_shadows_and_keeps_photos(page):
    """2026-12-30 (Ethan): "way too many drop shadows behind buttons and menus" and "a lot of the background images were removed in light mode"."""
    page.add_init_script("try{localStorage.setItem('shpc_theme','light')}catch(e){}")
    for url in ('index.html?pick&art', 'pitch/index.html?art', 'pitch/index.html?art#go=pricing', 'recruit/index.html?art#averages'):
        page.goto('about:blank'); page.goto(sweep.BASE + url, timeout=60000); page.wait_for_timeout(5000)
        m = page.evaluate(r"""() => { for (const e of document.querySelectorAll('button, .card, .wg, .hfoot, #pfoot, #barRight, .shpn-rail, .tile')) { const r = e.getBoundingClientRect(); if (!r.width || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
          for (const s of getComputedStyle(e).boxShadow.split(/,(?![^(]*\))/)) { const c = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?/.exec(s); if (!c || /inset/.test(s) || +c[1] + +c[2] + +c[3] > 150) continue; const a = c[4] === undefined ? 1 : +c[4], q = s.slice(s.indexOf(')') + 1).match(/[-\d.]+(?=px)/g).map(Number); if (a > .12 && q[2] > 2) return (e.id || e.className || e.tagName) + ': ' + s; } } return null; }""")
        if m: return f'{url}: a drop shadow in Light: {m}'
    o = page.evaluate(r"""() => { const e = [...document.querySelectorAll('.ltp')]; return e.length ? Math.max(...e.map(x => +getComputedStyle(x).opacity)) : -1; }""")
    if o < .4: return f'Fast Recruit: the photo behind Averages does not show in Light ({o})'


@guard('ipad')
def light_words_are_dark_from_the_first_frame(page):
    """2026-12-30 (Ethan): "a blink where the text starts as white and then shifts to black". No frame of a light Fast Recruit section shows white words."""
    page.add_init_script("try{localStorage.setItem('shpc_theme','light')}catch(e){}")
    page.add_init_script(r"""(() => { window.__W = 0; window.__N = 0; const f = () => { requestAnimationFrame(f); if (!document.body) return; const s = ['rookie-scenarios', 'preseason-projections', 'averages'].map(k => document.querySelector('#sec-' + k)).find(x => { const r = x && x.getBoundingClientRect(); return r && r.top < innerHeight - 200 && r.bottom > 200; }); if (!s) return; __N++; let n = 0;
      for (const e of s.querySelectorAll('*')) { if (![...e.childNodes].some(t => t.nodeType === 3 && t.data.trim()) || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue; let o = 1; for (let p = e; p && o > .15; p = p.parentElement) o *= +getComputedStyle(p).opacity;
        const c = getComputedStyle(e).color.match(/[\d.]+/g).map(Number); if (o > .15 && (c[3] ?? 1) > .3 && c[0] + c[1] + c[2] > 690) n++; } __W = Math.max(__W, n); }; f(); })()""")
    page.goto('about:blank'); page.goto(sweep.BASE + 'recruit/index.html?art#hourly-comparison', timeout=60000); page.wait_for_timeout(5000)
    for q in range(4):
        page.evaluate("() => { const s = [...document.querySelectorAll('section[id^=sec-]')].find(s => s.offsetHeight && s.getBoundingClientRect().top > 40); if (s) s.scrollIntoView({ behavior: 'smooth' }); }"); page.wait_for_timeout(2600)
    w, n = page.evaluate("() => [__W, __N]")
    if n < 5: return f'the section never came on screen ({n} frames)'
    if w: return f'{w} white words in a light section while it comes in'


@guard('duo-out duo')
def duo_without_the_clock_column_has_a_bottom_pill(page):
    """2026-12-30: when iOS doesn't give the page its right column (no right margin: 382 wide closed, 867 open sideways) every pill lies along the
    bottom with its names, whole on screen, nothing over it, no side bar; Fast Pitch home swipes sideways. When the margin comes or goes while the
    app is open, the pill changes place with it. Every Duo pill is see-through (frosted glass) with no outline."""
    shut = page.viewport_size['width'] < 500; W, H = (382, 678) if shut else (867, 669)
    page.set_viewport_size({'width': W, 'height': H})
    G = """() => { const e = [...document.querySelectorAll('.hfoot, #duoBack, #barRight.pnav, #pfoot.on')].filter(x => { const c = getComputedStyle(x), r = x.getBoundingClientRect(); return c.visibility !== 'hidden' && r.width && r.height; });
      return e.map(x => { const c = getComputedStyle(x); return [x.id || x.className, c.backgroundColor, c.webkitBackdropFilter || c.backdropFilter, c.borderTopWidth]; }).find(q => /^rgb\\(/.test(q[1]) || parseFloat(q[3]) > 0) || null; }"""
    for url in ('index.html?pick&art', 'pitch/index.html?art#go=ocp', 'recruit/index.html?art#averages'):
        duo_env(page, url, bottom=34)
        r = page.evaluate("""() => { const e = [...document.querySelectorAll('.hfoot, #duoStrip.on, #barRight.pnav, #pfoot.on')].find(x => { const c = getComputedStyle(x); return c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > .5 && x.getBoundingClientRect().height; }); if (!e) return null;
          const r = e.getBoundingClientRect(), b = [...e.querySelectorAll('button')].filter(x => x.offsetWidth && x.getBoundingClientRect().right <= r.right + 1);
          return { l: r.left, r: r.right, t: r.top, b: r.bottom, over: b.filter(x => { const q = x.getBoundingClientRect(), h = document.elementFromPoint((q.left + q.right) / 2, (q.top + q.bottom) / 2); return !h || !x.contains(h); }).length, names: b.every(x => x.innerText.trim()), min: Math.min(...b.map(x => x.getBoundingClientRect().height)), rail: document.documentElement.classList.contains('shpn-railon') }; }""")
        if not r: return url + ': no pill'
        if r['r'] - r['l'] < (r['b'] - r['t']) * 3 or r['b'] < H - 40 or r['b'] > H or r['l'] < 0 or r['r'] > W: return url + ': the pill is not along the bottom: ' + str(r)
        if r['over'] or not r['names'] or r['min'] < 43 or r['rail']: return url + ': ' + str(r)
        g = page.evaluate(G)
        if g: return url + ': a pill is not glass, or has an outline: ' + str(g)
    if not shut:   # the margin comes while Fast Recruit is open, then goes again
        for v, up in ((84, True), (0, False)):
            page.evaluate("v => { let e = document.getElementById('_mg'); if (!e) { e = document.createElement('style'); e.id = '_mg'; document.head.append(e); } e.textContent = v ? 'html > i { width: 84px !important }' : ''; }", v)   # (the app measures the margin with a hidden <i>)
            page.set_viewport_size({'width': 951 if v else 867, 'height': 669}); page.wait_for_timeout(2500)
            k = page.evaluate("() => { const r = document.querySelector('#pfoot').getBoundingClientRect(); return [r.width, r.height]; }")
            if (k[1] > k[0]) != up: return f'the pill did not follow the margin ({v}): {k}'


@guard('duo')
def duo_specs_words_follow_a_late_margin(page):
    """2026-12-30: on the open Duo held sideways iOS can report its 84 px right margin after Specs is laid out. Specs remembered its layout by the window's
    size alone, so the Outdoor Camera's words ran on under the menu and were cut off. The product stands in the middle of the room left, every word stays
    clear of the menu, the switch and the product, and Hardware's words are 9 px (the Doorbell and Thermostat, short of room, at least 8; they were 6 to 7)."""
    J = """() => { const s = document.querySelector('.page.on .lpage>[data-t=specs]'), pn = s.querySelector('.strip').children[0], sp = document.querySelector('#duoStrip').getBoundingClientRect(), up = sp.height > sp.width, W = e => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
      const I = [...pn.querySelectorAll(':scope>.fsp-im')].map(e => { const r = e.getBoundingClientRect(), q = Math.min(r.width / e.naturalWidth, r.height / e.naturalHeight), w = e.naturalWidth * q, h = e.naturalHeight * q, x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2; return { left: x - w / 2, right: x + w / 2, top: y - h / 2, bottom: y + h / 2 }; });
      const L = [...pn.querySelectorAll(':scope>.fsp-co,:scope>.fsp-lst>div')], T = L.map(W).filter(r => r.width > 2), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const z = e => { let k = 1; for (let q = e; q && q.nodeType === 1; q = q.parentElement) { const c = getComputedStyle(q); if (c.transform !== 'none') k *= new DOMMatrix(c.transform).a; if (c.scale !== 'none') k *= parseFloat(c.scale); if (+c.zoom) k *= +c.zoom; } return k * parseFloat(getComputedStyle(e).fontSize); };
      const O = [sp, ...[...s.querySelectorAll(':scope>.fsp')].map(e => e.getBoundingClientRect())];
      return { up, mid: (Math.min(...I.map(r => r.left)) + Math.max(...I.map(r => r.right))) / 2, list: !!pn.querySelector('.fsp-lst')?.offsetWidth, right: Math.max(...T.map(r => r.right)), strip: up ? sp.left : innerWidth, over: T.some(t => O.some(o => hit(t, o))), clash: T.some((t, i) => T.some((u, j) => j < i && hit(t, u))),
        px: Math.min(...L.flatMap(e => [e, ...e.querySelectorAll('*')]).filter(e => e.offsetWidth && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).map(z)) }; }"""
    page.set_viewport_size({'width': 951, 'height': 669})
    for go, px in (('ocp', 9), ('dbcp', 8), ('therm', 8), ('lock', 9), ('water', 9), ('plug', 9)):
        duo_env(page, f'pitch/index.html?art&sp3=0#go={go}/specs', 4000, bottom=34)
        page.evaluate("() => { const e = document.createElement('style'); e.textContent = 'html > i { width: 84px !important }'; document.head.append(e); dispatchEvent(new Event('resize')); }")   # (the app measures the margin with a hidden <i>)
        page.wait_for_timeout(1800); r = page.evaluate(J)
        for _ in range(8):   # (the page fits itself to the late margin, then Specs settles once more: about 4 s on a busy computer)
            if r['px'] >= px: break
            page.wait_for_timeout(500); r = page.evaluate(J)
        if not r['up']: return f'{go}: the menu did not move into the margin: {r}'
        if r['right'] > r['strip'] - 4: return f'{go}: the words run on to {r["right"]:.0f}, the menu starts at {r["strip"]:.0f}'
        if r['over'] or r['clash']: return f'{go}: words on the menu, the switch or each other: {r}'
        if not r['list'] and abs(r['mid'] - 433.5) > 4: return f'{go}: the product is {r["mid"] - 433.5:.0f} px off the middle of the room left'
        if r['px'] < px: return f'{go}: words of {r["px"]:.1f} px on Hardware'


@guard('duo')
def pitch_opened_on_specs_is_never_black(page):
    """2026-12-30: opened straight on Specs, the turn to Specs' dark look started a fade on the whole page while it was still fading in; WebKit held it at 0 and
    Fast Pitch stayed black. No light / dark fade before the page has started."""
    page.add_init_script("addEventListener('transitionrun', e => { if (e.target.id === 'stage' && e.propertyName === 'opacity') window.__early = 1; }, true)")
    for i in range(8):
        page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art&sp3=0#go=' + ('dbcp', 'lock')[i % 2] + '/specs', timeout=60000); page.wait_for_timeout(3000)
        o = page.evaluate("() => [+getComputedStyle(document.getElementById('stage')).opacity, window.__early || 0]")
        if o[0] < 1 or o[1]: return f'open {i + 1}: the page is at opacity {o[0]}' + (', a fade ran on it while it started' if o[1] else '')


@guard('duo')
def duo_birds_eye_clear_of_all_products(page):
    """2026-12-30 (Ethan: "On duo the Birds Eye button is overlapping all products button"): the menu strip and the page each measured iOS's side margin on their
    own; with the strip in it and the page still full width, the Bird's-eye button stood on All Products. The page ends where the strip starts, also
    when only the strip has seen the margin, and is full width again when it goes."""
    J = """() => { const q = s => document.querySelector(s).getBoundingClientRect(), t = q('#duoTool'), a = q('#prodBtn'), r = q('#duoStrip'); return { up: r.height > r.width, stage: q('#stage').right, t: [t.left, t.top, t.right, t.bottom], a: [a.left, a.top, a.right, a.bottom], over: t.left < a.right + 6 && a.left < t.right + 6 && t.top < a.bottom && a.top < t.bottom }; }"""
    page.set_viewport_size({'width': 951, 'height': 669})
    for go in ('ocp', 'dbcp'):
        for late in (False, True):
            duo_env(page, 'pitch/index.html?art#go=' + go, 3500, bottom=34, **({} if late else {'right': 84}))
            for v in ((84, 0) if late else (84,)):
                if late:
                    page.evaluate("v => { let e = document.getElementById('_mg'); if (!e) { e = document.createElement('style'); e.id = '_mg'; document.head.append(e); } e.textContent = v ? 'html > i { width: 84px !important }' : ''; dispatchEvent(new Event('resize')); }", v)   # (only the strip's own measure, a hidden <i>, sees it)
                    page.wait_for_timeout(1500)
                r = page.evaluate(J); w = f'{go}, margin {"late" if late else "from the start"}, {v}: '
                if r['up'] != bool(v): return w + f'the menu is not where it should be: {r}'
                if r['over']: return w + f"the Bird's-eye button {r['t']} stands on All Products {r['a']}"
                if abs(r['stage'] - (951 - v)) > 2: return w + f'the page ends at {r["stage"]:.0f}, not {951 - v}'


@guard('iphone ipad duo-out duo-up')
def specs_stay_dark_in_light_mode(page):
    """2026-12-30 (Ethan): "With specs page, let's just keep it dark mode only": in Light, Specs is dark, and so are the menus and the side bar while it is
    on screen; leaving it either way turns everything light again."""
    page.add_init_script("try{localStorage.setItem('shpc_theme','light')}catch(e){}")
    for go in ('ocp', 'lock', 'hub'):
        page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art#go=' + go, timeout=60000); page.wait_for_timeout(5000)
        K = "() => { const h = document.documentElement.classList; return [h.contains('lt') && !h.contains('ltdk'), h.contains('shpn-day')]; }"
        page.wait_for_selector('.page.on [data-t=specs], #hbScroll > [data-t=feat]', state='attached', timeout=20000); k0 = page.evaluate(K)   # (a page that opens on a full photo has only light menus there: ltph)
        if not k0[1] or (go == 'ocp' and not k0[0]): return f'{go}: not light to start with: {k0}'
        TO = """d => { const s = document.querySelector('.page.on [data-t=specs]:not(.fb)') || document.querySelector('#hbScroll > [data-t=feat]'); if (!s) return false; let p = s.parentElement; while (p && !(p.scrollHeight > p.clientHeight + 40 && /auto|scroll|hidden/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
          if (!p) return 'x ' + s.parentElement.id + ' ' + s.parentElement.scrollHeight + ' ' + getComputedStyle(s.parentElement).overflowY; const k = s.getBoundingClientRect().height / s.offsetHeight || 1; p.style.scrollBehavior = 'auto'; p.scrollTop += (s.getBoundingClientRect().top - p.getBoundingClientRect().top) / k + d * p.clientHeight; return true; }"""
        for back in (-1, 1):
            r = page.evaluate(TO, 0)
            if r is not True: return f'{go}: no Specs section to scroll to ({r}, {back})'
            page.wait_for_timeout(1500)
            if page.evaluate(K) != [False, False]: return f'{go}: Specs is not dark in Light ({page.evaluate(K)})'
            import cv2, numpy as np
            v = cv2.imdecode(np.frombuffer(page.screenshot(), np.uint8), 0)
            if np.median(v) > 70: return f'{go}: Specs looks light ({np.median(v):.0f} of 255)'
            page.evaluate(TO, back); page.wait_for_timeout(1500)
            at = page.evaluate("() => { const s = document.querySelector('.page.on [data-t=specs]:not(.fb)') || document.querySelector('#hbScroll > [data-t=feat]'), r = s.getBoundingClientRect(); return r.top < innerHeight * .4 && r.bottom > innerHeight * .6; }")
            if not at and (not page.evaluate(K)[1] or not page.evaluate("() => ['lt', 'ltph'].some(c => document.documentElement.classList.contains(c))")): return f'{go}: still dark after leaving Specs ({"up" if back < 0 else "down"})'


@guard('duo-up')
def duo_upright_all_products_fits(page):
    """2026-12-11: Fast Pitch's All Products page on the opened iPhone Duo held upright: the next category's tiles showed at the right
    edge (the page was shrunk under the tall status bar), the category menu ran under the About / Videos / Yard Sign pill, and
    Keypad and Vivint App were cut off halfway with tiny names. With the bar shown and hidden: every tile on screen, no other
    category's tiles on screen, the footer's wordmark, category menu and pill apart, and Keypad / App show their whole device."""
    for rail in ('off', 'on'):
        duo_up(page, 'pitch/index.html?art', rail)
        msg = page.evaluate("""() => { const R = e => e.getBoundingClientRect(), vis = e => e && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && R(e).width > 1;
          const hit = (a, b) => a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5, W = innerWidth, H = innerHeight;
          const ts = [...document.querySelectorAll('#allTiles .ht[data-k]')]; if (ts.length < 20) return 'the All Products tiles did not show';
          for (const t of ts) { const q = R(t); if (q.left < -.5 || q.right > W + .5 || q.top < 0 || q.bottom > H) return t.dataset.k + ' tile runs off the screen'; }
          for (const t of document.querySelectorAll('#homeTrack .hcat .ht')) { const q = R(t); if (q.width && q.left < W - .5 && q.right > .5) return 'a ' + t.closest('.hcat').dataset.c + ' tile shows at the edge of All Products'; }
          const ft = [['the Vivint wordmark', document.querySelector('#barlogo')], ['the category menu', document.querySelector('#barRight')], ['About / Videos / Yard Sign', document.querySelector('#homeX')]].filter(([, e]) => vis(e));
          for (let i = 0; i < ft.length; i++) { const a = R(ft[i][1]); if (a.right > W + .5 || a.left < -.5) return ft[i][0] + ' runs off the screen';
            for (let j = i + 1; j < ft.length; j++) if (hit(a, R(ft[j][1]))) return ft[i][0] + ' runs into ' + ft[j][0]; }
          for (const k of ['keypad', 'app']) { const t = document.querySelector('#allTiles .ht[data-k=' + k + ']'), tq = R(t);
            const im = [...t.querySelectorAll('img')].filter(vis); if (!im.length) return k + ' tile shows no picture';
            for (const i of im) { const q = R(i); if (q.bottom > tq.bottom + .5 || q.top < tq.top - .5) return k + ' picture is cut off by its tile'; }
            const nm = [...t.querySelectorAll('.cl, .ppcl, .tl-lb')].filter(vis); if (!nm.length) return k + ' tile has no name';
            if (nm.some(n => R(n).height < 9)) return k + ' name is tiny'; }
          return null; }""")
        if msg: return msg + ' (bar ' + ('shown' if rail == 'on' else 'hidden') + ')'
    return None


@guard('duo-up')
def duo_upright_product_pages_clear_of_top_row(page):
    """2026-12-11 (with the fix above): with the show / Back row under the upright Duo's status bar, product pages must keep their
    headlines and product pictures clear of it (show / hide, Back, the Tiles | 3D Home menu), bar shown and hidden."""
    for rail in ('off', 'on'):
        for where in ('ocp', 'dbcp/feat', 'therm/feat', 'therm/act', 'prod/specs', 'hub/hist'):
            duo_up(page, 'pitch/index.html?art#go=' + where, rail); page.wait_for_timeout(800)
            msg = page.evaluate("""() => { const R = e => e.getBoundingClientRect(), W = innerWidth, H = innerHeight;
              const vis = e => { const q = R(e), cs = getComputedStyle(e); return q.width > 4 && q.height > 4 && q.bottom > 0 && q.top < H && q.right > 0 && q.left < W && cs.visibility !== 'hidden' && +cs.opacity > .05
                && (!e.checkVisibility || e.checkVisibility({ opacityProperty: true, visibilityProperty: true })); };
              const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
              const row = [...document.querySelectorAll('body > .shpn-rtg, #tourBack.on')].filter(vis).map(e => [e, R(e)]);
              const pg = document.querySelector('#screen > .page.on'); if (!pg) return 'no page open';
              const box = e => { if (e.tagName === 'IMG') return R(e); const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };   /* (a heading by its text, not its full-width box) */
              for (const e of pg.querySelectorAll('h1, h2, img')) { if (!vis(e) || e.closest('#emuLayer')) continue; const q = box(e);
                if (e.tagName === 'IMG' && (q.width > W * .8 || q.height > H * .8)) continue;   /* (full-bleed photos run under the row on purpose) */
                for (const [c, r] of row) if (hit(q, r)) return (e.tagName === 'IMG' ? 'a picture' : '"' + e.textContent.trim().slice(0, 30) + '"') + ' sits under ' + (c.id === 'tourBack' ? 'the Tiles | 3D Home menu' : c.classList.contains('shpn-rbk') ? 'Back' : 'the show / hide button'); }
              return null; }""")
            if msg: return msg + ' on ' + where + ' (bar ' + ('shown' if rail == 'on' else 'hidden') + ')'
    return None


# ---- runner -------------------------------------------------------------------------------------------------------------------

@guard('ipad ipad-portrait duo')
def recruit_sales_rules_clear_of_calculator_switch(page):
    """2026-12-11: on the opened iPhone Duo held sideways, Fast Recruit's Sales rules pill sat on the Commission and Override
    calculators' Sales Rep / Leader switch, and Sales rules, the star and Guide sat under the clock / battery / wifi that iOS
    draws over the top of the right edge (84pt). With the side bar shown and hidden, the section's Sales rules and star must
    touch neither the switch nor Guide, and on the Duo they and Guide stay left of that column."""
    w, h = page.viewport_size['width'], page.viewport_size['height']; duo = h < 700 and w > h
    if duo: page.set_viewport_size({'width': 951, 'height': 669})   # (Ethan's own Duo open sideways, 2026-12-30: when the page runs behind that column iOS reports it as an 84 px margin)
    for rail in ('on', 'off'):
        page.evaluate("r => localStorage.setItem('shpc_rail', r)", rail)
        if duo: duo_env(page, 'recruit/index.html?art', 4000, right=84, bottom=34)
        else: page.goto(sweep.BASE + 'recruit/index.html?art&sim=ipad&safe=24,0,20,0'); page.wait_for_timeout(4000)
        for hs, sec in (('commission-calculator', 'pay-scales'), ('override-calculator', 'override-calculator')):
            page.evaluate("a => { location.hash = '#' + a; }", hs); page.wait_for_timeout(3500)
            page.evaluate("""async w => { let y = null, n = 0; for (let i = 0; i < 80 && n < 8; i++) { await new Promise(r => setTimeout(r, 200)); const e = [...document.querySelectorAll('#sec-' + w)].pop(), t = e && Math.round(e.getBoundingClientRect().top); n = e && t === y ? n + 1 : 0; y = t; } }""", sec)   # (until the page rests: a slow computer is still gliding)
            msg = page.evaluate("""([duo, where]) => {
              const vis = e => { const q = e.getBoundingClientRect(); return q.width > 0 && q.bottom > 0 && q.top < innerHeight && getComputedStyle(e).visibility !== 'hidden'
                && (!e.checkVisibility || e.checkVisibility({ opacityProperty: true, visibilityProperty: true })); };
              const L = [...document.querySelectorAll('.layer')].find(l => !l.__ghost && l.querySelector('#sec-' + where) && vis(l.querySelector('#sec-' + where)));
              if (!L) return where + ' did not open';
              const sec = L.querySelector('#sec-' + where), favs = [...sec.querySelectorAll('.favpin .fav')].filter(vis);
              if (!favs.length) return 'no Sales rules / star on ' + where;
              const sw = [...sec.querySelectorAll('button')].filter(b => !b.closest('.favpin') && vis(b) && b.getBoundingClientRect().top < innerHeight / 3);
              const gd = [...L.querySelectorAll('[aria-label="Open the recruiting guide"]')].filter(vis);
              const hit = (a, b) => a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5;
              for (const f of favs) { const q = f.getBoundingClientRect(), nm = f.classList.contains('ffp') ? 'Sales rules' : 'the star';
                for (const b of sw) if (hit(q, b.getBoundingClientRect())) return nm + ' covers "' + b.textContent.trim() + '" on ' + where;
                for (const g of gd) if (hit(q, g.getBoundingClientRect())) return nm + ' covers Guide on ' + where;
                if (duo && q.right > innerWidth - 84 && q.top < 120) return nm + ' sits under the clock / battery column on ' + where; }
              if (duo) for (const g of gd) { const q = g.getBoundingClientRect(); if (q.right > innerWidth - 84 && q.top < 120) return 'Guide sits under the clock / battery column on ' + where; }
              if (!sw.some(b => /Sales Rep|Management Group|MGMT Group|Recruiter/.test(b.textContent))) return 'no Sales Rep / Leader switch found on ' + where;
              return null; }""", [duo, sec])
            if msg: return msg + ' (side bar ' + ('shown' if rail == 'on' else 'hidden') + ')'
    return None


@guard('duo ipad iphone')
def insights_tiles_keep_their_height(page):
    """2026-12-11: on the iPhone Duo's Home Screen app, Admin dashboard > Insights' top tiles stretched down the whole screen.
    The "Active people" tile carried the class "hero", so it picked up the Dashboard's own .hero rules (a screen-tall min-height
    on the Duo Home Screen app, flex, no padding) and the row stretched every tile with it. The tiles must stay short, all the same
    height, with their own padding, in the Home Screen app too, and never share a class with the Dashboard's page parts."""
    page.add_init_script("Object.defineProperty(navigator, 'standalone', { get: () => true })")
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3000)
    page.evaluate("() => { localStorage.setItem('shpc_atab', 'ins'); window.shpcGo && shpcGo('shp:insights'); }"); page.wait_for_timeout(3500)
    return page.evaluate("""() => { const ts = [...document.querySelectorAll('.pz-its .pz-it')]; if (ts.length < 8) return 'Insights tiles did not open (' + ts.length + ' tiles)';
      for (const t of ts) { if (t.classList.contains('hero')) return 'a tile has the Dashboard class "hero"';
        const h = t.getBoundingClientRect().height, lab = (t.querySelector('small') || {}).textContent;
        if (h > 200) return 'the "' + lab + '" tile is ' + Math.round(h) + 'px tall';
        if (parseFloat(getComputedStyle(t).paddingTop) < 10) return 'the "' + lab + '" tile lost its padding'; }
      return null; }""")


@guard('desktop')
def desktop_wheel_scrolls_wherever_the_mouse_is(page):
    """2026-12-17: on a computer the mouse wheel did nothing most of the time unless the pointer was along the edge. Every element
    has overscroll-behavior: none (no rubber band), so a card, photo, widget or page panel that clips its insides stopped the wheel
    from reaching the page around it; Fast Recruit's section menu is not inside the page at all; and Fast Pitch sprang back to the
    same section unless the wheel moved it almost half a screen. Over each of those spots a few wheel notches must move the page,
    and stay moved once it settles."""
    def roll(sel, x, y, notches=3):
        page.mouse.move(x - 4, y); page.mouse.move(x, y)
        y0 = page.evaluate("s => document.querySelector(s).scrollTop", sel)
        for _ in range(notches): page.mouse.wheel(0, 100); page.wait_for_timeout(60)
        page.wait_for_timeout(1500)
        return page.evaluate("s => document.querySelector(s).scrollTop", sel) - y0
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(5000)
    for x, y, what in ((560, 420, 'an app tile'), (700, 150, 'the header photo')):
        if roll('main.app', x, y) < 50: return 'Dashboard: the wheel over %s did not scroll the page' % what
    pitch(page, 'monitoring', 5000)
    if roll('#monScroll', 760, 300) < 300: return 'Fast Pitch Monitoring: a few wheel notches over the photo did not move to the next section'
    page.goto(sweep.BASE + 'recruit/index.html?art#why-vivint'); page.wait_for_timeout(5000)
    sc = "[...document.querySelectorAll('.board .fx-full')].find(e => getComputedStyle(e).overflowY === 'auto' && e.scrollHeight > e.clientHeight + 100 && e.getBoundingClientRect().width > 0)"
    page.evaluate("() => { window.__wsc = " + sc + "; if (window.__wsc) window.__wsc.id = window.__wsc.id || 'wsc'; }")
    if not page.evaluate("() => !!window.__wsc"): return 'Fast Recruit Why Vivint has no scrolling page'
    sid = '#' + page.evaluate("() => __wsc.id")
    nav = page.evaluate("() => { const n = document.querySelector('.board nav'); if (!n) return null; const r = n.getBoundingClientRect(); return r.width ? [r.left + 10, r.top + r.height / 2] : null; }")
    if nav and roll(sid, nav[0], nav[1]) < 50: return 'Fast Recruit: the wheel over the section menu did not scroll the page'
    return None


@guard('desktop')
def mouse_wheel_scrolls_over_buttons_on_devices_that_report_touch(page):
    """2026-12-28: "on the iPad ... the scroll wheel on my mouse doesn't work if the mouse pointer is on top of a clickable object".
    The Dec 17 wheel fix switched itself off on anything that reports a touch screen: an iPad with a mouse, and every iPad, iPhone
    and Duo size in the Design Hub's demo (it tells the app it has 5 touch points). And even on a Mac the wheel did nothing over the
    side bar (it stands beside the page) or the Dashboard's header (pinned to the screen). On a device that reports touch, at iPad
    size, the wheel over a tile, a header button, the side bar and both apps' section menus must move the page; a pop-up that covers
    the page must still keep it still; and after a finger touches, no box may keep the mouse's mark (finger scrolling as before)."""
    page.add_init_script("Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, get: () => 5 })")
    page.set_viewport_size({'width': 1180, 'height': 820})
    def still(sel):   # (a page gliding to its next section takes a moment to stop, and turns of the wheel in its last moments are not counted)
        last = None
        for _ in range(16):
            v = page.evaluate("s => document.querySelector(s).scrollTop", sel)
            if v == last: return v
            last = v; page.wait_for_timeout(400)
        return last
    def roll(sel, x, y, notches=3):
        page.mouse.move(x - 4, y); page.mouse.move(x, y)
        y0 = still(sel)
        for _ in range(notches): page.mouse.wheel(0, 100); page.wait_for_timeout(60)
        page.wait_for_timeout(1100)
        return still(sel) - y0
    def mid(sel):
        return page.evaluate("s => { const e = [...document.querySelectorAll(s)].find(e => { const r = e.getBoundingClientRect(); if (r.width < 8 || r.top < 0 || r.bottom > innerHeight) return false; const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t && e.contains(t); }); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }", sel)
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(5000)
    if not page.evaluate("() => navigator.maxTouchPoints === 5"): return 'the check could not make the device report touch'
    page.evaluate("() => { const x = document.querySelector('.pz-sh.on .x'); if (x) x.click(); }"); page.wait_for_timeout(700)
    for sel, what in (('main .card.pitch', 'the Fast Pitch tile'), ('header.brand .news .sc', 'a story button in the header'), ('.shpn-rail .shpn-ra', 'a side bar button')):
        xy = mid(sel)
        if not xy: return 'Dashboard: no ' + what
        if roll('main.app', xy[0], xy[1]) < 50: return 'Dashboard: the wheel over %s did not scroll the page' % what
        page.evaluate("() => { const e = document.querySelector('main.app'); e.style.scrollBehavior = 'auto'; e.scrollTop = 0; e.style.scrollBehavior = ''; }"); page.wait_for_timeout(500)
    # a pop-up that covers the page keeps the page behind it still
    page.evaluate("() => { const d = document.createElement('div'); d.id = 'gwcover'; d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.4)'; document.body.appendChild(d); }")
    if abs(roll('main.app', 700, 420)) > 5: return 'Dashboard: the wheel over a pop-up that covers the page scrolled the page behind it'
    page.evaluate("() => document.getElementById('gwcover').remove()")
    # a finger: the mouse's marks come off, and the mouseover a tap sends makes none
    xy = mid('main .card.pitch'); page.mouse.move(xy[0] - 4, xy[1]); page.mouse.move(xy[0], xy[1]); page.wait_for_timeout(100)
    if not page.evaluate("() => document.querySelectorAll('.shpwh').length"): return 'Dashboard: nothing under the mouse was marked to let the wheel through'
    left = page.evaluate("""() => { const c = document.querySelector('main .card.pitch'), o = { bubbles: true, pointerType: 'touch', pointerId: 7 };
      c.dispatchEvent(new PointerEvent('pointerover', o)); c.dispatchEvent(new PointerEvent('pointerdown', o)); c.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      return document.querySelectorAll('.shpwh').length; }""")
    if left: return 'after a finger touched, %d boxes still carry the mouse wheel mark (finger scrolling must stay as it was)' % left
    pitch(page, 'monitoring', 5000)
    xy = mid('#barRight .bbtn')
    if not xy: return 'Fast Pitch Monitoring has no section menu'
    if roll('#monScroll', xy[0], xy[1]) < 300: return 'Fast Pitch Monitoring: a few wheel notches over the section menu did not move to the next section'
    xy = mid('.shpn-rail .shpn-ra')
    for i in (2, 3, 4):
        if not xy or roll('#monScroll', xy[0], xy[1]) < 300: return 'Fast Pitch Monitoring: a few wheel notches over the side bar did not move on from section %d' % i
    page.goto(sweep.BASE + 'recruit/index.html?art#why-vivint'); page.wait_for_timeout(5000)
    sc = "[...document.querySelectorAll('.board .fx-full')].find(e => getComputedStyle(e).overflowY === 'auto' && e.scrollHeight > e.clientHeight + 100 && e.getBoundingClientRect().width > 0)"
    page.evaluate("() => { window.__wsc = " + sc + "; if (window.__wsc) window.__wsc.id = window.__wsc.id || 'wsc'; }")
    if not page.evaluate("() => !!window.__wsc"): return 'Fast Recruit Why Vivint has no scrolling page'
    sid = '#' + page.evaluate("() => __wsc.id")
    for sel, what in (('.board nav a[href^="#sec-"]', 'the section menu'), ('.shpn-rail .shpn-ra', 'the side bar')):
        xy = mid(sel)
        if not xy: return 'Fast Recruit: no ' + what
        if roll(sid, xy[0], xy[1]) < 50: return 'Fast Recruit: the wheel over %s did not scroll the page' % what
    # a screen that draws slowly (8 frames a second): the page must still move on, section after section, and never creep a little
    # and spring back (2026-12-28: over the side bar it stuck at the third section about every other time)
    page.evaluate("() => { const r = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => setTimeout(() => r(f), 120); }")
    for i in (1, 2, 3):
        if roll(sid, xy[0], xy[1]) < 50: return 'Fast Recruit, slow screen: wheel turn %d over the side bar did not move the page on' % i
    return None


@guard('desktop desktop-big')
def recruit_hover_keeps_menu_dots_on_the_line_and_titles_boxless(page):
    """2026-12-17: on a Mac with a mouse, hovering a Fast Recruit section menu row moved its dot off the line: the row grew around
    its dot through an inline transform-origin, and Fast Recruit redraws the rows' style attribute while the pointer moves, which
    wiped it mid-hover (the row then grew from its middle). And on a large screen the header page titles (Why Vivint, FAQs) are big
    enough to get the lift look, which drew an empty box with a shadow behind the words: they must only grow.
    Each hovered row's dot must stay put (shortly after and once settled), and a header title's hover must carry no shadow."""
    page.goto(sweep.BASE + 'recruit/index.html?art#why-vivint'); page.wait_for_timeout(5000)
    S = '.board nav a[href^="#sec-"]'
    M = """(S) => [...document.querySelectorAll(S)].filter(a => a.getBoundingClientRect().width > 0).map(a => { const d = a.querySelector('span > span');
      if (!d) return null; const q = d.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; })"""
    b0 = page.evaluate(M, S)
    if len(b0) < 5 or None in b0: return 'Why Vivint has no section menu with dots (%d rows)' % len(b0)
    for i in (2, 3, 4, 3, 1):
        bx = page.evaluate("([S, i]) => { const r = [...document.querySelectorAll(S)].filter(a => a.getBoundingClientRect().width > 0)[i].getBoundingClientRect(); return [r.left + r.width * 0.6, r.top + r.height / 2]; }", [S, i])
        page.mouse.move(bx[0], bx[1], steps=4)
        for t in (120, 450):
            page.wait_for_timeout(120 if t == 120 else 330)
            d = page.evaluate(M, S)[i]; off = max(abs(d[0] - b0[i][0]), abs(d[1] - b0[i][1]))
            if off > 0.8: return 'hovering section row %d moved its dot %.1fpx off the line (%dms)' % (i + 1, off, t)
    for nm in ('FAQs', 'Experience'):
        bx = page.evaluate("nm => { const e = [...document.querySelectorAll('p.hot')].find(e => e.textContent.trim().startsWith(nm) && e.getBoundingClientRect().width > 0); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }", nm)
        if not bx: return 'no header title ' + nm
        page.mouse.move(bx[0], bx[1], steps=4); page.wait_for_timeout(400)
        sh = page.evaluate("() => document.getAnimations().some(a => a.effect && a.effect.target && a.effect.target.matches && a.effect.target.matches('p.hot') && a.effect.getKeyframes().some(k => k.boxShadow))")
        if sh: return 'hovering the header title %s draws a box with a shadow behind it' % nm
    return None


@guard('desktop')
def desktop_hover_only_turns_lighter_grey(page):
    """2026-12-17: on a Mac with a mouse, hovering the Admin dashboard's people, Fast Pitch's menu, its product section pill and its
    FAQ blades made the names grow and shift; the section pill stayed dimmed; Fast Recruit's home menu and section menus grew the
    whole row (dot, line and the rows around it stuttered), a click slid the dot off the line, and the header titles grew.
    Ethan wants: lists, menus, pills and FAQ blades only turn a lighter grey (nothing grows or moves), the dimmed pill comes back to
    full colour under the mouse, on Fast Recruit's dotted menus only the hovered name changes, a click grows the dot in place, and
    the header titles only tint."""
    MOVE2 = """() => document.getAnimations().filter(a => a.effect && a.effect.target && a.effect.target.closest && !a.effect.target.matches('.ht, main .card, .in > .wg') && a.effect.getKeyframes().some(k => (k.scale && k.scale !== '1' && k.scale !== '1 1') || (k.translate && /calc\\(.*[1-9]/.test(k.translate)))).map(a => a.effect.target.tagName + '.' + a.effect.target.className)"""
    MOVE = """(sel) => document.getAnimations().filter(a => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest(sel) && a.effect.getKeyframes().some(k => (k.scale && k.scale !== '1' && k.scale !== '1 1') || (k.translate && /calc\\(.*[1-9]/.test(k.translate)))).map(a => a.effect.target.tagName + '.' + a.effect.target.className)"""
    BG = "(sel) => { const e = [...document.querySelectorAll(sel)].filter(e => e.getBoundingClientRect().width > 0)[0]; return e ? getComputedStyle(e).backgroundColor : null; }"
    def at(sel, i=0):
        return page.evaluate("([s, i]) => { const e = [...document.querySelectorAll(s)].filter(e => e.getBoundingClientRect().width > 0)[i]; if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + Math.min(r.width / 2, 80), r.top + r.height / 2]; }", [sel, i])
    # Admin dashboard > People
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3000)
    page.evaluate("() => window.shpcGo && shpcGo('shp:admin')"); page.wait_for_timeout(3000)
    page.evaluate("() => { const a = document.querySelector('.pz-ac'); if (a) for (let i = 0; i < 3; i++) a.parentNode.appendChild(a.cloneNode(true)); document.querySelectorAll('.pz-ac')[1].classList.add('gq'); }")
    b0 = page.evaluate(BG, '.pz-ac.gq'); xy = at('.pz-ac.gq .pz-ah')
    if not xy: return 'Admin > People has no person rows'
    page.mouse.move(xy[0], xy[1], steps=3); page.wait_for_timeout(450)
    m = page.evaluate(MOVE, '.pz-ac.gq')
    if m: return 'hovering a person on Admin > People still moves or grows ' + m[0]
    if page.evaluate(BG, '.pz-ac.gq') == b0: return 'hovering a person on Admin > People did not turn the row a lighter grey'
    # Fast Pitch: FAQ blade, then the product section pill
    page.goto(sweep.BASE + 'pitch/index.html?art#go=dbcp/faq'); page.wait_for_timeout(5000)
    page.evaluate("() => { const q = [...document.querySelectorAll('.xf')].filter(e => e.getBoundingClientRect().width > 0)[1]; if (q) q.classList.add('gq'); }")
    b0 = page.evaluate(BG, '.xf.gq'); xy = at('.xf.gq .xf-q')
    if not xy: return 'Doorbell Camera Pro > FAQs has no blades'
    page.mouse.move(xy[0], xy[1], steps=3); page.wait_for_timeout(450)
    m = page.evaluate(MOVE, '.xf.gq')
    if m: return 'hovering an FAQ blade still moves or grows ' + m[0]
    if page.evaluate(BG, '.xf.gq') == b0: return 'hovering an FAQ blade did not turn it a lighter grey'
    page.mouse.move(700, 450, steps=3); page.wait_for_timeout(5500)
    if not page.evaluate("() => document.querySelector('#barRight.pnav.idle')"): return 'the product section pill did not dim while idle (test setup)'
    xy = at('#barRight.pnav .bbtn:not(.on)', 1); page.mouse.move(xy[0], xy[1], steps=3); page.wait_for_timeout(500)
    if float(page.evaluate("() => getComputedStyle(document.querySelector('#barRight')).opacity")) < 0.99: return 'the dimmed product section pill stays dimmed under the mouse'
    m = page.evaluate(MOVE, '#barRight')
    if m: return 'hovering a section of the product pill still grows it: ' + m[0]
    if page.evaluate("() => { const b = [...document.querySelectorAll('#barRight.pnav .bbtn:not(.on)')].filter(e => e.getBoundingClientRect().width > 0)[1]; return getComputedStyle(b).backgroundColor; }") in ('rgba(0, 0, 0, 0)', 'transparent'):
        return 'hovering a section of the product pill shows no lighter grey oval'
    # Fast Pitch home: the category menu only greys the name and draws the green line under it
    page.goto(sweep.BASE + 'pitch/index.html?art'); page.wait_for_timeout(5000)
    xy = page.evaluate("() => { const e = [...document.querySelectorAll('#bar.home #barRight .bbtn:not(.on)')].find(e => e.getBoundingClientRect().width > 0); if (!e) return null; e.classList.add('gq'); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, getComputedStyle(e).color]; }")
    if not xy: return 'Fast Pitch home has no category menu'
    page.mouse.move(xy[0], xy[1], steps=3); page.wait_for_timeout(500)
    m = page.evaluate(MOVE, '#barRight')
    if m: return 'hovering a category on Fast Pitch home still grows it: ' + m[0]
    c = page.evaluate("() => { const e = document.querySelector('.bbtn.gq'); return [getComputedStyle(e).color, getComputedStyle(e).backgroundColor, getComputedStyle(e.querySelector('span'), '::after').opacity]; }")
    if c[0] == xy[2] or c[1] not in ('rgba(0, 0, 0, 0)', 'transparent') or float(c[2]) < 0.9: return 'a hovered category should turn a lighter grey with the green line under it and no fill (%s)' % c
    # the side bar: one effect per button (its tile and icon together), nothing inside it grows
    for sel in ('.shpn-rail .shpn-ra:not(.shpn-ron)', '.shpn-rail .shpn-ra:not(.shpn-ron) .shpn-ri'):
        xy = at(sel); page.mouse.move(xy[0], xy[1], steps=3); page.wait_for_timeout(450)
        m = page.evaluate(MOVE, '.shpn-rail')
        if m: return 'hovering a side bar button starts its own effect on ' + m[0]
        page.mouse.move(700, 450, steps=2); page.wait_for_timeout(300)
    # app-wide (Ethan 2026-12-17): no hover grows or moves anything outside Fast Recruit's home menu and section menu
    for u in ('index.html?pick&art', 'pitch/index.html?art'):
        page.goto(sweep.BASE + u); page.wait_for_timeout(4500)
        pts = page.evaluate("""() => [...document.querySelectorAll('button,a[href],[role=button],[data-go],[onclick],.ht')].filter(e => { const r = e.getBoundingClientRect(); if (!(r.width > 4 && r.height > 4 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth)) return false; const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return h && (e.contains(h) || h.contains(e)); }).slice(0, 45).map(e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })""")
        for x, y in pts:
            page.mouse.move(x, y); page.wait_for_timeout(200)
            m = [x for x in page.evaluate(MOVE2) if x]
            if m: return 'on %s a hover still grows or moves %s' % (u.split('?')[0], m[0])
    # the two Ethan kept (Dec 17 2026): the Dashboard's app tiles and Fast Pitch's product tiles grow as one piece
    for u, sel in (('index.html?pick&art', 'main .card'), ('pitch/index.html?art', '#homeTrack .ht')):
        page.goto(sweep.BASE + u); page.wait_for_timeout(4500)
        b = page.evaluate("(s) => { const e = [...document.querySelectorAll(s)].find(e => { const r = e.getBoundingClientRect(); return r.width > 20 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }", sel)
        if not b: return 'no %s to hover on %s' % (sel, u.split('?')[0])
        page.mouse.move(b[0], b[1], steps=3); page.wait_for_timeout(400)
        g = page.evaluate("(s) => document.getAnimations().some(a => a.effect && a.effect.target && a.effect.target.matches && a.effect.target.matches(s) && a.effect.getKeyframes().some(k => k.scale && k.scale !== '1' && k.scale !== '1 1'))", sel)
        if not g: return 'on %s the %s tile no longer grows as one piece' % (u.split('?')[0], sel)
        page.mouse.move(5, 5); page.wait_for_timeout(300)
    # Fast Recruit home menu: only the hovered name changes
    page.goto(sweep.BASE + 'recruit/index.html?art'); page.wait_for_timeout(5000)
    SN = """() => [...document.querySelectorAll('.board [data-name="Landing menu"] .hot')].filter(e => e.getBoundingClientRect().width > 0).map(e => [...e.children].map(c => { const r = c.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width)]; }))"""
    s0 = page.evaluate(SN)
    if len(s0) < 3: return 'Fast Recruit home has no page menu'
    xy = at('.board [data-name="Landing menu"] .hot', 2)
    for k in range(6): page.mouse.move(xy[0] + k * 9, xy[1] + (k % 2) * 5); page.wait_for_timeout(70)
    page.wait_for_timeout(400); s1 = page.evaluate(SN)
    for i, (a, c) in enumerate(zip(s0, s1)):
        for j, (u, v) in enumerate(zip(a, c)):
            if u != v and not (i == 2 and j == len(a) - 1): return 'hovering a page on Fast Recruit home moved %s of row %d (%s -> %s)' % ('its name' if j == len(a) - 1 else 'the dot', i + 1, u, v)
    if s0[2][-1] == s1[2][-1]: return 'hovering a page on Fast Recruit home did not change its name at all'
    # (Ethan's recording, Dec 17 2026: in Safari on a Mac a scaled or faded name gets a layer of its own, which shifted the whole list a
    # pixel and cut off the name's last letter: the hovered name grows by its font size, and nothing in the menu animates scale,
    # transform, translate or opacity)
    lay = page.evaluate("""() => document.getAnimations().filter(a => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('[data-name="Landing menu"]') && a.effect.getKeyframes().some(k => k.scale || k.transform || k.translate || k.opacity !== undefined)).map(a => a.effect.target.tagName + ' ' + Object.keys(a.effect.getKeyframes()[0]).join(','))""")
    if lay: return 'hovering a page on Fast Recruit home animates %s, which makes Safari redraw the menu (it jumps a pixel, the last letter is cut off)' % lay[0]
    # Fast Recruit section menu: a click grows the dot in place; header titles only tint
    page.goto(sweep.BASE + 'recruit/index.html?art#why-vivint'); page.wait_for_timeout(5000)
    D = """() => [...document.querySelectorAll('.board nav a[href^="#sec-"]')].filter(a => a.getBoundingClientRect().width > 0).map(a => { const d = a.querySelector('span > span'), q = d.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2, q.width]; })"""
    d0 = page.evaluate(D); xy = at('.board nav a[href^="#sec-"]', 3)
    page.mouse.move(xy[0], xy[1], steps=3); page.wait_for_timeout(300); page.mouse.down(); page.wait_for_timeout(120)
    d1 = page.evaluate(D); page.mouse.up()
    off = max(abs(d1[3][0] - d0[3][0]), abs(d1[3][1] - d0[3][1]))
    if off > 0.8: return 'pressing a section in the menu moved its dot %.1fpx off the line' % off
    if d1[3][2] < d0[3][2] * 1.2: return 'pressing a section in the menu did not grow its dot'
    page.wait_for_timeout(3500); page.mouse.move(700, 450, steps=2); page.wait_for_timeout(400)
    ws = [d[2] for d in page.evaluate(D)]; cur = ws.index(max(ws))
    xy = at('.board nav a[href^="#sec-"]', cur); page.mouse.move(xy[0], xy[1], steps=3); page.wait_for_timeout(500)
    if page.evaluate("i => { const a = [...document.querySelectorAll('.board nav a[href^=\"#sec-\"]')].filter(a => a.getBoundingClientRect().width > 0)[i]; return document.getAnimations().some(x => x.effect && x.effect.target && a.contains(x.effect.target) && x.effect.getKeyframes().some(k => k.scale && k.scale !== '1')); }", cur):
        return 'hovering the section you are already on still animates it'
    page.goto(sweep.BASE + 'recruit/index.html?art#why-vivint'); page.wait_for_timeout(5000)
    xy = page.evaluate("() => { const e = [...document.querySelectorAll('p.hot')].find(e => e.textContent.trim().startsWith('Experience') && e.getBoundingClientRect().width > 0); if (!e) return null; e.classList.add('gq'); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, getComputedStyle(e).color]; }")
    if not xy: return 'no Experience header title'
    page.mouse.move(xy[0], xy[1], steps=3); page.wait_for_timeout(500)
    m = page.evaluate(MOVE, 'p.hot.gq')
    if m: return 'hovering a header title still grows it'
    if page.evaluate("() => getComputedStyle(document.querySelector('p.hot.gq')).color") == xy[2]: return 'hovering a header title does not tint it'
    return None


@guard('desktop')
def keyboard_arrows_switch_products_and_escape_pinches_back(page):
    """Ethan, Dec 17 2026: on a computer, Fast Pitch's Left / Right arrow keys go to the previous / next product in the All Products
    card's order, and Escape does what a pinch in does on the iPad: it closes what is open first (All Products), then a product page
    shrinks back to the app's home screen, and on the home screen the app shrinks into the Dashboard. Fast Recruit's Escape does the
    same from a section to its Home, then to the Dashboard."""
    page.goto(sweep.BASE + 'pitch/index.html?art#go=dbcp'); page.wait_for_timeout(5000)
    gate = page.evaluate("() => localStorage.getItem('shp_gate')")   # (the Dashboard, signed out here, clears it: put it back for Fast Recruit)
    W = "() => window.__fpWhere ? window.__fpWhere() : ''"
    order = page.evaluate("() => [...document.querySelectorAll('#psheet .pi')].map(b => b.dataset.pk)")
    if 'dbcp' not in order: return 'All Products has no Doorbell Camera Pro'
    page.keyboard.press('ArrowRight'); page.wait_for_timeout(2200)
    nxt = order[(order.index('dbcp') + 1) % len(order)]
    if page.evaluate("() => window.fpHere && fpHere().split('/')[0]") != nxt: return 'Right arrow on Doorbell Camera Pro did not open %s (on %s)' % (nxt, page.evaluate(W))
    page.keyboard.press('ArrowLeft'); page.wait_for_timeout(2200)
    if page.evaluate("() => window.fpHere && fpHere().split('/')[0]") != 'dbcp': return 'Left arrow did not go back to Doorbell Camera Pro (on %s)' % page.evaluate(W)
    page.evaluate("() => document.getElementById('prodBtn').click()"); page.wait_for_timeout(700)
    page.keyboard.press('Escape'); page.wait_for_timeout(700)
    if page.evaluate("() => !!document.querySelector('#psheet.on')"): return 'Escape did not close the All Products card'
    if page.evaluate(W) == 'Home': return 'Escape with All Products open left the product page too'
    page.keyboard.press('Escape')
    try: page.wait_for_function("() => window.__fpWhere && __fpWhere() === 'Home'", timeout=8000)
    except Exception: pass
    if page.evaluate(W) != 'Home': return 'Escape on a product page did not go back to the home screen (on %s)' % page.evaluate(W)
    page.keyboard.press('Escape')
    try: page.wait_for_url('**/index.html?pick*', timeout=15000)
    except Exception: return 'Escape on Fast Pitch home did not go on to the Dashboard'
    page.evaluate("g => g && localStorage.setItem('shp_gate', g)", gate)
    page.goto(sweep.BASE + 'recruit/index.html?art#why-vivint')
    R = "() => { const s = window.FR && FR.snapshot(); return s ? s.page : ''; }"
    try: page.wait_for_function("() => { const s = window.FR && FR.snapshot(); return s && s.boot === 'ready' && s.nav === 'idle' && s.page && s.page !== 'Home'; }", timeout=30000)
    except Exception: pass
    page.wait_for_timeout(800)
    if page.evaluate(R) in ('Home', ''): return 'Fast Recruit did not open Why Vivint'
    page.keyboard.press('Escape')
    try: page.wait_for_function("() => window.FR && FR.snapshot().page === 'Home'", timeout=8000)
    except Exception: pass
    if page.evaluate(R) != 'Home': return 'Escape on a Fast Recruit section did not go back to its Home (on %s)' % page.evaluate(R)
    page.wait_for_timeout(1500)
    page.keyboard.press('Escape')
    try: page.wait_for_url('**/index.html?pick*', timeout=15000)
    except Exception: return 'Escape on Fast Recruit Home did not go on to the Dashboard'
    return None


@guard('desktop')
def control_b_hides_and_shows_the_side_bar(page):
    """Ethan, Dec 18 2026: on a computer, Control+B works the side bar in every app, like its own button. Since Dec 28 2026 (the bar
    with words) that means words <-> icons: the bar never goes away. An open menu stays beside it, a text field keeps
    Control+B, and the button names the key."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(800)
    page.evaluate("() => localStorage.setItem('shpc_rail', 'on')")
    W = "() => { const b = document.querySelector('.shpd:not(.shpd-pre)'); return b ? Math.round(b.getBoundingClientRect().width) : 0; }"
    for app in ('pitch/index.html?art', 'recruit/index.html?art', 'index.html?pick&art'):
        page.goto(sweep.BASE + app); page.wait_for_timeout(4500)
        if page.evaluate(W) < 200: return '%s: the side bar with words is not open to start with' % app
        page.keyboard.press('Control+b'); page.wait_for_timeout(700)
        if not 50 <= page.evaluate(W) <= 90: return '%s: Control+B did not close the side bar to icons' % app
        if page.evaluate("() => localStorage.getItem('shpc_deskmin')") != '1': return '%s: Control+B did not save the bar as closed' % app
        page.keyboard.press('Control+b'); page.wait_for_timeout(700)
        if page.evaluate(W) < 200: return '%s: a second Control+B did not open the side bar again' % app
    # a text field keeps its Control+B
    page.evaluate("() => { const i = document.createElement('input'); i.id = 'kbq'; i.style.cssText = 'position:fixed;left:300px;top:300px;z-index:9999999'; document.body.appendChild(i); i.focus(); }")
    page.keyboard.press('Control+b'); page.wait_for_timeout(600)
    if page.evaluate(W) < 200: return 'Control+B in a text field closed the side bar'
    page.evaluate("() => document.getElementById('kbq').remove()")
    # the hover hint on the open / close button
    page.hover('.shpd [data-a="tg"]'); page.wait_for_timeout(900)
    tip = page.evaluate("() => { const t = document.querySelector('.shpn-ktip'); return t && getComputedStyle(t).opacity === '1' ? t.textContent : ''; }")
    if 'Close side bar' not in tip or '\u2303B' not in tip: return 'the open / close button does not name Control+B on hover (%r)' % tip
    return None


@guard('desktop ipad iphone')
def desktop_contacts_is_a_list_with_the_team_beside_it(page):
    """Dec 28 2026: on a computer Contacts is a list with the open team beside it: arrows move through it, a row's buttons show whole
    under the mouse, its edge drags wider. A phone or an iPad keeps the cards and never loads any of it."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(4000)
    touch = page.evaluate("() => !document.documentElement.classList.contains('shpn-desk')")
    page.evaluate("() => window.shpcContacts.open()"); page.wait_for_timeout(1500)
    if touch: return 'a touch device loaded the desktop files' if page.evaluate("() => !!document.querySelector('.dk-d, script[src*=\"connect/desk/\"], link[href*=\"connect/desk/\"]')") else ''
    N = "() => (document.querySelector('.dk-d h3') || {}).textContent || ''"; a = page.evaluate(N)
    if not a: return 'no team is open beside the list'
    page.keyboard.press('ArrowDown'); page.wait_for_timeout(400)
    if page.evaluate(N) in ('', a): return 'the down arrow did not move to the next team'
    page.locator('.mc-c:not([hidden])').nth(4).hover(); page.wait_for_timeout(400)
    if page.evaluate("""() => { const c = document.querySelectorAll('.mc-c:not([hidden])')[4], b = c.querySelector('.mc-bs').getBoundingClientRect(), x = [...c.querySelectorAll('.mc-b')].map(e => e.getBoundingClientRect());
      return !x.length || x.some(r => r.width < 30 || r.right > b.right + 1 || r.left < b.left - 1); }"""): return "a row's buttons are cut off under the mouse"
    b = page.locator('.dk-h').bounding_box(); page.mouse.move(b['x'] + 7, b['y'] + 150); page.mouse.down(); page.mouse.move(b['x'] + 87, b['y'] + 150, steps=4); page.mouse.up(); page.wait_for_timeout(200)
    if page.locator('.dk-h').bounding_box()['x'] < b['x'] + 60: return 'dragging the edge did not make the list wider'
    return None


@guard('desktop')
def desktop_menus_are_frosted_glass_and_previews_only_the_screen(page):
    """Dec 28 2026 (Ethan): on a computer every menu that opens over other content is frosted glass, and a page's picture is just its
    screen: no tile round it, rounded corners, its name top left over a fade."""
    G = "q => { const e = document.querySelector(q); if (!e) return 'is missing'; const c = getComputedStyle(e), a = (c.backgroundColor.match(/[\\d.]+/g) || [])[3]; return !/blur/.test(c.backdropFilter || c.webkitBackdropFilter || '') ? 'has no blur' : a === undefined || +a > .9 ? 'is solid' : ''; }"
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(4000)
    page.click('.shpd [data-x="recruit"]'); page.wait_for_timeout(300); r = page.evaluate(G, '.shpd-pl')
    if r: return 'the page list ' + r
    page.hover('.shpd-pl [data-go^="recruit:"]'); page.wait_for_timeout(900)
    r = page.evaluate("""() => { const v = document.querySelector('.shpd-pv.on'), i = v && v.querySelector('.shpd-im'), b = i && i.querySelector('b'); if (!b) return 'has no name on it';
      const V = v.getBoundingClientRect(), I = i.getBoundingClientRect(), B = b.getBoundingClientRect();
      return Math.abs(V.width - I.width) > 1 || Math.abs(V.height - I.height) > 1 ? 'has a tile round it' : B.top - I.top > 30 || B.left - I.left > 30 ? 'does not have its name top left' : parseFloat(getComputedStyle(i).borderTopLeftRadius) < 8 ? 'has square corners' : ''; }""")
    if r: return "a page's picture " + r
    page.keyboard.press('Escape'); page.click('.shpd [data-a="all"]'); page.wait_for_timeout(300); r = page.evaluate(G, '.shpd-all')
    if r: return 'All tools ' + r
    page.keyboard.press('Escape'); page.click('.shpd [data-k="pitch"]', button='right'); page.wait_for_timeout(300); r = page.evaluate(G, '.shpd-cm')
    if r: return 'the right-click menu ' + r
    page.keyboard.press('Escape'); page.click('.shpd [data-a="find"]'); page.wait_for_timeout(500); r = page.evaluate(G, '.shpd-find')
    if r: return 'Search ' + r
    page.keyboard.press('Escape'); page.wait_for_timeout(300); page.click('.shpd [data-a="me"]'); page.wait_for_timeout(700); r = page.evaluate(G, '.gmenu')
    if r: return 'the Settings menu ' + r
    return None


@guard('desktop desktop-big')
def desktop_bar_has_words_and_stays_put(page):
    """Ethan, Dec 28 2026: a computer gets the side bar with words. The same box and the same button spots in all three apps, nothing cut
    off or lying over another, resting on a page name shows its picture, Command+K finds a page, and a rep sees nothing admin."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(1500)
    page.evaluate("() => { localStorage.setItem('shpc_deskmin', '0'); localStorage.removeItem('shpc_deskopen'); }")
    spots = {}
    for app in ('index.html?pick&art', 'pitch/index.html?art', 'recruit/index.html?art'):
        page.goto(sweep.BASE + app); page.wait_for_timeout(4500)
        r = page.evaluate("""() => { const q = s => document.querySelector('.shpd:not(.shpd-pre) ' + s), R = e => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round).join(); };
          if (!q('[data-a="tg"]')) return null;
          const all = [...document.querySelectorAll('.shpd:not(.shpd-pre) button')].filter(b => b.offsetParent && !b.closest('.shpd-mid')).map(b => [b, b.getBoundingClientRect()]), over = [];
          all.forEach(([a, x], i) => all.slice(i + 1).forEach(([b, y]) => { if (!a.contains(b) && !b.contains(a) && x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) over.push(a.textContent + '/' + b.textContent); }));
          return { bar: R(document.querySelector('.shpd:not(.shpd-pre)')), tog: R(q('[data-a="tg"]')), find: R(q('[data-a="find"]')), home: R(q('[data-k="home"]')), me: R(q('[data-a="me"]')), over }; }""")
        if not r: return '%s: no side bar with words' % app
        if r['over']: return '%s: buttons over each other in the side bar: %s' % (app, r['over'][:3])
        spots[app] = {k: v for k, v in r.items() if k != 'over'}
    a = list(spots.values())
    if a[1] != a[0] or a[2] != a[0]: return 'the side bar is not in the same spot in every app: %r' % spots
    page.hover('.shpd [data-k="pitch"]'); page.wait_for_timeout(1200)
    w = page.evaluate("() => { const c = document.querySelector('.shpd-pv'); return c && getComputedStyle(c).opacity > .9 ? c.getBoundingClientRect().width : 0; }")
    if not 340 <= w <= 380: return 'resting on Fast Pitch did not show its picture (%r wide)' % w
    page.keyboard.press('Meta+k'); page.wait_for_timeout(700); page.keyboard.type('thermostat'); page.wait_for_timeout(700)
    f = page.evaluate("() => { const x = document.querySelector('.shpd-fr'); return x ? x.innerText : ''; }")
    if 'Thermostat' not in f: return 'Command+K did not find the Thermostat page (%r)' % f
    page.keyboard.press('Escape'); page.wait_for_timeout(400)
    # a menu's buttons never move or change size when one is picked (Ethan, Dec 28 2026)
    P = """() => JSON.stringify([...document.querySelectorAll('.shpd:not(.shpd-pre) button:not(.shpd-ch)')].filter(b => !b.closest('.shpd-rc')).map(b => { const r = b.getBoundingClientRect(); return [b.dataset.k || b.dataset.t || b.dataset.a, r.left, r.top, r.width, r.height].join(' '); }))"""
    was = page.evaluate(P)
    for q in ('[data-x="recruit"]', '[data-x="pitch"]', '[data-t="cal"]', '[data-t="calls"]', '[data-t="doors"]'):
        page.click('.shpd ' + q); page.wait_for_timeout(700)
        if page.evaluate(P) != was: return 'picking %s moved the side bar\'s buttons' % q
    page.keyboard.press('Escape'); page.wait_for_timeout(500); page.click('.shpd [data-x="recruit"]'); page.wait_for_timeout(300)
    Q = "() => JSON.stringify([...document.querySelectorAll('.shpd-pl button')].map(b => { const r = b.getBoundingClientRect(); return [b.dataset.go, r.left, r.top, r.width, r.height].join(' '); }))"
    was2 = page.evaluate(Q)
    for g in ('awards', 'nrg'):
        page.click('.shpd-pl [data-go="recruit:%s"]' % g); page.wait_for_timeout(1500)
        if page.evaluate(Q) != was2: return 'picking %s moved the page list' % g
        if page.evaluate(P) != was: return 'picking the page %s moved the side bar\'s buttons' % g
    page.keyboard.press('Escape'); T = "() => [...document.querySelectorAll('.shpd:not(.shpd-pre) .shpd-i')].filter(b => !b.closest('.shpd-rc')).map(b => Math.round(b.getBoundingClientRect().top)).join()"
    was3 = page.evaluate(T); page.click('.shpd [data-a="tg"]'); page.wait_for_timeout(500)
    if page.evaluate(T) != was3: return 'closing the side bar to icons moved them up or down'
    page.click('.shpd [data-a="tg"]'); page.wait_for_timeout(500)
    page.evaluate("() => { const g = JSON.parse(localStorage.getItem('shp_gate')); g.role = 'rep'; localStorage.setItem('shp_gate', JSON.stringify(g)); }")
    page.click('.shpd [data-a="all"]'); page.wait_for_timeout(500)
    if page.evaluate("() => /Admin/.test((document.querySelector('.shpd-all') || document.body).innerText)"): return 'a rep sees Admin in All tools'
    return None


@guard('desktop')
def recruit_section_previews_show_on_every_other_row(page):
    """Ethan, Dec 18 2026: on a computer the screen previews beside Fast Recruit's section menu came only some of the time. The mouse
    crossing a row's own name or dot (each a new pointerover) cancelled the picture's first short wait and nothing started it again,
    so after a click (or on any first hover) many rows showed nothing. Every row but the section you are on shows its picture,
    after a click and after a scroll too, and a scroll that hid it brings it back on the next mouse move."""
    page.goto(sweep.BASE + 'recruit/index.html?art#why-vivint')
    try: page.wait_for_function("() => { const s = window.FR && FR.snapshot(); return s && s.boot === 'ready' && s.nav === 'idle' && s.page && s.page !== 'Home'; }", timeout=30000)
    except Exception: return 'Fast Recruit did not open Why Vivint'
    page.wait_for_timeout(1200)
    ROWS = """() => [...document.querySelectorAll('.board nav a[href^="#sec-"]')].filter(a => a.getBoundingClientRect().width).map(a => a.getAttribute('href'))"""
    AT = """h => { const a = [...document.querySelectorAll('.board nav a')].find(a => a.getAttribute('href') === h && a.getBoundingClientRect().width); const r = a.getBoundingClientRect(); return [r.left + 18, r.top + r.height / 2]; }"""
    ON = "() => { const p = document.querySelector('.spk'); return !!p && p.classList.contains('on'); }"
    rows = page.evaluate(ROWS)
    if len(rows) < 6: return 'Why Vivint has %d section rows' % len(rows)
    def sweep_rows(skip):
        miss = []
        for h in rows:
            x, y = page.evaluate(AT, h); page.mouse.move(x, y, steps=6); page.wait_for_timeout(450)
            if page.evaluate(ON) == (h == skip): miss.append(h[5:])
        return miss
    page.mouse.move(700, 450); page.wait_for_timeout(400)
    for k in (2, 5):
        x, y = page.evaluate(AT, rows[k]); page.mouse.move(x, y, steps=4); page.wait_for_timeout(300); page.mouse.click(x, y); page.wait_for_timeout(2500)
        miss = sweep_rows(rows[k])
        if miss: return 'after clicking %s the preview was wrong on: %s (only the section you are on gets none)' % (rows[k][5:], ', '.join(miss))
    x, y = page.evaluate(AT, rows[3]); page.mouse.move(x, y, steps=4); page.wait_for_timeout(500)
    page.mouse.wheel(0, 300); page.wait_for_timeout(1800)
    x, y = page.evaluate(AT, rows[3]); page.mouse.move(x + 2, y + 1, steps=2); page.wait_for_timeout(450)
    here = page.evaluate("""h => { const a = document.querySelector('.board nav a[href="' + h + '"]:hover'); if (!a) return null;
      const dw = x => Math.max(0, ...[...x.querySelectorAll('*')].map(y => y.getBoundingClientRect()).filter(q => q.width >= 5 && q.width <= 34 && Math.abs(q.width - q.height) <= 3).map(q => q.width));
      return dw(a) > Math.min(...[...a.parentElement.children].filter(y => y !== a && y.tagName === 'A' && y.getBoundingClientRect().width).map(dw)) * 1.25; }""", rows[3])
    if here is False and not page.evaluate(ON): return 'a scroll hid the preview and a mouse move on the row did not bring it back'
    return None


@guard('desktop')
def command_k_finds_the_corporate_teams(page):
    """2026-12-28: the corporate teams left the app's files for the account, and Command K still looked for the file, so it found none of
    them. It reads the list Contacts keeps on this device, also when that list arrives after the first search."""
    mine(page, js="SHPBackend.ccList = function () { return new Promise(r => setTimeout(() => r([{ id: 'x-guard', data: { n: 'Guard Team Nine', d: 'Words', p: '', c: ['8005550123'], t: [], e: [], w: '', s: 0 }, ord: 1, hidden: false }]), 9000)); };", wait=4000)
    ask = "() => { const i = document.querySelector('.shpd-find input'); i.value = 'guard team'; i.dispatchEvent(new Event('input', { bubbles: true })); }"; seen = "() => document.querySelector('.shpd-find').innerText.includes('Guard Team Nine')"
    page.click('.shpd [data-a="find"]'); page.wait_for_timeout(500); page.evaluate(ask); page.wait_for_timeout(700)
    page.keyboard.press('Escape'); page.wait_for_timeout(12000)
    page.click('.shpd [data-a="find"]'); page.wait_for_timeout(500); page.evaluate(ask); page.wait_for_timeout(1200)
    return None if page.evaluate(seen) else 'Command K does not find a corporate team'


@guard('desktop')
def delete_key_works_like_escape(page):
    """Ethan, Dec 18 2026: in full screen on a Mac, Safari and Chrome take Escape to leave full screen and the page never hears it,
    so pressing Escape "just shrinks the window". Delete is a second Escape: it closes All Products, then shrinks a product page
    back to Fast Pitch's home screen, then shrinks the app into the Dashboard. Delete inside a text field still deletes text.
    Dec 18: on the home screen it did nothing on a Mac: Safari has no TouchEvent and the pinch code returned before defining the
    shrink it uses, so this runs as a Mac does (no TouchEvent)."""
    page.add_init_script("try { delete window.TouchEvent; window.TouchEvent = undefined; } catch (e) {}")
    page.goto(sweep.BASE + 'pitch/index.html?art#go=dbcp'); page.wait_for_timeout(5000)
    W = "() => window.__fpWhere ? window.__fpWhere() : ''"
    if page.evaluate(W) == 'Home': return 'Fast Pitch did not open Doorbell Camera Pro'
    page.evaluate("() => document.getElementById('prodBtn').click()"); page.wait_for_timeout(700)
    if not page.evaluate("() => !!document.querySelector('#psheet.on')"): return 'All Products did not open'
    page.keyboard.press('Backspace'); page.wait_for_timeout(700)
    if page.evaluate("() => !!document.querySelector('#psheet.on')"): return 'Delete did not close the All Products card'
    if page.evaluate(W) == 'Home': return 'Delete with All Products open left the product page too'
    page.evaluate("""() => { const i = document.createElement('input'); i.id = 'shpDelT'; i.value = 'abc';
      i.style.cssText = 'position:fixed;left:0;top:0;z-index:99999'; document.body.appendChild(i); i.focus(); }""")
    page.keyboard.press('Backspace'); page.wait_for_timeout(500)
    v = page.evaluate("() => document.getElementById('shpDelT').value")
    page.evaluate("() => { const i = document.getElementById('shpDelT'); i.blur(); i.remove(); }")
    if v != 'ab': return 'Delete in a text field did not delete a letter (it reads %r)' % v
    if page.evaluate(W) == 'Home': return 'Delete in a text field left the product page'
    page.keyboard.press('Backspace')
    try: page.wait_for_function("() => window.__fpWhere && __fpWhere() === 'Home'", timeout=8000)
    except Exception: pass
    if page.evaluate(W) != 'Home': return 'Delete on a product page did not go back to the home screen (on %s)' % page.evaluate(W)
    page.wait_for_timeout(1500)
    page.keyboard.press('Backspace')
    try: page.wait_for_url('**/index.html?pick*', timeout=15000)
    except Exception: return 'Delete on Fast Pitch home did not go on to the Dashboard'
    return None


@guard('ipad ipad-portrait duo')
def recruit_menu_jump_lands_on_the_section(page):
    """2026-12-12: with the side bar hidden, picking an Opportunity section from Fast Recruit's menu landed part-way into the
    next one (Preseason Projections showed its table under the header, Averages' headline below). The menu brings the bar out
    and it goes away again while the page glides, so the page is re-sized mid-glide and the glide's old pixel target was a
    third of a screen off. With the bar hidden and shown, a jump down and a jump back up must each land with the picked
    section's top at the top of the screen."""
    for rail in ('off', 'on'):
        page.evaluate("r => localStorage.setItem('shpc_rail', r)", rail)
        page.goto(sweep.BASE + 'recruit/index.html?art#opportunity'); page.wait_for_timeout(4500)
        for name, sid in (('Commission Calculator', 'pay-scales'), ('Preseason Projections', 'preseason-projections')):
            page.evaluate("() => document.querySelector('.shpn-rmn').click()"); page.wait_for_timeout(900)
            ok = page.evaluate("nm => { const b = [...document.querySelectorAll('.dw-s')].find(x => x.textContent.trim() === nm); if (!b) return false; b.click(); return true; }", name)
            if not ok: return 'the menu has no ' + name + ' row'
            r = page.evaluate("""async (sid) => { const s = document.getElementById('sec-' + sid); if (!s) return 'section ' + sid + ' not found';
              let e = s.parentElement; while (e && !(e.scrollHeight > e.clientHeight + 10 && getComputedStyle(e).overflowY !== 'visible')) e = e.parentElement;
              if (!e) return 'no scroller'; let y = -1, still = 0;
              for (let i = 0; i < 160 && still < 8; i++) { await new Promise(r => setTimeout(r, 100)); if (Math.abs(e.scrollTop - y) < 0.5) still++; else { still = 0; y = e.scrollTop; } }
              const k = e.getBoundingClientRect().height / (e.offsetHeight || 1);
              return Math.round((s.getBoundingClientRect().top - e.getBoundingClientRect().top) / k); }""", sid)
            if isinstance(r, str): return r
            if abs(r) > 12: return '%s landed %dpx off its top (side bar %s)' % (name, r, 'shown' if rail == 'on' else 'hidden')
    return None


@guard('ipad duo')
def side_bar_list_shows_half_of_the_next_button(page):
    """2026-12-18: with more page buttons on the side bar than fit, the scrolling list showed only whole buttons, so the next one sat
    hidden below it and the fade at its end had nothing to fade: nothing said there was more. Ethan asked for the next button to show
    half way out of the list, fading out, above More. With every page on the bar, the list must be on and the first button below
    its visible end must show 35-65% of itself; at the end of the list the last button shows whole and nothing peeks below."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(800)
    page.evaluate("""() => { localStorage.setItem('shpc_rail', 'on');
      localStorage.setItem('shpc_order', JSON.stringify({ rail: ['pitch', 'recruit', 'pulse', 'book', 'con', 'cal', 'forum', 'doors'], railoff: [] })); }""")
    page.goto(sweep.BASE + 'pitch/index.html?art'); page.wait_for_timeout(3500)
    duo_menu_bar(page)
    r = page.evaluate("""() => { const sc = document.querySelector('.shpn-rail .shpn-rscr');
      if (!sc || !document.documentElement.classList.contains('shpn-rlist')) return 'skip';
      const peek = () => { const b = sc.getBoundingClientRect().bottom, it = [...sc.children].filter(e => e.getBoundingClientRect().height > 0);
        const n = it.find(e => e.getBoundingClientRect().bottom > b + 1); if (!n) return null; const q = n.getBoundingClientRect();
        return { k: n.getAttribute('data-ra'), f: (b - q.top) / q.height }; };
      sc.scrollTop = 0; const a = peek(); sc.scrollTop = sc.scrollHeight; const z = peek(); sc.scrollTop = 0; return [a, z]; }""")
    if r == 'skip': return 'every page on the bar did not turn on the scrolling list (the check could not run)'
    a, z = r
    if not a: return 'the side bar list shows no button peeking out below it, though more are below'
    if not (0.35 <= a['f'] <= 0.65): return 'the button below the side bar list (%s) shows %d%% of itself, not about half' % (a['k'], round(a['f'] * 100))
    if z: return 'at the end of the side bar list a button (%s) is still cut off below it' % z['k']
    return None


def duo_menu_bar(page):
    """The open Duo has no resting side bar (Ethan 2026-12-30): there it comes out with the menu, so open the menu first. False on anything else."""
    if not page.evaluate("() => document.documentElement.classList.contains('shp-duo-in')"): return False
    if not page.evaluate("() => { const r = document.querySelector('.shpn-rail'); return !!r && r.getBoundingClientRect().right > 10; }"):
        page.evaluate("() => document.querySelector('body > .shpn-rtg:not(.shpn-rbk)').click()"); page.wait_for_timeout(1000)
    return True


@guard('ipad ipad-portrait duo')
def settings_and_menus_open_beside_the_side_bar(page):
    """2026-12-11: Settings opened from the side bar's photo sat partly under the bar on the Dashboard (the menu 8px under it, the
    Settings sheet's left edge cut off), and with the bar hidden (menu, then photo) the Dashboard's menu jumped to the top right
    corner. Fast Recruit's header menus (Why Vivint / Experience / Opportunity) opened under the bar or under the opened iPhone
    Duo's sideways clock / battery column. With the bar shown and hidden, the Dashboard menu must open 10px right of the bar, the
    same as in Fast Recruit, its Settings sheet must start right of the bar, and every Fast Recruit header menu stays between the
    bar and the right edge (left of that column on the Duo)."""
    w, h = page.viewport_size['width'], page.viewport_size['height']; duo = h < 700 and w > h
    def go(url, ms):   # (the Duo as iOS shows it: 951 wide, 84 of them the clock's column)
        if duo: duo_out(page, url)
        else: page.goto(sweep.BASE + url); page.wait_for_timeout(ms)
    for rail in ('on', 'off'):
        page.evaluate("r => localStorage.setItem('shpc_rail', r)", rail)
        tag = ' (side bar ' + ('shown' if rail == 'on' else 'hidden') + ')'
        pos = {}
        for app in ('index.html?pick&art', 'recruit/index.html?art'):
            go(app, 3500)
            if not duo_menu_bar(page) and rail == 'off': page.evaluate("() => document.querySelector('.shpn-rmn').click()"); page.wait_for_timeout(700)
            page.evaluate("() => document.querySelector('.shpn-rail .shpn-rme').click()"); page.wait_for_timeout(1600)
            page.evaluate("""async () => { const L = () => { const e = document.querySelector('.shpn-emb.on'), m = (e ? e.contentDocument : document).querySelector('.gmenu.on'); return m ? m.getBoundingClientRect().left : -1; };
              for (let i = 0, y = L(), n = 0; i < 20 && n < 3; i++) { await new Promise(r => setTimeout(r, 200)); const z = L(); n = z >= 0 && z === y ? n + 1 : 0; y = z; } }""")   # (at rest: a busy computer still draws the last of its opening move)
            r = page.evaluate("""() => { const e = document.querySelector('.shpn-emb.on'), d = e ? e.contentDocument : document, m = d && d.querySelector('.gmenu.on');
              const rl = document.querySelector('.shpn-rail'); if (!m || !rl) return 'Settings did not open';
              const ox = e ? e.getBoundingClientRect().left : 0, q = m.getBoundingClientRect(), rr = rl.getBoundingClientRect().right;
              if (rr < 10) return 'the side bar went away while Settings was open';
              return [Math.round(q.left + ox - rr), Math.round(q.bottom)]; }""")
            if isinstance(r, str): return app.split('?')[0] + ': ' + r + tag
            pos[app] = r
        a, b = pos.values()
        if a[0] != 10 or b[0] != 10: return 'Settings menu is %dpx (Dashboard) / %dpx (Fast Recruit) from the bar, not 10%s' % (a[0], b[0], tag)
        go('index.html?pick&art', 3500)
        if not duo_menu_bar(page) and rail == 'off': page.evaluate("() => document.querySelector('.shpn-rmn').click()"); page.wait_for_timeout(700)
        page.evaluate("() => document.querySelector('.shpn-rail .shpn-rme').click()"); page.wait_for_timeout(900)
        page.evaluate("() => document.querySelector('.gmenu [data-m=settings]').click()"); page.wait_for_timeout(1200)
        r = page.evaluate("""() => { const s = document.querySelector('.sheet.on'); if (!s) return 'the Settings sheet did not open';
          const p = [...s.children].find(x => x.getBoundingClientRect().width > 200 && !x.classList.contains('scrim')), rr = document.querySelector('.shpn-rail').getBoundingClientRect().right;
          return p && p.getBoundingClientRect().left < rr + 4 ? 'the Settings sheet starts under the side bar' : null; }""")
        if r: return 'Dashboard: ' + r + tag
        go('recruit/index.html?art#why-vivint', 4000)
        r = page.evaluate("""async (duo) => { const hs = [...document.querySelectorAll('.layer .board p.hot')].filter(p => p.querySelector('.hchev') && p.getBoundingClientRect().width > 0);
          if (hs.length < 3) return 'header menus not found'; const out = [];
          for (const el of hs) { el.querySelector('.hchev').click(); await new Promise(r => setTimeout(r, 700));
            const m = document.querySelector('.pmenu.on'); if (!m) continue; const q = m.getBoundingClientRect(), rl = document.querySelector('.shpn-rail'), rr = rl ? rl.getBoundingClientRect().right : 0;
            const nm = el.textContent.trim();
            if (q.left < rr + 4) out.push(nm + ' menu runs under the side bar'); if (q.right > innerWidth - 4) out.push(nm + ' menu runs off the right edge');
            if (duo && q.right > innerWidth - 84) out.push(nm + ' menu sits under the clock / battery column'); if (q.bottom > innerHeight) out.push(nm + ' menu runs off the bottom');
            document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await new Promise(r => setTimeout(r, 400)); }
          return out.join('; ') || null; }""", duo)
        if r: return 'Fast Recruit: ' + r + tag
    return None


@guard('ipad ipad-portrait iphone iphone-landscape')
def pitch_packages_light_rows_have_room_for_the_words(page):
    """2026-12-30: Packages in Light: the white rows ended exactly where the prices end, so the words touched the edge. The white reaches at least 10 pt past
    every word, inside the screen."""
    page.evaluate("() => localStorage.setItem('shpc_theme', 'light')"); page.goto('about:blank'); pitch(page, 'packages', 4500)
    m = page.evaluate("""() => { const R = [...document.querySelectorAll('.pk2-r')].filter(e => e.offsetHeight); if (R.length < 4) return 'only ' + R.length + ' packages';
      for (const e of R) { const q = e.getBoundingClientRect(), k = q.width / e.offsetWidth, b = getComputedStyle(e, '::before'), on = b.content !== 'none' && b.position === 'absolute' && b.backgroundColor === 'rgb(255, 255, 255)';
        const right = q.right - (on ? parseFloat(b.right) * k : 0); if (!on && getComputedStyle(e).backgroundColor !== 'rgb(255, 255, 255)') return 'a row is not white'; if (right > innerWidth) return 'a row runs off the screen';
        const w = document.createTreeWalker(e, 4), g = document.createRange(); let x; while ((x = w.nextNode())) { if (!x.data.trim()) continue; g.selectNodeContents(x); const r = g.getBoundingClientRect(); if (r.width && r.right > right - 10) return '"' + x.data.trim() + '" ends ' + Math.round(right - r.right) + ' pt from the edge of its white row'; } } return null; }""")
    page.evaluate("() => localStorage.removeItem('shpc_theme')"); return m


@guard('ipad')
def pitch_all_products_button_is_whole_on_the_13_inch_ipad(page):
    """2026-12-30: on the 13-inch iPad the pages that keep their 4:3 stage (Packages and 25 more) end 28 pt above the screen's edge, and the
    stage's edge cut the bottom off the All Products button, whose row is lowered onto the side bar's menu button line."""
    for w, h in ((1366, 1024), (1376, 1032)):
        page.set_viewport_size({'width': w, 'height': h}); page.goto('about:blank'); pitch(page, 'packages', 4000)
        r = page.evaluate("""() => { const s = document.getElementById('stage'), c = getComputedStyle(s), b = document.getElementById('prodBtn').getBoundingClientRect(), q = s.getBoundingClientRect(), k = q.height / s.offsetHeight;
          const m = /inset\\(([^)]*)\\)/.exec(c.clipPath), v = m && m[1].split(' ').map(parseFloat), d = v ? (v.length > 2 ? v[2] : v[0]) : 0;
          return [b.bottom, c.overflowY === 'visible' && !v ? innerHeight : (c.overflowY === 'visible' ? q.bottom - d * k : Math.min(q.bottom, q.bottom - d * k)), b.height]; }""")
        if not r[2]: return f'{w} x {h}: no All Products button on Packages'
        if r[0] > r[1] + .5 or r[0] > h: return f'{w} x {h}: Packages cuts {r[0] - min(r[1], h):.0f} pt off the bottom of the All Products button'


@guard('ipad')
def pitch_full_width_photos_have_no_dark_line_at_the_sides(page):
    """2026-12-30: letting the 13-inch iPad's bottom row show meant cutting the stage with a clip-path, and on the 11-inch iPad, whose stage ends on a fraction of
    a point (1179.83 of 1180), that cut drew a half-dark line down both sides of every full-width photo. A white sheet over the stage must be white to the edge."""
    import cv2, numpy as np
    for w, h in ((1180, 820), (1194, 834), (1366, 1024)):
        page.set_viewport_size({'width': w, 'height': h}); page.goto('about:blank'); pitch(page, 'install', 3000)
        x = page.evaluate("""() => { const s = document.getElementById('stage'), d = document.createElement('div'); d.id = 'gdWhite';
          d.style.cssText = 'position:absolute;inset:-6px;background:#fff;z-index:2147483647'; s.appendChild(d); const r = s.getBoundingClientRect(); return [r.left, r.right, r.top + r.height / 2]; }""")
        page.wait_for_timeout(400); im = cv2.imdecode(np.frombuffer(page.screenshot(), np.uint8), 1).astype(int); k = im.shape[1] / w
        row = im[int(x[2] * k)].min(axis=1); a, b = round(x[0] * k), min(round(x[1] * k), im.shape[1]) - 1
        if row[(a + b) // 2] < 250: return f'{w} x {h}: the white test sheet did not show'
        for side, c in (('left', a), ('right', b)):
            if row[c] < 250: return f'{w} x {h}: a darker line down the {side} edge of the page (brightness {row[c]} of 255)'


@guard('iphone')
def recruit_faqs_label_is_clear_of_the_list_button(page):
    """2026-12-30: in the iPhone's Home Screen app the header and its round list button start below the clock (59 pt), but FAQs did not move down with them, so
    the button covered the small FAQS label. WebKit can't fake env(), so the pages are served with an iPhone's margins in place of it."""
    V = {}
    page.route(re.compile(r'(\.html(\?[^/]*)?|nav/shpnav\.(css|js)(\?.*)?)$'), lambda route: (lambda r: route.fulfill(response=r, body=re.sub(
        r'env\(safe-area-inset-(top|right|bottom|left)\s*(,[^()]*(\([^()]*\))?)?\)', lambda m: f'{V.get(m[1], 0)}px', r.text())))(route.fetch()))
    for w, h, top in ((393, 852, 59), (440, 956, 62), (375, 667, 20), (390, 844, 0)):
        V.update(top=top, bottom=34 if top > 20 else 0); page.set_viewport_size({'width': w, 'height': h})
        page.goto('about:blank'); page.goto(sweep.BASE + 'recruit/index.html?art#faqs', timeout=60000); page.wait_for_timeout(4500)
        page.evaluate("() => { document.querySelectorAll('.stk-sc').forEach(e => { e.scrollTop = 0; }); }"); page.wait_for_timeout(300)   # (a window that changed size keeps its place in the page)
        r = page.evaluate("""() => { const b = document.querySelector('#phdr .ph-sec').getBoundingClientRect(), t = [...document.querySelectorAll('#sec-faqs div')].find(e => !e.children.length && e.textContent.trim().toUpperCase() === 'FAQS');
          return t ? [b.bottom, t.getBoundingClientRect().top] : null; }""")
        if not r: return f'{w} x {h}: no FAQS label'
        if r[1] < r[0] + 6: return f'{w} x {h}, {top} pt for the clock: the FAQS label starts at {r[1]:.0f}, the list button ends at {r[0]:.0f}'


@guard('ipad ipad-portrait iphone duo')
def highlights_headlines_same_spot_and_clear(page):
    """2026-12-11: on iPad portrait the Smart Thermostat's picture covered its Highlights headline and subtitle, and the headline sat
    lower than on the camera pages. Every product's Highlights headline starts at the same height and left edge (within 6px), and no
    Thermostat picture covers its headline or subtitle."""
    spots = {}; pitch(page, 'home', 3000)
    for where, lst in (('ocp', '#ocmList'), ('dbcp', '#dbmList'), ('icp', '#icmList'), ('therm', '#thfL')):
        page.evaluate("w => { location.hash = '#go=' + w + '/feat'; }", where); page.wait_for_timeout(4000)
        r = page.evaluate(r"""async l => { const L = document.querySelector(l); if (!L) return 'no tiles'; const s = L.closest('.otab,.psec');
          for (let i = 0, y = null; i < 20; i++) { const n = s.getBoundingClientRect().top; if (n === y) break; y = n; await new Promise(r => setTimeout(r, 300)); }   /* the page has stopped scrolling */
          const t = e => { const g = document.createRange(); g.selectNodeContents(e); const b = g.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
          const h = s.querySelector('.dbm-h,h2'); if (!h) return 'no headline'; const o = { h: t(h) };
          const sub = s.querySelector('#thfS'); if (sub) { o.s = t(sub); const m = s.querySelector('#thfM>.on'); if (m) { const q = m.getBoundingClientRect(); o.m = [q.left, q.top, q.right, q.bottom]; } }
          return o; }""", lst)
        if isinstance(r, str): return where + ': ' + r
        spots[where] = r
    out = []; h0 = spots['ocp']['h']
    for k, r in spots.items():
        if abs(r['h'][1] - h0[1]) > 6 or abs(r['h'][0] - h0[0]) > 8: out.append(f"{k} headline at {round(r['h'][0])},{round(r['h'][1])} (Outdoor Camera's at {round(h0[0])},{round(h0[1])})")
    t = spots['therm']
    if 'm' in t:
        for nm in ('h', 's'):
            a, m = t[nm], t['m']
            if a[0] < m[2] and m[0] < a[2] and a[1] < m[3] and m[1] < a[3]: out.append('the Thermostat picture covers its ' + ('headline' if nm == 'h' else 'subtitle'))
    return '; '.join(out) or None


@guard('ipad ipad-portrait iphone duo')
def highlights_tiles_never_move(page):
    """2026-12-11: on some products the Highlights tiles moved down when a headline or subtitle wrapped to an extra line (Ethan's
    screen recording). The tiles start at the same spot for every highlight of every product, and no headline reaches into them."""
    pitch(page, 'home', 3000); tops = {}; out = []
    for where, lst in (('ocp', '#ocmList'), ('dbcp', '#dbmList'), ('icp', '#icmList'), ('therm', '#thfL')):
        page.evaluate("w => { window.__hlt = null; location.hash = '#go=' + w + '/feat'; }", where); page.wait_for_timeout(1500)
        # 2026-12-12: the first product opened takes ~3 s to slide in (longer on a busy machine), so the fixed 4 s wait sometimes
        # measured it mid-slide ("tiles start at different heights" on the Duo). Wait until the tiles sit still on screen for 1 s,
        # then measure exactly as strictly as before.
        try: page.wait_for_function(r"""l => { const L = document.querySelector(l); if (!L) return false; const t = L.getBoundingClientRect().top, n = performance.now();
            if (t < 0 || t >= innerHeight) { window.__hlt = null; return false; }
            if (!window.__hlt || Math.abs(window.__hlt.t - t) > 0.5) { window.__hlt = { t, n }; return false; } return n - window.__hlt.n > 1000; }""", arg=lst, polling=100, timeout=20000)
        except Exception: pass
        r = page.evaluate(r"""async l => { const L = document.querySelector(l); if (!L) return 'no tiles'; const s = L.closest('.otab,.psec'), seen = new Set();
          for (const b of [...L.querySelectorAll('button')]) { b.click(); await new Promise(r => setTimeout(r, 450));
            const h = s.querySelector('#thfS') || s.querySelector('.dbm-h,h2'), g = document.createRange(); g.selectNodeContents(h);
            const hb = g.getBoundingClientRect().bottom, t = L.getBoundingClientRect().top;
            if (hb > t + 1) return b.textContent.trim() + ': the headline reaches into the tiles'; seen.add(Math.round(t)); }
          return [...seen]; }""", lst)
        if isinstance(r, str): out.append(where + ' ' + r); continue
        if max(r) - min(r) > 2: out.append(f'{where} tiles move between highlights ({min(r)} to {max(r)})')
        tops[where] = r[0]
    if tops and max(tops.values()) - min(tops.values()) > 2: out.append('the tiles start at different heights on different products: ' + ', '.join(f'{k} {v}' for k, v in tops.items()))
    return '; '.join(out) or None


@guard('ipad ipad-portrait iphone')
def highlights_enlarge_only_on_video_phones(page):
    """2026-12-11: the enlarge button sat on the Thermostat's still phone picture, half off the phone's screen. It shows only on phones
    that play a video, sits inside the phone, and a tap outside the enlarged phone shrinks it back."""
    pitch(page, 'therm/feat', 4000)
    n = page.evaluate("() => [...document.querySelectorAll('#thfM .hlz')].filter(b => b.offsetWidth && getComputedStyle(b).display !== 'none').length")
    if n: return 'the Thermostat still pictures show an enlarge button'
    pitch(page, 'ocp/feat', 4000)
    r = page.evaluate(r"""async () => { const ph = document.querySelector('#ocmPhone'), b = ph && ph.querySelector('.hlz'); if (!b) return 'no enlarge button on the Outdoor Camera phone';
      const v = ph.querySelector('video'), p = (v || ph).getBoundingClientRect(), q = b.getBoundingClientRect();
      if (q.left < p.left || q.right > p.right || q.top < p.top || q.bottom > p.bottom) return 'the enlarge button is not inside the phone screen';
      b.click(); await new Promise(r => setTimeout(r, 900)); if (!window.__hlz.state()) return 'the enlarge button did not enlarge';
      const R = ph.getBoundingClientRect(); const x = Math.max(4, R.left - 20) < R.left ? Math.max(4, R.left - 20) : 4, y = innerHeight - 140;
      const e = document.elementFromPoint(x, y); if (e) e.click(); await new Promise(r => setTimeout(r, 900));
      return window.__hlz.state() ? 'a tap outside the enlarged phone did not shrink it' : null; }""")
    return r


@guard('ipad ipad-portrait iphone')
def highlights_enlarged_next_steps_without_error(page):
    """Crash 51/52/56/64 (Dec 12 2026): with an Outdoor Camera Highlights phone enlarged, the next / back arrows clicked the next tile,
    the page took that click for a tap outside and shrank the phone, then threw "null is not an object (evaluating 'cur.el')".
    The arrows must move to another highlight, keep the phone enlarged and raise no script error."""
    errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    pitch(page, 'ocp/feat', 4000)
    r = page.evaluate(r"""async () => { const ph = document.querySelector('#ocmPhone'), b = ph && ph.querySelector('.hlz'); if (!b) return 'no enlarge button on the Outdoor Camera phone';
      b.click(); await new Promise(r => setTimeout(r, 900)); const s0 = window.__hlz.state(); if (!s0) return 'the enlarge button did not enlarge';
      const nx = document.querySelector('[data-hlstep="1"]'); if (!nx) return 'no next arrow on the enlarged phone';
      nx.click(); await new Promise(r => setTimeout(r, 900)); const s1 = window.__hlz.state();
      if (!s1) return 'the next arrow shrank the phone instead of moving on';
      return s1.name === s0.name ? 'the next arrow did not move to another highlight (' + s0.name + ')' : null; }""")
    if errs: return 'the next arrow threw: ' + errs[0]
    return r


@guard('ipad')
def preview_products_use_their_own_reflections(page):
    """2026-12-11: reps saw black spots and missing parts on PreView's products. The products' glossy materials pointed at the 3D
    Home's environment and room probes, textures that belong to the house's renderer (another WebGL context) and read as empty in
    PreView's own renderer. Every product material must reflect a texture the house does not use."""
    pitch(page, '3d', 9000)
    fr = next((f for f in page.frames if '/assets/tour/' in f.url), None)
    if not fr: return 'the 3D Home did not load'
    fr.evaluate("() => window.postMessage({ fpTourCtl: 'pv', on: true, k: 'ocp' }, '*')")
    fr.wait_for_function("() => window.__tour && window.__tour.pv && window.__tour.pv.state.P.model", timeout=40000)
    page.wait_for_timeout(1500)
    r = fr.evaluate("""() => { const T = window.__tour, house = new Set(), bad = [], m0 = T.pv.model; let n = 0;
      if (T.scene.environment) house.add(T.scene.environment);
      T.scene.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (m && m.envMap) house.add(m.envMap); });
      if (!m0) return 'no model';
      m0.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (m && m.isMeshStandardMaterial) { n++; if (!m.envMap || house.has(m.envMap)) bad.push(m.name || m.type); } });
      return bad.length ? bad.length + ' of ' + n + ' materials' : ''; }""")
    if r == 'no model': return 'PreView showed no product'
    return f'PreView product parts still use the 3D Home reflections ({r})' if r else None


@guard('ipad ipad-portrait iphone')
def highlights_photos_keep_their_size_beside_the_phone(page):
    """2026-12-12: on iPad upright and iPhones the Highlights product photos were placed and sized on their own, so they no longer
    matched the iPad on its side, and the headlines kept a black area free of photos. Every screen must show each photo at the same
    size and height next to the phone as the iPad on its side (photo width and top in phone widths), and nothing solid behind the
    headline."""
    want = [('ocp/feat', '#ocmList', 3, '#ocmPhone', '#ocmCard', 1.1727, -0.4913), ('icp/feat', '#icmList', 0, '#icmPhone', '#icmCard', 0.5315, -0.5485)]
    for go, lst, i, ph, card, w0, y0 in want:
        pitch(page, go, 4000)
        page.evaluate("([l, i]) => document.querySelectorAll(l + ' button')[i].click()", [lst, i])
        page.wait_for_timeout(2200)
        r = page.evaluate(r"""([ph, card]) => { const P = document.querySelector(ph).getBoundingClientRect(), im = document.querySelector(card + '>img.on'); if (!im || !P.width) return null;
          const r = im.getBoundingClientRect(), k = r.width / im.offsetWidth, cs = getComputedStyle(im), nw = im.naturalWidth, nh = im.naturalHeight;
          const pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0, pt = parseFloat(cs.paddingTop) || 0, pb = parseFloat(cs.paddingBottom) || 0, iw = im.offsetWidth - pl - pr, ih = im.offsetHeight - pt - pb;
          const sc = cs.objectFit === 'contain' ? Math.min(iw / nw, ih / nh) : 0, cw = sc ? nw * sc : iw, ch = sc ? nh * sc : ih;
          const py = (v => { const a = v.split(' ')[1] || '50%'; return a.indexOf('%') > 0 ? parseFloat(a) / 100 : a === 'top' ? 0 : a === 'bottom' ? 1 : .5; })(cs.objectPosition);
          const H = document.querySelector('.page.on .dbm-h'), hb = H ? [getComputedStyle(H).backgroundColor, getComputedStyle(H.parentElement).backgroundColor, getComputedStyle(H, '::before').backgroundColor] : [];
          return { w: cw * k / P.width, y: (r.top + (pt + (ih - ch) * py) * k - P.top) / P.width, solid: hb.filter(c => c && c !== 'transparent' && !/rgba\(.*, 0\)$/.test(c)) }; }""", [ph, card])
        if not r: return f'{go}: no photo or phone'
        if abs(r['w'] / w0 - 1) > .06: return f'{go} item {i}: photo is {r["w"]:.2f} phone widths wide, the iPad on its side has {w0:.2f}'
        if abs(r['y'] - y0) > .06: return f'{go} item {i}: photo top is {r["y"]:.2f} phone widths from the phone top, the iPad on its side has {y0:.2f}'
        if r['solid']: return f'{go}: something solid behind the headline ({r["solid"][0]})'
    return None


@guard('ipad ipad-portrait desktop desktop-big duo duo-up')
def hardware_product_sits_mid_screen(page):
    """2026-12-29: on Hardware the product stands in the middle of the screen, labels around it. The Outdoor Camera with + Spotlight Pro sat 40 px
    to the right (switching never centered it again), and on upright iPads every product sat right of the middle by half the section menu.
    The same evening: every product sat too high (Doorbell Camera, Smart Lock), 5 to 60 px. Now every one of them, across and up and down (a phone
    and product together count as one; upright the words stand under the product, so only across), and no label on the switch or the section menu.
    Then: switching to Specs moved it up by 5 to 70 px (now the same height on both tabs; upright each tab keeps its own), and on a Mac (1440 wide)
    Hardware was drawn at half size, its words 6 to 8 px (the space behind the side bar counted as open to the pane beside it)."""
    J = """() => { const s = document.querySelector('.page.on .lpage>[data-t=specs]'), p = s.querySelector('.strip').children[0], b = s.parentElement.getBoundingClientRect(), up = document.documentElement.matches('.pp,.ipp');
      const v = im => { const r = im.getBoundingClientRect(), q = Math.min(r.width / im.naturalWidth, r.height / im.naturalHeight), o = getComputedStyle(im).objectPosition.split(' ').map(x => parseFloat(x) / 100), w = im.naturalWidth * q, h = im.naturalHeight * q, l = r.left + (r.width - w) * o[0], t = r.top + (r.height - h) * o[1]; return { left: l, top: t, right: l + w, bottom: t + h }; };
      const W = e => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); }, I = [...p.querySelectorAll(':scope>.fsp-im')]; if (!I.length || I.some(i => !i.naturalWidth)) return 'the picture did not load';
      const r = I.map(v), dx = Math.round((Math.min(...r.map(a => a.left)) + Math.max(...r.map(a => a.right)) - b.left - b.right) / 2), dy = Math.round((Math.min(...r.map(a => a.top)) + Math.max(...r.map(a => a.bottom)) - b.top - b.bottom) / 2);
      const list = [...p.querySelectorAll(':scope>.fsp-lst')].some(e => e.offsetWidth);   /* (the Outdoor Camera on a sideways Duo: its labels are a list beside it) */
      if (!list && Math.abs(dx) > 3) return `the product is ${Math.abs(dx)} px too far ${dx < 0 ? 'left' : 'right'}`; if (!up && Math.abs(dy) > 3) return `the product is ${Math.abs(dy)} px too ${dy < 0 ? 'high' : 'low'}`;
      const sp = [...s.querySelector('.strip').children[1].querySelectorAll(':scope>.fsp-im')].map(v); if (!up && sp.length) { const c = (Math.min(...sp.map(a => a.top)) + Math.max(...sp.map(a => a.bottom)) - Math.min(...r.map(a => a.top)) - Math.max(...r.map(a => a.bottom))) / 2; if (Math.abs(c) > 3) return `it moves ${Math.round(Math.abs(c))} px ${c < 0 ? 'up' : 'down'} when switching to Specs`; }
      const co = p.querySelector(':scope>.fsp-co'); if (co && document.documentElement.classList.contains('shpn-desk')) { const z = Math.max(...[co, ...co.querySelectorAll('*')].map(e => parseFloat(getComputedStyle(e).fontSize))) * co.getBoundingClientRect().width / co.offsetWidth; if (z < 11) return `its words are only ${z.toFixed(1)} px on a Mac`; }
      const m = document.querySelector('#barRight.pnav'), on = [['the switch', s.querySelector(':scope>.fsp')], ['the section menu', m]].filter(x => x[1] && x[1].offsetWidth);
      for (const e of p.querySelectorAll(':scope>.fsp-co')) { const a = W(e); if (a.width < 2) continue; if (a.left < b.left - 1 || a.right > b.right + 1) return 'a label is cut off at the side'; for (const [n, x] of on) { const c = x.getBoundingClientRect(); if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) return `a label sits on ${n}`; } }
      return null; }"""
    out = []
    for k in 'ocp ocp1 dbcp therm icp lock window motion water smokeco glass fire pendant fob chime keypad plug garage'.split():
        page.goto('about:blank'); page.goto(sweep.BASE + f'pitch/index.html?art&sp3=0#go={k.replace("ocp1", "ocp")}/specs')
        page.wait_for_function("() => { const s = document.querySelector('.page.on .lpage>[data-t=specs]'); return s && s.dataset.vis === '1' && s.querySelector('.strip').children[0].__fit; }"); page.wait_for_timeout(450)
        if k == 'ocp1': page.evaluate("() => [...document.querySelectorAll(`.page.on [data-specspot='1']`)].find(e => e.offsetWidth).click()"); page.wait_for_timeout(1200)
        why = page.evaluate(J)
        if why: page.wait_for_timeout(1500); why = page.evaluate(J)   # (a busy Mac: once more after it has settled)
        if why: out.append(f'{k}{" with Spotlight" if k == "ocp1" else ""}: {why}'.replace('ocp1', 'ocp'))
    return '; '.join(out) or None


@guard('ipad ipad-portrait iphone duo desktop desktop-big')
def product_sections_reach_both_edges_while_scrolling(page):
    """2026-12-30 (Ethan, scrolling into and out of Specs: "leaves a bar on the left side. But I want the pages to be edge to edge when you scroll"): a section stood
    beside the section menu and its background stood there with it, so the last section showed down both sides. Each section's own colour now runs on to both edges
    of the page (a flat box-shadow, pitch/index.html), square, and the booth behind Specs (.sp3bg, sp3.js) reaches them too (the iPad mini showed black at both sides)."""
    J = r"""() => { const c = document.querySelector('.page.on .lpage'); if (!c) return 'no page'; const B = c.getBoundingClientRect(), out = [], b = c.parentNode.querySelector(':scope>.sp3bg');
      if (b) { const r = b.getBoundingClientRect(); if (r.left > B.left + 1 || r.right < B.right - 1) out.push('the wall behind Specs stops ' + Math.round(Math.max(r.left - B.left, B.right - r.right)) + ' px short of the edge'); }
      const S = [...c.children].filter(e => e.matches('.otab,.psec') && e.offsetHeight && !e.matches('[data-t=hero],[data-t=specs],.fb')); if (S.length < 2) return S.length + ' sections found';
      for (const e of S) { const r = e.getBoundingClientRect(), s = getComputedStyle(e), k = r.width / e.offsetWidth; if (r.left <= B.left + 1 && r.right >= B.right - 1) continue;
        const sh = s.boxShadow.split(/,(?![^(]*\))/).map(x => ({ c: (/rgba?\([^)]*\)/.exec(x) || [''])[0], x: +(x.slice(x.indexOf(')') + 1).match(/-?[\d.]+(?=px)/g) || [0])[0] })).filter(x => x.c === s.backgroundColor);
        const l = Math.min(0, ...sh.map(x => x.x)) * k, q = Math.max(0, ...sh.map(x => x.x)) * k; if (r.left + l > B.left + 1 || r.right + q < B.right - 1) out.push(e.dataset.t + ' stops ' + Math.round(Math.max(r.left + l - B.left, B.right - r.right - q)) + ' px short of the edge'); else if (parseFloat(s.borderTopLeftRadius) > 0) out.push(e.dataset.t + ' has round corners'); }
      return out.join('; '); }"""
    for look, ks in (('dark', ('chime', 'dbcp', 'hub')), ('light', ('ocp', 'lock'))):
        page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art'); page.evaluate("v => { localStorage.setItem('shpc_theme', v); localStorage.setItem('shpc_rail', 'off'); }", look)
        for k in ks:
            page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art#go=' + k, timeout=60000); page.wait_for_function("() => document.querySelector('.page.on .lpage')", timeout=20000); page.wait_for_timeout(2200)
            bad = page.evaluate(J)
            if bad: return f'{k}, {look}: {bad}'


@guard('desktop desktop-big')
def specs_3d_stands_on_its_picture_on_a_computer(page):
    """2026-12-29: where the two tabs stand further apart (monitors, and now a Mac) the live 3D on Specs stood some 350 px right of its picture, on top of
    the table: sp3.js counted a step of 1376 px and not the wider one."""
    page.goto(sweep.BASE + 'pitch/index.html?art#go=dbcp/specs')
    page.wait_for_function("() => window.SP3 && SP3.live() && SP3.state()", timeout=20000); page.wait_for_timeout(600)
    page.evaluate("() => [...document.querySelectorAll('.page.on .lpage>[data-t=specs]>.fsp *')].filter(e => /^Specs$/.test(e.textContent.trim())).pop().click()")
    page.wait_for_function("() => (SP3.state() || {}).t === 1", timeout=8000); page.wait_for_timeout(700)
    return page.evaluate("""() => { const s = document.querySelector('.page.on .lpage>[data-t=specs]'), r = s.getBoundingClientRect(), i = s.querySelector('.strip').children[1].querySelector(':scope>.fsp-im').getBoundingClientRect();
      const d = Math.round(r.left + SP3.state().x * r.width / s.offsetWidth - (i.left + i.right) / 2); return Math.abs(d) < 40 ? null : `the 3D stands ${Math.abs(d)} px ${d < 0 ? 'left' : 'right'} of its picture`; }""")


@guard('ipad ipad-portrait iphone duo duo-up')
def home_free_tour_goes_anywhere_and_never_through_a_wall(page):
    """2026-12-29 (Ethan: "I want to be able to just go to any area of the house freely"): with no product open a pinch goes in where the fingers
    are, two fingers slide, a tap on the floor stands you there at eye level, a wall stops you, a product tap still opens it, and Back
    (on a phone the button, clear of everything else on the screen) returns to the whole home."""
    pitch(page, '3d', 9000)
    fr = next((f for f in page.frames if '/assets/tour/' in f.url), None)
    if not fr: return 'the 3D Home did not load'
    fr.wait_for_function("() => window.__warm && window.__tour && window.__tour.ROAM", timeout=90000); page.wait_for_timeout(2500)
    msg = fr.evaluate("""async () => { const T = window.__tour, R = T.ROAM, c = T.camera.position, cv = document.querySelector('canvas'), W = innerWidth, H = innerHeight, wait = ms => new Promise(r => setTimeout(r, ms));
      for (const k of ['setPointerCapture', 'releasePointerCapture']) { const o = Element.prototype[k]; cv[k] = function (i) { try { o.call(this, i); } catch (e) {} }; }
      const ev = (t, id, x, y) => cv.dispatchEvent(new PointerEvent(t, { pointerId: id, isPrimary: id === 51, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true }));
      const two = async (x, y, d, X, Y, D) => { ev('pointerdown', 51, x - d/2, y); ev('pointerdown', 52, x + d/2, y); for (let i = 1; i <= 16; i++) { const k = i/16, a = x + (X - x)*k, b = y + (Y - y)*k, e = d + (D - d)*k; ev('pointermove', 51, a - e/2, b); ev('pointermove', 52, a + e/2, b); await wait(16); } ev('pointerup', 51, X - D/2, Y); ev('pointerup', 52, X + D/2, Y); };
      const idle = async () => { for (let i = 0; i < 100 && (T.state.fly || T.state.walk); i++) await wait(100); await wait(150); };
      T.overview(true); await idle(); const back = document.querySelector('#back'); if (!back.hidden) return 'Back shows before anyone moved';
      const z0 = c.z; await two(W*.5, H*.5, 80, W*.5, H*.5, 200); await idle(); if (z0 - c.z < 6) return 'a pinch does not go toward the house'; if (back.hidden) return 'no way back after moving in';
      const V = T.THREE.Vector3; if (!R.land(new V(1.4, .15, -.9))) return 'could not stand in the great room'; await idle();
      if (!R.eye || Math.abs(c.y - 1.7) > .06) return 'a tap on the floor does not stand you at eye level (' + c.y.toFixed(2) + ')';
      for (let i = 0; i < 40; i++) { const a = i*2.4; R.shift(new V(Math.cos(a)*1.7, 0, Math.sin(a)*1.7)); if (R.hits(c.x, c.z, .05)) return 'walked into a wall or the furniture at ' + c.x.toFixed(2) + ', ' + c.z.toFixed(2); }
      if (Math.hypot(c.x, c.z - 6) > 26.5) return 'left the lot';
      const b = back.getBoundingClientRect(), dsp = getComputedStyle(back).display; if (dsp !== 'none') for (const e of document.querySelectorAll('button, #rail, .glass, h1')) { if (e === back || e.contains(back) || back.contains(e) || e.closest('#spots')) continue; const s = getComputedStyle(e), r = e.getBoundingClientRect(); if (!r.width || s.visibility === 'hidden' || +s.opacity < .05) continue;
        if (r.left < b.right - 1 && r.right > b.left + 1 && r.top < b.bottom - 1 && r.bottom > b.top + 1) return 'the whole home button covers ' + (e.id || e.className || e.textContent).slice(0, 40); }
      T.focus('hub'); if (!T.state.focus) return 'a product tap no longer opens it at once'; await idle(); T.overview(); await idle(); if (!back.hidden || R.eye) return 'Back did not return to the whole home'; return ''; }""")
    return msg or None


@guard('ipad ipad-portrait iphone duo duo-up duo-out')
def preview_products_open_upright_and_turn_freely(page):
    """2026-12-29 (Ethan: "on object, I notice on the Duo a lot of times the devices are sideways, and there's no good way for me to be able to
    rotate it"): the Key Fob and Water Sensor opened edge-on, a pinch tipped products by accident, and a finger whose lift was never reported
    turned every drag into a two finger one. Every product opens facing you, one finger turns it, a plain pinch does not tip it, double tap
    resets. In AR on a Duo that is held sideways but says its screen is not turned, the product still stands upright."""
    duo = sorted(page.viewport_size.values()) in ([604, 859], [466, 678])
    if duo: page.add_init_script("for (const [k, v] of [['width', 466], ['height', 678]]) Object.defineProperty(screen, k, { get: () => v });")      # (what a real Duo reports, open or closed)
    page.add_init_script("if (!window.DeviceOrientationEvent) window.DeviceOrientationEvent = class extends Event {};")      # (the test browser has no motion sensors)
    pitch(page, '3d', 9000)
    fr = next((f for f in page.frames if '/assets/tour/' in f.url), None)
    if not fr: return 'the 3D Home did not load'
    fr.evaluate("() => window.postMessage({ fpTourCtl: 'pv', on: true, k: 'hub' }, '*')")
    fr.wait_for_function("() => window.__tour && window.__tour.pv && window.__tour.pv.state.P.model", timeout=60000)
    return fr.evaluate("""() => { const pv = window.__tour.pv, cv = document.querySelector('#pvC'), off = () => { const l = pv.look; return Math.max(1 - l.face[2], 1 - l.up[1]); }; pv.setMode('obj');
      for (const b of document.querySelectorAll('#railIn .pi')) { const k = b.dataset.k; if (k === 'app') continue; pv.pick(k); if (off() > .03) return k + ' does not open upright and facing you'; }
      cv.setPointerCapture = () => {}; const W = innerWidth/2, H = innerHeight/2, ev = (t, id, x, y, pr) => cv.dispatchEvent(new PointerEvent(t, { pointerId:id, isPrimary:pr, clientX:x, clientY:y, bubbles:true }));
      const pinch = turn => { ev('pointerdown', 11, W - 60, H, true); ev('pointerdown', 12, W + 60, H, false);
        for (let i = 1; i <= 20; i++) { const a = turn*i/20, r = 60 + i*2; ev('pointermove', 11, W - r*Math.cos(a), H - r*Math.sin(a), true); ev('pointermove', 12, W + r*Math.cos(a), H + r*Math.sin(a), false); } ev('pointerup', 11, 0, 0, true); ev('pointerup', 12, 0, 0, false); };
      const twice = () => { for (let i = 0; i < 2; i++) { ev('pointerdown', 21, W, H, true); ev('pointerup', 21, W, H, true); } };
      twice(); pinch(.15); if (off() > .001) return 'a plain pinch tipped the product'; pinch(1); if (pv.look.up[0] < .4) return 'a clear two finger twist did not turn it clockwise with the fingers';
      twice(); if (off() > .001) return 'a double tap did not put it back upright';
      ev('pointerdown', 31, W, H, true); ev('pointerdown', 32, W, H, true); for (let i = 1; i <= 10; i++) ev('pointermove', 32, W + i*12, H, true); ev('pointerup', 32, W + 120, H, true);
      if (Math.abs(pv.look.face[0]) < .3) return 'one finger no longer turns the product after a lift that was never reported';
      if (screen.width === 466) { pv.setMode('ar');
        for (const [n, b, g] of [['upright', 90, 0], ['on its left side', 0, -90], ['on its right side', 0, 90], ['upright again', 90, 0]]) { for (let i = 0; i < 3; i++) dispatchEvent(Object.assign(new Event('deviceorientation'), { alpha:0, beta:b, gamma:g*.98 }));
          document.querySelector('#pvReset').click(); document.querySelector('#pvReset').click(); if (!pv.state.motion) return 'the made-up motion never arrived'; if (pv.look.up[1] < .9) return 'AR on the Duo held ' + n + ': the product is sideways'; } }
      return null; }""")


@guard('ipad ipad-portrait iphone duo')
def spotlight_joins_the_camera_in_one_move(page):
    """2026-12-29: adding or removing + Spotlight Pro in Specs switched to another product. Now the camera stays on screen, the view zooms out and the
    Spotlight joins it (iPhones and the Duo: the same with two pictures), and a second tap on the way turns it round from where it is."""
    phone = page.evaluate("() => /iPhone/.test(navigator.userAgent)"); pitch(page, 'ocp/specs', 2500)
    page.wait_for_function("() => window.SP3 && " + ("SP3.turn()" if phone else "SP3.state()"), timeout=15000); page.wait_for_timeout(500)
    tap = "n => [...document.querySelectorAll(`.page.on [data-specspot='${n}']`)].find(e => e.offsetWidth).click()"
    page.evaluate("""() => { window.__sj = []; const v = e => !!e && getComputedStyle(e).visibility === 'visible', t0 = performance.now(); (function f() { const m = SP3.mix && SP3.mix(), im = [...document.querySelectorAll('.page.on [data-t=specs] .strip .fsp-im')].some(i => +getComputedStyle(i).opacity > .9);
      __sj.push([m ? m.m : null, im || v(document.querySelector('.sp3')) || [...document.querySelectorAll('.sp3p')].some(i => +i.style.opacity > .9)]); if (performance.now() - t0 < 9000) requestAnimationFrame(f); })(); }""")
    done = "n => { const m = SP3.mix && SP3.mix(); return !!m && m.m === n && !m.pend && !m.flat; }"
    page.evaluate(tap, 1); page.wait_for_timeout(300)
    try: page.wait_for_function(done, arg=1, timeout=8000)
    except Exception: return 'the Spotlight never finished joining the camera'
    page.evaluate(tap, 0); page.wait_for_timeout(420); page.evaluate(tap, 1); page.wait_for_timeout(300)
    try: page.wait_for_function(done, arg=1, timeout=8000)
    except Exception: return 'a second tap on the way did not turn the move round'
    F = page.evaluate("() => __sj"); d = [f[0] for f in F if f[0] is not None]
    if not all(f[1] for f in F): return 'a moment with no product on screen while the Spotlight comes or goes'
    if sum(0.02 < m < .98 for m in d) < 12: return 'the Spotlight switches instead of joining in one move'
    if max(abs(a - b) for a, b in zip(d, d[1:])) > .25: return 'the move jumps'
    k = page.evaluate("() => document.querySelector('.page.on [data-t=specs] .strip').dataset.fs")
    return None if k == 'ocp1' else f'the page ended on {k}'


@guard('ipad ipad-portrait iphone duo')
def preview_object_product_stays_in_front_of_the_booth(page):
    """2026-12-12: in PreView > Object, pinching a product smaller pushed it back past the booth's foam wall and it disappeared
    behind it. The booth is now drawn as a flat background with the product always on top: pushed back to 4x its start distance
    (the pinch limit) and to 8x, the product must still change the pixels at its middle."""
    pitch(page, '3d', 9000)
    fr = next((f for f in page.frames if '/assets/tour/' in f.url), None)
    if not fr: return 'the 3D Home did not load'
    fr.evaluate("() => window.postMessage({ fpTourCtl: 'pv', on: true, k: 'hub' }, '*')")
    fr.wait_for_function("() => window.__tour && window.__tour.pv && window.__tour.pv.state.P.model", timeout=40000)
    fr.evaluate("() => window.__tour.pv.setMode('obj')")
    page.wait_for_timeout(1500)
    r = fr.evaluate("() => [1, 4, 8].map(m => window.__tour.pv.probe(m))")
    bad = [f'{m}x' for m, d in zip((1, 4, 8), r) if d < 6]
    return f'PreView Object: the product hides behind the booth when pushed back ({", ".join(bad)}; pixel change {r})' if bad else None


@guard('ipad')
def specs_copies_are_made_from_todays_models(page):
    """2026-12-30: Ethan's notes on the products were all from the Specs pages, which showed older copies than the 3D Home. Every product in
    Specs is a copy of its 3D Home model (bake.py), with ready-made pictures of that copy (turn.py): fails when either was not made again."""
    sys.path.insert(0, str(sweep.ROOT / 'tools/spec3d')); import made
    b = made.behind(sweep.ROOT); return f'{len(b)} behind, run tools/spec3d/bake.py and turn.py: ' + '; '.join(b[:6]) if b else None


@guard('ipad iphone')
def doorbell_close_up_finishes_like_a_studio_picture(page):
    """2026-12-30: standing still, the Doorbell's close-up in the 3D Home builds a finer picture and then draws nothing more. A finger must bring
    the live one back within moments, Deter must never be frozen in it, and leaving the product must give its memory back."""
    pitch(page, '3d', 3000); W = "document.querySelector('#tour3d iframe').contentWindow"
    page.wait_for_function(f"() => {{ const f = document.querySelector('#tour3d iframe'), w = f && f.contentWindow; return !!(w && w.__tour && w.__demo && w.document.querySelector('#loading.done')); }}", timeout=120000)
    HELD = f"() => {W}.__tour.SHOT.held"
    page.evaluate(f"() => {{ {W}.__tour.state.idleAt = 1e12; {W}.__tour.focus('dbcp'); }}")
    try: page.wait_for_function(HELD, timeout=60000)
    except Exception: return 'the close-up never finished: ' + str(page.evaluate(f"() => {{ const s = {W}.__tour.SHOT; return [s.on, s.n, s.mix]; }}"))
    n = page.evaluate(f"() => new Promise(r => {{ const i = {W}.__tour.renderer.info.render, a = i.frame; setTimeout(() => r(i.frame - a), 800); }})")
    if n: return f'the finished picture keeps drawing ({n} passes in 0.8 s)'
    page.evaluate(f"() => {{ const w = {W}; w.dispatchEvent(new w.PointerEvent('pointerdown')); }}"); page.wait_for_timeout(300)
    if page.evaluate(f"() => {W}.__tour.SHOT.mix") > 0: return 'a touch does not bring the live picture back'
    page.wait_for_function(HELD, timeout=60000)
    page.evaluate(f"() => {{ {W}.__demo.setDeter(['dbcp'], true); }}"); page.wait_for_timeout(1500)
    if page.evaluate(HELD) and page.evaluate(f"() => {W}.__demo.stats().perFrame + {W}.__demo.stats().anims"): return 'Deter is frozen in the finished picture'
    page.evaluate(f"() => {{ {W}.__demo.setDeter(['dbcp'], false); {W}.__tour.overview(); }}"); page.wait_for_timeout(2500)
    return 'the finished picture stays in memory after leaving the product' if page.evaluate(f"() => !!{W}.__tour.SHOT.acc") else None


@guard('ipad iphone')
def specs_show_the_light_bars_and_myq(page):
    """2026-12-30: the Thermostat and the Keypad had no light in Specs (their see-through values were dropped when copied), and MyQ had no 3D."""
    for k in ('therm', 'keypad', 'garage'):
        page.goto('about:blank'); pitch(page, k + '/specs', 500)
        try: page.wait_for_function("k => { const s = document.querySelector('.page.on [data-t=specs] .strip.fsx'); return window.SP3 && s && s.dataset.fs === k && s.closest('[data-t=specs]').dataset.vis === '1'; }", arg=k, timeout=60000)
        except Exception: return f'{k}: its Specs did not open'
        if k == 'garage':
            if not page.evaluate("() => /t_garage_f/.test([...document.querySelectorAll('.page.on [data-t=specs] .fsp-im')].map(i => i.src).join())"): return 'MyQ has no 3D picture in Specs'
            continue
        try: page.wait_for_function("() => { const e = document.querySelector('.page.on .sp3bg>.sp3l'); return e && +getComputedStyle(e).opacity > .6; }", timeout=15000)
        except Exception: return f'{k}: no light on the wall under its bar'
    return None


@guard('ipad ipad-portrait')
def specs_light_follows_the_turn_and_swipes_beside_it_scroll(page):
    """2026-12-30: the Thermostat's and Keypad's light stayed a flat patch while the product turned, and a swipe beside a product turned it instead of
    scrolling the page. The light is worked out from the bar as it stands, on the booth's own foam; only the product's outline takes the finger."""
    for k in ('therm', 'keypad'):
        page.goto('about:blank'); pitch(page, k + '/specs', 500)
        try: page.wait_for_function("() => window.SP3 && SP3.state() && SP3.glow()", timeout=30000)
        except Exception: return f'{k}: no light on the booth wall'
        page.wait_for_timeout(1500); g0 = page.evaluate("() => SP3.glow()"); b = "() => { const r = document.querySelector('.sp3l').getBoundingClientRect(); return [r.left, r.top]; }"; p0 = page.evaluate(b)
        if g0['sum'] < 4: return f'{k}: the light on the wall is too weak to see'
        if g0['y'] > (-57 if k == 'therm' else -75): return f'{k}: the light does not fall below the product'
        x, y = page.evaluate("() => { const r = document.querySelector('.sp3-t').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }")
        page.mouse.move(x, y); page.mouse.down()
        for i in range(1, 9): page.mouse.move(x + i * 14, y + i * 12); page.wait_for_timeout(16)
        page.wait_for_timeout(150); page.mouse.up(); page.wait_for_timeout(600); g1 = page.evaluate("() => SP3.glow()"); p1 = page.evaluate(b)
        if abs(g1['sum'] - g0['sum']) < .5 or abs(p1[1] - p0[1]) < 3: return f'{k}: the light stays put while the product turns'
    R = """() => { const S = document.querySelector('.page.on [data-t=specs]').getBoundingClientRect(), q = [...document.querySelectorAll('.sp3-t>i')].map(e => e.getBoundingClientRect()).filter(r => r.width), T = document.querySelector('.sp3-t').getBoundingClientRect();
      const L = Math.min(...q.map(r => r.left)), X = Math.max(...q.map(r => r.right)), my = T.top + T.height / 2, on = (x, y) => !!(document.elementFromPoint(x, y) || document.body).closest('.sp3-t'), c = [[T.left + 6, T.top + 6], [T.right - 6, T.top + 6], [T.left + 6, T.bottom - 6], [T.right - 6, T.bottom - 6]];
      return { n: q.length, area: q.reduce((a, r) => a + r.width * r.height, 0) / T.width / T.height, off: Math.max(Math.abs(L - T.left), Math.abs(X - T.right)), mid: on(T.left + T.width / 2, my), free: L - S.left + S.right - X, corner: c.filter(p => !on(...p)).length, beside: [L - 8, X + 8].some(x => x > S.left && x < S.right && on(x, my)), touch: getComputedStyle(document.querySelector('.sp3-t')).pointerEvents }; }"""
    for k, corners in (('ocp', 2), ('lock', 1), ('motion', 0), ('plug', 0)):
        page.goto('about:blank'); pitch(page, k + '/specs', 500)
        try: page.wait_for_function("() => window.SP3 && SP3.state() && document.querySelector('.sp3-t>i')", timeout=30000)
        except Exception: return f'{k}: nothing to turn in Specs'
        page.wait_for_timeout(1500)
        for tab in 'fs':
            if tab == 's': page.evaluate("() => [...document.querySelectorAll('.page.on .fsp [data-fs=s]')].find(e => e.offsetWidth).click()"); page.wait_for_timeout(3000)
            r = page.evaluate(R)
            if not r['mid']: return f'{k}: a finger on the product does not turn it'
            if r['off'] > 24: return f'{k}: the turning area is not where the product is ({r["off"]:.0f} px off)'
            if r['beside'] or r['touch'] != 'none': return f'{k}: a swipe beside the product still turns it'
            if r['corner'] < corners: return f'{k}: the empty corners beside its shape still take the swipe'
            if r['free'] < 40: return f'{k}: no room beside the product to scroll the page'
    return None


@guard('iphone duo-out duo duo-up')
def specs_never_starts_live_3d_on_an_iphone_or_the_duo(page):
    """2026-12-30, before the launch: live 3D closed the app on iPhones, so there Specs only ever shows pictures. Every product in All Products that has Specs,
    new ones too (the list is read from the app), is opened on it and must start no 3D scene."""
    pitch(page, 'ocp/specs', 2500)
    ids = page.evaluate("() => [...new Set([...document.querySelectorAll('#psheet .pi[data-pk]')].map(b => b.dataset.pk))]"); bad = []; seen = []
    for k in ids:
        page.goto('about:blank'); pitch(page, k + '/specs', 300)
        page.evaluate("""() => { window.__n3 = new Set(); const see = () => document.querySelectorAll('iframe').forEach(f => { const m = /assets\\/(tour|emu|spec3d)\\//.exec(f.src || ''); if (m) __n3.add(m[1]); }); new MutationObserver(see).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] }); see(); }""")
        page.wait_for_timeout(2700)
        vis, n = page.evaluate("() => { const s = document.querySelector('.page.on [data-t=specs]'); return [!!s && s.dataset.vis === '1', [...__n3]]; }")
        if vis: seen.append(k)
        if k == 'shp2': n = [x for x in n if x != 'emu']   # (the Smart Hub's own page is the live hub itself, on phones too since long before; it has no Specs of this kind)
        if n: bad.append(f'{k}: started live 3D ({n})')
    print('     Specs opened:', ' '.join(seen), '| no Specs of this kind:', ' '.join(k for k in ids if k not in seen))
    if len(seen) < 15: bad.append(f'only {len(seen)} products opened on Specs')
    return '; '.join(bad) or None


@guard('ipad ipad-portrait')
def specs_3d_gets_ready_in_small_steps_and_never_in_a_swipe(page):
    """2027-01-01 (Ethan, iPad): "the specs pages also freeze for a brief second not letting you press buttons or rotate", and "a very subtle
    stutter when you swipe" to other sections. The 3D product's frame shares the page's thread, and it made every shader and handed over every
    picture in one go on its first frame; it also started, and was taken away, in the middle of the glide, and a once-a-second size check laid
    the whole page out again whenever its second came up, swipe or not. Now: the frame makes one surface at a time with a pause between
    (nothing is left to make once it shows), it starts and goes only when the page is still, and the size check waits for the finger."""
    page.goto('about:blank'); pitch(page, 'ocp', 6000)   # (the page measures itself a few times while it opens: wait those out)
    if not page.evaluate("() => typeof window.__fpBusy === 'function'"): return 'the page cannot tell that a finger is down or a swipe is on its way'
    DOWN = "n => { const e = new Event(n, { bubbles: true }); Object.defineProperty(e, 'touches', { value: n === 'touchstart' ? [1] : [] }); window.dispatchEvent(e); }"   # (test WebKit has no TouchEvent to make)
    # a finger down: the size check leaves the page alone (it took its measuring box out and put it back every second)
    page.evaluate("() => { const p = document.getElementById('safeProbe'); if (p) p.__mine = 1; }"); page.evaluate(DOWN, 'touchstart'); page.wait_for_timeout(2300)
    if not page.evaluate("() => { const p = document.getElementById('safeProbe'); return !p || p.__mine === 1; }"): return 'the once-a-second size check laid the page out again while a finger was on the screen'
    # ... and the 3D product does not start under that finger
    page.evaluate("() => jump(document.querySelector('.page.on .lpage'), 'specs')"); page.wait_for_timeout(1300)
    if page.evaluate("() => SP3.live()"): return 'the 3D product started loading while a finger was still on the screen'
    page.evaluate(DOWN, 'touchend')
    try: page.wait_for_function("() => window.SP3 && SP3.state()", timeout=20000)
    except Exception: return 'the 3D product never showed once the finger was up'
    st = page.evaluate("() => SP3.state()"); w = st.get('warm')
    if not w or not w.get('done') or w.get('steps', 0) < 3: return f'the 3D product was not made ready in small steps before it showed ({w})'
    page.wait_for_timeout(1200); st = page.evaluate("() => SP3.state()")
    if st['progs'] != w['p']: return f"{st['progs'] - w['p']} shaders were still made after the 3D product showed (the freeze)"
    # the size check still works once the finger is up
    page.evaluate("() => { const p = document.getElementById('safeProbe'); if (p) p.__mine = 2; }"); page.wait_for_timeout(2600)
    if page.evaluate("() => { const p = document.getElementById('safeProbe'); return !!p && p.__mine === 2; }"): return 'the size check never ran again after the finger was up'
    # leaving Specs with a finger down: the 3D stays until the page is still (2.5 s at most), then goes
    page.evaluate(DOWN, 'touchstart'); page.evaluate("() => jump(document.querySelector('.page.on .lpage'), 'feat')"); page.wait_for_timeout(1500)
    if not page.evaluate("() => SP3.live()"): return 'the 3D product was taken away in the middle of the swipe to the next section'
    page.evaluate(DOWN, 'touchend'); page.wait_for_timeout(3200)
    if page.evaluate("() => SP3.live()"): return 'the 3D product stayed open after Specs had closed'


@guard('ipad ipad-portrait iphone duo')
def specs_3d_view_turns_and_shuts_down(page):
    """2026-12-29: each product stands in 3D in front of the booth on Hardware and Specs, one 3D product shared by both, like the Smart Hub's.
    Ethan saw it start as a photo, blink and fade into the 3D: from the first moment to the last the product must be there, fully shown and in
    one place. Most crashes came from pages with live 3D, so only one 3D scene is ever open and it is gone once Specs closes; iPhones and the
    Duo never open one and play a ready-made turn. The tabs turn it to each side's own angle without jumps, the words come in after it
    lands, a drag turns it without flipping the tab (letting go counts as a click, which did that) and Reset view brings it back."""
    phone = page.evaluate("() => /iPhone/.test(navigator.userAgent)")
    FR = "() => [...document.querySelectorAll('iframe')].filter(f => /assets\\/(tour|emu|spec3d)\\//.test(f.src || '')).map(f => f.src.split('assets/')[1].split('/')[0])"
    TAB = "n => { const b = [...document.querySelectorAll(`.page.on .fsp [data-fs=${n}]`)].find(e => e.offsetWidth); if (b) b.click(); }"
    BTN = "() => JSON.stringify([...document.querySelectorAll('.page.on .fsp [data-fs]')].filter(b => b.offsetWidth).map(b => { const r = b.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }))"
    # every frame: is a picture of the product, the live 3D or the ready-made turn on show, and how far the turn is
    page.add_init_script("""(() => { window.__spF = []; const f = () => { requestAnimationFrame(f); const s = document.querySelector('.page.on [data-t=specs]'); if (!window.SP3 || !s || s.dataset.vis !== '1') return;
      const im = [...s.querySelectorAll('.strip>.fsp-pane')].map(p => [...p.querySelectorAll(':scope>.fsp-im')].pop()).filter(Boolean), v = e => e && getComputedStyle(e).visibility === 'visible', t = SP3.turn(), l = SP3.state();
      const op = Math.max(...im.map(i => i.classList.contains('sp3h') ? 0 : +getComputedStyle(i).opacity)); __spF.push([op, v(document.querySelector('.sp3')) || v(document.querySelector('.sp3c')) && t && t.w > 0 ? 1 : 0, l ? l.t : t ? t.t : null, (s.className.match(/pop[HS]/) || [''])[0], im[0] ? +(s.contains(im[0]) && +getComputedStyle(im[0]).opacity < .01 && !im[0].classList.contains('sp3h')) : 0]); }; f(); })()""")
    # A busy Mac draws few frames a second, and the turn moves by frames (Dec 29 2026: this failed beside other checks, with nothing wrong): wait for
    # the landing, then count its frames. It must still land exactly on the angle, within the 132 frames that 2.2 seconds are on an iPad.
    def landed(n, ms):
        page.wait_for_timeout(ms)
        try: page.wait_for_function("n => { const f = __spF[__spF.length - 1], a = SP3.turn(); return f && f[2] === n && f[3] === (n ? 'popS' : 'popH') && !(a && a.moving); }", arg=n, timeout=12000)
        except Exception: pass   # (what is wrong is said by the checks after it)
    for go in ('ocp', 'motion'):
        page.goto('about:blank'); pitch(page, go + '/specs', 2500)
        try: page.wait_for_function("() => window.SP3 && " + ("SP3.turn()" if phone else "SP3.state()"), timeout=15000)
        except Exception: return f'{go}: the product never got ready to turn in Specs'
        page.wait_for_timeout(500); fr = page.evaluate(FR)
        if phone and fr: return 'an iPhone opened live 3D in Specs'
        if not phone and fr != ['spec3d']: return f'{go}: expected one 3D product on Hardware, found {fr}'
        F = page.evaluate("() => __spF.splice(0)"); seen = next((i for i, f in enumerate(F) if f[0] > .99), len(F))
        if any(f[0] < .99 and not f[1] for f in F[seen:]): return f'{go}: the product blinks while Specs opens (a moment with neither the picture nor the 3D)'
        b0 = page.evaluate(BTN)
        for n, end in (('s', 1), ('f', 0)):
            page.evaluate("() => { __spF.length = 0; }"); page.evaluate(TAB, n); landed(end, 2200); F = page.evaluate("() => __spF.splice(0)"); t = [f[2] for f in F if f[2] is not None]
            if any(f[0] < .99 and not f[1] for f in F): return f'{go}: the product is gone for a moment while the tabs change'
            if not t or abs(t[-1] - end) > .001: return f'{go}: the product does not turn to the other tab\'s angle'
            if next(i for i, v in enumerate(t) if abs(v - end) <= .001) > 132: return f'{go}: the turn to the other tab takes too long'
            if sum(.02 < v < .98 for v in t) < 5: return f'{go}: the product jumps to the other angle instead of turning'
            if any((b - a) * (1 if end else -1) < -.001 for a, b in zip(t, t[1:])): return f'{go}: the turn goes back and forth'
            if F[-1][3] != ('popS' if end else 'popH') or not any(f[3] == '' for f in F): return f'{go}: the words do not come in after the turn'
        if page.evaluate(BTN) != b0: return f'{go}: Hardware and Specs moved when the tab changed'
        page.evaluate(TAB, 's'); landed(1, 1800)
        if phone:
            c = page.evaluate("() => { const t = SP3.turn(), c = document.querySelector('.sp3c'); return [t.moving, c.width]; }")
            if c != [False, 0]: return f'{go}: the ready-made turn stays unpacked once it has landed'
        else:
            hit = page.evaluate("""() => { const R = e => e.getBoundingClientRect(), t = R(document.querySelector('.sp3-t')), a = { left: t.left + 16, right: t.right - 16, top: t.top + 16, bottom: t.bottom - 16 }, s = document.querySelector('.page.on [data-t=specs]');
              const T = [...s.querySelectorAll('.fst b,.fst span')].concat([...s.querySelectorAll('.fsp')]).filter(e => e.offsetWidth).map(e => { const g = document.createRange(); g.selectNodeContents(e); return e.matches('.fsp') ? R(e) : g.getBoundingClientRect(); });
              return T.some(b => a.left < b.right - 2 && a.right > b.left + 2 && a.top < b.bottom - 2 && a.bottom > b.top + 2); }""")
            if hit: return f'{go}: the product sits on the specs or a switch'
            y0 = page.evaluate("() => SP3.state().y"); x, y = page.evaluate("() => { const r = document.querySelector('.sp3-t').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }")
            if page.evaluate("() => !!document.querySelector('.sp3-r.on')"): return f'{go}: Reset view shows before the product was turned by hand'
            page.mouse.move(x, y); page.mouse.down()
            for i in range(1, 9): page.mouse.move(x + i * 8, y); page.wait_for_timeout(16)
            page.mouse.up(); page.wait_for_timeout(900); s = page.evaluate("() => SP3.state()")
            if not s: return f'{go}: dragging the product closed the 3D view'
            if abs(s['y'] - y0) < 8: return f'{go}: dragging does not turn the product'
            if s['t'] != 1: return f'{go}: dragging the product flips the tab'
            if not page.evaluate("() => { const b = document.querySelector('.sp3-r.on'); if (b) b.click(); return !!b; }"): return f'{go}: no Reset view after turning the product by hand'
            for _ in range(12):   # (it eases back; slow drawing takes longer to settle)
                page.wait_for_timeout(500)
                if abs(page.evaluate("() => SP3.state().y") - y0) <= .5: break
            if abs(page.evaluate("() => SP3.state().y") - y0) > .5: return f'{go}: Reset view does not bring the product back'
        page.evaluate("() => { document.querySelector('.page.on .lpage').scrollTop = 0; }"); page.wait_for_timeout(1800)
        if page.evaluate("() => !!(SP3.live() || SP3.turn() || document.querySelector('.sp3,.sp3c,.sp3-t,.sp3h'))") or 'spec3d' in page.evaluate(FR): return f'{go}: the product\'s 3D stays open after Specs closes'
    if phone: return None
    page.goto('about:blank'); pitch(page, 'ocp/specs', 3000); page.wait_for_function("() => window.SP3 && SP3.live()", timeout=15000); page.evaluate("() => go('hub')")
    for i in range(12):
        page.wait_for_timeout(200); f = page.evaluate(FR)
        if len(f) > 1: return f'two 3D scenes open at once ({", ".join(f)})'
    page.route('**/spec3d/*.l.jpg*', lambda r: r.abort()); page.goto('about:blank'); pitch(page, 'motion/specs', 5000)
    if not page.evaluate("() => [...document.querySelectorAll('.page.on [data-t=specs] .fsp-im')].some(i => i.offsetWidth && +getComputedStyle(i).opacity > .99)"): return 'the picture is gone when the 3D file cannot load'
    return None


@guard('ipad')
def highlights_pictures_stay_in_their_section(page):
    """2026-12-11: a rep's 12.9" iPad showed the Outdoor Camera Pro Highlights photo (the red-ring Smart Deter camera, on its black
    background) over the Overview, hiding half the headline and the toggles. The Highlights photos are enlarged and nudged up past
    their section's top (saved layout edits) and the section let them spill into the one above while scrolling; Doorbell and Indoor
    Camera Highlights did the same. No Highlights picture may show more than the 36px gap above or below its own section."""
    out = []
    for where in ('ocp', 'dbcp', 'icp'):
        pitch(page, where, 3000)
        r = page.evaluate(r"""async () => { const l = document.querySelector('.page.on .lpage'); if (!l) return 'page did not open';
          const sec = [...l.children].find(s => s.classList.contains('dbm') && !s.hidden); if (!sec) return 'no Highlights section';
          l.style.scrollBehavior = 'auto'; l.scrollTop = sec.offsetTop - 36; await new Promise(r => setTimeout(r, 1200));
          const op = e => { for (let x = e; x && x !== document.body; x = x.parentElement) { const c = getComputedStyle(x); if (+c.opacity < .05 || c.visibility === 'hidden' || c.display === 'none') return false; } return true; };
          const spill = () => { const R = sec.getBoundingClientRect(), k = R.height / sec.offsetHeight, cs = getComputedStyle(sec);
            const cp = /inset\((-?[\d.]+)px/.exec(cs.clipPath || cs.webkitClipPath || ''), lim = cs.overflowY !== 'visible' ? 0 : cp ? -parseFloat(cp[1]) * k : 1e9;
            for (const el of sec.querySelectorAll('img,video,canvas')) { const q = el.getBoundingClientRect(); if (q.width < 4 || q.height < 4 || !op(el)) continue;
              let t = q.top, b = q.bottom; for (let a = el.parentElement; a && a !== sec; a = a.parentElement) { const c = getComputedStyle(a); if (c.overflowY !== 'visible') { const z = a.getBoundingClientRect(); t = Math.max(t, z.top); b = Math.min(b, z.bottom); } }
              if (b <= t) continue; const up = Math.min(R.top - t, lim), dn = Math.min(b - R.bottom, lim);
              if (up > 40 || dn > 40) return (el.dataset.im || el.dataset.fv || el.id || el.tagName) + (up > 40 ? ' shows ' + Math.round(up) + 'px above' : ' shows ' + Math.round(dn) + 'px below'); }
            return null; };
          const bs = [...sec.querySelectorAll('.dbm-list button')]; let m = spill(); if (m) return m;
          for (const b of bs) { b.click(); await new Promise(r => setTimeout(r, 700)); m = spill(); if (m) return b.textContent.trim() + ': ' + m; }
          return null; }""")
        if r: out.append(where + ' Highlights: ' + r + ' its section')
    return '; '.join(out) or None


@guard('ipad ipad-portrait iphone duo')
def camera_history_swipes_between_features_and_footage(page):
    """2026-12-11: Ethan asked for a sideways swipe on the Outdoor Camera Pro History page to switch Features and Footage (the toggle
    following along), and the Pro 3 Smart Notifications cell ended in a lone "yet" that read like a typo. A sideways drag on the
    section must switch both ways, and that cell must not end in "notifications yet"."""
    pitch(page, 'ocp/hist', 4000)
    return page.evaluate(r"""async () => { const box = document.getElementById('ocHist'); if (!box || !box.querySelector('.hxs')) return 'History has no Features | Footage strip';
      if (/notifications yet/.test(box.textContent)) return 'Smart Notifications still says "notifications yet"';
      const W = box.getBoundingClientRect(), y = Math.min(W.top + W.height * .6, innerHeight * .6), on = () => (box.querySelector('.htog button.on') || {}).textContent;
      const drag = async (x0, x1) => { const t = document.elementFromPoint(x0, y) || box, o = { bubbles: true, isPrimary: true, pointerId: 7, pointerType: 'touch', clientY: y };
        t.dispatchEvent(new PointerEvent('pointerdown', { ...o, clientX: x0 }));
        for (let i = 1; i <= 8; i++) { document.dispatchEvent(new PointerEvent('pointermove', { ...o, clientX: x0 + (x1 - x0) * i / 8 })); await new Promise(r => setTimeout(r, 20)); }
        document.dispatchEvent(new PointerEvent('pointerup', { ...o, clientX: x1 })); await new Promise(r => setTimeout(r, 1300)); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); };
      if (on() !== 'Features') return 'History did not open on Features';
      await drag(W.left + W.width * .8, W.left + W.width * .2); if (on() !== 'Footage') return 'a swipe to the left did not switch to Footage';
      const p = box.querySelectorAll('.hxp')[1].getBoundingClientRect(); if (Math.abs(p.left - W.left) > W.width * .3) return 'Footage did not slide onto the screen';
      await drag(W.left + W.width * .2, W.left + W.width * .8); if (on() !== 'Features') return 'a swipe to the right did not switch back to Features';
      return null; }""")


@guard()
def smart_hub_whats_new_screens_sit_in_the_panel(page):
    """2026-12-11: on Smart Hub > History > What's New the Weather Forecasts picture showed its screen far bigger than the panel's real
    screen, and Live Video & Two-Way Talk was a bare screen with no Smart Hub around it. Every What's New picture is the same Smart Hub
    Pro 2 (one bezel, the screen at its real size), Photo Frame is listed (new panel only, also on Historical), the list says the panel
    keeps getting updates, and nothing runs under the Historical / What's New / Internet Outage pill."""
    pitch(page, 'hub/hist', 3500)
    return page.evaluate(r"""async () => { const t = s => new Promise(r => setTimeout(r, s));
      const tab = k => { const b = document.querySelector('[data-hb3="' + k + '"]'); if (b) b.click(); };
      tab(1); await t(1500);
      const ims = [...document.querySelectorAll('#hbNew .th img')]; if (ims.length < 4) return 'What\'s New shows ' + ims.length + ' screens, not 4';
      const names = [...document.querySelectorAll('#hbNew .th span')].map(e => e.textContent.trim());
      if (!names.includes('Photo Frame')) return 'Photo Frame missing from What\'s New';
      const sz = new Set(ims.map(i => i.naturalWidth + 'x' + i.naturalHeight)); if (sz.size !== 1 || ims.some(i => !i.naturalWidth)) return 'What\'s New screens are not all the same Smart Hub picture (' + [...sz].join(', ') + ')';
      if (!/updates/i.test(document.querySelector('#hbNew .hbnew').textContent)) return 'no "keeps getting updates" item in the What\'s New list';
      const pill = document.getElementById('hb3').getBoundingClientRect();
      for (const e of document.querySelectorAll('#hbNew .th, #hbNew .ft')) { const r = e.getBoundingClientRect(); if (r.height && r.bottom > pill.top + 1) return '"' + e.textContent.trim().slice(0, 30) + '" runs under the tab pill'; }
      tab(0); await t(1500);
      const rows = [...document.querySelectorAll('#hbHist .hbt .rl')]; const pf = rows.find(r => r.textContent.trim() === 'Photo Frame');
      if (!pf) return 'Photo Frame row missing from Historical';
      const cells = []; for (let c = pf.nextElementSibling; c && !c.classList.contains('rl'); c = c.nextElementSibling) cells.push(c.querySelector('svg path') ? (c.querySelector('svg path').getAttribute('d').includes('M4') ? 'yes' : 'no') : c.textContent.trim() === '–' ? 'dash' : '?');
      if (cells.join() !== 'yes,no,no,dash') return 'Historical Photo Frame row should be yes / no / no / dash (Go!Control: nothing published), is ' + cells.join(' / ');
      const last = rows[rows.length - 1].getBoundingClientRect(); if (last.bottom > pill.top + 1) return 'the last Historical row runs under the tab pill';
      return null; }""")


@guard('ipad duo')
def specs_product_sits_mid_way_to_the_table(page):
    """2026-12-11: on Doorbell Camera Pro > Specs (iPad landscape, and the Duo) the doorbell hugged the section nav with a wide empty gap
    before the table. On every landscape Specs page the product sits in the middle of the open space between the section nav and
    the Specifications table (within 12px), and never overlaps either."""
    out = []
    for where in ('dbcp', 'ocp', 'therm', 'lock', 'garage'):
        pitch(page, where + '/specs', 5000)
        r = page.evaluate(r"""async () => { const sec = document.querySelector('.page.on [data-t=specs]'); if (!sec) return 'no Specs section';
          const b = [...sec.querySelectorAll('.fsp.spill button,.dwseg button')].find(x => /Specs/.test(x.textContent)); if (b) b.click();
          await new Promise(r => setTimeout(r, 2500));
          const pn = [...sec.querySelectorAll('.fsp-pane')].find(p => p.querySelector(':scope>.fst')); if (!pn) return 'no Specs table';
          const ims = [...pn.querySelectorAll(':scope>.fsp-im')].map(i => i.getBoundingClientRect()); const q = pn.querySelector(':scope>.fst').getBoundingClientRect();
          const nav = document.querySelector('#barRight.pnav').getBoundingClientRect(); const a0 = Math.min(...ims.map(a => a.left)), a1 = Math.max(...ims.map(a => a.right));
          if (a0 < nav.right) return 'the product overlaps the section nav'; if (a1 > q.left) return 'the product overlaps the table';
          const off = (a0 + a1) / 2 - (nav.right + q.left) / 2; return Math.abs(off) > 12 ? 'the product is ' + Math.round(off) + 'px off the middle of the open space' : null; }""")


@guard('ipad ipad-portrait iphone duo')
def camera_history_ai_video_search_row_and_footnote_show(page):
    """2026-12-11: Ethan asked for an AI Video Search* row on both camera History tables (Outdoor Camera Pro 3 and Pro 2, Doorbell Camera
    Pro Gen 2) with a footnote that it needs the Premium Video plan. The row, the footnote and the Compare pills must all be on screen
    (not cut off by the box, under the footer, or past the bottom), on every size."""
    out = []
    for where, box, yes in (('ocp/hist', 'ocHist', 2), ('dbcp/hist', 'dbHist', 1)):
        pitch(page, where, 4000)
        r = page.evaluate(r"""async ([id, yes]) => { const b = document.getElementById(id); if (!b) return 'no table';
          const sc = b.closest('.lpage'), sec = b.closest('.otab'); if (sc && sec) { sc.style.scrollBehavior = 'auto'; sc.scrollTop = sec.offsetTop; await new Promise(r => setTimeout(r, 900)); }
          const rl = [...b.querySelectorAll('.rl')].find(x => /^AI Video Search\*$/.test(x.textContent.trim())); if (!rl) return 'no "AI Video Search*" row';
          const cells = []; for (let x = rl.nextElementSibling; x && x.classList.contains('hc'); x = x.nextElementSibling) cells.push(x);
          const n = cells.filter(c => !c.querySelector('svg')).length; if (n !== yes) return 'AI Video Search is ticked on ' + n + ' cameras, not ' + yes;
          const fn = [...b.querySelectorAll('.dbhfn')].find(x => /AI Video Search.*Premium Video/.test(x.textContent)); if (!fn) return 'no Premium Video footnote for AI Video Search';
          const H = innerHeight, foot = document.querySelector('#bar'), fb = foot ? foot.getBoundingClientRect() : null;
          for (const [el, what] of [[fn, 'the footnote'], [b.querySelector('.hcmp:last-of-type .cpill') || b.querySelector('.cpill'), 'a Compare pill']]) {
            const q = el.getBoundingClientRect(); if (q.height < 2) return what + ' has no size';
            if (q.bottom > H + 1) return what + ' runs off the bottom of the screen';
            const hit = document.elementFromPoint(q.left + Math.min(20, q.width / 2), q.top + q.height / 2); if (!hit || !(el === hit || el.contains(hit))) return what + ' is covered or cut off'; }
          return null; }""", [box, yes])
        if r: out.append(where + ': ' + r)
    return '; '.join(out) or None


@guard('ipad ipad-portrait')
def returning_from_another_app_is_still(page):
    """Ethan, Dec 11 2026: on the iPad Home Screen app the page stuttered every time he came back from another app. iPadOS resizes
    the hidden page for its app switcher snapshots, every app re-fit to that shape while away and back again on screen, and Fast
    Pitch forced three full fits (visibilitychange, focus, pageshow) in the first frame back. The Dashboard's tile clips dropped
    to their stills when iOS paused them and faded back in."""
    page.add_init_script("""(() => { Object.defineProperty(navigator, 'standalone', { get: () => true });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }); let hid = false; window.__setHid = h => { hid = h; };
      Object.defineProperty(Document.prototype, 'hidden', { get: () => hid, configurable: true });
      Object.defineProperty(Document.prototype, 'visibilityState', { get: () => hid ? 'hidden' : 'visible', configurable: true }); })()""")
    vw = page.viewport_size; w, h = vw['width'], vw['height']
    page.goto(sweep.BASE + 'pitch/index.html?art'); page.wait_for_timeout(5000)
    box = "(() => { const r = document.querySelector('#stage').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })()"
    before = page.evaluate(box)
    page.evaluate("() => { __setHid(true); document.dispatchEvent(new Event('visibilitychange')); }")
    page.set_viewport_size({'width': h, 'height': w}); page.wait_for_timeout(400)
    if page.evaluate(box) != before: return 'Fast Pitch re-fit to the app switcher\'s snapshot shape while it was away'
    page.set_viewport_size({'width': w, 'height': h}); page.wait_for_timeout(300)
    n = page.evaluate("""async () => { let n = 0; addEventListener('resize', e => { if (!e.isTrusted) n++; }, true);
      __setHid(false); document.dispatchEvent(new Event('visibilitychange')); dispatchEvent(new Event('focus'));
      dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false })); await new Promise(r => setTimeout(r, 1500)); return n; }""")
    if n: return f'Fast Pitch re-fit {n} times on coming back although the size never changed'
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(2500)
    kept = page.evaluate("""() => { const v = document.querySelector('main .card video.pv'); if (!v) return 'none';
      Object.defineProperty(v, 'readyState', { get: () => 4 }); Object.defineProperty(v, 'paused', { get: () => true });
      v.classList.add('on'); v.dispatchEvent(new Event('pause')); return v.classList.contains('on'); }""")
    if kept is not True: return 'a Dashboard tile clip paused by iOS dropped to its still (it blinks on every return)'


@guard('ipad ipad-portrait duo')
def full_screen_video_shows_only_its_x(page):
    """2026-12-12: a video opened full screen (Fast Pitch's video library, Fast Recruit's Video Library) still had the side bar, Back,
    the show button and the menu button over it. While it plays only its own X and controls may show; when it closes they come back."""
    NAV = """() => [...document.querySelectorAll('.shpn-rail, .shpn-rtg, .shpn-rmn, .shpn-rlg, .shpn-corner')].filter(e => { const s = getComputedStyle(e);
      return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > .05 && e.getBoundingClientRect().width > 0; }).map(e => e.className.split(' ')[0])"""
    for rail in ('on', 'off'):
        page.evaluate("r => localStorage.setItem('shpc_rail', r)", rail)
        tag = ' (side bar ' + ('shown' if rail == 'on' else 'hidden') + ')'
        for app in ('pitch', 'recruit'):
            if app == 'pitch': pitch(page, 'videos', 4000)
            else: page.goto(sweep.BASE + 'recruit/index.html?art'); page.wait_for_timeout(4000)
            name = 'Fast Pitch' if app == 'pitch' else 'Fast Recruit'
            before = page.evaluate(NAV)
            if not before: return name + ': no side bar buttons to start with' + tag
            if app == 'pitch': page.evaluate("() => document.querySelector('#p-videos [data-vid]').click()")
            else:
                page.evaluate("() => document.querySelector('.shpn-rmn').click()"); page.wait_for_timeout(1200)
                page.evaluate("() => document.querySelector('.dw-vid').click()"); page.wait_for_timeout(1200)
                page.evaluate("() => document.querySelector('.vl-hero, .vl-c').click()")
            page.wait_for_timeout(1000)
            if not page.evaluate("() => !!document.querySelector('#vlp.on, .vl-pl.on')"): return name + ': the video did not open' + tag
            left = page.evaluate(NAV)
            if left: return name + ': ' + ', '.join(left) + ' still show over the full-screen video' + tag
            page.evaluate("() => document.querySelector('#vlp.on .x, .vl-pl.on .vl-px').click()"); page.wait_for_timeout(800)
            if sorted(page.evaluate(NAV)) != sorted(before): return name + ': the side bar buttons did not come back after the video closed' + tag
    return None


@guard('ipad ipad-portrait')
def dashboard_settings_and_notifications_hide_corner_buttons(page):
    """2026-12-17: on the Dashboard with the side bar hidden, Settings left the show button and Back on its card's top-left corner
    and the menu button on its bottom-left edge; Notifications left the menu button over its bottom-left tile. Like the Tools,
    they must hide while Settings or Notifications is open (bar hidden only) and come back when it closes."""
    NAV = """() => [...document.querySelectorAll('body > .shpn-rtg, body > .shpn-rmn')].filter(e => { const s = getComputedStyle(e);
      return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > .05 && e.getBoundingClientRect().width > 0; }).map(e => e.className.split(' ').slice(0, 2).join('.'))"""
    page.evaluate("() => localStorage.setItem('shpc_rail', 'off')")
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3000)
    before = page.evaluate(NAV)
    if not before: return 'no show / menu buttons on the Dashboard with the side bar hidden'
    for name, go, close in (('Settings', 'shp:settings', '.sheet.on .x'), ('Notifications', 'shp:ann', '.annx.on .x')):
        page.evaluate("g => shpcGo(g)", go); page.wait_for_timeout(1200)
        left = page.evaluate(NAV)
        if left: return name + ' (side bar hidden): ' + ', '.join(left) + ' still show on its corners'
        page.evaluate("c => { const x = document.querySelector(c); if (x) x.click(); }", close); page.wait_for_timeout(900)
        if sorted(page.evaluate(NAV)) != sorted(before): return 'the show / menu buttons did not come back after ' + name + ' closed'
    return None


@guard('ipad')
def short_window_is_not_healed_on_every_return(page):
    """Ethan, Dec 11 2026 (after the first fix): Fast Pitch still jumped and resized on every return. iOS 26+ Home Screen apps on
    iPads get a window one status bar short for good (WebKit 301108); nav/shpnav.js kept "healing" it after each return, hiding and
    re-showing the whole page and re-fitting every app four times in two seconds."""
    page.add_init_script("""(() => { Object.defineProperty(navigator, 'standalone', { get: () => true });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });
      Object.defineProperty(screen, 'width', { get: () => innerHeight + 24 }); Object.defineProperty(screen, 'height', { get: () => innerWidth });
      let hid = false; window.__setHid = h => { hid = h; };
      Object.defineProperty(Document.prototype, 'hidden', { get: () => hid, configurable: true });
      Object.defineProperty(Document.prototype, 'visibilityState', { get: () => hid ? 'hidden' : 'visible', configurable: true });
      window.__rs = 0; addEventListener('resize', e => { if (!e.isTrusted) __rs++; }, true); })()""")
    page.goto(sweep.BASE + 'pitch/index.html?art'); page.wait_for_function("document.readyState === 'complete'", timeout=60000)
    try: page.wait_for_function("localStorage.getItem('shp_shorth')", timeout=25000)   # (the first open on a device learns the size once; slow machines take a while)
    except Exception: pass   # (the old code never learns it)
    page.wait_for_timeout(1500)
    for i in range(2):
        page.evaluate("() => { __rs = 0; __setHid(true); document.dispatchEvent(new Event('visibilitychange')); }"); page.wait_for_timeout(300)
        page.evaluate("() => { __setHid(false); document.dispatchEvent(new Event('visibilitychange')); dispatchEvent(new Event('focus')); }"); page.wait_for_timeout(3000)
        n = page.evaluate('__rs')
        if n: return f'coming back with a status-bar-short window re-fit the app {n} times (return {i + 1})'


@guard('ipad')
def leaving_turn_does_not_refit_fast_pitch(page):
    """Ethan's iPad Pro 13" return check reports, Dec 11 2026: leaving for another app, iPadOS turns the page upright and back for
    its snapshot before the page is hidden; Fast Pitch re-fit to it and came back showing the upright layout for a moment. A real
    turn must still re-fit."""
    page.add_init_script("""(() => { Object.defineProperty(navigator, 'standalone', { get: () => true });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }); })()""")
    vw = page.viewport_size; w, h = vw['width'], vw['height']
    page.goto(sweep.BASE + 'pitch/index.html?art'); page.wait_for_function("document.readyState === 'complete'", timeout=60000); page.wait_for_timeout(3000)
    box = "(() => { const s = document.querySelector('#stage'); return s.style.width + '/' + s.style.height + ' ' + s.style.transform; })()"
    before = page.evaluate(box)
    page.evaluate("() => { window.__seen = []; const s = document.querySelector('#stage'); new MutationObserver(() => __seen.push(s.style.width + '/' + s.style.height)).observe(s, { attributes: true, attributeFilter: ['style'] }); }")
    page.set_viewport_size({'width': h, 'height': w}); page.wait_for_timeout(120); page.set_viewport_size({'width': w, 'height': h}); page.wait_for_timeout(1200)
    seen = page.evaluate('__seen'); ws = set(x.split('/')[0] for x in seen)
    if page.evaluate(box) != before or any(x != before.split('/')[0] for x in ws): return 'a quick upright-and-back turn (iPadOS leaving for another app) re-fit Fast Pitch'
    page.set_viewport_size({'width': h, 'height': w}); page.wait_for_timeout(1500)
    if page.evaluate(box) == before: return 'a real turn to upright no longer re-fits Fast Pitch'


@guard('ipad')
def square_return_keeps_the_layout(page):
    """Ethan, Dec 12 2026: "it stutters the first time I come back" (every page). After iPadOS's app switcher snapshot turn the
    window comes back as a square (1032x1032 on his iPad Pro 13") for ~60 ms; CSS counted a square as upright and every full-screen
    layer re-laid out for it: the Dashboard flipped to its upright tiles, Fast Recruit's page narrowed, the bar's menu button moved."""
    page.add_init_script("""(() => { Object.defineProperty(navigator, 'standalone', { get: () => true });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }); let hid = false; window.__setHid = h => { hid = h; };
      Object.defineProperty(Document.prototype, 'hidden', { get: () => hid, configurable: true });
      Object.defineProperty(Document.prototype, 'visibilityState', { get: () => hid ? 'hidden' : 'visible', configurable: true }); })()""")
    vw = page.viewport_size; w, h = vw['width'], vw['height']; q = min(w, h)
    BOX = """(sel) => sel.map(s => { const e = document.querySelector(s); if (!e) return s + ' none'; const r = e.getBoundingClientRect();
      return s + ' ' + [r.left, r.top, r.width, r.height].map(Math.round).join(','); })"""
    for name, url, sel in (('Fast Pitch', 'pitch/index.html?art', ['#stage', '.shpn-rmn']), ('Fast Recruit', 'recruit/index.html?art', ['#stage', '#viewport', '.shpn-rmn']),
                           ('the Dashboard', 'index.html?pick&art', ['.cards', '.card.recruit', 'main.app', '.shpn-rmn'])):
        page.set_viewport_size({'width': w, 'height': h})
        page.goto(sweep.BASE + url); page.wait_for_function("document.readyState === 'complete'", timeout=60000); page.wait_for_timeout(3500)
        before = page.evaluate(BOX, sel)
        page.evaluate("() => { __setHid(true); document.dispatchEvent(new Event('visibilitychange')); }"); page.wait_for_timeout(250)
        page.set_viewport_size({'width': q, 'height': q}); page.wait_for_timeout(80)
        page.evaluate("() => { __setHid(false); document.dispatchEvent(new Event('visibilitychange')); }"); page.wait_for_timeout(40)
        sq = page.evaluate(BOX, sel)
        bad = [b + ' -> ' + a.split(' ')[-1] for b, a in zip(before, sq) if b != a]
        if bad: return f'coming back to {name} through a square window moved: ' + '; '.join(bad)
        page.set_viewport_size({'width': w, 'height': h}); page.wait_for_timeout(900)
        if page.evaluate("document.documentElement.classList.contains('shpn-hold')"): return f'{name} kept holding its old size after the window came back'
        if page.evaluate(BOX, sel) != before: return f'{name} did not come back to its own layout after a square return'
        # leaving: iPadOS turns the window upright for its snapshot and later shows that picture stretched to the sideways screen
        # (Ethan's screen recording, Dec 12): the page must keep its sideways layout, shrunk to the upright width
        page.evaluate("() => { const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, ms === 260 ? 3000 : ms, ...a); }")
        page.set_viewport_size({'width': h, 'height': w}); page.evaluate('() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))')
        turned = page.evaluate(BOX, sel); k = w / h
        def grown(v): n, b = v.rsplit(' ', 1); return n + ' ' + ','.join(str(round(int(x) * k)) for x in b.split(','))
        bad = [b + ' -> ' + grown(a).split(' ')[-1] for b, a in zip(before, turned) if any(abs(int(x) - int(y)) > 3 for x, y in zip(b.split(' ')[-1].split(','), grown(a).split(' ')[-1].split(',')))]
        page.set_viewport_size({'width': w, 'height': h}); page.wait_for_timeout(3500)
        if bad: return f'leaving {name} (iPadOS\'s upright snapshot turn), the page did not keep its sideways layout shrunk to fit: ' + '; '.join(bad)
        if page.evaluate("document.documentElement.classList.contains('shpn-turn')"): return f'{name} stayed shrunk after the snapshot turn'


@guard('ipad')
def stale_upright_height_does_not_stretch_fast_pitch(page):
    """Ethan's iPad Pro 13" screen recording, Dec 12 2026 (v12.12.14): back on Fast Pitch's tiles from another app, the page showed
    stretched taller (tiles running off the bottom, the footer gone) for ~0.4 s and then snapped back. For a moment after the return
    WebKit's 100dvh / 100lvh still held the upright height (1344) from iPadOS's snapshot turn, and a fit grew the stage to it. WebKit
    can't make its own units stale here, so the probes Fast Pitch measures them with report the upright height instead."""
    vw = page.viewport_size; w, h = vw['width'], vw['height']
    page.add_init_script("""(() => { Object.defineProperty(navigator, 'standalone', { get: () => true });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });
      Object.defineProperty(screen, 'width', { get: () => %d }); Object.defineProperty(screen, 'height', { get: () => %d });
      window.__stale = 0; const g = Element.prototype.getBoundingClientRect;
      Element.prototype.getBoundingClientRect = function () { const r = g.call(this);
        if (__stale && (this.id === 'safeProbe' || this.id === 'safeProbeL')) return new DOMRect(r.x, r.y, r.width, __stale); return r; }; })()""" % (min(w, h), max(w, h)))
    page.goto(sweep.BASE + 'pitch/index.html?art'); page.wait_for_function("document.readyState === 'complete'", timeout=60000); page.wait_for_timeout(3500)
    box = "(() => { const s = document.querySelector('#stage'); return s.style.width + '/' + s.style.height + ' ' + Math.round(s.getBoundingClientRect().bottom); })()"
    before = page.evaluate(box)
    page.evaluate("() => { __stale = %d; dispatchEvent(new Event('resize')); }" % (max(w, h) - 32)); page.wait_for_timeout(400)
    stale = page.evaluate(box)
    page.evaluate("() => { __stale = 0; dispatchEvent(new Event('resize')); }"); page.wait_for_timeout(400)
    if stale != before: return 'Fast Pitch grew to the stale upright height after a return: stage ' + before + ' -> ' + stale


@guard('ipad duo')
def switching_apps_blends_with_no_black(page):
    """Ethan, Dec 13 2026 (Duo and iPad): "the whole app always stutters" going between the apps and the Dashboard. Leaving faded the
    screen to black, the next page started black and then flew in piece by piece. Now the old screen stays until the next is drawn and
    the browser blends across (cross-document view transitions): no black fade, no black cover, no second entrance."""
    page.add_init_script("""addEventListener('pageswap', e => { try { sessionStorage.setItem('vtg', JSON.stringify({ vt: !!e.viewTransition,
      black: !!document.querySelector('.shpn-leave') })); } catch (x) {} });""")
    page.goto(sweep.BASE + 'recruit/index.html?art'); page.wait_for_timeout(5000)
    if not page.evaluate("() => 'CSSViewTransitionRule' in window"): return None   # (an engine without them keeps the old way)
    with page.expect_navigation(timeout=90000):
        page.evaluate("() => { const b = document.querySelector('.shpn-rail .shpn-rhome') || document.querySelector('.shpn-rhome'); b.click(); }")
    page.wait_for_timeout(3000)
    r = page.evaluate("""() => ({ sw: JSON.parse(sessionStorage.getItem('vtg') || 'null'), vt: document.documentElement.classList.contains('shpn-vt'),
      cover: document.documentElement.classList.contains('shpn-asm0') || !!document.querySelector('.shpn-asmc'),
      entrance: document.documentElement.classList.contains('shp-arr') })""")
    if not r['sw']: return 'Fast Recruit -> Dashboard: the switch never left the page'
    if r['sw']['black']: return 'Fast Recruit -> Dashboard: the old screen still fades to black before the switch'
    if not r['sw']['vt'] or not r['vt']: return 'Fast Recruit -> Dashboard: the switch did not blend across (no view transition)'
    if r['cover'] or r['entrance']: return 'the Dashboard still plays its own black cover or entrance on top of the blend'


@guard('ipad')
def fast_recruit_opens_whole_from_the_dashboard(page):
    """Ethan, Dec 13 2026 (v12.13.1): "fast recruit home page stutters when I open it from dashboard". Arriving through the browser's
    blend (html.shpn-vt), the app dropped its cover at once and showed Fast Recruit while it was still building its first screen.
    Opened from the Dashboard (shp_asm) it must stay covered until it is ready and then arrive as one piece, blend or not."""
    PROBE = ('<script>sessionStorage.setItem("shp_asm",String(Date.now()));document.documentElement.classList.add("shpn-vt");window.__cov=0;new MutationObserver(function(){'
             'if(document.querySelector(".shpn-asmc"))window.__cov=1}).observe(document.documentElement,{childList:true,subtree:true});</script>')
    def patch(route):
        r = route.fetch(); b = r.text().replace('<head>', '<head>' + PROBE, 1); route.fulfill(response=r, body=b)
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(1500)
    page.route('**/recruit/index.html*', patch)
    page.goto(sweep.BASE + 'recruit/index.html?art'); page.wait_for_timeout(5000); page.unroute('**/recruit/index.html*')
    r = page.evaluate("() => [window.__cov, document.documentElement.classList.contains('shpn-vt')]")
    if not r[1]: return 'the check could not mark the arrival as a blend'
    if not r[0]: return 'opening Fast Recruit from the Dashboard through a blend showed it before it was built (no cover until ready)'


@guard('ipad duo')
def pinch_shows_the_real_dashboard_behind_soon(page):
    """Ethan, Dec 13 2026: pinching Fast Pitch closed showed a green "Dashboard" sign, not the Dashboard: the real one behind it was only
    loaded 1.5 s after reaching the home screen. It must be on its way within about half a second."""
    page.goto(sweep.BASE + 'pitch/index.html?art', wait_until='commit', timeout=90000); page.wait_for_function("document.documentElement.classList.contains('booted')", timeout=90000)
    page.wait_for_timeout(1300)   # (slow cloud timers: 0.5-1 s here with the fix, 2 s+ before it)
    if not page.evaluate("() => !!document.querySelector('iframe.shpn-peek')"): return "Fast Pitch's home screen had no Dashboard loading behind it 1.3 s after it showed"


@guard('ipad ipad-portrait')
def pinch_to_the_dashboard_never_blinks_black(page):
    """Ethan, Dec 17 2026: "when I pinch to close out of Fast Pitch or Fast Recruit, the Dashboard blinks and stutters". The Dashboard
    showing behind the shrinking app was thrown away a moment after letting go (the home-screen timer saw the app leaving), so the
    screen went black until the real Dashboard loaded; and its top banner had moved on to a later announcement, so the picture
    jumped back to the first on landing. After letting go, the Dashboard behind must stay on screen until the real one takes over,
    and it must wait on the first banner. His screen recording the same evening: "there's 2 master nav bars and it makes it blink. I
    want the master nav bar to stay stationary across all apps": the app's side bar faded out over the Dashboard copy's own (shrunk,
    so offset) bar. The app's bar must stay solid through the pinch and the copy must draw none."""
    for app, ready in (('pitch', "document.documentElement.classList.contains('booted')"), ('recruit', "document.documentElement.getAttribute('data-fr-boot') === 'ready'")):
        page.goto(sweep.BASE + app + '/index.html?art' + ('#recruiting-home' if app == 'recruit' else ''), wait_until='commit', timeout=90000)
        page.wait_for_function(ready, timeout=90000)
        try: page.wait_for_function("() => { const p = document.querySelector('iframe.shpn-peek.ok'); return !!(p && p.contentDocument && p.contentDocument.querySelector('.hfeat .fs')); }", timeout=40000)
        except Exception: return "%s: the Dashboard never loaded behind the home screen" % app
        page.wait_for_timeout(600)
        b = page.evaluate("""() => { const d = document.querySelector('iframe.shpn-peek').contentDocument, f = d.querySelector('.hfeat'), on = d.querySelector('.hfeat .fs.on');
          return [f.classList.contains('paused'), on ? on.dataset.j : null]; }""")
        if not b[0] or b[1] != '0': return "%s: the Dashboard behind the app does not wait on its first banner (paused %s, banner %s), so the picture changes on landing" % (app, b[0], b[1])
        held = []; page.route('**/index.html?pick*', lambda r: held.append(r))   # (the real Dashboard takes its time, like on a slow connection)
        page.evaluate("""() => { const W = innerWidth, H = innerHeight, t = document.getElementById('stage') || document.body;
          const ev = (n, d) => { const e = new Event(n, { bubbles: true, cancelable: true }); e.touches = d ? [{ clientX: W / 2 - d, clientY: H / 2 }, { clientX: W / 2 + d, clientY: H / 2 }] : []; t.dispatchEvent(e); };
          window.__gEnd = () => ev('touchend', 0); ev('touchstart', 200); for (let d = 190; d >= 90; d -= 20) ev('touchmove', d); }""")
        page.wait_for_timeout(250)
        bars = page.evaluate("""() => { const o = s => { const e = document.querySelector(s); return e ? getComputedStyle(e).opacity : '1'; }, d = document.querySelector('iframe.shpn-peek').contentDocument;
          return [o('.shpn-rail'), o('.shpn-rtg'), [...d.querySelectorAll('.shpn-rail, .shpn-rtg, .shpn-rmn')].filter(e => getComputedStyle(e).visibility !== 'hidden').length]; }""")
        page.evaluate("() => __gEnd()")
        if bars[0] != '1' or bars[1] != '1': page.unroute('**/index.html?pick*'); return "%s: the side bar fades during the pinch (opacity %s / %s): it must stay solid and still" % (app, bars[0], bars[1])
        if bars[2]: page.unroute('**/index.html?pick*'); return "%s: the Dashboard behind the app draws its own side bar (%d pieces): two bars show through each other" % (app, bars[2])
        if not page.evaluate("() => document.documentElement.classList.contains('shpn-going')"): page.unroute('**/index.html?pick*'); return "%s: a pinch in on the home screen did not start the way back to the Dashboard" % app
        page.wait_for_timeout(1100)
        r = page.evaluate("() => { const p = document.querySelector('iframe.shpn-peek'); return p ? getComputedStyle(p).visibility + '/' + p.classList.contains('ok') : 'gone'; }")
        card = page.evaluate("() => { const s = document.getElementById('stage'); return s ? +getComputedStyle(s).opacity : 0; }")
        for h in held:
            try: h.fulfill(status=200, content_type='text/html', body='<!doctype html><title>.</title>')   # (the real Dashboard without ?art would sign this test out)
            except Exception: pass
        page.wait_for_timeout(400); page.unroute('**/index.html?pick*')
        if r != 'visible/true': return "%s: after letting go of the pinch the Dashboard behind the app is %s while the real one loads: the screen blinks black" % (app, r)
        if card > .05: return "%s: after letting go of the pinch the shrunken app card stays on the Dashboard (opacity %s) and then vanishes at once: it must fade away into it" % (app, card)
    return None



@guard('ipad ipad-portrait')
def side_bar_stays_solid_when_an_app_opens_from_the_dashboard(page):
    """Ethan, Dec 17 2026: "when you open Fast Pitch and Fast Recruit from Dashboard, the master nav bar fades away and comes back. I
    want it to stay stationary on the screen". A tap on a Dashboard app tile faded the whole page out, side bar included, before the
    app loaded. Only the page under the bar may fade: the bar stays solid, with the app's button lit, until the app takes over.
    The same evening: "the counter stays on page when I go from fast pitch or fast recruit to dashboard, but fades and reappears when
    I go from dashboard to one of the apps": the small Door counter stays solid too, and its note for the app's first frame is written."""
    for app in ('pitch', 'recruit'):
        page.goto(sweep.BASE + 'index.html?pick&art', wait_until='load'); page.wait_for_timeout(3000)
        if not page.evaluate("() => !!document.querySelector('body > .shpn-rail')"): return 'the Dashboard has no side bar on this iPad'
        page.evaluate("() => { localStorage.removeItem('shpc_dpill'); sessionStorage.removeItem('shpc_dpillc'); SHPNav.doorsMin(); }"); page.wait_for_timeout(1500)   # (the small Door counter tile is out)
        if not page.evaluate("() => { const p = document.querySelector('.shpn-dpill'); return !!(p && p.classList.contains('in')); }"): return 'no small Door counter tile on the Dashboard'
        held = []; pat = '**/' + app + '/index.html*'; page.route(pat, lambda r: held.append(r))
        page.evaluate("a => document.querySelector('.card[data-app=\"' + a + '\"]').click()", app)
        page.wait_for_timeout(900)
        r = page.evaluate("""a => { const o = s => { let e = document.querySelector(s), v = 1; for (; e && e.nodeType === 1; e = e.parentElement) { const c = getComputedStyle(e); v *= +c.opacity; if (c.visibility === 'hidden') v = 0; } return +v.toFixed(2); };
          const m = document.querySelector('main.app'), b = document.querySelector('.shpn-rail [data-ra="' + a + '"]');
          return [o('body > .shpn-rail'), o('body > .shpn-rtg'), o('body > .shpn-rmn'), m ? (m.style.opacity === '0' || document.body.style.opacity === '0' ? 0 : 1) : -1,   /* (asked to fade: a slow machine can freeze the page mid-fade once the app starts loading) */ !!(b && b.classList.contains('shpn-ron')), o('.shpn-dpill'), !!sessionStorage.getItem('shpc_dpillc')]; }""", app)
        page.evaluate("() => localStorage.removeItem('shpc_dpill')")
        for h in held:
            try: h.fulfill(status=200, content_type='text/html', body='<!doctype html><title>.</title>')   # (the app itself is not what this checks)
            except Exception: pass
        page.wait_for_timeout(400); page.unroute(pat)
        if not held: return 'a tap on the %s tile did not open the app' % app
        if r[0] != 1 or r[1] != 1 or r[2] != 1: return 'opening %s from the Dashboard fades the side bar (bar %s, hide button %s, menu button %s): it must stay solid' % (app, r[0], r[1], r[2])
        if r[3] > .05: return 'opening %s from the Dashboard no longer fades the page under the side bar (%s)' % (app, r[3])
        if not r[4]: return "opening %s from the Dashboard does not light the app's side bar button before it loads" % app
        if r[5] != 1: return 'opening %s from the Dashboard fades the small Door counter (%s): it must stay on screen like the side bar' % (app, r[5])
        if not r[6]: return 'opening %s from the Dashboard leaves no note of the small Door counter for the app to draw from its first frame' % app
    return None


@guard('ipad ipad-portrait')
def ipad_app_sizes_from_the_settled_window(page):
    """Ethan, Dec 13 2026: "how can we get this fixed permanently?" Safari's own screen units (100vh / 100dvh / 100svh) can hold an
    old size for a moment after a return or iPadOS's snapshot turn (PR 180: the upright 1344 on a sideways screen). On an iPad Home
    Screen app the side bar and the Dashboard must size from the window size the size gate last let through (--shpn-ww / --shpn-wh),
    so a stale unit can't move them."""
    page.add_init_script("""(() => { Object.defineProperty(navigator, 'standalone', { get: () => true });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }); })()""")
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_function("document.readyState === 'complete'", timeout=60000); page.wait_for_timeout(3000)
    r = page.evaluate("() => [getComputedStyle(document.documentElement).getPropertyValue('--shpn-wh').trim(), innerHeight]")
    if r[0] != '%dpx' % r[1]: return 'the iPad app does not hand its settled window height to the layout (--shpn-wh %r, window %d)' % (r[0], r[1])
    M = """() => { const q = s => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top) + '/' + getComputedStyle(e).minHeight + '/' + Math.round(e.offsetHeight) : '-'; };
      return [q('.shpn-rmn'), q('.hero'), q('.cards')].join(' '); }"""
    before = page.evaluate(M)
    page.evaluate("() => document.documentElement.style.setProperty('--shpn-wh', (innerHeight - 120) + 'px')"); page.wait_for_timeout(200)
    moved = page.evaluate(M)
    page.evaluate("() => document.documentElement.style.setProperty('--shpn-wh', innerHeight + 'px')")
    b, m = before.split(' '), moved.split(' ')
    if b[0] == m[0]: return "the side bar's menu button still sizes from Safari's own screen units, not the settled window"
    d = 1 if page.viewport_size['width'] > page.viewport_size['height'] else 2   # (upright, since 2026-12-29: the banner is 16 : 9 of the width, the app tiles take their height from the window)
    if b[d] == m[d] or (d == 2 and b[2].split('/')[2] == m[2].split('/')[2]): return "the Dashboard still sizes from Safari's own screen units, not the settled window"


@guard('ipad ipad-portrait duo')
def birdseye_button_stays_centred_under_the_section_menu(page):
    """2026-12-12: on the camera pages the Bird's-eye view button drifted away from the section menu and slid back (it was placed
    from the menu's half-way spot while the menu slid in, and lagged a turn). Every frame you can see it, once the menu has come to
    rest, it must be centred under the menu: while the page opens and through a turn."""
    SAMPLE = """(ms) => { window.__ftS = []; const t0 = performance.now(); const f = () => { const a = document.getElementById('fpTools'), p = document.getElementById('barRight');
        if (a && p && a.classList.contains('on') && +getComputedStyle(a).opacity > .05) { const A = a.firstChild.getBoundingClientRect(), P = p.getBoundingClientRect();
          let mv = false; try { mv = p.getAnimations().some(x => x.animationName === 'railIn' && x.playState === 'running'); } catch (e) {}
          if (!mv && P.height > P.width) __ftS.push(+((A.left + A.width / 2) - (P.left + P.width / 2)).toFixed(1));
          /* (2026-12-30: upright the menu is a footer pill with room kept at its right end for the button (--sfB, rb.css): the button's middle is level with the pill's, 4 to 24 px right of it, on screen, clear of All Products; the few px each of the two rises while it fades in are its own: resting places are compared) */
          else if (!mv && P.height) { const Q = document.getElementById('prodBtn').getBoundingClientRect(), k = A.width / a.firstChild.offsetWidth, ty = e => { const g = getComputedStyle(e), tr = g.transform; return (new DOMMatrix(tr === 'none' ? '' : tr).f + (parseFloat((g.translate || '').split(' ')[1]) || 0)) * k; }, own = ty(a), pwn = ty(p), gap = A.left - P.right, over = Q.width && A.left < Q.right && A.right > Q.left && A.top - own < Q.bottom && A.bottom - own > Q.top;
            __ftS.push(+((A.top - own + A.height / 2) - (P.top - pwn + P.height / 2) + (gap < 4 || gap > 24 ? 99 : 0) + (A.right > innerWidth ? 99 : 0) + (over ? 99 : 0)).toFixed(1)); } }
        if (performance.now() - t0 < ms) requestAnimationFrame(f); }; requestAnimationFrame(f); }"""
    pitch(page, 'home', 3500)
    page.evaluate(SAMPLE, 5000); page.evaluate("() => { location.hash = '#go=ocp'; }"); page.wait_for_timeout(5300)
    s = page.evaluate("() => window.__ftS")
    if not s: return "the Bird's-eye view button never showed beside the section menu on Outdoor Camera Pro"
    bad = [x for x in s if abs(x) > 1.5]
    if bad: return "while Outdoor Camera Pro opened, the Bird's-eye view button sat up to %.0f px off the menu's centre" % max(map(abs, bad))
    w, h = page.viewport_size['width'], page.viewport_size['height']
    page.evaluate(SAMPLE, 1800); page.set_viewport_size({'width': h, 'height': w}); page.wait_for_timeout(2000)
    s = page.evaluate("() => window.__ftS"); page.set_viewport_size({'width': w, 'height': h})
    bad = [x for x in s if abs(x) > 1.5]
    if bad: return "during a turn the Bird's-eye view button sat up to %.0f px off the menu's centre" % max(map(abs, bad))


@guard('ipad')
def no_merge_markers_in_what_ships(page):
    """2026-12-12: a merge of PR 119 left Git's conflict markers (    helper could not load until PR 141. No file reps run may ever contain them."""
    import re, subprocess
    root = str(sweep.ROOT); bad = []
    files = subprocess.run(['git', 'ls-files', '--', 'index.html', 'sw.js', 'dock.js', 'manifest.webmanifest', 'nav', 'connect', 'pitch', 'recruit'],
                           cwd=root, capture_output=True, text=True).stdout.split()
    pat = re.compile(r'^(<{7} |>{7} |={7}$)', re.M)
    for f in files:
        if not f.endswith(('.js', '.html', '.css', '.json', '.webmanifest')): continue
        try: t = open(Path(root) / f, encoding='utf-8', errors='replace').read()
        except OSError: continue
        if pat.search(t): bad.append(f)
    return ('merge conflict markers left in ' + ', '.join(bad[:5])) if bad else None


@guard('ipad')
def app_version_matches_what_ships(page):
    """2026-12-12 (new): every menu shows the app version (nav/ver.js) so Ethan can tell which build a device runs. The number must be
    the one made from the files that ship: a stale nav/ver.js would name the wrong build."""
    sys.path.insert(0, str(Path(__file__).parent)); import navstamp
    navstamp.ROOT = str(sweep.ROOT)
    cur = navstamp.read_ver(open(Path(sweep.ROOT) / navstamp.VER).read()) if (Path(sweep.ROOT) / navstamp.VER).is_file() else None
    if not cur: return 'nav/ver.js is missing or unreadable: run python3 tools/navstamp.py'
    if cur['h'] != navstamp.app_hash(): return 'nav/ver.js is out of date (v%s): run python3 tools/navstamp.py and commit it' % cur['v']
    return None


@guard('ipad ipad-portrait iphone duo')
def every_menu_ends_with_the_app_version(page):
    """2026-12-12 (new): the Dashboard, Fast Pitch and Fast Recruit menus each end with a small "v<version>" line (nav/shpnav.js verAdd),
    the same number as nav/ver.js, under everything else in the menu and overlapping nothing."""
    want = 'v' + (Path(sweep.ROOT) / 'nav/ver.js').read_text().split("SHP_VER = '")[1].split("'")[0]
    for name, url in (('Dashboard', 'index.html?pick&art'), ('Fast Pitch', 'pitch/index.html?art'), ('Fast Recruit', 'recruit/index.html?art')):
        page.goto(sweep.BASE + url); page.wait_for_timeout(5000)
        page.evaluate("() => SHPNav.open()"); page.wait_for_timeout(1300)
        st = page.evaluate("""(want) => { const v = document.querySelector('.shpn-ver'); if (!v) return 'no version line in the menu';
          if (v.textContent !== want) return 'the menu says ' + v.textContent + ', nav/ver.js says ' + want;
          const r = v.getBoundingClientRect(); if (r.height < 8 || getComputedStyle(v).visibility === 'hidden' || +getComputedStyle(v).opacity < .3) return 'the version line is not visible';
          const menu = v.closest('.shpn-card, #drawer, .dw-panel'); if (!menu) return 'the version line is outside the menu';
          v.scrollIntoView({ block: 'nearest' }); const r2 = v.getBoundingClientRect();
          const hit = document.elementFromPoint(r2.left + Math.min(r2.width, 20) / 2 + 2, r2.top + r2.height / 2);
          if (hit !== v && !v.contains(hit)) return 'the version line is covered by ' + (hit ? hit.tagName + '.' + hit.className : 'nothing');
          const seen = e => { const q = e.getBoundingClientRect(); if (!q.width || !q.height) return null; const h = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return h && (h === e || e.contains(h)) ? q : null; };
          for (const e of menu.querySelectorAll('button, a, span, b, img, svg')) { if (e === v || v.contains(e)) continue; const q = seen(e); if (!q) continue;
            const ox = Math.min(r2.right, q.right) - Math.max(r2.left, q.left), oy = Math.min(r2.bottom, q.bottom) - Math.max(r2.top, q.top);
            if (ox > 1 && oy > 1) return 'the version line overlaps ' + e.tagName + ' (' + (e.textContent || '').trim().slice(0, 30) + ')';
            if (q.top > r2.bottom + 1 && ox > 1 && v.parentNode.contains(e)) return 'something sits under the version line: ' + (e.textContent || '').trim().slice(0, 30); }
          return null; }""", want)
        if st: return name + ': ' + st
    return None


@guard('ipad ipad-portrait iphone')
def dashboard_menu_lists_only_what_the_bar_lacks(page):
    """2026-12-18 (Ethan): the Dashboard menu repeated the apps the side bar already shows. Wherever the bar shows with the menu (iPads,
    the upright iPhone) the menu lists only the apps and Tools that are off the bar; search is a field at the top; Settings sits on the
    bottom line with no title over it. The menu button with the bar hidden brings the bar out with the menu (nav/shpnav.js shpFill)."""
    page.goto(sweep.BASE + 'index.html?pick&art', wait_until='domcontentloaded'); page.wait_for_timeout(2500)
    page.evaluate("() => { localStorage.setItem('shpc_order', JSON.stringify({ rail: ['pitch', 'recruit', 'pulse', 'book', 'con', 'cal', 'forum', 'doors'], railoff: ['book', 'cal'] })); localStorage.setItem('shpc_rail', 'off'); }")
    page.goto(sweep.BASE + 'index.html?pick&art&m=1', wait_until='domcontentloaded'); page.wait_for_timeout(6000)
    page.evaluate("() => { document.querySelectorAll('.pz-sh.on').forEach(e => e.remove()); SHPNav.open(); }"); page.wait_for_timeout(1300)
    st = page.evaluate("""() => { const c = document.querySelector('.shpn-dw.on .shpn-card'); if (!c) return 'the menu did not open';
      const H = document.documentElement, bar = H.classList.contains('shpn-hasrail') || matchMedia('(max-aspect-ratio: 999/1000) and (max-width: 599px)').matches;
      if (H.classList.contains('shpn-hasrail') && !H.classList.contains('shpn-railon')) return 'the menu opened without the side bar';
      const first = c.querySelector('.shpn-mbody > *'); if (!first || !first.classList.contains('shpn-sb')) return 'search is not the field at the top of the menu';
      const apps = [...c.querySelectorAll('.shpn-ap span')].map(e => e.textContent), tools = [...c.querySelectorAll('.shpn-g .shpn-t span')].map(e => e.textContent);
      const wa = bar ? [] : ['Fast Pitch', 'Fast Recruit', 'Pulse', 'Conveyour'], wt = bar ? ['Calendar'] : ['Calendar', 'Contacts', 'Forum', 'Door counter'];
      if (apps.join() !== wa.join()) return 'menu apps ' + apps.join(', ') + ', wanted ' + wa.join(', ');
      if (tools.join() !== wt.join()) return 'menu Tools ' + tools.join(', ') + ', wanted ' + wt.join(', ');
      if ([...c.querySelectorAll('.shpn-lb')].filter(e => /^(Apps|Tools)$/.test(e.textContent)).map(e => e.textContent).join() !== 'Tools') return 'the menu does not list the apps and Tools under one Tools title';
      const set = c.querySelector('.shpn-ft .shpn-set'); if (!set) return 'Settings is not on the bottom line';
      const lb = [...c.querySelectorAll('.shpn-lb')].map(e => e.textContent); if (lb.some(t => /settings/i.test(t))) return 'Settings still has a title';
      if ([...c.querySelectorAll('.shpn-t, .shpn-s')].some(e => /Search|Settings/.test(e.textContent))) return 'Search or Settings is still a tile';
      return null; }""")
    page.evaluate("() => localStorage.removeItem('shpc_order')")
    return st


@guard('ipad iphone')
def coming_back_loads_the_new_version(page):
    """2026-12-12: Ethan had to swipe the Home Screen app closed to get a new version: iOS keeps the page alive, so coming back kept
    running the old one. Coming back to the Dashboard, Fast Pitch or Fast Recruit must reload by itself when nav/ver.js names a newer
    version, at the same place (Fast Pitch's #go= page), but not while something typed is unsent, and only once per version."""
    page.add_init_script("""(() => { let hid = false; window.__setHid = h => { hid = h; };
      Object.defineProperty(Document.prototype, 'hidden', { get: () => hid, configurable: true });
      Object.defineProperty(Document.prototype, 'visibilityState', { get: () => hid ? 'hidden' : 'visible', configurable: true }); })()""")
    away = "() => { window.__old = 1; window.SHP_VER = '0.0.1'; __setHid(true); document.dispatchEvent(new Event('visibilitychange')); }"
    back = "() => { __setHid(false); document.dispatchEvent(new Event('visibilitychange')); }"
    for name, url, wait in (('Dashboard', 'index.html?pick&art', 3000), ('Fast Pitch', 'pitch/index.html?art#go=hub/modes', 5000), ('Fast Recruit', 'recruit/index.html?art', 5000)):
        page.goto(sweep.BASE + url); page.wait_for_timeout(wait)
        page.evaluate("() => sessionStorage.removeItem('shpn_upd')")   # (each app starts as if this version were new to the tab)
        real = page.evaluate("() => window.SHP_VER")
        if not real: return name + ': no app version on the page'
        here = page.evaluate("() => window.fpHere ? fpHere() : location.hash")
        # something typed and not sent: it must wait
        page.evaluate("""() => { const t = document.createElement('textarea'); t.id = '__typed'; t.style.cssText = 'position:fixed;left:40%;top:40%;width:200px;height:60px;z-index:2147483647'; document.body.appendChild(t); t.focus(); }""")
        page.keyboard.type('half a message')   # (typed by a person: only that counts as unsent, Dec 16 2026)
        page.evaluate(away); page.evaluate(back); page.wait_for_timeout(2500)
        if not page.evaluate("() => !!window.__old"): return name + ': reloaded although something typed was not sent'
        page.evaluate("() => document.getElementById('__typed').remove()")
        page.evaluate(away); page.evaluate(back)
        for _ in range(40):   # (WebKit on Linux can take several seconds to leave a page with videos)
            page.wait_for_timeout(500)
            try:
                if not page.evaluate("() => !!window.__old"): break
            except Exception: pass
        page.wait_for_load_state('load'); page.wait_for_timeout(wait)
        st = page.evaluate("() => ({ old: !!window.__old, v: window.SHP_VER, h: window.fpHere ? fpHere() : location.hash, s: location.search })")
        if st['old']: return name + ': coming back did not load the newer version'
        if st['v'] != real: return name + ': reloaded but runs v' + str(st['v'])
        if st['h'] != here: return name + ' reloaded somewhere else (' + str(st['h']) + ', was ' + str(here) + ')'
        if name == 'Dashboard' and 'pick' not in st['s']: return 'the Dashboard reloaded without ?pick (it would jump to the launch app)'
        # the same new version again (a stale copy somewhere): never a second reload
        page.evaluate("() => { window.__old = 1; window.SHP_VER = '0.0.1'; sessionStorage.setItem('shpn_upd', JSON.stringify({ v: '%s', n: 1, t: Date.now() })); }" % real)
        page.evaluate("() => { __setHid(true); document.dispatchEvent(new Event('visibilitychange')); }"); page.evaluate(back); page.wait_for_timeout(2500)
        if not page.evaluate("() => !!window.__old"): return name + ': reloaded twice for the same version'
    return None


@guard('ipad')
def updates_load_while_the_app_stays_open(page):
    """2026-12-16: Ethan still had to force-quit the Home Screen app to see a new version. Boxes the app had filled in itself (or forms
    left in a hidden frame) counted as unsent typing, so coming back never reloaded; and an app left open on screen never asked.
    Now: only what a person typed into a box that is showing holds an update back; an app that stays open asks by itself and
    reloads at a calm moment on a home screen, never in the middle of a pitch page or right after a touch."""
    page.add_init_script("""(() => { let hid = false; window.__setHid = h => { hid = h; };
      Object.defineProperty(Document.prototype, 'hidden', { get: () => hid, configurable: true });
      Object.defineProperty(Document.prototype, 'visibilityState', { get: () => hid ? 'hidden' : 'visible', configurable: true }); })()""")
    def reloaded(secs):
        for _ in range(secs * 2):
            page.wait_for_timeout(500)
            try:
                if not page.evaluate("() => !!window.__old"): return True
            except Exception: pass
        return False
    old = "() => { window.__old = 1; window.SHP_VER = '0.0.1'; sessionStorage.removeItem('shpn_upd'); }"
    # 1. coming back: a box the app filled in, and a form left in a hidden frame, must not hold the update back
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3000)
    page.evaluate("""() => { const i = document.createElement('input'); i.type = 'text'; i.style.cssText = 'position:fixed;left:10px;top:10px;z-index:2147483647'; document.body.appendChild(i); i.value = 'Filled in by the app';
      const f = document.createElement('iframe'); f.style.display = 'none'; document.body.appendChild(f);
      const t = f.contentDocument.createElement('textarea'); f.contentDocument.body.appendChild(t); t.value = 'left in a closed form'; }""")
    page.evaluate(old)
    page.evaluate("() => { __setHid(true); document.dispatchEvent(new Event('visibilitychange')); __setHid(false); document.dispatchEvent(new Event('visibilitychange')); }")
    if not reloaded(20): return 'coming back to the Dashboard did not load the newer version (a box the app filled in held it back)'
    page.wait_for_load_state('load'); page.wait_for_timeout(3000)
    if not page.evaluate("() => !!(window.SHPNav && SHPNav.fresh)"): return 'no SHPNav.fresh on the Dashboard'
    # 2. open on Fast Pitch's home screen, untouched for a while: it loads by itself
    page.goto(sweep.BASE + 'pitch/index.html?art'); page.wait_for_timeout(5000)
    page.evaluate(old); page.evaluate("() => { SHPNav.fresh.calm(); SHPNav.fresh.check(true); }")
    if not reloaded(20): return 'Fast Pitch left open on its home screen did not load the newer version'
    page.wait_for_load_state('load'); page.wait_for_timeout(5000)
    # 3. just touched: it waits
    page.evaluate(old); page.evaluate("() => { dispatchEvent(new PointerEvent('pointerdown')); SHPNav.fresh.check(true); }")
    if reloaded(4): return 'Fast Pitch reloaded for an update right after a touch'
    # 4. in the middle of a pitch page: it waits, even when calm
    pitch(page, 'hub/modes', 5000)
    page.evaluate(old); page.evaluate("() => { SHPNav.fresh.calm(); SHPNav.fresh.check(true); }")
    if reloaded(18): return 'Fast Pitch reloaded for an update in the middle of a pitch page (Smart Hub > Modes)'
    return None


@guard('ipad')
def an_expired_sign_in_ticket_is_renewed_not_an_error(page):
    """2026-12-12 (crash reports #38, #34): an iPad woke after 45 minutes and the Dashboard's next server call went out with a sign-in
    ticket the server had already expired ("Unhandled: JWT expired"). This happens when the renewal right after waking fails on a
    network that is not back yet, so the old ticket is sent. The app must renew the ticket and try once more, quietly."""
    sb = 'https://clnfoxrdymusstlmiepi.supabase.co/'
    seen = {'refresh': 0}
    def server(route):
        r = route.request; u = r.url; auth = r.headers.get('authorization', '')
        if '/auth/v1/token' in u:
            seen['refresh'] += 1
            return route.fulfill(status=200, content_type='application/json',
                                 body='{"access_token":"NEW","refresh_token":"R2","expires_in":3600,"user":{"id":"u1"}}')
        if auth == 'Bearer OLD':
            return route.fulfill(status=401, content_type='application/json', body='{"code":"PGRST303","message":"JWT expired"}')
        if '/rest/v1/profiles' in u or '/rest/v1/people' in u:
            return route.fulfill(status=200, content_type='application/json',
                                 body='[{"id":"u1","name":"Test Rep","email":"t@vivint.com","role":"rep","division":"puma"}]')
        return route.fulfill(status=200, content_type='application/json', body='[]')
    page.route(sb + '**', server)
    page.route(sweep.BASE + '__jwt.html', lambda r: r.fulfill(status=200, content_type='text/html',
               body='<!doctype html><script src="connect/poc/shp-data.js"></script>'))
    page.goto(sweep.BASE + '__jwt.html'); page.wait_for_timeout(300)
    # the ticket this device holds still looks good for 30 minutes, but the server says it ran out (a phone's sleep, a wrong clock)
    page.evaluate("() => localStorage.setItem('shpd_sb', JSON.stringify({ at: 'OLD', rt: 'R1', exp: Date.now() + 1800e3, uid: 'u1' }))")
    r = page.evaluate("""async () => { const D = window.SHPData, out = {};
        try { const m = await D.session(); out.me = !!m; } catch (e) { out.me = 'threw ' + e.message; }
        try { await D.announcements(); out.ann = 'ok'; } catch (e) { out.ann = e.message; }
        return out; }""")
    if r['me'] is not True: return 'signing back in after an expired ticket lost the account (%s)' % r['me']
    if r['ann'] != 'ok': return 'a server call after an expired ticket failed: ' + str(r['ann'])
    if seen['refresh'] != 1: return 'the ticket was renewed %d times (expected once)' % seen['refresh']
    return None


@guard('iphone iphone-landscape')
def birdseye_button_is_fully_on_screen_on_iphones(page):
    """2026-12-12: on an iPhone held sideways the Bird's-eye view button sat above the right end of the section menu, which runs
    past the screen's edge, so the button was half off screen. It must be fully on screen, clear of the edge."""
    pitch(page, 'ocp', 6000)
    r = page.evaluate("""() => { const a = document.getElementById('fpTools'); if (!a || !a.classList.contains('on')) return null;
        const b = a.firstChild.getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom, innerWidth, innerHeight]; }""")
    if not r: return "the Bird's-eye view button doesn't show on Outdoor Camera Pro"
    l, rt, t, bt, W, H = r
    if l < 4 or rt > W - 4 or t < 0 or bt > H: return "the Bird's-eye view button runs off the screen (%d..%d of %d px wide)" % (l, rt, W)
    return None


@guard('iphone-landscape duo')
def yard_sign_photo_fills_the_screen_and_clears_the_switch(page):
    """2026-12-14 (design sweep): on an iPhone held sideways the Yard sign photo stopped short of the screen's left and right edges
    (hard black strips: the sales pages' scroller clipped it), on the opened iPhone Duo black bands showed above and below it, and on
    the iPhone the Sign | In yard switch sat on the sign's big "vivint" lettering. The photo must reach every edge of the app and the
    switch must stay off the sign."""
    pitch(page, 'sign', 5000)
    r = page.evaluate("""() => { const st = document.getElementById('stage').getBoundingClientRect(), W = innerWidth, H = innerHeight, x0 = Math.max(0, st.left);
        const miss = [[x0 + 3, 3], [W - 3, 3], [x0 + 3, H * .5], [W - 3, H * .5], [x0 + 3, H - 3], [W - 3, H - 3], [(x0 + W) / 2, H - 3]]
          .filter(([x, y]) => !document.elementsFromPoint(x, y).some(e => e.closest && e.closest('#p-sign')))
          .map(([x, y]) => Math.round(x) + ',' + Math.round(y));
        const im = document.querySelector('#p-sign .sgn-s img').getBoundingClientRect(), b = document.getElementById('barRight').getBoundingClientRect();
        const sx0 = im.left + im.width * .2, sx1 = im.right - im.width * .2, sy1 = im.top + im.height * .92;
        const over = b.width > 0 && b.left < sx1 && b.right > sx0 && b.top < sy1 && b.bottom > im.top;
        return { miss, over }; }""")
    if r['miss']: return 'the yard sign photo does not reach the edge of the screen at ' + '; '.join(r['miss'])
    if r['over']: return 'the Sign | In yard switch sits on the sign'
    return None




@guard('ipad ipad-portrait duo duo-up iphone iphone-landscape')
def compatibility_grid_is_whole_and_clear_of_the_footer(page):
    """2026-12-14 (design sweep): Fast Pitch > Compatibility ran past the sides of the opened iPhone Duo and iPads, sat against the side
    bar and under All Products and the Vivint wordmark (2026-12-16: also with the side bar hidden). Since the 2026-12-27 redesign the
    page is live gray tiles, not a picture. In both views (By panel, By sensor), side bar shown and hidden: everything wholly on screen
    right of the side bar, ending above All Products and the wordmark, the heading clear of the Back button, every picture loaded, no
    name cut; and the first tile's tap opens its own card."""
    for rail in ('on', 'off'):
        page.evaluate("r => localStorage.setItem('shpc_rail', r)", rail)
        r = _compat_check(page)
        if r: return r + ' (side bar ' + ('shown' if rail == 'on' else 'hidden') + ')'
    return None


def _pitch_via_home(page, where):
    """open a Fast Pitch page from its home screen, so Back shows (side bar hidden: the pages step down under the show / Back row)"""
    page.goto(sweep.BASE + 'pitch/index.html?art'); page.wait_for_timeout(3000)
    page.evaluate("w => { location.hash = '#go=' + w; }", where); page.wait_for_timeout(3500)


def _rb_fits(page, sel):
    """the parts matching sel sit inside the screen (right of the side bar) and above the wordmark / All Products; None when they do"""
    return page.evaluate(r"""sel => { const E = [...document.querySelectorAll(sel)].filter(e => e.offsetHeight); if (!E.length) return 'nothing on the page (' + sel + ')';
      const V = e => e && e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden' ? e.getBoundingClientRect() : null;
      const F = [document.getElementById('barlogo'), ...[...document.querySelectorAll('button, a, div')].filter(e => /^\s*All Products\s*$/.test(e.textContent) && e.offsetWidth < 400)].map(V).filter(r => r && r.top > innerHeight / 2);
      const rail = V(document.querySelector('.shpn-rail')), x0 = rail && rail.right < innerWidth / 3 ? rail.right : 0;
      for (const e of E) { const r = e.getBoundingClientRect(), n = (e.textContent || e.className).trim().slice(0, 24);
        if (r.left < x0 - 1 || r.right > innerWidth + 1 || r.top < 0) return '"' + n + '" runs off the side or top of the page';
        if (F.some(f => f.right > r.left && f.left < r.right && f.top < r.bottom - 1)) return '"' + n + '" runs under the wordmark or All Products'; }
      return null; }""", sel)


def _compat_check(page):
    _pitch_via_home(page, 'compat')
    page.evaluate("() => { try { window.__ptDone && __ptDone(); } catch (e) {} }"); page.wait_for_timeout(1200)
    for view in ('p', 's'):
        page.evaluate("v => { const b = document.querySelector('#cmp .pk-tog [data-cm=\"' + v + '\"]'); b && b.click(); }", view); page.wait_for_timeout(900)
        r = page.evaluate(r"""v => { const c = document.getElementById('cmp'), B = e => e.getBoundingClientRect(); if (!c || !c.firstChild) return 'the Compatibility page is empty';
          const list = c.querySelector('.cmp-s'), tiles = [...c.querySelectorAll(v === 'p' ? '.cmp-b' : '.cmp-t')]; if (tiles.length < (v === 'p' ? 10 : 40)) return 'only ' + tiles.length + ' tiles';
          const on = [...c.querySelectorAll('.pk-tog button')].find(b => b.classList.contains('on')); if (!on || on.dataset.cm !== v) return 'the By panel | By sensor switch did not move';
          const rail = document.querySelector('.shpn-rail'), rr = rail && B(rail).width ? B(rail).right : 0, box = B(c), lr = B(list);
          for (const e of [...tiles, ...c.querySelectorAll('.cmp-h > *, .cmp-key span')]) { const r = B(e); if (r.left < rr - 1 || r.right > innerWidth + 1) return 'runs past the screen or under the side bar: ' + e.textContent.trim().slice(0, 30); }
          if (B(c.querySelector('h2')).top < 0 || lr.bottom > innerHeight + 1) return 'the page is taller than the screen';
          const pill = [...document.querySelectorAll('button, a, div')].find(e => /^\s*All Products\s*$/.test(e.textContent) && B(e).width > 40 && B(e).width < 300);
          if (pill && B(pill).top < lr.bottom - 1 && B(pill).left < lr.right) return 'All Products sits on the tiles';
          const lg = document.getElementById('barlogo'), g = lg && B(lg); if (g && g.width > 0 && g.top > innerHeight / 2 && g.right > lr.left && g.top < lr.bottom - 1) return 'the Vivint wordmark sits on the tiles';
          const h = B(c.querySelector('h2')); for (const b of document.querySelectorAll('.shpn-back, .shpn-rbk, .shpn-rsp, .shpn-rmn')) { const r = B(b), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (r.width && hit && b.contains(hit) && r.left < h.right && r.right > h.left && r.top < h.bottom - 4 && r.bottom > h.top + 4) return 'a corner button sits on the heading'; }
          const bad = [...c.querySelectorAll('img')].filter(i => i.complete && !i.naturalWidth); if (bad.length) return 'missing pictures: ' + bad.map(i => i.getAttribute('src')).slice(0, 3).join(', ');
          const cut = [...c.querySelectorAll('.cmp-t b, .cmp-t small, .cmp-t em, .cmp-c b')].filter(e => { const r = B(e), q = B(e.closest('.cmp-t, .cmp-c')); return r.left < q.left - 1 || r.right > q.right + 1 || r.bottom > q.bottom + 1; }); if (cut.length) return 'names cut or outside their tile: ' + cut.map(e => e.textContent).slice(0, 3).join(', ');
          if (list.scrollHeight > list.clientHeight + 4 && !/gradient/.test(getComputedStyle(list).maskImage || getComputedStyle(list).webkitMaskImage || '')) return 'the list scrolls with no fade';
          return null; }""", view)
        if r: return r + (' (By panel)' if view == 'p' else ' (By sensor)')
        b = page.evaluate("() => { const e = document.querySelector('#cmp .cmp-s [data-cm]'), r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, e.querySelector('b').textContent]; }")
        page.mouse.click(b[0], b[1]); page.wait_for_timeout(900)
        d = page.evaluate("""() => { const m = document.querySelector('#m-compat.on'); if (!m) return null; const r = document.getElementById('cmCard').getBoundingClientRect(), x = m.querySelector('.cmp-x').getBoundingClientRect();
          const l = document.querySelector('.shpn-rail'), rr = l && l.getBoundingClientRect().width ? l.getBoundingClientRect().right : 0;
          return { n: m.querySelector('h2').textContent, ok: r.left >= rr - 1 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1, t: m.querySelectorAll('.cmp-t').length, x: [x.x + x.width / 2, x.y + x.height / 2] }; }""")
        if not d or d['n'] != b[2] or not d['t']: return f'tapping {b[2]} did not open its card'
        if not d['ok']: return f'the {b[2]} card runs off the screen'
        page.mouse.click(*d['x']); page.wait_for_timeout(500)
        if page.evaluate("() => !!document.querySelector('#m-compat.on')"): return 'the X did not close the card'
        if view == 'p':
            page.mouse.click(b[0], b[1]); page.wait_for_timeout(700)
            q = page.evaluate("""() => { const r = document.getElementById('cmCard').getBoundingClientRect(); for (const y of [r.top - 12, r.bottom + 12]) for (const f of [.5, .3, .7]) { const x = r.left + r.width * f, e = document.elementFromPoint(x, y); if (e && e.id === 'm-compat') return [x, y]; } return null; }""")
            if not q: return 'no dim area to tap around the card'
            page.touchscreen.tap(*q); page.wait_for_timeout(500)
            if page.evaluate("() => !!document.querySelector('#m-compat.on')"): return 'tapping outside the card did not close it'
    return None


@guard('ipad ipad-portrait iphone')
def gives_back_picture_ends_above_the_vivint_wordmark(page):
    """2026-12-17 (design sweep): Fast Pitch > Vivint Gives Back with the side bar hidden ran its picture and its white "at a glance" card
    under the white Vivint wordmark. Rebuilt from live pieces 2026-12-27: the photo and the four number tiles must still end above the
    wordmark and All Products, side bar shown and hidden, and the photo must fill its frame."""
    for rail in ('off', 'on'):
        page.evaluate("r => localStorage.setItem('shpc_rail', r)", rail)
        _pitch_via_home(page, 'gives')
        page.evaluate("() => { try { window.__ptDone && __ptDone(); } catch (e) {} }"); page.wait_for_timeout(1200)
        r = page.evaluate("() => { const pg = document.getElementById('p-gives'), im = pg.querySelector('.gvb-ph img'); if (!im || !im.naturalWidth) return 'no Gives Back photo';"
            " if (pg.querySelectorAll('.gvb-g section').length !== 4) return 'the four numbers are not all there'; return null; }") or _rb_fits(page, '#p-gives .gvb-ph, #p-gives .gvb-g section')
        if r: return r + ', side bar ' + rail
    return None


@guard('ipad ipad-portrait')
def comparison_and_agreement_end_above_the_footer_row(page):
    """2026-12-16 (design sweep): with the side bar hidden, Fast Pitch > Comparison on an upright iPad ran its last row (App rating)
    under the Vivint wordmark and All Products (12 rows of 104 on a shorter stage), and the Purchase & Service Agreement's document
    on a landscape iPad ran its last signature line under All Products. The table must end above the footer row (bar shown and
    hidden); the agreement's scroller must fade out above the footer row on landscape iPads."""
    land = page.viewport_size['width'] > page.viewport_size['height']
    for rail in ('on', 'off'):
        page.evaluate("r => localStorage.setItem('shpc_rail', r)", rail)
        side = ' (side bar ' + ('shown' if rail == 'on' else 'hidden') + ')'
        _pitch_via_home(page, 'comparisons')
        r = page.evaluate("""() => { const t = document.getElementById('cmpT'), p = document.getElementById('prodBtn'), l = document.getElementById('barlogo');
            if (!t || !p) return 'no comparison table or All Products'; const b = t.getBoundingClientRect().bottom;
            const h = [...document.querySelectorAll('#p-comparisons h1, #p-comparisons h2, #p-comparisons .h')].find(e => e.getBoundingClientRect().width && !t.contains(e));   /* (2026-12-27: a style name shared with the new Compatibility page would have pulled the table over its heading) */
            if (getComputedStyle(t).display !== 'table') return 'the comparison table is not laid out as a table (' + getComputedStyle(t).display + ')';
            if (h && t.getBoundingClientRect().top < h.getBoundingClientRect().bottom - 2) return 'the comparison table runs over its heading';
            const tops = [p, l].filter(e => e && e.getBoundingClientRect().width > 0).map(e => e.getBoundingClientRect().top);
            if (b > Math.min(...tops) - 2) return 'the comparison table ends at ' + Math.round(b) + ' px, under the footer row (' + Math.round(Math.min(...tops)) + ' px)';
            return null; }""")
        if r: return r + side
        if not land: continue
        _pitch_via_home(page, 'psa')
        r = page.evaluate("""() => { const d = document.querySelector('#p-psa .psa-doc'), p = document.getElementById('prodBtn'); if (!d || !p) return 'no agreement scroller or All Products';
            const cs = getComputedStyle(d), m = cs.webkitMaskImage || cs.maskImage || ''; if (!/gradient/.test(m)) return 'the agreement does not fade out above the footer row';
            const r = d.getBoundingClientRect(), k = r.height / d.offsetHeight, end = r.bottom - 68 * k;
            if (end > p.getBoundingClientRect().top + 2) return 'the agreement is still visible under All Products (fade ends at ' + Math.round(end) + ' px)';
            return null; }""")
        if r: return r + side
    return None


@guard('iphone-landscape')
def phone_sideways_footer_has_a_soft_floor(page):
    """2026-12-14 (design sweep): on an iPhone held sideways Fast Pitch's footer row (menu + logo, Tiles | 3D Home | PreView, the
    section menu, Bird's-eye view) had no backdrop, so page text (Doorbell Specs, Outdoor Camera History) ran right through its
    labels. A soft black floor (#bar::after, lp/lp.css) must sit under the whole row, reaching above every footer button, and be
    opaque at the labels' level."""
    for where in ('dbcp/specs', 'ocp/hist'):
        pitch(page, where, 5000)
        r = page.evaluate("""() => { const bar = document.getElementById('bar'), a = getComputedStyle(bar, '::after');
            if (!document.querySelector('#stage.phl')) return 'not the phone-landscape layout';
            if (a.content === 'none' || !/gradient/.test(a.backgroundImage)) return 'no soft floor behind the footer row';
            const br = bar.getBoundingClientRect(), k = br.height / bar.offsetHeight, top = br.bottom - parseFloat(a.height) * k;
            const els = ['#barRight', '#tourBack', '#hmode', '#fpTools'].map(s => document.querySelector(s)).filter(e => e && e.offsetWidth && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0);
            const hi = Math.min(...els.map(e => e.getBoundingClientRect().top));
            if (top > hi - 4) return 'the floor starts at ' + Math.round(top) + ' px, below the top of a footer button (' + Math.round(hi) + ' px)';
            return null; }""")
        if r: return where + ': ' + r
    return None


@guard('iphone-landscape')
def phone_sideways_buyouts_fit_above_the_footer(page):
    """2026-12-17 (design sweep): on an iPhone held sideways, Fast Pitch > Buyouts' step 3 ("Receive a Visa gift card...") sat
    under the menu + logo pill and the $1,000 gift card ran into the footer with the $ pill on it. All three steps and the card
    must end above the top of every footer button (lp/lp.css)."""
    pitch(page, 'buyouts', 5000)
    return page.evaluate("""() => { if (!document.querySelector('#stage.lps')) return 'not the phone-landscape sales layout';
        const R = e => e.getBoundingClientRect(), bar = document.getElementById('bar');
        const btns = [...bar.querySelectorAll('button')].filter(e => e.offsetWidth && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0);
        const pill = getComputedStyle(bar, '::before'), k = R(bar).height / bar.offsetHeight;
        let hi = Math.min(...btns.map(e => R(e).top)); if (pill.content !== 'none') hi = Math.min(hi, R(bar).bottom - (6 + parseFloat(pill.height)) * k);
        for (const [s, n] of [['#p-buyouts .step:nth-child(3) p', 'step 3'], ['#p-buyouts .gcard', 'the gift card']]) { const e = document.querySelector(s); if (!e) return 'no ' + n;
          if (R(e).bottom > hi - 2) return n + ' ends at ' + Math.round(R(e).bottom) + ' px, under the footer row (' + Math.round(hi) + ' px)'; }
        return null; }""")


@guard('iphone')
def ocp_specs_switches_clear_of_birdseye_button(page):
    """2026-12-14 (design sweep): on an upright iPhone, Outdoor Camera Pro > Specs, the Hardware | Specs switch ran under the round
    Bird's-eye view button (it read "Spec..."). Both switches (w/o | w/ Spotlight and Hardware | Specs) must sit inside the screen,
    clear of the button and of each other."""
    pitch(page, 'ocp', 4000)
    page.evaluate("""() => { const b = [...document.querySelectorAll('#barRight button')].find(b => Object.values(b.dataset).includes('specs')); if (b) b.click(); }""")
    page.wait_for_timeout(3000)
    r = page.evaluate("""() => { const sec = [...document.querySelectorAll('#p-ocp .otab')].find(s => s.dataset.t === 'specs'); if (!sec) return 'no Specs section';
        const R = e => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        const sw = [...sec.querySelectorAll(':scope>.fsp')].map(R).filter(r => r.width); if (sw.length < 2) return 'the two switches are not on Specs';
        for (const r of sw) if (r.left < 4 || r.right > innerWidth - 4) return 'a switch runs off the screen (' + Math.round(r.left) + '..' + Math.round(r.right) + ')';
        if (hit(sw[0], sw[1])) return 'the two switches overlap';
        const ft = document.getElementById('fpTools'); if (ft && ft.classList.contains('on')) { const b = R(ft.firstChild);
          for (const r of sw) if (hit(r, b)) return "the Bird's-eye view button sits on a switch"; }
        return null; }""")
    return r


@guard('duo')
def duo_recruit_star_stays_under_guide(page):
    """2026-12-12: on the opened iPhone Duo held sideways (side bar hidden), Fast Recruit's star on 3 Year Plan kept drifting down
    away from Guide, a step every second or so. hdrRow's duoFav measured the star while its 0.6s slide was still running and
    added the difference again, so it chased its own animation. With the bar hidden and shown, the star must sit still just
    under Guide on 3 Year Plan and on Retirement calculator."""
    for rail in ('off', 'on'):
        page.evaluate("r => localStorage.setItem('shpc_rail', r)", rail)
        page.goto(sweep.BASE + 'recruit/index.html?art&sim=ipad&safe=0,0,20,0'); page.wait_for_timeout(4000)
        for hs, sec in (('3-year-plan', 'three-year-plan'), ('retirement-calculator', 'wealth-multiplier')):
            page.evaluate("a => { location.hash = '#' + a; }", hs); page.wait_for_timeout(2500)
            tops = []
            for i in range(14):
                page.wait_for_timeout(450)
                t = page.evaluate("""(sec) => { const L = [...document.querySelectorAll('.layer')].find(l => !l.__ghost && l.querySelector('#sec-' + sec));
                  const s = L && L.querySelector('#sec-' + sec + ' > .favpin > .favw .fstar'); if (!s) return null;
                  const g = [...L.querySelectorAll('[aria-label="Open the recruiting guide"]')].find(e => e.getBoundingClientRect().width > 0);
                  return [s.getBoundingClientRect().top, g ? g.getBoundingClientRect().bottom : null]; }""", sec)
                if not t: return 'no star on ' + sec + ' (side bar ' + ('shown' if rail == 'on' else 'hidden') + ')'
                tops.append(t)
            ys = [t[0] for t in tops[4:]]
            if max(ys) - min(ys) > 1.5: return 'the star moves by itself on %s (%d to %d px, side bar %s)' % (sec, min(ys), max(ys), 'shown' if rail == 'on' else 'hidden')
            if rail == 'off' and tops[-1][1] is not None and not (0 <= tops[-1][0] - tops[-1][1] <= 20):
                return 'the star is not just under Guide on %s (%d px below it)' % (sec, tops[-1][0] - tops[-1][1])
    return None


@guard('iphone')
def forum_topic_row_fades_where_it_has_more(page):
    """2026-12-14 (design sweep): on an upright iPhone the Forum card's topic chips (All, General, Sales, Recruiting, Products...)
    were cut mid-word at the card's right edge with a hard line, so the row looked broken, not scrollable. The row must fade out
    softly at an end that has more chips (right at first, both ends mid-way, left at the end) and not where it has none."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3000)
    page.evaluate("() => window.shpcForum && shpcForum.open()"); page.wait_for_timeout(1500)
    q = """() => { const t = document.querySelector('.fm-feed .fm-tp'); if (!t) return null;
        const c = getComputedStyle(t), m = c.webkitMaskImage || c.maskImage || '';
        return [t.scrollWidth - t.clientWidth, parseFloat(c.getPropertyValue('--fmFL')) || 0, parseFloat(c.getPropertyValue('--fmFR')) || 0, /gradient/.test(m)]; }"""
    r = page.evaluate(q)
    if not r: return 'no topic row in the Forum'
    if r[0] <= 2: return 'the topic row fits on an iPhone (nothing to check: more topics?)'
    if not r[3]: return 'the topic row has no fade mask'
    if r[1] > 0 or r[2] <= 0: return 'at the start the row should fade on the right only (left %s px, right %s px)' % (r[1], r[2])
    page.evaluate("() => { document.querySelector('.fm-feed .fm-tp').scrollLeft = 9999; }"); page.wait_for_timeout(600)
    r = page.evaluate(q)
    if r[1] <= 0 or r[2] > 0: return 'scrolled to the end the row should fade on the left only (left %s px, right %s px)' % (r[1], r[2])
    return None


@guard('iphone')
def calendar_event_chips_fade_where_they_have_more(page):
    """2026-12-16 (design sweep): on an upright iPhone the Calendar Tool's running-now chips ("Fast Start: DTH to Dec 31",
    "Fast Start: G...") were cut mid-word at the card's right edge with a hard line. The row must fade out softly at an end that
    has more chips (right at first, left once scrolled to the end) and not where it has none, like the Forum's topic row."""
    page.clock.set_fixed_time('2026-12-16T12:00:00-07:00')   # (the month this was seen in: its running events overflow the row. In January they fit, and there was nothing to check)
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(4000)
    page.evaluate("() => shpcGo('shp:cal')"); page.wait_for_timeout(2500)
    q = """() => { const t = document.querySelector('.wov .ongo'); if (!t || !t.offsetWidth) return null;
        const c = getComputedStyle(t), m = c.webkitMaskImage || c.maskImage || '';
        return [t.scrollWidth - t.clientWidth, parseFloat(c.getPropertyValue('--ogFL')) || 0, parseFloat(c.getPropertyValue('--ogFR')) || 0, /gradient/.test(m)]; }"""
    r = page.evaluate(q)
    if not r: return 'no event chip row in the Calendar Tool'
    if r[0] <= 2: return 'the event chips fit on an iPhone (nothing to check: fewer running events this month?)'
    if not r[3]: return 'the event chip row has no fade mask'
    if r[1] > 0 or r[2] <= 0: return 'at the start the row should fade on the right only (left %s px, right %s px)' % (r[1], r[2])
    page.evaluate("() => { document.querySelector('.wov .ongo').scrollLeft = 9999; }"); page.wait_for_timeout(600)
    r = page.evaluate(q)
    if r[1] <= 0 or r[2] > 0.5: return 'scrolled to the end the row should fade on the left only (left %s px, right %s px)' % (r[1], r[2])
    return None


@guard('ipad iphone duo-up')
def sign_in_is_vivint_email_and_a_code_no_passwords(page):
    """Ethan, Dec 17 2026: people typed any made-up @vivint.com address with a password and got in, and the reset link "just signed
    me in". His rule: no passwords at all. Signing in and creating an account are the Vivint email plus a 6-digit code sent to that
    inbox (Supabase /otp, then /verify); sign-in never makes an account; nothing asks for, changes or resets a password; the
    sign-in email cannot be changed in Account settings (a code to that inbox is the whole sign-in)."""
    import json, base64
    me = '11111111-1111-4111-8111-111111111111'
    jwt = 'x.' + base64.urlsafe_b64encode(json.dumps({'sub': me}).encode()).decode().rstrip('=') + '.y'
    seen = []
    def fake(r):
        u = r.request.url; hd = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'}
        if r.request.method == 'OPTIONS': return r.fulfill(status=200, headers=hd)
        body = r.request.post_data or ''
        if '/auth/v1/' in u: seen.append((u.split('/auth/v1/')[1].split('?')[0], body))
        if '/auth/v1/otp' in u and 'nobody@' in body:
            return r.fulfill(status=422, headers=hd, content_type='application/json', body='{"code":422,"error_code":"otp_disabled","msg":"Signups not allowed for otp"}')
        if '/auth/v1/token' in u and renew[0] != 200:
            return r.fulfill(status=renew[0], headers=hd, content_type='application/json', body='{"code":%d,"error_code":"refresh_token_not_found","msg":"Invalid Refresh Token: Refresh Token Not Found"}' % renew[0])
        if '/auth/v1/verify' in u or '/auth/v1/token' in u:
            return r.fulfill(status=200, headers=hd, content_type='application/json', body=json.dumps({'access_token': jwt, 'refresh_token': 'r', 'expires_in': 3600, 'user': {'id': me}}))
        if '/auth/v1/' in u: return r.fulfill(status=200, headers=hd, content_type='application/json', body='{}')
        if '/rest/v1/profiles' in u:
            return r.fulfill(status=200, headers=hd, content_type='application/json', body=json.dumps([{'id': me, 'name': 'Test Rep', 'email': 't@vivint.com', 'division': 'evolution', 'role': 'rep', 'badge': 'A12345',
                'disabled': False, 'apps': {}, 'watch': [], 'avatar_v': None, 'phone': '8015550123'}]))
        return r.fulfill(status=200, headers=hd, content_type='application/json', body='[]')
    page.context.route('https://*.supabase.co/**', fake)
    renew = [200]
    F = 'form.pz-f[data-mode]'
    mode = "() => { const f = document.querySelector('.pz-in.on form.pz-f[data-mode]'); return f && f.offsetWidth ? f.dataset.mode : null; }"
    pw = "() => [...document.querySelectorAll('input[type=password], [data-v=forgot], [data-r=pw]')].filter(e => e.offsetWidth).length"
    page.goto(sweep.BASE + 'index.html?pick&signin'); page.wait_for_timeout(500)
    page.evaluate("() => localStorage.clear()")
    page.goto(sweep.BASE + 'index.html?pick&signin'); page.wait_for_timeout(3500)
    if page.evaluate(mode) == 'hs': page.click(F + ' [data-v=in]'); page.wait_for_timeout(500)   # (Safari on an iPhone / iPad: the Home Screen steps come first, see sign_in_asks_for_the_home_screen_app_first)
    if page.evaluate(mode) != 'in': return 'no sign-in screen when signed out'
    if page.evaluate(pw): return 'the sign-in screen still asks for a password or offers Forgot password'
    # an email with no account: on to Create an account, never a new account by itself
    page.fill(F + ' [name=email]', 'nobody@vivint.com'); page.click(F + ' .pz-go2'); page.wait_for_timeout(1500)
    if not any(a == 'otp' and '"create_user":false' in b.replace(' ', '') for a, b in seen): return 'sign-in did not ask the server for a code with create_user false'
    if page.evaluate(mode) != 'up': return 'an email with no account does not lead to Create an account (it shows %s)' % page.evaluate(mode)
    if page.evaluate(pw): return 'Create an account still asks for a password'
    # create an account: the form, then the code
    del seen[:]
    page.fill(F + ' [name=first]', 'Test'); page.fill(F + ' [name=last]', 'Rep'); page.fill(F + ' [name=email]', 't@vivint.com'); page.fill(F + ' [name=phone]', '8015550123')
    page.fill(F + ' [name=badge]', 'A12345'); page.click(F + ' [data-div]'); page.click(F + ' .pz-go2'); page.wait_for_timeout(1500)
    up = [b.replace(' ', '') for a, b in seen if a == 'otp']
    if not up or '"create_user":true' not in up[0] or 'TestRep' not in up[0] or 'password' in up[0]: return 'Create an account did not ask for a code for a new account with the profile fields (%s)' % (up[:1] or page.evaluate("() => (document.querySelector('.pz-err.on') || {}).textContent"))
    if page.evaluate(mode) != 'code': return 'Create an account does not go on to the code screen'
    # sign in: the email, then the code signs you in
    page.click(F + ' [data-v=in]'); page.wait_for_timeout(400); del seen[:]
    page.fill(F + ' [name=email]', 't@vivint.com'); page.click(F + ' .pz-go2'); page.wait_for_timeout(1500)
    if page.evaluate(mode) != 'code': return 'the email does not lead to the code screen (it shows %s)' % page.evaluate(mode)
    if any(a in ('token', 'signup', 'recover') for a, b in seen): return 'signing in still uses a password call: %s' % [a for a, b in seen]
    box = page.evaluate("() => { const i = document.querySelector('.pz-in.on [name=code]').getBoundingClientRect(); return [i.left, i.right, i.top, i.bottom, innerWidth, innerHeight]; }")
    if box[0] < 0 or box[1] > box[4] + 1 or box[2] < 0 or box[3] > box[5]: return 'the code box is off the screen: %s' % box
    page.fill(F + ' [name=code]', '123456'); page.wait_for_timeout(3500)
    if not any(a == 'verify' and '123456' in b and '"email"' in b for a, b in seen): return 'the 6-digit code was not checked with the server'
    if page.evaluate(mode): return 'a good code does not sign you in (still on the %s screen)' % page.evaluate(mode)
    # crash #126 (Dec 18 2026): the code screen handed the Dashboard the server's raw profile row instead of the signed-in person, so
    # the Dashboard stopped on 'ME.access.apps' right after a good code. Signed in means the Dashboard finished starting (it notes who you are)
    if (page.evaluate("() => { try { return JSON.parse(localStorage.getItem('shpc_me')).id; } catch (e) { return null; } }") != me):
        return 'after a good code the Dashboard did not finish starting (crash #126: ME.access.apps)'
    # signed in: Account settings has no password and no email change
    page.evaluate("() => { const b = document.querySelector('.pz-sh .x, .a2-x'); }")
    page.goto(sweep.BASE + 'index.html?pick#account'); page.wait_for_timeout(5000)
    rows = page.evaluate("() => [...document.querySelectorAll('.pz-acct .pz-arow')].map(r => r.dataset.r)")
    if not rows: return 'Account settings did not open'
    if 'pw' in rows or page.evaluate("() => document.querySelectorAll('.pz-acct input[type=password], .pz-acct [name=email]').length"): return 'Account settings still has a password or an email change (%s)' % rows
    # the sign-in runs out: only the server ending it signs the device out, never a server having a bad minute
    old = "() => { const s = JSON.parse(localStorage.getItem('shpd_sb')); s.exp = Date.now() - 1000; localStorage.setItem('shpd_sb', JSON.stringify(s)); }"
    renew[0] = 503; page.evaluate(old); page.goto(sweep.BASE + 'index.html?pick&signin'); page.wait_for_timeout(4000)
    if page.evaluate(mode) or not page.evaluate("() => !!localStorage.getItem('shpd_sb')"): return 'a server error while renewing the sign-in signed the person out (they would need a new emailed code)'
    renew[0] = 400; page.evaluate(old); page.goto(sweep.BASE + 'index.html?pick&signin'); page.wait_for_timeout(4000)
    if page.evaluate(mode) != 'in': return 'a sign-in the server ended still opens the app (it shows %s)' % (page.evaluate(mode) or 'the Dashboard')
    return None


@guard('ipad iphone desktop')
def sign_in_asks_for_the_home_screen_app_first(page):
    """Ethan, Dec 18 2026: "people are being logged out repeatedly to verify". The server was not ending sign-ins: on an iPhone or iPad
    the Home Screen app keeps its own saved sign-in, apart from Safari's, so a rep who signed in in Safari and then added the app had to
    get a second emailed code (6 of the 8 repeat sign-ins since codes went live). In Safari on an iPhone / iPad the sign-in screen now
    starts with the Add to Home Screen steps, with signing in there one tap away; the Home Screen app and computers go straight to
    the email box."""
    def fake(r):
        hd = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'}
        return r.fulfill(status=200, headers=hd, content_type='application/json', body='[]' if '/rest/v1/' in r.request.url else '{}')
    page.context.route('https://*.supabase.co/**', fake)
    mode = "() => { const f = document.querySelector('.pz-in.on form.pz-f[data-mode]'); return f && f.offsetWidth ? f.dataset.mode : null; }"
    def fresh():
        page.goto(sweep.BASE + 'index.html?pick&signin'); page.wait_for_timeout(500); page.evaluate("() => localStorage.clear()")
        page.goto(sweep.BASE + 'index.html?pick&signin'); page.wait_for_timeout(3500); return page.evaluate(mode)
    ios = page.evaluate("() => /iPad|iPhone/.test(navigator.userAgent)")
    m = fresh()
    if not ios: return None if m == 'in' else 'a computer does not start on the email box (it shows %s)' % m
    if m != 'hs': return 'Safari on an iPhone / iPad starts on %s, not the Add to Home Screen steps: signing in here and then adding the app costs a second emailed code' % m
    st = page.evaluate("""() => { const f = document.querySelector('.pz-in.on form.pz-f'), li = [...f.querySelectorAll('.pz-a2s li')], b = f.querySelector('[data-v=in]'), c = document.querySelector('.pz-in.on .pz-ic');
      if (li.length !== 3 || !/Add to Home Screen/.test(f.textContent)) return 'the Add to Home Screen steps are missing';
      if (f.querySelector('input')) return 'the Home Screen step already asks for something';
      if (!b || !b.offsetWidth) return 'no way to sign in in the browser instead';
      for (const e of [...li, b]) { const r = e.getBoundingClientRect(); if (r.left < 0 || r.right > innerWidth + 1 || r.top < 0) return 'part of the Home Screen step is off the screen'; }
      const r = b.getBoundingClientRect(); if (r.bottom > innerHeight && c.scrollHeight <= c.clientHeight + 1 && document.scrollingElement.scrollHeight <= innerHeight + 1) return 'the button to sign in here is below the screen and nothing scrolls';
      return null; }""")
    if st: return st
    page.click('.pz-in.on form.pz-f [data-v=in]'); page.wait_for_timeout(500)
    if page.evaluate(mode) != 'in' or not page.evaluate("() => { const i = document.querySelector('.pz-in.on [name=email]'); return !!(i && i.offsetWidth); }"): return 'Sign in here does not open the email box'
    # the Home Screen app itself: straight to the email box
    page.add_init_script("Object.defineProperty(navigator, 'standalone', { get: () => true })")
    m = fresh()
    if m != 'in': return 'the Home Screen app does not start on the email box (it shows %s)' % m
    return None


@guard('ipad')
def outside_email_the_owner_allowed_signs_in(page):
    """Ethan, Dec 20 2026: an outside developer with no Vivint email needs a beta sign-in. An owner allows his email in the database
    (supabase/outside-emails.sql, table email_allow); the server answers rpc shp_my_email_ok. An allowed outside email must open the
    apps (no "Use your Vivint email" card, shp_gate.bad false); any other outside email still gets that card and is sent back from the apps."""
    import json, base64
    me = '11111111-1111-4111-8111-111111111111'
    jwt = 'x.' + base64.urlsafe_b64encode(json.dumps({'sub': me}).encode()).decode().rstrip('=') + '.y'
    ok = [True]
    def fake(r):
        u = r.request.url; hd = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'}
        if r.request.method == 'OPTIONS': return r.fulfill(status=200, headers=hd)
        if '/rest/v1/rpc/shp_my_email_ok' in u: return r.fulfill(status=200, headers=hd, content_type='application/json', body=json.dumps(ok[0]))
        if '/auth/v1/' in u: return r.fulfill(status=200, headers=hd, content_type='application/json', body=json.dumps({'access_token': jwt, 'refresh_token': 'r', 'expires_in': 3600, 'user': {'id': me}}))
        if '/rest/v1/profiles' in u:
            return r.fulfill(status=200, headers=hd, content_type='application/json', body=json.dumps([{'id': me, 'name': 'Test Dev', 'email': 'dev@example.com', 'division': 'evolution', 'role': 'rep', 'badge': 'A12345',
                'disabled': False, 'apps': {}, 'watch': [], 'avatar_v': None, 'phone': '8015550123'}]))
        return r.fulfill(status=200, headers=hd, content_type='application/json', body='[]')
    page.context.route('https://*.supabase.co/**', fake)
    sess = "() => { localStorage.clear(); localStorage.setItem('shpd_sb', JSON.stringify({ at: '%s', rt: 'r', exp: Date.now() + 3600e3, uid: '%s' })); }" % (jwt, me)
    card = "() => { const s = document.querySelector('.pz-sh.pz-must'); return !!(s && s.offsetWidth); }"
    bad = "() => { try { return !!JSON.parse(localStorage.getItem('shp_gate')).bad; } catch (e) { return null; } }"
    for allowed in (True, False):
        ok[0] = allowed
        page.goto(sweep.BASE + 'index.html?pick'); page.wait_for_timeout(300); page.evaluate(sess)
        page.goto(sweep.BASE + 'index.html?pick'); page.wait_for_timeout(4500)
        if allowed and page.evaluate(card): return 'an outside email the owner allowed is still told to use a Vivint email'
        if allowed and page.evaluate(bad) is not False: return 'an allowed outside email is still sent back from Fast Pitch / Fast Recruit (shp_gate.bad)'
        if not allowed and not page.evaluate(card): return 'an outside email nobody allowed is no longer told to use a Vivint email'
        if not allowed and page.evaluate(bad) is not True: return 'an outside email nobody allowed can open Fast Pitch / Fast Recruit (shp_gate.bad is not set)'
    return None


@guard('ipad')
def no_outside_email_form_in_fast_recruit(page):
    """Ethan, Dec 20 2026: Fast Recruit still carried an old third-party email form (web3forms) whose key emailed Ethan's personal
    inbox, in a public repo that outside developers now work in. Reports go through SHPFeedback only; no such form, key or address
    may come back in Fast Recruit's source or built page."""
    import re
    for f in ('recruit/src/index.src.html', 'recruit/index.html'):
        t = (sweep.ROOT / f).read_text()
        if re.search(r'web3forms|access_key|@gmail\.com', t, re.I): return f + ' sends reports through an outside email form again'
    return None


@guard('ipad')
def profile_photos_download_only_once(page):
    """Dec 12 2026: Supabase went over its download limit. Every people list carried every profile photo (8,000 lists a day) and the
    announcement photos were downloaded again on every open. Lists must carry only avatar_v, photos come once from people_avatars and
    stay on the device, the list is asked for once per page load, and sw.js keeps ann-files photos.
    Dec 18 2026: still over, now from the list itself (every page and Tool card downloaded all 491 people, ~3,900 times a day). The list
    and the permission rules are kept on the device (SB.sync) and the next page load asks only for rows changed since (updated_at=gt.)."""
    import json
    sw = (sweep.ROOT / 'sw.js').read_text()
    if 'ann-files' not in sw or 'annPhoto' not in sw: return 'sw.js no longer keeps announcement photos (ann-files) on the device'
    me, ot, ph = '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'data:image/jpeg;base64,' + 'A' * 4000
    log = []
    def row(i, n): return {'id': i, 'name': n, 'division': 'evolution', 'role': 'rep', 'disabled': False, 'last_seen': None, 'created_at': None, 'reports_to': None, 'avatar_v': 'abc123abc123', 'updated_at': '2026-12-18T02:00:00+00:00'}
    def fake(r):
        u = r.request.url; log.append(u if r.request.method != 'HEAD' else 'HEAD ' + u.replace('/rest/v1/', '/')); hd = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'Content-Range'}
        # (like PostgREST: a count covers only the rows a filter keeps; a HEAD with no filter gives the whole count)
        # (and like Supabase: the total after the slash only when the request asks for count=exact, else "0-1/*")
        if r.request.method == 'HEAD':
            n = 1 if 'perm_rules' in u else 2
            return r.fulfill(status=200, headers=dict(hd, **{'content-range': ('0-%d/%d' % (n - 1, n)) if 'count=exact' in (r.request.headers.get('prefer') or '') else '0-%d/*' % (n - 1)}), body='')
        if 'updated_at=gt.' in u: return r.fulfill(status=200, headers=dict(hd, **{'content-range': '*/0'}), content_type='application/json', body='[]')
        if '/rest/v1/perm_rules' in u: return r.fulfill(status=200, headers=hd, content_type='application/json', body=json.dumps([{'feature': 'x', 'scope': 'role:rep', 'allowed': True, 'updated_at': '2026-12-18T02:00:00+00:00', 'updated_by': None}]))
        if r.request.method == 'OPTIONS': return r.fulfill(status=200, headers=hd)
        if '/rest/v1/profiles' in u:
            if 'select=*' in u: return r.fulfill(status=400, headers=hd, content_type='application/json', body='{"message":"the list asked for every column (photos too)"}')
            return r.fulfill(status=200, headers=hd, content_type='application/json', body=json.dumps([dict(row(me, 'Test Rep'), email='t@vivint.com', apps={}, watch=[])]))
        if '/rest/v1/people_avatars' in u:
            ids = u.split('id=in.(')[1].split(')')[0].split(',')
            return r.fulfill(status=200, headers=hd, content_type='application/json', body=json.dumps([{'id': i, 'avatar': ph, 'avatar_v': 'abc123abc123'} for i in ids]))
        if '/rest/v1/people' in u: return r.fulfill(status=200, headers=hd, content_type='application/json', body=json.dumps([row(me, 'Test Rep'), row(ot, 'Other Person')]))
        return r.fulfill(status=200, headers=hd, content_type='application/json', body='[]')
    page.context.route('https://*.supabase.co/**', fake)
    page.goto(sweep.BASE + 'index.html?pick'); page.wait_for_timeout(800)
    page.evaluate("(me) => { localStorage.setItem('shpd_sb', JSON.stringify({ at: 'x', rt: 'y', uid: me, exp: Date.now() + 36e5 })); }", me)
    for i in (1, 2):
        del log[:]; page.goto(sweep.BASE + 'index.html?pick'); page.wait_for_timeout(5000)
        av = page.evaluate("() => window.SHPData ? SHPData.allPeople().then(l => l.map(p => (p.av || '').length)) : null")
        lists = sum(1 for u in log if '/rest/v1/people?' in u); photos = sum(1 for u in log if 'people_avatars' in u)
        if not av or min(av) < 4000: return 'profile photos missing after load %d (%s)' % (i, av)
        if lists > 1: return 'the people list was downloaded %d times in one page load' % lists
        if i == 2 and photos: return 'profile photos were downloaded again although they had not changed'
        whole = [u for u in log if ('/rest/v1/people?' in u or '/rest/v1/perm_rules?' in u) and 'updated_at=gt.' not in u]
        if i == 2 and whole: return 'the next page load downloaded a whole list again instead of only what changed: %s' % whole[0].split('/rest/v1/')[1][:60]
    return None


@guard('ipad')
def view_as_preview_reaches_the_apps(page):
    """Dec 12 2026: Ethan used View as Rep + In the division Puma from Account settings over Fast Recruit and still saw the Evolution-only
    Recruiter calculator. The preview only wrote shpd_viewas / shpd_viewdiv and the app reloaded with the old shp_gate (owner, Evolution).
    Picking a preview must rewrite shp_gate at once (role, division, Permissions switches), so the reloaded app follows it."""
    page.goto(sweep.BASE + 'recruit/proto.json'); page.evaluate("() => { localStorage.clear(); sessionStorage.clear(); }")
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(4000)
    g = page.evaluate("() => { if (!window.SHPData || !SHPData.me()) return null; SHPData.viewAs('rep'); SHPData.viewDiv('puma'); return JSON.parse(localStorage.getItem('shp_gate') || 'null'); }")
    if not g: return 'the artifact owner did not sign in'
    if g.get('role') != 'rep' or g.get('div') != 'puma': return 'View as Rep in Puma left shp_gate at %s / %s' % (g.get('role'), g.get('div'))
    if (g.get('apps') or {}).get('rcalc') is not False: return 'View as a Puma rep did not turn the Evolution recruiter calculator off in shp_gate'
    page.goto(sweep.BASE + 'recruit/index.html?art#override-calculator'); page.wait_for_timeout(4500)
    if page.evaluate("() => document.documentElement.classList.contains('frrc')"): return 'Fast Recruit still shows the Recruiter calculator to a previewed Puma rep'
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3000)
    g = page.evaluate("() => { SHPData.viewAs('owner'); SHPData.viewDiv(null); return JSON.parse(localStorage.getItem('shp_gate') || 'null'); }")
    if not g or g.get('role') != 'owner' or g.get('div') != 'evolution': return 'Back to me did not put shp_gate back (%s)' % g
    return None


@guard('ipad ipad-portrait iphone duo-up')
def recruiter_override_only_for_evolution_admins_owners(page):
    """Dec 12 2026: the 2027 Recruiter Override Pay Scale is for the Evolution division only. Fast Recruit's Override Calculator shows its
    Recruiter tab (left on the toggle) and the 3 Year Plan its Recruiter override row only to Evolution reps, admins and owners
    (shp_gate.div / role, html.frrc; Admin > Permissions switch shp_gate.apps.rcalc wins when it is set). The recruiter override comes out of the MGMT group override: at 300 downline FP+, 125 personal
    FP+ and a $100 MGMT override it is $12,000, and every number stays inside its tile.
    Ethan removed the "Paid from MGMT pool" row (Dec 12 2026): it must not come back."""
    def open_as(gate, where):
        page.goto(sweep.BASE + 'recruit/proto.json')   # (off the app first: leaving Fast Recruit saves its place, and it would reopen there)
        page.evaluate("(g) => { localStorage.setItem('shp_gate', g); localStorage.removeItem('fr_lastpos'); sessionStorage.clear(); }", gate)
        page.goto(sweep.BASE + 'recruit/index.html?art#' + where); page.wait_for_timeout(4500)
    js = """(sid) => { const s = document.querySelector(sid); if (!s) return null; const vis = e => !!e && e.getClientRects().length > 0;
      const t = [...s.querySelectorAll('button')].find(b => b.textContent.trim() === 'Recruiter'), row = s.querySelector('[data-name="Recruiter override row"]');
      let out = 0; s.querySelectorAll('[data-name="Glass card"]').forEach(c => { const cb = c.getBoundingClientRect(); if (!cb.height) return;
        c.querySelectorAll('*').forEach(e => { const r = e.getBoundingClientRect(); if (r.height && r.bottom > cb.bottom + 2) out = (e.textContent || e.tagName).trim().slice(0, 40) + ' ' + Math.round(r.bottom - cb.bottom) + 'px'; }); });
      return { tab: vis(t), row: vis(row), out, txt: s.innerText.replace(/\\s+/g, ' ') }; }"""
    for gate, ok in (('{"u":"t","role":"rep","div":"puma"}', False), ('{"u":"t","role":"manager","div":"triumph"}', False),
                     ('{"u":"t","role":"rep","div":"evolution"}', True), ('{"u":"t","role":"admin","div":"puma"}', True), ('{"u":"t","role":"owner"}', True),
                     ('{"u":"t","role":"rep","div":"evolution","apps":{"rcalc":false}}', False), ('{"u":"t","role":"rep","div":"puma","apps":{"rcalc":true}}', True)):   # (Admin > Permissions switch rcalc wins)
        open_as(gate, 'override-calculator'); r = page.evaluate(js, '#sec-override-calculator')
        if not r: return 'the Override Calculator did not open'
        if r['tab'] != ok: return 'the Recruiter tab is %s for %s' % ('missing' if ok else 'shown', gate)
        if ok and r['out']: return 'something sticks out of the Recruiter tiles for %s (%s)' % (gate, r['out'])   # (MGMT view: Duo upright had a 2px overhang before this)
        if ok and '$12,000' not in r['txt']: return 'the recruiter override at 300 FP+ / 125 personal is not $12,000'
        if ok and 'mgmt pool' in r['txt'].lower(): return 'the Paid from MGMT pool row is back on the Recruiter calculator (Ethan had it removed)'
        open_as(gate, '3-year-plan'); r = page.evaluate(js, '#sec-three-year-plan')
        if not r or not page.evaluate("() => !!document.querySelector('#sec-three-year-plan [data-name=\"Plan year\"]')"): return 'the 3 Year Plan did not open'
        if r['row'] != ok: return 'the 3 Year Plan Recruiter override row is %s for %s' % ('missing' if ok else 'shown', gate)
        if ok and r['out']: return 'something sticks out of the 3 Year Plan tile for %s (%s)' % (gate, r['out'])
    return None


@guard('ipad')
def forum_opens(page):
    """Dec 13 2026: the Forum would not open for anyone. Permissions step 3 added SHPData.forumPost() (may this person post?) with the
    same name as forumPost(a) (make a post); the second one won, so opening the Forum called it with nothing and threw. Opening the
    Forum must show it, and the permission check must not share a name with another SHPData function."""
    import re
    src = (sweep.ROOT / 'connect/poc/shp-data.js').read_text()
    names = re.findall(r'^    (\w+): function', src, re.M)
    dup = sorted({n for n in names if names.count(n) > 1 and n.startswith('forum')})
    if dup: return 'SHPData has two functions named %s' % ', '.join(dup)
    page.goto(sweep.BASE + 'recruit/proto.json'); page.evaluate("() => { localStorage.clear(); sessionStorage.clear(); }")
    errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(4000)
    ok = page.evaluate("() => { if (!window.SHPData || !SHPData.me() || !window.shpcForum) return 'not ready'; try { shpcForum.open(); } catch (e) { return 'threw: ' + e.message; } return !!document.querySelector('.fm.on'); }")
    if ok is not True: return 'the Forum did not open (%s)' % (ok if ok is not False else 'no .fm.on') + (' ' + errs[0] if errs else '')
    return None


@guard('ipad')
def tools_follow_permissions(page):
    """Dec 13 2026: Ethan asked to open every Tool to check Permissions. With View as Rep every switched-off Tool still showed and
    opened: the Rank / App power split (v12.12.36) kept the owner's power under View as, so no rule applied. Each Tool must open with
    its switch on, and with it off for Reps be gone from the side bar and refuse to open; the switches inside Tools must follow too."""
    T = {'con': 'calls', 'cal': 'cal', 'forum': 'forum', 'doors': 'doors'}   # (the Recorder was removed, PR 227)
    vis = "() => ({ forum: !!document.querySelector('.fm.on'), calls: !!document.querySelector('.mc.on'), cal: !!document.querySelector('.wov.on[data-k=\"cal\"]'), doors: !!document.querySelector('.wov.on[data-k=\"doors\"]') })"
    page.goto(sweep.BASE + 'recruit/proto.json'); page.evaluate("() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('shpc_order', JSON.stringify({ railoff: [] })); localStorage.setItem('shpc_rail', '1'); localStorage.setItem('shpc_pushask', '1'); localStorage.setItem('shpc_a2hs', '1'); }")
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(4500)
    for ra, k in T.items():
        b = page.locator('.shpn-rail .shpn-ra[data-ra="%s"]' % ra).first
        if not b.count(): return 'the %s button is missing from the owner\'s side bar' % k
        b.click(); page.wait_for_timeout(1300)
        if not page.evaluate(vis)[k]: return 'the %s Tool did not open from the side bar' % k
        b.click(); page.wait_for_timeout(900)
    page.evaluate("async (T) => { for (const k of T) await SHPData.setPerm(k, 'role:rep', false); await SHPData.setPerm('fmpost', 'role:rep', false); await SHPData.setPerm('caladd', 'role:rep', false); SHPData.viewAs('rep'); }", list(T.values()))
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(4500)
    left = page.evaluate("(T) => [...document.querySelectorAll('.shpn-rail .shpn-ra[data-ra]')].map(x => x.dataset.ra).filter(k => T.includes(k))", list(T.keys()))
    if left: return 'View as Rep with every Tool off still shows %s on the side bar' % ', '.join(left)
    opened = page.evaluate("async () => { const r = []; const t = { forum: () => shpcForum.open(), calls: () => shpcContacts.open(), cal: () => shpcPage.open('cal'), doors: () => shpcDoors.open() };"
                           " for (const k in t) { try { t[k](); } catch (e) {} await new Promise(s => setTimeout(s, 800)); if ((" + vis + ")()[k]) r.push(k); } return r; }")
    if opened: return 'switched-off Tools still opened for a Rep: %s' % ', '.join(opened)
    inner = page.evaluate("() => ({ fmpost: SHPData.forumCanPost(), fmdel: SHPData.forumDel(), annpost: !!window.shpcNewAnn, caladd: !document.documentElement.classList.contains('shp-nocaladd') })")
    on = [k for k, v in inner.items() if v]
    page.evaluate("async (T) => { for (const k of T.concat(['fmpost', 'caladd'])) await SHPData.setPerm(k, 'role:rep', null); SHPData.viewAs('owner'); }", list(T.values()))
    if on: return 'switches inside Tools did not follow Permissions for a Rep: %s still on' % ', '.join(on)
    return None


@guard('ipad iphone')
def people_apps_switches_match_their_permissions(page):
    """2026-12-17, Ethan: "the new permissions under people dont sync up with the general app permissions for that person". An open
    card in Admin > People has Apps / Tools switches and, below, a Permissions list with the same apps and Tools. The top ones showed
    only the person's own switch, so an app that was off for their rank, or turned off for them in Permissions, still showed on. Both
    must show what the person really gets (SHPData.permEff) after every tap on either one, and so must the closed card's count."""
    page.goto(sweep.BASE + 'recruit/proto.json')
    page.evaluate("() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('shpd_users', JSON.stringify({ t1: { id: 't1', email: 'pat@example.com', name: 'Pat Sample', phone: '', badge: '', division: 'puma', role: 'rep',"
                  " apps: { home: true, pitch: true, recruit: true, pulse: true, book: true, cal: true, calls: true, forum: true, doors: true }, disabled: false, watch: [], created_at: new Date().toISOString(), last_seen: null } }));"
                  " localStorage.setItem('shpc_pushask', '1'); localStorage.setItem('shpc_a2hs', '1'); }")
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(4500)
    page.evaluate("async () => { await SHPData.setPerm('pulse', 'role:rep', false); document.querySelectorAll('.pz-sh.on').forEach(e => e.remove()); shpcGo('shp:admin'); }"); page.wait_for_timeout(1800)
    C = '.pz-ac[data-u="t1"] '
    if not page.locator(C + '.pz-ah').count(): return 'the sample rep is not on Admin > People'
    page.evaluate("(C) => document.querySelector(C + '.pz-ah').click()", C); page.wait_for_timeout(400)
    page.evaluate("(C) => document.querySelector(C + '[data-ppd]').click()", C); page.wait_for_timeout(500)
    read = ("async (C) => { const c = document.querySelector(C), on = s => { const e = c.querySelector(s); return e ? e.getAttribute('aria-checked') === 'true' : null; },"
            " p = (await SHPData.allPeople()).find(x => x.id === 't1'), n = c.querySelector('.pz-apn').textContent;"
            " return { pulse: [on('[data-app=\"pulse\"]'), on('[data-pk=\"pulse\"]'), SHPData.permEff(p, 'pulse')], forum: [on('[data-app=\"forum\"]'), on('[data-pk=\"forum\"]'), SHPData.permEff(p, 'forum')], n: n }; }")
    def check(step, pulse, forum):
        page.wait_for_timeout(900); r = page.evaluate(read, C)
        for k, want in (('pulse', pulse), ('forum', forum)):
            if r[k] != [want, want, want]: return '%s: %s shows Apps/Tools %s, Permissions %s, and the person gets %s (all three should be %s)' % (step, k, r[k][0], r[k][1], r[k][2], want)
        return None
    tap = lambda sel: page.evaluate("(s) => document.querySelector(s).click()", C + sel)
    try:
        e = check('Pulse off for Reps', False, True)
        if e: return e
        if '4/5' not in page.evaluate(read, C)['n']: return 'the closed card does not count Pulse as off for a Rep whose rank has it off'
        for step, sel, pulse, forum in (('Apps switch turned Pulse on', '[data-app="pulse"]', True, True), ('Permissions turned Pulse off', '[data-pk="pulse"]', False, True),
                                        ('Permissions turned Pulse on', '[data-pk="pulse"]', True, True), ('Apps switch turned Pulse off', '[data-app="pulse"]', False, True),
                                        ('Permissions turned Forum off', '[data-pk="forum"]', False, False), ('Tools switch turned Forum on', '[data-app="forum"]', False, True),
                                        ('Tools switch turned Forum off', '[data-app="forum"]', False, False), ('Permissions turned Forum on', '[data-pk="forum"]', False, True)):
            tap(sel); e = check(step, pulse, forum)
            if e: return e
    finally:
        page.evaluate("async () => { for (const k of ['pulse', 'forum']) { await SHPData.setPerm(k, 'role:rep', null); await SHPData.setPerm(k, 'user:t1', null); } }")
    return None


@guard('ipad')
def permission_switches_sync_and_work(page):
    """2026-12-17, Ethan: "turning on 'all coming soon sections' also doesn't turn on the individual coming soon sections and vice versa.
    scan through all permissions and make sure they're all there, they all sync with the other relevant permissions, and test that
    they all work", plus three Feedback switches (General feedback / Page comments / Send to Claude, the last owners only to start).
    - the coming-soon list in shp-data.js (SOON) is recruit/proto.json's `ph` sections, and every one is on the Permissions grid;
    - All coming-soon sections sets every section for a rank, a section alone shows a dash on it, and all sections the same moves it;
    - every switch (features, Fast Pitch pages, Fast Recruit sections) turned off for Reps is off for a Rep, and on again after;
      everything inside a switched-off app or Tool is off with it;
    - General feedback off for Reps: the Dashboard's Feedback bar is gone and the form does not open."""
    page.goto(sweep.BASE + 'recruit/proto.json')
    page.evaluate("() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('shpc_pushask', '1'); localStorage.setItem('shpc_a2hs', '1'); localStorage.setItem('shpc_betaok', 'art-owner'); }")
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(4500)
    r = page.evaluate("""async () => {
      const D = SHPData, P = await (await fetch('recruit/proto.json')).json(), bad = [], ph = [], pages = [];
      if (!D.SOON || !D.soonAll || !D.permParent) return ['the coming-soon switches do not follow each other (no SHPData.SOON)'];
      Object.values(P.boards).forEach(b => { const S = (b.sections || []).filter(x => x.sid); S.forEach(x => { if (x.ph) ph.push(D.pageKey('recruit', x.sid)); }); if (S.length > 1) S.slice(1).forEach(x => pages.push(D.pageKey('recruit', x.sid))); });
      if (JSON.stringify(ph.slice().sort()) !== JSON.stringify(D.SOON.slice().sort())) bad.push('SOON in shp-data.js is not the coming-soon sections in recruit/proto.json: ' + ph.join(' '));
      ph.forEach(k => { if (pages.indexOf(k) < 0) bad.push(k + ' is coming soon but has no row on the Permissions grid'); });
      ['fb', 'comments', 'editmode', 'home'].forEach(k => { if (!D.FEATS.some(f => f.k === k)) bad.push('no ' + k + ' switch'); });
      if (D.permOn({}, 'editmode', 'role:admin')) bad.push('Send to Claude starts on for the Admins column (owners only to start)');
      if (!D.permOn({}, 'fb', 'role:rep')) bad.push('General feedback starts off for Reps');
      const kids = sc => D.SOON.map(k => +D.permOn(D.permRules(), k, sc)).join(''), sc = 'role:manager', all = n => String(n).repeat(D.SOON.length);
      const want = (step, a, k) => { if (D.soonAll(sc) !== a || kids(sc) !== k) bad.push(step + ': All coming-soon sections is ' + D.soonAll(sc) + ' and the sections are ' + kids(sc) + ' (should be ' + a + ' and ' + k + ')'); };
      want('to start', false, all(0));
      await D.setPerm('frsoon', sc, true); want('All coming-soon sections turned on', true, all(1));
      await D.setPerm(D.SOON[0], sc, false); want('one section turned off', 'some', '0' + all(1).slice(1));
      await D.setPerm('frsoon', sc, true); want('All turned on again', true, all(1));
      for (const k of D.SOON) await D.setPerm(k, sc, false); want('every section turned off one by one', false, all(0));
      if (Object.keys(D.permRules()).length) bad.push('rules left behind after the sections went back to where they started: ' + Object.keys(D.permRules()).join(' '));
      const gate = () => { D.viewAs('rep'); const g = JSON.parse(localStorage.shp_gate).apps; D.viewAs('owner'); return g; };
      await D.setPerm(D.SOON[1], 'role:rep', true); let g = gate();
      if (g[D.SOON[1]] !== true || g[D.SOON[0]] !== false || g.frsoon !== false) bad.push('one coming-soon section on for Reps: a Rep gets ' + JSON.stringify([g[D.SOON[1]], g[D.SOON[0]], g.frsoon]) + ' (should be true, false, false)');
      await D.setPerm(D.SOON[1], 'role:rep', null);
      const keys = D.FEATS.map(f => f.k).concat(D.FP_PAGES.map(x => D.pageKey('pitch', x[0])), pages), inside = k => D.FEATS.map(f => f.k).concat(D.SOON).filter(x => D.permParent(x) === k);
      for (const k of keys) {
        await D.setPerm(k, 'role:rep', false); g = gate(); if (g[k] !== false) bad.push(k + ' off for Reps is still on for a Rep');
        inside(k).forEach(c => { if (g[c] !== false) bad.push(c + ' is still on for a Rep with ' + k + ' off'); });
        await D.setPerm(k, 'role:rep', true); g = gate(); const p = D.permParent(k);
        if (g[k] === false && !(p && g[p] === false)) bad.push(k + ' on for Reps is still off for a Rep');
        await D.setPerm(k, 'role:rep', null); if (k === 'frsoon') for (const c of D.SOON) await D.setPerm(c, 'role:rep', null);
      }
      if (Object.keys(D.permRules()).length) bad.push('rules left behind: ' + Object.keys(D.permRules()).join(' '));
      return bad; }""")
    if r: return '; '.join(r[:4])
    try:
        page.evaluate("async () => { await SHPData.setPerm('fb', 'role:rep', false); SHPData.viewAs('rep'); }")
        page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(4500)
        left = page.evaluate("async () => { const v = s => [...document.querySelectorAll(s)].some(e => e.getClientRects().length); const bar = v('.fbar'); if (window.shpcFeedback) shpcFeedback(); await new Promise(r => setTimeout(r, 800)); return [bar, v('.pz-fbf')]; }")
    finally:
        page.evaluate("async () => { SHPData.viewAs('owner'); }"); page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(2500)
        page.evaluate("async () => { await SHPData.setPerm('fb', 'role:rep', null); }")
    if left[0]: return 'General feedback is off for Reps but the Dashboard still shows the Feedback bar to a Rep'
    if left[1]: return 'General feedback is off for Reps but the Feedback form still opened for a Rep'
    return None


@guard('ipad iphone')
def resources_never_says_coming_soon(page):
    """2026-12-27: Resources said "Coming soon" on every section until its list had arrived (and for good when it never did), though the
    sections are full. Ethan: "It shouldn't say coming soon". Waiting says Loading, no connection says so, an empty list says Nothing here yet."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(4500)
    said = []
    for how in ('new Promise(() => {})', 'Promise.resolve([])', 'Promise.reject(new Error("offline"))'):
        page.evaluate("() => { document.querySelectorAll('.pz-sh.on').forEach(e => e.remove()); shpcRes.close(); SHPData.resources = () => %s; SHPData.resCached = () => null; SHPData.resEdit = () => false; shpcRes.open(); }" % how)
        page.wait_for_timeout(700)
        t = page.evaluate("() => { const e = document.querySelector('.rsx.on'); return e ? e.innerText : ''; }"); said.append(t)
        if not t: return 'Resources did not open'
        if 'coming soon' in t.lower(): return 'Resources says "Coming soon" (%s)' % how
    if 'Loading' not in said[0]: return 'Resources does not say it is loading while its list is on the way'
    if 'Connect to the internet' not in said[2]: return 'Resources does not say it needs a connection when its list could not be read'
    return None


@guard('ipad ipad-portrait')
def dashboard_button_closes_resources(page):
    """2026-12-12: with Resources open on the Dashboard, the side bar's Dashboard button did nothing; Ethan wants it to take him back to
    the Dashboard. A tap on it must close Resources (connect/resources.js, nav/shpnav.js appHome)."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(4500)
    page.evaluate("() => { document.querySelectorAll('.pz-sh.on').forEach(e => e.remove()); shpcRes.open(); }"); page.wait_for_timeout(900)
    if not page.evaluate("() => !!document.querySelector('.rsx.on')"): return 'Resources did not open'
    if not page.evaluate("() => !!document.querySelector('.shpn-rail .shpn-rhome')"): return 'no Dashboard button on the side bar'
    page.evaluate("() => document.querySelector('.shpn-rail .shpn-rhome').click()"); page.wait_for_timeout(900)
    return 'the Dashboard button left Resources open' if page.evaluate("() => !!document.querySelector('.rsx.on')") else None



@guard('ipad-portrait')
def smart_hub_tab_headlines_pin_to_the_top_on_upright_ipad(page):
    """2026-12-15: on the upright iPad the Smart Hub's Smart Actions / Works With / Videos put their headline far lower (about 300 px
    down) than the same tab on Doorbell Camera Pro (about 130 px): product pages keep the headline in one spot per size. The Smart
    Hub's tabs pin to the top like the camera pages (pitch/ipp/prodA.css #hbScroll)."""
    y = "() => { const e = [...document.querySelectorAll('.page.on .otab.in .xh')].find(x => { const t = x.getBoundingClientRect().top; return x.offsetParent && t >= 0 && t < innerHeight; }); return e ? Math.round(e.getBoundingClientRect().top) : null; }"
    # (the camera pages pin every tab's headline at one spot, so Doorbell FAQs is the yardstick (its Smart Actions moved into Works With 2026-12-29); a fresh load per tab, since a
    #  hash change mid-scroll reads the wrong spot, and Doorbell Works With alone takes minutes to load headless)
    at = lambda p, t: (page.goto(sweep.BASE + 'pitch/index.html?art&g=%s%s#go=%s/%s' % (p, t, p, t)), page.wait_for_timeout(5000), page.evaluate(y))[2]
    d = at('dbcp', 'faq')
    for t in ('act', 'with', 'play'):
        h = at('hub', t)
        if d is None or h is None: return 'the %s tab headline was not found (Doorbell FAQs %s, Smart Hub %s)' % (t, d, h)
        if abs(d - h) > 6: return 'the Smart Hub %s headline sits at %d px, the Doorbell Camera Pro one at %d px' % (t, h, d)
@guard('ipad-portrait')
def thermostat_and_product_tab_headlines_pin_to_the_top_on_upright_ipad(page):
    """2026-12-16 nightly sweep: on the upright iPad the Smart Thermostat's and the other product pages' (Chime Extender...) Works With,
    Videos and Smart Actions put their headline 150-450 px lower than Doorbell Camera Pro's; headlines sit in one spot per size on
    every product. Their tabs pin to the top like the cameras and the Smart Hub (pitch/ipp/prodA.css #prScroll / #thScroll)."""
    y = "() => { const e = [...document.querySelectorAll('.page.on .xh')].find(x => { const t = x.getBoundingClientRect().top; return x.offsetParent && t >= 0 && t < innerHeight; }); return e ? Math.round(e.getBoundingClientRect().top) : null; }"   # (the product page has no .otab: its tabs are one scroll)
    at = lambda p, t: (page.goto(sweep.BASE + 'pitch/index.html?art&g=%s%s#go=%s/%s' % (p, t, p, t)), page.wait_for_timeout(5000), page.evaluate(y))[2]
    d = at('dbcp', 'faq')
    for p, t in (('therm', 'with'), ('therm', 'videos'), ('therm', 'faq'), ('prod', 'with'), ('prod', 'play'), ('prod', 'act')):
        h = at(p, t)
        if d is None or h is None: return 'the %s/%s headline was not found (Doorbell %s, here %s)' % (p, t, d, h)
        if abs(d - h) > 6: return 'the %s/%s headline sits at %d px, the Doorbell Camera Pro one at %d px' % (p, t, h, d)
    return None


@guard('ipad duo')
def awards_list_fades_out_above_all_products(page):
    """2026-12-15 nightly sweep: on Fast Pitch's Awards page (landscape iPad) the All Products pill sat on top of the last visible
    card's title and the card row was hard-cut at the screen's foot. The list fades out at its bottom like the Video library (.vl2):
    a mask that is fully clear behind the pill (pitch/index.html #p-awards .scroll)."""
    pitch(page, 'awards', 3500)
    r = page.evaluate("""() => { const sc = document.querySelector('#p-awards .scroll'), pb = document.getElementById('prodBtn');
      if (!sc || !sc.offsetHeight) return 'no Awards list'; if (!pb || !pb.offsetHeight) return null;
      const cs = getComputedStyle(sc), m = cs.webkitMaskImage || cs.maskImage || 'none';
      if (m === 'none') return 'the Awards list has no bottom fade: cards run hard-cut under All Products';
      const b = sc.getBoundingClientRect(), k = b.height / sc.offsetHeight, p = pb.getBoundingClientRect();
      const fromBottom = (b.bottom - (p.top + p.height / 2)) / k;
      return fromBottom > 50 ? 'the fade does not reach the pill: its centre sits ' + Math.round(fromBottom) + 'px above the list foot, past the clear part (50px)' : null; }""")
    return r


@guard('ipad iphone')
def reviews_row_fades_at_the_edge(page):
    """2026-12-17 design sweep: Fast Pitch's Reviews card row ended in a hard cut at the screen's right edge (the last card's words cut
    mid-word, "B…", "P…"). It fades softly only at an end with more to scroll (--rvL/--rvR, pitch/index.html)."""
    pitch(page, 'reviews', 3000)
    return page.evaluate("""() => { const t = document.getElementById('rtrack'); if (!t || !t.offsetWidth) return 'no Reviews row';
      const cs = getComputedStyle(t), m = cs.webkitMaskImage || cs.maskImage || 'none';
      if (m === 'none') return 'the Reviews row has no edge fade: the last card is hard-cut at the screen edge';
      if (t.scrollWidth - t.clientWidth > 4 && !(parseFloat(t.style.getPropertyValue('--rvR')) > 0)) return 'the Reviews row does not fade on the right while more cards continue';
      if (t.scrollLeft < 2 && parseFloat(t.style.getPropertyValue('--rvL')) > 0) return 'the Reviews row fades its first card before it is scrolled';
      return null; }""")


@guard('ipad-portrait')
def recruit_nrg_photo_fills_upright_ipad(page):
    """2026-12-15 (nightly design sweep): on the upright iPad Fast Recruit's NRG photos (plant | stadium) stopped at mid-screen, a
    hard line crossed behind the right-hand cards and the lower half was plain black; section photos fill the screen on iPads.
    With the side bar shown and hidden, the NRG photos showing on screen must run from the top to the bottom of the screen."""
    for rail in ('on', 'off'):
        page.evaluate("r => localStorage.setItem('shpc_rail', r)", rail)
        page.goto(sweep.BASE + 'recruit/index.html?art'); page.wait_for_timeout(4000)
        page.evaluate("() => { location.hash = '#nrg'; }"); page.wait_for_timeout(6000)
        r = page.evaluate("""() => { const ph = [...document.querySelectorAll('.pinbg .pbsec.on [data-name="NRG plant photo"], .pinbg .pbsec.on [data-name="NRG stadium photo"]')];
          if (ph.length < 2) return 'the NRG photos are not on the pinned background';
          for (const e of ph) { const q = e.getBoundingClientRect();
            if (q.top > 2 || q.bottom < innerHeight - 2) return e.dataset.name + ' covers only ' + Math.round(q.top) + '-' + Math.round(q.bottom) + ' of ' + innerHeight + 'px'; }
          return null; }""")
        if r: return r + ' (side bar ' + ('shown' if rail == 'on' else 'hidden') + ')'
    return None


@guard('ipad')
def ocp_sd_picture_stays_clear_of_the_format_switch(page):
    """2026-12-15 nightly sweep: on Outdoor Camera Pro > Highlights (24/7 Continuous Playback) the tilted microSD camera filled the top
    right corner on the landscape iPad and the white body sat right under Tiles | 3D Home | PreView: white labels on near-white. The
    picture must fade in below that row (its top fade, --fc, starts at or under the switch's bottom; pitch/index.html hlFade)."""
    pitch(page, 'ocp/feat', 6000)
    r = page.evaluate("""() => { const im = document.querySelector('#ocmCard>img[data-im="ocm/sd2"]'); if (!im || !im.offsetHeight) return 'no picture';
      const sw = [document.querySelector('#tourBack.on'), document.getElementById('hmode')].find(e => e && e.getBoundingClientRect().height);
      if (!sw) return 'no switch'; const s = sw.getBoundingClientRect(), b = im.getBoundingClientRect(), k = b.height / im.offsetHeight;
      if (b.right < s.left || b.left > s.right || b.top >= s.bottom) return null;
      const fc = parseFloat(im.style.getPropertyValue('--fc')) || 0, top = b.top + fc * k;
      return top < s.bottom - 1 ? 'the picture shows from y=' + Math.round(top) + ', above the switch bottom y=' + Math.round(s.bottom) : null; }""")
    return r


@guard('ipad-portrait')
def ocp_sd_picture_clear_of_the_words_upright_ipad(page):
    """2026-12-16 nightly sweep: on Outdoor Camera Pro > Highlights (24/7 Continuous Playback) at 820x1180 the microSD X-ray ran under
    the "30 days*" caption and its "*45 days with the Premium Video plan" footnote. With the side bar shown and hidden, the picture
    (its drawn part, contain-fitted) must start below the headline and caption block, and the card must sit above the phone."""
    for rail in ('on', 'off'):
        page.evaluate("r => localStorage.setItem('shpc_rail', r)", rail)
        pitch(page, 'ocp/feat', 6000); page.evaluate("() => window.__hlFol && __hlFol()"); page.wait_for_timeout(600)
        r = page.evaluate("""() => { const im = document.querySelector('#ocmCard>img[data-im="ocm/sd2"]'); if (!im || !im.offsetHeight || !im.naturalWidth) return 'no picture';
          const ts = document.querySelector('#ocmList').closest('.otab'); let tb = 0;
          for (const n of [ts.querySelector('.dbm-h'), ts.querySelector('.dbm-cap.on')]) { if (!n || !n.offsetWidth) continue; const g = document.createRange(); g.selectNodeContents(n); const q = g.getBoundingClientRect(); if (q.height) tb = Math.max(tb, q.bottom); }
          if (!tb) return 'no caption';
          const b = im.getBoundingClientRect(), sc = Math.min(b.width / im.naturalWidth, b.height / im.naturalHeight), ch = im.naturalHeight * sc, top = b.top + (b.height - ch) / 2;
          if (top < tb) return 'the picture starts at y=' + Math.round(top) + ', above the end of the words y=' + Math.round(tb);
          const ph = document.getElementById('ocmPhone').getBoundingClientRect();
          if (top + .54 * ch > ph.top) return 'the microSD card (to y=' + Math.round(top + .54 * ch) + ') runs behind the phone (top y=' + Math.round(ph.top) + ')';
          return null; }""")
        if r: return r + ' (side bar ' + ('shown' if rail == 'on' else 'hidden') + ')'
    return None


@guard('ipad ipad-portrait iphone duo duo-out desktop')
def banner_words_stay_clear_of_the_header(page):
    """2026-12-30 (seen in the Design Hub demo): the Dashboard banner showed whole flyers edge to edge, so their own words ran under the title and the
    search. The app writes the typed words below the header, clear of the graphic's own words; an upright phone shows a flyer that has its own words alone."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3500); bad = []
    for posted in (0, 1):
        if posted:
            page.evaluate("""() => window.__annDb([['race1', 'Constructors: Race 1'], ['fs-dth', 'Fast Start: DTH'], ['', 'Company barbecue on Saturday at noon']].map((x, i) =>
              ({ id: 't' + i, title: x[1], body: '', t: Date.now(), files: x[0] ? [{ ty: 'image/webp', u: 'connect/ann/' + x[0] + '.webp' }] : [] })), false)"""); page.wait_for_timeout(1500)
        r = page.evaluate("""() => { const R = e => e.getBoundingClientRect(), f = document.querySelector('.hfeat'), o = [], S = [...f.querySelectorAll('.fs')];
          let hb = R(document.querySelector('.hero .brand')).bottom; const n = document.querySelector('.hero .brand .news'); if (document.documentElement.classList.contains('shp-nrow') && n) hb = Math.max(hb, R(n).bottom - 8);
          if (S.length < 5) o.push('only ' + S.length + ' slides'); const ft = R(document.querySelector('.hero .cards')).top;
          S.forEach(s => { const t = s.getAttribute('aria-label').slice(0, 24), w = s.querySelector('.fw, .ft'); if (!w) return o.push(t + ': the flyer runs under the header with its own words');
            [...w.querySelectorAll('em, b, u, s, small, svg')].forEach(e => { const q = R(e); if (!q.width) return; if (q.top < hb - 2) o.push(t + ': "' + e.textContent + '" is ' + Math.round(hb - q.top) + ' px under the header'); if (q.bottom > ft) o.push(t + ': "' + e.textContent + '" runs into the tiles'); if (q.right > innerWidth) o.push(t + ': cut off'); });
});
          return o; }""")
        bad += r
    return '; '.join(bad[:5]) or None


@guard('duo')
def duo_calendar_header_fits(page):
    """2026-12-15 (nightly design sweep): on the opened iPhone Duo held sideways the Calendar Tool's one header line had no room
    beside the side bar: the running-now chip "Fast Start: D" was cut mid-word by the green +, and the X sat against the > arrow,
    lower than the row and over the month's corner. The chips get their own row under the month line; nothing in the header may
    overlap, the first chip must show whole, and the X must sit level with + Today < > above the month."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(4000)
    page.evaluate("() => shpcGo('shp:cal')"); page.wait_for_timeout(3500)
    return page.evaluate("""() => { const W = document.querySelector('.wov .wx:has(> .calv)'); if (!W) return 'the Calendar Tool did not open';
      const wp = W.closest('.wp'), R = e => e && e.getBoundingClientRect();
      const it = [['month', W.querySelector('.calbar .ttl')], ['Day/Week/Month', W.querySelector('.seg')], ['+', W.querySelector('.cadd')],
        ['Today', W.querySelector('.tdy')], ['<', W.querySelectorAll('.cnav')[0]], ['>', W.querySelectorAll('.cnav')[1]], ['X', wp.querySelector('.x')]];
      const og = W.querySelector('.ongo .og'); if (og) it.push(['first event chip', og]);
      for (const [n, e] of it) if (!e || R(e).width < 4) return 'no ' + n + ' in the header';
      for (let i = 0; i < it.length; i++) for (let j = i + 1; j < it.length; j++) { const a = R(it[i][1]), b = R(it[j][1]);
        if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) return it[i][0] + ' overlaps ' + it[j][0]; }
      if (og) { const o = R(og), g = R(og.parentElement); if (o.right > g.right + 1 || o.left < g.left - 1) return 'the first event chip is cut off'; }
      const x = R(wp.querySelector('.x')), nx = R(W.querySelectorAll('.cnav')[1]), c = R(W.querySelector('.cadd')), m = R(W.querySelector('.calv'));
      if (x.left - nx.right < 8) return 'the X is only ' + Math.round(x.left - nx.right) + ' px from >';
      if (Math.abs((x.top + x.bottom) / 2 - (c.top + c.bottom) / 2) > 3) return 'the X is not level with + Today < >';
      if (x.bottom > m.top) return 'the X hangs over the month';
      return null; }""")


@guard('ipad ipad-portrait duo iphone iphone-landscape')
def ai_wheel_fits_the_upright_ipad(page):
    """2026-12-15: on the upright iPad the Vivint AI Technologies wheel (#go=ai) was drawn far too big: bubbles cut at both side edges, the
    bottom ones under All Products. The wheel is twelve live tiles since 2026-12-27: all twelve must sit inside the page and above the
    footer, side bar shown and hidden, no name cut off, and each must open its own pop-up, whole on the screen, that the X closes.
    Since the same evening it is a wheel again (Ethan: "a wheel like it was before, but just rebuilt with a smooth AI looking animation in
    the middle"), on every size: no bubble, group name or the light may touch another, and the light must really move."""
    for rail in ('on', 'off'):
        page.evaluate("(r) => localStorage.setItem('shpc_rail', r)", rail)
        pitch(page, 'ai', 4000)
        if page.locator('#p-ai [data-ai]').count() != 12: return 'the AI page does not show its twelve features'
        r = _rb_fits(page, '#p-ai .aitl, #p-ai .aiw-g span') or page.evaluate(r"""async () => { const C = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width / 2]; }, B = [...document.querySelectorAll('#p-ai .aitl')], b = B.map(C);
          for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) if (Math.hypot(b[i][0] - b[j][0], b[i][1] - b[j][1]) < b[i][2] + b[j][2] + 2) return B[i].textContent + ' touches ' + B[j].textContent;
          const G = [...document.querySelectorAll('#p-ai .aiw-g span')].map(e => [e.textContent, e.getBoundingClientRect()]);
          for (const [n, g] of G) { const k = b.findIndex(([x, y, r]) => Math.hypot(Math.max(g.left - x, 0, x - g.right), Math.max(g.top - y, 0, y - g.bottom)) < r); if (k >= 0) return 'the name ' + n + ' touches ' + B[k].textContent; }
          const t = document.querySelector('#p-ai .aiw-c h2').getBoundingClientRect(), h = b.findIndex(([x, y, r]) => Math.hypot(Math.max(t.left - x, 0, x - t.right), Math.max(t.top - y, 0, y - t.bottom)) < r); if (h >= 0) return 'the middle title touches ' + B[h].textContent;
          const cv = document.querySelector('#p-ai canvas'), X = cv.getContext('2d'), S = () => X.getImageData(0, 0, cv.width, cv.height).data; const a = S(); let lit = 0; for (let i = 3; i < a.length; i += 40) lit += a[i] > 40; if (lit < 100) return 'the light in the middle is not drawn';
          await new Promise(r => setTimeout(r, 900)); const c = S(); let d = 0; for (let i = 3; i < a.length; i += 40) d += Math.abs(a[i] - c[i]) > 6; return d < 100 ? 'the light in the middle does not move' : null; }""")
        if r: return r + ', side bar ' + rail
        cut = page.evaluate("() => [...document.querySelectorAll('#p-ai .aitl b')].filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.textContent)")
        if cut: return 'names cut off: ' + ', '.join(cut)
    r = page.evaluate("""async () => { const W = ms => new Promise(r => setTimeout(r, ms)), m = document.getElementById('m-ai');
      for (const t of document.querySelectorAll('#p-ai [data-ai]')) { const n = t.querySelector('b').textContent; t.click(); await W(420);
        const c = m.querySelector('.aic'); if (!m.classList.contains('on') || !c) return n + ' opens nothing';
        if (!c.querySelector('h2').textContent || c.querySelectorAll('h6').length !== 3 || !c.querySelector('.aic-p span')) return n + ': its pop-up is missing words or products';
        const a = c.getBoundingClientRect(); if (a.left < -1 || a.top < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1) return n + ': its pop-up runs off the screen';
        c.querySelector('.rb-x').click(); await W(60); if (m.classList.contains('on')) return n + ': the X does not close its pop-up'; }
      return null; }""")
    page.evaluate("() => localStorage.setItem('shpc_rail', 'on')")
    return r


@guard('ipad iphone')
def feedback_only_for_allowed_people_and_taps_never_reach_the_app(page):
    """2026-12-15 (new): Feedback on any spot (nav/editmode.js, nav/comments.js; was the admins' Edit mode pill). Reps get it only
    when an owner switches Feedback on for them (apps.comments); a tap in Feedback mode outlines what is under the finger instead of
    opening it; a comment that is too short is not sent (Ethan: tell them to be specific); Send saves rpc shp_comment_add with the part's
    selector and the address back to it. Admins see open feedback (badge on the side bar's Feedback button) and Apply turns one into a
    Claude request (rpc shp_comment_apply, then the shp-edit function). Server calls are faked here."""
    sent = []
    ROW = {'id': 5, 'created_at': '2026-12-15T10:00:00Z', 'author': 'someone', 'name': 'Sam', 'role': 'manager', 'division': 'Evolution',
           'body': 'This tile should say Smart Hub', 'app': 'pitch', 'place': 'Fast Pitch', 'go': 'pitch/index.html#go=', 'spot': {'go': ''},
           'target': {'selector': 'body', 'label': 'x'}, 'device': {'viewport': '1180x820'}, 'seen': []}
    def fake(route):
        u = route.request.url; sent.append((u, route.request.post_data))
        body = '[]'
        if 'shp_comment_add' in u or 'shp_edit_request' in u: body = '7'
        elif 'shp_comment_apply' in u: body = '8'
        elif 'shp-edit' in u: body = '{"ok":true}'
        elif 'spot_comments' in u and 'select=shot' not in u: body = json.dumps([ROW])
        route.fulfill(status=200, content_type='application/json', body=body)
    # (no real server: the Dashboard inside the app, ?embed / ?peek, would find no such account and sign the fake one out)
    page.route(lambda u: '.supabase.co' in u or re.search(r'index\.html\?(.*&)?(embed|peek)', u), lambda r: r.abort())
    page.route('https://fake.supabase.test/**', fake)
    def sign(role, apps):
        page.evaluate("""([role, apps]) => { localStorage.setItem('shp_gate', JSON.stringify({ u: 'test', role, apps, div: 'evolution' }));
          localStorage.setItem('shpd_cfg', JSON.stringify({ url: 'https://fake.supabase.test', key: 'k' }));
          localStorage.setItem('shpd_sb', JSON.stringify({ at: 'tok', rt: 'r', exp: Date.now() + 36e5, uid: 'test' })); }""", [role, apps])
    loads = []
    page.on('request', lambda r: loads.append(r.url) if 'editmode.js' in r.url or 'comments.js' in r.url else None)
    rail = page.viewport_size['width'] >= 600
    vis = "() => { const b = document.querySelector('.shpn-rail:not(.shpn-pre) .shpn-rcm'); return !!b && getComputedStyle(b).display !== 'none'; }"
    page.goto(sweep.BASE + 'pitch/index.html'); sign('rep', {'comments': False}); page.goto(sweep.BASE + 'pitch/index.html'); page.wait_for_timeout(6000)
    if rail and page.evaluate(vis): return 'a rep without Feedback sees the Feedback button'
    page.evaluate("() => SHPNav.feedback()"); page.wait_for_timeout(1500)
    if loads or page.evaluate("() => !!window.SHPEdit"): return 'a rep without Feedback got Feedback mode'
    sign('rep', {'comments': True}); page.goto(sweep.BASE + 'pitch/index.html'); page.wait_for_timeout(6000)
    if rail and not page.evaluate(vis): return 'a rep switched on for Feedback has no Feedback button in the side bar'
    if rail: page.evaluate("() => document.querySelector('.shpn-rail:not(.shpn-pre) .shpn-rcm').click()")
    else: page.evaluate("() => SHPNav.feedback()")
    page.wait_for_timeout(1500)
    if not page.evaluate("() => window.SHPEdit && SHPEdit.on()"): return 'the Feedback button did not start Feedback mode'
    hit = page.evaluate("""() => { const t = [...document.querySelectorAll('[data-go]')].find(e => { const r = e.getBoundingClientRect(); return r.width > 20 && r.top > 120 && r.left > 90 && r.bottom < innerHeight - 10; });
      if (!t) return null; const r = t.getBoundingClientRect();
      window.__went = 0; addEventListener('hashchange', () => { window.__went = 1; }); return [r.left + r.width / 2, r.top + r.height / 2, t.getAttribute('data-go')]; }""")
    if not hit: return 'no Fast Pitch tile to tap'
    page.mouse.click(hit[0], hit[1]); page.wait_for_timeout(1500)   # (a real press at that spot, as a finger would)
    if page.evaluate("() => window.__went"): return 'a tap in Feedback mode opened the page'
    if not page.evaluate("() => document.querySelector('.shpe-card.on') && getComputedStyle(document.querySelector('.shpe-hl')).display === 'block'"): return 'a tap in Feedback mode did not outline the part and open the card'
    if page.query_selector('.shpe-card [data-a=ai]'): return 'a rep got Send to Claude'
    page.fill('.shpe-card textarea', 'bigger'); page.click('.shpe-card [data-a=send]'); page.wait_for_timeout(800)
    if any('shp_comment_add' in u for u, d in sent): return 'a two-word comment was sent (it should ask for something specific)'
    if not page.evaluate("() => document.querySelector('.shpe-tipl.warn')"): return 'a too-short comment did not ask for more detail'
    page.fill('.shpe-card textarea', 'Make this tile bigger and put the price under it'); page.click('.shpe-card [data-a=send]'); page.wait_for_timeout(1500)
    rq = [json.loads(d or '{}') for u, d in sent if 'shp_comment_add' in u]
    if not rq: return 'Send saved nothing'
    r = rq[0].get('r') or {}
    if 'data-go="' + hit[2] + '"' not in (r.get('target') or {}).get('selector', '') or not str(r.get('go', '')).startswith('pitch/index.html#go=') or not (r.get('device') or {}).get('viewport'):
        return 'the comment is missing the spot, the way back or the device: ' + json.dumps(r)[:200]
    # an owner: the open feedback, its badge, and Apply -> Claude
    sign('owner', {}); page.goto(sweep.BASE + 'pitch/index.html'); page.wait_for_timeout(7000)
    if not page.evaluate("() => !!window.SHPCm && SHPCm.list().length === 1"): return 'the owner does not get the open feedback'
    if rail and page.evaluate("() => (document.querySelector('.shpn-rail:not(.shpn-pre) .shpn-rcmn') || {}).textContent") != '1': return 'no unseen-feedback badge on the Feedback button'
    page.evaluate("() => SHPEdit.view(5)"); page.wait_for_timeout(600)
    if not page.query_selector('.shpe-card.on [data-a=apply]') or not page.query_selector('.shpe-card.on [data-a=del]'): return 'the owner cannot Apply or Delete a comment'
    page.click('.shpe-card [data-a=apply]'); page.wait_for_timeout(400)
    if 'This tile should say Smart Hub' not in page.input_value('.shpe-card textarea'): return 'Apply did not write a prompt from the comment'
    page.click('.shpe-card [data-a=go]'); page.wait_for_timeout(1500)
    if not any('shp_comment_apply' in u for u, d in sent) or not any('functions/v1/shp-edit' in u for u, d in sent): return 'Apply did not send the request to Claude'
    return None

@guard('ipad ipad-portrait iphone iphone-landscape')
def nrg_photos_blend_with_no_hard_seam(page):
    """2026-12-18 (nightly design sweep): Fast Pitch > NRG's background is two photos (a plant and Reliant stadium). They are see-through
    (opacity .6), so the edge of the one underneath showed through as a hard straight line (x 705 at 1180x820). Photos never end in a
    hard crop line: each photo must fade out (mask gradient) across the part where the two overlap, sideways or stacked."""
    pitch(page, 'nrg', 3000)
    r = page.evaluate("""() => { const q = s => document.querySelector('#p-nrg ' + s); const a = q('.ng-p1'), b = q('.ng-p2'); if (!a || !b) return null;
      const m = e => { const c = getComputedStyle(e); return c.maskImage || c.webkitMaskImage || 'none'; };
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      return { side: rb.left > ra.left + 10, m1: m(a), m2: m(b) }; }""")
    if not r: return 'no NRG photos'
    for k, n in (('m1', 'plant'), ('m2', 'stadium')):
        v = r[k]
        if 'linear-gradient' not in v: return f'the {n} photo has no fade at the join (mask {v[:60]})'
        if r['side'] and '90deg' not in v: return f'the photos sit side by side but the {n} photo does not fade sideways ({v[:60]})'
        if not r['side'] and 'deg' in v and '180deg' not in v: return f'the photos are stacked but the {n} photo does not fade top to bottom ({v[:60]})'
    return None



@guard('iphone')
def works_with_pairings_row_fades_where_it_has_more(page):
    """2026-12-18 (design sweep): on an upright iPhone the Works With ("Better together") pairings row on Doorbell Camera Pro and
    Outdoor Camera Pro (Smart Lock / Outdoor Camera / Indoor Camera...) was cut hard mid-pill at the right screen edge. A row that
    scrolls on must fade softly at an end with more chips (right at first, left at the end); a row that fits (Smart Hub) does not fade."""
    q = """() => { const t = [...document.querySelectorAll('.page.on .xw-pick')].find(x => x.offsetWidth); if (!t) return null;
        const c = getComputedStyle(t), m = c.webkitMaskImage || c.maskImage || '';
        return [t.scrollWidth - t.clientWidth, parseFloat(c.getPropertyValue('--xwL')) || 0, parseFloat(c.getPropertyValue('--xwR')) || 0, /gradient/.test(m)]; }"""
    for where in ('dbcp/with', 'ocp/with', 'hub/with'):
        pitch(page, where, 4000); r = page.evaluate(q)
        if not r: return '%s: no pairings row on screen' % where
        if r[0] <= 2:
            if r[1] > 0 or r[2] > 0: return '%s: the pairings row fits but still fades (left %s px, right %s px)' % (where, r[1], r[2])
            if where != 'hub/with': return '%s: the pairings row fits on an iPhone (nothing to check: fewer pairings?)' % where
            continue
        if not r[3] or r[2] <= 0: return '%s: the pairings row runs past the screen edge with no soft fade on the right' % where
        if r[1] > 0: return '%s: at the start the row should fade on the right only (left %s px)' % (where, r[1])
        page.evaluate("() => { [...document.querySelectorAll('.page.on .xw-pick')].find(x => x.offsetWidth).scrollLeft = 9999; }"); page.wait_for_timeout(600)
        r = page.evaluate(q)
        if r[1] <= 0 or r[2] > 0: return '%s: scrolled to the end the row should fade on the left only (left %s px, right %s px)' % (where, r[1], r[2])
    return None



@guard('ipad iphone')
def recruit_product_phones_wear_one_drawn_iphone(page):
    """2026-12-19 (Ethan: "The iPhone border is all messed up"): Fast Recruit > Products pop-up, Outdoor Camera Highlights showed the
    clip inside a phone of its own drawing plus a second border. Every Highlights phone clip must wear Fast Pitch's drawn iPhone
    (.iph with its band and island), with no outline or ring of its own, and the Smart Hub clip shows without a phone."""
    page.goto(sweep.BASE + 'recruit/index.html?art#products'); page.wait_for_timeout(6000)
    bad = []
    for k, i in [('ocp', 0), ('icp', 0), ('dbcp', 0), ('dbcp', 10)]:
        r = page.evaluate("""async ([k, i]) => { if (!window.FRPD) return 'no FRPD'; FRPD.close(); await new Promise(r => setTimeout(r, 400)); FRPD.open(k);
          for (let t = 0; t < 40 && !document.querySelector('#frpd [data-fdf]'); t++) await new Promise(r => setTimeout(r, 100));
          const b = document.querySelectorAll('#frpd [data-fdf]')[i]; if (!b) return k + ': no feature buttons'; b.click(); await new Promise(r => setTimeout(r, 500));
          const ph = document.querySelector('#frpd .hl-ph'); if (!ph || !ph.classList.contains('on')) return k + ': no phone shown';
          const cs = getComputedStyle(ph), hub = ph.classList.contains('hub');
          if (cs.boxShadow !== 'none' || parseFloat(cs.borderTopWidth)) return k + ': the phone box draws its own ring';
          if (hub) return getComputedStyle(ph.querySelector('.iph-f')).display === 'none' ? null : k + ': Smart Hub clip is in a phone';
          if (!ph.classList.contains('iph') || !ph.querySelector('.iph-f') || !ph.querySelector('.iph-di')) return k + ': clip lacks the drawn iPhone';
          return null; }""", [k, i])
        if r: bad.append(r)
    return '; '.join(bad) or None


@guard('ipad')
def recruit_product_popup_closes_when_the_page_changes(page):
    """2026-12-29: the browser's Forward with a product pop-up open changed the page behind it and left the pop-up over History."""
    page.goto(sweep.BASE + 'recruit/index.html?art#products'); page.wait_for_timeout(4500)
    sec = lambda i: (page.wait_for_function("i => FR.snapshot().at.sid === i", arg=i, timeout=15000), page.wait_for_timeout(1500))
    sec('products'); page.evaluate("() => { location.hash = '#history'; }"); sec('history'); page.go_back(); sec('products')
    page.locator('.frpt[data-pk="ocp"]:visible').first.click(timeout=15000); page.wait_for_timeout(1500)
    if not page.evaluate("() => FRPD.isOpen()"): return 'a tap on the camera tile did not keep its pop-up open'
    page.go_forward(); page.wait_for_timeout(2500)
    at, up = page.evaluate("() => [FR.snapshot().at.sid, FRPD.isOpen() || !!document.getElementById('frpd')]")
    if at != 'history': return f'Forward did not go to History ({at})'
    return 'the product pop-up stayed open over another section' if up else None


@guard('ipad ipad-portrait iphone')
def recruit_product_pictures_keep_fast_pitch_proportions(page):
    """2026-12-29 (Ethan: the Outdoor Camera photos in Fast Recruit > Products were "super tiny"): the pop-up fitted each picture whole
    into the room left over by the phone. Beside or above its phone, every Highlights picture must have the size and place it has in
    Fast Pitch (tools/frplace.json, in phone widths) on every screen, also an iPhone on its side; the phone stays on the card, and no
    feature button is cut off by the card or covered by the words (they were, on an iPhone on its side). On sideways cards the tiles sit
    in the middle of the pop-up, top to bottom (Ethan, the same day; a very low card may push them down under its longest words), and
    tiles + phone have the same margin left and right (it leaned 28 px to the right on an iPad)."""
    want = json.loads(Path(__file__).with_name('frplace.json').read_text()); bad = []
    vp = page.viewport_size; sizes = [vp] + ([{'width': 844, 'height': 390}] if vp['width'] < 600 else [])
    for z in sizes:
        page.set_viewport_size(z); page.goto('about:blank'); page.goto(sweep.BASE + 'recruit/index.html?art#products'); page.wait_for_timeout(5000)
        for k in ('ocp', 'dbcp', 'icp', 'therm'):
            r = page.evaluate("""async ([k, want]) => { const W = ms => new Promise(r => setTimeout(r, ms)), R = e => e.getBoundingClientRect(); if (!window.FRPD) return 'no FRPD';
              FRPD.close(); await W(400); FRPD.open(k); for (let t = 0; t < 40 && !document.querySelector('#frpd [data-fdf]'); t++) await W(100);
              const sec = document.querySelector('#frpd .hl'), inn = document.querySelector('#frpd .fd-in'); if (!sec) return k + ': no Highlights';
              inn.style.scrollSnapType = 'none'; inn.scrollTop = sec.offsetTop; await W(500);
              const bs = [...sec.querySelectorAll('[data-fdf]')]; if (want && want.length !== bs.length) return k + ': Highlights changed, run tools/frplace.py';
              for (let i = 0; i < bs.length; i++) { bs[i].click(); await W(600); const n = k + ' ' + bs[i].textContent.trim(), c = R(document.querySelector('#frpd .fd-cd'));
                const low = Math.max(...bs.map(b => R(b).bottom)); if (low > c.bottom + 1) return n + ': feature buttons run ' + Math.round(low - c.bottom) + ' px out of the card';
                const t = R(sec.querySelector('.hl-p')), over = Math.round(t.bottom - R(bs[0]).top); if (over > 2) return n + ': the words run ' + over + ' px into the buttons';
                const g = R(sec.querySelector('.hl-b')), off = Math.round(g.top + g.height / 2 - c.top - c.height / 2);
                if (c.width > c.height && Math.abs(off) > (c.height < 400 ? 30 : 3)) return n + ': the feature tiles sit ' + off + ' px off the middle of the pop-up';
                const fe = sec.querySelector('.hl-ph.on'), f = fe && R(fe), wide = f && f.width > f.height, lm = Math.round(g.left - c.left), rm = f && Math.round(c.right - f.right);
                if (c.width > c.height && c.height >= 400 && wide && Math.abs(lm - rm) > 4) return n + ': tiles and phone lean to one side: ' + lm + ' px free on the left, ' + rm + ' on the right';
                const w = want && want[i]; if (!w) continue; const p = R(sec.querySelector('.hl-ph.on')), m = sec.querySelector('.hl-pic.on'); if (!m) return n + ': no picture'; const q = R(m);
                if (p.left < c.left || p.right > c.right + 1 || p.top < c.top || p.bottom > c.bottom + 1) return n + ': the phone runs off the card';
                const got = [(q.left - p.left) / p.width, (q.top - p.top) / p.width, q.width / p.width, q.height / p.width];
                if (got.some((v, j) => Math.abs(v - w[j]) > 0.02)) return n + ': picture at ' + got.map(v => v.toFixed(2)) + ' phone widths, Fast Pitch has ' + w; }
              return null; }""", [k, want.get(k)])
            if r: bad.append('%sx%s %s' % (z['width'], z['height'], r))
    page.set_viewport_size(vp)
    return '; '.join(bad) or None


@guard('iphone')
def recruit_phone_card_copy_wraps_full_width_inside_its_card(page):
    """2026-12-18 (nightly design sweep): Fast Recruit on an upright iPhone: WebKit's text-wrap: pretty set card copy in a column
    about half its width, so Growth's card text ran out of the bottom of its cards, Preseason's "Knock at home" text ran toward the
    tab bar, Keys to success card 5's title poked above the card, and Environment's paragraph ran into its three pills. Card copy
    must wrap across its card's width and stay inside the card, and Environment's pills must sit below the paragraph."""
    CHK = """([sel, card]) => { const out = []; document.querySelectorAll(sel).forEach(c => { const cb = c.getBoundingClientRect(); if (cb.width < 20) return;
      c.querySelectorAll('div').forEach(e => { if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 30)) return;
        const g = document.createRange(); g.selectNodeContents(e); const ls = [...g.getClientRects()].filter(r => r.width > 1), eb = e.getBoundingClientRect();
        if (!ls.length) return; const top = Math.min(...ls.map(r => r.top)), bot = Math.max(...ls.map(r => r.bottom)), wide = Math.max(...ls.map(r => r.width));
        const name = (e.textContent || '').trim().slice(0, 24);
        if (top < cb.top - 1 || bot > cb.bottom + 1) out.push(card + ' "' + name + '" runs out of its card');
        const rows = new Set(ls.map(r => Math.round(r.top))).size;
        if (rows >= 3 && wide < eb.width * 0.62) out.push(card + ' "' + name + '" wraps in a column ' + Math.round(100 * wide / eb.width) + '% of its width'); }); });
      return out; }"""
    bad = []
    for hsh, sel, card in [('growth', '#sec-growth [data-name="Skill tile"]', 'Growth card'),
                           ('preseason-projections', '#sec-preseason-projections :is([data-name="Home market card"], [data-name="Blitz card"])', 'Preseason card'),
                           ('keys-to-success', '#sec-matts-big-3 [data-name="Rule card"]', 'Keys card')]:
        page.goto(sweep.BASE + 'recruit/index.html?art#' + hsh); page.wait_for_timeout(6000)
        n = page.evaluate("s => document.querySelectorAll(s).length", sel)
        if not n: return 'no cards found for ' + card
        bad += page.evaluate(CHK, [sel, card])
    page.goto(sweep.BASE + 'recruit/index.html?art#environment'); page.wait_for_timeout(6000)
    env = page.evaluate("""() => { const p = document.querySelector('#sec-environment [data-name="Environment intro"]'), t = document.querySelector('#sec-environment [data-name="Environment tags"]');
      if (!p || !t) return 'no Environment paragraph or pills'; const g = document.createRange(); g.selectNodeContents(p);
      const bot = Math.max(...[...g.getClientRects()].map(r => r.bottom)), top = Math.min(...[...t.children].map(c => c.getBoundingClientRect().top));
      return top < bot + 2 ? 'Environment pills overlap the paragraph (' + Math.round(bot - top) + 'px)' : null; }""")
    if env: bad.append(env)
    return '; '.join(bad[:4]) or None


@guard('iphone-landscape')
def doorbell_storage_caption_clear_of_the_phone_sideways_iphone(page):
    """2026-12-18 (design sweep): on Doorbell Camera Pro > Highlights (24/7 Continuous Playback) on an iPhone on its side, the
    "10 days / 30 days*" figures and captions were drawn over the phone's video and the *45 days footnote sat on the phone's bottom
    edge, with a 40px strip of the X-ray photo showing through. The caption block must sit right of the phone, inside the screen,
    clear of the round Bird's-eye button, and no strip of photo may show beside it."""
    pitch(page, 'dbcp/feat', 5000)
    r = page.evaluate("""() => { const c = document.querySelector('#dbmCap.on'), ph = document.getElementById('dbmPhone'); if (!c || !c.offsetWidth || !ph) return 'no storage caption';
      const p = ph.getBoundingClientRect(); let L = 1e9, T = 1e9, R = -1e9, B = -1e9;
      for (const n of c.querySelectorAll('b,span,em')) { const g = document.createRange(); g.selectNodeContents(n); const q = g.getBoundingClientRect(); if (!q.width) continue;
        if (q.left < p.right && q.right > p.left && q.top < p.bottom && q.bottom > p.top) return '"' + n.textContent.slice(0, 24) + '" is drawn on the phone';
        L = Math.min(L, q.left); T = Math.min(T, q.top); R = Math.max(R, q.right); B = Math.max(B, q.bottom); }
      if (L < 0 || T < 0 || R > innerWidth || B > innerHeight) return 'the caption runs off the screen';
      for (const b of document.querySelectorAll('#fpTools, #fpTools *')) { const q = b.getBoundingClientRect(); if (q.width && q.left < R && q.right > L && q.top < B && q.bottom > T) return 'the caption runs under the round Bird-eye view button'; }
      for (const im of document.querySelectorAll('#dbmCard>img')) { if (getComputedStyle(im).opacity < .5) continue; const fc = parseFloat(im.style.getPropertyValue('--fc')), fd = parseFloat(im.style.getPropertyValue('--fd'));
        if (fd - fc > 0 && fd - fc < 60) return 'a ' + Math.round(fd - fc) + 'px strip of the photo shows beside the phone'; }
      return null; }""")
    return r



@guard('ipad')
def focused_text_boxes_lighten_with_no_ring(page):
    """2026-12-19 (nightly design sweep): typing in Contacts' search drew a green ring around the filled search box (a fill and a
    border together). Forum's boxes, the announcement / Shareable content composer and Admin's search did the same. A focused text
    box only turns lighter. (Sign-in and Account settings fields, .pz-fl, are left as they are.)"""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3500)
    bad = page.evaluate("""() => { const out = [];
      for (const sh of document.styleSheets) { let rs; try { rs = sh.cssRules; } catch (e) { continue; }
        const walk = list => { for (const r of list) { if (r.cssRules && !r.selectorText) { walk(r.cssRules); continue; } const sel = r.selectorText || '';
          if (!/:focus(?!-visible)/.test(sel) || /pz-fl/.test(sel)) continue; const bs = r.style && r.style.boxShadow || '';
          if (/inset\s+0(px)?\s+0(px)?\s+0(px)?\s+[1-9]/.test(bs)) out.push(sel.slice(0, 60)); } };
        walk(rs); }
      return out; }""")
    if bad: return 'focus rings on filled boxes: ' + '; '.join(bad[:5])
    page.evaluate("() => shpcGo('shp:calls')"); page.wait_for_timeout(2000)
    r = page.evaluate("""async () => { const i = document.querySelector('.mc-q input'); if (!i) return 'no Contacts search'; const q = i.closest('.mc-q'), before = getComputedStyle(q).backgroundColor;
      i.focus(); await new Promise(r => setTimeout(r, 500)); const cs = getComputedStyle(q); if (cs.boxShadow !== 'none') return 'Contacts search draws a ring when focused';
      return cs.backgroundColor === before ? 'Contacts search shows no change when focused' : null; }""")
    return r


@guard('iphone iphone-landscape')
def recruit_product_popup_ends_above_the_tab_bar_on_phones(page):
    """2026-12-19 (nightly design sweep): Fast Recruit > Products pop-up on iPhones: the card ran down over Fast Recruit's tab bar
    (upright) and footer row (sideways), so "Why Vivint / Experience / ..." and the wordmark peeked out half hidden under its edge.
    On phones the card must end above the tab bar / footer row."""
    page.goto(sweep.BASE + 'recruit/index.html?art#products'); page.wait_for_timeout(6000)
    return page.evaluate("""async () => { if (!window.FRPD) return 'no FRPD'; FRPD.open('lock'); await new Promise(r => setTimeout(r, 1200));
      const c = document.querySelector('#frpd .fd-cd'); if (!c) return 'no pop-up card'; const b = c.getBoundingClientRect();
      for (const e of document.querySelectorAll('#pfoot, .shpn-corner, .pgflow')) { const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
        if (!r.width || r.top > innerHeight || r.top < innerHeight * 0.6 || cs.visibility === 'hidden' || +cs.opacity < 0.05) continue;
        if (b.bottom > r.top + 1 && b.left < r.right && b.right > r.left) return 'the card runs ' + Math.round(b.bottom - r.top) + 'px over ' + (e.id || e.className.split(' ')[0]); }
      return null; }""")


@guard('iphone ipad-portrait')
def recruit_product_popup_shows_the_whole_smart_hub_upright(page):
    """2026-12-19 (nightly design sweep): Fast Recruit > Products, Smart Hub Pro 2 pop-up on an upright iPhone / iPad: the wide hub
    clip was cropped to fill the tall card, so only the middle of the hub's screen showed (tile names cut to "kyard", "Fro") with hard
    shelf lines across it. Upright, the clip must show whole across the card (no wider than it), above the headline."""
    page.goto(sweep.BASE + 'recruit/index.html?art#products'); page.wait_for_timeout(6000)
    return page.evaluate("""async () => { if (!window.FRPD) return 'no FRPD'; FRPD.open('shp2');
      for (let t = 0; t < 40 && !document.querySelector('#frpd .ov .ov-m'); t++) await new Promise(r => setTimeout(r, 100));
      await new Promise(r => setTimeout(r, 700));
      const m = document.querySelector('#frpd .ov .ov-m'), c = document.querySelector('#frpd .fd-cd'), h = document.querySelector('#frpd .ov-t');
      if (!m || !c || !h) return 'no Smart Hub overview';
      const a = m.getBoundingClientRect(), b = c.getBoundingClientRect(), t = h.getBoundingClientRect();
      const vw = m.videoWidth || 1376, vh = m.videoHeight || 1032, shown = a.width / a.height;
      if (getComputedStyle(m).objectFit === 'cover' && Math.abs(shown - vw / vh) > 0.05) return 'the hub clip is cropped to ' + Math.round(100 * shown / (vw / vh)) + '% of its width';
      if (a.width > b.width + 1) return 'the hub clip is wider than the card';
      if (a.bottom > t.top + a.height * 0.25) return 'the headline sits over the hub';
      return null; }""")


@guard('ipad ipad-portrait duo')
def pitch_page_label_clear_of_the_title(page):
    """Fast Pitch Videos / Moving Options: the green page label touched the title, and stood 48px right of it on the Duo (nightly design sweep 2026-12-23)"""
    for pg, sel in (('videos', '#p-videos .vl2-h h2'), ('moves', '#p-moves>h2')):
        page.goto(sweep.BASE + 'pitch/index.html?art#go=' + pg, timeout=60000); page.wait_for_timeout(4500)
        m = page.evaluate(r"""s => { const g = document.querySelector('#gTitle span:not(.out)').getBoundingClientRect(), e = document.querySelector(s), r = document.createRange(); r.selectNodeContents(e);
          const h = r.getBoundingClientRect(), fs = parseFloat(getComputedStyle(e).fontSize) * (e.getBoundingClientRect().height / e.offsetHeight), cap = h.top + h.height / 2 - fs * .36;
          if (cap - g.bottom < 5) return 'the page label is ' + (cap - g.bottom).toFixed(1) + 'px above the title capitals';
          // (the open Duo, 2026-12-30: no side bar, so the menu button and Back stand top left and the label follows Back on their row)
          if (document.documentElement.classList.contains('shp-duo-in')) { const B = [...document.querySelectorAll('body > .shpn-rtg')].map(e => e.getBoundingClientRect()).filter(q => q.width && q.top < 90), x = Math.max(...B.map(q => q.right)), t = B.find(q => q.right === x);
            return !t ? 'no Back button' : g.left < x + 2 || g.left > x + 24 ? 'the page label stands ' + (g.left - x).toFixed(1) + 'px from Back' : Math.abs((g.top + g.bottom) / 2 - (t.top + t.bottom) / 2) > 6 ? 'the page label is not level with Back' : null; }
          if (Math.abs(g.left - h.left) > 6) return 'the page label starts ' + (g.left - h.left).toFixed(1) + 'px off the title';
          return null; }""", sel)
        if m: return pg + ': ' + m


@guard('ipad ipad-portrait')
def pitch_full_photos_reach_every_edge_with_the_bar_hidden(page):
    """Fast Pitch NRG / Installation: with the side bar hidden the photo sat in a black frame (nightly design sweep 2026-12-23)"""
    page.add_init_script("try { localStorage.setItem('shpc_rail', 'off'); } catch (e) {}")
    for pg, sel in (('nrg', '#p-nrg>.ng-bg'), ('install', '#p-install>.lh-media')):
        page.goto(sweep.BASE + 'pitch/index.html?art#go=' + pg, timeout=60000); page.wait_for_timeout(4500)
        m = page.evaluate(r"""s => { const b = document.querySelector(s), r = b.getBoundingClientRect(), pg = b.parentElement;
          if (r.left > 1 || r.top > 1 || r.right < innerWidth - 1 || r.bottom < innerHeight - 1) return 'the photo stops at ' + [r.left, r.top, r.right, r.bottom].map(Math.round);
          if (getComputedStyle(pg).overflow !== 'visible') return 'the page cuts the photo at its own edge';
          const i = b.matches('.lh-media') && b.querySelector('img').getBoundingClientRect(); if (i && i.bottom < innerHeight - 1) return 'the picture stops at ' + Math.round(i.bottom);
          return null; }""", sel)
        if m: return pg + ': ' + m


@guard('duo')
def duo_pitch_footer_pills_are_whole(page):
    """Fast Pitch on the opened Duo: the stage edge sliced the bottom off All Products and the page menus (nightly design sweep 2026-12-23)"""
    page.goto(sweep.BASE + 'pitch/index.html?art#go=buyouts', timeout=60000); page.wait_for_timeout(4500)
    return page.evaluate(r"""() => { const st = document.querySelector('#stage'), s = st.getBoundingClientRect(), b = document.querySelector('#prodBtn').getBoundingClientRect(), c = getComputedStyle(st);
      const k = s.height / st.offsetHeight, m = /inset\(0(?:px)? 0(?:px)? (-?[\d.]+)px/.exec(c.clipPath), cut = c.overflow === 'hidden' ? s.bottom : m ? s.bottom - parseFloat(m[1]) * k : innerHeight;
      if (!b.height) return 'All Products is missing';
      return b.bottom > cut + .5 ? 'All Products is cut ' + (b.bottom - cut).toFixed(1) + 'px short' : null; }""")


@guard('iphone')
def pitch_specs_copy_is_whole_on_iphone(page):
    """Fast Pitch camera Specs on iPhone: "On-Device AI Processing" was cut off mid-sentence (nightly design sweep 2026-12-23)"""
    for pg, sc in (('ocp', '#ocScroll'), ('dbcp', '#dbScroll')):
        page.goto(sweep.BASE + 'pitch/index.html?art#go=' + pg + '/specs', timeout=60000); page.wait_for_timeout(4500)
        m = page.evaluate(r"""s => { const p = [...document.querySelectorAll(s + ' [data-t=specs] .fsp-co p')].filter(e => e.offsetHeight); if (!p.length) return 'no spec copy found';
          const c = p.find(e => e.scrollHeight > e.clientHeight + 2); if (c) return 'cut off: ' + c.textContent.slice(0, 40);
          const im = [...document.querySelectorAll(s + ' [data-t=specs] .fsp-im')].find(e => e.offsetHeight); return im && im.getBoundingClientRect().height < 200 ? 'the camera picture shrank to ' + Math.round(im.getBoundingClientRect().height) : null; }""", sc)
        if m: return pg + ': ' + m


@guard('ipad ipad-portrait iphone iphone-landscape')
def pitch_social_title_is_real_text(page):
    """Fast Pitch Social: its title was part of the picture, in another font and off the other pages' left edge (nightly design sweep
    2026-12-23). The whole page is live since 2026-12-27: a real title and four network tiles, none cut off at the sides."""
    page.goto(sweep.BASE + 'pitch/index.html?art#go=social', timeout=60000); page.wait_for_timeout(4500)
    return page.evaluate(r"""() => { const h = document.querySelector('#p-social h2'), t = [...document.querySelectorAll('#p-social .sot')]; if (!h || !h.offsetHeight) return 'the real title is hidden';
      if (t.length !== 4) return 'the four networks are not all there'; const N = e => e.querySelector('b').textContent, b = t.find(e => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth; });
      if (b) return N(b) + ' runs off the side of the screen';
      for (const e of t) { if (!/^https:\/\/www\.(facebook\.com\/VivintHome|instagram\.com\/vivint|tiktok\.com\/@vivint|youtube\.com\/@vivint)\/?$/.test(e.href)) return N(e) + ' does not open the real page';
        const f = e.querySelector('.iph').getBoundingClientRect(), i = e.querySelector('.so-s img'), r = i.getBoundingClientRect(); if (!i.naturalWidth) return N(e) + ': its page picture is missing';
        if (Math.abs(f.height / f.width - 2.081) > .03) return N(e) + ': the phone is squashed'; if (r.bottom < f.bottom - f.width * .06) return N(e) + ': the page ends before the phone does'; }
      return null; }""")


@guard('ipad iphone')
def pitch_specs_never_shows_the_other_side(page):
    """2026-12-27 (Ethan): "On the specs section, when you're looking at hardware, you can see the edge of the device from the specs tab
    overhanging" (myQ Garage and four more, side bar hidden). Hardware must show nothing of Specs and Specs nothing of Hardware, and no
    callout may start left of the section, where it is cut."""
    for rail in ('on', 'off'):
        page.evaluate("(r) => localStorage.setItem('shpc_rail', r)", rail)
        for k in ('garage', 'lock', 'plug', 'motion', 'smokeco'):
            pitch(page, k + '/specs', 2600)
            r = page.evaluate(r"""async () => { const s = document.querySelector('#prScroll [data-t=specs]'), P = [...s.querySelectorAll('.fsp-pane')]; if (P.length < 2) return null;
              const E = p => { let a = 1e9, b = -1e9; p.querySelectorAll('img,video,.fst,.fsp-co').forEach(e => { const r = e.getBoundingClientRect(); if (r.width) { a = Math.min(a, r.left); b = Math.max(b, r.right); } }); return [a, b]; };
              if (E(P[1])[0] < innerWidth - 1) return 'the Specs side shows on Hardware'; if (E(P[0])[0] < s.getBoundingClientRect().left - 1) return 'a Hardware callout is cut at the left';
              const b = s.querySelector('[data-fs=s]'); if (!b) return null; b.click(); await new Promise(r => setTimeout(r, 900)); return E(P[0])[1] > 1 ? 'the Hardware side shows on Specs' : null; }""")
            if r: page.evaluate("() => localStorage.setItem('shpc_rail', 'on')"); return k + ': ' + r + ', side bar ' + rail
    page.evaluate("() => localStorage.setItem('shpc_rail', 'on')")
    return None


@guard('ipad ipad-portrait')
def recruit_bright_photos_keep_their_shade(page):
    """Fast Recruit Travel / Freedom / Housing: the even shade over their bright photos was hidden, green and grey words washed out (nightly design sweep 2026-12-23)"""
    page.goto(sweep.BASE + 'recruit/index.html?art#travel', timeout=60000); page.wait_for_timeout(6000)
    return page.evaluate(r"""() => { const l = [...document.querySelectorAll('.board [data-name="Blend to black"]')].filter(e => { const p = e.closest('.pbsec'); return p ? /travel|freedom|housing/.test(p.dataset.sid) : e.closest('#sec-travel, #sec-freedom, #sec-housing'); });
      if (!l.length) return 'no shade found'; const b = l.find(e => { const c = getComputedStyle(e); return c.display === 'none' || !/0\.45/.test(c.backgroundColor); }); return b ? 'the shade over a bright photo is off' : null; }""")


@guard('ipad')
def recruit_blitz_card_holds_its_words(page):
    """Fast Recruit Preseason projections: the Preseason blitzes copy ran onto the card's bottom edge (nightly design sweep 2026-12-23)"""
    page.goto(sweep.BASE + 'recruit/index.html?art#preseason-projections', timeout=60000); page.wait_for_timeout(6000)
    return page.evaluate(r"""() => { const s = document.querySelector('#sec-preseason-projections'), a = s.querySelector('[data-name="Blitz card"]'), b = s.querySelector('[data-name="Home market card"]');
      for (const c of [a, b]) { const r = c.getBoundingClientRect(), t = c.firstElementChild.lastElementChild.getBoundingClientRect(); if (r.bottom - t.bottom < 10) return c.dataset.name + ': the words end ' + (r.bottom - t.bottom).toFixed(1) + 'px from the edge'; }
      return b.getBoundingClientRect().top - a.getBoundingClientRect().bottom < 6 ? 'the two cards touch' : null; }""")


@guard('ipad-portrait')
def recruit_upright_pills_have_their_own_spot(page):
    """Fast Recruit on an upright iPad: the calculators' role switch touched Sales rules, History's swipe hint stood off centre (nightly design sweep 2026-12-23)"""
    page.goto(sweep.BASE + 'recruit/index.html?art#commission-calculator', timeout=60000); page.wait_for_timeout(6000)
    m = page.evaluate(r"""() => { const t = document.querySelector('[data-name="Pay scale toggle"]').getBoundingClientRect(), f = document.querySelector('#sec-pay-scales > .favpin .ffp').getBoundingClientRect();
      return t.top - f.bottom < 6 ? 'the role switch is ' + (t.top - f.bottom).toFixed(1) + 'px under Sales rules' : null; }""")
    if m: return m
    page.goto('about:blank'); page.goto(sweep.BASE + 'recruit/index.html?art#history', timeout=60000); page.wait_for_timeout(6000)
    return page.evaluate(r"""() => { const h = document.querySelector('[data-name="Swipe hint"] > div').getBoundingClientRect(), s = document.querySelector('#sec-history').getBoundingClientRect(), d = (h.left + h.right) / 2 - (s.left + s.right) / 2;
      return Math.abs(d) > 4 ? 'the swipe hint is ' + d.toFixed(1) + 'px off centre' : null; }""")


def duo_out(page, url):
    """The Duo closed (461x678) or open sideways (951x669) with the page running under iOS's clock, battery and camera column at the right edge,
    which iOS reports as an 84pt right margin (read off Ethan's Duo: 0 / 84 / 34 / 0). Some launches don't give the page that column: no margin,
    a page 382 or 867 wide."""
    if page.viewport_size['width'] > 700: page.set_viewport_size({'width': 951, 'height': 669})
    duo_env(page, url, right=84, bottom=34)


@guard('duo-out')
def duo_closed_buttons_clear_of_the_clock(page):
    """2026-12-23 (Ethan's screenshot): on the closed Duo the clock and battery column covered Fast Recruit's GUIDE and star (and the
    Dashboard's photo). (Its page bar stands in the strip since 2026-12-30: duo_strip_pills_share_the_clock_column.)"""
    for url in ('index.html?pick&art', 'recruit/index.html?art', 'recruit/index.html?art#averages', 'recruit/index.html?art#awards', 'pitch/index.html?art', 'pitch/index.html?art#go=ocp'):
        duo_out(page, url)
        m = page.evaluate("""() => { const hit = new Set();
          for (let x = 384; x <= 446; x += 4) for (let y = 16; y <= 168; y += 4) { let e = document.elementFromPoint(x, y); e = e && e.closest('button, a, [role=button], .fstar'); if (!e) continue;
            const r = e.getBoundingClientRect(); if (r.width > 280 || r.height > 220) continue; hit.add((e.getAttribute('aria-label') || e.textContent || e.id).trim().slice(0, 30)); }
          return hit.size ? 'under the clock column: ' + [...hit].join(', ') : null; }""")
        if m: return url + ': ' + m


@guard('iphone duo-out')
def recruit_phone_section_menu_is_whole(page):
    """2026-12-23 (Ethan's screenshot): Fast Recruit's section menu on iPhones was cut off flat at the bottom (last sections gone, square
    corners): the opening animation kept clipping it at a size from before the menu was measured. Read from the drawn pixels, because
    the computed styles looked right. The panel must be drawn down past the last section, with rounded bottom corners, above the bar."""
    import cv2, numpy as np
    for sec in ('opportunity', 'experience', 'why-vivint'):
        page.goto('about:blank'); page.goto(sweep.BASE + 'recruit/index.html?art#' + sec, timeout=60000); page.wait_for_timeout(5000)
        page.add_style_tag(content='html.pph .layer.pnav-open .board nav::before { background: #f0f !important; } .board nav a { opacity: 0 !important; }')
        page.evaluate("() => document.querySelector('#phdr .ph-sec').click()"); page.wait_for_timeout(1800)
        r = page.evaluate("""() => { const n = [...document.querySelectorAll('.layer.pnav-open .board nav')].pop(); if (!n) return null; const t = n.querySelector('a > span:last-child'), px = parseFloat(getComputedStyle(t).fontSize) * t.getBoundingClientRect().height / t.offsetHeight; const as = [...n.querySelectorAll(':scope > a')].map(a => a.getBoundingClientRect()).filter(q => q.height);
          return { px, last: Math.max(...as.map(q => q.bottom)), foot: document.querySelector('#pfoot').getBoundingClientRect().top }; }""")
        if not r: return sec + ': the section menu did not open'
        if r['px'] < 12.5: return f"{sec}: the section names are only {r['px']:.1f}px on screen"
        im = cv2.imdecode(np.frombuffer(page.screenshot(), np.uint8), 1).astype(int)
        pink = (im[:, :, 2] > 200) & (im[:, :, 1] < 60) & (im[:, :, 0] > 200); ys, xs = np.nonzero(pink)
        if not len(ys): return sec + ': the menu panel is not drawn'
        bot = int(ys.max())
        if bot < r['last'] + 2: return f"{sec}: the menu is cut off at {bot}, its last section ends at {round(r['last'])}"
        if bot > r['foot'] - 4: return f"{sec}: the menu runs into the page bar ({bot}, bar at {round(r['foot'])})"
        if np.count_nonzero(pink[bot - 1]) > (xs.max() - xs.min()) - 6: return sec + ': the menu has square bottom corners'


@guard('ipad')
def usage_report_counts_everyone_in_one_pass(page):
    """2026-12-23: Admin showed no usage times for anyone: the database report (shp_insights) reread the whole usage log for each
    person, passed the server's 8 second limit at 444 people, and Admin then hides every time. Sessions and time per app must be
    counted once for everyone (the se / ap steps), never looked up person by person, in every SQL file that is safe to run."""
    bad = []
    for f in ('connect/poc/supabase.sql', 'supabase/insights-fast.sql'):
        t = (sweep.ROOT / f).read_text(); i = t.find('function public.shp_insights(')
        body = re.sub(r'--[^\n]*', '', t[i:t.find('$$;', i)]) if i >= 0 else ''
        if not body: bad.append(f + ' has no shp_insights'); continue
        if re.search(r'where\s+\w+\.user_id\s*=\s*v\.user_id', body): bad.append(f + ' rereads the usage log for each person')
    return '; '.join(bad) or None


@guard('iphone')
def leaving_a_3d_scene_gives_its_memory_back(page):
    """2026-12-23, crash report #37 (iPhones closing Fast Pitch in the 3D Home and the Smart Hub): Safari kept a 3D frame whole long
    after Fast Pitch let go of it (iOS Simulator: ~340 MB still held 30 s later, the next 3D scene loading on top). Each 3D scene now
    hands its memory back itself (its __free) just before Fast Pitch drops the frame: the biggest shape's memory must be gone the
    moment the frame is, for the house and for the Smart Hub, and the house must still open again afterwards."""
    page.add_init_script("try{Object.defineProperty(navigator,'maxTouchPoints',{get:()=>5})}catch(e){}")
    page.goto(sweep.BASE + 'pitch/index.html?art', timeout=60000); page.wait_for_timeout(3000)
    hold = """sel => { const w = document.querySelector(sel).contentWindow; let big = null;
      (w.__tour || w.__emu).scene.traverse(x => { const a = x.geometry && x.geometry.attributes && x.geometry.attributes.position; if (a && a.array && (!big || a.array.byteLength > big.byteLength)) big = a.array; });
      (window.__g3 = window.__g3 || {})[sel] = big; return big ? big.buffer.byteLength : 0; }"""
    left = "sel => { const b = window.__g3[sel]; return b ? b.buffer.byteLength : -1; }"
    page.evaluate("() => document.querySelector('#hmode button[data-hm=\"3d\"]').click()")
    try: page.wait_for_function("() => { const f = document.querySelector('#tour3d iframe'); return !!(f && f.contentWindow && f.contentWindow.__booted && f.contentWindow.__tour); }", timeout=90000)
    except Exception: return 'the 3D Home did not open'
    page.wait_for_timeout(2500)
    if page.evaluate(hold, '#tour3d iframe') < 100000: return 'no big shape found in the 3D Home (the check needs one)'
    page.evaluate("() => go('hub')")
    try: page.wait_for_function("() => !document.querySelector('#tour3d iframe')", timeout=15000)
    except Exception: return 'the 3D Home was not let go of when the Smart Hub opened'
    n = page.evaluate(left, '#tour3d iframe')
    if n: return 'the 3D Home was dropped still holding its shapes (%d bytes in the biggest one)' % n
    try: page.wait_for_function("() => { const w = document.getElementById('emuF').contentWindow; return !!(w && w.__emu && w.__free); }", timeout=60000)
    except Exception: return "the Smart Hub's 3D did not open, or has no way to give its memory back"
    page.wait_for_timeout(1500)
    if page.evaluate(hold, '#emuF') < 10000: return 'no big shape found in the Smart Hub 3D (the check needs one)'
    page.evaluate("() => { stack = ['home']; show('home'); }")
    try: page.wait_for_function("() => document.getElementById('emuF').getAttribute('src') === 'about:blank'", timeout=15000)
    except Exception: return "the Smart Hub's 3D was not let go of after leaving its page"
    n = page.evaluate(left, '#emuF')
    if n: return "the Smart Hub's 3D was dropped still holding its shapes (%d bytes in the biggest one)" % n
    try: page.wait_for_function("() => { const f = document.querySelector('#tour3d iframe'); return !!(f && f.contentWindow && f.contentWindow.__booted && !f.contentWindow.__freed); }", timeout=90000)
    except Exception: return 'the 3D Home did not open again after its memory was given back'
    return None


@guard('iphone')
def preview_opens_after_the_graphics_chip_drops_out(page):
    """2026-12-26, crash report #154 (an iPhone in the 3D Home): the phone dropped the graphics surface at the moment PreView was making
    its own. PreView stopped half made and stayed dead, and when the surface came back three.js woke that half-made drawing engine and
    threw "undefined is not an object (evaluating 'se.autoReset')". With the first surface lost and then given back, PreView must
    still open on its product, with no script error."""
    errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    pitch(page, '3d', 9000)
    fr = next((f for f in page.frames if '/assets/tour/' in f.url), None)
    if not fr: return 'the 3D Home did not load'
    fr.wait_for_function("() => window.__tour && window.__tour.MODELS", timeout=40000)
    fr.evaluate("""() => { const P = HTMLCanvasElement.prototype, get = P.getContext; window.__lost = 0;
      P.getContext = function (t, a) { const c = get.call(this, t, a);
        if (c && this.id === 'pvC' && /webgl/.test(t) && !window.__lost) { window.__lost = 1; const x = c.getExtension('WEBGL_lose_context'); x.loseContext();
          setTimeout(() => { x.restoreContext(); window.__lost = 2; }, 1500); }
        return c; };
      window.postMessage({ fpTourCtl: 'pv', on: true, k: 'ocp' }, '*'); }""")
    try: fr.wait_for_function("() => window.__lost === 2", timeout=30000)
    except Exception: return 'PreView never asked for a drawing surface (the check needs one)'
    page.wait_for_timeout(1500)
    if errs: return 'script error when the graphics came back: ' + errs[0]
    try: fr.wait_for_function("() => window.__tour.pv && window.__tour.pv.state.on && window.__tour.pv.state.P.model", timeout=30000)
    except Exception: return 'PreView stayed dead after the graphics came back'
    return 'script error: ' + errs[0] if errs else None


@guard('iphone-landscape')
def product_video_card_sits_above_the_bar(page):
    """Fast Pitch product Videos on a sideways iPhone: the video's title and Tap for sound faded out under the footer (nightly design sweep 2026-12-27)"""
    page.goto(sweep.BASE + 'pitch/index.html?art#go=therm/videos', timeout=60000); page.wait_for_timeout(5500)
    g = page.evaluate("() => { const s = document.querySelector('#thScroll .xvid').getBoundingClientRect(), c = document.querySelector('#thScroll .xv-card').getBoundingClientRect(), h = document.querySelector('#thScroll .xvid .xh').getBoundingClientRect(); return [(c.bottom - s.top) / s.height, c.left > h.left + 100]; }")
    return None if g[0] < .84 and g[1] else f'the video card ends at {g[0]:.0%} of the section'


@guard('ipad-portrait iphone')
def packages_note_clears_the_last_card(page):
    """Fast Pitch Packages, upright: "Costs assume 60 months" was printed on the last card's edge (nightly design sweep 2026-12-27)"""
    page.goto(sweep.BASE + 'pitch/index.html?art#go=packages', timeout=60000); page.wait_for_timeout(4500)
    g = page.evaluate("() => { const w = document.querySelector('#pk2'), c = w.lastElementChild, k = w.getBoundingClientRect().height / w.offsetHeight; return (w.getBoundingClientRect().bottom - c.getBoundingClientRect().bottom) / k - parseFloat(getComputedStyle(w, '::after').height); }")
    return None if g > 6 else f'only {g:.0f} px between the last card and the note'


@guard('iphone')
def packages_cards_keep_their_height_every_visit(page):
    """Fast Pitch Packages, upright iPhone: with any transition on the page, each visit measured the cards' old height and they crept 1 to 2 px (2026-12-28)"""
    page.goto(sweep.BASE + 'pitch/index.html?art', timeout=60000); page.wait_for_timeout(4000)
    page.add_style_tag(content='*,*::before,*::after{transition-duration:1ms!important;transition-delay:0s!important;animation-duration:1ms!important}')
    seen = []
    for _ in range(4):
        page.evaluate("() => { location.hash = '#go=packages'; }"); page.wait_for_timeout(2200)
        seen.append(page.evaluate("() => [...document.querySelectorAll('#p-packages.on .pk2-r')].map(e => e.offsetTop + '/' + e.offsetHeight).join(' ')"))
        page.evaluate("() => { location.hash = '#go=home'; }"); page.wait_for_timeout(600)
    if len(seen[0].split()) != 4: return f'Packages did not open with its four cards: {seen[0]!r}'
    return None if len(set(seen)) == 1 else 'the cards moved between visits: ' + ' | '.join(seen)


@guard('ipad')
def doorbell_history_note_clears_the_wordmark(page):
    """Fast Pitch Doorbell History, side bar hidden: the footnote sat on the Vivint wordmark (nightly design sweep 2026-12-27)"""
    page.add_init_script("try { localStorage.setItem('shpc_rail', 'off'); } catch (e) {}")
    page.goto(sweep.BASE + 'pitch/index.html?art#go=dbcp/hist', timeout=60000); page.wait_for_timeout(5500)
    g = page.evaluate("() => document.querySelector('#barlogo').getBoundingClientRect().top - document.querySelector('#dbHist .dbhfn').getBoundingClientRect().bottom")
    return None if g > 10 else f'{g:.0f} px between the note and the wordmark'


@guard('ipad ipad-portrait duo')
def three_year_plan_rows_stay_on_one_line(page):
    """Fast Recruit 3 Year Plan: the small notes under the amounts ran into the next row and the row titles broke in two (nightly design sweep 2026-12-27)"""
    page.goto(sweep.BASE + 'recruit/index.html?art#3-year-plan', timeout=60000); page.wait_for_timeout(7000)
    bad = page.evaluate("""() => { const s = document.querySelector('#sec-three-year-plan'); if (!s) return ['no 3 Year Plan']; const o = [];
      for (const row of s.querySelectorAll('[data-name="Row labels"] > div, [data-name="Plan year"] > div')) { const R = row.getBoundingClientRect(); if (!R.height) continue;
        const t = [...row.querySelectorAll('div')].filter(e => e.textContent.trim() && !e.children.length).map(e => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); }).filter(r => r.height);
        if (t.length && Math.max(...t.map(r => r.bottom)) - Math.min(...t.map(r => r.top)) > R.height * .95) o.push(row.textContent.trim().slice(0, 30)); }
      return o; }""")
    return None if not bad else 'rows on two lines: ' + '; '.join(bad[:4])


@guard('ipad')
def camera_spec_lines_start_at_their_text(page):
    """Fast Pitch Outdoor Camera and Doorbell Specs: lines floated under their text or touched it (nightly design sweep 2026-12-27)"""
    for k, box in (('ocp', '#ocStrip'), ('dbcp', '#dbScroll [data-t=specs] .strip')):
        page.goto('about:blank'); page.goto(sweep.BASE + f'pitch/index.html?art#go={k}/specs', timeout=60000); page.wait_for_timeout(5000)
        bad = page.evaluate("""b => { const p = document.querySelector(b + ' .fsp-pane'), L = [...p.querySelectorAll('.fsp-ln line')].map(l => l.getBoundingClientRect()), k = p.getBoundingClientRect().width / p.offsetWidth;
          return [...p.querySelectorAll('.fsp-co.r')].filter(c => { const r = c.getBoundingClientRect(); return !L.some(l => l.top > r.top && l.top < r.bottom && l.left - r.right > 6 * k && l.left - r.right < 40 * k); }).map(c => c.querySelector('b').textContent); }""", box)
        if bad: return f'{k}: no line starts beside ' + ', '.join(bad)


@guard('ipad duo iphone')
def pale_product_photos_have_a_top_shade(page):
    """Fast Pitch Chime Extender and Thermostat overviews: Tiles | 3D Home | PreView was white on a cream photo (nightly design sweep 2026-12-27)"""
    for p, box in (('prod', '#prScroll'), ('therm', '#thScroll')):
        page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art#go=' + p, timeout=60000); page.wait_for_timeout(4500)
        bg = page.evaluate("b => getComputedStyle(document.querySelector(b + ' .lhero .lh-scrim')).backgroundImage", box)
        a = re.search(r'linear-gradient\((?:180deg, )?rgba\(0, 0, 0, ([.\d]+)\) 0', bg)
        if not a or float(a.group(1)) < .4: return f'{p}: no shade behind the top row ({bg[:70]})'


@guard('ipad-portrait')
def compat_cards_have_no_black_corner_specks(page):
    """Fast Pitch Compatibility, upright iPad: the cut-out pictures brought black corner specks into the white cards (nightly design sweep
    2026-12-27). The pictures are separate cut-outs now: every one must have see-through corners (no box of its own on the gray tile)."""
    page.goto(sweep.BASE + 'pitch/index.html?art#go=compat', timeout=60000); page.wait_for_timeout(4000)
    return page.evaluate("""async () => { const seen = new Set(), bad = []; for (const v of ['p', 's']) { cm(v); document.querySelectorAll('#cmp .cmp-s img').forEach(i => seen.add(i.getAttribute('src'))); }
      if (seen.size < 70) return 'only ' + seen.size + ' pictures';
      for (const u of seen) { const im = new Image(); im.src = u; try { await im.decode(); } catch (e) { bad.push(u); continue; }
        const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
        const a = (p, q) => x.getImageData(p, q, 1, 1).data[3], W = c.width - 1, H = c.height - 1; if ([a(0, 0), a(W, 0), a(0, H), a(W, H)].filter(n => n > 200).length > 1) bad.push(u); }
      return bad.length ? 'pictures with a box behind them: ' + bad.join(', ') : null; }""")


@guard('iphone ipad ipad-portrait')
def compat_covers_every_brand(page):
    """2026-12-27 (Ethan: Compatibility covers every third-party device, with a left menu of logos and product pictures): each menu button
    opens its own section with loaded pictures, the menu never sits on the page's words or tiles, Alexa reads No longer compatible with its
    pictures faded, and the limits reps must know stay on the page."""
    page.goto(sweep.BASE + 'pitch/index.html?art#go=compat', timeout=60000); page.wait_for_timeout(4500)
    want = ['sensors', 'google', 'hue', 'zwave', 'nest', 'solar', 'reliant', 'myq', 'alexa']
    got = page.evaluate("() => [...document.querySelectorAll('#barRight [data-cptab]')].map(b => b.dataset.cptab)")
    if got != want: return 'the menu lists ' + ', '.join(got)
    for k in want:
        page.evaluate("k => document.querySelector('#barRight [data-cptab=\"' + k + '\"]').click()", k); page.wait_for_timeout(1300)
        r = page.evaluate("""k => { const B = e => e.getBoundingClientRect(), n = document.querySelector('.cpn[data-t="' + k + '"]'), S = document.querySelector('.cpS'), bar = document.getElementById('barRight');
          if (Math.abs(B(n).top - B(S).top) > 6) return 'the menu button does not open its section';
          if (!bar.querySelector('[data-cptab="' + k + '"]').classList.contains('on')) return 'the menu does not light its section';
          for (const e of n.querySelectorAll('h2, em, .cpb-p, .cpt > div, .cpw li, .cmp-b')) { const r = B(e); if (r.width && (r.left < -1 || r.right > innerWidth + 1)) return 'runs off the screen: ' + e.textContent.trim().slice(0, 30);
            const b = B(bar); if (innerWidth > 600 && r.width && r.left < b.right - 1 && r.right > b.left && r.top < b.bottom && r.bottom > b.top) return 'the menu sits on: ' + e.textContent.trim().slice(0, 30); }
          if (/apple home|homekit|\bsiri\b/i.test(S.textContent)) return 'names Apple Home (Ethan: leave it off)';
          if (k === 'sensors') return /old panel itself is never compatible/i.test(n.textContent) ? null : 'lost the line that the old panel is never compatible';
          const im = [...n.querySelectorAll('.cpt img')]; if (im.length < 2) return 'has no product pictures'; const bad = im.filter(i => !i.naturalWidth); if (bad.length) return 'missing picture ' + bad[0].getAttribute('src');
          const must = { google: /cannot disarm/i, hue: /Bridge Pro does not connect/i, zwave: /not every Z-Wave device is guaranteed/i, solar: /SolarEdge is confirmed only/i, myq: /one-time \$50 integration fee/i, alexa: /No longer compatible[^]*November 4, 2025/i }[k]; if (must && !must.test(n.textContent)) return 'lost a limit reps must know';
          return k === 'alexa' && +getComputedStyle(im[0]).opacity > .6 ? 'the Alexa pictures are not faded' : null; }""", k)
        if r: return k + ': ' + r
    return None


@guard('iphone')
def compat_text_never_shows_behind_the_menu(page):
    """2026-12-28 (preview): upright iPhone, the longer Compatibility sections (Google, Hue, Z-Wave, Alexa) showed their words through the
    bottom menu. Read from the picture: with the menu hidden, the strip it stands on must be plain black, and each section's last line must
    be able to scroll clear above it."""
    import io
    from PIL import Image
    page.goto(sweep.BASE + 'pitch/index.html?art#go=compat', timeout=60000); page.wait_for_timeout(4500)
    for k in ('google', 'hue', 'zwave', 'alexa'):
        page.evaluate("k => document.querySelector('#barRight [data-cptab=\"' + k + '\"]').click()", k); page.wait_for_timeout(1400)
        b = page.evaluate("() => { const r = document.getElementById('barRight').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }")
        st = page.add_style_tag(content='#bar,#barRight,#pnBack{visibility:hidden!important}#barRight *{visibility:hidden!important}'); page.wait_for_timeout(300)
        im = Image.open(io.BytesIO(page.screenshot(clip={'x': b[0], 'y': b[1], 'width': b[2], 'height': b[3]}))).convert('L'); st.evaluate('e => e.remove()')
        if im.getextrema()[1] > 40: return k + ': its words show behind the menu'
        end = page.evaluate("""k => { const S = document.querySelector('.cpS'), n = document.querySelector('.cpn[data-t="' + k + '"]'); S.style.scrollSnapType = 'none'; S.scrollTop = n.offsetTop + n.offsetHeight - S.clientHeight;
          const l = [...n.querySelectorAll('.cpw li')].pop().getBoundingClientRect().bottom; S.style.scrollSnapType = ''; return l; }""", k)
        if end > b[1] - 14: return k + ': its last line cannot scroll clear of the menu'
    return None


@guard('ipad')
def compat_answers_hold_together(page):
    """2026-12-27 (Ethan: reps use this at the door to tell if a customer's sensors work with our panel): every panel must list sensors,
    every sensor must say why, and nothing without a source may read Compatible (encrypted and other-signal families stay Not compatible,
    wired stays "not guaranteed"). The translator is never named (Ethan 2026-12-27: customers do not need it). No DIY system's sensors work with our panel (Ethan 2026-12-27): Cove, Ring, SimpliSafe, abode, Arlo, Wyze, and ADT+."""
    page.goto(sweep.BASE + 'pitch/index.html?art#go=compat', timeout=60000); page.wait_for_timeout(4000)
    return page.evaluate("""() => { const card = document.getElementById('cmCard'), ids = v => { cm(v); return [...document.querySelectorAll('#cmp .cmp-s [data-cm]')].map(e => e.dataset.cm); };
      const S = ids('s'), P = ids('p'), st = {};
      for (const k of S) { cm(k); const e = card.querySelector('.cmp-top'); st[k] = e.dataset.c; if (e.querySelector('p').textContent.trim().length < 12) return k + ' gives no reason'; closeModals(); }
      for (const k of P) { cm(k); if (!card.querySelectorAll('.cmp-t').length) return k + ' lists no sensors'; closeModals(); }
      const ok = S.filter(k => st[k] === 'ok').sort().join(), want = 's_5800mini,s_5800pir,s_5811,s_5816,s_5853,s_5898,s_dw10,s_dw20r,s_gb1,s_pir1,vdw,vgb,vmo'; if (ok !== want) return 'Compatible list changed: ' + ok;
      for (const k of S) if (/^s_(pg|six|prosix|ring|ss|xf|ab|cove|arlo|wyze|adtp)|e$/.test(k) && st[k] !== 'no') return k + ' should be Not compatible';
      for (const k of S) if (!/^v/.test(k) && st[k] !== 'no') { cm(k); if (!/not guaranteed.*encrypt.*may not pair/i.test(card.textContent)) return k + ' has no disclaimer'; closeModals(); }
      if (!/not guaranteed.*encrypt.*may not pair/i.test(document.querySelector('#cmp .cmp-key').textContent)) return 'the page has lost its disclaimer';
      for (const k of ['s_arlodw', 's_arlomo', 's_wyzedw', 's_wyzemo', 's_adtpdw', 's_adtpdwx', 's_adtpmo', 's_adtpgb']) if (!S.includes(k)) return k + ' is gone';
      for (const k of ['s_iqmini', 's_iqmotion', 's_iqglass', 's_iqdws', 's_iqglasss', 's_iqminis', 's_iqrecs', 's_iqmotions', 's_iqdwst', 's_txe231', 's_nx458', 's_txe721', 's_tx2810', 's_nx488']) if (st[k] !== 'tr') return k + ' should need the translator';
      cm('s'); const tile = {}; for (const e of document.querySelectorAll('#cmp .cmp-s [data-cm]')) tile[e.dataset.cm] = [...e.querySelectorAll('b,small')].map(x => x.textContent.trim());
      cm('p'); const pan = [...document.querySelectorAll('#cmp .cmp-s *')].filter(e => !e.children.length).map(e => e.textContent.trim()), note = 'Compatibility is not guaranteed. Some providers encrypt their sensors, and some sensors may not pair even when they should.';
      /* the whole card may only hold the sensor's name and brand, "Translator", this one sentence, the disclaimer and its panels: anything else (whose translator, which signal, how many) fails */
      for (const k of S) if (st[k] === 'tr') { cm(k); const say = card.querySelector('.cmp-top p').textContent, ok = new Set([...tile[k], ...pan, 'Translator', 'Usually works with our translator.', note, 'Usually found with']);
        if (say !== 'Usually works with our translator.') return k + ' should say exactly "Usually works with our translator.": ' + say;
        if (!['DSC', 'GE / Interlogix', 'Qolsys'].includes(tile[k][1])) return k + ' has a brand nobody checked with the translator: ' + tile[k][1];
        const w = document.createTreeWalker(card, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const x = w.currentNode.data.trim(); if (x && (!ok.has(x) || /RE\d{3}|MHz/i.test(x))) return k + ' says more than it should: ' + x; } closeModals(); }
      cm('s_hwdw'); const t = card.textContent; closeModals(); return /not guaranteed/i.test(t) ? null : 'wired sensors no longer say not guaranteed'; }""")


@guard('iphone ipad-portrait')
def monitoring_next_arrow_sits_at_the_bottom(page):
    """Fast Pitch Monitoring, upright: the down arrow stood in the top row beside the logo (nightly design sweep 2026-12-27)"""
    page.goto(sweep.BASE + 'pitch/index.html?art#go=monitoring', timeout=60000); page.wait_for_timeout(5000)
    y = page.evaluate("() => { const r = document.querySelector('#monScroll > .otab > .nxa i').getBoundingClientRect(); return (r.top + r.height / 2) / innerHeight; }")
    return None if y > .8 else f'the arrow sits at {y:.0%} of the screen height'


@guard('ipad-portrait')
def dashboard_widgets_and_contacts_hold_their_words(page):
    """Upright iPad: "Account Creation" was sliced in Who to call, "Compliance" poked out of its tile, Contacts' tabs ran past the cards (nightly design sweep 2026-12-27)"""
    page.goto(sweep.BASE + 'index.html?pick&art', timeout=60000); page.wait_for_timeout(3500)
    cut = page.evaluate("""() => { const o = [];
      for (const b of document.querySelectorAll('#secCalls .cc b')) if (b.scrollHeight > b.clientHeight + 2) o.push(b.textContent);
      for (const t of document.querySelectorAll('#secRes .rs-wj')) { const r = t.getBoundingClientRect(), b = t.querySelector('b').getBoundingClientRect(); if (b.width && (b.left < r.left || b.right > r.right)) o.push(t.textContent); }
      return document.querySelectorAll('#secCalls .cc b').length ? o : ['no Who to call widget']; }""")
    if cut: return 'words cut or outside their tile: ' + ', '.join(cut)
    page.evaluate("() => shpcGo('shp:calls')"); page.wait_for_timeout(2500)
    d = page.evaluate("""() => { const p = document.querySelector('.mc-hd'), r = p.getBoundingClientRect().right - parseFloat(getComputedStyle(p).paddingRight);
      return Math.max(...[...p.querySelectorAll('.mc-bar, .mc-f, .mc-q')].filter(e => e.offsetWidth).map(e => e.getBoundingClientRect().right)) - r; }""")
    return None if d < 2 else f'the Contacts tabs run {d:.0f} px past the cards'


@guard('ipad')
def forum_filters_start_under_the_title(page):
    """Forum card, sideways iPad: Hot | New | Top started 32 px right of the title (nightly design sweep 2026-12-27)"""
    page.goto(sweep.BASE + 'index.html?pick&art', timeout=60000); page.wait_for_timeout(3000)
    page.evaluate("() => shpcGo('shp:forum')"); page.wait_for_timeout(2500)
    d = page.evaluate("() => { const l = s => document.querySelector('.fm-feed ' + s).getBoundingClientRect().left; return l('.fm-seg') - l('h2'); }")
    return None if abs(d) < 3 else f'the filters start {d:.0f} px off the title'


@guard('iphone iphone-landscape')
def recruit_phone_text_is_readable_without_zooming(page):
    """2026-12-22: Ethan: Fast Recruit on an iPhone needs "bigger text so its legible without the need to zoom in". Sections were the
    iPad design shrunk to the phone: body copy came out at 5-8px, labels and table cells at 3-6px. On an iPhone, upright and sideways,
    every text in every section must show at 11px or more, and none may run off the side of the screen. (Not counted: the cards
    and years beside the middle one in Trips, Guests and History, which shrink away on purpose.)"""
    page.goto(sweep.BASE + 'recruit/index.html?art'); page.wait_for_function("() => window.FR && FR.snapshot().boot === 'ready'"); page.wait_for_timeout(800)
    CHK = r"""sid => { const s = document.getElementById(sid); if (!s) return null; const out = [], w = document.createTreeWalker(s, 4); let n, c = 0;
      while (n = w.nextNode()) { const t = n.textContent.trim(), e = n.parentElement; if (!t || /STYLE|SCRIPT/.test(e.tagName) || e.closest('.favpin, .tlw, [data-cfst]')) continue;
        const cs = getComputedStyle(e); if (cs.visibility === 'hidden') continue; let o = 1, slides = false;
        for (let q = e; q && q !== s; q = q.parentElement) { const k = getComputedStyle(q); o *= +k.opacity; if (/auto|scroll/.test(k.overflowX) || /marquee/i.test(q.dataset.name || '')) slides = true; } if (o < .05) continue;
        const g = document.createRange(); g.selectNodeContents(n); const b = g.getBoundingClientRect(); if (b.width < 1 || b.height < 1) continue; let k = 1;
        if (e.closest('svg')) { const m = e.getScreenCTM && e.getScreenCTM(); k = m ? Math.hypot(m.a, m.b) : 1; }
        else { let h = e; while (h && (!h.offsetWidth || getComputedStyle(h).display === 'inline')) h = h.parentElement; k = h ? h.getBoundingClientRect().width / h.offsetWidth : 1; }
        const px = parseFloat(cs.fontSize) * k; c++;
        if (px < 10.9) out.push('"' + t.slice(0, 22) + '" is ' + px.toFixed(1) + 'px');
        else if (!slides && (b.left < -1 || b.right > innerWidth + 1)) out.push('"' + t.slice(0, 22) + '" runs off the side'); }
      return [c, out.length, out.slice(0, 2)]; }"""
    PAGES = {'why-vivint': 'history awards nrg marketing products package-costs sales-tools vs-pest-control vs-solar vs-life-insurance',
             'experience': 'job-description matts-big-3 growth environment travel housing schedule freedom swag competitions incentive-trips guests amenities',
             'opportunity': 'us-annual-salaries career-comparison summer-jobs hourly-comparison rookie-scenarios preseason-projections averages actual-earnings six-streams pay-scales override-calculator wealth-multiplier three-year-plan positions pro-highlights',
             'faqs': 'faqs'}
    LINK = {'matts-big-3': 'keys-to-success', 'amenities': 'campus', 'us-annual-salaries': 'us-salaries-by-age', 'summer-jobs': 'summer-job-comparison', 'six-streams': '5-streams-of-income',
            'pay-scales': 'commission-calculator', 'wealth-multiplier': 'retirement-calculator', 'three-year-plan': '3-year-plan', 'positions': 'path-to-progression', 'pro-highlights': 'pro-spotlight'}
    bad = []; seen = 0
    for sec in ' '.join(PAGES.values()).split():
        page.evaluate("h => { location.hash = '#' + h; }", LINK.get(sec, sec)); r = None
        for _ in range(30):   # (until the section is there with its words, and two looks agree; a bar still growing holds its number off its edge, so a problem counts only if it is still there after 6 s)
            page.wait_for_timeout(200); last = r; r = page.evaluate(CHK, 'sec-' + sec)
            if r and r[0] > 2 and not r[1] and r == last and page.evaluate("() => FR.snapshot().nav") == 'idle': break
        if not r or not r[0]: bad.append(sec + ' did not open'); continue
        seen += 1
        if r[1]: bad.append(f'{sec}: {r[1]} texts, {", ".join(r[2])}')
    if seen < 38: return f'only {seen} sections could be checked: ' + '; '.join(bad[:3])
    return f'{len(bad)} sections with text too small or off screen: ' + '; '.join(bad[:4]) if bad else None


@guard('iphone iphone-landscape')
def recruit_phone_section_jumps_land_on_their_section(page):
    """2026-12-22: on an iPhone the page rests a pixel short of a section's top, so a jump to the section just above (Averages to
    Preseason projections) thought it was already there and did nothing; and a section that changed height during a glide left
    the jump part-way into the next one. Every jump, up or down, must end with its section at the top of the screen.
    (Both came up while the phone-size sections were being built and never went live.)"""
    page.goto(sweep.BASE + 'recruit/index.html?art'); page.wait_for_function("() => window.FR && FR.snapshot().boot === 'ready'"); page.wait_for_timeout(800)
    bad = []
    for h, sec in [('averages', 'averages'), ('preseason-projections', 'preseason-projections'), ('rookie-scenarios', 'rookie-scenarios'), ('3-year-plan', 'three-year-plan'),
                   ('products', 'products'), ('marketing', 'marketing'), ('nrg', 'nrg')]:
        page.evaluate("h => { location.hash = '#' + h; }", h); y = None
        for _ in range(16):
            page.wait_for_timeout(250); y = page.evaluate("i => { const s = document.getElementById(i); return s ? Math.round(s.getBoundingClientRect().top) : null; }", 'sec-' + sec)
            if _ > 5 and y is not None and abs(y) <= 3 and page.evaluate("() => FR.snapshot().nav") == 'idle': break
        page.wait_for_timeout(700); y = page.evaluate("i => { const s = document.getElementById(i); return s ? Math.round(s.getBoundingClientRect().top) : null; }", 'sec-' + sec)
        if y is None or abs(y) > 3: bad.append(f'{h} ended {y}px from the top')
    return '; '.join(bad) or None


@guard('iphone')
def recruit_phone_flick_stops_at_the_end_of_a_long_section(page):
    """2026-12-22: with text at a readable size, iPhone sections are taller than the screen. One flick inside Keys to success went
    straight to Growth, so its last card was never seen. A flick that starts inside a long section must stop at that section's end
    (its bottom at the bottom of the screen); the next flick, from the end, must go on to the next section.
    2026-12-28: still skipped where the section was only a few lines taller than the screen (390x844), and on a hard flick."""
    for w, h in ((390, 660), (390, 844), (844, 390)):   # (the first: an iPhone in Safari, its bars showing)
        page.set_viewport_size({'width': w, 'height': h})
        for hard in (0, 300, 700):
            if (w, h, hard) != (390, 660, 0): page.goto(sweep.BASE + 'nav/ver.js'); page.evaluate("() => sessionStorage.clear()")   # (or it reopens where the last flick ended)
            page.goto(sweep.BASE + 'recruit/index.html?art#keys-to-success'); page.wait_for_function("() => window.FR && FR.snapshot().boot === 'ready'"); page.wait_for_timeout(3500)
            m = page.evaluate("""async hard => { const s = document.getElementById('sec-matts-big-3'); if (!s) return 'no Keys section';
      let q = s.parentElement; while (q && !/auto|scroll/.test(getComputedStyle(q).overflowY)) q = q.parentElement; if (!q) return 'no scroller';
      const k = q.getBoundingClientRect().height / q.clientHeight, wait = ms => new Promise(r => setTimeout(r, ms));
      const touch = (t, y) => { const e = new Event(t, { bubbles: true, cancelable: true }); e.touches = t === 'touchend' ? [] : [{ clientX: 195, clientY: y }]; s.dispatchEvent(e); };
      const flick = async (px, n) => { touch('touchstart', 600); const y0 = q.scrollTop; for (let i = 1; i <= n; i++) { q.scrollTop = y0 + px / k * i / n; await new Promise(r => requestAnimationFrame(r)); } touch('touchend', 0); await wait(1800); };
      const r0 = s.getBoundingClientRect(); if (Math.abs(r0.top) > 4) return 'did not open on Keys (' + Math.round(r0.top) + ')';
      const H = r0.height - innerHeight; if (H < 16) return 'Keys to success is no longer taller than the screen: point this guard at a longer section'; await flick(hard ? Math.min(hard, H + innerHeight - 40) : Math.max(H * 0.6, 60), 8);
      const r1 = s.getBoundingClientRect(); if (r1.bottom < innerHeight - 6) return 'one flick skipped the end of the section (its bottom ended ' + Math.round(innerHeight - r1.bottom) + 'px up the screen)';
      if (r1.top > -Math.min(20, H / 2)) return 'the flick sprang back to the top';
      if (r1.bottom > innerHeight + 6) await flick(150, 4);   // (a slow machine: the short flick ended before the end)
      await flick(150, 4); const n = document.getElementById('sec-growth').getBoundingClientRect();
      return Math.abs(n.top) > 6 ? 'a flick from the end of the section did not go on to the next one (' + Math.round(n.top) + 'px)' : null; }""", hard)
            if m: return f'{w}x{h}, ' + (f'{hard}px flick' if hard else 'short flick') + ': ' + m


@guard('iphone')
def recruit_phone_straight_jump_never_lands_on_an_empty_section(page):
    """2026-12-23: on an iPhone, sections take their own height as they load. The page kept the old places of the sections below, so
    a jump without the glide loaded the wrong section and left the one on screen empty (only its photo). Found in review before it
    went live. A straight jump to any section must show that section's words."""
    page.add_init_script("""document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style');
      s.textContent = '*{animation-duration:1ms!important;transition-duration:1ms!important;scroll-behavior:auto!important}'; document.head.appendChild(s); });""")
    page.goto(sweep.BASE + 'recruit/index.html?art'); page.wait_for_function("() => window.FR && FR.snapshot().boot === 'ready'"); page.wait_for_timeout(800)
    bad = []
    for start, links in (('opportunity', {'averages': 'averages', 'commission-calculator': 'pay-scales', '3-year-plan': 'three-year-plan'}), ('experience', {'swag': 'swag', 'campus': 'amenities'})):
        page.evaluate("h => { location.hash = '#' + h; }", start); page.wait_for_timeout(3000)
        page.wait_for_function("() => FR.snapshot().nav === 'idle'"); page.wait_for_timeout(500)   # (a busy machine changes page slowly)
        for h, sec in links.items():
            page.evaluate("h => { location.hash = '#' + h; }", h); r = None
            for _ in range(40):   # (until two looks 400 ms apart agree near its top: a busy machine glides slowly)
                page.wait_for_timeout(400); last = r
                r = page.evaluate("i => { const s = document.getElementById(i); return s ? [Math.round(s.getBoundingClientRect().top), s.textContent.trim().length] : null; }", 'sec-' + sec)
                if r and r == last and abs(r[0]) <= 5: break
            if not r or abs(r[0]) > 5: bad.append(f'{h} did not land ({r and r[0]}px)')
            elif r[1] < 20: bad.append(f'{h} came up empty')
    return '; '.join(bad) or None


@guard('iphone iphone-landscape')
def recruit_phone_header_slides_away_while_reading_a_long_section(page):
    """2026-12-23: with text at a readable size, iPhone sections scroll, and their text ran behind the menu button, logo, dots and round
    buttons. Scrolling down inside a long section hides them (and they take no taps); a scroll up, and arriving at a section, show them."""
    page.goto(sweep.BASE + 'recruit/index.html?art#commission-calculator'); page.wait_for_function("() => window.FR && FR.snapshot().boot === 'ready'"); page.wait_for_timeout(3500)
    return page.evaluate("""async () => { const s = document.getElementById('sec-pay-scales'); if (!s || Math.abs(s.getBoundingClientRect().top) > 5) return 'did not open on the Commission calculator';
      let q = s.parentElement; while (q && !/auto|scroll/.test(getComputedStyle(q).overflowY)) q = q.parentElement; if (!q) return 'no scroller';
      const k = q.getBoundingClientRect().height / q.clientHeight, wait = ms => new Promise(r => setTimeout(r, ms)), side = innerWidth > innerHeight;
      if (s.getBoundingClientRect().height < innerHeight + 200) return 'the Commission calculator is no longer a long section: point this guard at another';
      const touch = (t, y) => { const e = new Event(t, { bubbles: true, cancelable: true }); e.touches = t === 'touchend' ? [] : [{ clientX: innerWidth / 2, clientY: y }]; s.dispatchEvent(e); };
      const drag = async px => { touch('touchstart', 200); const y0 = q.scrollTop; for (let i = 1; i <= 8; i++) { q.scrollTop = y0 + px / k * i / 8; await new Promise(r => requestAnimationFrame(r)); } await wait(150); touch('touchend', 0); await wait(900); };
      const parts = () => [document.querySelector('.shpn-corner .shpn-burger'), side ? [...document.querySelectorAll('.board [data-name="Header"]')].pop() : document.querySelector('#phdr .ph-sec')];
      const seen = e => { if (!e) return null; let o = 1; for (let x = e; x; x = x.parentElement) o *= +getComputedStyle(x).opacity; return getComputedStyle(e).visibility !== 'hidden' && o > .5; };
      const all = want => { const v = parts().map(seen); return v.includes(null) ? 'a header part was not found' : v.every(x => x === want) ? null : (want ? 'not back' : 'still showing') + ' (menu button, header: ' + v + ')'; };
      let m = all(true); if (m) return 'before scrolling, the header is ' + m;
      await drag(110); if ((m = all(false))) return 'scrolling down a long section, the header is ' + m;
      await drag(-40); if ((m = all(true))) return 'scrolling up, the header is ' + m;
      await drag(80); if ((m = all(false))) return 'scrolling down again, the header is ' + m;
      location.hash = '#career-comparison'; await wait(3500); if ((m = all(true))) return 'arriving at another section, the header is ' + m;
      return null; }""")


@guard('ipad ipad-portrait duo-up')
def side_bar_line_under_dashboard_never_blinks_off(page):
    """2026-12-23: now and then, switching apps, the thin line under the side bar's Dashboard button vanished for a moment and every
    button moved 5px (railcheck: Dashboard at 441 instead of 436). The rule that hides it when someone has no Dashboard asked with a
    :has(), which WebKit sometimes answers wrong while the bar is being swapped in. The line shows in every app that has the button, is
    gone without it, and no rule for it may use :has()."""
    LINE = """() => { const r = document.querySelector('body > .shpn-rail'), a = r && r.querySelector('.shpn-rapps'); if (!a) return 'no side bar';
      const c = getComputedStyle(a, '::after'), on = c.display !== 'none' && c.content !== 'none', h = a.querySelector(':scope > .shpn-rhome');
      const bad = []; const walk = l => { for (const x of l) { if (x.selectorText && /shpn-rapps[^,]*::after/.test(x.selectorText) && /:has\\(/.test(x.selectorText)) bad.push(x.selectorText); if (x.cssRules) walk(x.cssRules); } };
      for (const s of document.styleSheets) { try { walk(s.cssRules); } catch (e) {} }
      if (bad.length) return 'the line under Dashboard hangs on a :has() rule: ' + bad[0];
      return (h ? 'button' : 'no button') + ', ' + (on ? 'line' : 'no line'); }"""
    page.evaluate("() => localStorage.setItem('shpc_rail', 'on')")
    for u in ('index.html?pick&art', 'pitch/index.html?art', 'recruit/index.html?art'):
        page.goto(sweep.BASE + u); page.wait_for_timeout(3000); m = page.evaluate(LINE)
        if m != 'button, line': return u.split('?')[0] + ': ' + m
    page.add_init_script("""try { const g = JSON.parse(localStorage.getItem('shp_gate') || 'null'); if (g && g.u) { g.apps = Object.assign({}, g.apps, { home: false }); localStorage.setItem('shp_gate', JSON.stringify(g)); } } catch (e) {}""")
    page.goto(sweep.BASE + 'recruit/index.html?art'); page.wait_for_timeout(3000); m = page.evaluate(LINE)
    return None if m == 'no button, no line' else 'with the Dashboard switched off: ' + m


# Playwright's own words for a browser page that died (whole message: an error thrown by the app never reads like this)
DIED = re.compile(r'^(\w+\.\w+: )?((Page|Target) crashed|Navigation failed because page crashed!)$')


@guard('ipad ipad-portrait iphone')
def about_arrows_only_on_tiles_that_open(page):
    """2026-12-30 (Ethan: "Remove the patents page... keep that tile in about. I just don't want it to be clickable. I also want the clickable tiles to have that
    little arrow in the top right corner"): in Light the arrow was white on white, and Yard Sign had none on iPhones and upright iPads. Every About tile that
    opens a page shows an arrow you can see at its top right, in Dark and Light; the patents tile stays, has none and does nothing; old links open About."""
    if '#p-patents' in Path(sweep.ROOT, 'pitch/index.html').read_text() or 'pitch:patents' in Path(sweep.ROOT, 'connect/search.json').read_text(): return 'the Patents page is still in the app'
    J = r"""() => { const L = c => { const q = c.map(v => { v /= 255; return v <= .04 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * q[0] + .7152 * q[1] + .0722 * q[2]; }, P = s => { const m = (s.match(/[\d.]+/g) || [0, 0, 0, 0]).map(Number); return m.length < 4 ? [...m, 1] : m; };
      const out = [], T = [...document.querySelectorAll('#p-about .ab')]; if (T.length !== 9) return [T.length + ' tiles in About'];
      for (const e of T) { const a = e.querySelector('.arr'), n = e.textContent.trim().slice(0, 24), r = e.getBoundingClientRect(); if (!e.dataset.go) { if (a || getComputedStyle(e).cursor === 'pointer') out.push(n + ' looks like a button'); continue; }
        if (!a || !a.offsetWidth || +getComputedStyle(a).opacity < 1) { out.push(n + ' has no arrow'); continue; } const q = a.getBoundingClientRect(); if (r.right - q.right > 24 || q.top - r.top > 24 || q.right > r.right) out.push(n + ': the arrow is not at the top right');
        if (!e.querySelector(':scope > img')) { const s = P(getComputedStyle(a.querySelector('svg')).stroke), b = P(getComputedStyle(a).backgroundColor), t = P(getComputedStyle(e).backgroundColor), m = [0, 1, 2].map(i => b[i] * b[3] + t[i] * (1 - b[3])), x = L(s), y = L(m); if ((Math.max(x, y) + .05) / (Math.min(x, y) + .05) < 4.5) out.push(n + ': the arrow can hardly be seen'); } }
      const s = T.filter(e => !e.dataset.go); if (s.length !== 1 || !/patents/.test(s[0].textContent)) out.push(s.length + ' tiles open nothing'); return out; }"""
    for look in ('dark', 'light'):
        page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art'); page.evaluate("v => localStorage.setItem('shpc_theme', v)", look)
        page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art#go=patents', timeout=60000); page.wait_for_timeout(3500)
        if not page.evaluate("() => !!document.querySelector('#p-about.on')"): return look + ': an old Patents link does not open About'
        bad = page.evaluate(J)
        if bad: return look + ': ' + '; '.join(bad)
        page.evaluate("() => [...document.querySelectorAll('#p-about .ab')].find(e => /patents/.test(e.textContent)).click()"); page.wait_for_timeout(700)
        if not page.evaluate("() => !!document.querySelector('#p-about.on')"): return look + ': the patents tile opens something'


@guard('iphone-landscape')
def phone_sideways_hub_headline_clear_of_the_hub(page):
    """Fast Pitch Smart Hub on a sideways iPhone: the Hub in the opening video covered the headline (nightly design sweep 2026-12-24)"""
    page.goto(sweep.BASE + 'pitch/index.html?art#go=hub', timeout=60000); page.wait_for_timeout(5000)
    return page.evaluate(r"""() => { const v = document.querySelector('#hbHv').getBoundingClientRect(), t = document.querySelector('#hbScroll .hbh-top').getBoundingClientRect();
      const s = Math.max(v.width / 1376, v.height / 1032), top = v.top + (v.height - 1032 * s) / 2 + .2757 * 1032 * s;   // the Hub's top edge in the first frame
      return top < t.bottom ? 'the Hub starts ' + (t.bottom - top).toFixed(1) + 'px over the headline' : null; }""")


@guard('ipad-portrait iphone')
def upright_hub_overview_has_no_brown_band(page):
    """Fast Pitch Smart Hub overview, upright: a brown band ran down the right side of the black page (nightly design sweep 2026-12-24)"""
    page.goto(sweep.BASE + 'pitch/index.html?art#go=hub', timeout=60000); page.wait_for_timeout(4500)
    c = page.evaluate("() => getComputedStyle(document.querySelector('#hbScroll [data-t=hero]')).backgroundColor")
    return None if c == 'rgb(0, 0, 0)' else 'the page behind the Hub is ' + c


@guard('ipad ipad-portrait')
def recruit_environment_words_have_a_shade(page):
    """Fast Recruit Environment: white and green words sat straight on bright clouds (nightly design sweep 2026-12-24)"""
    page.goto(sweep.BASE + 'recruit/index.html?art#environment', timeout=60000); page.wait_for_timeout(6000)
    return page.evaluate(r"""() => { const l = [...document.querySelectorAll('.board :is(#sec-environment, .pbsec[data-sid="sec-environment"]) > [data-name^="Background"] > [data-name="Sky shade"]')];
      if (!l.length) return 'no shade found'; return l.some(e => { const c = getComputedStyle(e); return c.display === 'none' || !/0\.45/.test(c.backgroundColor); }) ? 'the shade over the team photo is off' : null; }""")


@guard('ipad-portrait iphone')
def recruit_travel_lines_stay_with_their_rows(page):
    """Fast Recruit Travel, upright: the list's divider lines ran through the paragraph and under the boarding pass (nightly design sweep 2026-12-24)"""
    page.goto(sweep.BASE + 'recruit/index.html?art#travel', timeout=60000); page.wait_for_timeout(6000)
    if page.evaluate("() => document.documentElement.classList.contains('pph')"):   # iPhones: the phone layout has no divider lines
        return 'divider lines on the iPhone page' if page.evaluate("""() => [...document.querySelectorAll('#sec-travel [data-name="Travel row"]')].some(x => getComputedStyle(x, '::before').content !== 'none')""") else None
    return page.evaluate(r"""() => { const v = [...document.querySelectorAll('#sec-travel [data-name="Hairline"]')].filter(e => e.getBoundingClientRect().width), r = [...document.querySelectorAll('#sec-travel [data-name="Travel row"]')];
      const stray = v.filter(e => { const y = e.getBoundingClientRect().top; return !r.some(x => { const d = x.getBoundingClientRect().top - y; return d > 0 && d < 30; }); }).length;
      if (stray) return stray + ' divider lines away from their rows';
      return !v.length && r.some(x => !(parseFloat(getComputedStyle(x, '::before').height) > 0)) ? 'the rows have no divider lines' : null; }""")


@guard('iphone-landscape duo')
def recruit_job_cards_hold_their_words(page):
    """Fast Recruit Job description: a card's last line fell out of the bottom of the card (nightly design sweep 2026-12-24)"""
    page.goto(sweep.BASE + 'recruit/index.html?art#job-description', timeout=60000); page.wait_for_timeout(6000)
    return page.evaluate(r"""() => { const c = [...document.querySelectorAll('#sec-job-description [data-name="Card"]')]; if (c.length !== 4) return 'cards missing';
      const b = c.map(e => e.lastElementChild.getBoundingClientRect().bottom - e.getBoundingClientRect().bottom), m = Math.max(...b); return m > -4 ? 'card words end ' + m.toFixed(1) + 'px past the card' : null; }""")


@guard('iphone-landscape')
def phone_sideways_nrg_and_trips_photos_reach_the_edges(page):
    """Fast Recruit NRG and Incentive trips on a sideways iPhone: the photo stopped in hard lines, black strips beside it (nightly design sweep 2026-12-24)"""
    for h, s in (('nrg', '[data-name="NRG plant photo"] .pbgw'), ('incentive-trips', '[data-name="Destination backdrop"] .pbgw')):
        page.goto('about:blank'); page.goto(sweep.BASE + 'recruit/index.html?art#' + h, timeout=60000); page.wait_for_timeout(6000)
        m = page.evaluate(r"""s => { const l = [...document.querySelectorAll('.board ' + s)].map(e => e.getBoundingClientRect()).filter(r => r.width);
          return !l.length ? 'photo missing' : l.some(r => r.left > 1 || r.right < innerWidth - 1) ? 'the photo stops short of the screen edges' : null; }""", s)
        if m: return h + ': ' + m


@guard('ipad ipad-portrait')
def recruit_average_line_clear_of_the_numbers(page):
    """Fast Recruit Summer job comparison: the dashed average line was drawn through the pay numbers (nightly design sweep 2026-12-24)"""
    page.goto(sweep.BASE + 'recruit/index.html?art#summer-job-comparison', timeout=60000); page.wait_for_timeout(7000)
    return page.evaluate(r"""() => { const c = document.querySelector('#sec-summer-jobs [data-name="Summer chart"]'), l = c.querySelector(':scope > div[style*="2px dashed"]'), x = l.getBoundingClientRect().left;
      const n = [...c.querySelectorAll(':scope > div[style*="left: 214px"][style*="display: flex"] > div:last-child')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.left < x + 1 && r.right > x; }).length;
      return n ? 'the average line crosses ' + n + ' numbers' : null; }""")


@guard('ipad ipad-portrait iphone iphone-landscape duo duo-up')
def smart_hub_history_lists_all_four_hubs_above_its_pill(page):
    """2026-12-27 (Ethan: add the Vivint / 2GIG Go!Control panel): with a fourth hub the iPhone's table, laid out for three, put every value
    under the wrong heading, and the last rows ran under the Historical / What's New / Internet Outage pill. Every hub has its own column
    under its own picture, each row starts at its label, the App row says the Go!Control needs Vivint Classic, and the table ends above the pill."""
    pitch(page, 'hub/hist', 4000)
    return page.evaluate("""() => { const T = document.querySelector('#hbHist .hbt'), x = e => Math.round(e.getBoundingClientRect().left), hd = [...T.querySelectorAll('.hd')], n = HBHCOLS.length;
      if (n !== 4 || hd.length !== 4 || !/Go!Control/.test(hd[3].textContent)) return 'the Go!Control column is gone';
      if (HBHROWS.some(r => r.length !== n + 1)) return 'a row has no value for some hub: ' + HBHROWS.find(r => r.length !== n + 1)[0];
      if (!/Vivint Classic only.*Alarm\\.com/.test((HBHROWS.find(r => r[0] === 'App') || [])[4])) return 'the App row does not say the Go!Control needs Vivint Classic';
      const im = hd[3].querySelector('img'); if (!im.complete || !im.naturalWidth) return 'the Go!Control picture is missing';
      const C = [...T.querySelectorAll('.c')], L = [...T.querySelectorAll('.rl')];
      for (let i = 0; i < C.length; i++) if (Math.abs(x(C[i]) - x(hd[i % n])) > 2) return 'values are not under their hub: ' + C[i].textContent;
      if (L.some(l => x(l) >= x(hd[0]))) return 'a row label is in a hub column';
      for (const e of [...C, ...L]) if (e.scrollWidth > e.clientWidth + 1) return 'cut off: ' + e.textContent;
      const b = T.getBoundingClientRect().bottom, p = document.getElementById('hb3').getBoundingClientRect().top; if (b > p - 4) return 'the table runs under the pill by ' + Math.round(b - p) + 'px';
      return ''; }""")


@guard('ipad')
def preview_loader_leaves_waiting_pictures_alone(page):
    """The packed preview (tools/pack_loader.js): markup copied out of a <template> already carries data-pk-src; the loader rewrote it again
    and the timeline's product pictures never came (Ethan 2026-12-27)."""
    js = (sweep.ROOT / 'tools/pack_loader.js').read_text()
    page.goto(sweep.BASE + 'nav/ver.js'); page.evaluate("window.PK_MAP = {'assets/x/a.webp': 'x'}; window.PK_FIRST = []; window.PK_PREFIX = 'assets/'"); page.evaluate(js)
    h = page.evaluate("""() => { const d = document.createElement('div'); d.innerHTML = '<img data-pk-src="assets/x/a.webp" data-pk-o-src="assets/x/a.webp"><img src="assets/x/a.webp">'; return [...d.children].map(x => x.outerHTML).join(''); }""")
    return None if 'data-pk-data' not in h and h.count('data-pk-src="assets/x/a.webp"') == 2 else 'the loader spoils waiting pictures: ' + h[:200]


@guard('ipad ipad-portrait iphone iphone-landscape duo duo-up')
def history_page_scrolls_to_every_product_comparison(page):
    """Fast Pitch > History: under the timeline, every product's Historical Comparison on one scrolling page, Smart Hub first (Ethan 2026-12-27).
    As on the product pages: the section pill (it jumps, and follows the scroll), the spring that settles on a section, footage behind Features |
    Footage, the hub's Historical | What's New | Internet Outage. Every pane is whole, the last row clears the footer, the timeline still swipes."""
    page.goto(sweep.BASE + 'pitch/index.html?art#go=history', timeout=60000); page.wait_for_timeout(4000)
    m = page.evaluate(r"""() => { const P = [...document.querySelectorAll('#p-history .hyP')], k = P.map(x => x.dataset.hyp).join(' ');
      if (k !== 'hub ocp dbcp icp') return 'the comparisons are ' + (k || 'missing');
      const n = P.map(x => x.querySelector('.hxp').querySelectorAll('.rl').length), w = [HBHROWS, HROWS, DBHROWS, ICHROWS].map(x => x.length);
      if (n + '' !== w + '') return 'rows on the page ' + n + ', on the product pages ' + w;
      const N = [...document.querySelectorAll('#barRight.pnav [data-hytab]')].map(x => x.dataset.hytab).join(' '); return N === 'top ' + k ? null : 'the section pill has ' + (N || 'nothing'); }""")
    if m: return m
    box = page.locator('#p-history [data-hybox]').bounding_box(); x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] * .3; vh = page.viewport_size['height']; y = min(y, vh * .8)
    w = page.evaluate("[...document.querySelectorAll('#p-history [data-hyw] img')].filter(i => !(i.complete && i.naturalWidth)).length + ' ' + ['hyy','hyl','hyd'].map(k => document.querySelectorAll('#p-history [data-' + k + ']').length).join(' ')")
    if w != '0 16 16 16': return f'timeline: missing photos, or stops without a year, picture or line ({w}, want 0 16 16 16)'
    turn = "document.querySelector('#p-history [data-hyw]').style.transform"; a = page.evaluate(turn)
    page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x - 60, y, steps=4); page.mouse.move(x - 120, y, steps=4); page.mouse.up(); page.wait_for_timeout(500)
    if page.evaluate(turn) == a: return 'a sideways swipe no longer turns the timeline'
    a = page.evaluate(turn)
    page.evaluate("([x,y]) => { const b = document.querySelector('#p-history [data-hybox]'), o = { bubbles: true, pointerId: 9, isPrimary: true, clientX: x + 90, clientY: y }; b.dispatchEvent(new PointerEvent('pointerdown', o)); b.dispatchEvent(new PointerEvent('pointercancel', o)); }", [x, y])
    if page.evaluate(turn) != a: return 'scrolling the page changes the year on the timeline'
    page.locator('#p-history .hyGo').scroll_into_view_if_needed(); page.wait_for_timeout(1500)   # (iPhone sideways: it is further down, and the spring settles first)
    page.locator('#p-history .hyGo').click(); page.wait_for_timeout(1800)
    at = "t => { const s = document.querySelector('.hyP[data-t=' + t + ']').getBoundingClientRect(), b = document.querySelector('.hyS').getBoundingClientRect(), on = document.querySelector('#barRight .bbtn.on'); return Math.abs(s.top - b.top) > 3 ? t + ' does not settle at the top of the screen (' + Math.round(s.top - b.top) + ')' : on && on.dataset.hytab === t ? null : 'the section pill does not light ' + t; }"
    m = page.evaluate(at, 'hub')
    if m: return 'Compare products: ' + m
    for t, k in (('hub', 3), ('ocp', 2), ('dbcp', 1), ('icp', 2)):
        page.evaluate("t => document.querySelector('#barRight [data-hytab=' + t + ']').click()", t); page.wait_for_timeout(1500)
        m = page.evaluate(at, t)
        if m: return m
        for i in range(k):
            if i: page.locator(f'.hyP[data-t={t}] [data-hyi="{i}"]').click(); page.wait_for_timeout(800)
            m = page.evaluate(r"""([t, i]) => { const S = document.querySelector('.hyP[data-t=' + t + ']'), c = S.getBoundingClientRect(), x = S.querySelectorAll('.hxp')[i], r0 = x.getBoundingClientRect();
              if (r0.left < c.left - 1 || r0.right > c.right + 1) return 'the switch does not bring it in';
              if (!x.children.length || r0.height < 60) return 'it is empty';
              if (r0.bottom > c.bottom + 1) return 'it runs into the next section';
              const cut = [...S.querySelectorAll('h2'), ...x.querySelectorAll('.hc,.rl,.hd,.hyn,.ft,.th,img')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < c.left - 1 || r.right > c.right + 1 || (e.tagName !== 'IMG' && e.scrollWidth > e.clientWidth + 1)); });
              return cut.length ? cut.length + ' parts are cut off sideways, e.g. ' + cut[0].textContent.slice(0, 40) : null; }""", [t, i])
            if m: return f'{t}, pane {i + 1}: {m}'
    page.locator('#p-history [data-hyf=night]').evaluate("b => b.click()"); page.wait_for_timeout(500)
    if not page.evaluate("/night0_a/.test(document.querySelector('.hyFt .big').src)"): return 'Night does not change the footage'
    page.locator('.hyP[data-t=icp] [data-hyi="0"]').click(); page.wait_for_timeout(700)
    page.evaluate("document.querySelector('.hyS').scrollTop = 1e6"); page.wait_for_timeout(1500)
    m = page.evaluate(r"""() => { const l = [...document.querySelectorAll('.hyP[data-hyp=icp] .hc')].pop().getBoundingClientRect(), b = ['#prodBtn', '#barRight'].map(q => document.querySelector(q).getBoundingClientRect()).filter(r => r.width && r.top > innerHeight * .6 && r.left < l.right && r.right > l.left).map(r => r.top);
      return b.some(y => l.bottom > y) ? 'the last row ends at ' + Math.round(l.bottom) + ', behind the footer (' + Math.round(Math.min(...b)) + ')' : null; }""")
    if m: return m
    # the spring: let go a little short of a section and it settles on it, as on the product pages
    page.evaluate("t => document.querySelector('#barRight [data-hytab=' + t + ']').click()", 'dbcp'); page.wait_for_timeout(1500)
    page.evaluate("document.querySelector('.hyS').scrollTop -= 60"); page.wait_for_timeout(1800)
    m = page.evaluate(at, 'dbcp')
    return m and 'the spring: ' + m


@guard('ipad ipad-portrait iphone iphone-landscape')
def pitch_rebuilt_pages_stay_live_pieces(page):
    """2026-12-27 (Ethan): "I want every page that's still a screenshot to be rebuilt with individual components". Smart Lock (Highlights,
    Colors), myQ Garage (Highlights: one section since that evening) and Vivint App Highlights are built from live pieces (pitch/rb/): no full-page picture under them, every
    tile switches the headline and the picture, tiles and headline never touch the picture, and the lock really locks. Military keeps its policy."""
    want = {'lock': ('lock', 4), 'app': ('phone', 12), 'garage': ('garage', 4)}
    for pr, (t, n) in want.items():
        pitch(page, pr + '/' + t, 3200)
        r = page.evaluate(r"""async ([pr, t, n]) => { const W = ms => new Promise(r => setTimeout(r, ms)), s = document.querySelector('#prScroll [data-t="' + t + '"]');
          if (!s || !s.classList.contains('rb')) return pr + ' ' + t + ' is not the live section';
          if (document.querySelector('#prScroll .rb img.full')) return pr + ' has a full-page picture again';
          const B = [...s.querySelectorAll('.rb-list button')]; if (B.length !== n) return pr + ': ' + B.length + ' tiles, should be ' + n;
          const seen = new Set(), R = e => e.getBoundingClientRect(), hit = (a, b) => a.right > b.left + 1 && b.right > a.left + 1 && a.bottom > b.top + 1 && b.bottom > a.top + 1;
          for (let i = 0; i < n; i++) { B[i].click(); await W(420); const h = s.querySelector('.rb-h'); seen.add(h.textContent);
            if (!B[i].classList.contains('on') || s.querySelectorAll('.rb-list .on').length !== 1) return pr + ': tile ' + (i + 1) + ' does not light';
            const M = pr === 'lock' ? [...s.querySelectorAll(i === 3 ? '.lka' : '.lkd > *')].filter(e => e.offsetWidth) : [s.querySelector(s.classList.contains('dev') ? '.gaw-p' : '.rb-ph')];
            for (const m of M) { const a = R(m); if (a.left < -1 || a.right > innerWidth + 1 || a.top < -1) return pr + ' ' + h.textContent + ': the picture runs off the screen';
              if (hit(a, R(s.querySelector('.rb-list')))) return pr + ' ' + h.textContent + ': the picture runs into the tiles';
              const g = document.createRange(); g.selectNodeContents(h); if (hit(a, g.getBoundingClientRect())) return pr + ' ' + h.textContent + ': the picture runs into the headline'; }
            if (pr !== 'lock' && !s.classList.contains('dev')) { const o = s.querySelectorAll('.iph-st.on'); if (o.length !== 1 || +o[0].dataset.i !== i) return pr + ': tile ' + (i + 1) + ' shows the wrong screen'; } }
          if (seen.size !== n) return pr + ': the headline does not follow the tiles';
          if (pr === 'lock') { B[0].click(); const d = s.querySelector('.lkd'); let ok = 0; for (let k = 0; k < 60 && !ok; k++) { await W(100); ok = d.classList.contains('lkd-l') && !d.classList.contains('lkd-b'); } if (!ok) return 'One Touch Lock never locks';
            /* (Ethan, 2026-12-27: "make the tiles 2 by 2 and bigger", "Use actual renders of the app") */
            const X = new Set(B.map(b => Math.round(R(b).left))), Y = new Set(B.map(b => Math.round(R(b).top))); if (X.size !== 2 || Y.size !== 2) return 'the lock tiles are not two by two';
            for (const i of [2, 3]) { B[i].click(); await W(900); const o = [...s.querySelectorAll(i === 3 ? '.lka img.on' : '.lkp > img.on')]; if (o.length !== 1 || !o[0].naturalWidth) return 'the lock phone does not show the real app (tile ' + (i + 1) + ')'; }
            const T = [...document.querySelectorAll('#prScroll .psec')].map(e => e.dataset.t); if (T[T.indexOf('lock') + 1] !== 'colors') return 'Colors is not right below Highlights: ' + T;
            for (const c of document.querySelectorAll('#prScroll .cot')) { const g = getComputedStyle(c); if (g.backgroundImage !== 'none' || g.backgroundColor !== 'rgba(0, 0, 0, 0)') return 'there is a tile behind a lock color again'; } }
          return null; }""", [pr, t, n])
        if r: return r
    pitch(page, 'military', 2500)
    return page.evaluate("() => { const p = document.getElementById('p-military'); return p.querySelector('img.full') ? 'Military is a full-page picture again' : p.querySelectorAll('.mlt').length !== 14 ? 'Military policy or questions are missing' : null; }")


@guard('iphone ipad')
def launch_fetches_pictures_without_decoding_them(page):
    """2026-12-28 (crash report #37, "the app closed by itself"): Fast Pitch decoded all ~240 preloaded pictures one after another at
    launch, which took about 0.9 GB more memory for copies WebKit dropped seconds later. Launch must only fetch them (every one still
    arrives, so nothing waits for the network at a tap); only pictures a page is about to show may be decoded."""
    page.add_init_script("""(() => { const d = HTMLImageElement.prototype.decode; window.__decs = 0;
      HTMLImageElement.prototype.decode = function () { if (!this.isConnected) window.__decs++; return d.apply(this, arguments); }; })()""")
    page.goto(sweep.BASE + 'pitch/index.html?art')
    for _ in range(60):
        page.wait_for_timeout(500)
        st = page.evaluate("() => ({ n: IMGCACHE.length, all: PRE.length, ok: IMGCACHE.filter(i => i.complete && i.naturalWidth).length, dec: window.__decs })")
        if st['ok'] >= st['all']: break
    if st['all'] < 100: return 'the preload list is nearly empty (%d pictures)' % st['all']
    if st['ok'] < st['all']: return 'only %d of %d preloaded pictures arrived' % (st['ok'], st['all'])
    if st['dec'] > 20: return 'launch decoded %d pictures no page is showing' % st['dec']
    return None


@guard('iphone-landscape')
def recruit_sideways_footer_sits_on_pills(page):
    """Fast Recruit on a sideways iPhone: prices ran straight through the menu, wordmark and Create custom flow (nightly design sweep 2026-12-28)"""
    page.goto(sweep.BASE + 'recruit/index.html?art#package-costs', timeout=60000); page.wait_for_timeout(6000)
    return page.evaluate(r"""() => { const solid = c => /^rgb\(/.test(c), pf = document.querySelector('.layer .board .pgflow'), c = document.querySelector('.shpn-corner'), f = document.querySelector('.favw .fav');
      if (!pf || !c || !f) return 'footer parts missing'; if (!solid(getComputedStyle(c, '::before').backgroundColor)) return 'no pill behind the menu and wordmark';
      if (!solid(getComputedStyle(pf).backgroundColor)) return 'no pill behind Create custom flow'; if (!solid(getComputedStyle(f).backgroundColor)) return 'the star is see-through';
      const r = pf.getBoundingClientRect(); return r.left < innerWidth / 2 || r.right > innerWidth ? 'Create custom flow is out of place: ' + Math.round(r.left) + '-' + Math.round(r.right) : null; }""")


@guard('ipad-portrait duo')
def recruiting_guide_clears_the_side_bar(page):
    """Fast Recruit's Recruiting Guide card covered half of the side bar's names (nightly design sweep 2026-12-28)"""
    page.goto(sweep.BASE + 'recruit/index.html?art#why-vivint', timeout=60000); page.wait_for_timeout(5000)
    page.evaluate("() => document.querySelector('[aria-label=\"Open the recruiting guide\"]').click()"); page.wait_for_timeout(1500)
    return page.evaluate("""() => { const p = document.querySelector('.pg-panel'), w = window.SHPNav && SHPNav.railW ? SHPNav.railW() : 0; if (!p) return 'the guide did not open'; if (!w && !document.documentElement.classList.contains('shp-duo-in')) return 'no side bar to check against';   // (the open Duo has no resting side bar, Ethan 2026-12-30: there the card keeps off both edges)
      const r = p.getBoundingClientRect(); return r.left < w + 8 ? 'the card starts at ' + Math.round(r.left) + ', the side bar ends at ' + w : r.right > innerWidth - 8 ? 'the card runs off the right' : null; }""")


@guard('ipad')
def page_names_read_on_pale_photos(page):
    """Fast Pitch Smart Hub, Chime Extender, Thermostat, Installation: the green page name washed out on the pale photo (nightly design sweep 2026-12-28)"""
    for go, sel in (('hub', '#p-hub #pEb'), ('chime', '#p-prod #pEb'), ('therm', '#p-therm .lhero .lh-txt .eb'), ('install', '#p-install .lh-txt .eb')):
        page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art#go=' + go, timeout=60000); page.wait_for_timeout(4000)
        c = page.evaluate("s => { const e = document.querySelector(s); return e ? getComputedStyle(e).color : 'missing'; }", sel)
        if c != 'rgb(255, 255, 255)': return f'{go}: the page name is {c}'


@guard('ipad ipad-portrait iphone iphone-landscape')
def yard_sign_post_reaches_the_ground_and_its_name_reads(page):
    """Fast Pitch Yard Sign: the post stopped in mid-air on upright screens, and the green page name was lost on the green grass (nightly design sweep 2026-12-29)"""
    page.goto(sweep.BASE + 'pitch/index.html?art#go=sign', timeout=60000); page.wait_for_timeout(4500)
    return page.evaluate("""() => { const t = [...document.querySelectorAll('#gTitle span')].pop(), c = t && getComputedStyle(t).color; if (c !== 'rgb(255, 255, 255)') return 'the page name is ' + c;
      if (innerHeight < innerWidth) return null; const s = document.querySelector('#p-sign .sgn-s'), a = getComputedStyle(s, '::after'), i = document.querySelector('#p-sign .sgn-pp');
      if (a.content === 'none' || !(parseFloat(a.width) > 10)) return 'the post stops above the bottom of the screen'; if (parseFloat(a.bottom) > 1) return 'the post ends ' + a.bottom + ' above the bottom';
      const top = parseFloat(a.top), end = i.offsetTop + i.offsetWidth * 1735 / 995, mid = parseFloat(a.left) + parseFloat(a.width) / 2, want = i.offsetLeft + i.offsetWidth * 499.5 / 995;
      return top > end ? 'a gap in the post' : Math.abs(mid - want) > 2 ? 'the post is bent (' + mid + ', ' + want + ')' : null; }""")


@guard('ipad-portrait iphone-landscape')
def chime_top_row_reads_on_the_cream_wall(page):
    """Fast Pitch Chime Extender: Tiles | 3D Home | PreView could not be read on the cream wall (upright iPad), nor the green page name (sideways iPhone) (nightly design sweep 2026-12-29)"""
    page.goto(sweep.BASE + 'pitch/index.html?art#go=chime', timeout=60000); page.wait_for_timeout(4500)
    if page.viewport_size['height'] < 500:
        c = page.evaluate("() => { const t = [...document.querySelectorAll('#gTitle span')].pop(); return t && getComputedStyle(t).color; }")
        return None if c == 'rgb(255, 255, 255)' else f'the page name is {c}'
    bg = page.evaluate("() => getComputedStyle(document.querySelector('#prScroll .lhero .lh-scrim')).backgroundImage")
    a = re.search(r'linear-gradient\((?:180deg, )?rgba\(0, 0, 0, ([.\d]+)\) 0', bg)
    if not a or float(a.group(1)) < .7: return f'the shade behind the top row is too light ({bg[:70]})'


@guard('ipad-portrait')
def reviews_words_stay_off_the_faces(page):
    """Fast Pitch Reviews, upright iPad: "Real homeowners. Real peace of mind." ran across the homeowner's head (nightly design sweep 2026-12-29)"""
    page.goto(sweep.BASE + 'pitch/index.html?art#go=reviews', timeout=60000); page.wait_for_timeout(4500)
    return page.evaluate("""() => { const h = document.querySelector('#p-reviews .rv2-hero').getBoundingClientRect(), t = document.querySelector('#p-reviews .rv2-hero .tx').getBoundingClientRect();
      return t.top < h.top + h.height * .72 ? 'the words start ' + Math.round((t.top - h.top) / h.height * 100) + '% down the photo, on the faces' : t.bottom > h.bottom - 8 ? 'the words run off the photo' : null; }""")


@guard('ipad ipad-portrait iphone iphone-landscape')
def recruit_product_popup_has_no_cut_words_around_it(page):
    """Fast Recruit product pop-up: half letters and slivers of the page behind (and on iPhones of the header) showed around the card (nightly design sweep 2026-12-29)"""
    page.goto(sweep.BASE + 'recruit/index.html?art#products', timeout=60000); page.wait_for_timeout(6000)
    page.evaluate("() => FRPD.open('lock')"); page.wait_for_timeout(1500)
    r = page.evaluate("""() => { const seen = e => { for (let o = 1, n = e; n && n.nodeType === 1; n = n.parentElement) { const c = getComputedStyle(n); if (c.visibility === 'hidden' || c.display === 'none') return 0; o *= +c.opacity; if (o < .05) return 0; } return 1; };
      if (!document.querySelector('#frpd.on')) return 'the pop-up did not open';
      const t = [...document.querySelectorAll('.board section[id="sec-products"] .frpt')].find(e => e.offsetWidth && seen(e)); if (t) return 'the product tiles still show around the card';
      if (document.documentElement.matches('.pph')) for (const s of ['#phdr', '.shpn-corner']) { const e = document.querySelector(s); if (e && e.offsetWidth && seen(e)) return s + ' still shows, cut by the card'; } return null; }""")
    if r: return r
    page.evaluate("() => document.querySelector('#frpd .fd-x').click()"); page.wait_for_timeout(1200)
    return page.evaluate("() => { const t = [...document.querySelectorAll('#sec-products > .pcont')].find(e => e.offsetWidth); return t && +getComputedStyle(t).opacity < .95 ? 'the page did not come back after closing' : null; }")


@guard('ipad ipad-portrait iphone iphone-landscape')
def experience_words_have_a_shade_behind_them(page):
    """Fast Recruit Experience: the trophy shone through the small green name and the line under the title (nightly design sweep 2026-12-29)"""
    page.goto(sweep.BASE + 'recruit/index.html?art#experience', timeout=60000); page.wait_for_timeout(5000)
    return page.evaluate("""() => { const b = [...document.querySelectorAll(':is(#sec-experience, .pbsec[data-sid="sec-experience"]) > [data-name^="Background"]')].filter(e => e.offsetWidth); if (!b.length) return 'no photo';
      return b.some(e => /radial-gradient/.test(getComputedStyle(e, '::before').backgroundImage)) ? null : 'no shade behind the words'; }""")


@guard('ipad ipad-portrait iphone')
def housing_place_names_sit_on_a_shade(page):
    """Fast Recruit Housing: the small green place name was lost on bright roofs and sky (nightly design sweep 2026-12-29)"""
    page.goto(sweep.BASE + 'recruit/index.html?art#housing', timeout=60000); page.wait_for_timeout(5000)
    bg = page.evaluate("""() => { const e = document.querySelector('#sec-housing [data-name="Housing card"] > div[aria-hidden="true"]'); return e ? getComputedStyle(e).backgroundImage : 'missing'; }""")
    a = re.search(r'rgba\(8, 10, 10, ([.\d]+)\) 3[0-9]%', bg)
    if not a or float(a.group(1)) < .7: return f'the shade behind the place name is too light ({bg[:110]})'


@guard('iphone-landscape')
def smart_actions_rows_hold_their_text(page):
    """Fast Pitch Smart Actions on a sideways iPhone: three-line rows touched the card's top and the lines between rows (nightly design sweep 2026-12-28)"""
    for go, box in (('hub/act', '#hbScroll'), ('motion/act', '#prScroll'), ('window/act', '#prScroll')):
        page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art#go=' + go, timeout=60000); page.wait_for_timeout(4500)
        r = page.evaluate("""b => { const l = [...document.querySelectorAll(b + ' .xwa-on .hla-r')]; if (!l.length) return 'no rows'; for (const x of l) for (const c of x.querySelectorAll('span')) if (c.offsetHeight > x.offsetHeight - 6) return c.innerText.replace(/\\n/g, ' ') + ' (' + c.offsetHeight + ' of ' + x.offsetHeight + ')'; return null; }""", box)
        if r: return f'{go}: {r}'


@guard('ipad ipad-portrait iphone iphone-landscape duo')
def smart_actions_live_in_works_with(page):
    """Ethan 2026-12-28 and 12-29: every product's Smart Actions sit in its Works With (no section of their own, no Highlights tile), behind a
    button that never looks like one more product: brand green, its own shape, no product picture. Old #go=<product>/act links open it, the
    actions hold their text clear of the heading, pills and button, choosing moves nothing, and a product pill brings its pair back."""
    for k in ('ocp', 'dbcp', 'icp', 'therm', 'lock', 'garage', 'hub', 'motion', 'plug', 'chime'):
        page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art#go=%s/act' % k, timeout=60000); page.wait_for_timeout(5000)
        r = page.evaluate("""async () => { const w = t => new Promise(r => setTimeout(r, t)), pg = document.querySelector('.page.on'), R = e => e.getBoundingClientRect(), vis = e => getComputedStyle(e).visibility === 'visible';
          if (pg.querySelector('[data-t=act]') || document.querySelector('#barRight :is([data-octab=act],[data-dbtab=act],[data-thtab=act],[data-hbtab=act],[data-prtab=act])')) return 'Smart Actions is a section of its own again';
          const s = pg.querySelector('.xs[data-t=with]'); if (!s || !s.classList.contains('xwa-on')) return 'an old Smart Actions link does not open them in Works With';
          const P = [...s.querySelectorAll('.xw-pick button')], sa = s.querySelector('.xwa-b'), rows = [...s.querySelectorAll('.hla-r')], st = s.querySelector('.xw-stage'); if (!sa || !sa.matches('.on')) return 'its button is not lit'; if ([...pg.querySelectorAll('.dbm-list button,#thfL button,.rb-list button')].some(b => /smart\\s*actions/i.test(b.innerText))) return 'Smart Actions is a Highlights tile again';
          if (sa.closest('.xw-pick') || sa.querySelector('img') || P.some(b => getComputedStyle(b).borderRadius === getComputedStyle(sa).borderRadius)) return 'its button looks like one more product';
          const q = R(sa); if (q.left < 0 || q.right > innerWidth) return 'its button is off the screen'; if (rows.length < 3) return 'only ' + rows.length + ' actions';
          const pk = R(s.querySelector('.xw-pick')), g = document.createRange(); g.selectNodeContents(s.querySelector('.xh')); const h = g.getBoundingClientRect(), a = R(rows[0]), ds = document.getElementById('duoStrip'), bar = R(ds && ds.offsetWidth ? ds : document.getElementById('barRight'));   // (the open Duo's section menu is #duoStrip, along the bottom)
          if (a.top < pk.bottom) return 'the actions sit on the pills'; for (const [n, b] of [['the heading', h], ...P.map(b => ['a product pill', R(b)]), ['the actions', a], ['the section menu', bar]]) if (q.left < b.right - 1 && q.right > b.left + 1 && q.top < b.bottom - 1 && q.bottom > b.top + 1) return 'its button sits on ' + n; if (h.bottom > a.top + 1 && h.right > a.left) return 'the actions sit on the heading'; if (h.right > pk.left && h.bottom > pk.top + 1 && pk.bottom > h.top) return 'the pills sit on the heading';
          for (const e of rows) { const b = R(e); if (b.left < 0 || b.right > innerWidth || b.bottom > innerHeight) return 'an action runs off the screen'; if (e.scrollHeight > e.clientHeight + 1) return 'an action does not hold its text: ' + e.innerText;
            if (b.right > bar.left && b.left < bar.right && b.bottom > bar.top + 1 && b.top < bar.bottom) return 'an action runs under the section menu'; }
          if ([st, ...st.querySelectorAll('*'), ...s.querySelectorAll('.xw-go,.xw-why')].some(vis)) return 'the pairing still shows behind the actions';
          rows[0].click(); if (!rows[0].classList.contains('off')) return 'a tap does not switch an action'; rows[0].click(); if (rows[0].classList.contains('off')) return 'a second tap does not switch it back';
          const at = [...P, sa].map(b => Math.round(b.offsetLeft) + ',' + b.offsetWidth).join(' '); P[1].click(); await w(700);
          if ([...P, sa].map(b => Math.round(b.offsetLeft) + ',' + b.offsetWidth).join(' ') !== at) return 'choosing a pill moves the pills'; if (rows.some(vis)) return 'another pill leaves the actions open'; if (!vis(st) || !s.querySelector('.xw-p.b.on')) return 'another pill does not bring its pair back'; return null; }""")
        if r: return k + ': ' + r


@guard('ipad ipad-portrait iphone iphone-landscape duo duo-up')
def works_with_buttons_and_light_card_hold(page):
    """2026-12-29, bringing Smart Actions into the new screen sizes: on the upright Duo the View button lay on the green Smart Actions button,
    and in the light look the hidden products' cards covered the chosen one, so its box was blank."""
    page.add_init_script("try{localStorage.setItem('shpc_theme','light')}catch(e){}")
    page.goto(sweep.BASE + 'pitch/index.html?art#go=ocp/with', timeout=60000); page.wait_for_timeout(5000)
    return page.evaluate("""() => { const s = document.querySelector('.page.on .xs[data-t=with]'), R = e => e.getBoundingClientRect(), a = R(s.querySelector('.xwa-b')), v = R(s.querySelector('.xw-go.on'));
      if (a.left < v.right && a.right > v.left && a.top < v.bottom + 4 && a.bottom > v.top - 4) return 'the View button touches Smart Actions';
      for (const p of s.querySelectorAll('.xw-pick button')) { const q = R(p); if (a.left < q.right && a.right > q.left && a.bottom > q.top) return 'Smart Actions lies on a product pill'; }
      const bad = [...s.querySelectorAll('.xw-p.b:not(.on)')].filter(e => getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)').length; if (bad) return bad + ' hidden cards cover the chosen product';
      const i = s.querySelector('.hla-r i'), c = getComputedStyle(i).backgroundColor.match(/\\d+/g); if (document.documentElement.classList.contains('lt') && +c[1] < +c[0] + 40) return 'a Smart Action that is on is not green in light'; return null; }""")


@guard('duo-up')
def duo_upright_works_with_and_history_end_above_the_footer(page):
    """2026-12-31 (launch check): with the section menu along the bottom of the open Duo held upright, the line under the Works With cards ran through
    the wordmark, All Products lay on the last reason, and Smart Hub History's table ran under its own pill. As iOS shows it, clock on top."""
    for go, sel, foot in (('ocp/with', '.xw-why.on div,.xw-foot', '#barlogo,#prodBtn'), ('dbcp/with', '.xw-why.on div,.xw-foot', '#barlogo,#prodBtn'), ('ocp/act', '.hla-r,.xw-foot', '#barlogo,#prodBtn'), ('hub/hist', '#hbHist .hbt', '#hb3')):
        duo_up(page, 'pitch/index.html?art#go=' + go)
        r = page.evaluate("""([sel, foot]) => { const R = e => e.getBoundingClientRect(), T = [...document.querySelectorAll('.page.on :is(' + sel + ')')].filter(e => R(e).width && getComputedStyle(e).visibility === 'visible' && +getComputedStyle(e).opacity > .1 && R(e).top < innerHeight), F = [...document.querySelectorAll(foot)].filter(e => R(e).width);
          if (!T.length || !F.length) return 'nothing to measure'; for (const t of T) for (const f of F) { const a = R(t), b = R(f); if (a.left < b.right && a.right > b.left && a.bottom > b.top && a.top < b.bottom) return (t.innerText || t.className).slice(0, 40) + ' runs ' + Math.round(a.bottom - b.top) + ' px under ' + f.id; } return null; }""", [sel, foot])
        if r: return go + ': ' + r


@guard('ipad ipad-portrait iphone iphone-landscape duo')
def works_with_boxes_stay_still_when_switching(page):
    """Ethan 2026-12-29: choosing another product in Works With slid the pairing card in from the side, floated the reasons up and resized the
    View button, though they are the same boxes every time. On every product each box (both cards, the reasons, the View button, the product
    pills, the green Smart Actions button) is measured on every frame of every switch, to Smart Actions and back too: nothing may move."""
    for k in ('ocp', 'dbcp', 'icp', 'hub', 'lock', 'garage', 'therm', 'plug', 'keypad', 'motion', 'glass', 'window', 'water', 'smokeco', 'fire', 'pendant', 'fob', 'chime'):
        page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art#go=%s/with' % k, timeout=60000); page.wait_for_timeout(4300)
        r = page.evaluate("""async () => { const w = t => new Promise(r => setTimeout(r, t)), f = () => new Promise(r => requestAnimationFrame(r)), s = document.querySelector('.page.on .xs[data-t=with]'); if (!s) return 'no Works With section';
          const one = (n, e) => { const r = e.getBoundingClientRect(); return [n, r.left, r.top, r.width, r.height]; }, P = [...s.querySelectorAll('.xw-pick button')], sa = s.querySelector('.xwa-b'), open = () => s.classList.contains('xwa-on');
          const look = () => { const o = [...P.map((e, i) => one('product pill ' + (i + 1), e)), one('the picture card on the left', s.querySelector('.xw-p.a')), ...[...s.querySelectorAll('.xw-p.b')].map(e => one('the card of the product it works with', e))]; if (sa) o.push(one('the Smart Actions button', sa));
            const y = s.querySelector('.xw-why.on'), g = s.querySelector('.xw-go.on'); if (y) [...y.children].filter(e => e.offsetWidth).forEach((e, i) => o.push(one('reason ' + (i + 1), e))); if (g) o.push(one('the View button', g)); return o; };
          const same = (a, b) => { for (const x of b) { const y = a.find(z => z[0] === x[0]); if (!y) return x[0] + ' appears'; const d = Math.max(...[1, 2, 3, 4].map(i => Math.abs(x[i] - y[i]))); if (d > .6) return x[0] + ' moves ' + d.toFixed(1) + ' px'; } return a.length === b.length ? null : 'a box comes or goes'; };
          const paints = () => [...s.querySelectorAll('.xw-p.b')].filter(e => +getComputedStyle(e).opacity > .99 && getComputedStyle(e).backgroundColor === 'rgb(28, 28, 28)').length;
          const row = s.querySelector('.xw-pick'), at = look(), sl = row.scrollLeft; let rows = null;
          for (const b of [...P.slice(1), P[0], ...(sa ? [sa, P[1], sa, P[0]] : [])]) { b.click();
            for (let t = performance.now(); performance.now() - t < 620;) { const bad = same(at, look()); if (bad) return bad + ' on choosing ' + b.innerText.trim(); if (row.scrollLeft !== sl) return 'the row of products scrolls by itself';
              if (!open() && paints() !== 1) return 'the card of the product it works with is not a solid box on choosing ' + b.innerText.trim();
              if (open()) { const q = [...s.querySelectorAll('.hla-r')].map((e, i) => one('action ' + (i + 1), e)); if (rows) { const z = same(rows, q); if (z) return z + ' as Smart Actions open'; } else rows = q; } await f(); }
            if (b !== sa) { const c = s.querySelector('.xw-p.b.on'); if (c.dataset.i !== b.dataset.xw || +getComputedStyle(c.querySelector('img')).opacity < .99) return 'the chosen product does not show'; } }
          return null; }""")
        if r: return k + ': ' + r


@guard('iphone duo-out')
def section_pill_never_changes_size_while_scrolling(page):
    """Ethan 2026-12-28, closed Duo: on Compatibility the bottom pill's buttons jumped between four widths on every scroll, and myQ was cut
    off. The spacing was worked out from the buttons' own widths, and a short name (Hue, myQ) sits at a minimum width, so each pass gave
    another answer (pitch/pp/shell.js railPad). One layout per screen, whatever is scrolled, pinched or selected; Compatibility shows all."""
    for go in ('compat', 'ocp', 'dbcp', 'hub', 'therm', 'icp', 'lock', 'garage'):
        page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art#go=' + go, timeout=60000); page.wait_for_timeout(4000)
        r = page.evaluate("""async go => { const f = () => new Promise(r => requestAnimationFrame(r)), rail = document.getElementById('barRight'); if (!rail.matches('.pph')) return 'no section pill at the foot of the screen';
          const T = [...rail.children].filter(b => b.matches('.bbtn') && b.offsetWidth), W = () => T.map(b => b.offsetWidth).join(' '), seen = new Set([W()]), look = async n => { for (let i = 0; i < n; i++) { await f(); seen.add(W()); } };
          const pg = document.querySelector('#screen > .page.on'), S = [...pg.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)).slice(0, 4);
          for (const s of S) { const t = s.scrollTop; for (let i = 1; i <= 12; i++) { s.scrollTop = t + i * 30; rail.classList.toggle('idle'); await look(1); } s.scrollTop = t; await look(3); }
          for (const b of T) { T.forEach(x => x.classList.toggle('on', x === b)); await look(2); }
          dispatchEvent(new Event('resize')); await look(20);
          if (seen.size > 1) return 'the buttons take ' + seen.size + ' different sizes: ' + [...seen].slice(0, 3).join(' | ');
          if (go === 'compat') { rail.scrollLeft = 0; const p = rail.getBoundingClientRect(), l = T[T.length - 1].getBoundingClientRect(); if (l.right > p.right + .5 || rail.scrollWidth > rail.clientWidth + 2) return 'the last button is cut off'; }
          return null; }""", go)
        if r: return go + ': ' + r
    return None


@guard('iphone duo-out iphone-landscape')
def section_pill_names_keep_the_same_room_and_size(page):
    """Ethan 2026-12-28: "a lot of the spacing looks off" in the iPhone section pill. Names stood 9 to 19 px apart from page to page, the pages with few
    sections had 7 px names, and icons came in two sizes. Every page: one name size, one icon size, at least 11 px between two names, nothing
    spilling out of its button, and each icon from the menu's own set (NVI) or a partner's mark. Compatibility's nine names may be up to an eighth smaller, so all stay in view."""
    seen = {}
    for go in ('ocp', 'icp', 'hub', 'app', 'keypad', 'sign', 'compat', 'monitoring', 'history'):
        page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art#go=' + go, timeout=60000); page.wait_for_timeout(3500)
        r = page.evaluate("""() => { const T = [...document.querySelectorAll('#barRight .bbtn')].filter(b => b.offsetWidth), k = document.getElementById('barRight').getBoundingClientRect().width / document.getElementById('barRight').offsetWidth;
          if (T.length < 2) return 'no section pill'; let last = null; const S = new Set();
          for (const b of T) { const s = b.querySelector('span'), i = b.querySelector('.ic'); if (!s || !i) return 'a button without its icon or name'; const n = s.textContent, q = s.getBoundingClientRect(), B = b.getBoundingClientRect();
            if (q.left < B.left + 2 || q.right > B.right - 2) return n + ' spills out of its button';
            if (last && q.left - last.r < 11) return n + ' stands ' + (q.left - last.r).toFixed(1) + ' px from ' + last.n;
            if (!i.querySelector('.nk') && !i.matches('.nlogo')) return n + ' has no icon from the menu set';
            last = { n, r: q.right }; S.add(getComputedStyle(s).fontSize + ' / ' + getComputedStyle(i).width); }
          return S.size > 1 ? 'names or icons of ' + S.size + ' sizes: ' + [...S].join(' | ') : { z: [...S][0] }; }""")
        if isinstance(r, str): return go + ': ' + r
        if go == 'compat': own = [float(x.split('px')[0]) for x in r['z'].split(' / ')]; continue   # (nine names, all in view: Ethan's other rule for this page, section_pill_never_changes_size_while_scrolling)
        seen.setdefault(r['z'], go)
    if len(seen) != 1: return 'the pill changes size between pages: ' + str(seen)
    all_ = [float(x.split('px')[0]) for x in [*seen][0].split(' / ')]
    if own[1] != all_[1] or not all_[0] * .87 < own[0] <= all_[0]: return f"Compatibility's names / icons are {own}, the other pages' {all_}"


@guard('iphone-landscape ipad duo')
def outdoor_camera_name_clears_the_camera(page):
    """Fast Recruit Products: "Outdoor Camera Pro 3" was printed across the camera's red ring (sideways iPhone) or its white mount (nightly design sweep 2026-12-28)"""
    page.goto(sweep.BASE + 'recruit/index.html?art#products', timeout=60000); page.wait_for_timeout(6000)
    return page.evaluate("""() => { const t = [...document.querySelectorAll('.frpt[data-pk="ocp"]')].find(e => e.offsetWidth), p = t && t.querySelector('.pl'); if (!p) return 'no camera tile';
      const g = document.createRange(); g.selectNodeContents(p); const a = t.getBoundingClientRect(), b = g.getBoundingClientRect(), x = (b.left - a.left) / a.width, y = (b.top - a.top) / a.height;
      return y < .5 ? 'the name is on top of the camera' : x < .5 ? 'the name starts on the white mount (' + x.toFixed(2) + ')' : b.right > a.right - 2 ? 'the name runs off the tile' : null; }""")


@guard('iphone-landscape iphone duo')
def new_pages_clear_the_footer_and_hard_lines(page):
    """Fast Pitch Vivint App Highlights: the phone ran under the footer sideways; Military: the photo began on a hard line (nightly design sweep 2026-12-28)"""
    if page.viewport_size['height'] < 500:
        page.goto(sweep.BASE + 'pitch/index.html?art#go=app/phone', timeout=60000); page.wait_for_timeout(5000)
        return page.evaluate("""() => { const p = document.querySelector('#prScroll .rb-ph'), b = document.querySelector('#burger'); if (!p || !b) return 'phone or menu missing';
          const x = p.getBoundingClientRect().bottom, y = b.getBoundingClientRect().top; return x > y ? 'the phone ends at ' + Math.round(x) + ', the footer starts at ' + Math.round(y) : null; }""")
    page.goto(sweep.BASE + 'pitch/index.html?art#go=military', timeout=60000); page.wait_for_timeout(5000)
    bg = page.evaluate("() => getComputedStyle(document.querySelector('.mlh-ph'), '::after').backgroundImage")
    if not re.match(r'linear-gradient\((180deg, )?rgb\(0, 0, 0\)', bg): return f'no fade at the photo top ({bg[:60]})'


@guard('ipad ipad-portrait iphone')
def award_arrows_stay_off_the_logos(page):
    """Fast Pitch Awards: the round arrow sat on the award logos (nightly design sweep 2026-12-28)"""
    page.goto(sweep.BASE + 'pitch/index.html?art#go=awards', timeout=60000); page.wait_for_timeout(5000)
    return page.evaluate("""() => { const l = [...document.querySelectorAll('#p-awards .aw-c')]; if (!l.length) return 'no awards'; for (const c of l) { const m = c.querySelector('.aw-b img').getBoundingClientRect(), i = c.querySelector('.aw-b i').getBoundingClientRect(), k = c.getBoundingClientRect();
      if (i.left < m.right && i.right > m.left && i.top < m.bottom && i.bottom > m.top) return 'an arrow covers a logo'; if (m.bottom > k.bottom || m.top < k.top || i.right > k.right) return 'a logo or arrow leaves its card'; } return null; }""")


@guard('ipad-portrait duo')
def dashboard_tiles_show_whole_lines(page):
    """Dashboard: app tile lines were cut with an ellipsis, Fast Recruit broke in two on the Duo, and Installs' goal sat lower than its neighbours (nightly design sweep 2026-12-28)"""
    page.goto(sweep.BASE + 'index.html?pick&art', timeout=60000); page.wait_for_timeout(4000)
    r = page.evaluate("""() => { for (const c of document.querySelectorAll('main .card')) { if (!c.offsetWidth) continue; const l = c.querySelector('.ln'), n = c.querySelector('.nm'); if (l.scrollHeight > l.clientHeight + 2) return 'cut: ' + l.textContent;
      if (n.offsetHeight > parseFloat(getComputedStyle(n).fontSize) * 1.6) return 'two lines: ' + n.textContent; if (n.scrollWidth > n.clientWidth + 1) return 'too wide: ' + n.textContent; } return null; }""")
    if r: return r
    page.evaluate("() => { shpcDoors.open(); }"); page.wait_for_timeout(1500)
    t = page.evaluate("() => [...document.querySelectorAll('.dt-full .dt-gl')].map(e => Math.round(e.getBoundingClientRect().top))")
    if len(t) < 3 or max(t) - min(t) > 1: return f'goal rows at {t}'


@guard()
def every_offline_file_exists_and_the_page_clips_are_saved(page):
    """2026-12-28: pitch/offline.json still named assets/ocm/spotv3.mp4 after the page moved to spotv4.mp4, so the Outdoor Camera Pro
    spotlight clip was never saved and did not play without signal; the Smart Hub's alarm sound was missing from the list too. Every file the
    offline download asks for must exist, and every video or sound the page names must be on the list with its fingerprint."""
    r = page.request.get(sweep.BASE + 'pitch/offline.json').json(); root = sweep.ROOT / 'pitch'
    gone = [f for f in r['files'] if not (root / f.split('?')[0]).is_file()]
    if gone: return 'the offline download asks for files that do not exist: ' + ', '.join(gone[:4])
    text = page.request.get(sweep.BASE + 'pitch/index.html').text()
    clips = sorted({m for m in re.findall(r'assets/[\w./-]+\.(?:mp4|m4a|mp3)', text)})
    if not any('ocm/spotv' in c for c in clips): return 'the Outdoor Camera Pro spotlight clip was not found on the page'
    left = [c for c in clips if c not in r['files'] or not r['h'].get(c)]
    if left: return 'the page plays clips the offline download does not save: ' + ', '.join(left[:4])
    return None



@guard('ipad-portrait duo-up')
def indoor_highlights_match_outdoor_upright(page):
    """Ethan 2026-12-28 (one spot on every device): held upright, the Indoor Camera's phone ran under the section menu, wider than the
    Outdoor Camera's. (Its photo keeps its size beside the phone: highlights_photos_keep_their_size_beside_the_phone.)"""
    at = {}
    for k, m in (('ocp', '#ocmList'), ('icp', '#icmList')):
        page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art#go=%s/feat' % k, timeout=60000); page.wait_for_timeout(4500)
        page.evaluate("m => document.querySelectorAll(m + ' button')[%d].click()" % (1 if k == 'ocp' else 0), m); page.wait_for_timeout(1700)
        at[k] = page.evaluate("""m => { const s = document.querySelector(m).closest('.otab,.psec'), R = e => e.getBoundingClientRect(), p = R(s.querySelector('.ocm-phone')), b = R(document.getElementById('barRight'));
          return { x: p.left, y: p.bottom, w: p.width, menu: b.height > b.width ? p.left - b.right : 99 }; }""", m)
    a, r = at['ocp'], at['icp']
    if r['menu'] < 4: return f"the Indoor Camera's phone is under the section menu ({r['menu']:.0f}px)"
    if max(abs(r[v] - a[v]) for v in 'xyw') > 4: return f"the Indoor Camera's phone is not where the Outdoor Camera's is ({r} / {a})"


@guard('ipad iphone iphone-landscape')
def a_link_to_a_product_section_opens_that_section(page):
    """2026-12-29: on a sideways iPhone a link to the Outdoor Camera's Highlights (What's New, Search) opened the app on Overview: the
    glide to the section was cut off while the app was starting."""
    # (whether a glide is cut off depends on timing, so also: no glide at all while the app is starting)
    page.add_init_script("""(() => { const o = Element.prototype.scrollTo; window.__glide = 0; Element.prototype.scrollTo = function(a){
      if (a && a.behavior === 'smooth' && this.classList.contains('lpage') && document.documentElement.classList.contains('booting')) window.__glide++; return o.apply(this, arguments); }; })()""")
    for k, b in (('ocp', '#ocScroll'), ('dbcp', '#dbScroll')):
        page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art#go=%s/feat' % k, wait_until='domcontentloaded', timeout=60000); page.wait_for_timeout(4000)
        off, glide = page.evaluate("b => { const x = document.querySelector(b), s = [...x.children].find(c => c.dataset.t === 'feat' && !c.hidden); return [Math.round(s.getBoundingClientRect().top - x.getBoundingClientRect().top), window.__glide]; }", b)
        if abs(off) > 60: return f'{k}: a link to Highlights stopped {off}px away from it'
        if glide: return f'{k}: a link to Highlights glides there while the app is starting (it can be cut off)'


@guard('ipad desktop desktop-big iphone-landscape')
def camera_highlights_share_one_phone_spot(page):
    """Ethan 2026-12-28: the Outdoor and Indoor Camera's phone sits in the same spot in Highlights, the same small gap from the tiles, and
    the section menu never covers the title or the tiles, even when something scrolls the page sideways (a picture showed it 130 px over)."""
    at = {}
    for k, m in (('ocp', '#ocmList'), ('icp', '#icmList')):
        page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art#go=%s/feat' % k, timeout=60000); page.wait_for_timeout(4500)
        page.evaluate("m => document.querySelector(m).closest('.lpage').scrollLeft = 130", m); page.wait_for_timeout(700)
        for n in (0, 1):
            page.evaluate("([m, n]) => document.querySelectorAll(m + ' button')[n].click()", [m, n]); page.wait_for_timeout(1200)
            r = page.evaluate("""m => { const R = e => e.getBoundingClientRect(), L = document.querySelector(m), s = L.closest('.otab,.psec'), p = R(s.querySelector('.ocm-phone')), t = R(L), b = R(document.getElementById('barRight')), h = R(s.querySelector('.dbm-h'));
              return { menu: b.height > b.width ? Math.min(t.left, h.left) - b.right : 99, gap: p.left - t.right, x: p.left, y: p.top, w: p.width }; }""", m)
            if r['menu'] < 8: return f'{k}: the section menu covers the tiles or the title ({r["menu"]:.0f}px)'
            if not 6 <= r['gap'] <= 40: return f'{k}: the phone is {r["gap"]:.0f}px from the tiles'
            at[k, n] = r
    a = at['ocp', 1]
    for key, r in at.items():
        if max(abs(r[v] - a[v]) for v in 'xyw') > 2: return f'{key[0]}: the phone is not where the Outdoor Camera has it ({r} / {a})'


@guard('iphone ipad')
def compat_sections_settle_and_fade_under_the_logo(page):
    """2026-12-28 (Ethan's recording, "This is bugging out"): on an upright iPhone / closed Duo, Compatibility's headings slid through the menu
    button and logo, and it settled with browser snapping instead of the product pages' spring. Between sections nothing may show in the
    header's row; let go a little short of a section and it settles on it; a flick inside the sensor list never leaves Sensors before its end."""
    import io
    from PIL import Image
    page.goto(sweep.BASE + 'pitch/index.html?art#go=compat', timeout=60000); page.wait_for_timeout(4500)
    if page.evaluate("() => getComputedStyle(document.querySelector('.cpS')).scrollSnapType") != 'none': return 'browser snapping is back (it fights the spring)'
    if page.evaluate("() => innerWidth < 500"):
        top = page.evaluate("() => { const S = document.querySelector('.cpS'), n = document.querySelector('.cpn[data-t=hue]'); S.scrollTop = n.offsetTop; return n.querySelector('h2').getBoundingClientRect().top; }")
        st = page.add_style_tag(content='body *{visibility:hidden!important}#p-compat .cpS,#p-compat .cpS *{visibility:visible!important}')
        for d in (30, 50, 70, 90, 200):
            page.evaluate("d => { const S = document.querySelector('.cpS'); S.scrollTop = document.querySelector('.cpn[data-t=hue]').offsetTop + d; }", d); page.wait_for_timeout(60)
            im = Image.open(io.BytesIO(page.screenshot(clip={'x': 0, 'y': 0, 'width': 390, 'height': top - 24}))).convert('L')
            if im.getextrema()[1] > 40: return 'words show through the menu button and logo, %dpx into a section' % d
        st.evaluate('e => e.remove()')
    m = page.evaluate("""async () => { const S = document.querySelector('.cpS'), W = ms => new Promise(r => setTimeout(r, ms)),
        /* waits at least that long, then until the page has rested 0.6 s: the spring moves a set step per drawn frame, so a busy computer (11 frames a second) needs 2 s for what takes a phone 0.6 s */
        rest = async ms => { await W(ms); for (let y = S.scrollTop, n = 0, i = 0; n < 6 && i < 80; i++) { await W(100); n = Math.abs(S.scrollTop - y) < .5 ? n + 1 : 0; y = S.scrollTop; } }, top = k => document.querySelector('.cpn[data-t=' + k + ']').offsetTop;
      await rest(1500);   /* (the spring from the pictures above ends first) */
      for (const [k, d] of [['nest', -90], ['solar', 70], ['reliant', -60]]) { S.scrollTop = top(k) + d; await rest(1800); if (Math.abs(S.scrollTop - top(k)) > 2) return k + ' does not settle: ' + Math.round(S.scrollTop - top(k)); }
      const l = document.querySelector('#cmp .cmp-s'), flick = async up => { const mk = (t, y) => { const e = new Event(t, { bubbles: true }), p = [{ clientX: 200, clientY: y, identifier: 1, target: l }]; Object.defineProperty(e, 'touches', { value: t === 'touchend' ? [] : p }); Object.defineProperty(e, 'changedTouches', { value: p }); l.dispatchEvent(e); };
        mk('touchstart', 500); await W(16); mk('touchmove', 500 - up / 2); await W(16); mk('touchmove', 500 - up); mk('touchend', 500 - up); await rest(1500); return S.scrollTop; };
      /* a small screen (closed Duo): sections just taller than it. Momentum past a section's end stops there, and a swipe from its end lands on the next heading */
      const fl = async (el, up) => { const mk = (t, y) => { const e = new Event(t, { bubbles: true }), p = [{ clientX: 200, clientY: y, identifier: 1, target: el }]; Object.defineProperty(e, 'touches', { value: t === 'touchend' ? [] : p }); Object.defineProperty(e, 'changedTouches', { value: p }); el.dispatchEvent(e); };
        mk('touchstart', 500); await W(16); mk('touchmove', 500 - up / 2); await W(16); mk('touchmove', 500 - up); mk('touchend', 500 - up); };
      const z = document.querySelector('.cpn[data-t=zwave]'), end = z.offsetTop + z.offsetHeight - S.clientHeight;
      if (z.offsetHeight > S.clientHeight + 40) { S.scrollTop = z.offsetTop + 60; await W(700); S.scrollTop = end - 80; await W(700); await fl(z, 100); S.scrollTop = end + 90; await rest(1500);
        if (Math.abs(S.scrollTop - end) > 2) return 'momentum runs past the end of Z-Wave into the gap: ' + Math.round(S.scrollTop - end);
        await fl(z, 100); await rest(1500); if (Math.abs(S.scrollTop - top('nest')) > 2) return 'a swipe at the end of Z-Wave does not land on Nest';
        await fl(document.querySelector('.cpn[data-t=nest]'), -100); await rest(1500); if (Math.abs(S.scrollTop - top('zwave')) > 2) return 'a swipe back from Nest does not land on the Z-Wave heading'; }
      S.scrollTop = 0; await W(400); l.scrollTop = 0; if (l.scrollHeight > l.clientHeight + 40 && await flick(120) > 2) return 'a flick in the middle of the sensor list leaves Sensors';
      S.scrollTop = 0; l.scrollTop = l.scrollHeight; await W(400); if (Math.abs(await flick(120) - top('google')) > 2) return 'a flick at the end of the sensor list does not open Google';
      S.scrollTop = 0; l.scrollTop = l.scrollHeight; await W(400); l.dispatchEvent(new WheelEvent('wheel', { deltaY: 200, bubbles: true })); await rest(1700); if (Math.abs(S.scrollTop - top('google')) > 2) return 'the mouse wheel does not leave the end of the sensor list';
      /* the same on a computer that hangs a quarter second just as the page starts to move (2026-12-30: it sprang back to Sensors) */
      S.scrollTop = 0; l.scrollTop = l.scrollHeight; await rest(1000); S.addEventListener('scroll', () => { const t = performance.now(); while (performance.now() - t < 250); }, { once: true });
      l.dispatchEvent(new WheelEvent('wheel', { deltaY: 200, bubbles: true })); await rest(1700); return Math.abs(S.scrollTop - top('google')) > 2 ? 'on a slow computer the mouse wheel springs back to the sensor list' : null; }""")
    return m


# --- The Dashboard and Tools, signed in with made-up people and posts (nothing here reaches the server) ---
MINE = r"""(function () { var K = window.SHPBackend, now = Date.now(), iso = function (h) { return new Date(now - h * 36e5).toISOString(); }, day = function (d) { return new Date(now + d * 864e5).toISOString().slice(0, 10); };
  try { localStorage.setItem('shpc_a2hs', '1'); localStorage.setItem('shpc_betaok', 'u-owner'); } catch (e) {}
  window.__fail = {}; window.__slow = {};
  var P = function (k, v) { return new Promise(function (r, j) { setTimeout(function () { __fail[k] ? j(new Error('Load failed')) : r(JSON.parse(JSON.stringify(v === undefined ? null : v))); }, __slow[k] || 5); }); };
  var who = ['Test One', 'Test Two', 'Test Three'].map(function (n, i) { return { id: 'u' + i, email: 't' + i + '@example.com', name: n, phone: '(555) 010-0100', badge: 'T' + i, division: ['evolution', 'puma', 'coalition'][i], role: ['rep', 'manager', 'rep'][i], promoted: false, apps: { pitch: true, recruit: true, pulse: true, book: true }, disabled: false, watch: [], avatar: '', created_at: iso(900), last_seen: iso(30 * i) }; });
  var rst = K.restore; K.rows = function () { return rst().then(function (m) { return P('rows', [m].concat(who)); }); };
  var F = { n: 10, p: [{ id: 1, author: 'u0', topic: 'general', title: 'Post A', body: 'What time?', score: 4, comments: 1, created_at: iso(3) }, { id: 2, author: 'u1', topic: 'sales', title: 'Post B', body: 'Share yours.', score: 9, comments: 1, created_at: iso(8) }],
    c: [{ id: 1, post: 1, parent: null, author: 'u1', body: 'Nine.', score: 1, created_at: iso(2) }, { id: 2, post: 2, parent: null, author: 'u2', body: 'Ask.', score: 3, created_at: iso(6) }] };
  K.fmList = function () { return P('fmList', { posts: F.p, votes: [] }); };
  K.fmThread = function (id) { return P('th' + id, { post: F.p.filter(function (x) { return x.id === id; })[0] || null, comments: F.c.filter(function (x) { return x.post === id; }), votes: [] }); };
  K.fmReports = function () { return P('rep', [{ id: 1, kind: 'post', target: 1, post: 1, reason: 'inappropriate', note: '', reporter: 'u1', author: 'u0', snip: 'What time?', status: 'open', created_at: iso(4) }]); };
  K.anns = function () { return P('anns', window.__anns || []); };
  var days = []; for (var i = 29; i >= 0; i--) days.push({ d: day(-i), ms: 36e5 * (1 + i % 5), users: 3 });
  K.usageRows = function () { return P('ins', []); };
  K.insights = function () { return P('ins', { users: who.map(function (p, i) { return { u: p.id, today: 6e5 * i, week: 3e6, total: 9e7, rng: 2e7, rdays: 9, first: day(-60), days30: 12, sess30: 30, apps: { home: 4e6 }, last: iso(i * 9) }; }), apps: [{ a: 'pitch', ms: 9e7, opens: 80, users: 3 }],
    secs: [], flow: [], taps: [], devs: [], hours: [{ k: '9', ms: 9e5 }], daily: days, errs: [], sess: 88, scr: [], crash: [], cscr: [], dmix: [], ver: [], cver: [], fbc: [], fbs: [], today: day(0) }); };
})();"""


def mine(page, light=False, js='', wait=3500):
    """The Dashboard signed in as an owner with made-up people, forum posts and usage (tools/pulse_check.py's stand-in server + MINE)."""
    import re
    stub = re.search(r'STUB = r"""(.*?)"""', (Path(__file__).resolve().parent / 'pulse_check.py').read_text(), re.S).group(1)
    page.context.route(re.compile('supabase'), lambda r: r.abort())
    page.add_init_script("try { localStorage.setItem('shpc_theme', '%s'); } catch (e) {}" % ('light' if light else 'dark') + stub + MINE + js)
    page.goto(sweep.BASE + 'index.html?pick'); page.wait_for_timeout(wait)


def tool(page, place, wait=1400):
    page.evaluate("p => shpcGo('shp:' + p)", place); page.wait_for_timeout(wait)


FAINT = r"""q => { const P = s => { const a = (/rgba?\(([^)]+)\)/.exec(s) || [0, '0,0,0,0'])[1].split(/[ ,\/]+/).map(Number); return [a[0], a[1], a[2], a[3] == null ? 1 : a[3]]; },
    L = c => { const f = c.slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; }, over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1), out = [];
  document.querySelectorAll(q).forEach(e => { if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden' || ![...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim())) return;
    const st = []; let op = 1; for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); op *= +s.opacity; if (s.backgroundImage !== 'none') return; const b = P(s.backgroundColor); if (b[3]) { st.push(b); if (b[3] > .95) break; } }
    let bg = [242, 244, 247, 1]; st.reverse().forEach(b => bg = over(b, bg)); let c = P(getComputedStyle(e).color); c[3] *= op; c = over(c, bg); const a = L(c), b = L(bg), r = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    if (r < 3) out.push(e.textContent.trim().slice(0, 24) + ' ' + r.toFixed(1)); }); return out; }"""


@guard('ipad iphone')
def light_look_words_are_never_white_on_white(page):
    """2026-12-28: in the Light look the side bar's names and the Permissions tab's rows were drawn in the dark
    look's near-white on white. Every word there needs at least 3 to 1 against what is behind it."""
    mine(page, light=True)
    if page.evaluate("() => !!document.querySelector('.shpn-rail')"):
        m = page.evaluate(FAINT, '.shpn-rail button *, .shpn-rail a *')
        if m: return 'side bar names too faint in the Light look: ' + ', '.join(m[:4])
    tool(page, 'admin', 2000); page.evaluate("() => document.querySelector('[data-atab=perm]').click()"); page.wait_for_timeout(1200)
    page.evaluate("() => { const d = document.querySelector('.pz-pdd'); if (d) d.click(); }"); page.wait_for_timeout(600)
    m = page.evaluate(FAINT, '.pz-aperm *')
    return 'Permissions too faint in the Light look: ' + ', '.join(m[:4]) if m else None


@guard('iphone')
def forum_shows_the_post_you_tapped_and_keeps_your_words_with_it(page):
    """2026-12-28: a slow post opened over the one tapped after it, a comment typed under one post was waiting under the next one, a post
    being written was gone after a tap outside, and a list that could not load had no way to try again."""
    mine(page); tool(page, 'forum')
    op = "id => document.querySelector('.fm-feed .fm-c[data-id=\"' + id + '\"]').click()"; back = "() => document.querySelector('.fm-thread .fm-bk').click()"
    title = "() => document.querySelector('.fm-thread h3').textContent"; box = "() => document.querySelector('.fm-cmp textarea').value"
    page.evaluate("() => { __slow.th1 = 1500; }"); page.evaluate(op, 1); page.wait_for_timeout(300); page.evaluate(back); page.wait_for_timeout(300); page.evaluate(op, 2); page.wait_for_timeout(2200)
    if page.evaluate(title) != 'Post B': return 'a slow post replaced the one tapped after it'
    page.evaluate("() => { __slow.th1 = 0; }"); page.evaluate(back); page.wait_for_timeout(300); page.evaluate(op, 1); page.wait_for_timeout(600)
    page.fill('.fm-cmp textarea', 'for A'); page.evaluate(back); page.wait_for_timeout(300); page.evaluate(op, 2); page.wait_for_timeout(600)
    if page.evaluate(box): return 'a comment typed under one post shows under another'
    page.evaluate(back); page.wait_for_timeout(300); page.evaluate(op, 1); page.wait_for_timeout(600)
    if page.evaluate(box) != 'for A': return 'a half-written comment is gone when its post opens again'
    page.evaluate(back); page.wait_for_timeout(300); page.evaluate("() => document.querySelector('.fm-new').click()"); page.wait_for_timeout(500); page.fill('.fm-ti', 'Half a post')
    page.evaluate("() => document.querySelector('.fm-scrim').click()"); page.wait_for_timeout(600); tool(page, 'forum', 900); page.evaluate("() => document.querySelector('.fm-new').click()"); page.wait_for_timeout(500)
    if page.evaluate("() => document.querySelector('.fm-ti').value") != 'Half a post': return 'a half-written post is gone after a tap outside'
    mine(page, js='window.__fail.fmList = 1;'); tool(page, 'forum')
    if not page.evaluate("() => { __fail.fmList = 0; const b = document.querySelector('.fm-again'); if (b) b.click(); return !!b; }"): return 'a Forum that could not load has no Try again'
    page.wait_for_timeout(800)
    return None if page.evaluate("() => !!document.querySelector('.fm-feed .fm-c')") else 'Try again does not load the Forum'


@guard('iphone')
def a_tap_outside_never_throws_typed_words_away(page):
    """2026-12-28: a tap just outside a form (new announcement, feedback) closed it and everything typed was lost. The first tap outside
    now keeps it open; an empty form still closes at once."""
    top = "() => { const s = [...document.querySelectorAll('.pz-sh.on')].pop(); return s ? s.querySelector('.hd h2').textContent : ''; }"
    out = "() => { const s = [...document.querySelectorAll('.pz-sh.on')].pop(); s.querySelector('.scrim').click(); }"
    mine(page)
    for name, go, field in (('New announcement', "() => shpcGo('shp:newann')", 'input[name=title]'), ('Feedback', "() => { SHPNav.feedback(); }", 'textarea')):
        page.evaluate(go); page.wait_for_timeout(1000); page.evaluate(out); page.wait_for_timeout(500)
        if page.evaluate(top): return name + ': an empty form does not close with a tap outside'
        page.evaluate(go); page.wait_for_timeout(1000); page.fill('.pz-sh.on ' + field, 'Something typed'); page.evaluate(out); page.wait_for_timeout(500)
        if not page.evaluate(top): return name + ': one tap outside threw away what was typed'
        page.evaluate("() => { const s = [...document.querySelectorAll('.pz-sh.on')].pop(); s.querySelector('.hd .x').click(); }"); page.wait_for_timeout(500)
        if page.evaluate(top): page.evaluate("() => { const s = [...document.querySelectorAll('.pz-sh.on')].pop(); s.querySelector('.hd .x').click(); }"); page.wait_for_timeout(500)
    return None


@guard('ipad')
def the_dashboard_moves_on_to_the_new_day(page):
    """2026-12-28: an iPad left open overnight kept yesterday as today (the Calendar's marked day, "Tomorrow" on the tile) until the app was
    started again. Coming back to it after midnight must show the new day."""
    page.add_init_script("""(function () { var R = Date, off = 0, base = new R(2026, 11, 28, 23, 0, 0).getTime() - R.now(); window.__jump = function (h) { off = h * 36e5; };
      function F(a, b, c, d, e, f, g) { if (!(this instanceof F)) return new R(R.now() + base + off).toString(); var n = arguments.length; return n === 0 ? new R(R.now() + base + off) : n === 1 ? new R(a) : new R(a, b, c || 1, d || 0, e || 0, f || 0, g || 0); }
      F.prototype = R.prototype; F.now = function () { return R.now() + base + off; }; F.UTC = R.UTC; F.parse = R.parse; window.Date = F; })();""")
    mine(page); page.evaluate("() => { __jump(10); document.dispatchEvent(new Event('visibilitychange')); }"); page.wait_for_timeout(900)
    d = page.evaluate("() => (Date.UTC(2026, 11, 29) / 864e5) - SHPData.TODAY")
    if d: return 'after midnight the app is still %s day(s) behind' % d
    tool(page, 'cal'); t = page.evaluate("() => { const e = [...document.querySelectorAll('.wov .td, .wov .today')].filter(e => e.getClientRects().length)[0]; return e ? e.innerText.trim().split(/\\s/)[0] : ''; }")
    return None if t == '29' else 'the Calendar marks ' + t + ' as today on the 29th'


@guard('iphone')
def a_long_announcement_waits_for_the_reader(page):
    """2026-12-28: an announcement moved on after 7 seconds however long it was. One that needs scrolling now stays until the reader goes on."""
    mine(page, js="window.__anns = ['Long', 'Short'].map(function (t, i) { return { id: 'a' + i, author: 'u-owner', aud: 'all', division: null, title: t, body: i ? 'Hello all.' : Array(120).join('A long line of words to read slowly. '), urgent: false, created_at: new Date(Date.now() - 9e5 * (i + 1)).toISOString(), files: [] }; });")
    now = "() => document.querySelector('.story').classList.contains('on') && document.querySelector('.story .who b').textContent"
    page.evaluate("() => document.querySelector('.news .sc').click()"); page.wait_for_timeout(1200)
    if page.evaluate(now) != 'Long': return 'the long announcement did not open: ' + str(page.evaluate(now))
    page.wait_for_timeout(9500)
    return None if page.evaluate(now) == 'Long' else 'a long announcement moves on by itself before it can be read'


@guard('iphone')
def admin_without_signal_says_so_and_tries_again(page):
    """2026-12-28: with no signal Admin > People spun for ever and Insights stayed empty. Both say it could not load, with Try again."""
    mine(page, js="try { localStorage.setItem('shpc_atab', 'people'); } catch (e) {}"); page.evaluate('() => { __fail.ins = 1; }'); tool(page, 'admin', 2500)
    if page.evaluate("() => !document.querySelector('.pz-alist .pz-again')"): return 'People has no Try again without signal' + (' (still spinning)' if page.evaluate("() => !!document.querySelector('.pz-alist .pz-load')") else '')
    page.evaluate("() => document.querySelector('[data-atab=ins]').click()"); page.wait_for_timeout(1300)
    if page.evaluate("() => !document.querySelector('.pz-ibody .pz-again')"): return 'Insights has no Try again without signal'
    page.evaluate("() => { __fail.ins = 0; document.querySelectorAll('.pz-again').forEach(b => b.click()); }"); page.wait_for_timeout(1600)
    return None if page.evaluate("() => document.querySelectorAll('.pz-ac').length > 2 && document.querySelectorAll('.pz-icd').length > 0") else 'Try again does not bring People and Insights back'


@guard('ipad')
def search_finds_the_tools_and_the_contacts_as_edited(page):
    """2026-12-28: Search did not know the Forum, Resources or the Video library, and Search and the Who to call tile kept a team's old
    number after an admin changed it in Contacts."""
    mine(page, js="SHPBackend.ccList = function () { return Promise.resolve([{ id: '1stop', data: { n: '1Stop', d: 'New words', p: '9, 9', c: ['8005550123'], t: [], e: [], w: '', s: 0 }, ord: 1, hidden: false }]); };", wait=8000)
    page.evaluate('() => shpcSearch.open()'); page.wait_for_timeout(1500)
    for q in ('Forum', 'Resources', 'Video library'):
        page.evaluate("q => { const i = document.querySelector('.srch input'); i.value = q; i.dispatchEvent(new Event('input')); }", q); page.wait_for_timeout(350)
        t = page.evaluate("() => { const e = document.querySelector('.sr-r'); return e ? e.innerText.replace(/\\s+/g, ' ') : ''; }")
        if q.lower() not in t.lower(): return 'Search does not find ' + q + ' (first: ' + (t[:40] or 'nothing') + ')'
    page.keyboard.press('Escape'); page.wait_for_timeout(400)
    if '8005550123' not in page.evaluate("() => [...document.querySelectorAll('#secCalls a')].map(a => a.getAttribute('href')).join(' ').replace(/\\D/g, '')"): return "the Who to call tile keeps a team's old number after an admin's change"
    return None


@guard('ipad ipad-portrait iphone iphone-landscape duo duo-up')
def customer_videos_send_the_video_itself(page):
    """2026-12-29 (Ethan): every video in Fast Pitch's Video Library is in Shareable content > Customer videos, for customers who aren't there in
    person. They have no sign-in, so Share must hand over the video file, never a link; the names match the library; the tabs stay put."""
    page.add_init_script("""window.__sh = []; navigator.canShare = d => !!(d && d.files); navigator.share = d => { __sh.push({ n: (d.files || []).map(f => [f.name, f.type, f.size]), url: d.url || '' }); return Promise.resolve(); };""")
    mine(page); tool(page, 'social')
    want = page.evaluate("""async () => { const d = new DOMParser().parseFromString(await (await fetch('pitch/index.html')).text(), 'text/html');
      return [...d.querySelectorAll('#p-videos .vl2-c[data-vid]:not([data-noshare])')].map(c => c.dataset.vt); }""")
    box = "() => JSON.stringify([...document.querySelectorAll('.soc-tabs button')].map(b => { const r = b.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); }))"
    was = ''   # (measured once the card has finished sliding open: a busy computer is still moving it after 1.4 s)
    for _ in range(20):
        now = page.evaluate(box)
        if now == was and now != '[]': break
        was = now; page.wait_for_timeout(300)
    page.evaluate("() => document.querySelector('.soc-tabs [data-lib=videos]').click()"); page.wait_for_timeout(900)
    if page.evaluate(box) != was: return 'choosing Customer videos moves the tabs'
    if page.evaluate("() => [...document.querySelectorAll('.soc-tabs button')].some(b => b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().height > 60)"): return 'a tab name is cut off'
    got = page.evaluate("() => [...document.querySelectorAll('.soc-cv .soc-i b')].map(b => b.textContent)")
    if got != want: return 'Customer videos (%d) is not the Fast Pitch Video Library (%d): run tools/navstamp.py' % (len(got), len(want))
    page.evaluate("() => document.querySelector('.soc-cv [data-k=\"v:chime_ad\"]').click()")
    try: page.wait_for_function("() => document.querySelector('.soc-v [data-sa=share] span').textContent === 'Share'", timeout=20000)
    except Exception: return 'the video never gets ready to share'
    if not page.evaluate("() => ['[data-sa=share]', '[data-sa=save]', '.x'].every(q => { const e = document.querySelector('.soc-v ' + q), r = e.getBoundingClientRect(); return [r.left + 3, r.right - 3].every(x => e.contains(document.elementFromPoint(x, r.top + r.height / 2))); })"):
        return 'a button on the open video is cut off or covered'
    page.evaluate("() => document.querySelector('.soc-v [data-sa=share]').click()"); page.wait_for_timeout(300)
    r = page.evaluate('() => __sh')
    if len(r) != 1 or r[0]['url'] or not r[0]['n'] or r[0]['n'][0][:2] != ['Vivint Chime Extender.mp4', 'video/mp4'] or r[0]['n'][0][2] < 1e6: return 'Share does not send the video itself: %s' % r
    return None


@guard('ipad')
def pop_ups_take_the_keyboard_and_escape_closes_the_top_one(page):
    """2026-12-28: with a keyboard, a pop-up opened but the keys stayed on the page behind it, Escape on an open post closed the whole
    Shareable content page (or did nothing in the Dashboard menu), and the Insights bars had no names for a screen reader."""
    mine(page); inside = "q => { const d = document.querySelector(q); return !!d && d.contains(document.activeElement); }"
    for p, q in (('account', '.pz-sh.on'), ('forum', '.fm.on')):
        page.evaluate("() => document.querySelector('.annb').focus()"); tool(page, p)
        if not page.evaluate(inside, q): return p + ': the keyboard stays on the page behind'
        for _ in range(4):
            page.keyboard.press('Alt+Tab'); page.wait_for_timeout(60)
            if not page.evaluate(inside, q): return p + ': Tab walks out of the pop-up'
        page.keyboard.press('Escape'); page.wait_for_timeout(700)
        if page.evaluate("q => !!document.querySelector(q)", q): return p + ': Escape does not close it'
        if not page.evaluate("() => document.activeElement.classList.contains('annb')"): return p + ': the keyboard does not go back to the button that opened it'
    tool(page, 'social'); page.evaluate("() => document.querySelector('.soc-i').click()"); page.wait_for_timeout(700); page.keyboard.press('Escape'); page.wait_for_timeout(700)
    if page.evaluate("() => [!!document.querySelector('.soc-v'), !!document.querySelector('.pz-sh.on')]") != [False, True]: return 'Escape on an open post does not go back to Shareable content'
    page.keyboard.press('Escape'); page.wait_for_timeout(700)
    page.evaluate("() => document.querySelector('.shpn-rmn').click()"); page.wait_for_timeout(800); page.keyboard.press('Escape'); page.wait_for_timeout(700)
    if page.evaluate("() => document.documentElement.classList.contains('shpn-open')"): return 'Escape does not close the Dashboard menu'
    tool(page, 'admin', 1800); page.evaluate("() => document.querySelector('[data-atab=ins]').click()"); page.wait_for_timeout(1500)
    n = page.evaluate("() => [...document.querySelectorAll('.pz-idc button, .pz-ihr button')].filter(e => !e.getAttribute('aria-label')).length")
    return '%d Insights bars have no name' % n if n else None


@guard('ipad iphone iphone-landscape')
def small_controls_take_a_whole_fingertip(page):
    """2026-12-28: tab rows, topics and the Door counter's buttons were 28 to 34 px tall to a finger, and the Door counter tile cut its second
    row in half. What a finger can hit is measured from each button's centre. The first fix pushed the Reports count off its word."""
    hit = r"""q => { const out = []; document.querySelectorAll(q).forEach(b => { const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, on = y => { const e = document.elementFromPoint(x, y); return e && (e === b || b.contains(e)); };
      if (!r.width || !on(y)) return; let u = 0, d = 0; while (u < 60 && on(y - u - 1)) u++; while (d < 60 && on(y + d + 1)) d++; if (u + d + 1 < 40) out.push((b.getAttribute('aria-label') || b.innerText).trim().slice(0, 18) + ' ' + (u + d + 1)); }); return out; }"""
    mine(page)
    page.evaluate("() => document.querySelector('#secDoors').scrollIntoView({ block: 'center' })"); page.wait_for_timeout(600)
    c = page.evaluate("() => { const l = document.querySelector('#secDoors .dt-cl'); if (!l) return ''; const L = l.getBoundingClientRect(); return [...l.children].filter(e => { const r = e.getBoundingClientRect(); return r.top < L.bottom - 1 && r.bottom > L.bottom + 1; }).map(e => e.innerText.trim().slice(0, 20)).join(', '); }")
    if c: return 'the Door counter tile cuts a row in half: ' + c
    for p, q in (('doors', '.wov.on button:not([aria-label^=Move])'), ('forum', '.fm-seg button, .fm-tp button'), ('calls', '.pc-sec button'), ('social', '.soc-tabs button')):
        tool(page, p); m = page.evaluate(hit, q)
        if m: return p + ': under 40 px to a finger: ' + ', '.join(m[:5])
        for _ in range(2): page.keyboard.press('Escape'); page.wait_for_timeout(400)
    tool(page, 'admin', 1900)
    b = page.evaluate("() => { const t = document.querySelector('[data-atab=rep]'); if (!t) return 'no Reports tab'; const s = getComputedStyle(t, '::after'); return s.content !== 'none' && s.position === 'absolute' && parseFloat(s.width) > 30 ? 'the Reports count is stretched over its tab' : ''; }")
    return b or None


@guard('ipad ipad-portrait iphone iphone-landscape duo-up')
def choosing_in_a_menu_never_moves_its_buttons(page):
    """Ethan 2026-12-28: "selecting different options on a menu does not shift the size or position of the buttons on the menu". Each choice of
    the Dashboard's and the Tools' menus is tapped in turn; no button of that menu may move or change size by more than half a pixel. (Broken
    then: Calendar's Day / Week / Month on a phone held sideways, 27 to 90 px, and the row beside Admin's sort button.)"""
    mine(page, js="try { localStorage.setItem('shpc_atab', 'people'); } catch (e) {}")
    run = r"""async ([where, items, menu, wait]) => { const box = () => [...document.querySelectorAll(menu)].filter(e => e.getClientRects().length).map(e => { const r = e.getBoundingClientRect(); let s = 0; for (let p = e.parentElement; p; p = p.parentElement) s += p.scrollLeft; return [r.x + s, r.y, r.width, r.height]; }), W = ms => new Promise(r => setTimeout(r, ms));
      const list = () => [...document.querySelectorAll(items)].filter(e => items.includes('data-sort') || e.getClientRects().length), n = list().length; if (n < 2) return where + ': menu not found'; let a = null;
      for (let i = 0; i < n; i++) { const e = list()[i]; if (!e) return where + ': the menu lost a button'; const name = e.innerText.trim(); e.click(); await W(wait); const b = box(); if (!a) { a = b; continue; }
        if (a.length !== b.length) return where + ': ' + a.length + ' buttons became ' + b.length + ' on ' + name; let m = 0; b.forEach((r, j) => r.forEach((v, k) => { m = Math.max(m, Math.abs(v - a[j][k])); })); if (m > .5) return where + ': ' + name + ' moves the buttons by ' + m.toFixed(1) + ' px'; }
      return ''; }"""
    for p, menus in (('cal', [('Calendar', '.wov.on .seg button', '.wov.on .seg button')]), ('calls', [('Contacts', '.pc-sec button', '.pc-sec button')]),
                     ('forum', [('Forum sort', '.fm-feed .fm-seg button', '.fm-feed .fm-seg button'), ('Forum topics', '.fm-feed .fm-tp button', '.fm-feed .fm-tp button')]),
                     ('ann', [('Notifications', '.annx [role=tab]', '.annx [role=tab]')]), ('social', [('Shareable content', '.soc-tabs button', '.soc-tabs button')]),
                     ('admin', [('Admin sort', '.pz-sortm [data-sort]', '.pz-srch, .pz-sortb, .pz-adiv button'), ('Admin', '.pz-sh.on [data-atab]', '.pz-sh.on [data-atab]')])):
        tool(page, p, 1900 if p == 'admin' else 1300)
        for name, items, menu in menus:
            m = page.evaluate(run, [name, items, menu, 650])
            if m: return m
        for _ in range(3): page.keyboard.press('Escape'); page.wait_for_timeout(350)


@guard('ipad')
def contacts_and_pay_scale_pages_come_from_the_account(page):
    """Ethan, Dec 28 2026: "everything on the app requires a sign-in". The corporate contacts and Fast Recruit's pay scale pages were
    plain files of the app. Now the app carries neither: the teams are rows of the account (corp_contacts), read after sign-in and kept
    on the device, and the pay scale pages come from the account's private store (nav/shpnav.js SHPPrivate), once per device. Signed
    out there is nothing to show and nothing is asked for."""
    import json, base64, re as _re
    root = sweep.ROOT
    for f in ('connect/contacts.json', 'connect/vcf', 'tools/vcf.py'):
        if (root / f).exists(): return f + ' is among the app\'s files again'
    if list((root / 'recruit').glob('ps-20*')): return 'a pay scale page is among Fast Recruit\'s files again'
    for f in ('connect/contacts.js', 'index.html', 'connect/search.js', 'sw.js', 'recruit/sw.js'):
        t = (root / f).read_text(encoding='utf-8')
        if f in ('connect/contacts.js', 'connect/search.js') and _re.search(r'["\']\d{10}["\']', t): return f + ' carries phone numbers again'
        if _re.search(r'\b(tel|sms): \'\d{10}\'', t): return f + ' carries phone numbers again'
        if 'connect/vcf/' in t or 'ps-20' in t: return f + ' still points at a file that is not there'
    me = '11111111-1111-4111-8111-111111111111'
    jwt = 'x.' + base64.urlsafe_b64encode(json.dumps({'sub': me}).encode()).decode().rstrip('=') + '.y'
    rows = [{'id': '1stop', 'data': {'n': 'Guard Team One', 'c': ['8015550141'], 't': ['8015550142'], 'e': ['one@example.com'], 'p': '1, 3, 1'}, 'ord': 0, 'hidden': False, 'updated_at': '2026-12-28T00:00:00+00:00', 'deleted_at': None},
            {'id': 'x-two', 'data': {'n': 'Guard Team Two', 'c': ['8015550143'], 't': [], 'e': []}, 'ord': 1, 'hidden': False, 'updated_at': '2026-12-28T00:00:01+00:00', 'deleted_at': None}]
    seen = {'cc': 0, 'file': 0, 'anon': 0}
    def fake(r):
        u = r.request.url; hd = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*'}
        if r.request.method == 'OPTIONS': return r.fulfill(status=200, headers=hd)
        auth = r.request.headers.get('authorization', '')
        if '/storage/v1/object/' in u:
            if '/object/authenticated/private/recruit/' not in u or jwt not in auth: seen['anon'] += 1; return r.fulfill(status=400, headers=hd, body='{}')
            seen['file'] += 1; return r.fulfill(status=200, headers=hd, content_type='image/jpeg', body=b'\xff\xd8guard-page')
        if '/rest/v1/corp_contacts' in u:
            if jwt not in auth: seen['anon'] += 1; return r.fulfill(status=401, headers=hd, body='{}')
            if r.request.method == 'HEAD': return r.fulfill(status=200, headers=dict(hd, **{'content-range': '0-1/2'}))
            seen['cc'] += 1; return r.fulfill(status=200, headers=hd, content_type='application/json', body='[]' if 'updated_at=gt.' in u else json.dumps(rows))
        if '/auth/v1/' in u: return r.fulfill(status=200, headers=hd, content_type='application/json', body=json.dumps({'access_token': jwt, 'refresh_token': 'r', 'expires_in': 3600, 'user': {'id': me}}))
        if '/rest/v1/profiles' in u:
            return r.fulfill(status=200, headers=hd, content_type='application/json', body=json.dumps([{'id': me, 'name': 'Test Rep', 'email': 'rep@vivint.com', 'division': 'evolution', 'role': 'rep', 'badge': 'A12345',
                'disabled': False, 'apps': {}, 'watch': [], 'avatar_v': None, 'phone': '8015550123'}]))
        return r.fulfill(status=200, headers=hd, content_type='application/json', body='true' if '/rpc/' in u else '[]')
    page.context.route('https://*.supabase.co/**', fake)
    sess = "() => { localStorage.clear(); localStorage.setItem('shpd_sb', JSON.stringify({ at: '%s', rt: 'r', exp: Date.now() + 3600e3, uid: '%s' })); }" % (jwt, me)
    page.goto(sweep.BASE + 'index.html?pick'); page.wait_for_timeout(300); page.evaluate(sess)
    page.goto(sweep.BASE + 'index.html?pick'); page.wait_for_timeout(7000)
    st = page.evaluate("""async () => {
      const cc = JSON.parse(localStorage.getItem('shpd_cc') || 'null');
      if (!cc || cc.length !== 2) return 'the teams did not come down after sign-in (kept on the device: ' + (cc ? cc.length : 'none') + ')';
      const w = document.querySelector('.calls a[href^="tel:"]'); if (!w || w.getAttribute('href') !== 'tel:+18015550141') return 'Who to call does not use the number from the account (' + (w && w.getAttribute('href')) + ')';
      shpcContacts.open(); await new Promise(r => setTimeout(r, 900));
      const n = [...document.querySelectorAll('.mc-c h3 span')].map(e => e.textContent);
      if (n.join('|') !== 'Guard Team One|Guard Team Two') return 'Contacts shows ' + (n.join(', ') || 'no teams') + ', not the account\\'s two';
      const a = await SHPPrivate.get('recruit/guard-page.jpg'), b = await SHPPrivate.get('recruit/guard-page.jpg');
      if (!a || a.size !== 12 || !b || b.size !== 12) return 'a signed-in person does not get the private file';
      return null; }""")
    if st: return st
    if seen['file'] != 1: return 'the private file was downloaded %d times for two reads: it must be kept on the device after the first' % seen['file']
    if seen['anon']: return 'the account was asked for private things without the sign-in'
    # signed out: nothing kept, nothing asked for, nothing shown
    seen['cc'] = seen['file'] = 0
    page.evaluate("() => SHPData.signOut()"); page.wait_for_timeout(600)
    left = page.evaluate("async () => { const k = ['shpd_cc', 'shpd_sync_cc'].filter(x => localStorage.getItem(x)); let c = false; try { c = await caches.has('shp-private-1'); } catch (e) {} return k.concat(c ? ['saved private files'] : []).join(', '); }")
    if left: return 'signing out leaves on the device: ' + left
    page.goto(sweep.BASE + 'index.html?pick'); page.wait_for_timeout(4000)
    st = page.evaluate("""async () => { const f = await SHPPrivate.get('recruit/guard-page.jpg'); if (f) return 'signed out, the private file still opens';
      if (document.querySelector('.calls a[href^="tel:"], .calls a[href^="mailto:"]')) return 'signed out, Who to call still shows numbers';
      return window.shpcContacts && shpcContacts.teams().length ? 'signed out, Contacts still has teams' : null; }""")
    if st: return st
    if seen['file'] or seen['cc'] or seen['anon']: return 'signed out, the app still asks the account for private things'
    return None


@guard('iphone duo-out')
def pitch_home_tiles_are_not_skinny_on_phones(page):
    """2026-12-29 (Ethan: "the fast pitch home screen tiles on iPhone look slightly off. A lot of them are too skinny"): upright, Doorbell
    and Indoor were 86 x 211, Keypad and App 86 x 169 and the small products 68 x 92 with names under 10 px. On All and on the three
    category pages no tile may be narrower than 3/4 of its height, every name must be 11 px or more and inside its tile, and on All
    no picture may touch its name."""
    page.goto(sweep.BASE + 'pitch/index.html?art'); page.wait_for_timeout(3500)
    for c in ('all', 'sensors', 'smart', 'cams'):
        page.evaluate("c => { if (c !== 'all') flipTo(c); }", c); page.wait_for_timeout(1000)
        bad = page.evaluate("""c => { const box = c === 'all' ? document.getElementById('allTiles') : document.querySelector('#homeTrack .hcat[data-c=' + c + ']');
          const ts = [...box.querySelectorAll('.ht[data-k]')].filter(t => t.offsetWidth), sc = +document.getElementById('stage').style.getPropertyValue('--sc'); if (ts.length < (c === 'all' ? 20 : 5)) return 'only ' + ts.length + ' tiles';
          for (const t of ts) { const r = t.getBoundingClientRect(), k = t.dataset.k; if (r.width / r.height < .75) return k + ' is ' + Math.round(r.width) + ' x ' + Math.round(r.height);
            if (c === 'all' && k === 'shp2') { const f = parseFloat(getComputedStyle(t, '::after').fontSize) * sc; if (f < 11) return 'the name of shp2 is ' + f.toFixed(1) + ' px'; continue; }
            const n = [...t.querySelectorAll('.cl')].find(e => e.offsetHeight); if (!n) return k + ' has no name';
            const cs = getComputedStyle(n, n.dataset.pps ? '::after' : null), f = parseFloat(cs.fontSize) * sc, q = n.getBoundingClientRect(); if (f < 11) return 'the name of ' + k + ' is ' + f.toFixed(1) + ' px';
            if (q.bottom > r.bottom + .5 || q.left < r.left - .5 || q.right > r.right + .5 || n.scrollWidth > n.clientWidth + 1) return 'the name of ' + k + ' leaves its tile';
            if (c === 'all') for (const i of t.querySelectorAll('img')) { const m = i.getBoundingClientRect(); if (m.height && m.bottom > q.top + 1.5) return 'the picture of ' + k + ' touches its name'; } } }""", c)
        if bad: return f'{c}: {bad}'
    return None


@guard('iphone ipad')
def turning_the_device_keeps_the_section(page):
    """2026-12-28: Highlights opened from a link and then turned stood 377 px (iPhone) too far down, its title and first tiles cut off: the
    sections change height with the screen, the scroll position did not. Whatever section is open must stay at the top, turned either way."""
    vp = page.viewport_size; turned = {'width': vp['height'], 'height': vp['width']}
    off = "k => { const p = document.querySelector('.page.on'), x = [...p.querySelectorAll('.lpage>*,.cpS>*,.hyS>*')].find(c => c.dataset.t === k && !c.hidden && c.offsetHeight); return x ? Math.round(x.offsetTop - (parseFloat(getComputedStyle(x).scrollMarginTop) || 0) - x.parentElement.scrollTop) : 9999; }"
    pages = [('ocp', 'feat'), ('icp', 'feat'), ('icp', 'specs'), ('therm', 'feat'), ('compat', 'myq'), ('history', 'dbcp')]   # (Compatibility and History scroll with the same code; they were off by up to 5,400 px)
    for go, k in pages:
        page.set_viewport_size(vp); page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art#go=%s/%s' % (go, k), timeout=60000); page.wait_for_timeout(4500)
        if go in ('compat', 'history'): page.evaluate("k => { const x = document.querySelector('.page.on :is(.cpS,.hyS)>[data-t=' + k + ']'); x.parentElement.scrollTop = x.offsetTop - (parseFloat(getComputedStyle(x).scrollMarginTop) || 0); }", k); page.wait_for_timeout(1500)
        for name, size in (('opened', vp), ('turned', turned), ('turned back', vp)):
            page.set_viewport_size(size); page.wait_for_timeout(2200); d = page.evaluate(off, k)
            if abs(d) > 4: return f'{go} {k}, {name}: the section stands {d}px off the top'


@guard('iphone iphone-landscape duo-out')
def recruit_product_tiles_are_not_skinny_on_phones(page):
    """2026-12-29, the same fault as pitch_home_tiles_are_not_skinny_on_phones on Fast Recruit > Products: Doorbell and Indoor were 83 x 208
    on an iPhone, the Smart Hub had no name, and the Keypad and the App showed twice. No tile narrower than 3/4 of its height, every tile
    one picture and a name of 11 px or more inside it, and no picture on its name (the two outdoor cameras sideways: their name sits
    beside the mount, see outdoor_camera_name_clears_the_camera)."""
    for size in (None, {'width': 678, 'height': 461}) if page.viewport_size['width'] == 461 else (None,):
        if size: page.set_viewport_size(size)
        page.goto('about:blank'); page.goto(sweep.BASE + 'recruit/index.html?art#products', timeout=60000); page.wait_for_timeout(6000)
        bad = page.evaluate("""() => { const T = [...document.querySelectorAll('.frpt[data-pk]')].filter(t => t.offsetWidth), up = innerHeight > innerWidth; if (T.length < 20) return 'only ' + T.length + ' tiles';
          for (const t of T) { const r = t.getBoundingClientRect(), k = t.dataset.pk, z = r.width / t.offsetWidth; if (r.width / r.height < .75) return k + ' is ' + Math.round(r.width) + ' x ' + Math.round(r.height);
            const im = [...t.querySelectorAll('img')].filter(i => i.offsetHeight); if (im.length !== 1) return k + ' shows ' + im.length + ' pictures'; const m = im[0].getBoundingClientRect();
            if (k === 'shp2') { const c = getComputedStyle(t, '::after'); if (!/Smart Hub Pro 2/.test(c.content) || parseFloat(c.fontSize) * z < 10.99) return 'the Smart Hub has no readable name'; if (m.bottom > r.bottom - 22 * z) return 'the Smart Hub picture is on its name'; continue; }
            const n = [...t.querySelectorAll('.pl')].find(e => e.offsetHeight); if (!n) return k + ' has no name'; const q = n.getBoundingClientRect(), f = parseFloat(getComputedStyle(n).fontSize) * z; if (f < 11) return 'the name of ' + k + ' is ' + f.toFixed(1) + ' px';
            if (q.bottom > r.bottom + .5 || q.top < r.top || n.scrollWidth > n.clientWidth + 1) return 'the name of ' + k + ' leaves its tile';
            if ((up || !/^oc/.test(k)) && m.bottom > q.top + 1.5 && m.top < q.bottom - 1.5) return 'the picture of ' + k + ' touches its name'; } return null; }""")
        if bad: return ('closed Duo sideways: ' if size else '') + bad
    return None


# ---- Dashboard screen sizes (2026-12-29) ----

def _dash(page, q='', wait=3600):
    page.goto('about:blank'); page.goto(sweep.BASE + 'index.html?pick&art' + q, timeout=60000); page.wait_for_timeout(wait)


@guard('iphone iphone-landscape duo-out')
def dashboard_footer_pill_on_phones(page):
    """2026-12-29 (screen rules): phones have a footer pill on the Dashboard: Dashboard, the four apps (locked in, Ethan 2026-12-29:
    "I still want the 4 apps to be locked in on the master navbar and the pill at the bottom") and More. Buttons of 44 px, no name cut, none moves when one is chosen, More opens the tools, the Door counter tile stays clear of it, the end of the page scrolls above
    it, and an app switched off for the person is not there."""
    _dash(page)
    B = "() => [...document.querySelectorAll('.hfoot button')].filter(b => b.offsetWidth).map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height), b.textContent.trim()]; })"
    b = page.evaluate(B)
    if [x[4] for x in b] != ['Dashboard', 'Pitch', 'Recruit', 'Pulse', 'Conveyour', 'More']: return 'the footer pill shows ' + str([x[4] for x in b])
    cut = page.evaluate("() => { const e = [...document.querySelectorAll('.hfoot button')].find(b => { const s = b.querySelector('span'), i = b.querySelector('svg').getBBox(); return s.scrollWidth > s.clientWidth + 1 || !i.width; }); return e && e.textContent; }")
    if cut: return cut + ' is cut or has no icon in the pill'
    if any(x[2] < 44 or x[3] < 44 for x in b): return 'a button is smaller than 44: ' + str(b)
    # (Light chosen = both classes. White on a phone; on the Duo white frosted glass, Ethan 2026-12-30, so white that lets a little through)
    dim = page.evaluate("() => { const D = document.documentElement, K = ['lt', 'shpn-day'], was = K.map(k => D.classList.contains(k)); K.forEach(k => D.classList.add(k)); const c = [...document.querySelectorAll('.hfoot button')].map(b => { b.style.transition = 'none'; const v = getComputedStyle(b).color.match(/[\\d.]+/g).map(Number); return Math.max(v[0], v[1], v[2]); }), bg = getComputedStyle(document.querySelector('.hfoot')).backgroundColor.match(/[\\d.]+/g).map(Number), duo = D.classList.contains('shp-duo'); K.forEach((k, i) => D.classList.toggle(k, was[i])); return [Math.max(...c), Math.min(bg[0], bg[1], bg[2]), bg.length > 3 ? bg[3] : 1, duo]; }")
    if dim[1] < 250 or dim[2] < (.6 if dim[3] else .9): return f"the pill is not {'light frosted glass' if dim[3] else 'white'} in the Light look ({dim[1]:.0f}, {dim[2]:.2f} solid)"
    if dim[0] > 125: return 'in the Light look the white pill has pale words'
    bad = page.evaluate("""async () => { const a = document.querySelector('.app'), f = document.querySelector('.hfoot'); a.scrollTop = 1e6; await new Promise(r => setTimeout(r, 900));
      const q = f.getBoundingClientRect(), t = q.height > q.width ? innerHeight : q.top, e = Math.max(...[...document.querySelectorAll('.more .wg')].filter(x => x.offsetHeight).map(x => x.getBoundingClientRect().bottom)); a.scrollTop = 0;
      return e > t ? 'the last widget ends at ' + Math.round(e) + ', under the pill at ' + Math.round(t) : null; }""")
    if bad: return bad
    page.wait_for_timeout(500); page.evaluate("() => [...document.querySelectorAll('.hfoot button')].find(b => /Dashboard/.test(b.textContent)).click()"); page.wait_for_timeout(900)
    if page.evaluate(B) != b: return 'choosing Dashboard moved the buttons'
    _dash(page); page.evaluate("() => [...document.querySelectorAll('.hfoot button')].pop().click()"); page.wait_for_timeout(1200)
    if not page.evaluate("() => { const m = document.querySelector('.shpn-ftm.on'), r = m && m.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && /Calendar[^]*Contacts/.test(m.textContent); }"): return 'More did not open the tools'
    page.add_init_script("try{const g=JSON.parse(localStorage.getItem('shp_gate')||'{}');g.apps=Object.assign({},g.apps,{recruit:false});localStorage.setItem('shp_gate',JSON.stringify(g))}catch(e){}")
    page.goto('about:blank'); page.goto(sweep.BASE + 'index.html?pick', timeout=60000); page.wait_for_timeout(3600)
    page.evaluate("() => { const g = JSON.parse(localStorage.getItem('shp_gate') || '{}'); g.apps = Object.assign({}, g.apps, { recruit: false }); localStorage.setItem('shp_gate', JSON.stringify(g)); if (window.shpcFoot) shpcFoot(); }")
    if any(x[4] == 'Recruit' for x in page.evaluate(B)): return 'Fast Recruit is switched off and still in the pill'
    return None


@guard('ipad ipad-portrait iphone iphone-landscape duo duo-up duo-out desktop')
def the_apps_are_widgets_from_the_first_picture(page):
    """Ethan 2026-12-29: "it took a couple seconds for it to revert to widgets, and I had to get in edit mode. Before I put in edit mode, it still
    looked like the main branch." On every frame from the first one that shows them, the four apps stand among the widgets, in the place and
    size they keep: for a new person, a layout saved in the first trial, one saved now, and one an older version of the app saved over."""
    page.add_init_script("""(() => { if (!/index\\.html/.test(location.pathname)) return; const L = window.__fr = []; const f = () => { const c = [...document.querySelectorAll('main .card[data-k]')];
      if (c.length === 4 && c.some(e => e.offsetWidth && getComputedStyle(e).visibility === 'visible')) { const s = c.filter(e => e.offsetWidth).map(e => [e.dataset.k, e.closest('.more .in') ? 'widget' : 'old block', e.dataset.sz || 'a', e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight].join(' ')).sort().join(' | '); if (L[L.length - 1] !== s) L.push(s); }
      requestAnimationFrame(f); }; requestAnimationFrame(f); })()""")
    _dash(page); page.evaluate("() => { localStorage.setItem('shpc_dlsig', 'x'); localStorage.setItem('shpc_a2hs', '1'); localStorage.setItem('shpc_betaok', 'art-owner'); }")
    W = ['doors', 'pitch', 'cal', 'recruit', 'pulse', 'book', 'calls', 'res']; Z = {'doors': 'm', 'cal': 'l', 'calls': 'm', 'res': 'm'}; A = {'pitch': 'l', 'recruit': 'xs', 'pulse': 's', 'book': 'm'}; T = ['pitch', 'recruit', 'pulse', 'book']; N = [k for k in W if k not in T]; got = {}
    for name, o, z in (('a new person', None, None), ('a layout from the first trial', {'mix': 1, 'tiles': T, 'secs': W}, {**Z, **A}), ('a saved layout', {'mix': W, 'az': A, 'tiles': T, 'secs': N}, Z), ('a layout an older version saved over', {'mix': W, 'az': A, 'tiles': T, 'secs': N[::-1]}, Z)):
        page.evaluate("([o, z]) => { for (const [k, v] of [['shpc_order', o], ['shpc_wsz', z]]) v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); }", [o, z]); _dash(page)
        fr = page.evaluate('() => window.__fr'); got[name] = fr[-1] if fr else None
        if not fr: return name + ': the apps never showed'
        if 'old block' in ' '.join(fr): return name + ': the apps show in their old block before they are widgets'
        if len(fr) > 1: return name + ': the apps move or change size while the Dashboard opens: ' + fr[0] + ' -> ' + fr[-1]
    a, b, c = list(got.values())[1:]
    if not (a == b == c): return 'the same saved layout does not open the same: ' + str(got)
    return None


@guard('ipad ipad-portrait iphone iphone-landscape duo duo-up desktop desktop-big')
def the_four_apps_are_widgets(page):
    """Ethan 2026-12-29: "making the 4 apps be resizable widgets, just like all the other widgets ... keep them at the top by default", "still allow them
    to do the super small sizes", "I like a reset layout button ... only when it's in edit mode", "I still want the 4 apps to be locked in on the
    master navbar and the pill". Drag one over a widget, make one Mini, take one off, open the page again, then Reset layout: every tile is
    whole and nothing overlaps, the bar and the pill keep all four, and the reset gives back exactly the layout it started with."""
    _dash(page); page.evaluate("() => { localStorage.setItem('shpc_dlsig', 'x'); localStorage.setItem('shpc_a2hs', '1'); localStorage.setItem('shpc_betaok', 'art-owner'); }"); _dash(page)
    R = "() => { const a = document.querySelector('.app'), y = a.scrollTop; return [...document.querySelectorAll('main .card, .more .wg')].filter(e => e.offsetWidth).map(e => [e.dataset.k, e.offsetLeft, e.offsetTop + e.offsetParent.offsetTop, e.offsetWidth, e.offsetHeight].join(' ')); }"
    OV = """() => { const q = [...document.querySelectorAll('main .card, .more .wg')].filter(e => e.offsetWidth).map(e => [e.dataset.k, e.offsetLeft, e.offsetTop + e.offsetParent.offsetTop, e.offsetWidth, e.offsetHeight]);
      for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) { const a = q[i], b = q[j]; if (a[1] < b[1] + b[3] - 2 && b[1] < a[1] + a[3] - 2 && a[2] < b[2] + b[4] - 2 && b[2] < a[2] + a[4] - 2) return a[0] + ' covers ' + b[0]; }
      for (const c of document.querySelectorAll('main .card')) { if (!c.offsetWidth) continue; const n = c.querySelector('.nm'), b = c.querySelector('.bd'); if (n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 6 || b.offsetTop < -1) return c.dataset.n + ' is cut on its tile'; if (!c.querySelector('video')) return c.dataset.n + ' lost its video'; } return null; }"""
    BAR = """() => { const v = q => [...document.querySelectorAll(q)].filter(e => getComputedStyle(e).display !== 'none' && e.getClientRects().length), want = ['pitch', 'recruit', 'pulse', 'book'], rl = document.querySelector('.shpn-rail'), dk = document.querySelector('.shpd'), pl = document.querySelector('.hfoot');
      const has = dk && dk.offsetWidth ? v('.shpd [data-k]').map(e => e.dataset.k) : pl && pl.offsetWidth ? v('.hfoot [data-f]').map(e => e.dataset.f) : v('.shpn-rail .shpn-ra[data-ra]').map(e => e.dataset.ra);
      const no = want.filter(k => has.indexOf(k) < 0); if (no.length) return no.join() + ' is not in the side bar or the pill'; if (document.querySelector('.shpn-ra:is([data-ra=pitch],[data-ra=recruit],[data-ra=pulse],[data-ra=book]) .shpn-rdel')) return 'an app can be taken off the side bar'; return null; }"""
    was = page.evaluate(R)
    if page.evaluate("() => getComputedStyle(document.querySelector('.rbar')).opacity") != '0': return 'Reset layout shows outside edit mode'
    if not page.evaluate("() => [...document.querySelectorAll('.more .in > [data-k]')].filter(e => e.offsetWidth).slice(0, 4).map(e => e.dataset.k).join() === 'pitch,recruit,pulse,book'"): return 'the four apps are not the first widgets'
    page.evaluate("() => shpcWidget.edit()"); page.wait_for_timeout(600)
    if page.evaluate("() => { const b = document.querySelector('.rbar .rreset'); return b.textContent !== 'Reset layout' || b.offsetHeight > 50 || getComputedStyle(b.parentNode).opacity !== '1' ? 1 : 0; }"): return 'no Reset layout button in edit mode'
    page.evaluate("() => { const a = document.querySelector('.app'), c = document.querySelector('.card.pulse').getBoundingClientRect(); a.scrollTop += Math.max(0, c.bottom + 150 - innerHeight); }"); page.wait_for_timeout(300)
    a, b = page.evaluate("() => { const r = e => { const q = document.querySelector(e).getBoundingClientRect(); return [q.left + q.width / 2, Math.min(q.top + 50, q.top + q.height / 2)]; }; return [r('.card.pulse'), r('#secDoors')]; }")
    page.mouse.move(*a); page.mouse.down(); page.wait_for_timeout(250); page.mouse.move(a[0] + 12, a[1] + 12); page.mouse.move(b[0], min(b[1], page.viewport_size['height'] - 12), steps=8); page.wait_for_timeout(1500); page.mouse.up(); page.wait_for_timeout(700)
    if not page.evaluate("() => document.querySelectorAll('.more .in > .card').length === 4"): return 'an app left the widgets'
    if page.evaluate("() => [...document.querySelectorAll('.more .in > [data-k]')].filter(e => e.offsetWidth).slice(0, 4).map(e => e.dataset.k).join() === 'pitch,recruit,pulse,book'"): return 'an app dragged over a widget did not move'
    bad = page.evaluate(OV)
    if bad: return 'after a drag: ' + bad
    page.evaluate("() => document.querySelector('.card.pitch').scrollIntoView({ block: 'center' })"); page.wait_for_timeout(500)
    def corner(k, z):
        page.evaluate("k => document.querySelector('.card.' + k + ' > .wrz').scrollIntoView({ block: 'center' })", k); page.wait_for_timeout(300)
        x, y = page.evaluate("k => { const q = document.querySelector('.card.' + k + ' > .wrz').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }", k)
        page.mouse.click(x, y); page.wait_for_timeout(500)
        if not page.evaluate("z => { const b = document.querySelector('.wsm [data-z=' + z + ']'); if (b) b.click(); return !!b; }", z): return False
        page.wait_for_timeout(700); return True
    for z in ('l', 'm', 's', 'xs'):
        if not corner('pitch', z): return 'the size menu has no ' + z
        page.evaluate("() => document.querySelector('.card.pitch').scrollIntoView({ block: 'center' })"); page.wait_for_timeout(300)
        bad = page.evaluate(OV)
        if bad: return f'size {z}: {bad}'
    page.evaluate("() => document.querySelector('.card.book > .pz-rm').click()"); page.wait_for_timeout(600)
    if page.evaluate("() => document.querySelector('.card.book').offsetWidth"): return 'the - did not take Conveyour off'
    page.evaluate("() => shpcWidget.done()"); page.wait_for_timeout(400); now = page.evaluate(R); _dash(page)
    if page.evaluate(R) != now: return 'the layout is not the same after opening the page again'
    if page.evaluate("() => { const c = document.querySelector('.card.pitch'), w = document.querySelector('#secDoors'); return c.dataset.sz !== 'xs' || c.offsetHeight > w.offsetHeight * .6 || document.querySelector('.card.book').offsetWidth ? 1 : 0; }"): return 'Mini or a tile taken off did not last'
    bad = page.evaluate(OV) or page.evaluate(BAR)
    if bad: return bad
    page.evaluate("() => shpcWidget.edit()"); page.wait_for_timeout(500); page.evaluate("() => document.querySelector('.rreset').click()"); page.wait_for_timeout(900)
    page.evaluate("() => shpcWidget.done()"); page.wait_for_timeout(500); got = page.evaluate(R)
    if got != was: return 'Reset layout gave ' + str([x for x in got if x not in was][:3]) + ', not the start: ' + str([x for x in was if x not in got][:3])
    return page.evaluate(BAR)


@guard('ipad iphone iphone-landscape ipad-portrait duo duo-up duo-out desktop desktop-big')
def dashboard_banner_is_full_and_fades_on_every_size(page):
    """Ethan 2026-12-29: "I like the faded full banner header", on every size and orientation; how the picture lies in it: every_banner_picture_fills_the_header.
    The banner runs from edge to edge at the top, fades out at the app tiles, and only dots mark the other announcements."""
    _dash(page)
    return page.evaluate("""() => { const h = document.querySelector('.hfeat'), on = h.querySelector('.fs.on'), R = e => e.getBoundingClientRect(); if (!on || !on.querySelector('img')) return 'no banner picture';
      const p = R(on), b = R(h), t = R(document.querySelector('.cards')).top, x = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--shpn-rx')) || 0;
      if (p.left > x + 1 || p.right < innerWidth - 1 || p.top > 1) return 'the banner covers ' + Math.round(p.left) + ' to ' + Math.round(p.right) + ' from ' + Math.round(p.top) + ', not the whole top';
      const uw = innerWidth >= 3000 && innerWidth >= 2 * innerHeight; if (b.bottom < t + (uw ? -2 : 30)) return 'the banner stops at the tiles instead of fading under them'; const a = getComputedStyle(h, '::after'); if (a.display === 'none' || !/gradient/.test(a.backgroundImage)) return 'the banner has no fade';
      for (const d of h.querySelectorAll('.fdots button')) if (getComputedStyle(d, '::before').content !== 'none' || getComputedStyle(d, '::after').content !== 'none') return 'the announcements are listed in the banner';
      const f = h.querySelector('.fdots'); if (f.offsetWidth && (R(f).bottom > t + 12 || R(f).width > 320)) return 'the dots are not in their row above the tiles'; return null; }""")


@guard('desktop-big')
def dashboard_uses_the_width_of_a_monitor(page):
    """2026-12-29: on wide monitors the Dashboard stood in a 1560 px block with black on both sides. The tiles and widgets together cover at
    least 85% of the room beside the side bar at every width from 1920 to 5120, and nothing runs off the side."""
    for w, h in ((1920, 1080), (2560, 1440), (3840, 1080), (5120, 1440)):
        page.set_viewport_size({'width': w, 'height': h}); _dash(page)
        bad = page.evaluate("""() => { const R = [...document.querySelectorAll('main .card, .more .wg')].filter(e => e.offsetWidth).map(e => e.getBoundingClientRect()), l = Math.min(...R.map(r => r.left)), r = Math.max(...R.map(r => r.right));
          const x = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--shpn-rx')) || 0; if (r > innerWidth + 1) return 'it runs off the side'; return (r - l) < (innerWidth - x) * .85 ? 'the page uses ' + Math.round(r - l) + ' of ' + Math.round(innerWidth - x) + ' px' : null; }""")
        if bad: return f'{w} x {h}: {bad}'
    return None


@guard('desktop')
def dashboard_shows_columns_of_widgets_on_a_computer(page):
    """2026-12-29 (Ethan: "On desktop, I would like to have more columns of widgets on the dashboard"): with a mouse, the widgets stand in three
    columns from 1280 wide and in four on a monitor when the Forum is there, on one screen with the banner and the app tiles; a widget keeps
    about its size, nothing covers anything and the calls' buttons stay in their row. An iPad keeps its two columns."""
    for w, h, n in ((1280, 720, 3), (1440, 900, 3), (1728, 1000, 3), (1920, 1080, 4), (2560, 1080, 4), (2560, 1440, 4)):
        page.set_viewport_size({'width': w, 'height': h}); _dash(page)
        bad = page.evaluate("""n => { const V = e => e.offsetWidth, q = s => [...document.querySelectorAll(s)].filter(V).map(e => [e.dataset.k, e.getBoundingClientRect()]), T = q('main .card'), G = q('.more .wg'), fo = G.some(g => g[0] === 'forum'), top = Math.min(...G.map(g => g[1].top));
          if (!document.documentElement.classList.contains('shpn-desk')) return 'the desktop side bar is not there';
          const want = n === 4 && !fo ? 3 : n, c = new Set(G.filter(g => g[1].top < top + 400).map(g => Math.round(g[1].left))).size; if (c !== want) return c + ' columns of widgets, not ' + want;
          const A = T.concat(G);
          for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) { const a = A[i][1], b = A[j][1]; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) return A[i][0] + ' covers ' + A[j][0]; }
          const cal = G.find(g => g[0] === 'cal')[1]; if (innerHeight >= 900 && cal.bottom > innerHeight) return 'the calendar ends at ' + Math.round(cal.bottom) + ' of ' + innerHeight; if (cal.height > 520) return 'the calendar is ' + Math.round(cal.height) + ' high';
          const C = document.getElementById('secCalls').getBoundingClientRect(); for (const b of document.querySelectorAll('#secCalls .cbs > *')) { const r = b.getBoundingClientRect(); if (r.right > C.right - 6 || r.bottom > C.bottom - 6) return 'a call button leaves Who to call'; }
          for (const b of document.querySelectorAll('#secCalls .ct b')) if (b.scrollWidth > b.clientWidth + 1) return b.textContent + ' is cut'; return null; }""", n)
        if bad: return f'{w} x {h}: {bad}'
    return None


@guard('iphone iphone-landscape duo duo-up duo-out')
def calendar_buttons_and_bars_take_a_finger(page):
    """2026-12-29: the Calendar's event bars were 13 to 16 px high, and on the opened Duo sideways the back arrow sat on Close. Bars are 19 px or
    more with 12 px words, and the arrows, Today, + and Close are 44 px and never touch."""
    _dash(page, '&pg=cal')
    return page.evaluate("""() => { const W = document.querySelector('.wov'); if (!W) return 'the Calendar did not open'; const bars = [...W.querySelectorAll('.bar')].filter(b => b.offsetWidth); if (!bars.length) return 'no event bars';
      const v = W.querySelector('.calv'); v.style.maxHeight = '200px'; v.dispatchEvent(new Event('scroll')); const bg = getComputedStyle(v).backgroundColor, pd = parseFloat(getComputedStyle(v).paddingLeft); v.style.maxHeight = ''; v.dispatchEvent(new Event('scroll')); if (bg === 'rgb(0, 0, 0)' || pd > 2) return 'a month taller than its room turns into a black box';
      const s = bars.find(b => b.offsetHeight < 19 || parseFloat(getComputedStyle(b).fontSize) < 12); if (s) return 'an event bar is ' + s.offsetHeight + ' px high with ' + getComputedStyle(s).fontSize + ' words';
      const K = [...W.querySelectorAll('.cnav, .tdy, .cadd, .x')].filter(b => b.offsetWidth).map(b => [b.getAttribute('aria-label') || b.textContent.trim() || b.className, b.getBoundingClientRect()]);
      for (const [n, r] of K) if (r.height < 43.5 || r.width < 43.5) return n + ' is ' + Math.round(r.width) + ' x ' + Math.round(r.height);
      for (let i = 0; i < K.length; i++) for (let j = i + 1; j < K.length; j++) { const a = K[i][1], b = K[j][1]; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) return K[i][0] + ' sits on ' + K[j][0]; } return null; }""")


@guard('duo-out iphone')
def contacts_title_is_clear_of_its_buttons(page):
    """2026-12-29: on the closed Duo (84 px of the screen is the clock column) Save all covered the Contacts title. Also with the largest text size."""
    for fs in ('', '23px', '28px'):
        _dash(page, '&pg=calls'); page.viewport_size['width'] == 461 and page.add_style_tag(content='.mc-pn { right: 96px !important; }')   # (contacts.css reads the clock column's 84 px itself, which WebKit here says is 0)
        page.evaluate("f => { document.documentElement.style.fontSize = f; }", fs); page.wait_for_timeout(400)
        bad = page.evaluate("""() => { const h = document.querySelector('.mc-top h2'), g = document.createRange(); g.selectNodeContents(h.firstChild); const r = g.getBoundingClientRect();
          for (const b of document.querySelectorAll('.mc-top > :not(h2)')) { const q = b.getBoundingClientRect(); if (q.width && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top) return (b.getAttribute('aria-label') || b.textContent.trim()) + ' covers the title'; } return null; }""")
        if bad: return f'text size {fs or "normal"}: {bad}'
    return None


@guard('iphone ipad-portrait')
def dashboard_text_follows_the_text_size(page):
    """2026-12-29: the iPhone's own Text Size changed nothing on the Dashboard, Contacts and Calendar. Their reading text is in rem and grows with it,
    no Dashboard tile name and no contact button is cut, and at the normal size every size is as drawn."""
    _dash(page, '&pg=calls'); f = "() => parseFloat(getComputedStyle(document.querySelector('.mc-d p')).fontSize)"
    a = page.evaluate(f); page.evaluate("() => { document.documentElement.style.fontSize = '28px'; }"); page.wait_for_timeout(500); b = page.evaluate(f)
    if b < a * 1.4: return f'contact text stays {a} px (at the large size: {b})'
    return page.evaluate("""() => { for (const e of document.querySelectorAll('main .card .nm, .mc-b span')) if (e.offsetWidth && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') return '"' + e.textContent + '" is cut'; return null; }""")


@guard('iphone ipad')
def tools_over_an_app_follow_its_look(page):
    """2026-12-29: a Tool opened over an app was always dark. With lt=1 in the frame's address it is light, without it dark, whatever the setting."""
    for q, want in (('&lt=1', True), ('', False)):
        _dash(page, '&embed=cal&gy=600' + q, 2500)
        if page.evaluate("() => document.documentElement.classList.contains('lt')") != want: return 'the Tool is ' + ('dark over a light app' if want else 'light over a dark app')
    # (fix round) the kept frame too: over a light page, then a change of look with it closed, then one from Settings while it is open. The
    # frame's color-scheme is the page's inside, or the browser paints an opaque sheet over the app
    page.goto('about:blank'); page.goto(sweep.BASE + 'index.html?pick&art'); page.evaluate("() => localStorage.setItem('shpc_theme', 'light')"); pitch(page, 'home', 4500)
    st = "() => { const f = document.querySelector('.shpn-emb'), d = f.contentDocument.documentElement; return [document.documentElement.classList.contains('lt'), d.classList.contains('lt'), /light/.test(getComputedStyle(f).colorScheme), /light/.test(getComputedStyle(d).colorScheme)]; }"
    def look(v): page.evaluate("v => { localStorage.setItem('shpc_theme', v); dispatchEvent(new StorageEvent('storage', { key: 'shpc_theme', newValue: v })); }", v)
    bad = None; page.evaluate("() => SHPNav.desk.emb('cal')"); page.wait_for_timeout(4500); r = page.evaluate(st)
    if r != [True] * 4: bad = 'opened over a light Fast Pitch: [app, Tool, frame, frame page] light = ' + str(r)
    if not bad:
        page.evaluate("() => SHPNav.desk.embClose()"); page.wait_for_timeout(900); look('dark'); page.wait_for_timeout(600); page.evaluate("() => SHPNav.desk.emb('calls')"); page.wait_for_timeout(1500); r = page.evaluate(st)
        if r != [False] * 4: bad = 'the kept frame after a change to dark: ' + str(r)
    if not bad:
        page.evaluate("() => SHPNav.desk.embClose()"); page.wait_for_timeout(900); page.evaluate("() => SHPNav.desk.emb('settings')"); page.wait_for_timeout(1500)
        for v, t in (('light', True), ('dark', False)):
            page.evaluate("v => document.querySelector('.shpn-emb').contentWindow.shpcTheme(v)", v)
            for _ in range(8):   # (a busy test machine passes the word on slowly)
                page.wait_for_timeout(500); r = page.evaluate(st)
                if r == [t] * 4: break
            if r != [t] * 4: bad = v + ' chosen in Settings over the app: ' + str(r); break
    page.evaluate("() => localStorage.removeItem('shpc_theme')")
    return bad


@guard('ipad-portrait duo-up')
def pitch_upright_section_menu_is_a_whole_footer_pill(page):
    """2026-12-29: upright iPads and the open Duo had the section menu as a thin rail with 6 to 8 px names beside the page. It is a footer pill
    now: one row, every section on screen, names of 11 px or more, 44 px to tap, clear of All Products, Bird's-eye view, the next-section
    arrow, the side bar and the menu button, with the side bar shown and hidden."""
    for rail in ('on', 'off'):
        for where in ('ocp', 'hub', 'therm', 'compat', 'monitoring'):
            page.evaluate("r => localStorage.setItem('shpc_rail', r)", rail); page.goto('about:blank'); pitch(page, where, 6000)
            m = page.evaluate("""() => { const R = e => e.getBoundingClientRect(), n = document.querySelector('#barRight'), P = R(n), W = innerWidth, H = innerHeight, k = P.width / n.offsetWidth;
              if (P.width < P.height * 3) return 'the section menu is not a lying pill (' + Math.round(P.width) + ' x ' + Math.round(P.height) + ')'; if (P.top < H * .8 || P.bottom > H) return 'the menu is not in the footer';
              const b = [...n.querySelectorAll('.bbtn')].filter(e => e.offsetWidth), y = R(b[0]).top; if (b.length < 4) return 'only ' + b.length + ' sections';
              for (const e of b) { const q = R(e), s = e.querySelector('span'), t = R(s), nm = s.textContent, f = parseFloat(getComputedStyle(s).fontSize) * k; if (Math.abs(q.top - y) > 1) return nm + ' is on another row';
                if (q.left < P.left - .5 || q.right > P.right + .5) return nm + ' is cut off by the pill'; if (f < 10.95) return nm + ' is ' + f.toFixed(1) + ' px'; if (t.left < q.left - 1.5 || t.right > q.right + 1.5) return nm + ' does not fit its button';
                if (q.width < 43.5 || q.height < 43.5) return nm + ' is ' + Math.round(q.width) + ' x ' + Math.round(q.height) + ' to tap'; }
              const vis = e => e && e.offsetWidth && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > .05;
              for (const [q, nm] of [['#prodBtn', 'All Products'], ['#fpTools.on button', 'Bird\u2019s-eye view'], ['.page.on .nxa', 'the arrow'], ['#barlogo', 'the wordmark'], ['body > .shpn-rmn', 'the menu button'], ['.shpn-rail', 'the side bar']])
                for (const e of document.querySelectorAll(q)) { if (!vis(e)) continue; const a = R(e); if (a.right < 1 || a.left > W || a.top > H || a.bottom < 1) continue; if (a.left < P.right - 1 && a.right > P.left + 1 && a.top < P.bottom - 1 && a.bottom > P.top + 1) return nm + ' stands on the menu'; }
              return null; }""")
            if m: page.evaluate("() => localStorage.removeItem('shpc_rail')"); return f'{where}, side bar {rail}: {m}'
    page.evaluate("() => localStorage.removeItem('shpc_rail')")


@guard('ipad-portrait duo-up')
def pitch_footer_section_menu_answers_a_sliding_finger(page):
    """2026-12-29: the footer pill keeps the rail's finger slide (sideways): it runs through the sections and lands where the finger lets go;
    turned sideways the menu is the left rail again, on the same section, and back."""
    pitch(page, 'ocp', 6000)
    page.evaluate("""async () => { const n = document.querySelector('#barRight'), b = [...n.querySelectorAll('.bbtn')], c = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, p = c(b[0]), q = c(b[4]);
      const ev = (t, x) => { const o = { identifier: 1, target: b[0], clientX: x, clientY: p[1], pageX: x, pageY: p[1] }, up = t === 'end'; b[0].dispatchEvent(new PointerEvent('pointer' + ({ start: 'down', move: 'move', end: 'up' })[t], { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: p[1] }));
        const T = new Event('touch' + t, { bubbles: true, cancelable: true }); T.touches = T.targetTouches = up ? [] : [o]; T.changedTouches = [o]; b[0].dispatchEvent(T); };
      ev('start', p[0]); for (let i = 1; i <= 24; i++) { ev('move', p[0] + (q[0] - p[0]) * i / 24); await new Promise(r => setTimeout(r, 25)); } ev('end', q[0]); }"""); page.wait_for_timeout(2500)
    on = "() => { const n = document.querySelector('#barRight'), r = n.getBoundingClientRect(); return [[...n.querySelectorAll('.bbtn')].findIndex(b => b.classList.contains('on')), r.width > r.height, document.querySelector('#ocScroll').scrollTop]; }"
    a = page.evaluate(on)
    if a[0] != 4 or a[2] < 500 or not a[1]: return 'the finger let go on section 5, the menu shows section %d (lying down: %s)' % (a[0] + 1, a[1])
    vp = page.viewport_size; page.set_viewport_size({'width': vp['height'], 'height': vp['width']}); page.wait_for_timeout(2500); b = page.evaluate(on)
    if b[1] or b[0] != 4: return 'turned sideways: section %d, lying down %s' % (b[0] + 1, b[1])
    page.set_viewport_size(vp); page.wait_for_timeout(2500); c = page.evaluate(on)
    if not c[1] or c[0] != 4: return 'turned back: section %d, lying down %s' % (c[0] + 1, c[1])


@guard('duo duo-up iphone iphone-landscape duo-out')
def pitch_home_and_outdoor_camera_text_is_11_px(page):
    """2026-12-29: on the Duo and iPhones held sideways the home tiles' names were 6 to 8 px, the Outdoor Camera's switches 8, the section
    rail's names 6. On the home tiles and the Outdoor Camera's Overview and Highlights, no text under 11 px on the glass, and the section
    menu, the two switches and the enlarge button take a 44 px finger."""
    for size in (None, {'width': 678, 'height': 461}) if page.viewport_size['width'] == 461 else (None,):
        if size: page.set_viewport_size(size)
        for where in ('home', 'ocp', 'ocp/feat'):
            page.goto('about:blank'); pitch(page, where, 5500)
            m = page.evaluate("""() => { const W = innerWidth, H = innerHeight, zoom = e => { let z = 1; for (let a = e; a && a.nodeType === 1; a = a.parentElement) { const c = getComputedStyle(a); if (c.scale !== 'none') z *= parseFloat(c.scale); if (c.transform !== 'none') { const t = new DOMMatrix(c.transform); z *= Math.hypot(t.a, t.b); } } return z; };
              const see = e => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.right < 1 || r.left > W - 1 || r.bottom < 1 || r.top > H - 1) return 0; for (let a = e; a; a = a.parentElement) { const c = getComputedStyle(a); if (+c.opacity < .05 || c.visibility === 'hidden') return 0; } return r; };
              const w = document.createTreeWalker(document.querySelector('#stage'), 4); let n; while (n = w.nextNode()) { const t = n.textContent.trim(), e = n.parentElement; if (!t || e.closest('svg,.pt-out') || !see(e)) continue; const f0 = parseFloat(getComputedStyle(e).fontSize); if (!f0) continue; const f = f0 * zoom(e); if (f < 10.9) return '"' + t.slice(0, 24) + '" is ' + f.toFixed(1) + ' px'; }
              for (const e of document.querySelectorAll('#barRight .bbtn, #ocHeroHot .htog button, #ocmPhone .hlz')) { const r = see(e); if (!r) continue; const z = zoom(e), a = getComputedStyle(e, '::after'), on = a.content !== 'none' && a.position === 'absolute', h = Math.max(r.height, on ? parseFloat(a.height) * z || 0 : 0), x = Math.max(r.width, on ? parseFloat(a.width) * z || 0 : 0);
                if (h < 43 || x < 40) return (e.textContent.trim() || e.ariaLabel) + ' is ' + Math.round(x) + ' x ' + Math.round(h) + ' to tap'; } return null; }""")
            if m: return where + (' (closed Duo sideways)' if size else '') + ': ' + m


@guard('duo')
def pitch_sideways_duo_section_rail_is_readable(page):
    """2026-12-29: the open Duo on its side: all nine sections in the left rail with names of 11 px, 44 px rows, on screen, Bird's-eye view under it."""
    pitch(page, 'ocp', 6000)
    return page.evaluate("""() => { const n = document.querySelector('#barRight'), P = n.getBoundingClientRect(), k = P.width / n.offsetWidth, b = [...n.querySelectorAll('.bbtn')], f = document.querySelector('#fpTools button').getBoundingClientRect(); if (P.height < P.width) return 'not a rail'; if (P.top < 0 || f.bottom > innerHeight - 4) return 'the rail or the button under it leaves the screen'; if (f.top < P.bottom) return 'Bird\u2019s-eye view is on the rail';
      for (const e of b) { const s = e.querySelector('span'), r = e.getBoundingClientRect(), t = s.getBoundingClientRect(), z = parseFloat(getComputedStyle(s).fontSize) * k; if (z < 10.95) return s.textContent + ' is ' + z.toFixed(1) + ' px'; if (r.height < 43.5) return s.textContent + ' is ' + r.height.toFixed(0) + ' px tall'; if (t.left < P.left || t.right > P.right || r.bottom > P.bottom + 1 || r.top < P.top - 1) return s.textContent + ' leaves the rail'; } return null; }""")


@guard('iphone-landscape duo-out')
def pitch_home_tiles_are_not_skinny_sideways(page):
    """2026-12-29: phones held sideways: no home tile narrower than 3/4 of its height, each name inside its tile, every tile on screen."""
    if page.viewport_size['width'] == 461: page.set_viewport_size({'width': 678, 'height': 461})
    pitch(page, 'home', 6000)
    return page.evaluate("""() => { const T = [...document.querySelectorAll('#allTiles .ht[data-k]')].filter(t => t.offsetWidth); if (T.length < 20) return 'only ' + T.length + ' tiles'; for (const t of T) { const r = t.getBoundingClientRect(), k = t.dataset.k; if (r.width / r.height < (/^(dbcp|icp|keypad|app)$/.test(k) ? .6 : .75)) return k + ' is ' + Math.round(r.width) + ' x ' + Math.round(r.height); if (r.right > innerWidth || r.bottom > innerHeight || r.top < 0) return k + ' leaves the screen';
      const n = [...t.querySelectorAll('.cl,.ppcl')].filter(e => e.offsetHeight); if (k !== 'shp2' && !n.length && !t.querySelector('.tl-lb')) return k + ' has no name'; for (const e of n) { const q = e.getBoundingClientRect(); if (e.scrollWidth > e.clientWidth + 1 || q.bottom > r.bottom + .5) return 'the name of ' + k + ' leaves its tile'; } } return null; }""")


@guard('desktop')
def pitch_home_and_outdoor_camera_use_a_monitor(page):
    """2026-12-29: on an ultra-wide monitor Fast Pitch's home stood as a 4:3 island in the middle, and the Outdoor Camera's pictures ended in a
    straight line at the island's edge. The tiles reach across the room beside the side bar in fewer rows, and the Outdoor Camera's page
    reaches the edge."""
    for w, h, rows in ((3840, 1080, 2), (5120, 1440, 2), (2560, 1440, 9)):
        page.set_viewport_size({'width': w, 'height': h}); page.goto('about:blank'); pitch(page, 'home', 5000)
        m = page.evaluate("""rows => { const T = [...document.querySelectorAll('#allTiles .ht[data-k]')].map(t => t.getBoundingClientRect()), l = Math.min(...T.map(r => r.left)), r = Math.max(...T.map(r => r.right)), n = new Set(T.map(r => Math.round(r.top))).size;
          if (r < innerWidth - 90 || l > 400) return 'the tiles span ' + Math.round(l) + ' to ' + Math.round(r) + ' of ' + innerWidth; if (rows < 9 && n !== rows) return n + ' rows'; if (T.some(r => r.bottom > innerHeight)) return 'a tile leaves the screen'; return null; }""", rows)
        if m: return f'{w} x {h}: {m}'
        page.goto('about:blank'); pitch(page, 'ocp/feat', 5000)
        m = page.evaluate("() => { const p = document.querySelector('#ocScroll').getBoundingClientRect(), b = document.querySelector('#barRight').getBoundingClientRect(), l = document.querySelector('#ocmList').getBoundingClientRect(); return p.right < innerWidth - 24 ? 'the Outdoor Camera ends at ' + Math.round(p.right) + ' of ' + innerWidth : b.right > l.left ? 'the section menu is on the list' : null; }")
        if m: return f'{w} x {h}: {m}'


@guard('ipad ipad-portrait iphone')
def pitch_light_look_is_whole_or_not_there(page):
    """2026-12-29: Fast Pitch follows Settings > Appearance on its home and the Outdoor Camera, the pages whose light look is ready. There the
    page is light before anything is drawn and every word reads (4.5:1, the resting section menu too); every other page and the 3D Home stay
    dark from edge to edge, never half and half. Dark stays the default."""
    read = """() => { const P = s => { const m = s.match(/[\\d.]+/g).map(Number); return [m[0], m[1], m[2], m[3] === undefined ? 1 : m[3]]; }, mix = (a, z) => [0, 1, 2].map(i => a[i] * a[3] + z[i] * (1 - a[3])).concat(1),
      L = k => { const f = k.slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; }, bad = [];
      for (const b of document.querySelectorAll('#barRight.pnav .bbtn, #hmode button, #prodBtn, #allTiles .ht[data-k] .cl, .otab.in h1, .otab.in p')) for (const e of [b, ...b.querySelectorAll('*')]) {
        if (![...e.childNodes].some(t => t.nodeType === 3 && t.data.trim()) || e.closest('svg')) continue;
        const r = e.getBoundingClientRect(); if (r.width < 4 || r.right < 1 || r.left > innerWidth || r.top > innerHeight || r.bottom < 1) continue;
        let o = 1, st = [], solid = 0; for (let a = e; a; a = a.parentElement) { const c = getComputedStyle(a); if (c.visibility === 'hidden') o = 0; o *= +c.opacity; if (!solid) { const g = c.backgroundImage.match(/rgba?\\([^)]*\\)/), k = P(g ? g[0] : c.backgroundColor); if (k[3]) st.push(k); solid = k[3] === 1; } }
        if (o < .1) continue; let z = [246, 246, 248, 1]; for (const k of st.reverse()) z = mix(k, z); const f = P(getComputedStyle(e).color); f[3] *= o; const a = L(mix(f, z)), y = L(z), q = (Math.max(a, y) + .05) / (Math.min(a, y) + .05);
        if (q < 4.5) bad.push(e.textContent.trim().slice(0, 20) + ' ' + q.toFixed(1)); }
      return bad.length ? 'hard to read: ' + bad.slice(0, 4).join(', ') : null; }"""
    page.add_init_script("""new MutationObserver((_, o) => { if (document.body) { window.__first = document.documentElement.classList.contains('lt'); o.disconnect(); } }).observe(document, { childList: true, subtree: true })""")
    lum = "() => { const m = getComputedStyle(document.documentElement).colorScheme, q = document.documentElement.classList.contains('lt'); return [q, /light/.test(m), window.__first]; }"
    pitch(page, 'home', 3500); page.evaluate("localStorage.removeItem('shpc_theme')"); page.goto('about:blank'); pitch(page, 'home', 3500)
    if page.evaluate(lum)[0]: return 'light although nobody chose it'
    page.evaluate("localStorage.setItem('shpc_theme', 'light')")
    for p in ('home', 'ocp'):
        page.goto('about:blank'); pitch(page, p, 5000); m = page.evaluate(lum)
        if not m[0]: return f'{p}: dark although Light is chosen'
        if not m[1]: return f'{p}: the light look has the dark colour scheme'
        if not m[2]: return f'{p}: dark first, then light'
        m = page.evaluate(read)
        if m: return f'{p}: {m}'
    # (a page that opens on a photo that fills the screen keeps its light class, nothing blinks, and stands under html.ltph: white words on the photo)
    for p, want in (('therm', False), ('home', True), ('hub', False), ('ocp', True)):
        page.evaluate("p => go(p)", p)
        try: page.wait_for_function("([p, w]) => (document.querySelector('.page.on') || {}).id === 'p-' + p && (document.documentElement.classList.contains('lt') && !document.documentElement.classList.contains('ltph')) === w", arg=[p, want], timeout=15000)   # (the look turns as the page change plays; leaving the hub's 3D that takes seconds on a busy computer)
        except Exception: return f"{p} is {'dark' if want else 'light'}"


@guard('ipad')
def light_is_right_from_the_first_moment(page):
    """2026-12-30 (Ethan: "as if it takes a second delay after I get there to apply the changes"): in Light the floor shadows came up to
    seconds after the products, Fast Pitch opened on black, Fast Recruit's header stood white for up to 0.7 s on a page that opened, the words
    on a photo page faded over 0.8 s, the Dashboard banner's words started tiny. Read on every frame, from the first one."""
    pitch(page, 'home', 1500); page.evaluate("localStorage.setItem('shpc_theme', 'light')")
    page.add_init_script("""(() => { const B = window.__bad = {}; let D; const q = s => (getComputedStyle(s).color.match(/[\\d.]+/g) || []).map(Number), n = {}; let ph = 0;
      const hit = (k, on, max) => { if (!on) { n[k] = 0; return; } n[k] = n[k] || performance.now(); const t = performance.now() - n[k]; if (t >= max) B[k] = Math.round(Math.max(B[k] || 0, t)); };
      const f = () => { requestAnimationFrame(f); D = document.documentElement; if (!document.body) return; window.__frames = (window.__frames || 0) + 1; const see = e => e.checkVisibility && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
        if (document.querySelector('#stage') && D.classList.contains('lt') && !D.classList.contains('ltph')) hit('Fast Pitch is black before it starts', /^rgb\\(0, 0, 0/.test(getComputedStyle(document.body).backgroundColor) && !D.classList.contains('booted'), 0);
        hit('products without their floor shadow', document.readyState && [...document.querySelectorAll('#allTiles .ht[data-k]:not([data-k=ocp]),#sec-products .frpt:not([data-pk=ocp])')].some(t => { const i = [...t.children].find(e => e.tagName === 'IMG' && e.offsetWidth); return i && i.complete && i.naturalWidth && !/ld[fi]/.test(i.className) && see(i) && !t.querySelector(':scope > .shp-fl'); }), 250);
        const L = [...document.querySelectorAll('.layer.lt.rv-now:not(.fr-prep) [data-name="Header"] .hot')].filter(see); hit("Fast Recruit: the header's words come in white, or fade, on a light page", L.some(e => { const c = q(e); return Math.min(c[0], c[1], c[2]) > 60 || /[1-9]/.test(getComputedStyle(e).transitionDuration); }), 0);
        const w = D.classList.contains('ltph') && !D.classList.contains('ltfade'); ph = w ? ph + 1 : 0; const s = document.querySelector('#tourBack button:not(.on) span'); if (s && see(s)) hit('dark words on a photo page', ph > 2 && (q(s)[0] < 200 || ph < 5 && /[1-9]/.test(getComputedStyle(s).transitionDuration)), 0);
        const h = [...document.querySelectorAll('.hfeat .fs.on .fw')].filter(see); hit('banner words not measured yet', h.some(e => !e.getAttribute('style') && +getComputedStyle(e).opacity > .05), 0); }; f(); })()""")
    out = []
    def bad(where):
        m, n = page.evaluate("() => [__bad, window.__frames || 0]"); out.extend([f'{where}: only {n} frames read'] if n < 20 else []); out.extend(f'{where}: {k} ({v} ms)' for k, v in m.items())
    page.route('**/nav/shpnav.js*', lambda r: (__import__('time').sleep(1.2), r.continue_()))   # (a slower connection: the page is on screen before its last scripts are in)
    page.goto('about:blank'); pitch(page, 'home', 3500); page.evaluate("() => go('hub')"); page.wait_for_timeout(2200); page.evaluate("() => go('home')"); page.wait_for_timeout(1600); bad('Fast Pitch')
    page.goto('about:blank'); page.goto(sweep.BASE + 'recruit/index.html?art#growth'); page.wait_for_timeout(3500); page.evaluate("() => { location.hash = '#products'; }"); page.wait_for_timeout(3800); bad('Fast Recruit')
    page.goto('about:blank'); page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(2500); bad('Dashboard')
    page.unroute('**/nav/shpnav.js*'); page.route('**/nav/shpnav.js*', lambda r: r.abort()); page.goto('about:blank'); pitch(page, 'home', 3500)   # (that file comes in after the first picture: nothing the light look needs at once may wait for it)
    if page.evaluate("() => document.querySelectorAll('#allTiles .ht[data-k] > .shp-fl').length") < 15: out.append('Fast Pitch: the floor shadows wait for a file that comes in late')
    return '; '.join(out) or None


# ---- screen sizes and the light look (pilot, Dec 29 2026): Fast Recruit's Products, US salaries by age and the frame around them ----

FRS_JS = """window.frs = { R: e => e.getBoundingClientRect(),
  see: e => { if (!e || (e.checkVisibility && !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }))) return false; const r = frs.R(e); return r.width > 1 && r.height > 1 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight; },
  px: e => { const r = document.createRange(); r.selectNodeContents(e); const h = e.offsetHeight || 0, k = h ? frs.R(e).height / h : 1; return parseFloat(getComputedStyle(e).fontSize) * k; },
  lum: c => { const m = (c.match(/[\\d.]+/g) || []).map(Number); return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255; } };"""


def frs_open(page, sec, look='dark', wait=2500):
    page.goto(sweep.BASE + 'recruit/icon.png')   # (off the app first: leaving it saves the place it would open on again)
    page.evaluate("l => { sessionStorage.clear(); localStorage.setItem('shpc_theme', l); localStorage.setItem('shpc_rail', 'on'); localStorage.setItem('fr_a2hs', 'never'); }", look)
    page.goto(sweep.BASE + 'recruit/index.html?art' + sec, timeout=60000)
    page.evaluate("async () => { await FR.whenIdle(); }"); page.wait_for_timeout(wait); page.evaluate(FRS_JS)


@guard('ipad-portrait duo-up duo')
def recruit_pilot_sections_read_on_medium_screens(page):
    """2026-12-29: on an iPad held upright and the opened Duo, Products had names of 5 to 9 px and US salaries by age bars 4 to 7 px high
    with 6 px labels. Every word in both sections and the page names on top is 11 px or more, and nothing runs off the screen."""
    for sec, sid in (('#products', 'sec-products'), ('#us-salaries-by-age', 'sec-us-annual-salaries')):
        frs_open(page, sec)
        msg = page.evaluate("""sid => { const out = []; const it = [...document.querySelectorAll('#' + sid + ' .pcont *, .board [data-name="Header"] .hot, .board .pgflow .pgf-t')];
          for (const e of it) { if (![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) || !frs.see(e)) continue; const px = frs.px(e), r = frs.R(e);
            if (px < 10.75) return '"' + e.textContent.trim().slice(0, 24) + '" is ' + px.toFixed(1) + ' px in ' + sid;
            if (r.right > innerWidth + 1 && !e.matches('.hot')) return '"' + e.textContent.trim().slice(0, 24) + '" runs off the right edge in ' + sid; }
          return null; }""", sid)
        if msg: return msg
    return page.evaluate("""() => { const c = document.querySelector('[data-name="Income chart"]'); if (!c) return 'the salaries chart is not there';
      const b = c.querySelector('button[aria-label="Age 58"]') || [...c.querySelectorAll(':scope > button')][40], s = Math.max(...[...b.querySelectorAll('span')].map(x => frs.R(x).height)), w = Math.max(...[...b.querySelectorAll('span')].map(x => frs.R(x).width));
      return s < 80 ? 'the tallest salary bar is only ' + Math.round(s) + ' px high' : w < 3 ? 'the salary bars are only ' + w.toFixed(1) + ' px wide' : null; }""")


@guard('iphone ipad-portrait duo')
def recruit_salary_bars_keep_their_scale_after_a_tap(page):
    """2026-12-31: a tap on an age in US salaries by age redrew the chart's card, which dropped the bars' stretch: on iPhones and upright
    iPads the bars grew past the $1M line and over the page's heading. The tallest bar ($930k) stays at its place under $1M."""
    js = """() => { const c = [...document.querySelectorAll('#sec-us-annual-salaries [data-name="Income chart"]')].pop(), b = c.querySelector(':scope > button');
      return Math.max(...[...c.querySelectorAll(':scope > button > span')].map(e => frs.R(e).height)) / frs.R(b).height; }"""
    frs_open(page, '#us-salaries-by-age'); a = page.evaluate(js)
    lit = """() => [...document.querySelectorAll('#sec-us-annual-salaries [data-name="Income chart"] > button')].map(b => b.innerHTML).join()"""; was = page.evaluate(lit)
    x, y = page.evaluate("""() => { const r = frs.R(document.querySelectorAll('#sec-us-annual-salaries [data-name="Income chart"] > button')[30]); return [r.x + r.width / 2, r.bottom - 12]; }""")
    page.touchscreen.tap(x, y); page.wait_for_timeout(900)
    if page.evaluate(lit) == was: return 'a tap on an age in the salaries chart did nothing'
    b = page.evaluate(js)
    for when, v in (('on opening', a), ('after a tap on an age', b)):
        if not .9 < v < .97: return f'the tallest salary bar is {v * 100:.0f}% of the chart {when} (94% is right)'


@guard('ipad-portrait duo-up duo iphone-landscape')
def recruit_frame_buttons_take_a_finger_on_small_and_medium(page):
    """2026-12-29: the section dots took 16x14 taps, Home's page names 18 px tall ones, and on the upright opened Duo the star was 28x22. A
    tap 20 px from the middle of the last dot and of a Home name still lands on it (their drawn size stays), and the star is drawn 28 or more."""
    hit = """([q, n]) => { const L = [...document.querySelectorAll(q)].filter(frs.see), e = n < 0 ? L[L.length - 1] : L[0]; if (!e) return null; const r = frs.R(e), x = r.left + Math.min(r.width / 2, 12), y = r.top + r.height / 2;
      const to = n < 0 ? 20 : -20, h = document.elementFromPoint(x, y + to); return h && (h === e || e.contains(h) || h.closest(q) === e) ? '' : e.textContent.trim().slice(0, 20) || e.getAttribute('aria-label') || q; }"""
    frs_open(page, '#products')
    m = page.evaluate(hit, ['.board nav a[href^="#sec-"]', -1])   # (above the first dot is the button that opens the names)
    if m is None: return 'no section dots'
    if m: return f'a tap 20 px below the middle of the section dot "{m}" misses it'
    if page.evaluate("() => document.documentElement.classList.contains('med')") or page.evaluate("() => Math.min(innerWidth, innerHeight) >= 600"):
        s = page.evaluate("() => { const e = [...document.querySelectorAll('.board .favw .fstar')].filter(frs.see)[0]; if (!e) return 'no star'; const r = frs.R(e); if (r.width < 28 || r.height < 28) return 'the star is drawn ' + Math.round(r.width) + 'x' + Math.round(r.height); return null; }")
        if s: return s
    frs_open(page, '#home-page')
    m = page.evaluate(hit, ['.board [data-name="Landing menu"] .hot', 0])
    return 'no Home page names' if m is None else f'a tap 20 px above the Home name "{m}" misses it' if m else None


@guard('duo-out')
def recruit_closed_duo_guide_close_clear_of_the_clock(page):
    """2026-12-29: on the closed Duo the Recruiting Guide's Close sat under the phone's clock column (x 390 to 446)."""
    duo_out(page, 'recruit/index.html?art#products'); page.tap('#phdr .ph-p'); page.wait_for_timeout(2000)
    return page.evaluate("""() => { const c = [...document.querySelectorAll('.pguide button')].filter(b => /close/i.test(b.getAttribute('aria-label') || '') && b.offsetWidth)[0]; if (!c) return "the guide's Close did not show";
      const r = c.getBoundingClientRect(); return r.right > 388 && r.top < 170 ? "the guide's Close is under the clock (right edge at " + Math.round(r.right) + ')' : null; }""")


@guard('desktop-wide desktop-ultrawide')
def recruit_pilot_sections_use_a_wide_monitor(page):
    """2026-12-29: on 3840x1080 and 5120x1440 both sections stood in the middle of the screen with the sides empty. They now span most of the
    room beside the section names, and every age is in the list without scrolling."""
    for sec, q in (('#products', '#sec-products .frpg'), ('#us-salaries-by-age', '[data-name="Income chart"]')):
        frs_open(page, sec)
        m = page.evaluate("""q => { const e = document.querySelector(q), r = frs.R(e), x = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--shpn-rx')) || 0; const s = r.width / (innerWidth - x);
          return s < .78 ? q + ' uses ' + Math.round(s * 100) + '% of the width' : r.right > innerWidth ? q + ' runs off the screen' : null; }""", q)
        if m: return m
    return page.evaluate("""() => { const b = [...document.querySelectorAll('[data-name="Income rows"] button')], L = frs.R(document.querySelector('[data-name="Income rows"]')), n = b.filter(e => { const r = frs.R(e); return r.height > 4 && r.bottom <= L.bottom + 1 && r.top >= L.top - 1; }).length; return n < 58 ? 'only ' + n + ' of 58 ages show' : null; }""")


@guard('ipad ipad-portrait iphone')
def recruit_light_look_only_on_ready_sections(page):
    """2026-12-29: with Light chosen in Settings, sections are light, words dark on it and light from the first frame; since 2026-12-30 all but
    the full photos (PHOTO in recruit/src), which stay fully dark like Home, never half. Dark stays dark. The side bar follows the setting: white in Light, black in Dark."""
    page.evaluate("() => localStorage.setItem('shpc_theme', 'light')"); page.goto('about:blank')
    page.goto(sweep.BASE + 'recruit/index.html?art#products', wait_until='commit'); page.wait_for_function("() => document.body", timeout=15000)
    if not page.evaluate("() => document.documentElement.classList.contains('lt')"): return 'Products does not start light (Light chosen)'
    st = """sid => { const lt = document.documentElement.classList.contains('lt'), L = document.querySelector('.layer'), l2 = L.classList.contains('lt'), s = document.getElementById(sid), w = s && [...s.querySelectorAll('.pcont div')].filter(e => frs.see(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) > 24)[0];
      const rail = document.querySelector('.shpn-rail'), rc = rail && frs.see(rail) ? frs.lum(getComputedStyle(rail).backgroundColor) : null; return [lt, l2, w ? frs.lum(getComputedStyle(w).color) : null, rc]; }"""
    for look, sec, sid, want in (('light', '#products', 'sec-products', True), ('light', '#us-salaries-by-age', 'sec-us-annual-salaries', True), ('light', '#career-comparison', 'sec-career-comparison', True), ('light', '#history', 'sec-history', False), ('light', '#home-page', None, False), ('dark', '#products', 'sec-products', False)):
        frs_open(page, sec, look); lt, l2, ink, rail = page.evaluate(st, sid or 'none')
        if lt != want or l2 != want: return f'{sec} is {"light" if lt or l2 else "dark"} with {look} chosen'
        if ink is not None and (ink < .35) != want: return f'the title of {sec} does not read on its background with {look} chosen'
        if rail is not None and (rail > .8) != (look == 'light'): return f'{sec}: the side bar is not {"white" if look == "light" else "black"}'
    frs_open(page, '#products', 'light')
    page.evaluate("() => document.querySelector('.board nav a[href=\"#sec-history\"]').click()")
    try: page.wait_for_function("() => !document.documentElement.classList.contains('lt') && !document.querySelector('.layer.lt')", timeout=9000)   # (same: the scroll takes longer on a busy computer)
    except Exception: return 'History keeps the light page after leaving Products'
    page.evaluate("() => document.querySelector('.board nav a[href=\"#sec-products\"]').click()")
    try: page.wait_for_function("() => document.documentElement.classList.contains('lt') && !!document.querySelector('.layer.lt')", timeout=9000)   # (the scroll there takes longer on a busy computer)
    except Exception: return 'Products does not turn light again after History'


@guard('ipad iphone')
def recruit_light_look_reads_on_every_section(page):
    """2026-12-30 (Ethan: "The light mode looks amazing", so the rest of Fast Recruit got it): on the way, tiles stayed dark on iPhones, a tap that redraws a
    calculator dropped the light colours, and the details pop-ups were dark or see-through. In Light no section keeps white words or dark tiles (words on
    photos and the boarding pass aside), also after a tap; a section that is one full photo keeps its white words."""
    J = """() => { const o = [], s = document.querySelector('.layer section.frcur') || document.querySelector('.layer section[id]'), L = t => { const m = t.match(/[\\d.]+/g).map(Number); return m.length < 4 ? m.concat(1) : m; };
      if (!s.closest('.layer').classList.contains('lt')) return ['is not light'];
      for (const e of s.querySelectorAll('*')) { if (e.__ltKeep || e.closest('[data-name^="Background"], [data-name="Housing card"]') || !e.getClientRects().length) continue; const c = getComputedStyle(e), q = L(c.color), b = L(c.backgroundColor);
        for (let k = e; k && k !== s; k = k.parentElement) if (k.__ltKeep) { q[0] = 0; break; }
        if ([...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && Math.min(q[0], q[1], q[2]) > 175 && q[3] > .1) o.push('white words: ' + e.textContent.trim().slice(0, 30));
        if (b[3] > .3 && Math.max(b[0], b[1], b[2]) < 70 && e.offsetWidth > 90 && e.offsetHeight > 50) o.push('a dark tile: ' + (e.dataset.name || e.textContent.trim().slice(0, 30))); }
      return [...new Set(o)].slice(0, 3); }"""
    page.evaluate("() => { localStorage.setItem('shpc_theme', 'light'); localStorage.setItem('fr_a2hs', 'never'); }"); bad = []
    try:
        for g in ('averages', 'nrg', 'package-costs', 'growth', '3-year-plan', 'override-calculator', 'awards', 'path-to-progression', 'schedule', 'faqs', 'commission-calculator'):
            page.goto('about:blank'); page.goto(sweep.BASE + 'recruit/index.html?art#' + g); page.wait_for_timeout(4000); bad += [f'{g}: {x}' for x in page.evaluate(J)]
        for t in ('Leader', "How it.s calculated"):   # (still on the commission calculator)
            page.evaluate("""t => { const e = [...document.querySelectorAll('.layer section *')].filter(e => e.offsetWidth && new RegExp('^' + t + '$').test(e.textContent.trim()) && e.getBoundingClientRect().top > 50 && e.getBoundingClientRect().bottom < innerHeight)[0]; if (e) e.click(); }""", t)
            page.wait_for_timeout(1500); bad += [f'commission calculator after a tap on {t}: {x}' for x in page.evaluate(J)]
        if not page.evaluate("() => [...document.querySelectorAll('[data-name$=\"details sheet\"]')].some(e => e.offsetWidth && getComputedStyle(e).backgroundColor === 'rgb(251, 251, 253)')"): bad.append('the details pop-up is not solid white')
        page.goto('about:blank'); page.goto(sweep.BASE + 'recruit/index.html?art#history'); page.wait_for_timeout(3500)
        if page.evaluate("() => document.querySelector('.layer').classList.contains('lt')"): bad.append('History, a full photo, turned light')
    finally: page.evaluate("() => localStorage.removeItem('shpc_theme')")
    return '; '.join(bad[:5]) or None


@guard('ipad ipad-portrait iphone duo-up desktop')
def light_and_dark_put_everything_in_the_same_spot(page):
    """2026-12-30: in Light, Fast Recruit's Products came out smaller than in Dark (a color transition also eased the entrance slide, so the fit was
    measured 40 px low) and Fast Pitch's Keypad and Vivint App were other pictures at another size (Ethan: "all the product and tile and button
    placement and size-ish to stay the same across dark mode and light mode"). Every tile, picture and button within 2 px in both looks (inside a
    section, from the section's top: where a link lands on an iPhone can differ by some px from one load to the next)."""
    J = """() => { const o = {}, n = {}; for (const e of document.querySelectorAll('.ht, .ht > img, .frpt, .frpt > img, .card, .wg, #barRight .bbtn, #fpTools button, #prodBtn, #pfoot button, .hfoot button, .shpn-ra, .shpd-i, #ocOv img')) { const r = e.getBoundingClientRect(), c = getComputedStyle(e);
      if (r.width < 4 || r.height < 4 || r.right < 0 || r.left > innerWidth || r.bottom < 0 || r.top > innerHeight || c.visibility === 'hidden') continue; const p = e.closest('[data-k], [data-pk]'), k = e.tagName + ' ' + (p ? p.dataset.k || p.dataset.pk : '') + ' ' + (e.id || (e.textContent || '').trim().slice(0, 20)); n[k] = (n[k] || 0) + 1; const S = e.closest('section[id]'); o[k + ' ' + n[k]] = [r.left, r.top - (S ? S.getBoundingClientRect().top : 0), r.width, r.height]; } return o; }"""
    for u in ('index.html?pick&art', 'pitch/index.html?art', 'pitch/index.html?art#go=ocp', 'recruit/index.html?art#products'):
        m = {}
        for look in ('dark', 'light'):
            page.evaluate("l => { localStorage.setItem('shpc_theme', l); localStorage.setItem('fr_a2hs', 'never'); }", look); page.goto('about:blank'); page.goto(sweep.BASE + u); page.wait_for_timeout(5500); m[look] = page.evaluate(J)
        d, l = m['dark'], m['light']; page.evaluate("() => localStorage.removeItem('shpc_theme')")
        if len(d) < 6: return f'{u}: only {len(d)} parts found'
        for k in d:
            if k not in l: return f'{u}: {k} is only there in Dark'
            if max(abs(a - b) for a, b in zip(d[k], l[k])) > 2: return f'{u}: {k} is at {[round(v) for v in d[k]]} in Dark, {[round(v) for v in l[k]]} in Light'
        for k in l:
            if k not in d: return f'{u}: {k} is only there in Light'


@guard('ipad ipad-portrait duo-up desktop')
def side_bar_is_white_in_light_and_black_in_dark_in_every_app(page):
    """2026-12-30: the side bar (Ethan: "It should be white in light mode and dark in dark mode") follows the setting from the first frame, the same in
    all three apps and beside a page that is still dark; its words read on it (4.5:1) and its menu button too."""
    J = """() => { const L = c => { const v = c.match(/[\\d.]+/g).slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }, A = (c, bg) => { const v = c.match(/[\\d.]+/g).map(Number), a = v.length > 3 ? v[3] : 1, b = bg.match(/[\\d.]+/g).map(Number); return 'rgb(' + [0, 1, 2].map(i => v[i] * a + b[i] * (1 - a)).join(',') + ')'; };
      const see = e => e && e.offsetWidth && getComputedStyle(e).visibility !== 'hidden', b = [...document.querySelectorAll('.shpd, .shpn-rail')].find(see); if (!b) return 'no side bar'; const bg = getComputedStyle(b).backgroundColor, lb = L(bg); let w = 99, wn = '';
      for (const e of [...b.querySelectorAll('.shpn-ra, .shpn-rb, .shpd-i, .shpd-l, .shpd-v'), ...document.querySelectorAll('.shpn-rmn, .shpn-rtg:not(.shpn-rbk)')]) { if (!see(e) || +getComputedStyle(e).opacity < .1) continue; const c = L(A(getComputedStyle(e).color, bg)), k = (Math.max(c, lb) + .05) / (Math.min(c, lb) + .05); if (k < w) { w = k; wn = e.className; } } return [lb, w, wn]; }"""
    for look in ('light', 'dark'):
        for u in ('index.html?pick&art', 'pitch/index.html?art', 'pitch/index.html?art#go=lock', 'recruit/index.html?art'):
            page.evaluate("l => { localStorage.setItem('shpc_theme', l); localStorage.setItem('shpc_rail', 'on'); localStorage.setItem('fr_a2hs', 'never'); }", look); page.goto('about:blank'); page.goto(sweep.BASE + u, wait_until='commit'); page.wait_for_function("() => document.body", timeout=15000)
            if page.evaluate("() => document.documentElement.classList.contains('shpn-day')") != (look == 'light'): return f'{u}: the first frame has the wrong bar with {look} chosen'
            page.wait_for_timeout(3000); duo_menu_bar(page); r = page.evaluate(J);
            if isinstance(r, str): return f'{u}: {r}'
            if (r[0] > .9) != (look == 'light') or (look == 'dark' and r[0] > .02): return f'{u}: the side bar is the wrong colour with {look} chosen'
            if r[1] < 4.5: return f'{u}, {look}: {r[2]} reads only {r[1]:.1f}:1 on the side bar'
    page.evaluate("() => localStorage.removeItem('shpc_theme')")


@guard('desktop desktop-big ipad ipad-portrait iphone duo duo-up duo-out')
def every_banner_picture_fills_the_header(page):
    """2026-12-30 (Ethan): "I still want the announcement to fill most of the header, just have a gradient fade on the side so you can read the extra text and it doesn't look like it's
    overlapping the text that's in the graphic. I don't want it to be full black", and "you don't have to alter each individual announcement". One rule for built-in and posted ones, read from
    the picture itself: nothing fine at its left = edge to edge; words of its own = in its own shape at the right with its own colour going on to the left, or alone on an upright phone.
    Never blurred, stretched, or under a solid shade; the typed words stop before the flyer's own."""
    J = """want => { const R = e => e.getBoundingClientRect(), h = document.querySelector('.hfeat'), b = h.querySelector('.fs.on'), I = [...b.querySelectorAll('img')], n = b.getAttribute('aria-label').slice(0, 24) + ': ', lay = b.dataset.lay; if (I.length !== 1) return n + I.length + ' pictures';
      const im = I[0], r = R(im), c = getComputedStyle(im), v = b.querySelector('.fv'), bg = getComputedStyle(v).backgroundImage, H = R(h), ti = R(document.querySelector('.hero .cards')).top, own = im.naturalWidth / im.naturalHeight, ph = H.width < 700;
      const hd = Math.max(...[...document.querySelectorAll('.hero .brand .t, .hero .brand .news .sc')].map(R).filter(q => q.width).map(q => q.bottom));
      if (want && lay !== want) return n + 'laid out as "' + lay + '", not "' + want + '"'; if (!im.naturalWidth || c.filter !== 'none' || getComputedStyle(v).backdropFilter && getComputedStyle(v).backdropFilter !== 'none') return n + 'no picture, or a blurred one';
      for (const a of bg.match(/rgba?\\([^)]*\\)/g) || []) { const q = a.match(/[\\d.]+/g).map(Number); if ((q.length < 4 ? 1 : q[3]) > .75) return n + 'the shade over the graphic is not see-through: ' + a; }
      if (lay === 'full') { if (r.left > H.left + 1 || r.right < H.right - 1 || r.top > 1 || r.bottom < ti || c.objectFit !== 'cover') return n + 'the photo does not fill the header'; }
      else { if (Math.abs(r.width / r.height / own - 1) > .03) return n + 'the flyer is stretched or cropped'; if (r.right < H.right - 2) return n + 'the flyer does not reach the right edge';
        if (own > 1.5 && own < 2 && r.width < H.width * (lay === 'alone' ? .99 : .33)) return n + 'the flyer is only ' + Math.round(r.width / H.width * 100) + '% of the header'; if (own <= 2 && r.height < (ti - hd) * .9 && r.width < H.width * .55) return n + 'the flyer is small in the header'; }
      const T = [...b.querySelectorAll('.fw b, .fw u')].filter(e => e.offsetWidth); if (lay === 'alone') return T.length ? n + 'typed words over a flyer that stands alone' : null; if (!b.querySelectorAll('.fw b').length || !T.length) return n + 'no title';
      for (const e of T) { const g = document.createRange(); g.selectNodeContents(e); const q = R(g), lim = lay === 'full' ? H.left + H.width * (ph ? .62 : .56) : r.left + r.width * (b.__x == null ? .21 : b.__x);
        if (q.right > lim + 1 || q.top < hd - 1 || q.bottom > ti - 10) return n + '"' + e.textContent + '" runs into the flyer, the header or the tiles'; if (parseFloat(getComputedStyle(e).fontSize) < 12) return n + 'words too small to read'; }
      return null; }"""
    ph = page.evaluate("() => innerWidth < 700")
    for th in ('dark', 'light'):
        _dash_widgets(page, th)
        for posted in (0, 1):
            want = [None] * 5
            if posted:
                page.evaluate("""() => { const P = (w, h, t) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#8a4b2a'; x.fillRect(0, 0, w, h); if (t) { x.fillStyle = '#fff'; x.font = 'bold ' + Math.round(w / 12) + 'px Helvetica'; for (let i = 0; i < 4; i++) x.fillText('FLYER WORDS', w * .08, h * (.2 + i * .2)); } return c.toDataURL('image/png'); };
                  __annDb([[1600, 900, 0], [1600, 900, 1], [1000, 1000, 1], [900, 1600, 1], [2400, 800, 1]].map((q, i) => ({ id: 800 + i, title: 'Flyer of ' + q.slice(0, 2).join(' by '), body: 'A short description of what it is about.', t: Date.now(), files: [{ ty: 'image/png', u: P(q[0], q[1], q[2]), n: 'x.png' }] })), false); }"""); page.wait_for_timeout(1500)
                w = 'alone' if ph else 'side'; want = ['full', w, 'side', 'side', w]
            for j in range(5):
                page.evaluate("j => document.querySelectorAll('.hfeat .fdots button')[j].click()", j); page.wait_for_timeout(1000); m = page.evaluate(J, want[j])
                if m: page.evaluate("() => localStorage.removeItem('shpc_theme')"); return f'{th}: {m}'
    page.evaluate("() => localStorage.removeItem('shpc_theme')")


@guard('ipad ipad-portrait iphone duo-up')
def light_tiles_stand_on_a_floor_shadow(page):
    """2026-12-30: in Light a product tile has its shadow on the floor under the product, none behind it (Ethan), in Fast Pitch and Fast Recruit; Dark has none."""
    J = """() => { const T = [...document.querySelectorAll('#allTiles .ht[data-k], .layer .frpt')].filter(t => t.offsetWidth && !/^ocp$/.test(t.dataset.k || t.dataset.pk)); if (T.length < 12) return 'only ' + T.length + ' tiles'; let n = 0;
      for (const t of T) { const k = t.dataset.k || t.dataset.pk, im = [...t.children].find(e => e.tagName === 'IMG' && e.offsetWidth), f = t.querySelector(':scope > .shp-fl'); if (im && /drop-shadow/.test(getComputedStyle(im).filter)) return k + ' still has a shadow behind it';
        if (!f || getComputedStyle(f).display === 'none') continue; n++; const F = f.getBoundingClientRect(), I = im.getBoundingClientRect(), R = t.getBoundingClientRect(); if (F.top < I.top + I.height * .5) return k + ': the shadow is not under the product'; if (F.bottom > R.bottom + 1) return k + ': the shadow leaves the tile'; }
      return n < 10 ? 'only ' + n + ' products stand on a shadow' : null; }"""
    for u in ('pitch/index.html?art', 'recruit/index.html?art#products'):
        page.evaluate("() => { localStorage.setItem('shpc_theme', 'light'); localStorage.setItem('fr_a2hs', 'never'); }"); page.goto('about:blank'); page.goto(sweep.BASE + u); page.wait_for_timeout(5500); m = page.evaluate(J)
        if m: return f'{u}: {m}'
        page.evaluate("() => localStorage.setItem('shpc_theme', 'dark')"); page.goto('about:blank'); page.goto(sweep.BASE + u); page.wait_for_timeout(4000)
        if page.evaluate("() => [...document.querySelectorAll('.shp-fl')].some(e => e.offsetWidth)"): return f'{u}: Dark shows the floor shadow'
    page.evaluate("() => localStorage.removeItem('shpc_theme')")


def _dash_widgets(page, theme='dark'):
    _dash(page); page.evaluate("t => localStorage.setItem('shpc_theme', t)", theme); _dash(page); page.wait_for_timeout(800)


@guard('desktop ipad ipad-portrait iphone iphone-landscape duo duo-up duo-out')
def dashboard_header_stays_in_front_of_the_widgets(page):
    """2026-12-30: with the four apps as widgets the pinned header went behind the widgets on the way down. Wherever a widget passes under a header button, the button is on top."""
    _dash_widgets(page)
    for y in (120, 330, 600):
        page.evaluate("y => { document.querySelector('.app').scrollTop = y; }", y); page.wait_for_timeout(500)
        m = page.evaluate("""() => { for (const e of document.querySelectorAll('.hero .brand .t, .hero .brand button:not(.sc)')) { const r = e.getBoundingClientRect(), c = getComputedStyle(e); if (!r.width || c.visibility === 'hidden' || c.pointerEvents === 'none' || +c.opacity < .5 || r.top < 0) continue;
          const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (t && t.closest('.more')) return (e.getAttribute('aria-label') || e.className) + ' is behind ' + (t.closest('.wg, .card') || t).className; } return null; }""")
        if m: return f'scrolled {y}: {m}'


@guard('desktop')
def every_dashboard_widget_grows_and_its_circle_says_a_click_opens_it(page):
    """2026-12-30 (Ethan): every widget grows under the mouse like the four apps, never into its neighbour; over any spot that is not one of its own buttons its enlarge
    circle turns lighter, and a click there does enlarge it. Over its own buttons the circle stays as it is."""
    _dash_widgets(page); C = "k => getComputedStyle(document.querySelector('.in > .wg[data-k=' + k + '] > .wbig i')).backgroundColor"; W = "k => { const r = document.querySelector('.in > .wg[data-k=' + k + ']').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }"
    ks = page.evaluate("() => [...document.querySelectorAll('.more .in > .wg')].filter(e => e.offsetWidth && e.dataset.sz !== 'xl').map(e => e.dataset.k)")
    if len(ks) < 4: return f'only {ks}'
    for k in ks:
        page.mouse.move(3, 3); page.evaluate("k => document.querySelector('.in > .wg[data-k=' + k + ']').scrollIntoView({ block: 'center' })", k); page.wait_for_timeout(500)
        rest = page.evaluate(C, k); r = page.evaluate(W, k); x, y = r[0] + 7, r[1] + r[3] - 9
        page.mouse.move(x, y, steps=2); page.wait_for_timeout(450); g = page.evaluate(W, k)[2] - r[2]
        if not 3 < g < 13: return f'{k} grew by {g:.1f}px under the mouse'
        if page.evaluate(C, k) == rest: return f'{k}: the enlarge circle did not turn lighter over an empty spot'
        page.mouse.click(x, y); page.wait_for_timeout(700)
        if not page.evaluate("() => [...document.querySelectorAll('[role=dialog].on')].some(e => e.offsetWidth)"): return f'{k}: the circle was lighter but the click opened nothing'
        page.keyboard.press('Escape'); page.wait_for_timeout(700)
        b = page.evaluate("k => { const w = document.querySelector('.in > .wg[data-k=' + k + ']'), e = [...w.querySelectorAll('.wf button, .wf a')].find(e => e.offsetWidth > 14 && !e.classList.contains('wbig')); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }", k)
        if b:
            page.mouse.move(b[0], b[1], steps=2); page.wait_for_timeout(450)
            if page.evaluate(C, k) != rest: return f'{k}: the enlarge circle lit up over one of the widget\'s own buttons'


@guard('desktop')
def calendar_days_only_change_their_words_under_the_mouse(page):
    """2026-12-30 (Ethan): some days of the Calendar widget turned their number green, others got a gray box. Every day changes its number's colour, none gets a box, in Dark and Light."""
    for th in ('dark', 'light'):
        _dash_widgets(page, th); page.evaluate("() => document.querySelector('#secCal').scrollIntoView({ block: 'center' })"); page.wait_for_timeout(500)
        J = "() => [...document.querySelectorAll('#secCal .md')].filter(e => e.offsetWidth).map(e => { const n = e.querySelector('span') || e, r = n.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, n.textContent, getComputedStyle(n).color, getComputedStyle(e).backgroundColor, getComputedStyle(n).backgroundColor]; })"
        page.mouse.move(3, 3); page.wait_for_timeout(400); D = page.evaluate(J)
        if len(D) < 28: page.evaluate("() => localStorage.removeItem('shpc_theme')"); return f'only {len(D)} days'
        for i, d in enumerate(D):
            page.mouse.move(d[0], d[1]); page.wait_for_timeout(260); n = page.evaluate(J)[i]; m = f'{th}: day {d[2]} gets a box' if n[4:] != d[4:] else f'{th}: day {d[2]} does not change' if n[3] == d[3] else None
            if m: page.evaluate("() => localStorage.removeItem('shpc_theme')"); return m
    page.evaluate("() => localStorage.removeItem('shpc_theme')")


@guard('ipad iphone')
def widgets_are_the_dark_gray_ethan_chose(page):
    """2026-12-30: with the four apps as widgets the others got a lighter base under their see-through gray. Their base is black, like the page behind."""
    _dash_widgets(page); r = page.evaluate("() => [...new Set([...document.querySelectorAll('.more .in > .wg')].filter(e => e.offsetWidth).map(e => getComputedStyle(e).backgroundColor))]")
    return None if r == ['rgb(0, 0, 0)'] else f'the widgets stand on {r}'


@guard('desktop desktop-big ipad ipad-portrait iphone duo duo-up duo-out')
def a_posted_announcement_shows_its_description_in_the_banner(page):
    """2026-12-30 (Ethan): what is typed when an announcement is posted shows in the banner by itself: the title, then a short piece of the description, whole words,
    below the header, above the tiles and beside the picture. Nothing typed = no empty space for it."""
    _dash_widgets(page); B = 'Every rep who installs three or more homes this week is entered to win a weekend trip for two. Winners are drawn on Sunday night. ' + 'More details follow here. ' * 60
    page.evaluate("""([B, t]) => __annDb([['Weekend Trip Giveaway', B, 1], ['No picture here', B, 0], ['No words', '', 1]].map((a, i) => ({ id: 900 + i, title: a[0], body: a[1], t: t, files: a[2] ? [{ ty: 'image/webp', u: 'connect/ann/b/upgrade.webp', n: 'x.webp' }] : [] })), false)""", [B, page.evaluate('() => Date.now()') - 60000]); page.wait_for_timeout(1500)
    for j in range(3):
        page.evaluate("j => document.querySelectorAll('.hfeat .fdots button')[j].click()", j); page.wait_for_timeout(900)
        r = page.evaluate("""() => { const R = e => e.getBoundingClientRect(), b = document.querySelector('.hfeat .fs.on'), im = b.querySelector('img:not(.fbg)'), D = [...b.querySelectorAll('.fw u, .ft small')].filter(e => e.offsetWidth), q = e => { const g = document.createRange(); g.selectNodeContents(e); return R(g); };
          const T = [...b.querySelectorAll('.fw b, .ft b')].concat(D).filter(e => e.offsetWidth).map(q); return { d: D.map(e => e.textContent)[0] || '', top: Math.min(...T.map(r => r.top)), bot: Math.max(...T.map(r => r.bottom)), right: Math.max(...T.map(r => r.right)), im: im ? R(im).left + R(im).width * (b.dataset.lay === 'full' ? (R(im).width < 700 ? .62 : .56) : .21) : innerWidth,
            head: Math.max(...[...document.querySelectorAll('.hero .brand .t, .hero .brand .news .sc')].map(R).filter(r => r.width).map(r => r.bottom)), tiles: R(document.querySelector('.hero .cards')).top }; }""")
        if j == 2:
            if r['d']: return f"an announcement without a description shows '{r['d']}'"
            continue
        d = r['d'].rstrip('…')
        if len(d) < 30 or not B.startswith(d) or (B[len(d)] not in ' .,'): return f"slide {j}: the description reads '{r['d']}'"
        if r['top'] < r['head'] - 1 or r['bot'] > r['tiles'] - 12 or r['right'] > r['im'] + 3: return f'slide {j}: the words run into the header, the tiles or the picture: {r}'
    page.evaluate("() => __annDb([{ id: 900, title: 'New trip name', body: 'The dates moved to March.', t: Date.now(), ed: Date.now(), files: [{ ty: 'image/webp', u: 'connect/ann/race2.webp', n: 'y.webp' }] }], false)"); page.wait_for_timeout(1500)
    e = page.evaluate("() => { document.querySelector('.hfeat .fdots button').click(); const b = document.querySelector('.hfeat .fs'); return [[...b.querySelectorAll('.fw b')].map(x => x.textContent).join(' '), (b.querySelector('.fw u') || {}).textContent, b.querySelector('img').getAttribute('src')]; }")
    if e != ['New trip name', 'The dates moved to March.', 'connect/ann/race2.webp']: return f'after editing the announcement the banner shows {e}'


@guard('desktop desktop-big ipad iphone')
def the_top_row_of_apps_fills_the_width(page):
    """2026-12-30 (Ethan, on his laptop): "leaving the top row widgets not the correct sizes, so there's a big gap on the right side". A computer has 12 or 16 columns, an iPad 8, and an
    app's saved size was a number of columns, so an app made Small (which looks right on an iPad) or taken off left the row short. The apps' rows reach the right edge whatever is saved."""
    A = ['pitch', 'recruit', 'pulse', 'book']; W = ['doors', 'cal', 'calls', 'res', 'forum']
    for nm, az, off in (('all Standard', {}, 0), ('one Small', {'pitch': 's'}, 0), ('all Small', dict.fromkeys(A, 's'), 0), ('all Mini', dict.fromkeys(A, 'xs'), 0), ('Conveyour off', {}, 1)):
        _dash(page); page.evaluate("o => localStorage.setItem('shpc_order', JSON.stringify(o))", {'mix': A + W, 'az': az, 'secs': W, 'tiles': A}); _dash(page)
        if off: page.evaluate("() => { document.querySelector('.card.book').hidden = true; }"); page.wait_for_timeout(400)
        m = page.evaluate("""() => { const G = document.querySelector('.more .in'), g = G.getBoundingClientRect(), C = [...G.querySelectorAll(':scope > .card')].filter(e => e.offsetWidth).map(e => e.getBoundingClientRect()), rows = {}; C.forEach(r => { const k = Math.round(r.top); rows[k] = 0; [...G.children].filter(e => e.offsetWidth && e.dataset.k).map(e => e.getBoundingClientRect()).forEach(q => { if (q.top < r.top + 4 && q.bottom > r.top + 4) rows[k] = Math.max(rows[k], q.right); }); });
          for (const k in rows) if (g.right - rows[k] > 3) return 'a row of apps stops ' + Math.round(g.right - rows[k]) + ' px short of the right edge'; return C.length < 3 ? 'only ' + C.length + ' apps' : null; }""")
        if m: page.evaluate("() => localStorage.removeItem('shpc_order')"); return f'{nm}: {m}'
    page.evaluate("() => localStorage.removeItem('shpc_order')")


@guard('ipad')
def older_ipads_can_read_every_script(page):
    """2026-12-29: a rep's iPad on iPadOS 15.5 had no Search at all: one look-behind pattern in connect/search.js, which Safari only
    learned in iOS 16.4, made it refuse the whole file. No page or script the app runs may carry one, and Search still answers."""
    import re as _re, subprocess
    root = sweep.ROOT; bad = []
    for f in subprocess.run(['git', 'ls-files', '*.js', '*.html'], cwd=root, capture_output=True, text=True).stdout.split():
        if f.startswith(('tools/', 'port/')) or not (root / f).exists(): continue
        if _re.search(r'\(\?<[=!]', (root / f).read_text(encoding='utf-8', errors='replace')): bad.append(f)
    if bad: return 'older iPads (before iOS 16.4) cannot read ' + ', '.join(bad[:4]) + ': a look-behind pattern'
    mine(page, wait=8000); page.evaluate('() => shpcSearch.open()'); page.wait_for_timeout(1500)
    page.evaluate("() => { const i = document.querySelector('.srch input'); i.value = 'What is the Military policy?'; i.dispatchEvent(new Event('input')); }"); page.wait_for_timeout(700)
    return None if page.evaluate("() => { const b = document.querySelector('.srch'); return !!b && !!b.querySelector('.sr-r') && /military/i.test(b.innerText); }") else 'Search no longer answers a question'


@guard('iphone-landscape')
def a_section_that_grows_late_keeps_the_open_one_in_place(page):
    """2026-12-28: a link to Firefighter's Works With or FAQs stood 79 px (47 on screen) off its spot on a sideways iPhone: its Specs section
    grew right after the page had jumped, and Safari does not hold the place by itself. The open section stays at the top."""
    for t in ('with', 'faq'):
        page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art#go=fire/' + t, timeout=60000); page.wait_for_timeout(4500)
        d = page.evaluate("t => { const x = document.querySelector('#prScroll>[data-t=' + t + ']'); return Math.round(x.offsetTop - x.parentElement.scrollTop); }", t)
        if abs(d) > 4: return f'Firefighter {t} stands {d}px off its spot'
        page.evaluate("() => { document.querySelector('#prScroll>[data-t=specs]').style.minHeight = '900px'; }"); page.wait_for_timeout(500)
        d = page.evaluate("t => { const x = document.querySelector('#prScroll>[data-t=' + t + ']'); return Math.round(x.offsetTop - x.parentElement.scrollTop); }", t)
        if abs(d) > 4: return f'a section above grew and pushed Firefighter {t} {d}px away'


# ---- Dashboard screen sizes, fix round (2026-12-29) ----

@guard('ipad-portrait')
def the_way_into_a_light_app_is_light(page):
    """2026-12-29: in Light, Dashboard to Fast Pitch went fully black before Fast Pitch came up light. The fade and the still cover have the
    colour of the page that comes; into a dark page they stay black."""
    _dash(page); page.evaluate("() => localStorage.setItem('shpc_theme', 'light')"); _dash(page)
    r = page.evaluate("""() => { const o = [], c = e => getComputedStyle(e).backgroundColor; for (const k of ['shpn-leave lt', 'shpn-leave', 'shpn-asmc']) { const d = document.createElement('div'); d.className = k; document.body.appendChild(d); o.push(c(d)); d.remove(); } return o; }""")
    page.evaluate("() => localStorage.removeItem('shpc_theme')"); lum = [sum(map(int, re.findall(r'\d+', c)[:3])) for c in r]
    if lum[0] < 600: return 'the fade into a light page is ' + r[0]
    if lum[1] > 60: return 'the fade into a dark page is ' + r[1]
    if lum[2] < 600: return 'the still cover in Light is ' + r[2]


@guard('ipad-portrait duo-up iphone iphone-landscape')
def door_counter_tile_rests_above_every_footer(page):
    """2026-12-29: the small Door counter tile rested on Fast Pitch's upright section menu and on the phones' footer pills. At its lowest spot
    it is clear of the footer and of the row of buttons right above it, in all three apps."""
    for url in ('index.html?pick&art', 'pitch/index.html?art#go=ocp', 'pitch/index.html?art#go=home', 'recruit/index.html?art'):
        page.goto('about:blank'); page.goto(sweep.BASE + 'index.html?pick&art'); page.evaluate("() => localStorage.setItem('shpc_dpill', JSON.stringify({ on: 1 }))"); page.goto(sweep.BASE + url); page.wait_for_timeout(5500)
        m = page.evaluate("""() => { const p = document.querySelector('.shpn-dpill:not(.off)'); if (!p) return null; const a = p.getBoundingClientRect(); if (a.left > innerWidth - 40) return null;
          for (const q of ['.hfoot', '#barRight', '#pfoot.on', '.pgflow', '#prodBtn', '#fpTools.on button', '.page.on .nxa']) for (const e of document.querySelectorAll(q)) { const r = e.getBoundingClientRect(), c = getComputedStyle(e); if (!e.offsetWidth || c.visibility === 'hidden' || +c.opacity < .05 || r.top < innerHeight / 2) continue;
            if (r.left < a.right - 1 && r.right > a.left + 1 && r.top < a.bottom - 1 && r.bottom > a.top + 1) return 'the tile (' + [a.left, a.top, a.right, a.bottom].map(Math.round) + ') stands on ' + q + ' (' + [r.left, r.top, r.right, r.bottom].map(Math.round) + ')'; } return null; }""")
        if m: page.evaluate("() => localStorage.removeItem('shpc_dpill')"); return url + ': ' + m
    page.evaluate("() => localStorage.removeItem('shpc_dpill')")


@guard('iphone')
def dashboard_header_fits_the_smallest_phones(page):
    """2026-12-29: at 375 px the photo was cut by the right edge of the header."""
    for w, h in ((375, 667), (360, 640), (390, 844)):
        page.set_viewport_size({'width': w, 'height': h}); _dash(page)
        m = page.evaluate("() => { for (const e of document.querySelectorAll('.brand > *, .brand button')) { const r = e.getBoundingClientRect(); if (r.width && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.news') && e.offsetParent && r.right > innerWidth - 6 && r.left < innerWidth) return (e.className || e.tagName) + ' ends at ' + Math.round(r.right) + ' of ' + innerWidth; } return null; }")
        if m: return f'{w}: {m}'


@guard('duo-up ipad-portrait')
def menu_button_is_clear_of_the_widgets_with_the_bar_hidden(page):
    """2026-12-29: side bar hidden, the round menu button stood on the Door counter widget's icon. Nothing of the page is under it, at any scroll.
    The upright Duo has no side bar (2026-12-30): its menu button is part of the header, where widgets pass behind while the page scrolls, so there the page at rest counts."""
    _dash(page); page.evaluate("() => localStorage.setItem('shpc_rail', 'off')"); _dash(page)
    m = page.evaluate("""async () => { const b = document.querySelector(document.documentElement.classList.contains('shp-duo-in') ? 'body > .shpn-rtg:not(.shpn-rbk)' : 'body > .shpn-rmn'), a = document.querySelector('.app'); if (!b || !b.offsetWidth) return 'no menu button'; for (const y of document.documentElement.classList.contains('shp-duo-in') ? [0] : [0, .4, .8, 9]) { a.scrollTop = innerHeight * y; await new Promise(r => setTimeout(r, 500)); const r = b.getBoundingClientRect();
      for (const e of document.querySelectorAll('main .card, .more .wg')) { const q = e.getBoundingClientRect(); if (q.width && q.left < r.right - 1 && q.right > r.left && q.top < r.bottom && q.bottom > r.top) return 'it stands on ' + (e.dataset.n || e.className) + ' (' + Math.round(q.left) + ', the button ends at ' + Math.round(r.right) + ')'; } } return null; }""")
    if not m:
        page.evaluate("() => localStorage.setItem('shpc_theme', 'light')"); _dash(page)
        page.evaluate("() => { document.querySelector('.app').scrollTop = innerHeight * .8; }"); page.wait_for_timeout(800)   # (past the photo, where the page is white)
        c = page.evaluate("() => getComputedStyle(document.querySelector(document.documentElement.classList.contains('shp-duo-in') ? 'body > .shpn-rtg:not(.shpn-rbk)' : 'body > .shpn-rmn')).color"); page.evaluate("() => localStorage.removeItem('shpc_theme')")
        if sum(map(int, re.findall(r'\d+', c)[:3])) > 200: m = 'in Light its lines are ' + c + ' on the white page'
    page.evaluate("() => localStorage.removeItem('shpc_rail')"); return m


@guard('iphone-landscape duo')
def the_whole_month_stands_in_the_card_on_short_screens(page):
    """2026-12-29: sideways on an iPhone and the open Duo the Calendar's last week was cut by the card. Every week is inside it, six week months too."""
    _dash(page, '&pg=cal', 4500)
    for i in range(6):
        m = page.evaluate("() => { const p = document.querySelector('.wov .wb').getBoundingClientRect(), w = [...document.querySelectorAll('.wov .calv .wk')].pop().getBoundingClientRect(), c = document.querySelector('.wov .calv'); return w.bottom > p.bottom + 1 || c.scrollHeight > c.clientHeight + 3 ? 'the last week ends at ' + Math.round(w.bottom) + ', the card at ' + Math.round(p.bottom) : null; }")
        if m: return f'month {i + 1}: {m}'
        page.evaluate("() => document.querySelector('.wov .cnav.nx').click()"); page.wait_for_timeout(700)


@guard('ipad-portrait')
def contact_buttons_are_never_cut_on_small_ipads(page):
    """2026-12-29: at 744 px "Email" was cut to "Em..." on contacts with three buttons."""
    for w in (744, 768, 820):
        page.set_viewport_size({'width': w, 'height': 1133}); _dash(page, '&pg=calls', 4500)
        m = page.evaluate("() => { const b = [...document.querySelectorAll('.mc-b span')].filter(e => { if (!e.offsetWidth) return false; const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().width > e.getBoundingClientRect().width + .6 || e.scrollWidth > e.clientWidth + 1; }); return b.length ? b.length + ' cut: ' + b[0].textContent : null; }")
        if m: return f'{w}: {m}'


@guard('desktop')
def monitors_keep_one_layout_and_near_switches(page):
    """2026-12-29: on monitors the four app tiles stay one row at every width, the widgets stand beside them only on an ultrawide (Ethan), Settings' rows are no wider than 660 px and Contacts' list takes the room in columns."""
    for w, h in ((1440, 900), (1900, 900), (2200, 900), (2600, 900), (3000, 900), (3840, 2160), (5120, 1440)):
        page.set_viewport_size({'width': w, 'height': h}); _dash(page)
        m = page.evaluate("""() => { const v = [...document.querySelectorAll('main .card')].map(e => e.getBoundingClientRect()).filter(r => r.width); if (new Set(v.map(r => Math.round(r.top))).size !== 1) return 'the app tiles stand in ' + new Set(v.map(r => Math.round(r.top))).size + ' rows';
          const side = [...document.querySelectorAll('.more .wg')].filter(e => e.offsetWidth)[0].getBoundingClientRect().left >= v[v.length - 1].right, uw = innerWidth >= 3000 && innerWidth >= 2 * innerHeight; if (side !== uw) return side ? 'the widgets stand beside the app tiles on a screen that is not an ultrawide' : 'an ultrawide does not have the widgets beside the app tiles'; return null; }""")
        if m: return f'{w}x{h}: {m}'
        if w >= 1900:
            page.evaluate("() => { shpcSettings(); }"); page.wait_for_timeout(700)
            r = page.evaluate("() => Math.round(document.querySelector('.sheet .bdy .lb + .grp').getBoundingClientRect().width)")
            if r > 660: return f'{w}x{h}: a Settings row is {r} px wide'
    _dash(page, '&pg=calls', 4500)
    n = page.evaluate("() => new Set([...document.querySelectorAll('.mc-gr .mc-c')].map(e => Math.round(e.getBoundingClientRect().left))).size")
    if n < 3: return f'5120: the contacts stand in {n} column(s)'


@guard('ipad-portrait')
def settings_switches_that_are_on_are_green_in_light(page):
    """2026-12-29: in Light every switch in Settings was grey, on or off."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.evaluate("() => localStorage.setItem('shpc_theme', 'light')"); _dash(page); page.evaluate("() => { shpcSettings(); }"); page.wait_for_timeout(900)
    r = page.evaluate("() => [...document.querySelectorAll('.sheet .dlauto[aria-checked=\"true\"] .tg')].map(e => getComputedStyle(e).backgroundColor)"); page.evaluate("() => localStorage.removeItem('shpc_theme')")
    if not r: return 'no switch is on'
    if any(c != 'rgb(5, 229, 175)' for c in r): return 'an on switch is ' + r[0]


_SEC = "i => { const b = [...document.querySelectorAll('#barRight.pnav .bbtn')].filter(e => e.offsetWidth); if (b[i]) b[i].click(); return !!b[i]; }"


@guard('iphone duo-out')
def pitch_section_menu_survives_a_turn(page):
    """2026-12-29: an iPhone or closed Duo turned sideways and back on a product page kept the sideways spot of the section menu: it stood off
    the right edge. Turned sideways, the Overview's next photo lay over half of it.
    Back upright the whole pill is on screen again; on its side the next-section arrow is there."""
    w, h = page.viewport_size['width'], page.viewport_size['height']; pitch(page, 'ocp', 5000)
    box = "() => { const r = document.querySelector('#barRight').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)]; }"
    a = page.evaluate(box); page.set_viewport_size({'width': h, 'height': w}); page.wait_for_timeout(2500)
    if not page.evaluate("() => { const e = [...document.querySelectorAll('.page.on .lpage>*>.nxa')].find(e => { const r = e.getBoundingClientRect(); return r.width && r.top >= 0 && r.bottom <= innerHeight; }); return !!e && getComputedStyle(e).display !== 'none' && +getComputedStyle(e).opacity > .1; }"): return 'sideways: no arrow to the next section'
    if page.evaluate("() => { const f = document.querySelector('#ocScroll .hgl-tr>figure'); return !!f && f.getBoundingClientRect().left < innerWidth - 4; }"): return 'sideways: the next photo lies over the page'
    n = page.evaluate("() => { const R = document.querySelector('#barRight').getBoundingClientRect(), M = document.querySelector('#burger').getBoundingClientRect(), k = [...document.querySelectorAll('#barRight .bbtn')].filter(b => { const r = b.getBoundingClientRect(); return r.left >= R.left - 1 && r.right <= R.right + 1; }).length; return k < 7 ? 'sideways: ' + k + ' sections in view' : Math.abs((R.top + R.bottom) / 2 - (M.top + M.bottom) / 2) > 2.5 ? 'sideways: the section menu is off the menu button\\u2019s line' : null; }")
    if n: return n
    page.set_viewport_size({'width': w, 'height': h}); page.wait_for_timeout(2500); b = page.evaluate(box)
    if b[0] < -1 or b[1] > w + 1: return f'turned back, the section menu runs from {b[0]} to {b[1]} of {w}'
    return f'turned back, the section menu is at {b}, it was at {a}' if max(abs(x - y) for x, y in zip(a, b)) > 3 else None


@guard('desktop')
def pitch_monitor_pages_keep_their_menus_and_products(page):
    """2026-12-29: on wide monitors Specs shrank the product and then turned it upside down (Outdoor and Doorbell Camera), and the section menu,
    Tiles switch and All Products stood in from the edges on some pages and at them on others, so they jumped at every page change."""
    for w, h in ((2560, 1440), (3840, 1080)):
        at = {}
        for p in ('ocp', 'dbcp'):
            page.set_viewport_size({'width': w, 'height': h}); page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art&sp3=0#go=' + p); page.wait_for_timeout(4500)   # (the still photo: the 3D view takes its place on a computer, specs_3d_view_turns_and_shuts_down)
            at[p] = page.evaluate("() => ['#barRight', '#tourBack', '#prodBtn'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return s === '#barRight' ? r.left : r.right; })")
            page.evaluate(_SEC, 2); page.wait_for_timeout(2500)
            m = page.evaluate("""() => { const s = document.querySelector('.page.on [data-t=specs]'); for (const i of s.querySelectorAll('img')) { let k = 1; for (let a = i; a && a !== s; a = a.parentElement) { const c = getComputedStyle(a); if (c.transform !== 'none') { const t = new DOMMatrix(c.transform); k *= Math.sign(t.d) * Math.hypot(t.a, t.b); } if (c.scale !== 'none') k *= parseFloat(c.scale); }
              const r = i.getBoundingClientRect(); if (r.width < 4 || r.right < 0 || r.left > innerWidth || +getComputedStyle(i).opacity < .1) continue; if (k < 0) return 'the product is upside down'; window.__sh = Math.max(window.__sh || 0, r.height); } return (window.__sh || 0) < innerHeight * .3 ? 'the product is ' + Math.round(window.__sh || 0) + ' px tall' : null; }""")
            if m: return f'{w} x {h} {p} Specs: {m}'
        if any(abs(x - y) > 2 for x, y in zip(*at.values())): return f'{w} x {h}: the menus jump between products: {at}'
        if at['ocp'][2] < w - 60: return f"{w} x {h}: All Products stands {w - at['ocp'][2]:.0f} px in from the edge"


@guard('duo duo-up iphone iphone-landscape duo-out ipad-portrait')
def pitch_outdoor_camera_sections_read_on_small_screens(page):
    """2026-12-29: Specs, Compare, History, Works With (its Smart Actions too), FAQs and Videos had words of 4 to 10 px on the Duo, iPhones and upright iPads:
    11 px and up in every section, and in Compare with a brand open."""
    small = """() => { const W = innerWidth, H = innerHeight, zoom = e => { let z = 1; for (let a = e; a && a.nodeType === 1; a = a.parentElement) { const c = getComputedStyle(a); if (c.scale !== 'none') z *= parseFloat(c.scale); if (c.transform !== 'none') { const t = new DOMMatrix(c.transform); z *= Math.hypot(t.a, t.b); } } return z; };
      const w = document.createTreeWalker(document.querySelector('.page.on'), 4); let n; while (n = w.nextNode()) { const t = n.textContent.trim(), e = n.parentElement; if (!t || e.closest('svg,style,script')) continue; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.right < 1 || r.left > W - 1 || r.bottom < 1 || r.top > H - 1) continue;
        let o = 1; for (let a = e; a; a = a.parentElement) { const c = getComputedStyle(a); if (c.visibility === 'hidden') o = 0; o *= +c.opacity; } const f0 = parseFloat(getComputedStyle(e).fontSize); if (o < .05 || !f0) continue; const f = f0 * zoom(e); if (f < 10.9) return '"' + t.slice(0, 24) + '" is ' + f.toFixed(1) + ' px'; } return null; }"""
    pitch(page, 'ocp', 5000)
    for i, name in enumerate(('Specs', 'Compare', 'History', 'Works With', 'FAQs', 'Videos'), 2):
        if not page.evaluate(_SEC, i): return f'no {name}'
        page.wait_for_timeout(1900); m = page.evaluate(small)
        if m: return f'{name}: {m}'
    page.evaluate(_SEC, 3); page.wait_for_timeout(1500); page.evaluate("document.querySelector('#ocPick .dbcard:not(.me)').click()"); page.wait_for_timeout(2200); m = page.evaluate(small)
    return 'Compare, one brand: ' + m if m else None


@guard('iphone')
def pitch_in_between_widths_are_phones_or_tablets_whole(page):
    """2026-12-29: upright screens 500 to 599 wide drew the tablet layout in too little room (the section menu on the menu button and wordmark);
    at 601 x 900 and 900 x 700 About, Videos and Yard Sign ran together out of their pill; the home tiles ended in a row of other widths."""
    page.set_viewport_size({'width': 550, 'height': 800}); pitch(page, 'ocp', 4500)
    if not page.evaluate("document.documentElement.classList.contains('pp')"): return '550 x 800 is not the phone layout'
    for w, h in ((601, 900), (900, 700)):
        page.set_viewport_size({'width': w, 'height': h}); page.goto('about:blank'); pitch(page, 'home', 4500)
        m = page.evaluate("""() => { const p = document.querySelector('#homeX').getBoundingClientRect(), b = [...document.querySelectorAll('#homeX .bbtn')].map(e => { const g = document.createRange(); g.selectNodeContents(e.querySelector('span') || e); return g.getBoundingClientRect(); }); if (b.length < 3) return 'no About, Videos, Yard Sign';
          for (let i = 0; i < b.length; i++) { if (b[i].left < p.left + 1 || b[i].right > p.right - 1) return 'a name leaves the pill'; if (i && b[i].left < b[i - 1].right + 4) return 'the names run together'; } return null; }""")
        if m: return f'{w} x {h}: {m}'
    for w, h in ((390, 844), (461, 678)):
        page.set_viewport_size({'width': w, 'height': h}); page.goto('about:blank'); pitch(page, 'home', 4500)
        m = page.evaluate("() => { const R = {}; document.querySelectorAll('#allTiles .ht[data-k]').forEach(t => { const r = t.getBoundingClientRect(); (R[Math.round(r.top)] = R[Math.round(r.top)] || []).push(r.width); }); const ks = Object.keys(R).map(Number).sort((a, b) => a - b), s = ks.map(t => R[t].length).slice(-3); return s.some((n, i) => i && n < s[i - 1]) || ks.slice(-3).some(t => Math.max(...R[t]) - Math.min(...R[t]) > 2) ? 'the last rows hold ' + s.join(', ') + ' tiles' : null; }")
        if m: return f'{w} x {h} home: {m}'


@guard('iphone iphone-landscape duo duo-out ipad ipad-portrait')
def pitch_highlights_pictures_stand_clear(page):
    """2026-12-29: in the Outdoor Camera's Highlights, Online and Weather ran through the first row of tiles upright and had no picture at all on a
    sideways iPhone; Spotlight Tracking lost its camera upright. In Light the pictures made for black stand on one dark card with round
    corners, clear of every word and tile."""
    for look in ('dark', 'light'):
        if look == 'light': page.evaluate("localStorage.setItem('shpc_theme', 'light')"); page.goto('about:blank')
        pitch(page, 'ocp/feat', 5000)
        for i in (1, 5, 10, 11):
            page.evaluate("i => document.querySelectorAll('#ocmList button')[i].click()", i); page.wait_for_timeout(2200)
            m = page.evaluate("""([i, look]) => { const L = document.querySelector('#ocmList').getBoundingClientRect(), up = document.documentElement.matches('.pp,.ipp'), g = document.createRange(); g.selectNodeContents(document.querySelector('.page.on .ocm .dbm-h')); const h = g.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
              if (look === 'light') { const c = document.querySelector('#ltCard.on'), r = c && c.getBoundingClientRect(); if (!r || r.width < 100) return 'no dark card'; if (hit(r, L)) return 'the card is on the tiles'; if (hit(r, h)) return 'the card is on the words'; if (parseFloat(getComputedStyle(c).borderTopLeftRadius) < 16) return 'square corners'; if (r.right > innerWidth + 1 || r.bottom > innerHeight) return 'the card leaves the screen'; return null; }
              const m = document.querySelector('#ocmCard>img.on'); if (i >= 10) { const r = m.getBoundingClientRect(), s = getComputedStyle(m), d = parseFloat(s.getPropertyValue('--fd')), c = parseFloat(s.getPropertyValue('--fc')); if (d - c < 80) return 'no picture'; if (up && r.top + (d / m.offsetHeight) * r.height > L.top + 2) return 'the picture runs under the tiles'; if (r.top + (c / m.offsetHeight) * r.height > innerHeight * .6) return 'the picture is off the screen'; }
              if (i === 1 && up) { const c = getComputedStyle(m).clipPath, k = /inset\\(0(?:px)? 0(?:px)? 0(?:px)? ([\\d.]+)px/.exec(c); if (k && +k[1] > m.offsetWidth * .4) return 'the camera is cut away'; } return null; }""", [i, look])
            if m: return f'{look}, item {i + 1}: {m}'


@guard('ipad iphone')
def pitch_light_tiles_are_round_and_the_look_turns_with_the_page(page):
    """2026-12-29: in Light the home tiles had square corners where Dark has round ones; the Outdoor Camera went dark while its page still
    showed when the Doorbell Camera was opened. (Since 2026-12-30 the page keeps its light class under its opening photo, so nothing blinks:
    html.ltph and white words on the photo are what count.)"""
    pitch(page, 'home', 3000); page.evaluate("localStorage.setItem('shpc_theme', 'light')"); page.goto('about:blank'); pitch(page, 'home', 4500)
    m = page.evaluate("() => { for (const t of document.querySelectorAll('#allTiles .ht[data-k]')) { const c = getComputedStyle(t), g = t.querySelector('.lg'); if ((c.backgroundImage !== 'none' || !/, 0\\)$|transparent/.test(c.backgroundColor)) && parseFloat(c.borderTopLeftRadius) < 10) return t.dataset.k + ' is a square tile'; if (!g || parseFloat(getComputedStyle(g).borderTopLeftRadius) < 10) return t.dataset.k + ' has no round corners'; } return null; }")
    if m: return m
    page.goto('about:blank'); pitch(page, 'ocp', 4500)
    return page.evaluate("""async () => { const D = document.documentElement, o = document.querySelector('#p-ocp'), n = document.querySelector('#p-dbcp'); if (!D.classList.contains('lt')) return 'the Outdoor Camera is dark'; let bad = null; const look = () => { if (!D.classList.contains('lt') && n.classList.contains('pt-prep')) bad = 'dark before the new page shows'; };
      const w = new MutationObserver(look); w.observe(D, { attributes: true, attributeFilter: ['class'] }); go('dbcp'); look(); await new Promise(r => setTimeout(r, 1800)); w.disconnect(); if (bad) return bad; if (!D.classList.contains('ltph') && D.classList.contains('lt')) return 'the Doorbell Camera stays light'; const h = [...n.querySelectorAll('.lpage > [data-t=hero] :is(h1, h2, h3)')].find(e => e.offsetWidth), q = h && (getComputedStyle(h).color.match(/[\\d.]+/g) || []).map(Number); return !h ? 'the Doorbell Camera has no title' : Math.min(q[0], q[1], q[2]) < 200 ? 'the title on the Doorbell photo is dark: ' + getComputedStyle(h).color : null; }""")


FRS_WHERE = """() => { const s = document.querySelector('.board section.frcur'), n = [...document.querySelectorAll('.board nav a')].filter(a => /1\\.15/.test((a.querySelector('span > span') || { style: {} }).style.transform || '')).map(a => a.getAttribute('href').slice(1)).join();
  return [s && s.id, n, s ? Math.round(s.getBoundingClientRect().top) : null]; }"""


@guard('ipad-portrait iphone')
def recruit_turning_the_device_keeps_the_section(page):
    """2026-12-29: turning the iPad or iPhone on Opportunity lost the section (US salaries by age went to the title, Career Comparison to US
    salaries), the section menu marked the one before, and a section's link opened again in the same session landed on the section before it."""
    vp = page.viewport_size
    for sec, sid in (('#career-comparison', 'sec-career-comparison'), ('#products', 'sec-products')):
        frs_open(page, sec)
        for w, h, how in ((vp['height'], vp['width'], 'turned'), (vp['width'], vp['height'], 'turned back')):
            page.set_viewport_size({'width': w, 'height': h}); page.wait_for_timeout(2600); on, lit, top = page.evaluate(FRS_WHERE)
            if on != sid: return f'{how}, {sec} became {on}'
            if lit and lit != sid: return f'{how} on {sec}, the section menu marks {lit}'
            if abs(top) > 12: return f'{how}, {sec} stands {top} px off its place'
    for sec, sid in (('#us-salaries-by-age', 'sec-us-annual-salaries'), ('#career-comparison', 'sec-career-comparison'), ('#products', 'sec-products'), ('#products', 'sec-products')):
        page.goto(sweep.BASE + 'recruit/icon.png'); page.goto(sweep.BASE + 'recruit/index.html?art' + sec); page.evaluate("async () => { await FR.whenIdle(); }"); page.wait_for_timeout(1800)   # (same session: nothing cleared)
        on, lit, top = page.evaluate(FRS_WHERE)
        if on != sid: return f'the link to {sec} opened {on}'
        if abs(top) > 12: return f'the link to {sec} landed {top} px off its place'


@guard('iphone iphone-landscape')
def recruit_small_screens_have_no_tiny_text(page):
    """2026-12-29: on phones the page bar's names were 9.5 px, GUIDE 7.5 to 10, the sideways page names 9.3 and Create Custom Flow 6.9. 500 to
    599 wide took the iPad's page at half size (names of 6 px): any window whose shortest side is under 600 is a phone's."""
    vp = page.viewport_size; up = vp['height'] > vp['width']
    for w, h in ((vp['width'], vp['height']), (560, 800) if up else (900, 590)):
        page.set_viewport_size({'width': w, 'height': h}); frs_open(page, '#products')
        m = page.evaluate("""up => { if (!document.documentElement.classList.contains(up ? 'pph' : 'pland')) return 'not the phone layout';
          for (const e of document.querySelectorAll('#pfoot button span:not(.vh), #phdr .ph-p, .board [data-name="Header"] p.hot, .board [data-x="Guide button"], .board .pgflow .pgf-t, #sec-products .frpt .pl')) { if (!frs.see(e) || !e.textContent.trim()) continue;
            const x = frs.px(e); if (x < 10.75) return '"' + e.textContent.trim().slice(0, 24) + '" is ' + x.toFixed(1) + ' px'; if (e.closest('#pfoot') && e.scrollWidth > e.clientWidth + 1) return '"' + e.textContent.trim() + '" is cut off in the page bar'; }
          const t = document.querySelector('#sec-products .pcont [data-name="Section heading"] > div').getBoundingClientRect(), b = up && document.querySelector('#phdr .ph-sec').getBoundingClientRect(); if (b && t.top < b.bottom + 4) return 'the Products label touches the section list button'; return null; }""", up)
        if m: return f'{m} ({w}x{h})'


@guard('iphone iphone-landscape duo duo-up ipad-portrait')
def recruit_pilot_sections_clear_of_the_controls(page):
    """2026-12-29: in Products and US salaries by age, tiles, rows and the source line ran under the arrow, Create Custom Flow, the star, the
    menu pill, the section dots (side bar hidden) and the opened Duo's clock column; the salary bars were hairlines on phones."""
    vp = page.viewport_size; w, h = vp['width'], vp['height']; phone = min(w, h) < 600
    for rail in (('on',) if phone else ('on', 'off')):
        for sec, sid in (('#products', 'sec-products'), ('#us-salaries-by-age', 'sec-us-annual-salaries')):
            frs_open(page, sec, wait=500); page.evaluate("r => { localStorage.setItem('shpc_rail', r); }", rail); page.reload(); page.evaluate("async () => { await FR.whenIdle(); }"); page.wait_for_timeout(2400); page.evaluate(FRS_JS)
            m = page.evaluate("""([sid, duo, up, phone]) => { const S = document.getElementById(sid), words = [...S.querySelectorAll('.pcont *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && frs.see(e)).map(e => { const r = document.createRange(); r.selectNodeContents(e); let q = r.getBoundingClientRect(); const L = e.closest('[data-name="Income rows"]');
                  if (L) { const l = frs.R(L); if (q.top > l.bottom - 8) return null; } return { t: e.textContent.trim().slice(0, 24), l: q.left, r: q.right, a: q.top, b: q.bottom }; }).filter(Boolean);
              const over = (r, pad, what) => { const x = words.find(t => t.r > r.left + pad && t.l < r.right - pad && t.b > r.top + pad && t.a < r.bottom - pad); return x ? '"' + x.t + '" stands under ' + what : null; };
              if (!(phone && up)) for (const [q, what] of [['.board .pgflow', 'Create Custom Flow'], ['.secdn:not(.off) svg', 'the arrow'], ['.shpn-corner', 'the menu button'], ['.favw .fstar', 'the star']]) for (const e of document.querySelectorAll(q)) { if (!e.getBoundingClientRect().width || (q === '.shpn-corner' && !phone)) continue; const m = over(frs.R(e), 3, what); if (m) return m; }
              const box = [...S.querySelectorAll('.frpt, [data-name="Income chart"]')].map(frs.R), bot = Math.max(...box.map(r => r.bottom)), right = Math.max(...box.map(r => r.right)), left = Math.min(...box.map(r => r.left));
              if (!phone) { const n = document.querySelector('.secdn'), a = frs.R(n.querySelector('svg')); if (bot > a.top && !n.classList.contains('off')) return 'the content runs ' + Math.round(bot - a.top) + ' px into the arrow';
                if (up) { const d = [...document.querySelectorAll('.board nav a > span:first-child')].filter(e => frs.see(e)).map(e => frs.R(e).right); if (d.length && Math.max(...d) > left + 1) return 'the section dots stand on the content'; } }
              if (duo && right > innerWidth - 84) return "the content runs into the clock column (right edge at " + Math.round(right) + ')';
              const src = S.querySelector('[data-name="Income source"]'); if (src && !(phone && up)) { const r = document.createRange(); r.selectNodeContents(src); if (r.getBoundingClientRect().height > 22) return 'the source line takes two lines'; }
              const bar = S.querySelector('[data-name="Income chart"] > button > span'); if (bar && frs.R(bar).width < 2.5) return 'a salary bar is ' + frs.R(bar).width.toFixed(1) + ' px wide'; return null; }""", [sid, w == 859, h > w, phone])
            if m: return f'{m} ({sec}, side bar {rail})'


@guard('duo duo-up')
def recruit_duo_bottom_menu_covers_nothing(page):
    """2026-12-31: on the opened Duo with its section menu along the bottom, that menu covered the last row of Products and the source line of US
    salaries by age, and the next-section arrow blinked behind it. Both sections end above the menu and the arrow never meets it."""
    up = page.viewport_size['height'] > page.viewport_size['width']
    page.set_viewport_size({'width': 669, 'height': 951} if up else {'width': 867, 'height': 669})
    for bottom in (34, 0):
        for sec, q in (('products', '#sec-products .frpg'), ('us-salaries-by-age', '#sec-us-annual-salaries :is([data-name="Income chart"], [data-name="Income source"])')):
            duo_env(page, 'recruit/index.html?art', 300, top=82 if up else 0, bottom=bottom); page.evaluate("() => sessionStorage.clear()")
            duo_env(page, 'recruit/index.html?art#' + sec, 300, top=82 if up else 0, bottom=bottom); page.evaluate("async () => { await FR.whenIdle(); }"); page.wait_for_timeout(2500)
            m = page.evaluate("""q => { const R = e => e.getBoundingClientRect(), f = document.querySelector('#pfoot.on'); if (!f) return 'no section menu along the bottom'; const p = R(f), t = Math.min(p.top, f.offsetTop), e = [...document.querySelectorAll(q)].filter(x => R(x).height);
              if (!e.length) return 'the section did not open'; const b = Math.max(...e.map(x => R(x).bottom)); if (b > t) return 'the section menu covers ' + Math.round(b - t) + ' px of it';
              const a = [...document.querySelectorAll('.secdn:not(.gone):not(.off)')].map(x => R(x)).find(r => r.bottom > t); return a ? 'the arrow stands on the section menu' : null; }""", q)
            if m: return f'{sec}, bottom margin {bottom}: {m}'


@guard('desktop')
def recruit_salary_ages_take_more_columns_as_the_screen_widens(page):
    """2026-12-29: the ages stood in one column at 3440 wide and in four at 3840. They go 1, 2, 3, 4; and a window made wider keeps its section
    marked in the section menu."""
    got = []; frs_open(page, '#us-salaries-by-age')
    for w, h in ((1920, 1080), (2560, 1080), (3440, 1440), (3840, 1080)):
        page.set_viewport_size({'width': w, 'height': h}); page.wait_for_timeout(4200); got.append(page.evaluate("""() => { const L = [...document.querySelectorAll('[data-name="Income rows"] button')].map(e => Math.round(e.getBoundingClientRect().left)); return new Set(L).size; }"""))
        on, lit, top = page.evaluate(FRS_WHERE)
        if on != 'sec-us-annual-salaries' or lit != on: return f'at {w} wide the section menu marks {lit or "nothing"} on {on}'
    return None if got == [1, 2, 3, 4] else f'columns of ages at 1920, 2560, 3440, 3840: {got}'


@guard('ipad iphone')
def recruit_light_look_switches_in_one_go(page):
    """2026-12-29, Light: the page names jumped to white while the background was still light, a page opened light through a grey dip of its dark
    footage, and the Smart Hub, Smart Plug and MyQ Garage pictures had a white ring or dark edge lines made for the dark page."""
    frs_open(page, '#products', 'light')
    for k, q in (('shp2', 'img.pk'), ('plug', 'img.cp'), ('garage', 'img.cp')):
        c = page.evaluate("([k, q]) => getComputedStyle(document.querySelector('.frpt[data-pk=\"' + k + '\"] ' + q)).content", [k, q])
        if 'a_lt_' not in c and 'data:image/webp' not in c: return f'the {k} tile shows its dark-page picture in Light'
    m = page.evaluate("""() => { const g = (e, q) => getComputedStyle(e, q), ms = t => t.split(',').map(x => parseFloat(x) * (/ms/.test(x) ? 1 : 1000)); const veil = Math.max(...ms(g(document.querySelector('.pbsec[data-sid="sec-products"]'), '::after').transitionDuration));
      for (const e of document.querySelectorAll('.board [data-name="Header"] p.hot, #phdr .ph-p')) { if (!frs.see(e)) continue; const c = g(e), P = c.transitionProperty.split(',').map(x => x.trim()), i = P.indexOf('color'); if (i < 0) return 'the page names change colour at once, before the background';
        const D = ms(c.transitionDuration), W = ms(c.transitionDelay), a = W[i % W.length], z = a + D[i % D.length]; if (a < veil * .2 || z > veil) return 'the page names change colour from ' + a + ' to ' + z + ' ms, the background over ' + veil; }
      return null; }""")
    if m: return m
    lo = page.evaluate("""() => new Promise(done => { let lo = 1; const t0 = performance.now(); location.hash = 'us-salaries-by-age'; const f = () => { const L = [...document.querySelectorAll('.layer')].find(l => l.querySelector('#sec-us-annual-salaries') && !l.classList.contains('fr-prep')), v = L && L.querySelector('.pbsec.on[data-sid="sec-us-annual-salaries"]');
        if (v) lo = Math.min(lo, +getComputedStyle(v, '::after').opacity); if (performance.now() - t0 < 4500) requestAnimationFrame(f); else done(lo); }; f(); })""")
    return None if lo > .95 else 'US salaries by age opens on its dark footage and fades to light'


@guard('iphone duo-out')
def recruit_page_pill_matches_fast_pitch_and_never_moves(page):
    """Ethan 2026-12-29: Fast Recruit's bottom pill and icons follow Fast Pitch's section pill: dark, icons of one size, green for the page
    you are on. Why Vivint is the Vivint house exactly as the logo file draws it ("should not be altered or changed"). Choosing a page changes colours only (a bolder name used to change its width), and a Custom flow with fewer pages gets a
    shorter, centred pill instead of stretched buttons."""
    url = 'recruit/index.html?art#growth'
    if page.viewport_size['width'] == 461: duo_out(page, url)
    else: page.goto(sweep.BASE + url, timeout=60000)
    page.wait_for_selector('#pfoot.on button.cur', timeout=30000); page.wait_for_timeout(2500)
    page.evaluate("() => window.SHPMenuWake && SHPMenuWake()"); page.wait_for_timeout(700)   # (left alone the Duo's pill shrinks to .82 on purpose: duo_side_menu_steps_back_into_its_corner)
    house = [re.sub(r'\s+', '', d) for d in re.findall(r'<path d="([^"]+)"', (sweep.ROOT / 'pitch/assets/logo.svg').read_text())[:2]]
    if page.evaluate("() => [...document.querySelectorAll('#pfoot button:first-child svg path')].map(p => p.getAttribute('d'))") != house: return 'Why Vivint is not the Vivint logo as the logo file draws it'
    return page.evaluate("""() => { const f = document.getElementById('pfoot'), T = [...f.children], cs = getComputedStyle; if (T.length !== 4) return T.length + ' page buttons';
      const gl = cs(f).backdropFilter || cs(f).webkitBackdropFilter || '';   /* (the Duo's pills are frosted glass since 2026-12-30) */
      if (!(document.documentElement.classList.contains('shp-duo') ? /^rgba\\(52, 52, 56/.test(cs(f).backgroundColor) && /blur/.test(gl) : /^rgba?\\(28, 28, 28/.test(cs(f).backgroundColor))) return 'the pill is not the dark one: ' + cs(f).backgroundColor;
      if (cs(f.querySelector('.cur')).color !== 'rgb(5, 229, 175)') return 'the current page is not green';
      let last = null; for (const b of T) { const i = b.querySelector('svg'), s = b.querySelector('span'), n = s.textContent; if (!i) return n + ' has no icon'; const duo = document.documentElement.classList.contains('shp-duo'); if (i.getBoundingClientRect().width < (duo ? 18 : 20) || !duo && parseFloat(cs(s).fontSize) < 11) return n + ' is too small: ' + cs(s).fontSize + ', icon ' + i.getBoundingClientRect().width;
        const g = document.createRange(); g.selectNodeContents(s); const q = g.getBoundingClientRect(); const at = duo ? q.top : q.left; if (last && !duo && at - last.r < 11) return n + ' stands ' + (at - last.r).toFixed(1) + ' px from ' + last.n; last = { n, r: duo ? q.bottom : q.right }; }
      f.querySelectorAll('*').forEach(e => { e.style.transition = 'none'; });
      const R = () => [...f.querySelectorAll('button, svg, span')].map(e => { const r = e.getBoundingClientRect(); const g = document.createRange(); g.selectNodeContents(e); return [r.left, r.top, r.width, r.height, g.getBoundingClientRect().width]; }), a = R();
      for (const b of T) { T.forEach(x => x.classList.toggle('cur', x === b)); const c = R(); if (a.some((r, i) => r.some((v, k) => Math.abs(v - c[i][k]) > .3))) return 'choosing ' + b.textContent + ' moves or resizes the pill'; }
      for (const n of [3, 2, 1]) { f.lastElementChild.remove(); f.dataset.n = n; const r = f.getBoundingClientRect(), z = f.firstElementChild.getBoundingClientRect(), w = z.width;
        if (document.documentElement.classList.contains('shp-duo')) { if (z.height < 44 || Math.abs(innerWidth - (r.left + r.right) / 2 - 48) > 2) return n + ' pages: the upright pill is ' + (innerWidth - (r.left + r.right) / 2) + ' px from the edge, its buttons ' + z.height + ' px high'; continue; }   /* (upright, on iOS's clock line, 48 from the edge) */
        if (w < 80 || w > 112) return n + ' pages: buttons ' + Math.round(w) + ' px wide'; if (Math.abs(r.left - (innerWidth - r.right)) > 1) return n + ' pages: the pill is not centred'; }
      return null; }""")


@guard('iphone ipad')
def product_overview_icon_is_the_product(page):
    """Ethan 2026-12-29: the Overview button in each product's section menu shows that product itself, never the shared picture frame, and no two
    products look the same (Door and Window are one product)."""
    pitch(page, 'hub', 4000)
    return page.evaluate("""() => { const seen = {}, box = document.createElement('div'); box.innerHTML = NSVG('mon0'); const frame = box.firstElementChild.innerHTML;
      const L = [['hub'], ['ocp'], ['dbcp'], ['therm'], ...['icp', 'app', 'lock', 'garage', 'plug', ...SENS].map(k => ['prod', k])];
      for (const [p, id] of L) { cur = p; if (id) PR.id = id; barFor(p); const n = id || p, b = [...document.querySelectorAll('#barRight .bbtn')].find(x => x.textContent.trim() === 'Overview'), s = b && b.querySelector('svg');
        if (!s) return n + ' has no Overview icon'; if (s.innerHTML === frame) return n + ' shows the picture frame, not the product';
        const k = n === 'door' ? 'window' : n; if (seen[s.innerHTML] && seen[s.innerHTML] !== k) return n + ' has the same icon as ' + seen[s.innerHTML]; seen[s.innerHTML] = k; }
      const c = Object.keys(seen).length; return c < 19 ? 'only ' + c + ' different product icons' : null; }""")


@guard('iphone')
def a_close_while_the_3d_home_loads_says_it_was_loading(page):
    """2026-12-29 (Ethan: the 3D Home sometimes sticks while loading and nothing works): a rep then swipes the app shut and reopens
    it, which is reported as "closed by itself". The report's 3D note must say the home was still loading and for how long
    (gl.ld, seconds; 0 once it has finished), so stuck loads can be told from real crashes."""
    page.route('**/pack.jpg*', lambda route: None)   # never answered: the home stays on its loading screen
    pitch(page, '3d', 9000)
    a = page.evaluate("() => { try { return JSON.parse(localStorage.getItem('shpf_alive') || 'null'); } catch (e) { return null; } }")
    if not a or not a.get('g'): return 'the heartbeat note carries no 3D note'
    if not a['g'].get('ld') or a['g']['ld'] < 2: return f"the 3D note does not say the home was still loading ({a['g']})"


@guard('iphone')
def the_3d_home_prepares_itself_a_little_at_a_time(page):
    """2026-12-29 (Ethan: "when it's loading, sometimes it sticks and none of the buttons or other menus work"): the 3D Home made all
    its ~100 shaders and handed over its ~200 pictures inside its first frame, in one go. The frame shares the page's thread with Fast
    Pitch, so Tiles, the menus and the side bar were dead until that ended. They are now made a few at a time with a pause between
    (warmSliced), and the first frame finds them ready."""
    pitch(page, '3d', 7000)
    warm = False
    for _ in range(60):
        warm = page.evaluate("() => { const f = document.querySelector('#tour3d>iframe'); try { return !!(f && f.contentWindow.__warm); } catch(e) { return false; } }")
        if warm: break
        page.wait_for_timeout(1500)
    if not warm: return 'the 3D Home did not finish loading'
    page.wait_for_timeout(4000)
    r = page.evaluate("() => { const w = document.querySelector('#tour3d>iframe').contentWindow; return { st: w.__warmStat || null, all: (w.__tour.renderer.info.programs || []).length }; }")
    st = r['st']
    if not st or not st.get('done'): return 'the 3D Home still prepares everything inside its first frame (no step-by-step warm-up ran)'
    if st['n'] < 50 or st.get('tex', 0) < 100: return f"the warm-up only prepared {st['n']} shaders and {st.get('tex', 0)} pictures ahead of the first frame"
    if st['steps'] < 20: return f"the warm-up paused only {st['steps']} times: taps cannot get through"
    if r['all'] - st['n'] > 25: return f"{r['all'] - st['n']} shaders were still left for the first frame to make in one go"
    return None


@guard('iphone')
def a_3d_home_that_never_finishes_loading_leaves_a_way_out(page):
    """2026-12-29 (Ethan: the 3D Home stuck while loading and would not let him switch back to Tiles): with a file that never
    arrives, Tiles must answer at once and stop the load (the frame is let go, not kept 4 s); and a load that stops starts over once
    by itself, then shows Try again and Back to tiles, which goes back to the tiles."""
    page.route('**/pack.jpg*', lambda route: None)   # never answered
    pitch(page, '3d', 4000)
    if not page.evaluate("() => !!document.querySelector('#tour3d>iframe')"): return 'the 3D Home did not open'
    page.evaluate("() => document.querySelector('#hmode [data-hm=\"grid\"]').click()"); page.wait_for_timeout(700)
    r = page.evaluate("() => ({ f: !!document.querySelector('#tour3d>iframe'), on: document.querySelector('#hmode [data-hm=\"grid\"]').classList.contains('on'), d3: document.body.classList.contains('hd3') })")
    if not r['on'] or r['d3']: return 'Tiles did not answer while the 3D Home was loading'
    if r['f']: return 'leaving a 3D Home that is still loading did not stop the load (its frame was kept)'
    page.evaluate("() => { window.__lds = 0; new MutationObserver(() => { const f = document.querySelector('#tour3d>iframe'); if (f && !f.__w) { f.__w = 1; f.addEventListener('load', () => window.__lds++); } }).observe(document.querySelector('#tour3d'), { childList: true }); HOMEVIEW('3d'); }")
    back = False
    for _ in range(40):
        page.wait_for_timeout(1500)
        back = page.evaluate("() => { const f = document.querySelector('#tour3d>iframe'); try { return !!(f && f.contentDocument.querySelector('#ldBack')); } catch(e) { return false; } }")
        if back: break
    if not back: return 'a load that never finishes showed no "Back to tiles" within a minute'
    r = page.evaluate("() => { const d = document.querySelector('#tour3d>iframe').contentDocument; return { lds: window.__lds, retry: !!d.querySelector('#ldRetry') }; }")
    if r['lds'] < 2: return 'the stopped load did not start over once by itself before giving up'
    if r['lds'] > 2: return f"the stopped load started over {r['lds'] - 1} times (once is the rule)"
    if not r['retry']: return 'no "Try again" beside "Back to tiles"'
    page.evaluate("() => document.querySelector('#tour3d>iframe').contentDocument.querySelector('#ldBack').click()"); page.wait_for_timeout(700)
    r = page.evaluate("() => ({ on: document.querySelector('#hmode [data-hm=\"grid\"]').classList.contains('on'), d3: document.body.classList.contains('hd3') })")
    if not r['on'] or r['d3']: return '"Back to tiles" did not go back to the tiles'
    return None


def tour_ready(page):
    """The 3D Home open and finished loading: its frame, or None."""
    pitch(page, '3d', 7000)
    for _ in range(60):
        fr = next((f for f in page.frames if '/tour/' in f.url), None)
        try:
            if fr and fr.evaluate('!!(window.__warm && window.__demo && window.__tour)'): page.wait_for_timeout(1500); return fr
        except Exception: pass
        page.wait_for_timeout(1500)
    return None


@guard('ipad ipad-portrait duo duo-up')
def the_3d_home_done_button_stays_clear_of_the_side_bar_buttons(page):
    """2026-12-29 (Ethan): with the side bar hidden, Done in the iPhone emulator sat under the show button and Back. Done (and the hub's
    Trigger alarm beside it) never touches a side bar button, and sits in the same spot with the bar hidden or open."""
    page.add_init_script("try{ if(!sessionStorage.getItem('g_rl')){ sessionStorage.setItem('g_rl','1'); localStorage.setItem('shpc_rail','off'); sessionStorage.setItem('shpn_trail', JSON.stringify([{u:'../index.html?pick'}])); } }catch(e){}")
    fr = tour_ready(page)
    if not fr: return 'the 3D Home did not finish loading'
    JS = """() => { const f = [...document.querySelectorAll('iframe')].find(f => f.src.includes('/tour/')), b = f.getBoundingClientRect(), k = b.width/f.offsetWidth, D = f.contentDocument;
      const box = e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.right, r.bottom]; }, up = (e, w) => { for(let n = e; n; n = n.parentElement){ const c = w.getComputedStyle(n); if(c.display === 'none' || c.visibility === 'hidden' || +c.opacity < .3) return false; } return true; };
      const bar = [...document.querySelectorAll('button[class*=shpn-r]')].filter(e => up(e, window)).map(box).filter(r => r[2] - r[0] > 4);
      const mine = ['dmDone', 'dmAlarmB'].map(i => D.getElementById(i)).filter(e => e && up(e, f.contentWindow)).map(e => { const r = box(e); return [e.id, r[0]*k + b.x, r[1]*k + b.y, r[2]*k + b.x, r[3]*k + b.y]; }).filter(r => r[3] - r[1] > 4);
      const hit = mine.filter(m => bar.some(h => Math.min(m[3], h[2]) - Math.max(m[1], h[0]) > 1 && Math.min(m[4], h[3]) - Math.max(m[2], h[1]) > 1)).map(m => m[0]);
      return { hit, bar:bar.length, done:(mine.find(m => m[0] === 'dmDone') || [0, null])[1] }; }"""
    at = []
    for rail in ('hidden', 'open'):
        for what, js in (('iPhone', '__demo.enterApp()'), ('Smart Hub', '__demo.enterPanel()')):
            fr.evaluate('() => { ' + js + ' }'); page.wait_for_timeout(4500); r = page.evaluate(JS)
            if r['done'] is None: return f'no Done button in the {what} close-up (side bar {rail})'
            if not r['bar']: return f'no side bar buttons found (side bar {rail})'
            if r['hit']: return f"{' and '.join(r['hit'])} sits under a side bar button in the {what} close-up (side bar {rail})"
            at.append(r['done']); fr.evaluate('() => { __demo.leaveMode() }'); page.wait_for_timeout(1800)
        if rail == 'hidden': page.evaluate("() => document.querySelector('.shpn-rtg').click()"); page.wait_for_timeout(1500)
    if max(at) - min(at) > 2: return f'Done moves when the side bar opens or hides ({[round(a) for a in at]})'
    return None


@guard('ipad ipad-portrait iphone duo')
def the_3d_home_without_signal_says_so_and_has_a_way_back(page):
    """2026-12-31: opened without signal and without saved files the 3D Home was a blank white page on iPads and iPhones. Now a short message with Try again and
    Back to tiles stands there, never a white frame; signal coming back opens the house; and with the files saved the message never shows, however slow they come."""
    page.add_init_script("window.__off = 1; Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => !window.__off });")
    mode = {'m': 'gone'}
    def tour(r):
        if mode['m'] == 'gone': return r.abort()
        if mode["m"] == "slow": __import__("time").sleep(3)
        r.continue_()
    page.route('**/assets/tour/index.html*', tour); pitch(page, 'home', 3500)
    see = """() => { const m = document.querySelector('#tourMiss'), f = document.querySelector('#tour3d iframe'); return { msg: m ? m.innerText : '', white: !!f && getComputedStyle(f).opacity !== '0' && !(f.contentDocument && f.contentDocument.getElementById('loading')),
      small: m ? [...m.querySelectorAll('button')].filter(b => { const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.height < 43.5 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight || !b.contains(e); }).length : 0 }; }"""
    page.evaluate("HOMEVIEW('3d')"); page.wait_for_timeout(400)
    if page.evaluate(see)['white']: return 'a blank frame shows before the message'
    page.wait_for_timeout(2200); a = page.evaluate(see)
    if a['white']: return 'without signal the 3D Home is a blank white page'
    if 'No signal' not in a['msg'] or 'Back to tiles' not in a['msg']: return f"without signal no message with a way back ({a['msg']!r})"
    if a['small']: return 'a button of the message is too small, off the screen or covered'
    page.evaluate("() => [...document.querySelectorAll('#tourMiss button')].pop().click()"); page.wait_for_timeout(700)
    if page.evaluate("() => document.body.classList.contains('hd3') || !!document.querySelector('#tourMiss')"): return 'Back to tiles does not go back'
    page.evaluate("HOMEVIEW('3d')"); page.wait_for_timeout(2500)
    if not page.evaluate(see)['msg']: return 'the message did not come the second time'
    mode['m'] = 'ok'; page.evaluate("() => { window.__off = 0; dispatchEvent(new Event('online')); }")
    try: page.wait_for_function("() => { const f = document.querySelector('#tour3d iframe'); return f && f.contentDocument && f.contentDocument.getElementById('loading') && !document.querySelector('#tourMiss'); }", timeout=15000)
    except Exception: return 'signal came back and the 3D Home did not open'
    # saved on the device, no signal, and slow to come: never a message
    page.evaluate("() => HOMEVIEW('grid')"); page.wait_for_timeout(1200); mode['m'] = 'slow'
    page.evaluate("""async () => { const c = await caches.open('fp-guard'); await c.put(new URL('assets/tour/index.html', location.href).href, new Response('x')); window.__off = 1; window.__mm = 0;
      new MutationObserver(() => { if (document.querySelector('#tourMiss')) __mm++; }).observe(document.querySelector('#tour3d'), { childList: true }); HOMEVIEW('3d'); }""")
    page.wait_for_timeout(6000); r = page.evaluate("() => [__mm, !!(document.querySelector('#tour3d iframe').contentDocument || document).getElementById('loading')]"); page.evaluate("() => caches.delete('fp-guard')")
    if r[0]: return 'the message shows although the 3D Home is saved on the device'
    if not r[1]: return 'the saved 3D Home did not open'


@guard('ipad ipad-portrait iphone iphone-landscape duo duo-up duo-out')
def the_3d_home_day_night_switch_stands_in_the_bottom_right_corner(page):
    """2026-12-31 (Ethan): the 3D Home's day / night switch stands in the bottom right corner, on the line of the names along the bottom (the wordmark's, with the open Duo's
    side menu), over nothing, with a finger's room to tap, and a tap works. It used to float above the product row."""
    w, u = page.viewport_size['width'], 'pitch/index.html?art'
    if w == 461: duo_env(page, u, right=84, bottom=34)
    elif w == 669: duo_up(page, u)
    else: page.goto(sweep.BASE + u, timeout=60000); page.wait_for_timeout(3500)
    page.wait_for_function('() => window.HOMEVIEW', timeout=30000); page.evaluate("HOMEVIEW('3d')")
    try: page.wait_for_function("() => { const f = document.querySelector('#tour3d iframe'); return f && f.contentWindow.__warm; }", timeout=90000)
    except Exception: return 'the 3D Home did not finish loading'
    try: page.wait_for_function("() => { const l = document.querySelector('#tour3d iframe').contentDocument.querySelector('#loading'); return !l || l.classList.contains('done'); }", timeout=60000)   # (__warm comes before the loading screen has left: it still took every tap)
    except Exception: return 'the 3D Home loading screen never closed: ' + str(page.evaluate("() => { const d = document.querySelector('#tour3d iframe').contentDocument, r = d.querySelector('#dn').getBoundingClientRect(), i = d.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); return i && (i.id || i.className || i.tagName); }"))
    page.wait_for_timeout(1500)
    r = page.evaluate("""() => { const f = document.querySelector('#tour3d iframe'), F = f.getBoundingClientRect(), k = F.width / f.offsetWidth, d = f.contentDocument, R = q => { const r = d.querySelector(q).getBoundingClientRect(); return {l: F.left + r.left * k, t: F.top + r.top * k, r: F.left + r.right * k, b: F.top + r.bottom * k}; }, s = R('#dn'), H = document.documentElement.classList, out = [];
      const strip = H.contains('shp-strip'), P = q => { const e = document.querySelector(q); if (!e || getComputedStyle(e).visibility === 'hidden') return null; const r = e.getBoundingClientRect(); return r.width ? {l: r.left, t: r.top, r: r.right, b: r.bottom} : null; }, line = P('#barRight') || (strip && !H.contains('pp') ? P('#barlogo') : null), y = (s.t + s.b) / 2;
      if (line && Math.abs((line.t + line.b) / 2 - y) > 2) out.push(`it is ${Math.round((line.t + line.b) / 2 - y)} px off the line of the bottom items`);
      if (F.right - s.r > 22 && innerWidth > innerHeight * .4) out.push(`it is ${Math.round(F.right - s.r)} px from the right edge`); if (F.bottom - s.b > 40) out.push(`it is ${Math.round(F.bottom - s.b)} px from the bottom`);
      const hit = (n, o) => { if (o && o.l < s.r - 1 && o.r > s.l + 1 && o.t < s.b - 1 && o.b > s.t + 1) out.push('it covers ' + n); }; hit('the product row', R('#railIn')); hit('the tip', R('#hint')); for (const q of ['#barRight', '#barlogo', '#duoStrip', '#duoMore', '.shpn-rmn']) hit(q, P(q));
      for (const dy of [-15, 0, 20]) { const x = (s.l + s.r) / 2, e = document.elementFromPoint(x, y + dy); if (e !== f) { out.push('something of the page lies over it'); break; } const i = d.elementFromPoint((x - F.left) / k, (y + dy - F.top) / k); if (!i || !i.closest('#dn')) { out.push('a tap just above or below it misses it'); break; } }
      return {out, x: (s.l + s.r) / 2, y}; }""")
    if r['out']: return '; '.join(r['out'])
    was = page.evaluate("() => document.querySelector('#tour3d iframe').contentDocument.querySelector('#dn').getAttribute('aria-checked')"); page.mouse.click(r['x'], r['y']); page.wait_for_timeout(9000)
    if page.evaluate("() => document.querySelector('#tour3d iframe').contentDocument.querySelector('#dn').getAttribute('aria-checked')") == was: return 'a tap on it does nothing'


@guard('ipad ipad-portrait')
def the_3d_home_opens_in_the_apps_look_and_its_buttons_follow_the_house(page):
    """2026-12-30: the house opens in day when the app is light and in night when it is dark, and follows along until the switch is used. The product tiles, the
    show button and Back are light in a day house and dark in a night one, whatever the app's own look. The four top buttons are plain words, never pills, and
    nothing moves or changes size."""
    page.add_init_script("try{ if(!sessionStorage.__g){ sessionStorage.__g = 1; localStorage.setItem('shpc_theme','light'); localStorage.setItem('shpc_rail','off'); } }catch(e){}")
    fr = tour_ready(page)
    if not fr: return 'the 3D Home did not finish loading'
    lum = "c => { const m = (c.match(/[\\d.]+/g) || [0, 0, 0]).map(Number); return m.length > 3 && m[3] === 0 ? -1 : (m[0] + m[1] + m[2]) / 765; }"
    def look():
        a = fr.evaluate("""() => { const L = %s, g = e => getComputedStyle(e), box = e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); }, h = [...document.querySelectorAll('#dmHud .dmPill, #dmArm')], p = document.querySelector('#railIn .pi:not(.x):not([aria-current="true"])');
          return { day: __day.S.on, tile: L(g(p).backgroundColor), word: L(g(p).color), hud: h.length, pills: h.filter(e => L(g(e).backgroundColor) !== -1 || g(e).backgroundImage !== 'none' || g(e).boxShadow !== 'none').length, at: h.map(box).join('|') }; }""" % lum)
        b = page.evaluate("""() => { const L = %s; return [...document.querySelectorAll('.shpn-rtg')].filter(e => e.getBoundingClientRect().width).map(e => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return { bg: L(s.backgroundColor), fg: L(s.color), k: [r.width, r.height, s.borderRadius, s.backdropFilter || s.webkitBackdropFilter, getComputedStyle(e.querySelector('svg')).width, getComputedStyle(e.querySelector('svg')).strokeWidth].join() }; }); }""" % lum)
        return a, b
    def wait(day):
        for _ in range(60):
            if fr.evaluate('d => __day.S.on === d && !__day.S.busy && !__day.sun.run', day): page.wait_for_timeout(900); return True
            page.wait_for_timeout(500)
        return False
    def wrong(day, why):
        a, b = look()
        if a['day'] != day: return f'{why}: the house is not in ' + ('day' if day else 'night')
        if a['hud'] < 4 or a['pills']: return f"{why}: {a['pills']} of the {a['hud']} top buttons have a filled shape"
        if (a['tile'] > .8, a['word'] > .5) != (day, not day): return f'{why}: the product tiles do not follow the house {a}'
        if len(b) < 2: return f'{why}: the show button and Back are not both there'
        if len({x['k'] for x in b}) > 1: return f'{why}: the show button and Back do not match {b}'
        if any((x['bg'] > .8, x['fg'] > .5) != (day, not day) for x in b): return f'{why}: the show button and Back do not follow the house {b}'
    bad = wrong(True, 'app light')
    if bad: return bad
    at = look()[0]['at']
    page.evaluate("localStorage.setItem('shpc_theme', 'dark')")
    if not wait(False): return 'the house did not follow the app to dark'
    bad = wrong(False, 'app turned dark')
    if bad: return bad
    fr.evaluate("document.querySelector('#dn').click()")
    if not wait(True): return 'the switch did not bring the day'
    bad = wrong(True, 'app dark, switched to day by hand')
    if bad: return bad
    if look()[0]['at'] != at: return 'the top buttons moved or changed size'
    page.evaluate("localStorage.setItem('shpc_theme', 'light')"); page.evaluate("localStorage.setItem('shpc_theme', 'dark')"); page.wait_for_timeout(3000)
    if not fr.evaluate('__day.S.on && !__day.S.busy'): return 'a choice made with the switch did not hold'


@guard('ipad ipad-portrait iphone')
def every_product_close_up_shows_the_product(page):
    """2026-12-30: the garage controller got a cord down to an outlet, its close-up measured the cord's plug as part of the product, and showed bare wall with the
    controller out of view. Every product, opened from its tile in the 3D Home: once the camera rests, the product itself (not a cord, plug, plate or glow) is on
    the screen, near the middle of the open part, big enough to see, and nothing stands in front of it."""
    fr = tour_ready(page)
    if not fr: return 'the 3D Home did not finish loading'
    bad = []; seen = []
    for k in fr.evaluate("() => __tour.PRODUCTS.filter(p => p.model).map(p => p.k)"):
        fr.evaluate("k => { __tour.state.idleAt = 1e12; __tour.focus(k); }", k); last = None
        for _ in range(40):
            page.wait_for_timeout(400); at = fr.evaluate("() => [...__tour.camera.position.toArray(), ...__tour.controls.target.toArray()].map(v => +v.toFixed(3)).join()")
            if at == last and _ > 3: break
            last = at
        r = fr.evaluate("""k => { const T = __tour, H = T.THREE, C = T.camera, p = T.byKey[k], M = [], pts = [], v = new H.Vector3(); C.updateMatrixWorld(true); p.model.updateWorldMatrix(true, true);
          p.model.traverse(o => { const m = [].concat(o.material || [])[0]; if (!o.isMesh || !o.visible || !o.geometry || o.userData.goof || o.userData.cshadow || !m || m.transparent || m.blending !== H.NormalBlending || /cord|cable/i.test(o.name) || o.geometry.type === 'TubeGeometry') return; M.push(o); });
          if (!M.length) return 'has no body to look at'; let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
          for (const o of M) { const a = o.geometry.attributes.position, st = Math.max(1, Math.floor(a.count / 150)); for (let i = 0; i < a.count; i += st) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).project(C); if (v.z > 1) return 'is behind the camera'; x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } }
          const W = innerWidth, h = innerHeight, w = (x1 - x0) / 2 * W, t = (y1 - y0) / 2 * h, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, big = Math.max(w / W, t / h);
          const all = [], mine = new Set(); p.model.traverse(o => mine.add(o)); T.scene.traverseVisible(o => { if (!o.isMesh || o.userData.cshadow) return; const m = [].concat(o.material)[0]; if (m && m.visible !== false && !(m.transparent && m.opacity < .5) && !(m.blending !== H.NormalBlending)) all.push(o); });
          const rc = new H.Raycaster(); let hit = 0, n = 0; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { rc.setFromCamera(new H.Vector2(cx + (x1 - x0) / 2 * i / 4, cy + (y1 - y0) / 2 * j / 4), C); const own = rc.intersectObjects(M, false)[0]; if (!own) continue; n++; const f = rc.intersectObjects(all, false)[0]; if (!f || mine.has(f.object) || f.distance > own.distance - .004) hit++; }
          const s = [cx, cy, big, n ? hit / n : 0].map(q => q.toFixed(2)).join(' ');
          if (Math.abs(cx) > .55 || Math.abs(cy) > .55) return 'is not near the middle (' + s + ')'; if (big < .1) return 'is tiny (' + s + ')'; if (n < 4 || hit / n < .6) return 'is hidden behind something (' + s + ')'; return '~' + s; }""", k)
        (seen if r[0] == '~' else bad).append(k + ' ' + r)
    if len(seen) + len(bad) < 18: bad.append(f'only {len(seen) + len(bad)} products found')
    if bad: print('     fine:', '; '.join(seen))
    return '; '.join(bad) or None


@guard('ipad')
def every_product_touches_what_it_is_mounted_on(page):
    """2026-12-30: the Smart Lock stood 2 cm in front of the front door (its place was set for a thicker door), and the Keypad, garage controller, Glass Break,
    cameras and Motion Sensor had small gaps. Looking along the wall, a few millimetres off it, every mounted product must be in the way; the lock on both faces
    of the door; the Motion Sensor reaches both walls of its corner. Also: the garage controller's cord ends in its plug in an outlet, only in the home."""
    page.goto(sweep.BASE + 'pitch/assets/tour/index.html?fb=76&art'); page.wait_for_function('() => window.__warm && window.__demo', timeout=90000); page.wait_for_timeout(1500)
    return page.evaluate("""() => { const T = __tour, H = T.THREE, V = (a, b, c) => new H.Vector3(a, b, c), rc = new H.Raycaster(), bad = []; T.scene.updateMatrixWorld(true);
      const mine = new Set(); for (const p of T.PRODUCTS) if (p.model) p.model.traverse(o => mine.add(o)); const rest = [];
      T.scene.traverseVisible(o => { if (!o.isMesh || mine.has(o) || o.userData.cshadow) return; const m = [].concat(o.material)[0]; if (m && m.visible !== false && !(m.transparent && m.opacity < .5)) rest.push(o); });
      const cast = (o, d, far, L) => { rc.set(o, d); rc.near = 0; rc.far = far; const side = new Map(); for (const m of L) for (const q of [].concat(m.material)) if (!side.has(q)) { side.set(q, q.side); q.side = H.DoubleSide; }
        const h = rc.intersectObjects(L, false); for (const [q, s] of side) q.side = s; return h; };
      const body = p => { const M = []; p.model.traverse(o => { const m = [].concat(o.material || [])[0]; if (o.isMesh && o.visible && !o.userData.cshadow && !(p.k === 'garage' && o.userData.goof) && m && !m.transparent) M.push(o); }); return M; };
      const LIM = { hub: 3, ocp: 4, ocspot: 5, dbcp: 3, lock: 3, garage: 3, therm: 3, keypad: 3, glass: 3, window: 3, smokeco: 3, fire: 3, water: 4, fob: 4, icp: 4 };
      for (const k in LIM) { const p = T.byKey[k], M = body(p), b = new H.Box3(); M.forEach(o => b.expandByObject(o)); const c = b.getCenter(V(0, 0, 0)), z = b.getSize(V(0, 0, 0));
        const n = p.flat || p.stand ? V(0, 1, 0) : Math.abs(p.view.x) >= Math.abs(p.view.z) ? V(Math.sign(p.view.x), 0, 0) : V(0, 0, Math.sign(p.view.z));
        for (const f of k === 'lock' ? [n, n.clone().negate()] : [n]) { const dep = Math.abs(f.x) * z.x + Math.abs(f.y) * z.y + Math.abs(f.z) * z.z, u = f.y ? V(1, 0, 0) : V(0, 1, 0), r = V(0, 0, 0).crossVectors(u, f), hu = (f.y ? z.x : z.y) / 2, hr = (Math.abs(r.x) * z.x + Math.abs(r.z) * z.z) / 2, at = [];
          for (const [i, j] of [[0, 0], [.5, .5], [-.5, .5], [.5, -.5], [-.5, -.5]]) { const h = cast(c.clone().addScaledVector(f, dep / 2 + .03).addScaledVector(u, hu * i).addScaledVector(r, hr * j), f.clone().negate(), dep + .5, rest)[0]; if (h) at.push(h.point.dot(f)); }
          if (!at.length) { bad.push(k + ': nothing behind it'); continue; } at.sort((a, b) => a - b); const w = at[at.length >> 1]; let hit = 0;
          for (let i = 0; i < 12; i++) { const a = i / 6 * Math.PI, d = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(r, Math.sin(a)), R = Math.hypot(hu, hr) + .05; if (cast(c.clone().addScaledVector(f, w + LIM[k] / 1000 - c.dot(f)).addScaledVector(d, R), d.negate(), R * 2, M).length) hit++; }
          if (hit < 9) bad.push(k + (f === n ? '' : ' (inside)') + ' stands off its surface'); } }
      { const b = new H.Box3(), v = V(0, 0, 0); body(T.byKey.motion).forEach(o => { const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) b.expandByPoint(v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld)); });
        if (Math.abs(b.max.x - 2.812) > .003 || Math.abs(b.min.z + 4.8) > .003) bad.push('the motion sensor does not touch both walls of its corner'); }
      const plug = T.scene.getObjectByName('myqPlug'), out = T.scene.getObjectByName('myqOutlet'), cord = T.scene.getObjectByName('myqCord');
      if (!plug || !out || !cord) bad.push('the garage controller has no cord, plug or outlet'); else { const P = new H.Box3().setFromObject(plug), O = new H.Box3().setFromObject(out), C = new H.Box3().setFromObject(cord);
        if (!P.intersectsBox(O)) bad.push('the garage plug is not in its outlet'); if (!C.intersectsBox(P)) bad.push('the garage cord does not reach its plug'); if (C.max.y < T.byKey.garage.pos.y - .05) bad.push('the garage cord does not reach the controller'); }
      const alone = new H.Box3().setFromObject(T.MODELS.garage()).getSize(V(0, 0, 0)); if (alone.x > .1 || alone.y > .1) bad.push('the garage controller on its own (Specs, PreView) still has a cord');
      return bad.length ? bad.join('; ') : null; }""")


@guard('ipad')
def the_door_sensor_stands_upright_across_the_gap_and_the_light_bars_shine(page):
    """2026-12-29 (Ethan): the Door & Window Sensor lay sideways on the back slider, both pieces on one side. It stands upright, the magnet on the
    frame, the sensor on the panel and moving with it. And the Thermostat, Keypad and Smart Hub each throw their light bar's cone, centred."""
    fr = tour_ready(page)
    if not fr: return 'the 3D Home did not finish loading'
    r = fr.evaluate("""() => { const T = __tour, Z = T.SLIDER, V = T.THREE.Vector3, B = o => { o.updateWorldMatrix(true, true); return new T.THREE.Box3().setFromObject(o); };
      const by = k => T.PRODUCTS.find(p => p.k === k).model; if(!Z || !by('window').userData.sensor) return { bad:'the sensor is not two pieces on a sliding panel' };
      const g = by('window'), s = g.userData.sensor, mag = g.children.find(c => c !== s && c.type === 'Group') || g.children.find(c => c !== s), a = B(s), m = B(mag), z = a.getSize(new V());
      const c0 = a.getCenter(new V()).x, m0 = m.getCenter(new V()).x; Z.open(.07); const c1 = B(s).getCenter(new V()).x, m1 = B(mag).getCenter(new V()).x; Z.open(0);
      const cone = {}; for(const k of ['hub', 'keypad', 'therm']){ const P = __demo.parts(k), w = P.barWash || (P.led && P.led.meshes[2]); cone[k] = w ? { x:w.position.x, on:w.visible && w.material.opacity > .2 && !!w.parent } : null; }
      return { tall:z.y > z.x*1.5, split:m0 < Z.seam && c0 > Z.seam, moves:Math.abs(c1 - c0 - .07) < .004 && Math.abs(m1 - m0) < .001, cone }; }""")
    if r.get('bad'): return r['bad']
    if not r['tall']: return 'the Door & Window Sensor is not upright'
    if not r['split']: return 'the magnet and the sensor are not on either side of the gap'
    if not r['moves']: return 'the sensor does not move with the sliding panel (or the magnet does)'
    for k, c in r['cone'].items():
        if not c: return f'{k} has no light under its bar'
        if abs(c['x']) > .003: return f'the light under the {k} is off centre'
        if k != 'therm' and not c['on']: return f'the light under the {k} is off'
    return None


@guard('ipad iphone')
def staff_can_change_everything_about_an_announcement_and_an_event(page):
    """Ethan, Dec 30 2026: announcements and calendar items are kept up to date in the app, by staff, with no developer. After posting, only an
    announcement's words could change; editing a built-in one took its dates off the calendar; an announcement's own date turned into a plain
    event when edited; and an admin fixing an event of someone else's organization shared it with everyone."""
    page.goto(sweep.BASE + 'recruit/proto.json'); page.evaluate("() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('shpc_pushask', '1'); localStorage.setItem('shpc_a2hs', '1'); }")
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(4000)
    page.evaluate("() => { localStorage.setItem('shpc_betaok', SHPData.me().id); document.querySelectorAll('.pz-sh.on').forEach(e => e.remove()); }")
    px = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
    top = "[...document.querySelectorAll('.pz-sh.on')].pop()"
    def form(set_js):
        page.wait_for_timeout(900)
        r = page.evaluate("() => { const s = %s; if (!s) return 'no form opened'; const f = s.querySelector('form'), q = x => s.querySelector(x), put = (n, v) => { const i = f.elements[n]; i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }; const r = (() => { %s })(); if (r) return r; f.requestSubmit(); }" % (top, set_js))
        page.wait_for_timeout(1500)
        return r or page.evaluate("() => { const s = %s; return s ? 'the form did not save: ' + ((s.querySelector('.pz-err.on') || {}).textContent || '') : null; }" % top)
    state = "async () => { const c = await SHPData.calendar(), a = await SHPData.announcements(); return { ev: c.events.map(e => [e.t, e.k, e.s, e.e, e.divs.join(), e.org || '', e.ann != null]), an: a.map(x => [x.title, x.body, x.aud + ':' + (x.div || ''), x.files.map(f => f.n).join()]) }; }"
    ann = "async t => { const a = (await SHPData.announcements()).filter(x => x.title === t)[0]; shpcAnnEdit(a); }"
    page.evaluate("() => { localStorage.setItem('shpd_ann2', '[]'); localStorage.setItem('shpd_cal', '[]'); }")
    page.evaluate("async u => { const r = await SHPData.post({ title: 'Kickoff', body: 'Old words', aud: 'all', files: [{ n: 'old.png', u: u, ty: 'image/png', sz: 1 }] }); await SHPData.calAdd({ t: 'Kickoff', k: 'post', s: '2027-02-03', e: '2027-02-03', ann: r.id }); }", px)
    # new words, date and audience, the picture gone
    page.evaluate(ann, 'Kickoff')
    m = form("if (f.elements.when.disabled || !/Feb 3/.test(f.elements.when.value)) return 'the date is not in the form (' + f.elements.when.value + ')'; if (!q('.pz-fi img')) return 'its picture is not in the form'; put('title', 'Big kickoff'); put('body', 'New words'); put('when', '2/10/2027 to 2/12/2027'); q('[data-aud=\"div:puma\"]').click(); q('[data-rm]').click();")
    if m: return m
    s = page.evaluate(state)
    if s['an'] != [['Big kickoff', 'New words', 'division:puma', '']]: return 'the announcement did not take the edit: %r' % s['an']
    if s['ev'] != [['Big kickoff', 'post', '2027-02-10', '2027-02-12', 'puma', '', True]]: return 'its date on the calendar did not follow: %r' % s['ev']
    # clear the date; nothing else moves
    page.evaluate(ann, 'Big kickoff'); m = form("put('when', '');")
    if m: return m
    s = page.evaluate(state)
    if s['ev'] or s['an'][0][2] != 'division:puma': return 'clearing the date left %r' % s
    # deleting one takes its date along; Undo brings both back
    page.evaluate(ann, 'Big kickoff'); m = form("put('when', '3/1/2027');")
    if m: return m
    page.evaluate("async () => { const a = (await SHPData.announcements())[0]; await SHPData.removeAnn(a); }")
    s = page.evaluate(state)
    if s['ev'] or s['an']: return 'a deleted announcement left %r' % s
    page.evaluate("async () => { const a = (await SHPData.annTrash())[0]; await SHPData.restoreAnn(a.id); }")
    s = page.evaluate(state)
    if len(s['ev']) != 1 or len(s['an']) != 1: return 'restoring it brought back %r' % s
    # a built-in one with four weeks keeps them all
    page.evaluate("() => { localStorage.setItem('shpd_ann2', '[]'); localStorage.setItem('shpd_cal', '[]'); }")
    page.evaluate("() => { __annOpen('race3'); }"); page.wait_for_timeout(900)
    page.evaluate("() => { const b = [...document.querySelectorAll('.story button')].find(x => /^edit/i.test((x.getAttribute('aria-label') || x.textContent).trim())); b.click(); }")
    m = form("if (!f.elements.when.hidden) return 'a race with four dates shows one date box'; put('body', 'Race three');")
    if m: return m
    s = page.evaluate(state)
    if len(s['ev']) != 4 or not all(e[1] == 'race' and e[6] for e in s['ev']) or len(s['an']) != 1 or not s['an'][0][3]: return 'editing a built-in race left %r' % s
    # an announcement's own date stays a Posts date when edited in Calendar, and someone else's organization event stays theirs
    page.evaluate("() => { localStorage.setItem('shpd_cal', JSON.stringify([{ id: 'c1', author: 'x', title: 'Theirs', kind: 'event', s: '2027-02-03', e: '2027-02-03', divs: [], org: 'someone' }, { id: 'c2', author: 'x', title: 'Mine', kind: 'post', s: '2027-02-04', e: '2027-02-04', divs: [] }])); }")
    for i, t in ((0, 'Theirs 2'), (1, 'Mine 2')):
        page.evaluate("async i => { const e = (await SHPData.calendar()).events[i]; shpcCalAdd(e.s, { id: e.id, key: 'x:' + e.id, t: e.t, k: e.k, s: e.s, e: e.e, divs: e.divs, org: e.org, aud: e.audName, ed: e.ed }); }", i)
        m = form("put('t', '%s');" % t)
        if m: return m
    s = page.evaluate(state)
    if [e[:6] for e in s['ev']] != [['Theirs 2', 'event', '2027-02-03', '2027-02-03', '', 'someone'], ['Mine 2', 'post', '2027-02-04', '2027-02-04', '', '']]: return 'editing in Calendar gave %r' % s['ev']
    return None


@guard('ipad')
def the_two_editor_switches_open_only_their_own_tool(page):
    """Dec 30 2026: a corporate employee with Manage all announcements or Manage the whole calendar edits that one for everyone, and is a rep
    everywhere else. Off (every rank to start), a rep has neither."""
    page.goto(sweep.BASE + 'recruit/proto.json'); page.evaluate("() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('shpc_pushask', '1'); localStorage.setItem('shpc_a2hs', '1'); }")
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(4000)
    look = "() => ({ ann: SHPData.annAll(), cal: SHPData.calAll(), post: SHPData.canPost(), all: SHPData.audiences().some(a => a.k === 'all'), plus: document.documentElement.classList.contains('shp-caled'), tile: !!window.shpcNewAnn, admin: SHPData.me().access.caps.perms || SHPData.me().access.caps.usage })"
    for on, want in (([], (0, 0, 0, 0, 0, 0, 0)), (['annall'], (1, 0, 1, 1, 0, 1, 0)), (['calall'], (0, 1, 0, 0, 1, 0, 0))):
        page.evaluate("async on => { SHPData.viewAs('owner'); for (const k of ['annall', 'calall']) await SHPData.setPerm(k, 'role:rep', on.includes(k) ? true : null); SHPData.viewAs('rep'); }", on)
        page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3500)
        g = page.evaluate(look)
        if tuple(int(bool(g[k])) for k in ('ann', 'cal', 'post', 'all', 'plus', 'tile', 'admin')) != want: return 'a rep with %s on gets %r' % (on or 'neither', g)
    page.evaluate("async () => { SHPData.viewAs('owner'); for (const k of ['annall', 'calall']) await SHPData.setPerm(k, 'role:rep', null); }")
    return None


@guard('ipad iphone')
def the_clear_button_never_sits_over_a_form_title(page):
    """2026-12-30: in a long form (Edit announcement) the title box's small clear x stayed on screen after its box scrolled away, on top of
    the form's own close button. It must show beside its box and go when the box scrolls out."""
    page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3000)
    page.evaluate("() => { localStorage.setItem('shpc_betaok', SHPData.me().id); document.querySelectorAll('.pz-sh').forEach(e => e.remove()); }")
    page.evaluate("async () => { await SHPData.post({ title: 'Guard', body: 'Words', aud: 'all' }); shpcAnnEdit((await SHPData.announcements())[0]); }"); page.wait_for_timeout(1000)
    page.evaluate("() => { const s = [...document.querySelectorAll('.pz-sh.on')].pop(); window._bd = s.querySelector('.bd'); _bd.style.maxHeight = '320px'; s.querySelector('input').focus(); }"); page.wait_for_timeout(500)
    on = "() => !!document.querySelector('.shpx.on')"
    if not page.evaluate(on): return 'the clear button does not show beside the title box'
    page.evaluate("() => { _bd.scrollTop = 9999; }"); page.wait_for_timeout(500)
    if page.evaluate("() => _bd.scrollTop") < 100: return 'the form jumps back up when you scroll the box you are typing in out of sight'
    return 'the clear button stays over the form after its box scrolled away' if page.evaluate(on) else None


@guard('duo-out duo')
def duo_swipe_to_a_lower_section_stays_there(page):
    """2026-12-31 (Ethan, on his Duo, closed and open, after v12.31.1): a swipe down to a lower section of Doorbell Camera Pro or Outdoor Camera Pro
    "bugged out": the page fell back to Overview. With iOS's clock column at the right, the code that runs pictures on behind it (#duoEdgeJs) looked at
    the page while it glided to the section (locked for the glide: overflow-y hidden), took it for a box that only clips and switched its scrolling
    off. The page that scrolls must stay the page that scrolls while it is locked, and a turn down must land on a lower section and stay there."""
    for go in ('ocp', 'dbcp', 'prod'):
        duo_out(page, 'pitch/index.html?art#go=' + go); page.wait_for_timeout(1500)
        if not page.evaluate("() => document.documentElement.classList.contains('shp-strip')"): return go + ': the clock column was not there to test'
        msg = page.evaluate("""async () => { const b = [...document.querySelectorAll('.page.on .lpage')].find(e => e.scrollHeight > e.clientHeight + 50 && e.getBoundingClientRect().width > 0);
          if (!b) return 'no page of sections showed'; const bad = () => getComputedStyle(b).overflowY === 'visible' || b.classList.contains('dxc');
          if (bad()) return 'the page cannot scroll at rest';
          b.style.overflowY = 'hidden'; dispatchEvent(new Event('resize')); let m = '';
          for (let i = 0; i < 32 && !m; i++) { await new Promise(r => setTimeout(r, 50)); if (bad()) m = 'locked for its glide, the page was switched to a box that cannot scroll (' + (i + 1) * 50 + ' ms)'; }
          b.style.overflowY = ''; return m; }""")
        if msg: return go + ': ' + msg
        rest = """async () => { const b = [...document.querySelectorAll('.page.on .lpage')].find(e => e.scrollHeight > e.clientHeight + 50 && e.getBoundingClientRect().width > 0); let y = -1, n = 0, lo = 1e9;
          for (let i = 0; i < 160 && n < 12; i++) { await new Promise(r => setTimeout(r, 50)); const t = Math.round(b.scrollTop); lo = Math.min(lo, t); n = t === y && !b.style.overflowY ? n + 1 : 0; y = t; } return [y, lo, getComputedStyle(b).overflowY]; }"""
        y0 = page.evaluate(rest)[0]; vp = page.viewport_size; page.mouse.move(vp['width'] * .4, vp['height'] * .5)
        for i in range(3):
            page.mouse.wheel(0, 260); y, lo, ov = page.evaluate(rest)
            if ov == 'visible': return f'{go}: after turn {i + 1} down the page cannot scroll any more'
            if lo < y0 - 4: return f'{go}: turn {i + 1} down fell back up to {lo}px (it stood at {y0}px)'
            if y < y0 + 200: return f'{go}: turn {i + 1} down did not land on a lower section ({y0}px -> {y}px)'
            y0 = y
    return None


@guard('iphone duo-out')
def a_section_taller_than_the_screen_scrolls_under_a_finger(page):
    """2026-12-31 (Ethan: "did you check that the scrolling isn't messed up on other screen sizes too?"): since v12.31.1 Outdoor Camera's History is taller than
    an iPhone's screen. A section clips (overflow hidden) and the app-wide overscroll-behavior none made it keep a finger's scroll to itself, so the page did not
    move at all inside it. Every section taller than the page must hand the scroll on (overscroll-behavior-y auto), without becoming a scroller itself, and
    the page must still stop dead at its own ends."""
    for go in ('ocp/hist', 'hub/hist', 'dbcp/hist'):
        if page.viewport_size['width'] > 420: duo_out(page, 'pitch/index.html?art&sp3=0#go=' + go)
        else: pitch(page, go)
        page.wait_for_timeout(1500)
        msg = page.evaluate("""() => { const b = [...document.querySelectorAll('.page.on .lpage')].find(e => e.scrollHeight > e.clientHeight + 50 && e.getBoundingClientRect().width > 0); if (!b) return 'no page of sections showed';
          if (getComputedStyle(b).overscrollBehaviorY !== 'none') return 'the page itself would rubber band at its ends';
          for (const c of b.children) { if (!c.offsetHeight || c.id === 'emuLayer') continue; const s = getComputedStyle(c), tall = c.offsetHeight > b.clientHeight + 40, name = c.dataset.t || c.className;
            if (tall && s.overflowY !== 'visible' && s.overflowY !== 'clip' && s.overscrollBehaviorY === 'none') return name + ' is taller than the screen (' + c.offsetHeight + ' of ' + b.clientHeight + ') and keeps the scroll of a finger to itself';
            if (/auto|scroll/.test(s.overflowY)) return name + ' became a scroller of its own'; }
          return ''; }""")
        if msg: return go + ': ' + msg
    return None


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('match', nargs='?', default=''); ap.add_argument('--root')
    a = ap.parse_args()
    if a.root: sweep.ROOT = Path(a.root).resolve()
    srv = sweep.serve(); fails = []; again = []; n = 0
    with sync_playwright() as pw:
        b = pw.webkit.launch()
        for name, sizes, f in GUARDS:
            if a.match.lower() not in name.lower(): continue
            for s in sizes:
                # one WebKit stops opening pages after 63 contexts (the 64th never sends its request, Dec 12 2026):
                # a fresh browser every 40 checks; every check still runs exactly as before
                if n and n % 40 == 0: b.close(); b = pw.webkit.launch()
                w, h, phone = SIZES[s]; n += 1
                # The test browser itself sometimes dies (a WebKit fault in its style matching, Dec 23 2026: 22 crash reports, all at the
                # same spot, on the live version too). Only then does the check start over, once, in a fresh browser, and the results say
                # so. A second crash fails, and anything a check finds wrong (or a timeout, or a script error) fails at once
                for go in (1, 2):
                    if s.startswith('desktop'): ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1)
                    else: ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, device_scale_factor=1, user_agent=sweep.UA_PHONE if phone else sweep.UA_IPAD)
                    dead = []; ctx.on('page', lambda p, d=dead: p.on('crash', lambda *_: d.append(1))); died = False
                    try: page = ctx.new_page(); page.set_default_timeout(20000); sweep.sign_in(page); msg = f(page)
                    except Exception as e:
                        why = str(e).split('\n')[0]; msg = 'guard crashed: ' + why
                        died = bool(dead or DIED.match(why) or not b.is_connected())
                    if not died: ctx.close(); break
                    try: b.close()
                    except Exception: pass
                    b = pw.webkit.launch()
                    if go == 1: again.append(f'{name} [{s}]'); print(f'RESTART {name} [{s}]: the test browser crashed ({why}); starting this check over once in a fresh browser')
                    else: msg = 'the test browser crashed twice: ' + why
                print(('FAIL ' if msg else 'ok   ') + f'{name} [{s}]' + (f': {msg}' if msg else ''))
                if msg: fails.append(f'{name} [{s}]: {msg}')
        b.close()
    srv.shutdown()
    print(f'{n} checks, {len(fails)} failed' + (f', {len(again)} started over after a test browser crash: ' + ', '.join(again) if again else ''))
    sys.exit(1 if fails else 0)


@guard('ipad ipad-portrait iphone')
def the_section_menu_steps_back_when_left_alone_and_wakes_on_a_touch(page):
    """2027-01-01: the screenshot check takes Fast Pitch's section menu (and the Bird's-eye button that goes with it) as it looks in use, because a
    picture was taken just about when it steps back. This is the check of the stepping back itself: 2 s after the last touch its icons are at half
    strength on an iPad on its side and .72 on an upright one (iPhones keep the menu along the bottom at full strength), and a touch brings it back."""
    w = page.viewport_size['width']; want = {1180: .5, 820: .72, 390: 1}[w]
    page.goto(sweep.BASE + 'pitch/index.html?art#go=dbcp/feat', timeout=60000); page.wait_for_timeout(5500)
    OP = """() => { const S = (e, top) => { let o = 1; for (; e && e !== top; e = e.parentElement) o *= +getComputedStyle(e).opacity; return +o.toFixed(2); }, r = document.querySelector('#barRight.pnav'), t = document.querySelector('#fpTools.on');
      const i = r && [...r.querySelectorAll('.bbtn:not(.on) .ic, .bbtn:not(.on) svg, .bbtn:not(.on) img')].find(e => e.getBoundingClientRect().width); return i ? [S(i, r.parentElement), t ? S(t, t.parentElement) : null, r.classList.contains('idle')] : null; }"""
    a = page.evaluate(OP)
    if not a: return 'the section menu is not on screen (test setup)'
    page.evaluate("() => document.querySelector('#barRight').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))"); page.wait_for_timeout(1000); b = page.evaluate(OP)
    page.wait_for_timeout(2400); c = page.evaluate(OP)
    for when, x in (('left alone', a), ('2 s after a touch', c)):
        if not x[2] or abs(x[0] - want) > .02: return f'the section menu {when} has its icons at {x[0]}, not {want}'
        if w > 500 and x[1] is not None and x[1] >= b[1]: return f"the Bird's-eye button does not step back with the menu {when}: {x[1]}"
    if b[2] or b[0] < .99: return f'a touch on the section menu does not bring it back to full strength: {b[0]}'


if __name__ == '__main__':
    main()

