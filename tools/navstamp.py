"""Stamp the shared navigation's content version into the pages that load it, so browsers and the Fast Pitch offline
helper (cache-first by exact URL) pick up every change to nav/shpnav.css / nav/shpnav.js.

  python3 tools/navstamp.py        rewrite nav/shpnav.(css|js)?v=... in index.html and pitch/index.html (only when it changed)

Runs automatically from `tools/artifact-sync.sh build` and `tools/build.py`. Fast Recruit gets the same version from
tools/build.py patch_recruit(). The edit is a version string only (exact pattern, nothing else in those files is touched)."""
import datetime, hashlib, json, os, re, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = ('nav/shpnav.css', 'nav/shpnav.js', 'connect/desk/desk.js', 'connect/desk/pages.json', 'connect/desk/tools.js', 'connect/desk/tools.css')
PAGES = ('index.html', 'pitch/index.html')
PAT = re.compile(r'(nav/shpnav\.(?:css|js))\?v=[0-9A-Za-z]+')


def ver():
    h = hashlib.sha1()
    for f in FILES:
        h.update(open(os.path.join(ROOT, f), 'rb').read())
    return h.hexdigest()[:8]


# ---- the app's version number (nav/ver.js), shown small at the bottom of every menu -------------------------------------------------
# One number for the whole app: "v<month>.<day>.<n>" (Mountain time), n counting the builds that went live that day. It is made from
# what reps actually run (APP below), so a change to tools or notes keeps the number. It counts up from what is live (origin/main's
# nav/ver.js): a branch is always live + 1, however many times it is built. Every app's offline helper fetches nav/ver.js exactly
# like its page (fresh when online, the saved copy when not), so the menu names the build that is really running.
VER = 'nav/ver.js'
APP = ('index.html', 'manifest.webmanifest', 'dock.js', 'sw.js', 'nav/', 'connect/', 'pitch/', 'recruit/', 'tools/build.py', 'tools/applock.html')
NOT = {VER, 'pitch/offline.json', 'recruit/sw.js', 'recruit/index.html', 'recruit/proto.json'}   # written by the build from the rest
VER_RE = re.compile(r"window\.SHP_VER = '([0-9]+)\.([0-9]+)\.([0-9]+)';\s*/\* h=([0-9a-f]+) d=([0-9-]+) \*/")
VQ = re.compile(r'(nav/(?:shpnav\.(?:css|js)|ver\.js))\?v=[0-9A-Za-z]+')   # (the build rewrites these; hashed without them)


def git(*a):
    return subprocess.run(('git',) + a, cwd=ROOT, capture_output=True).stdout


def app_hash():
    """A fingerprint of every file reps run (git's own blob ids, so the big videos are not read again)."""
    ids = {}
    for ln in git('ls-files', '-s', '-z', '--', *APP).split(b'\0'):
        if ln: meta, f = ln.split(b'\t', 1); ids[f.decode()] = meta.split()[1].decode()
    dirty = git('ls-files', '-m', '-o', '--exclude-standard', '-z', '--', *APP).split(b'\0')
    for f in [x.decode() for x in dirty if x]: ids[f] = None
    h = hashlib.sha1()
    for f in sorted(ids):
        if f in NOT: continue
        q = os.path.join(ROOT, f)
        if not os.path.isfile(q): continue   # (deleted)
        b = ids[f]
        if b is None or f in ('index.html', 'pitch/index.html'):
            d = open(q, 'rb').read()
            if f.endswith('.html'): d = VQ.sub(lambda m: m.group(1) + '?v=', d.decode('utf-8', 'replace')).encode()
            b = hashlib.sha1(b'blob %d\0' % len(d) + d).hexdigest()   # (git's own blob id, so a file hashes the same committed or not)
        h.update(f.encode() + b'\0' + b.encode() + b'\n')
    return h.hexdigest()[:10]


def read_ver(text):
    m = VER_RE.search(text or '')
    return m and {'v': '%s.%s.%s' % m.group(1, 2, 3), 'n': int(m.group(3)), 'h': m.group(4), 'd': m.group(5)}


