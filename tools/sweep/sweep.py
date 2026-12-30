#!/usr/bin/env python3
"""Demo sweep: opens every section of the whole app (Dashboard, every Fast Pitch page and tab, the 3D Home, every Fast Recruit
section) on several iPad and iPhone sizes, in WebKit (Safari's engine) with touch, and in Chromium on an iPad for memory numbers.
It catches page crashes, script errors, files that fail to load (missing background images), broken images, Fast Recruit's
crash / safe mode and pages that come up blank.

  ~/.shp-sweep/bin/python tools/sweep/sweep.py            full sweep (about 15 minutes)
  ~/.shp-sweep/bin/python tools/sweep/sweep.py --quick    iPad landscape only
  ... --only recruit|pitch|dash                            one app

Writes tools/sweep/last/report.json and report.md; exits 1 when it found problems.
Setup once: python3 -m venv ~/.shp-sweep && ~/.shp-sweep/bin/pip install playwright && ~/.shp-sweep/bin/playwright install webkit chromium
"""
import argparse, re, functools, http.server, json, os, socketserver, sys, threading, time
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.append(str(Path(__file__).resolve().parents[1])); import silent   # no sound, here and in every tool that imports sweep

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'tools' / 'sweep' / 'last'
PORT = 0      # a free port, picked when the server starts
BASE = ''
DEVICES = [  # name, width, height, phone
    ('iPad landscape', 1180, 820, False),
    ('iPad portrait', 820, 1180, False),
    ('iPhone portrait', 390, 844, True),
    ('iPhone landscape', 844, 390, True),
    ('iPad mini portrait', 744, 1133, False),
    ('iPhone Duo open', 867, 669, True),   # (an iPhone UA at iPad size: the iPad layout with an iPhone's memory)
]
UA_IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
UA_PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
HEAP_LIMIT_MB = 350   # Chromium JS heap after a whole app; iPad Safari tabs die not far above this with images and video on top
NOISE = ('favicon', 'web3forms', 'supabase', 'pulse.vivint', 'google', 'ResizeObserver loop')


socketserver.TCPServer.request_queue_size = 256
socketserver.TCPServer.handle_error = lambda *a: None   # a browser dropping a request it no longer needs is not a problem


# counts window/document listeners still attached (with where they were added), to catch pages that never let go of them
LIS = """(() => { const live = new Map(); let n = 0; window.__lis = live;
  const A = EventTarget.prototype.addEventListener, R = EventTarget.prototype.removeEventListener;
  const key = (t, o) => t + '|' + (typeof o === 'object' ? !!(o && o.capture) : !!o);
  EventTarget.prototype.addEventListener = function (t, f, o) {
    if ((this === window || this === document) && f && !(o && o.signal && o.signal.aborted)) { let m = live.get(f); if (!m) live.set(f, m = {});
      const k = key(t, o); if (!m[k]) { m[k] = { t, at: (new Error().stack || '').split('\\n').slice(2, 4).join(' | ') }; if (o && o.signal) o.signal.addEventListener('abort', () => { delete m[k]; if (!Object.keys(m).length) live.delete(f); }); } }
    return A.call(this, t, f, o); };
  EventTarget.prototype.removeEventListener = function (t, f, o) {
    if ((this === window || this === document) && f) { const m = live.get(f); if (m) { delete m[key(t, o)]; if (!Object.keys(m).length) live.delete(f); } }
    return R.call(this, t, f, o); };
})();"""
LIS_TOP = """() => { const c = {}; let all = 0; for (const m of (window.__lis || new Map()).values()) for (const x of Object.values(m)) { all++; const k = x.t + ' @ ' + x.at.replace(/https?:\\/\\/[^/]+\\//g, '').replace(/\\s+/g, ' '); c[k] = (c[k] || 0) + 1; }
  return { all, top: Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 3) }; }"""
LIS_GROWTH = 40   # listeners added by one pass through every section and never removed


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def serve():
    socketserver.TCPServer.allow_reuse_address = True
    h = functools.partial(Quiet, directory=str(ROOT))
    global BASE
    s = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), h); s.daemon_threads = True
    BASE = f'http://127.0.0.1:{s.server_address[1]}/'
    threading.Thread(target=s.serve_forever, daemon=True).start(); return s


