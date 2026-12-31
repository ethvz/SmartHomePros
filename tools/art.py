"""Build the claude.ai artifact copy of the Smart Home Pros app in ../shpc-art next to the repo, or $SHPC_ART (GitHub Pages uses the repo as is).

An artifact version holds at most 512 files, so both apps' images ship as bundles (tools/pack.py).
  python3 tools/art.py
"""
import base64, hashlib, json, os, re, shutil, sys
sys.path.insert(0, os.path.dirname(__file__))
from pack import transform, write_packs, IMG

# tools/hub.py builds other versions of the app too: SHPC_ROOT = that version's files, SHPC_VAR = its short name, SHPC_REF = the live copy
# already built (pictures that are the same there are read from the live copy's bundles, only the different ones go in a bundle of their own)
ROOT = os.path.realpath(os.environ.get('SHPC_ROOT') or os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
VAR, REF = os.environ.get('SHPC_VAR') or '', os.environ.get('SHPC_REF') or ''
OUT = os.environ.get('SHPC_ART') or os.path.join(os.path.dirname(ROOT), 'shpc-art')
SERVED = set('htm html css cjs js jsx mjs wasm csv cts geojson json map md mts ts tsx txt webmanifest xml avif gif ico jpeg jpg png svg webp otf ttf woff woff2 mp3 mp4 ogg wav webm pdf'.split())
LANDING_KEEP = {'pitch/assets/home2.webp', 'pitch/assets/vl/imagine.webp', 'pitch/assets/icon-192.png', 'recruit/a_470ace19f4f41e262a08af30291d0034.webp', 'recruit/icon.png', 'connect/bg.webp'}
PACK_MAX = 5_400_000
# the SHP page's own pictures (connect/: background, announcements) ship as plain files
LANDING_KEEP |= {os.path.relpath(_f, ROOT) for _f in __import__('glob').glob(os.path.join(ROOT, 'connect', '**', '*.*'), recursive=True) if ' 2.' not in os.path.basename(_f)}   # skip iCloud conflict copies
# images that the iPhone-portrait stylesheets (pitch/pp/*.css) reference with url(): those files are not run through the
# packer's HTML transform, so their images must stay as plain files in the artifact
for _c in __import__('glob').glob(os.path.join(ROOT, 'pitch', 'pp', '*.css')) + __import__('glob').glob(os.path.join(ROOT, 'pitch', 'ipp', '*.css')) + __import__('glob').glob(os.path.join(ROOT, 'pitch', 'rb', 'rb.css')):
    for _u in re.findall(r"url\((?![\"']?data:)[\"']?([^)\"'?]+)", open(_c, encoding='utf-8').read()):
        LANDING_KEEP.add(os.path.normpath(os.path.join('pitch/pp', _u)))


def files_under(d):
    for dp, _, fs in os.walk(d):
        for f in fs:
            if re.search(r' \d+\.[^.]+$', f) or f == '.DS_Store': continue   # Finder/iCloud duplicates ("x 2.webp"), gitignored
            yield os.path.relpath(os.path.join(dp, f), d)


# one artifact version holds at most 256 MiB, so the heaviest videos stay on GitHub Pages only: in the artifact the outdoor
# and doorbell comparison clips show their still frames (poster) and the recruiting site's product film is left out
# a version also holds at most 512 files: Fast Recruit's social posts (recruit/social_*) are byte-for-byte copies of the
# Dashboard's (connect/social/fr_*), so the artifact's recruit/social.html reads those instead; Marketing's full commercials
# stay on GitHub Pages too (in the artifact their buttons show the YouTube link), and so do Fast Pitch's commercials
# (product page Videos sections and the video library show their posters there); connect/ocr stays out too: the artifact
# can't serve its .gz language file (and is near the 256 MiB cap). 2026-12-12 (Ethan OK'd): the Imagine commercial and the
# Doorbell page's seasons loop (it shows seasons.jpg) left out too, to make room for the 3D Home's compressed textures (ktx.jpg)
# (2026-12-28: the contact cards are no longer files at all: Contacts makes each card in the page, connect/contacts.js)
# (2026-12-29: the phone-sized copies of the Specs 3D products stay out for the 512-file cap; a phone loads the iPad copy there)
ART_SKIP = re.compile(r'^(pitch/assets/spec3d/[a-z]+\.s\.jpg|pitch/assets/oc/(cmp|oc)_[a-z]+(_\d+_\d+)?\.mp4|pitch/assets/db/cmp_[a-z]+\.mp4|connect/site/media/product\.mp4|recruit/social_[^/]+|recruit/vid_(c9b9bf08|304e0cb7|63869346|03648351)[0-9a-f]+\.mp4|pitch/assets/vl/(?!imagine_loop\.)[a-z0-9_]+\.mp4|pitch/assets/db/seasons\.mp4|recruit/vid_bg_[a-z0-9-]+_(?:p|ls)\.mp4|connect/ocr/.+|connect/vcf/.+)$')
def copy(rel):
    r = rel.replace(os.sep, '/')
    if ART_SKIP.match(r): return
    s, t = os.path.join(ROOT, rel), os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(t), exist_ok=True)
    if r == 'recruit/social.html':
        h = open(s, encoding='utf-8').read(); assert "DIR = 'social_'" in h
        for f in set(re.findall(r'src="(a_[0-9a-f]+\.png)"', h)):   # (its wordmark travels in Fast Recruit's pack, which this small page does not open)
            h = h.replace('"%s"' % f, '"data:image/png;base64,%s"' % base64.b64encode(open(os.path.join(os.path.dirname(s), f), 'rb').read()).decode())
        open(t, 'w', encoding='utf-8').write(h.replace("DIR = 'social_'", "DIR = '../connect/social/fr_'")); return
    shutil.copy2(s, t)


