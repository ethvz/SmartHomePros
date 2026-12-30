#!/usr/bin/env python3
"""Side bar guard: the iPad side bar must look exactly the same in the Dashboard, Fast Pitch and Fast Recruit, on every frame,
in both orientations. Ethan has had to re-fix bar stutter several times (Dec 2026); this check makes a regression fail loudly
before it ships (tools/githooks/pre-push runs it when nav/ or an app page changes; the demo sweep runs it too).

It opens the app in WebKit at several iPad sizes, switches Dashboard -> Pitch -> Recruit -> Dashboard -> Recruit -> Pitch by
tapping the bar, and records the bar on every animation frame from the first one of each page (its early copy included).
Every frame is compared with the settled bar: its box, every button's box, the label font (weight, size, and whether the
font file is loaded, since an unloaded font draws the labels invisible) and the button zoom. Any frame that differs, or a
frame with no bar at all, fails. The lit button, a pressed button and the download button (it floats and only shows in an app
that has something to download) are left out on purpose.

It then does the same for the bar with words on a computer (connect/desk/desk.js), with words, closed to icons and scrolled in a short
window, in WebKit (as Safari's Add to Dock web app) and in Chromium. Dec 28 2026: going to the Dashboard blinked on Ethan's Mac and this
check passed, because every size it opened was an iPad and it only looked at the iPad's bar.

Run:  ~/.shp-sweep/bin/python tools/railcheck.py            (all sizes)
      ~/.shp-sweep/bin/python tools/railcheck.py --quick    (one landscape + one portrait iPad size, and the upright Duo)
      ~/.shp-sweep/bin/python tools/railcheck.py --desk     (only the bar on a computer; add webkit or chromium for one engine)
Exit code 0 = pass, 1 = the bar moved / blinked, 2 = the check itself could not run.
"""
import json, os, socket, subprocess, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SIZES = [(1180, 820), (820, 1180), (1366, 1024), (1024, 1366), (1133, 744), (744, 1133), (669, 869)]
QUICK = [(1180, 820), (820, 1180), (669, 869)]
# the opened iPhone Duo (an iPhone with an iPad-sized window, so it gets the side bar), upright. Dec 11 2026: the bar's show button sat up in
# the status bar in Fast Pitch only and could not be tapped. (Sideways, 859x604, is not in the list yet: Fast Pitch's first frame draws the
# hide / show button 2px smaller with the bar open; add it once that is fixed.)
DUO = {(867, 669), (669, 869)}
UA_IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
UA_PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
ROUTE = ['pitch', 'recruit', 'home', 'recruit', 'pitch', 'home']