class Run:
    def __init__(self, engine, dev):
        self.engine, self.dev, self.where = engine, dev, 'start'
        self.issues, self.steps, self.heap = [], 0, {}

    def add(self, kind, msg):
        msg = str(msg)[:400]
        if any(n in msg for n in NOISE): return
        key = (kind, msg, self.where.split(' · ')[0])
        if any((i['kind'], i['msg'], i['where'].split(' · ')[0]) == key for i in self.issues): return
        self.issues.append({'kind': kind, 'msg': msg, 'where': self.where, 'device': self.dev[0], 'engine': self.engine})

    def watch(self, page):
        page.on('pageerror', lambda e: self.add('script error', e))
        page.on('console', lambda m: m.type == 'error' and self.add('console error', m.text))
        page.on('crash', lambda p: self.add('CRASH', 'the page crashed'))
        def resp(r):
            if r.status >= 400 and r.url.startswith(BASE): self.add('missing file', f'{r.status} {r.url[len(BASE):]}')
        page.on('response', resp)
        page.on('requestfailed', lambda r: r.url.startswith(BASE) and 'aborted' not in (r.failure or '').lower()
                and 'cancel' not in (r.failure or '').lower() and self.add('failed load', f'{r.url[len(BASE):]} ({r.failure})'))


CHECK = """() => {
  const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const broken = [...document.images].filter(i => i.complete && i.currentSrc && i.naturalWidth === 0 && vis(i)).map(i => i.currentSrc.replace(location.origin + '/', '')).slice(0, 5);
  const txt = (document.body && document.body.innerText || '').trim().length, els = document.querySelectorAll('body *').length;
  const fr = window.FR && FR.snapshot ? FR.snapshot() : null;
  return { broken, blank: txt < 3 && els < 20, safe: document.documentElement.classList.contains('safe'), frCrash: !!window.__frCrash,
           frState: fr ? [fr.page, fr.nav, fr.boot].join('/') : '', nodes: els };
}"""


def check(run, page, settle=0.0):
    if settle: page.wait_for_timeout(int(settle * 1000))
    run.steps += 1
    try: r = page.evaluate(CHECK)
    except Exception as e: run.add('CRASH', f'page stopped answering: {e}'); return False
    for b in r['broken']: run.add('broken image', b)
    if r['blank']: run.add('blank screen', 'nothing on screen')
    if r['safe']: run.add('safe mode', 'Fast Recruit fell back to safe mode (it thinks it crashed)')
    if r['frCrash']: run.add('CRASH', 'Fast Recruit reports it restarted after a crash')
    if r['nodes'] > 25000: run.add('heavy page', f"{r['nodes']} elements on the page")
    return True


def heap(run, page, label):
    if run.engine != 'chromium': return
    try:
        cdp = page.context.new_cdp_session(page); cdp.send('HeapProfiler.collectGarbage'); cdp.send('Performance.enable')
        m = {x['name']: x['value'] for x in cdp.send('Performance.getMetrics')['metrics']}
        dc = cdp.send('Memory.getDOMCounters')
        img = page.evaluate("() => Math.round([...document.images].filter(i => i.isConnected && i.complete && i.offsetParent).reduce((t, i) => t + i.naturalWidth * i.naturalHeight * 4, 0) / 1e6)")
        mb = round(m.get('JSHeapUsedSize', 0) / 1e6)
        run.heap.setdefault(label, {}).update({'heapMB': mb, 'nodes': dc['nodes'], 'documents': dc['documents'], 'listeners': dc['jsEventListeners'], 'shownImagesMB': img})
        fr = page.evaluate("() => [...document.querySelectorAll('iframe')].map(f => (f.className || 'frame') + ' ' + (f.getAttribute('src') || ''))")
        run.heap[label]['frames'] = fr
        if len(fr) > 3: run.add('memory', f"{label}: {len(fr)} frames kept in the page: {fr}")
        if img > 400: run.add('memory', f'{label}: {img} MB of decoded pictures on screen at once')
        if mb > HEAP_LIMIT_MB: run.add('memory', f'{label}: JS heap {mb} MB after the sweep (limit {HEAP_LIMIT_MB})')
    except Exception as e: run.heap[label] = {'error': str(e)[:120]}