def version():
    """The version this copy of the app is (writes nav/ver.js when it changed). Returns e.g. '12.12.3'."""
    h = app_hash(); p = os.path.join(ROOT, VER)
    cur = read_ver(open(p).read()) if os.path.isfile(p) else None
    if cur and cur['h'] == h: return cur['v']
    live = read_ver(git('show', 'origin/main:' + VER).decode('utf-8', 'replace'))
    if live and live['h'] == h: new = live
    else:
        try:
            from zoneinfo import ZoneInfo; today = datetime.datetime.now(ZoneInfo('America/Denver')).date()
        except Exception: today = (datetime.datetime.utcnow() - datetime.timedelta(hours=7)).date()
        n = live['n'] + 1 if live and live['d'] == today.isoformat() else 1
        new = {'v': '%d.%d.%d' % (today.month, today.day, n), 'h': h, 'd': today.isoformat()}
    open(p, 'w').write("/* Smart Home Pros version, written by tools/navstamp.py on every build: never edit by hand. Shown at the bottom of every menu (nav/shpnav.js). */\n"
                       "window.SHP_VER = '%s'; /* h=%s d=%s */\n" % (new['v'], h, new['d']))
    return new['v']


def pitch_offline():
    """Fast Pitch's offline list (pitch/offline.json): each file's content fingerprint (h) and a version (v) made from them, so a saved
    copy is only out of date when a file really changed, and an update fetches just the files that changed (pitch/sw.js)."""
    p = os.path.join(ROOT, 'pitch/offline.json'); j = json.load(open(p))
    h = {}
    for f in ['index.html'] + j['files']:
        q = os.path.normpath(os.path.join(ROOT, 'pitch', f))
        if os.path.isfile(q): h[f] = hashlib.sha1(open(q, 'rb').read()).hexdigest()[:10]
    v = int(hashlib.sha1(json.dumps(h, sort_keys=True).encode()).hexdigest()[:8], 16)
    if j.get('h') != h or j.get('v') != v:
        j['v'] = v; j['h'] = h
        open(p, 'w').write(json.dumps({'v': v, 'files': j['files'], 'h': h}, separators=(',', ':')))
    return v


def customer_videos():
    """Shareable content > Customer videos (connect/social/videos.json): every tile of Fast Pitch's Video Library page, minus data-noshare ones."""
    import html
    s = open(os.path.join(ROOT, 'pitch/index.html'), encoding='utf-8').read()
    i = s.index('<section class="page" id="p-videos">'); s = s[i:s.index('</section>', i)]; out = []
    for c in re.split(r'(?=<div class="vl2-c[ "])', s)[1:]:
        a = dict(re.findall(r'([\w-]+)="([^"]*)"', c[:c.index('>')])); src = a.get('data-vid')
        if not src or re.search(r'\sdata-noshare\b', c[:c.index('>')]): continue
        f = src.split('?')[0]; d = re.search(r'\b(\d+:\d\d)</em>', c)
        out.append({'k': os.path.splitext(os.path.basename(f))[0], 't': html.unescape(a['data-vt']), 'd': d.group(1) if d else '', 'src': src,
                    'img': re.search(r'<img src="([^"]+)"', c).group(1), 'mb': round(os.path.getsize(os.path.join(ROOT, 'pitch', f)) / 1e6, 1)})
    assert out, 'navstamp: no videos found in the Fast Pitch Video Library'
    p = os.path.join(ROOT, 'connect/social/videos.json'); t = json.dumps(out, ensure_ascii=False, indent=0) + '\n'
    if not os.path.isfile(p) or open(p, encoding='utf-8').read() != t: open(p, 'w', encoding='utf-8').write(t)


def stamp():
    customer_videos()   # (first: it is one of the files the version is made from)
    version()
    v = ver()
    for rel in PAGES:
        p = os.path.join(ROOT, rel); s = open(p, encoding='utf-8').read()
        n = len(PAT.findall(s))
        assert n in (2, 3), 'navstamp: expected the css + js include (+ an early css) in %s, found %d' % (rel, n)   # Fast Pitch also loads the css in its head (shpnavc)
        t = PAT.sub(lambda m: m.group(1) + '?v=' + v, s)
        if t != s:
            open(p, 'w', encoding='utf-8').write(t)
    pitch_offline()   # (after the stamp: pitch/index.html is one of the fingerprinted files)
    return v


if __name__ == '__main__':
    import sys
    if '--version' in sys.argv: print(version())   # (also brings nav/ver.js up to date)
    else: print('nav version', stamp(), '· app version v' + version())