def split(groups, base):
    """{name: [files]} -> {name or name-2: [files]} with each pack under PACK_MAX bytes"""
    out = {}
    for g, fs in groups.items():
        part, size, n = [], 0, 1
        for f in sorted(fs):
            sz = os.path.getsize(os.path.join(base, f))
            if part and size + sz > PACK_MAX:
                out[g if n == 1 else '%s-%d' % (g, n)] = part; part, size, n = [], 0, n + 1
            part.append(f); size += sz
        if part: out[g if n == 1 else '%s-%d' % (g, n)] = part
    return out


def sha(p): return hashlib.sha256(open(p, 'rb').read()).hexdigest()[:20]


# the artifact copy of Fast Recruit reads Fast Pitch's pictures out of the same binary bundles (its own reader expects the old text ones)
RP_OLD = re.compile(r"packs\[p\] = packs\[p\] \|\| fetch\('\.\./pitch/packs/' \+ p \+ '\.json'\)\.then\(r => r\.json\(\)\);\s*const f = \(await packs\[p\]\)\.files\[k\]; if \(!f\) return u;\s*const bin = atob\(.*?return URL\.createObjectURL\(new Blob\(\[a\], \{ type: f\[0\] \}\)\);", re.S)
RP_NEW = "packs[p] = packs[p] || PK_OPEN('../pitch/packs/' + p + '.jpg'); const f = (await packs[p])[k]; return f ? URL.createObjectURL(f) : u;"


def app(name, prefix_js, prefix_re, groups, first, strip=()):
    base = os.path.join(ROOT, name)
    packed = {f for fs in groups.values() for f in fs}
    shas, shared = {f: sha(os.path.join(base, f)) for f in packed}, {}
    if REF:
        live = json.load(open(REF + '.' + name + '.packs.json'))
        shared = {f: live[f][0] for f in packed if live.get(f, [0, 0])[1] == shas[f]}
        own = [f for f in packed if f not in shared]
        groups = {VAR + ('-clips' if f.endswith('.mp4') else ''): [g for g in own if g.endswith('.mp4') == f.endswith('.mp4')] for f in own}
    else:   # small groups travel together (fewer files; the artifact holds 512)
        small = [g for g, fs in groups.items() if g not in first and not g.startswith('oppv') and sum(os.path.getsize(os.path.join(base, f)) for f in fs) < 1_500_000]
        if len(small) > 1: groups['more'] = [f for g in small for f in groups.pop(g)]
    packs = split(groups, base)
    pmap = {**shared, **{f: p for p, fs in packs.items() for f in fs}}
    first = [p for p in dict.fromkeys(pmap[f] for f in sorted(pmap)) if p.split('-')[0] in first + [VAR]]
    html = open(os.path.join(base, 'index.html'), encoding='utf-8').read()
    for s in strip:
        html = html.replace(s, '')
    if name == 'recruit' and RP_OLD.search(html): html = RP_OLD.sub(lambda m: RP_NEW, html)
    assert "packs/' + p + '.json'" not in html, "Fast Recruit's reader of Fast Pitch's bundles changed: update RP_OLD in tools/art.py"
    ver = hashlib.sha256(json.dumps(sorted(shas.items())).encode()).hexdigest()[:10]   # (the same pictures give the same page)
    if name == 'recruit': html = html.replace('url(a_lt_smarthub.webp)', 'url(../pitch/assets/tiles/shp2_lt.webp)')   # (the same picture: one copy in the artifact)
    html = transform(html, pmap, prefix_re, first, ver, prefix_js)
    os.makedirs(os.path.join(OUT, name), exist_ok=True)
    open(os.path.join(OUT, name, 'index.html'), 'w', encoding='utf-8').write(html)
    write_packs(base, packs, os.path.join(OUT, name, 'packs'))
    json.dump({f: [pmap[f], shas[f]] for f in sorted(packed)}, open(OUT + '.' + name + '.packs.json', 'w'))
    if name == 'pitch':   # (Fast Recruit's Products pop-up shows Pitch's pictures: it finds them in Pitch's packs through this list)
        json.dump(pmap, open(os.path.join(OUT, name, 'packs', 'index.json'), 'w'), separators=(',', ':'), sort_keys=True)
    for f in files_under(base):
        rel = name + '/' + f
        if f == 'index.html' or f.startswith('src/') or f.rsplit('.', 1)[-1].lower() not in SERVED:   # recruit/src: Fast Recruit's source, not served in the artifact
            continue
        if rel == 'recruit/a_lt_smarthub.webp': continue
        if f in packed and rel not in LANDING_KEEP:
            continue
        copy(rel)
    return len(packs)


