"""Stamp the shared navigation's content version into the pages that load it, so browsers and the Fast Pitch offline
helper (cache-first by exact URL) pick up every change to nav/shpnav.css / nav/shpnav.js.

  python3 tools/navstamp.py        rewrite nav/shpnav.(css|js)?v=... in index.html and pitch/index.html (only when it changed)

Runs automatically from `tools/artifact-sync.sh build` and `tools/build.py`. Fast Recruit gets the same version from
tools/build.py patch_recruit(). The edit is a version string only (exact pattern, nothing else in those files is touched)."""
import hashlib, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = ('nav/shpnav.css', 'nav/shpnav.js')
PAGES = ('index.html', 'pitch/index.html')
PAT = re.compile(r'(nav/shpnav\.(?:css|js))\?v=[0-9A-Za-z]+')


def ver():
    h = hashlib.sha1()
    for f in FILES:
        h.update(open(os.path.join(ROOT, f), 'rb').read())
    return h.hexdigest()[:8]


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


def stamp():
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
    print('nav version', stamp())
