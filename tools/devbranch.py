#!/usr/bin/env python3
"""dev-branch on GitHub = the hub's Dev Branch version, as the app's normal source files (Ethan 2026-12-29).

hub.py snapshot()s the version it builds and packs the demo from that very commit, so the two cannot differ. `artifact-sync.sh mark` pushes it.
One clean commit per update: its parents are the last dev-branch commit and main, never the branches it was put together from.
(`dev` is something else: a workflow keeps it at main.)   Usage: devbranch.py check | push
The repo is public. clean() looks for what must stay out and stops everything when it finds any. What is private about it (commits, words) is
read from <git dir>/shp-hub-private/keep-out.json on Ethan's Mac: {"commits": [...], "words": [...], "patterns": [...], "approved": [...], "hold": "why"}; without that file, or while it says hold, nothing is pushed.
"""
import json, re, subprocess, sys
from pathlib import Path

REF, REMOTE = 'refs/shp/dev-branch', 'dev-branch'
SIGNED_IN = 'c5d9c56d'   # the merge that moved contacts and pay pages behind the sign-in: what it deleted never comes back
PATHS = re.compile(r'(^|/)(private|vcf|shp-private|shp-hub-private)/|^connect/res/(resources|contacts)\.json$|^connect/contacts\.json$|(^|/)ps-20\d\d|(^|/)\.env|\.(pem|p8|p12|key|mobileprovision)$|(^|/)evo[-_ ]|redesign-hub', re.I)
KEYS = re.compile(r'sk-[A-Za-z0-9_-]{20,}|gh[opsu]_[A-Za-z0-9]{30,}|github_pat_\w{30,}|AKIA[0-9A-Z]{16}|sbp_[a-f0-9]{30,}|sb_secret_\w{10,}|xox[abp]-[\w-]{20,}|AIza[\w-]{35}|-----BEGIN [A-Z ]*PRIVATE KEY|(?:password|passwd|client_secret)["\']?\s*[:=]\s*["\'][^"\'\s$<{]{8,}["\']', re.I)
TEXT = re.compile(r'\.(html|js|mjs|ts|json|css|md|py|sh|sql|txt|yml|yaml|svg|toml|webmanifest|ics)$')


def git(*a, inp=None, ok=False, raw=False):
    r = subprocess.run(('git',) + a, input=inp, capture_output=True)
    if r.returncode and not ok: raise SystemExit('dev-branch: git %s failed: %s' % (a[0], r.stderr.decode(errors='replace')[:300]))
    return r.stdout if raw else r.stdout.decode('utf-8', 'replace').strip()


def files(rev):
    out = {}
    for l in git('ls-tree', '-r', '-z', rev).split('\0'):
        if l: m, p = l.split('\t', 1); out[p] = m.split()[2]
    return out


def blobs(ids):
    """the contents of many blobs, in one go"""
    ids = list(ids); raw = git('cat-file', '--batch', inp='\n'.join(ids).encode(), raw=True) if ids else b''; at = 0
    for i in ids:
        end = raw.index(b'\n', at); n = int(raw[at:end].split()[2]); yield i, raw[end + 1:end + 1 + n]; at = end + 2 + n