def lis(run, page, label, l0):
    r = page.evaluate(LIS_TOP); grew = r['all'] - l0
    run.heap.setdefault(label, {})['listenerGrowth'] = grew
    if grew > LIS_GROWTH: run.add('memory leak', f"{label}: {grew} window/document listeners left behind after one pass; most from {r['top']}")


def sign_in(page):
    page.goto(BASE + 'index.html?pick&art', wait_until='load'); page.wait_for_timeout(2500)
    page.evaluate("() => { localStorage.setItem('shpc_dlsig', 'x'); localStorage.setItem('shpc_a2hs', '1'); localStorage.setItem('shpc_betaok', 'art-owner'); }")


def sweep_dash(run, page):
    run.where = 'Dashboard'; page.goto(BASE + 'index.html?pick&art', wait_until='load'); check(run, page, 3)


def sweep_pitch(run, page, quick):
    run.where = 'Fast Pitch · load'; page.goto(BASE + 'pitch/index.html?art', wait_until='load'); check(run, page, 4)
    pages = page.evaluate("() => [...document.querySelectorAll('[id^=\"p-\"]')].filter(e => e.classList.contains('page') || e.parentElement && e.parentElement.id === 'screen').map(e => e.id.slice(2))")
    if not pages: pages = page.evaluate("() => [...document.querySelectorAll('[id^=\"p-\"]')].map(e => e.id.slice(2))")
    l0 = page.evaluate(LIS_TOP)['all']
    for p in [x for x in pages if x not in ('home',)]:
        run.where = f'Fast Pitch · {p}'
        try:
            page.evaluate("p => { location.hash = '#go=' + p; }", p); check(run, page, 1.4)
            tabs = page.evaluate("""() => [...document.querySelectorAll('#barRight button')].map(b => { const k = Object.keys(b.dataset).find(k => /tab$/i.test(k)); return k ? b.dataset[k] : null; }).filter(Boolean)""")
            for t in tabs[1:]:
                run.where = f'Fast Pitch · {p} / {t}'
                page.evaluate("t => { const b = [...document.querySelectorAll('#barRight button')].find(b => Object.values(b.dataset).includes(t)); if (b) b.click(); }", t)
                check(run, page, 0.9)
        except Exception as e: run.add('CRASH', f'{e}'[:300])
        page.evaluate("() => { location.hash = '#go=home'; }"); page.wait_for_timeout(500)
    lis(run, page, 'Fast Pitch', l0)
    run.where = 'Fast Pitch · 3D Home'
    page.evaluate("() => { location.hash = '#go=3d'; }"); check(run, page, 6)
    if not quick:
        for k in page.evaluate("() => window.__tour && __tour.MODELS ? Object.keys(__tour.MODELS).slice(0, 12) : []"):
            run.where = f'Fast Pitch · 3D Home · {k}'
            page.evaluate("k => { try { __tour.focus(k); } catch (e) {} }", k); check(run, page, 1.6)
    heap(run, page, 'Fast Pitch')


def slug(n):
    return re.sub(r'^-|-$', '', re.sub(r'[^a-z0-9]+', '-', n.lower().replace('’', '')))


def sweep_recruit(run, page):
    run.where = 'Fast Recruit · load'; page.goto(BASE + 'recruit/index.html?art', wait_until='load'); check(run, page, 5)
    proto = json.loads((ROOT / 'recruit' / 'proto.json').read_text())
    aids = [slug(b['name']) for b in proto['artboards'].values() if b.get('name')]
    aids = list(dict.fromkeys(a for a in aids if a))
    l0 = page.evaluate(LIS_TOP)['all']
    for a in aids:
        run.where = f'Fast Recruit · {a}'
        try:
            page.evaluate("a => { location.hash = '#' + a; }", a)
            page.wait_for_function("() => !window.FR || FR.snapshot().nav === 'idle'", timeout=8000)
            check(run, page, 0.8)
        except Exception as e: run.add('CRASH', f'{e}'[:300])
    run.where = 'Fast Recruit · home'; page.evaluate("() => { location.hash = '#recruiting-home'; }"); check(run, page, 2)
    lis(run, page, 'Fast Recruit', l0)
    heap(run, page, 'Fast Recruit')
    return len(aids)


