#!/usr/bin/env python3
"""Build the Pulse port kit for one phase (now: the Dashboard).

Writes port/pulse/dist/dashboard/ (git-ignored): the Dashboard exactly as it runs today, plus the kit's documents, and
port/pulse/dist/smart-home-pros-dashboard.zip to hand to Coco (Snowflake Cortex Code) in one piece.

The app's own files are copied byte for byte. Only three things differ from GitHub Pages:
  - the Supabase address and key in connect/poc/shp-data.js are blanked (Pulse's server takes over through shp-backend.js),
  - index.html loads shp-backend.js first (absent = the built-in demo mode, accounts kept in the browser),
  - pitch/ and recruit/ are one-line redirects to the live apps on GitHub Pages until their own phases.
Left out: the public recruiting site (connect/site), the Supabase SQL and README, the service workers, the editor dock.

  python3 tools/pulse_kit.py            build the folder and the zip
  python3 tools/pulse_kit.py --check    also open it in WebKit at iPad/iPhone sizes, report missing files, save screenshots
"""
import hashlib, json, os, re, shutil, subprocess, sys, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KIT = os.path.join(ROOT, 'port', 'pulse')
OUT = os.path.join(KIT, 'dist', 'dashboard')
APP = os.path.join(OUT, 'app')
LIVE = 'https://ethvz.github.io/SmartHomePros/'

# whole folders and single files the Dashboard uses (folders are copied with everything in them, minus SKIP)
TREES = ['connect', 'nav']
FILES = ['index.html', 'manifest.webmanifest', 'apple-touch-icon.png', 'favicon-32.png', 'icon-192.png', 'icon-512.png',
         'pitch/assets/fonts/VivintSans-Light.woff', 'pitch/assets/fonts/VivintSans-Regular.woff',
         'pitch/assets/fonts/VivintSans-Medium.woff', 'pitch/assets/fonts/VivintSans-Bold.woff',
         'pitch/assets/icon-192.png', 'pitch/assets/logo.svg', 'pitch/assets/cover/leaflet.js', 'pitch/assets/cover/leaflet.css', 'pitch/assets/cover/LEAFLET-LICENSE.txt', 'pitch/assets/vl/imagine.webp', 'pitch/assets/vl/imagine_loop.mp4',
         'recruit/icon.png', 'recruit/proto.json', 'recruit/a_470ace19f4f41e262a08af30291d0034.webp']
SKIP = re.compile(r'^(connect/site/|connect/poc/supabase\.sql$|connect/poc/README\.md$)|(^|/)\.DS_Store$')
DOCS = ['START_HERE.md', 'COCO_PROMPT.md', 'dashboard/SPEC.md', 'dashboard/DATA_CONTRACT.md', 'dashboard/ACCEPTANCE.md',
        'dashboard/schema.snowflake.sql', 'dashboard/shp-backend.template.js']


def copy(rel):
    src, dst = os.path.join(ROOT, rel), os.path.join(APP, rel)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copy2(src, dst)


def sub(rel, old, new, count=1):
    p = os.path.join(APP, rel)
    s = open(p, encoding='utf-8').read()
    if s.count(old) != count:
        sys.exit('pulse_kit: expected %d of %r in %s, found %d (the app changed: update tools/pulse_kit.py)' % (count, old[:60], rel, s.count(old)))
    open(p, 'w', encoding='utf-8').write(s.replace(old, new))


def build():
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(APP)
    for t in TREES:
        for d, _, fs in os.walk(os.path.join(ROOT, t)):
            for f in fs:
                rel = os.path.relpath(os.path.join(d, f), ROOT)
                if not SKIP.search(rel):
                    copy(rel)
    for f in FILES:
        copy(f)

    # 1. no Supabase: the host's server comes in through shp-backend.js
    p = 'connect/poc/shp-data.js'
    s = open(os.path.join(APP, p), encoding='utf-8').read()
    s2, n = re.subn(r"supabase: \{ url: '[^']*', key: '[^']*' \}", "supabase: { url: '', key: '' }", s)
    if n != 1:
        sys.exit('pulse_kit: could not blank the Supabase config in ' + p)
    open(os.path.join(APP, p), 'w', encoding='utf-8').write(s2)
    sub('connect/poc/shp-poc.js', "'https://clnfoxrdymusstlmiepi.supabase.co/functions/v1/shp-ics'", "''")

    # 2. shp-backend.js loads before the data layer (a missing file is fine: demo mode)
    sub('index.html', '<script src="connect/poc/shp-data.js', '<script src="shp-backend.js"></script>\n<script src="connect/poc/shp-data.js')
    # the editor dock and the service worker stay on GitHub Pages
    s = open(os.path.join(APP, 'index.html'), encoding='utf-8').read()
    s = re.sub(r'<script src="dock\.js[^"]*"[^>]*></script>\n?', '', s)
    open(os.path.join(APP, 'index.html'), 'w', encoding='utf-8').write(s)

    # 3. Fast Pitch and Fast Recruit: the live apps until their own phases
    for k in ('pitch', 'recruit'):
        os.makedirs(os.path.join(APP, k), exist_ok=True)
        open(os.path.join(APP, k, 'index.html'), 'w').write(
            '<!doctype html><meta charset="utf-8"><title>Opening…</title><script>location.replace(%r + location.search + location.hash)</script>\n'
            % (LIVE + k + '/'))

    # the kit's own documents, and the backend template beside index.html
    for d in DOCS:
        dst = os.path.join(OUT, os.path.basename(d))   # all documents at the top of the kit, beside app/ (as COCO_PROMPT.md describes)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(os.path.join(KIT, d), dst)

    # a manifest of every app file with its SHA-256, so Coco can prove nothing changed on the way in
    man = {}
    for d, _, fs in os.walk(APP):
        for f in sorted(fs):
            full = os.path.join(d, f)
            man[os.path.relpath(full, APP)] = hashlib.sha256(open(full, 'rb').read()).hexdigest()
    rev = subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    json.dump({'from_commit': rev, 'files': dict(sorted(man.items()))}, open(os.path.join(OUT, 'MANIFEST.json'), 'w'), indent=1)

    size = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(APP) for f in fs)
    print('pulse_kit: %d app files, %.1f MB' % (len(man), size / 1e6))


def pack():
    z = os.path.join(KIT, 'dist', 'smart-home-pros-dashboard.zip')
    with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as zf:
        for d, _, fs in os.walk(OUT):
            for f in fs:
                full = os.path.join(d, f)
                zf.write(full, os.path.join('smart-home-pros-dashboard', os.path.relpath(full, OUT)))
    print('pulse_kit: zip -> %s (%.0f MB)' % (os.path.relpath(z, ROOT), os.path.getsize(z) / 1e6))


if __name__ == '__main__':
    build()
    rc = 0
    if '--check' in sys.argv:   # (before zipping, so the reference screenshots go in the zip)
        py = os.path.expanduser('~/.shp-sweep/bin/python')
        rc = subprocess.call([py if os.path.exists(py) else sys.executable, os.path.join(ROOT, 'tools', 'pulse_check.py'), OUT])
    pack()
    sys.exit(rc)