def clean(rev, main):
    """Raises when the snapshot holds anything that must stay out of the public repo. Returns what was looked at."""
    com = Path(git('rev-parse', '--path-format=absolute', '--git-common-dir')); f = com / 'shp-hub-private/keep-out.json'
    if not f.exists(): raise SystemExit('dev-branch: %s is missing, so it cannot be checked' % f)
    keep = json.loads(f.read_text()); bad = []; new = files(rev); old = files(main); added = {p: b for p, b in new.items() if old.get(p) != b}
    bad += ['a file name with a private description' for p in added if any(re.search(w, p, re.I) for w in keep.get('patterns', []))]
    bad += ['%s: a path that must stay out' % p for p in new if PATHS.search(p) and p not in old]
    ban = {}   # contents that must not be there under any name
    for l in git('diff', '--diff-filter=D', '--raw', '--no-abbrev', '--no-renames', SIGNED_IN + '^1', SIGNED_IN).splitlines(): ban[l.split()[2]] = 'moved behind the sign-in'
    lines = {}; fine = {b for c in keep.get('approved', []) for b in files(c).values()} | set(keep.get('cleared', []))   # (the same file in work that may be shown)
    for c in keep['commits']:
        for l in git('diff', '--raw', '--no-abbrev', '--no-renames', c + '^', c).splitlines():
            b, p = l.split()[3], l.split('\t')[1]
            if set(b) == {'0'}: continue
            if b not in old.values() and b not in fine: ban[b] = 'a private commit'
            if '/prod/' in p: lines[p] = {x for x in git('show', '%s:%s' % (c, p)).split('\n') if len(x.strip()) > 30}
    for b in keep.get('stop', []): ban[b] = 'never public'
    mine = [p for d in ('shp-private', 'shp-hub-private', 'shp-see-inside') for p in (com / d).rglob('*') if p.is_file()] + [com / 'shp-artifact-contacts.json', com / 'shp-artifact-resources.json']
    for p in mine:
        if p.exists() and p.stat().st_size: ban[git('hash-object', str(p))] = 'only for this Mac'
    bad += ['%s: %s' % (p, ban[b]) for p, b in new.items() if b in ban]
    known = {x for p in keep.get('approved', []) for q in lines for x in git('show', '%s:%s' % (p, q), ok=True).split('\n')} | {x for q in lines if q in old for x in git('show', '%s:%s' % (main, q)).split('\n')}
    words = [w for w in keep['words'] if w]; person = com / 'shp-hub-private/person.txt'
    if person.exists(): words.append(person.read_text().strip())
    con = com / 'shp-artifact-contacts.json'; ct = con.read_text(encoding='utf-8') if con.exists() else ''
    if not ct: raise SystemExit('dev-branch: the real contacts are missing on this Mac, so it cannot be checked for them')
    mails = {m.lower() for m in re.findall(r'[\w.+-]+@[\w-]+\.[\w.]+', ct)}; phones = {re.sub(r'\D', '', m)[-10:] for m in re.findall(r'\+?\d[\d\s().-]{8,}\d', ct)}; phones = {p for p in phones if len(p) == 10}
    was = {}
    for i, b in blobs({old[p] for p in added if p in old and TEXT.search(p)}): was[i] = b.decode('utf-8', 'replace')
    by = {}
    for p, b in added.items():
        if TEXT.search(p): by.setdefault(b, []).append(p)
    for i, b in blobs(by):
        t = b.decode('utf-8', 'replace'); p = by[i][0]; o = was.get(old.get(p), '')
        if set(t.split('\n')) & (lines.get(p, set()) - known): bad.append('%s: the shape from a private commit' % p)
        for w in words:
            if re.search(r'\b%s\b' % re.escape(w), t, re.I) and not re.search(r'\b%s\b' % re.escape(w), o, re.I): bad.append('%s: a private word' % p)
        for w in keep.get('patterns', []):
            if len(re.findall(w, t, re.I)) > len(re.findall(w, o, re.I)): bad.append('%s: a private description' % p)
        for m in KEYS.finditer(t):
            if m[0] not in o: bad.append('%s: looks like a key or password' % p)
        if {m.lower() for m in re.findall(r'[\w.+-]+@[\w-]+\.[\w.]+', t) if m not in o} & mails: bad.append('%s: a real contact\'s email' % p)
        if {re.sub(r'\D', '', m)[-10:] for m in re.findall(r'(?<![\d.])\+?1?[\s.-]?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}(?![\d.])', t) if m not in o} & phones: bad.append('%s: a real contact\'s number' % p)
    # the history: only snapshots and main, nothing from the branches
    for l in git('log', '--format=%H %P', rev, '--not', main).splitlines():
        c, *ps = l.split()
        if not git('show', '-s', '--format=%s', c).startswith('Dev Branch: '): bad.append('%s: a commit that is not a snapshot' % c[:8])
    for c in keep['commits']:
        if not subprocess.run(('git', 'merge-base', '--is-ancestor', c, rev), capture_output=True).returncode: bad.append('the history holds a private commit')
    if bad: raise SystemExit('dev-branch: STOPPED, nothing was pushed. This must stay out of the public repo:\n  ' + '\n  '.join(sorted(set(bad))[:40]))
    return '%d files, %d of them not as on main (%d texts read)' % (len(new), len(added), len(by))


def snapshot(folder, main, what):
    """One commit of everything in `folder`. The same files as last time = the same commit."""
    git('-C', str(folder), 'add', '-A'); tree = git('-C', str(folder), 'write-tree'); last = tip()
    if last and git('rev-parse', last + '^{tree}') == tree and git('merge-base', main, last) == git('rev-parse', main): c = last
    else: c = git('commit-tree', tree, *(['-p', last] if last else []), '-p', main, inp=('Dev Branch: %s\n\nEverything in the SHP Design Hub\'s Dev Branch, on top of main. Never merged into main as a whole.\n\nCo-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>\n' % what).encode())
    git('update-ref', REF, c)   # (only on this Mac: the hub may show it, push checks it again and refuses)
    try: return c, clean(c, main)
    except SystemExit as e: return c, 'NOT clear to push:\n' + str(e)


def tip():
    l = git('ls-remote', '--heads', 'origin', REMOTE)
    if not l: return ''
    git('fetch', '-q', 'origin', '+refs/heads/%s:refs/remotes/origin/%s' % (REMOTE, REMOTE)); return l.split()[0]


if __name__ == '__main__':
    how = sys.argv[1] if len(sys.argv) > 1 else 'check'; mine = git('rev-parse', '-q', '--verify', REF, ok=True)
    if not mine: raise SystemExit('dev-branch: build the hub first')
    f = Path(git('rev-parse', '--path-format=absolute', '--git-common-dir')) / 'shp-hub-private/keep-out.json'; hold = json.loads(f.read_text()).get('hold') if f.exists() else 'the private list is missing'
    if hold: print('dev-branch: ON HOLD, not pushed: ' + hold); raise SystemExit(0)
    if how == 'push':
        git('fetch', '-q', 'origin', 'main'); print('dev-branch: checked', clean(mine, 'origin/main'))
        if tip() != mine: git('push', '-q', 'origin', '%s:refs/heads/%s' % (mine, REMOTE))   # (never forced)
    if tip() != mine: raise SystemExit('dev-branch: GitHub has %s, the hub shows %s. Run: python3 tools/devbranch.py push' % (tip()[:8] or 'nothing', mine[:8]))
    print('dev-branch: %s on GitHub is what the hub shows' % mine[:8])