def one(pw, engine, dev, apps, quick):
    name, w, h, phone = dev
    b = getattr(pw, engine).launch()
    kw = dict(viewport={'width': w, 'height': h}, has_touch=True, device_scale_factor=2, user_agent=UA_PHONE if phone else UA_IPAD)
    if engine == 'chromium': kw['is_mobile'] = True
    ctx = b.new_context(**kw); ctx.add_init_script(LIS); page = ctx.new_page(); page.set_default_timeout(20000)
    run = Run(engine, dev); run.watch(page); counts = {}
    try:
        sign_in(page)
        if 'dash' in apps: sweep_dash(run, page)
        if 'pitch' in apps: sweep_pitch(run, page, quick)
        if 'recruit' in apps: counts['recruit sections'] = sweep_recruit(run, page)
    except Exception as e: run.add('CRASH', f'sweep stopped: {e}'[:400])
    finally:
        try: b.close()
        except Exception: pass
    return run, counts


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--quick', action='store_true'); ap.add_argument('--only', choices=['dash', 'pitch', 'recruit'])
    a = ap.parse_args(); apps = [a.only] if a.only else ['dash', 'pitch', 'recruit']
    devs = DEVICES[:1] if a.quick else DEVICES
    srv = serve(); t0 = time.time(); runs = []
    with sync_playwright() as pw:
        for d in devs:
            print(f'webkit · {d[0]} …', flush=True); runs.append(one(pw, 'webkit', d, apps, a.quick))
        print('chromium · iPad landscape (memory) …', flush=True); runs.append(one(pw, 'chromium', DEVICES[0], apps, a.quick))
    srv.shutdown()
    issues = [i for r, _ in runs for i in r.issues]
    # the side bar must be identical in every app on every frame (tools/railcheck.py): Ethan kept having to re-fix bar stutter
    if not a.only or a.only == 'dash':
        import subprocess
        print('side bar check …', flush=True)
        rc = subprocess.run([sys.executable, str(Path(__file__).resolve().parent.parent / 'railcheck.py')] + (['--quick'] if a.quick else []), capture_output=True, text=True)
        if rc.returncode != 0:
            issues.append({'kind': 'SIDE BAR', 'where': 'Dashboard / Pitch / Recruit switches', 'device': 'iPads', 'engine': 'webkit',
                           'msg': ' | '.join((rc.stdout + rc.stderr).strip().splitlines()[-12:])[:1500]})
    rep = {'at': time.strftime('%Y-%m-%d %H:%M'), 'minutes': round((time.time() - t0) / 60, 1), 'ok': not issues,
           'steps': sum(r.steps for r, _ in runs), 'runs': [{'engine': r.engine, 'device': r.dev[0], 'steps': r.steps, 'heap': r.heap, **c} for r, c in runs],
           'issues': issues}
    OUT.mkdir(parents=True, exist_ok=True); (OUT / 'report.json').write_text(json.dumps(rep, indent=1))
    md = [f"# Sweep {rep['at']} · {rep['steps']} screens · {rep['minutes']} min · {'all clear' if rep['ok'] else str(len(issues)) + ' problems'}", '']
    for r in rep['runs']: md.append(f"- {r['engine']} · {r['device']}: {r['steps']} screens" + (f" · heap {r['heap']}" if r['heap'] else ''))
    md.append('')
    for i in issues: md.append(f"- **{i['kind']}** · {i['where']} · {i['device']} ({i['engine']}): {i['msg']}")
    (OUT / 'report.md').write_text('\n'.join(md) + '\n'); print('\n'.join(md))
    sys.exit(0 if rep['ok'] else 1)


if __name__ == '__main__':
    main()
