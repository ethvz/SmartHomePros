#!/usr/bin/env python3
"""Screenshot check: pictures every screen of the live version and of your change, and lists every screen that looks different.
A screen that changed but was not part of the task blocks shipping (tools/ship.sh) until it is fixed or Ethan OKs it.

  ~/.shp-sweep/bin/python tools/shotcheck.py --expect pitch-hub            compare this copy with what is live (origin/main)
  ... --expect pitch-hub,pitch-home                                        several screens may change (name parts, comma separated)
  ... --expect all                                                         a change meant to touch everything (still reported)
  ... --base <commit>                                                      compare with another version
  ... --apps pitch,recruit                                                 only these apps (default: the ones the change touches)

Screens are named <app>-<page>[-<tab>] (dash-top, pitch-hub-modes, recruit-why-vivint). Sizes: iPad landscape 1180x820, iPad portrait
820x1180, iPhone 390x844, in WebKit. Animations are run to their end; videos, canvases, frames and the Dashboard's timed slider are made invisible; content that
only moved by a pixel or two is not counted, so
only real differences count; a screen is captured twice for the live version and pixels that differ between those two are ignored.
The live version's pictures are kept per commit in ~/.shp-shots/<commit>/ (taken once, reused by every session).
Writes tools/sweep/last/shotcheck/index.html (before | after | difference for each changed screen) and exits 1 on unexpected changes.
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
CACHE = Path.home() / '.shp-shots'
OUT = ROOT / 'tools' / 'sweep' / 'last' / 'shotcheck'
SIZES = {'ipad': (1180, 820, False), 'ipad-portrait': (820, 1180, False), 'iphone': (390, 844, True)}
APPS = ('dash', 'pitch', 'recruit')
PIX = 28          # a pixel counts as changed when a colour channel moves more than this (0-255)
SHIFT = 2         # content that moved by up to this many pixels is not a change (layout rounding between runs)
MASK = 'video, canvas, iframe, .hfeat .fsl'   # moving pictures, and the Dashboard's featured slider that turns on a timer: made
# invisible (not painted over: a full-screen frame sits behind the apps on iPads, and a cover would hide everything in front of it)
MINPX = 100       # a screen counts as changed when more than this many pixels changed (one short word is several hundred)
FREEZE = """(() => { let s = 7; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const css = '*,*::before,*::after{animation-duration:1ms!important;animation-delay:-1ms!important;animation-iteration-count:1!important;'
    + 'transition-duration:1ms!important;transition-delay:0s!important;caret-color:transparent!important;scroll-behavior:auto!important}'
    + '%MASK%{visibility:hidden!important}';
  const add = () => { if (document.getElementById('__shotfreeze')) return; const st = document.createElement('style'); st.id = '__shotfreeze'; st.textContent = css; (document.head || document.documentElement).appendChild(st); };
  document.addEventListener('DOMContentLoaded', add); add(); })();""".replace('%MASK%', MASK)


def touched_apps(base, head='HEAD'):
    """Which apps a change can affect, from the files it changes."""
    files = subprocess.run(['git', '-C', str(ROOT), 'diff', '--name-only', base, head], capture_output=True, text=True).stdout.split()
    files += [l[3:] for l in subprocess.run(['git', '-C', str(ROOT), 'status', '--porcelain'], capture_output=True, text=True).stdout.splitlines()]
    apps = set()
    for f in files:
        if re.match(r'(nav/|dock\.js|manifest\.webmanifest|connect/poc/|connect/.*\.(css|js)$|fonts?/)', f): return set(APPS)
        if f.startswith('pitch/'): apps.add('pitch')
        elif f.startswith('recruit/') or f == 'tools/build.py': apps.add('recruit')
        elif f in ('index.html', 'sw.js') or f.startswith('connect/'): apps.add('dash')
    return apps


def capture_safe(job):
    try: return capture(job), None
    except Exception as e: return 0, f'{job[1]} {",".join(sorted(job[2]))} ({"live" if job[0] != str(ROOT) else "yours"}): {str(e).splitlines()[0][:160]}'


def capture(job):
    """One browser, one size, one copy of the app: pictures of every screen of the given apps. Runs in its own process."""
    root, size, apps, out = job
    sys.path.insert(0, str(HERE / 'sweep'))
    import sweep
    from playwright.sync_api import sync_playwright
    sweep.ROOT = Path(root); out = Path(out); out.mkdir(parents=True, exist_ok=True)
    w, h, phone = SIZES[size]; srv = sweep.serve(); B = sweep.BASE; n = 0
    def go(page, url, wait):   # a busy machine can be slow to load a page: try again before giving up
        for i in range(3):
            try: page.goto(url, timeout=60000); break
            except Exception:
                if i == 2: raise
        page.wait_for_timeout(wait)
    def snap(page, name):   # wait until the screen stops moving (count-ups, sliding timelines, page fades run in the page's code)
        nonlocal n
        kw = dict(animations='disabled')
        page.wait_for_timeout(250); last = page.screenshot(**kw)
        for _ in range(12):
            page.wait_for_timeout(350); cur = page.screenshot(**kw)
            if cur == last: break
            last = cur
        (out / (re.sub(r'[^\w.-]+', '_', name) + '.png')).write_bytes(last); n += 1
    with sync_playwright() as pw:
        b = pw.webkit.launch()
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, device_scale_factor=1,
                            user_agent=sweep.UA_PHONE if phone else sweep.UA_IPAD)
        ctx.add_init_script(FREEZE)
        page = ctx.new_page(); page.set_default_timeout(30000); go(page, B + 'index.html?pick&art', 2500)
        page.evaluate("() => { localStorage.setItem('shpc_dlsig', 'x'); localStorage.setItem('shpc_a2hs', '1'); }")
        if 'dash' in apps:
            go(page, B + 'index.html?pick&art', 3000); snap(page, 'dash-top')
            page.evaluate("() => scrollTo(0, innerHeight)"); page.wait_for_timeout(600); snap(page, 'dash-scrolled')
        if 'pitch' in apps:
            go(page, B + 'pitch/index.html?art', 4000); snap(page, 'pitch-home')
            pages = page.evaluate("() => [...document.querySelectorAll('[id^=\"p-\"]')].map(e => e.id.slice(2)).filter(p => p !== 'home')")
            for p in pages:
                try:
                    page.evaluate("p => { location.hash = '#go=' + p; }", p); page.wait_for_timeout(1400); snap(page, f'pitch-{p}')
                    tabs = page.evaluate("""() => [...document.querySelectorAll('#barRight button')].map(b => { const k = Object.keys(b.dataset).find(k => /tab$/i.test(k)); return k ? b.dataset[k] : null; }).filter(Boolean)""")
                    for t in tabs[1:]:
                        page.evaluate("t => { const b = [...document.querySelectorAll('#barRight button')].find(b => Object.values(b.dataset).includes(t)); if (b) b.click(); }", t)
                        page.wait_for_timeout(900); snap(page, f'pitch-{p}-{t}')
                except Exception as e: print(f'  {size} pitch-{p}: {str(e)[:120]}', file=sys.stderr)
                page.evaluate("() => { location.hash = '#go=home'; }"); page.wait_for_timeout(400)
        if 'recruit' in apps:
            go(page, B + 'recruit/index.html?art', 5000)
            proto = json.loads((Path(root) / 'recruit' / 'proto.json').read_text())
            for x in dict.fromkeys(sweep.slug(v['name']) for v in proto['artboards'].values() if v.get('name')):
                if not x: continue
                try:
                    page.evaluate("a => { location.hash = '#' + a; }", x)
                    try: page.wait_for_function("() => !window.FR || FR.snapshot().nav === 'idle'", timeout=8000)
                    except Exception: pass
                    page.wait_for_timeout(1200); snap(page, f'recruit-{x}')
                except Exception as e: print(f'  {size} recruit-{x}: {str(e)[:120]}', file=sys.stderr)
        b.close()
    srv.shutdown(); return n


def load(p):
    import cv2
    return cv2.imread(str(p))


def diff(a, b, noise=None):
    """How many pixels changed, and a picture of where."""
    import numpy as np
    if a is None or b is None or a.shape != b.shape: return 10 ** 9, None   # missing or a different size: changed
    a16, b16 = a.astype(np.int16), b.astype(np.int16); best = None
    for dy in range(-SHIFT, SHIFT + 1):          # a pixel only counts when nothing within SHIFT pixels of it matches
        for dx in range(-SHIFT, SHIFT + 1):
            m = np.abs(a16 - np.roll(b16, (dy, dx), axis=(0, 1))).max(axis=2)
            best = m if best is None else np.minimum(best, m)
    d = best > PIX
    if noise is not None and noise.shape == d.shape: d &= ~noise
    return int(d.sum()), d


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base', default='origin/main'); ap.add_argument('--expect', default='')
    ap.add_argument('--apps'); ap.add_argument('--sizes', default=','.join(SIZES)); ap.add_argument('--jobs', type=int, default=6)
    a = ap.parse_args()
    import numpy as np, cv2
    sha = subprocess.run(['git', '-C', str(ROOT), 'rev-parse', a.base], capture_output=True, text=True).stdout.strip()
    if not sha: sys.exit(f'shotcheck: unknown version {a.base}')
    apps = set(a.apps.split(',')) if a.apps else touched_apps(sha)
    if not apps:
        print('shotcheck: the change touches no screens (tools, docs or settings only): nothing to compare.'); return
    sizes = [s for s in a.sizes.split(',') if s in SIZES]
    expect = [e.strip().lower() for e in a.expect.split(',') if e.strip()]
    base_dir = CACHE / sha; tmp = Path(tempfile.mkdtemp(prefix='shotcheck-'))
    if OUT.exists(): shutil.rmtree(OUT)
    OUT.mkdir(parents=True)

    # the live version: its own clean copy, taken twice (noise mask), cached per commit
    jobs = []; wt = None
    missing = [(s, ap_) for s in sizes for ap_ in sorted(apps) if not (base_dir / 'done' / f'{s}-{ap_}').exists()]
    if missing:
        wt = tmp / 'base'
        subprocess.run(['git', '-C', str(ROOT), 'worktree', 'add', '-q', '--detach', str(wt), sha], check=True)
        for s, ap_ in missing:
            for run in ('a', 'b'): jobs.append((str(wt), s, {ap_}, str(base_dir / run / s)))
    for s in sizes: jobs.append((str(ROOT), s, apps, str(tmp / 'new' / s)))
    print(f'shotcheck: {", ".join(sorted(apps))} on {", ".join(sizes)}; live {sha[:7]}' + (' (pictures cached)' if not missing else ' (taking pictures of the live version too)'), flush=True)
    with ProcessPoolExecutor(max_workers=a.jobs) as ex: res = list(ex.map(capture_safe, jobs))
    total = sum(r[0] for r in res); failed = [r[1] for r in res if r[1]]
    if wt: subprocess.run(['git', '-C', str(ROOT), 'worktree', 'remove', '--force', str(wt)])
    if failed:   # nothing cached, nothing compared: an incomplete check must never pass
        for s, ap_ in missing:
            for f in list((base_dir / 'a' / s).glob(ap_ + '-*.png')) + list((base_dir / 'b' / s).glob(ap_ + '-*.png')): f.unlink()
        print('shotcheck: COULD NOT TAKE ALL THE PICTURES (the machine may be busy); run it again:'); [print('  ' + f) for f in failed]
        shutil.rmtree(tmp, ignore_errors=True); sys.exit(3)
    for s, ap_ in missing: (base_dir / 'done').mkdir(parents=True, exist_ok=True); (base_dir / 'done' / f'{s}-{ap_}').touch()

    # a check that cannot see is no check: say so when pictures come out (almost) one flat colour
    flat = [f'{p.parent.name}/{p.stem}' for p in sorted((tmp / 'new').glob('*/*.png')) if (lambda im: im is None or im.std() < 3)(cv2.imread(str(p)))]
    if flat: print(f'shotcheck: {len(flat)} pictures show almost nothing (flat colour): ' + ', '.join(flat[:8]) + (' ...' if len(flat) > 8 else ''))
    rows = []; unexpected = []
    for s in sizes:
        new = tmp / 'new' / s
        names = sorted({p.name for p in new.glob('*.png')} | {p.name for p in (base_dir / 'a' / s).glob('*.png')
                                                                if p.name.split('-')[0] in apps})
        for nm in names:
            A, A2, N = load(base_dir / 'a' / s / nm), load(base_dir / 'b' / s / nm), load(new / nm)
            _, noise = diff(A, A2)
            f, d = diff(A, N, noise)
            if f <= MINPX: continue
            scr = nm[:-4]; ok = 'all' in expect or any(e in scr.lower() for e in expect)
            key = f'{s}/{scr}'; rows.append((key, f, ok)); (unexpected if not ok else []).append(key)
            sub = OUT / s; sub.mkdir(exist_ok=True)
            if A is not None: cv2.imwrite(str(sub / f'{scr}.before.png'), A)
            if N is not None: cv2.imwrite(str(sub / f'{scr}.after.png'), N)
            if d is not None and N is not None:
                hl = (N * 0.35).astype(np.uint8); hl[d] = (40, 40, 255); cv2.imwrite(str(sub / f'{scr}.diff.png'), hl)
    shutil.rmtree(tmp, ignore_errors=True)

    html = ['<!doctype html><meta charset=utf-8><title>Screenshot check</title><style>body{font:14px -apple-system;background:#111;color:#eee;margin:20px}'
            'h2{font-size:15px;margin:28px 0 8px}.bad{color:#ff6b6b}.ok{color:#05e5af}img{width:32%;margin-right:1%;vertical-align:top;background:#222}</style>',
            f'<h1>Screenshot check</h1><p>{len(rows)} screens look different from the live version ({sha[:7]}); {len(unexpected)} were not part of the task.</p>']
    for key, f, ok in sorted(rows, key=lambda r: (r[2], -r[1])):
        s, scr = key.split('/')
        html.append(f'<h2 class={"ok" if ok else "bad"}>{"expected" if ok else "NOT EXPECTED"} · {scr} · {s} · {f if f < 10 ** 9 else 0} pixels changed</h2>'
                    + ''.join(f'<img src="{s}/{scr}.{k}.png">' for k in ('before', 'after', 'diff') if (OUT / s / f'{scr}.{k}.png').exists()))
    (OUT / 'index.html').write_text('\n'.join(html))
    (OUT / 'result.json').write_text(json.dumps({'base': sha, 'changed': [r[0] for r in rows], 'unexpected': unexpected}))
    print(f'shotcheck: {total} pictures; {len(rows)} screens changed, {len(unexpected)} not expected. Report: {OUT / "index.html"}')
    for key, f, ok in sorted(rows, key=lambda r: (r[2], -r[1])): print(f'  {"ok  " if ok else "NOT EXPECTED"} {key} ({f if f < 10 ** 9 else "new or missing"} pixels)')
    sys.exit(1 if unexpected else 0)


if __name__ == '__main__':
    main()