# runs in every page before its own scripts: keeps the test-only ?art sign-in across bar taps, then samples the bar every frame
INIT = r"""(() => { if (window !== top) return;
  if (!/[?&]art\b/.test(location.search) && /\/(index\.html)?$|\/(pitch|recruit)\//.test(location.pathname))
    history.replaceState(history.state, '', location.pathname + (location.search ? location.search + '&art' : '?art') + location.hash);
  const page = (location.pathname.match(/\/(pitch|recruit)\//) || [0, 'home'])[1];
  const sig = () => {
    const rs = [...document.querySelectorAll('.shpn-rail')].filter(r => { const cs = getComputedStyle(r); const b = r.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.01 && b.width > 0 && b.right > 1; });
    const R = v => Math.round(v), bx = e => { const q = e.getBoundingClientRect(); return [R(q.left), R(q.top), R(q.width), R(q.height)].join(','); };
    // the bar's own controls that live outside it: hide / show (in the bar's top spot when open) and the corner menu button (bar hidden)
    const out = (sel) => [...document.querySelectorAll(sel)].filter(e => { const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.01 && e.getBoundingClientRect().width > 0; }).map(bx).join(' + ') || 'none';
    const ctl = { toggle: out(':is(body, html) > .shpn-rtg:not(.shpn-rbk)'), menu: out(':is(body, html) > .shpn-rmn') };
    if (rs.length === 0) return { bars: 0, ctl };
    if (rs.length !== 1) return { bars: rs.length };
    const r = rs[0];
    const items = {};
    r.querySelectorAll('.shpn-rtop > *, .shpn-rapps .shpn-ra, .shpn-rbot > *').forEach(e => {
      if (e.classList.contains('shpn-rdl') || /\bpressed\b/.test(e.className) || e.getBoundingClientRect().height === 0) return;
      if (e.closest('.shpn-rscr') && getComputedStyle(e.closest('.shpn-rscr')).overflowY !== 'visible') return;   // (scrolling list: its own scroll)
      const k = e.getAttribute('data-ra') || e.getAttribute('aria-label') || e.className.split(' ').filter(c => c !== 'shpn-ron').join('.');
      items[k] = bx(e); });
    const rn = r.querySelector('.shpn-rn'); let font = '';
    if (rn) { const cs = getComputedStyle(rn); let ok = true; try { ok = document.fonts.check(cs.fontWeight + ' ' + cs.fontSize + ' "Vivint Sans"'); } catch (e) {}
      font = cs.fontWeight + ' ' + cs.fontSize + (ok ? '' : ' NOT-LOADED'); }
    // the labels as drawn: the same weight can come from a different font file in each app (thin in one, bold in another)
    r.querySelectorAll('.shpn-rapps .shpn-ra .shpn-rn').forEach(e => { const q = e.getBoundingClientRect(); if (q.height) items['label:' + e.textContent] = (Math.round(q.width * 4) / 4) + 'w'; });
    return { bars: 1, ctl, rail: bx(r), items, font, rz: getComputedStyle(document.documentElement).getPropertyValue('--shpn-rz').trim() || '1' };
  };
  const t0 = performance.now(); let n = 0;
  const tick = () => { n++; try { window.__rcFrame && window.__rcFrame(JSON.stringify({ page, t: Math.round(performance.now() - t0), s: sig() })); } catch (e) {}
    if (n < 600) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  window.__rcSig = sig;
})();"""

def duo_menu(p, B, frames):
    """The open Duo has no resting bar, so its buttons are checked while the menu is open: on every frame the bar comes out, stays and goes, in all
    three apps, each button keeps its place in the bar, and once out the bar is the same box with the same buttons."""
    bad, ref = [], None
    for u in ['index.html?pick&art', 'pitch/index.html?art', 'recruit/index.html?art']:
        p.goto(B + u); p.wait_for_timeout(3000); frames.clear(); n = u.split('/')[0].split('?')[0]
        for step in ('opening', 'closing'):
            if not p.evaluate("() => { const e = document.querySelector('body > .shpn-rtg:not(.shpn-rbk)'); if (e) e.click(); return !!e; }"): bad.append(n + ': no menu button'); break
            p.wait_for_timeout(1300)
            if step == 'opening':
                s = p.evaluate('() => window.__rcSig()')
                if s.get('bars') != 1: bad.append(n + ': the menu opened without the side bar'); break
                if ref is None: ref = s
                elif s != ref: bad.append(n + ' menu open: ' + str(diff(ref, s)))
        def inside(s):   # each button's place within the bar (the bar itself slides)
            x = int(s['rail'].split(',')[0]); return {k: (v if v.endswith('w') else ','.join([str(int(v.split(',')[0]) - x)] + v.split(',')[1:])) for k, v in s['items'].items()}
        for f in [f for f in frames if ref and f['s'].get('bars') == 1]:
            a, b = inside(ref), inside(f['s']); d = [k for k in a if k != 'Back' and (k not in b or any(abs(float(q.rstrip('w')) - float(r.rstrip('w'))) > 1 for q, r in zip(a[k].split(','), b[k].split(','))))]   # (Back fades in and out by itself; settled, it is compared above)
            if d: bad.append('%s menu +%dms: %s moved in the bar (%s, not %s)' % (n, f['t'], d[0], b.get(d[0]), a[d[0]])); break
        if not any(f['s'].get('bars') == 1 for f in frames): bad.append(n + ': no frame showed the bar')
    return bad


