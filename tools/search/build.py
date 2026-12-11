"""Builds connect/search.json, the index behind the Dashboard's search / ask pill.

Opens Fast Pitch and Fast Recruit in a headless browser (the sweep's server and sign-in) and records every Fast Pitch
page, product and tab, and every Fast Recruit section, with the words on it (so questions find their answers).
Dashboard places (calendar, contacts, door tracker, announcements...) are added by the page itself.

Run after changing Fast Pitch or Fast Recruit:  ~/.shp-sweep/bin/python tools/search/build.py
"""
import json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.chdir(ROOT); sys.path.insert(0, os.path.join(ROOT, 'tools', 'sweep'))
import sweep
from playwright.sync_api import sync_playwright

SKIP = {'home', 'preview', 'birdseye', 'prod', 'whatsnew', 'pricing'}
NAMES = {   # Fast Pitch pages whose first heading isn't a good name
    'verify': 'Verify', 'military': 'Military policy', 'playback': 'Video playback', 'compat': 'Compatibility', 'buyouts': 'Buyouts',
    'social': 'Social proof', 'psa': 'PSA', 'moves': 'Moves', 'protection': 'Protection plans', 'monitoring': 'Monitoring',
    'nrg': 'NRG', 'about': 'About Vivint', 'gives': 'Vivint Gives', 'map': 'Map', 'awards': 'Awards', 'sign': 'Sign up',
    'patents': 'Patents', 'packages': 'Packages & pricing', 'comparisons': 'Comparisons', 'reviews': 'Reviews', 'videos': 'Videos',
    'ai': 'AI detection', 'ocp': 'Outdoor Camera Pro', 'dbcp': 'Doorbell Camera Pro', 'hub': 'Smart Hub', 'therm': 'Smart Thermostat',
    'history': 'History', 'install': 'Install', '3d': '3D Home'}
MAXT = 6000

def clean(t): return re.sub(r'\s+', ' ', t or '').strip()

TXT = """function T(r){ if(!r) return ''; const o=[], w=document.createTreeWalker(r, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement && n.parentElement.closest('style,script,svg,noscript,template') ? 2 : 1 }); while (w.nextNode()) o.push(w.currentNode.nodeValue); return o.join(' '); }"""
VIS = """()=>{ """ + TXT + """ const v=[...document.querySelectorAll('section.page')].filter(s=>{const c=getComputedStyle(s); return c.display!=='none'&&c.visibility!=='hidden'&&s.offsetWidth;});
  const s=v[v.length-1]; const tabs=[...document.querySelectorAll('#barRight button')].filter(b=>b.offsetWidth).map(b=>[b.textContent.trim(), (Object.entries(b.dataset).find(([a])=>/tab$/i.test(a))||[])[1]]).filter(t=>t[0]&&t[1]);
  return { id: s&&s.id, h: s&&T(s.querySelector('h1,h2')), x: T(s), tabs }; }"""

