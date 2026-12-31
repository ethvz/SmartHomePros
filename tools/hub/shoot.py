"""Before and after pictures for the Dev Branch page and What's new (run by tools/hub.py with the test Python, which has Playwright and Pillow).
   shoot.py <artifact folder> <jobs.json>: each job = {key, v: live|next, go, on, do, wait, out}. The screen is the app's own page from the build, at the size
   and with the margins the demo gives that device, so before and after are the same screen. do = JavaScript run once the page is there."""
import json, mimetypes, os, sys
from playwright.sync_api import sync_playwright
from PIL import Image
import io
ROOT, JOBS = os.path.realpath(sys.argv[1]), json.load(open(sys.argv[2])); H = 'https://t.claudeusercontent.com/a/'
UA = {'m': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15', 'i': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', 'p': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15'}
DEV = {'ip up': (402, 874, 'phone', 'i', '402,874', '62,0,34,0'), 'ip side': (874, 402, 'phone', 'i', '402,874', '0,62,20,62'), 'pro side': (1376, 1032, 'tablet', 'p', '1032,1376', '32,0,20,0'), 'pro up': (1032, 1376, 'tablet', 'p', '1032,1376', '32,0,20,0'),
       'duo side open': (951, 669, 'tablet', 'i', '466,678', '0,84,34,0'), 'duo up open': (669, 951, 'tablet', 'i', '466,678', '82,0,34,0'), 'duo up': (466, 678, 'phone', 'i', '466,678', '0,84,34,0'), 'mac': (1440, 860, 'tablet', 'm', '1440,900', '0,0,0,0')}
PAGE = {'pitch': 'pitch/index', 'recruit': 'recruit/index', 'shp': 'index'}


def serve(rt):
    u = rt.request.url
    if u[:5] in ('blob:', 'data:', 'about'): return rt.continue_()
    f = os.path.realpath(os.path.join(ROOT, u[len(H):].split('?')[0].split('#')[0])) if u.startswith(H) else ''
    if not f.startswith(ROOT + os.sep) or not os.path.isfile(f): return rt.fulfill(status=404, body='')
    d = open(f, 'rb').read(); h = {'content-type': mimetypes.guess_type(f)[0] or 'application/octet-stream', 'accept-ranges': 'bytes'}; r = rt.request.headers.get('range')
    if not r: return rt.fulfill(status=200, headers=h, body=d)
    a, z = r.split('=')[1].split('-'); a = int(a or 0); z = min(int(z) if z else len(d) - 1, len(d) - 1); h['content-range'] = 'bytes %d-%d/%d' % (a, z, len(d)); rt.fulfill(status=206, headers=h, body=d[a:z + 1])


with sync_playwright() as p:
    b = p.webkit.launch()
    for j in JOBS:
        w, h, kind, ua, scr, safe = DEV[j['on']]; app, go = j['go'].split(':', 1); up = h > w
        c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1.5 if kind == 'phone' else 1, has_touch=ua != 'm', user_agent=UA[ua]); c.route('**/*', serve)
        c.add_init_script("if(top===window)window.name='shpsim&sim=%s&ua=%s&scr=%s&safe=%s'" % (kind, ua, scr, safe)); pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: None if 'ResizeObserver loop completed' in str(e) else errs.append(str(e)[:160]))   # (errs: that one is only a notice from the browser)
        pg.goto(H + 'app/index' + ('' if j['v'] == 'live' else '.next') + '.html?pick'); pg.wait_for_timeout(2500); pg.evaluate("localStorage.setItem('shpc_betaok', 'art-owner')" + (";localStorage.setItem('shpc_theme', 'light')" if j.get('lt') else '')); pg.goto('about:blank')   # (the Dashboard first: it signs the demo in)
        pg.goto(H + 'app/' + PAGE[app] + ('' if j['v'] == 'live' else '.next') + '.html' + ('?pick' if app == 'shp' else '') + ('#go=' if app == 'pitch' and go else '#' if go else '') + (go if app != 'shp' else ''))
        pg.wait_for_timeout(4000)
        if j['go'].startswith('pitch:3d'):   # errs (the house itself, never its loading screen: a busy Mac takes a while. A picture's name does not depend on lines that say errs)
            for _ in range(80):   # errs
                if any('/tour/' in f.url and f.evaluate('!!(window.__warm && window.__tour)') for f in pg.frames): break   # errs
                pg.wait_for_timeout(1500)   # errs
            else: raise SystemExit('shoot: the 3D Home did not finish loading: %s' % errs)
        if j.get('do'): pg.evaluate(j['do'])
        if j.get('hov'): pg.mouse.move(*j['hov']); pg.wait_for_timeout(900)   # errs (the mouse on that spot; only a picture that asks for it)
        pg.wait_for_timeout(j.get('wait') or 1200)
        if app != 'shp' and PAGE[app] not in pg.url: raise SystemExit('shoot: %s went to %s instead' % (j['go'], pg.url[len(H):]))
        if errs: raise SystemExit('shoot: the %s page has an error: %s' % (j['v'], errs[0]))
        im = Image.open(io.BytesIO(pg.screenshot())).convert('RGB')
        if j.get('box'): x, y, bw, bh = j['box']; im = im.crop((round(x * im.width), round(y * im.height), round((x + bw) * im.width), round((y + bh) * im.height)))   # only this part of the screen (0 to 1)
        s = min(1, (540 if up else 960) / im.width); im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS).save(j['out']); c.close()
    b.close()