# a computer: (engine, width, height, bar, Add to Dock). 'scroll' = words, in a window too short for the list, left scrolled to its end
DESK = [('webkit', 1440, 860, 'words', True), ('webkit', 1440, 860, 'icons', True), ('webkit', 1180, 700, 'scroll', False),
        ('chromium', 1440, 860, 'words', False), ('chromium', 1440, 860, 'icons', False)]
DESK_ROUTE = ['pitch', 'home', 'recruit', 'home', 'pitch', 'recruit']
# Playwright can't open a Dock web app: answer the app's own questions the way one does
DOCK = r"""(() => { Object.defineProperty(navigator, 'standalone', { get: () => true, configurable: true }); const mm = window.matchMedia.bind(window);
  window.matchMedia = q => /display-mode: *standalone/.test(q) ? { matches: true, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} } : mm(q); })();"""
DESK_INIT = r"""(() => { if (window !== top) return;
  if (!/[?&]art\b/.test(location.search) && /\/(index\.html)?$|\/(pitch|recruit)\//.test(location.pathname))
    history.replaceState(history.state, '', location.pathname + (location.search ? location.search + '&art' : '?art') + location.hash);
  const page = (location.pathname.match(/\/(pitch|recruit)\//) || [0, 'home'])[1], R = Math.round;
  const seen = e => { const c = getComputedStyle(e), b = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > .01 && b.width > 0 && b.right > 1; };
  const bx = e => { const b = e.getBoundingClientRect(); return [R(b.left), R(b.top), R(b.width), R(b.height)].join(','); };
  const sig = () => { const bars = [...document.querySelectorAll('.shpd')].filter(seen); if (bars.length !== 1) return { bars: bars.length };
    const r = bars[0], c = getComputedStyle(r), items = {}, m = r.querySelector('.shpd-mid'), n = {};
    r.querySelectorAll('button, .shpd-l, .shpd-v, .shpd-me img').forEach(e => { if (!seen(e) || e.matches('.shpd-bk')) return;
      let k = (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().replace(/^(Open|Close) the side bar.*/, 'Hide / show'); n[k] = (n[k] || 0) + 1; if (n[k] > 1) k += ' ' + n[k];
      const s = getComputedStyle(e), t = e.querySelector('span'), q = t && t.getBoundingClientRect();
      items[k] = bx(e) + (e.matches(':hover') ? '' : ' ' + s.color + ' on ' + s.backgroundColor) + (q && q.width ? ' text ' + R(q.left) + '+' + R(q.width) : ''); });
    return { bars: 1, box: bx(r), look: c.backgroundColor + ' ' + c.fontWeight + ' ' + c.fontSize, fade: m ? getComputedStyle(m).webkitMaskImage : '', items }; };
  const t0 = performance.now(); let n = 0;
  const tick = () => { n++; /* (an observer's first call comes after every frame callback and before the paint: this is what gets drawn) */
    const o = new ResizeObserver(() => { o.disconnect(); try { window.__rcFrame && window.__rcFrame(JSON.stringify({ page, t: R(performance.now() - t0), s: sig() })); } catch (e) {} }); o.observe(document.documentElement);
    if (n < 600) requestAnimationFrame(tick); };
  requestAnimationFrame(tick); window.__rcSig = sig;
})();"""


def desk_diff(ref, s, lit=True):
    """lit=False leaves the colours out (another app's button is lit there)"""
    if s.get('bars') != 1: return 'no words or icons in the bar' if not s.get('bars') else '%d bars on screen at once' % s['bars']
    cut = (lambda v: v) if lit else (lambda v: (v or '').split(' rgb')[0])
    out = ['%s %s (should be %s)' % (k, s[k], ref[k]) for k in ('box', 'look', 'fade') if s[k] != ref[k]]
    out += ['%s: %s (should be %s)' % (k, s['items'].get(k, 'missing'), v) for k, v in ref['items'].items() if cut(s['items'].get(k)) != cut(v)]
    out += ['%s extra' % k for k in s['items'] if k not in ref['items']]
    return '; '.join(out[:4]) + (' and %d more' % (len(out) - 4) if len(out) > 4 else '')