def main():
    srv = sweep.serve(); B = sweep.BASE; items = []; vids = []
    with sync_playwright() as pw:
        b = pw.chromium.launch(); ctx = b.new_context(viewport={'width': 1180, 'height': 820}, user_agent=sweep.UA_IPAD)
        pg = ctx.new_page(); sweep.sign_in(pg)
        # ---- Fast Pitch
        pg.goto(B + 'pitch/index.html?art'); pg.wait_for_timeout(4000)
        pages = pg.evaluate("()=>[...document.querySelectorAll('section.page')].map(s=>s.id.replace(/^p-/,''))")
        prods = pg.evaluate("()=>[...document.querySelectorAll('#psheet .pi')].map(b=>[b.dataset.pk, b.textContent.trim()])")
        todo = [(k, NAMES.get(k)) for k in pages if k not in SKIP] + [(k, n) for k, n in prods if k not in pages and k != 'shp2']
        seen = set()
        for k, name in todo:
            if k in seen: continue
            seen.add(k)
            pg.evaluate("k=>{location.hash='#go='+k}", k); pg.wait_for_timeout(1100)
            r = pg.evaluate(VIS)
            t = name or clean(r['h'])[:40] or k
            items.append({'t': t, 'g': 'Fast Pitch', 'go': 'pitch:' + k, 'x': clean(r['x'])[:MAXT]})
            for lab, tk in r['tabs']:
                if tk not in ('hero',): items.append({'t': lab, 'p': t, 'g': 'Fast Pitch', 'go': 'pitch:%s/%s' % (k, tk)})
            pg.evaluate("()=>{location.hash=''}")
        items.append({'t': '3D Home', 'g': 'Fast Pitch', 'go': 'pitch:3d', 'x': 'Walk through a 3D home and see every Vivint product where it goes.'})
        # Fast Pitch's video library, for the Dashboard's Video library page
        pg.evaluate("()=>{location.hash='#go=videos'}"); pg.wait_for_timeout(1500)
        for v in pg.evaluate("()=>[...document.querySelectorAll('#p-videos .vl2-c[data-vid]')].map(c=>({t:c.dataset.vt, cat:c.dataset.cat, src:c.dataset.vid, img:(c.querySelector('img')||{}).getAttribute ? c.querySelector('img').getAttribute('src') : ''}))"):
            vids.append({'t': v['t'], 'app': 'Fast Pitch', 'cat': v['cat'], 'src': 'pitch/' + v['src'], 'img': ('pitch/' + v['img']) if v['img'] else ''})
        pg.evaluate("()=>{location.hash=''}")
        # ---- Fast Recruit
        P = json.load(open('recruit/proto.json'))
        secs = list(dict.fromkeys((sweep.slug(v['name']), v['name']) for v in P['artboards'].values() if v.get('name')))
        pg.goto(B + 'recruit/index.html?art'); pg.wait_for_timeout(5000)
        for sl, nm in secs:
            pg.evaluate("a=>{location.hash='#'+a}", sl); pg.wait_for_timeout(1800)
            x = pg.evaluate("n=>{" + TXT + " const a=T(document.querySelector('section.frcur')); if (a.trim()) return a; return T([...document.querySelectorAll('section[aria-label]')].find(s=>s.getAttribute('aria-label')===n)); }", nm)
            items.append({'t': nm, 'g': 'Fast Recruit', 'go': 'recruit:' + sl, 'x': clean(x)[:MAXT]})
        b.close()
    srv.shutdown()
    # Fast Recruit's videos: its video sections (an mp4 each) and the YouTube films linked from its pages
    import glob, html as H
    yt = set()
    for f in sorted(glob.glob('recruit/boards_*.json')):
        m = json.load(open(f))['markup']; sec = re.sub(r'^boards_|\.json$', '', os.path.basename(f)).replace('-', ' ')
        for x in re.finditer(r'vid_[0-9a-f]+\.mp4', m):
            t = re.sub(r'\s*Video$', '', sec); win = m[max(0, x.start() - 800):x.end() + 800]
            pm = re.search(r'poster="([^"]+)"', win)
            vids.append({'t': t, 'app': 'Fast Recruit', 'cat': 'Recruiting videos', 'src': 'recruit/' + x.group(0), 'img': ('recruit/' + pm.group(1)) if pm else '', 'go': 'recruit:' + sweep.slug(sec)})
        for x in re.finditer(r'href="(https://www\.youtube\.com/watch\?v=([\w-]+))"[^>]*?aria-label="Watch the (\w+): ([^"]+?) \(opens YouTube\)', m):
            if x.group(2) in yt: continue
            yt.add(x.group(2))
            vids.append({'t': H.unescape(x.group(4)), 'app': 'Fast Recruit', 'cat': {'commercial': 'Commercials'}.get(x.group(3), 'Vivint in the news'), 'yt': x.group(2), 'img': 'https://i.ytimg.com/vi/%s/hqdefault.jpg' % x.group(2)})
    out = {'v': 1, 'items': items, 'vids': vids}
    print(len(vids), 'videos')
    json.dump(out, open('connect/search.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(len(items), 'items,', os.path.getsize('connect/search.json') // 1024, 'KB')
    for it in items:
        if 'x' in it and len(it['x']) < 40: print('  little text:', it['g'], it['t'], it['go'])

if __name__ == '__main__': main()
