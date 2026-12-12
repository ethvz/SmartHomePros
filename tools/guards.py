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
import argparse, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent / 'sweep'))
import sweep
from playwright.sync_api import sync_playwright

SIZES = {'ipad': (1180, 820, False), 'ipad-portrait': (820, 1180, False), 'iphone': (390, 844, True),
         'duo': (859, 604, True),
         'duo-up': (604, 859, True)}   # (the opened iPhone Duo held upright: guards for it fake its tall status bar with duo_up())   # (the opened iPhone Duo held sideways: an iPhone at iPad size, as on Ethan's screenshot of Dec 11 2026)
GUARDS = []


def guard(sizes='ipad ipad-portrait iphone'):
    def add(f):
        GUARDS.append((f.__name__, sizes.split(), f)); return f
    return add


def pitch(page, where, wait=2500):
    page.goto(sweep.BASE + 'pitch/index.html?art#go=' + where); page.wait_for_timeout(wait)


# ---- guards -------------------------------------------------------------------------------------------------------------------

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
    """2026-12-11 (new): the Door counter's minimize button turns it into a pill floating over the app (nav/shpnav.js pillMake).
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


def duo_up(page, url, rail='off'):
    """Open url as the upright opened iPhone Duo's Home Screen app: its status bar is ~62pt tall across the top (Ethan's screenshot,
    Dec 11 2026). WebKit here reports no safe area, so the page's probe (Fast Pitch's safeBox) is told 62 and the nav's top row
    its matching spot (--shpn-rt, as nav/shpnav.css works it out from the safe area: 62 + 8)."""
    if not getattr(page, '_duoup', 0):
        page._duoup = 1
        page.add_init_script("""(() => { try { Object.defineProperty(navigator, 'standalone', { get: () => true }); } catch (e) {}
          const g = window.getComputedStyle; window.getComputedStyle = function (e, p) { const c = g.call(window, e, p);
            if (e && e.id === 'safeProbe') return new Proxy(c, { get(t, k) { if (k === 'paddingTop') return '62px'; const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; } });
            return c; }; })()""")
    page.evaluate("r => localStorage.setItem('shpc_rail', r)", rail)
    page.goto(sweep.BASE + url); page.wait_for_timeout(400)
    page.add_style_tag(content='html:root{--shpn-rt:70px}'); page.evaluate("() => dispatchEvent(new Event('resize'))"); page.wait_for_timeout(4500)


@guard('duo-up')
def duo_upright_side_bar_button_below_the_status_bar(page):
    """2026-12-11: on the opened iPhone Duo held upright, the side bar would not open from Fast Pitch. Fast Pitch alone moved the show /
    Back row up into the status bar (--shpn-rt 14px), where iOS keeps taps for itself. In every app, with the bar shown or hidden,
    the show / hide button and Back must sit below the status bar, in the same spot, and a tap on the button must open / close the bar."""
    for url in ('pitch/index.html?art', 'index.html?pick&art', 'recruit/index.html?art'):
        for rail in ('off', 'on'):
            duo_up(page, url, rail)
            msg = page.evaluate("""() => { const vis = e => e && getComputedStyle(e).display !== 'none' && +getComputedStyle(e).opacity > .05 && e.getBoundingClientRect().width > 0;
              const tg = document.querySelector('body > .shpn-rtg:not(.shpn-rbk)'), bk = document.querySelector('body > .shpn-rtg.shpn-rbk');
              if (!vis(tg)) return 'no show / hide button';
              for (const [e, n] of [[tg, 'the show / hide button'], [bk, 'Back']]) if (vis(e) && e.getBoundingClientRect().top < 69) return n + ' sits in the status bar (top ' + Math.round(e.getBoundingClientRect().top) + ')';
              return null; }""")
            if msg: return msg + ' in ' + url.split('?')[0] + ' (bar ' + ('shown' if rail == 'on' else 'hidden') + ')'
            b = page.locator('body > .shpn-rtg:not(.shpn-rbk)').bounding_box()
            page.touchscreen.tap(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2); page.wait_for_timeout(1200)
            on = page.evaluate("() => document.documentElement.classList.contains('shpn-railon')")
            if on != (rail == 'off'): return 'a tap on the show / hide button did not ' + ('open' if rail == 'off' else 'close') + ' the bar in ' + url.split('?')[0]
    return None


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
    for rail in ('on', 'off'):
        page.evaluate("r => localStorage.setItem('shpc_rail', r)", rail)
        page.goto(sweep.BASE + 'recruit/index.html?art&sim=ipad&safe=' + ('0,0,20,0' if duo else '24,0,20,0')); page.wait_for_timeout(4000)
        for hs, sec in (('commission-calculator', 'pay-scales'), ('override-calculator', 'override-calculator')):
            page.evaluate("a => { location.hash = '#' + a; }", hs); page.wait_for_timeout(3500)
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
              if (!sw.some(b => /Sales Rep|Management Group/.test(b.textContent))) return 'no Sales Rep / Leader switch found on ' + where;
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


@guard('ipad ipad-portrait duo')
def settings_and_menus_open_beside_the_side_bar(page):
    """2026-12-11: Settings opened from the side bar's photo sat partly under the bar on the Dashboard (the menu 8px under it, the
    Settings sheet's left edge cut off), and with the bar hidden (menu, then photo) the Dashboard's menu jumped to the top right
    corner. Fast Recruit's header menus (Why Vivint / Experience / Opportunity) opened under the bar or under the opened iPhone
    Duo's sideways clock / battery column. With the bar shown and hidden, the Dashboard menu must open 10px right of the bar, the
    same as in Fast Recruit, its Settings sheet must start right of the bar, and every Fast Recruit header menu stays between the
    bar and the right edge (left of that column on the Duo)."""
    w, h = page.viewport_size['width'], page.viewport_size['height']; duo = h < 700 and w > h
    for rail in ('on', 'off'):
        page.evaluate("r => localStorage.setItem('shpc_rail', r)", rail)
        tag = ' (side bar ' + ('shown' if rail == 'on' else 'hidden') + ')'
        pos = {}
        for app in ('index.html?pick&art', 'recruit/index.html?art'):
            page.goto(sweep.BASE + app); page.wait_for_timeout(3500)
            if rail == 'off': page.evaluate("() => document.querySelector('.shpn-rmn').click()"); page.wait_for_timeout(700)
            page.evaluate("() => document.querySelector('.shpn-rail .shpn-rme').click()"); page.wait_for_timeout(1600)
            r = page.evaluate("""() => { const e = document.querySelector('.shpn-emb.on'), d = e ? e.contentDocument : document, m = d && d.querySelector('.gmenu.on');
              const rl = document.querySelector('.shpn-rail'); if (!m || !rl) return 'Settings did not open';
              const ox = e ? e.getBoundingClientRect().left : 0, q = m.getBoundingClientRect(), rr = rl.getBoundingClientRect().right;
              if (rr < 10) return 'the side bar went away while Settings was open';
              return [Math.round(q.left + ox - rr), Math.round(q.bottom)]; }""")
            if isinstance(r, str): return app.split('?')[0] + ': ' + r + tag
            pos[app] = r
        a, b = pos.values()
        if a[0] != 10 or b[0] != 10: return 'Settings menu is %dpx (Dashboard) / %dpx (Fast Recruit) from the bar, not 10%s' % (a[0], b[0], tag)
        page.goto(sweep.BASE + 'index.html?pick&art'); page.wait_for_timeout(3500)
        if rail == 'off': page.evaluate("() => document.querySelector('.shpn-rmn').click()"); page.wait_for_timeout(700)
        page.evaluate("() => document.querySelector('.shpn-rail .shpn-rme').click()"); page.wait_for_timeout(900)
        page.evaluate("() => document.querySelector('.gmenu [data-m=settings]').click()"); page.wait_for_timeout(1200)
        r = page.evaluate("""() => { const s = document.querySelector('.sheet.on'); if (!s) return 'the Settings sheet did not open';
          const p = [...s.children].find(x => x.getBoundingClientRect().width > 200 && !x.classList.contains('scrim')), rr = document.querySelector('.shpn-rail').getBoundingClientRect().right;
          return p && p.getBoundingClientRect().left < rr + 4 ? 'the Settings sheet starts under the side bar' : null; }""")
        if r: return 'Dashboard: ' + r + tag
        page.goto(sweep.BASE + 'recruit/index.html?art#why-vivint'); page.wait_for_timeout(4000)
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
      const W = box.getBoundingClientRect(), y = W.top + W.height * .6, on = () => (box.querySelector('.htog button.on') || {}).textContent;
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
      const cells = []; for (let c = pf.nextElementSibling; c && !c.classList.contains('rl'); c = c.nextElementSibling) cells.push(c.querySelector('svg path') ? (c.querySelector('svg path').getAttribute('d').includes('M4') ? 'yes' : 'no') : '?');
      if (cells.join() !== 'yes,no,no') return 'Historical Photo Frame row should be yes / no / no, is ' + cells.join(' / ');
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
    kept = page.evaluate("""() => { const v = document.querySelector('.cards video.pv'); if (!v) return 'none';
      Object.defineProperty(v, 'readyState', { get: () => 4 }); Object.defineProperty(v, 'paused', { get: () => true });
      v.classList.add('on'); v.dispatchEvent(new Event('pause')); return v.classList.contains('on'); }""")
    if kept is not True: return 'a Dashboard tile clip paused by iOS dropped to its still (it blinks on every return)'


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


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('match', nargs='?', default=''); ap.add_argument('--root')
    a = ap.parse_args()
    if a.root: sweep.ROOT = Path(a.root).resolve()
    srv = sweep.serve(); fails = []; n = 0
    with sync_playwright() as pw:
        b = pw.webkit.launch()
        for name, sizes, f in GUARDS:
            if a.match.lower() not in name.lower(): continue
            for s in sizes:
                w, h, phone = SIZES[s]
                ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, device_scale_factor=1, user_agent=sweep.UA_PHONE if phone else sweep.UA_IPAD)
                page = ctx.new_page(); page.set_default_timeout(20000); sweep.sign_in(page); n += 1
                try: msg = f(page)
                except Exception as e: msg = 'guard crashed: ' + str(e).split('\n')[0]
                print(('FAIL ' if msg else 'ok   ') + f'{name} [{s}]' + (f': {msg}' if msg else ''))
                if msg: fails.append(f'{name} [{s}]: {msg}')
                ctx.close()
        b.close()
    srv.shutdown()
    print(f'{n} checks, {len(fails)} failed')
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()