def desk(pw, B):
    """the bar on a computer: every frame of every page shows the bar as it is once that page has settled, and every page settles the same"""
    fails = []; br = None; eng0 = None
    only = [e for e in ('webkit', 'chromium') if e in sys.argv]   # (--desk webkit: one engine)
    for (eng, w, h, mode, dock) in [d for d in DESK if not only or d[0] in only]:
        if eng != eng0:
            if br: br.close()
            br = getattr(pw, eng).launch(); eng0 = eng
        c = br.new_context(viewport={'width': w, 'height': h}, service_workers='block'); frames = []; bad = []; lost = []; name = '%s %dx%d %s%s' % (eng, w, h, mode, ' (Dock)' if dock else '')
        c.expose_function('__rcFrame', lambda j: frames.append(json.loads(j)))
        if dock: c.add_init_script(DOCK)
        p = c.new_page(); errs = []; p.on('pageerror', lambda e: errs.append(str(e))); p.on('requestfailed', lambda r: lost.append(r.url.split('/', 3)[-1] + ' ' + str(r.failure)) if '127.0.0.1' in r.url and r.resource_type in ('script', 'stylesheet') else None)
        settle = lambda: (p.wait_for_selector('.shpd.ready', timeout=30000), p.wait_for_timeout(1100))
        p.goto(B + 'index.html?pick&art'); settle()
        p.evaluate("""m => { const s = localStorage; s.setItem('shpc_dlsig', 'x'); s.setItem('shpc_a2hs', '1'); s.setItem('shpc_betaok', 'art-owner'); s.setItem('shpc_autodl', '0'); s.setItem('shpc_deskmin', m === 'icons' ? '1' : '0');
          const g = JSON.parse(s.getItem('shp_gate') || '{}'); s.setItem('shpc_deskrec', JSON.stringify({ u: g.u, l: ['pitch:hub', 'recruit:travel', 'recruit:history'], at: {} })); }""", mode)
        for u in ['pitch/index.html?art', 'recruit/index.html?art', 'index.html?pick&art']: p.goto(B + u); settle()   # (each page once, so the bar's copy is saved)
        c.add_init_script(DESK_INIT); p.goto(B + 'index.html?pick&art'); settle()
        if mode == 'scroll' and not p.evaluate("() => { const m = document.querySelector('.shpd-mid'); m.scrollTop = 9999; return m.scrollTop > 20; }"): bad.append('nothing to scroll at this size')
        p.wait_for_timeout(200); ref0 = p.evaluate('() => window.__rcSig()'); total = 0
        if ref0.get('bars') != 1 or len(ref0['items']) < 10: bad.append('the Dashboard has no bar to compare with')
        for tgt in ([] if bad else DESK_ROUTE):
            frames.clear(); p.evaluate("k => document.querySelector('.shpd.ready [data-k=\"' + k + '\"]').click()", tgt)
            try: p.wait_for_url((lambda u: '/pitch/' not in u and '/recruit/' not in u) if tgt == 'home' else (lambda u, t=tgt: '/%s/' % t in u), timeout=30000, wait_until='load'); settle()
            except Exception as e: bad.append('%s did not arrive: %s' % (tgt, str(e).split('\n')[0])); break
            ref = p.evaluate('() => window.__rcSig()'); d = desk_diff(ref0, ref, lit=False); mine = [f for f in frames if f['page'] == tgt]; total += len(mine)
            if d: bad.append('%s settled: %s' % (tgt, d))
            if not mine: bad.append('%s: no frames recorded' % tgt)
            for f in mine:
                d = desk_diff(ref, f['s'])
                if d: bad.append('%s +%dms: %s' % (tgt, f['t'], d))
        print('%s: %d frames, %s' % (name, total, 'OK' if not bad else '%d bad' % len(bad)))
        seen = set()
        for b in bad:
            k = b.split(' ', 1)[0] + b.split(': ', 1)[-1]
            if k not in seen: seen.add(k); fails.append('%s: %s' % (name, b))
        for e in errs[:3]: print('  page error:', e)
        for e in lost[:4]: print('  file not loaded:', e)
        c.close()
    if br: br.close()
    return fails