def pitch():
    base = os.path.join(ROOT, 'pitch')
    groups = {}
    for f in files_under(base):
        if not f.startswith('assets/') or not f.lower().endswith(IMG) or f.startswith(('assets/emu/', 'assets/tour/', 'assets/seq/', 'assets/spec3d/')) or f.endswith('_lt.webp'):   # (_lt: the light look's, used by rb.css alone, so they ship as plain files only)
            continue
        parts = f.split('/')
        g = parts[1] if len(parts) > 2 else 'root'
        if f in ('assets/favicon-32.png', 'assets/icon-180.png', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/og.jpg'):
            continue
        groups.setdefault(g, []).append(f)
    return app('pitch', 'assets/', r'assets/[^"\']*', groups, ['cat', 'tiles', 'icons', 'root'])


def recruit():
    base = os.path.join(ROOT, 'recruit')
    rx = re.compile(r'^(?:am|img|a)_[0-9a-f]{32}\.(?:webp|png|jpg|jpeg)$')
    imgs = {f for f in files_under(base) if rx.match(f)}
    groups, left = {}, set(imgs)
    for b in ['Main', 'Why-Vivint', 'Experience', 'Opportunity', 'FAQs', 'Recruiting-Guide']:
        p = os.path.join(base, 'boards_%s.json' % b)
        if not os.path.exists(p):
            continue
        t = open(p, encoding='utf-8').read()
        hit = {f for f in left if f in t or f.replace('am_', 'a_', 1) in t or f.replace('am_', 'img_', 1) in t}
        if hit:
            groups[b.lower()] = sorted(hit); left -= hit
    if left:
        groups['misc'] = sorted(left)
    # Opportunity's looping background clips (vid_bg_<section>_<l|p|ls|ps>.mp4: 64 files) go in packs too, one kind per pack,
    # so the artifact stays under its 512-file cap and a device only fetches the kind it plays; for the 256 MiB cap only the
    # iPad wide (l) and iPhone tall (ps) kinds go in (the page uses those for the other two, cropped; ART_SKIP leaves those out)
    for f in files_under(base):
        m = re.match(r'^vid_bg_[a-z0-9-]+_(l|ps)\.mp4$', f)
        if m: groups.setdefault('oppv' + m.group(1), []).append(f)
    sw = re.search(r"<script>if \('serviceWorker' in navigator\).*?</script>\n", open(os.path.join(base, 'index.html'), encoding='utf-8').read())
    return app('recruit', r'(?<![\w])(?:(?:am|img|a)_[0-9a-f]{32}\.(?:webp|png|jpg|jpeg)|vid_bg_[a-z0-9_-]+\.mp4)', r'(?:(?:am|img|a)_[0-9a-f]{32}\.(?:webp|png|jpg|jpeg)|vid_bg_[a-z0-9_-]+\.mp4)[^"\']*',
               groups, ['main'], strip=[sw.group(0)] if sw else [])


if __name__ == '__main__':
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    for f in ['index.html', 'dock.js', 'nav/shpnav.css', 'nav/shpnav.js', 'nav/ver.js', 'screens.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon-32.png']:
        if f == 'screens.html' and not os.path.exists(os.path.join(ROOT, f)): continue   # (gitignored: only on Ethan's Mac; the artifact keeps its copy)
        copy(f)
    np, nr = pitch(), recruit()
    for f in LANDING_KEEP | {'pitch/assets/fonts/' + x for x in os.listdir(os.path.join(ROOT, 'pitch/assets/fonts'))}:
        if os.path.exists(os.path.join(ROOT, f)):
            copy(f)
    n = sum(1 for _ in files_under(OUT))
    print('app files:', n, '(pitch packs %d, recruit packs %d)' % (np, nr))
    assert VAR or n <= 512, 'too many files for one artifact version: %d, the cap is 512 (leave some out in ART_SKIP or pack them)' % n   # over the cap a publish is refused