# (Python's own server queues 5 connections and drops the rest: Chromium asks for more at once, and a page then ran without some of its scripts)
SERVE = "import sys, socketserver, http.server as h; socketserver.TCPServer.request_queue_size = 256; h.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), h.SimpleHTTPRequestHandler).serve_forever()"


def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p


def diff(ref, s):
    if ref.get('bars') == 0:   # (bar hidden: no bar, and its show button and corner menu button in the same spots)
        if s.get('bars') != 0: return 'the hidden bar shows (%s)' % s.get('bars')
        return '; '.join('%s at %s (should be %s)' % (k, s['ctl'].get(k), v) for k, v in ref['ctl'].items() if s['ctl'].get(k) != v)
    if s.get('bars') != 1: return 'no bar on screen' if not s.get('bars') else '%d bars on screen at once' % s['bars']
    out = ['%s at %s (should be %s)' % (k, s['ctl'].get(k), v) for k, v in ref['ctl'].items() if s['ctl'].get(k) != v]
    if s['rail'] != ref['rail']: out.append('bar box %s (should be %s)' % (s['rail'], ref['rail']))
    if s['font'] != ref['font']: out.append('labels %s (should be %s)' % (s['font'] or 'none', ref['font']))
    if s['rz'] != ref['rz']: out.append('zoom %s (should be %s)' % (s['rz'], ref['rz']))
    for k, v in ref['items'].items():
        if k in s['items'] and s['items'][k] != v and not k.startswith('Back'):
            out.append('%s at %s (should be %s)' % (k, s['items'][k], v))
    for k in ref['items']:
        if k not in s['items'] and not k.startswith('Back'): out.append('%s missing' % k)
    for k in s['items']:
        if k not in ref['items'] and not k.startswith('Back'): out.append('%s extra' % k)
    return '; '.join(out)


def main():
    quick = '--quick' in sys.argv
    try:
        from playwright.sync_api import sync_playwright
        import silent   # (no sound)
    except ImportError:
        print('railcheck: needs Playwright (~/.shp-sweep/bin/python)'); return 2
    port = free_port()
    srv = subprocess.Popen([sys.executable, '-c', SERVE, str(port)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    B = 'http://127.0.0.1:%d/' % port
    fails = []; refs = {}
    try:
        time.sleep(0.6)
        with sync_playwright() as pw:
            if '--desk' in sys.argv: fails += desk(pw, B); return report(fails)
            br = pw.webkit.launch()
            for (w, h, mode) in [(w, h, m) for (w, h) in (QUICK if quick else SIZES) for m in ('on', 'off')]:
                c = br.new_context(viewport={'width': w, 'height': h}, has_touch=True, service_workers='block',
                                   user_agent=UA_PHONE if (w, h) in DUO else UA_IPAD)
                frames = []
                c.expose_function('__rcFrame', lambda j: frames.append(json.loads(j)))
                p = c.new_page()
                errs = []; p.on('pageerror', lambda e: errs.append(str(e)))
                p.goto(B + 'index.html?pick&art'); p.wait_for_timeout(2500)
                p.evaluate("()=>{localStorage.setItem('shpc_dlsig','x');localStorage.setItem('shpc_a2hs','1');localStorage.setItem('shpc_betaok','art-owner');localStorage.setItem('shpc_rail','%s');localStorage.setItem('shpc_autodl','0')}" % mode)
                # warm every page once so each has saved its layout for this size (a first-ever visit has nothing to copy)
                for u in ['pitch/index.html?art', 'recruit/index.html?art', 'index.html?pick&art']:
                    p.goto(B + u); p.wait_for_timeout(3000)
                c.add_init_script(INIT)
                p.goto(B + 'index.html?pick&art'); p.wait_for_timeout(3000)
                ref = json.loads(json.dumps(p.evaluate('() => window.__rcSig()')))
                want = 1 if mode == 'on' and (w, h) not in DUO else 0   # (the open Duo has no resting bar since 2026-12-30, whatever the saved setting says: it comes out with the menu)
                if ref.get('bars') != want:
                    fails.append('%dx%d bar %s: the Dashboard shows %s bars, not %d' % (w, h, mode, ref.get('bars'), want)); c.close(); continue
                frames.clear()
                bad = []
                for tgt in ROUTE:
                    sel = '.shpn-rhome' if tgt == 'home' else '[data-ra="%s"]' % tgt
                    ok = p.evaluate("(s)=>{const e=document.querySelector('body > .shpn-rail '+s); if(!e) return false; e.click(); return true}", sel)   # (works with the bar hidden too: a scripted tap)
                    if not ok: bad.append('could not tap %s' % tgt); break
                    # wait for the tapped app to arrive (a busy or slow machine can take well over 3 s), then the same settle time as
                    # before; every frame from its first one is still compared, so waiting longer never hides a bar that moves or blinks
                    at = (lambda u: '/pitch/' not in u and '/recruit/' not in u) if tgt == 'home' else (lambda u, t=tgt: '/%s/' % t in u)
                    try: p.wait_for_url(at, timeout=30000, wait_until='load')
                    except Exception: pass
                    p.wait_for_timeout(3200)
                    if ('/%s/' % tgt) not in p.url and not (tgt == 'home' and '/pitch/' not in p.url and '/recruit/' not in p.url):
                        bad.append('tapping %s landed on %s' % (tgt, p.url)); break
                for f in frames:
                    d = diff(ref, f['s'])
                    if d: bad.append('%s +%dms: %s' % (f['page'], f['t'], d))
                refs[(w, h, mode)] = ref
                # turning the iPad on each page: once settled, the bar matches the other orientation's bar exactly
                if (h, w, mode) in refs:
                    for u in ['index.html?pick&art', 'pitch/index.html?art', 'recruit/index.html?art']:
                        p.goto(B + u); p.wait_for_timeout(2500)
                        for (vw, vh, rr) in [(h, w, refs[(h, w, mode)]), (w, h, ref)]:
                            p.set_viewport_size({'width': vw, 'height': vh}); p.wait_for_timeout(1400)
                            d = diff(rr, p.evaluate('() => window.__rcSig()'))
                            if d: bad.append('%s turned to %dx%d: %s' % (u.split('/')[0].split('?')[0] or 'home', vw, vh, d))
                if (w, h) in DUO: bad += duo_menu(p, B, frames)
                pages = sorted(set(f['page'] for f in frames))
                print('%dx%d bar %s: %d frames over %s, %s' % (w, h, mode, len(frames), '/'.join(pages), 'OK' if not bad else '%d bad' % len(bad)))
                seen = set()
                for b in bad:
                    k = b.split(': ', 1)[-1]
                    if k in seen: continue
                    seen.add(k); fails.append('%dx%d bar %s: %s' % (w, h, mode, b))
                for e in errs[:3]: print('  page error:', e)
                c.close()
            br.close()
            fails += desk(pw, B)
    finally:
        srv.terminate()
    return report(fails)


def report(fails):
    if fails:
        print('\nSIDE BAR CHECK FAILED: the bar moved, resized or blinked while switching apps:')
        for f in fails[:40]: print('  ' + f)
        return 1
    print('SIDE BAR CHECK PASSED')
    return 0


if __name__ == '__main__':
    sys.exit(main())
