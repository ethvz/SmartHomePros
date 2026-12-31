#!/usr/bin/env python3
"""Builds the "SHP Design Hub" artifact: Ethan's one place for the app (tools/hub/ is the hub's own page).

  python3 tools/hub.py            build everything in _artifact/ (tools/artifact-sync.sh build runs this)
  python3 tools/hub.py --quick    only the hub's own page, on top of the last build

The demo shows the same app in three versions, all in one folder (app/), so pictures and videos are stored once:
  live    exactly what is on GitHub's main, which is what the live link serves
  next    main + the branches in BRANCHES + every open pull request that merges cleanly: done, but not live yet. The hub calls it
          "Not published". Those branches go to main only when Ethan says so
  given   the version of the last package handed over for the company app (tools/hub/handoffs.json, newest first)
Live keeps the plain file names. A file that is different in another version sits beside it as name.next.ext / name.given.ext, and
the files that point to it are copied the same way, pointing to the copy.

Tasks check themselves off with proof. A commit that finishes one (tools/hub/tasks.json) ends its message with these two lines:
  Hub-Task: ds-green
  Hub-Proof: One green left in the code, counted by script on December 28.
Without the proof line it shows as started and stays open. Seen on a real device is Ethan's own mark, set in the hub.

"What's new" on every page and the badges in the menu come from tools/hub/news.json, written by this build: it compares what the hub
holds now with what it held at the last build. A change to the hub's own page needs a line in log.json, or the build stops.

Everything the hub lists is worked out here from git and from the files, never typed by hand: what is released (and in which version),
what is not, what changed since the last package, and what the artifact leaves out for space (every file of the live app that is
not in the artifact, so a new gap shows up by itself).

Private things never go in this public repo. They sit in git's shared folder on Ethan's Mac, shp-hub-private/ (person.txt: who gets the
packages; *.md: plans), and are published in hub/private.json. A copy built elsewhere leaves the published one in place.
"""
import ast, base64, collections, datetime, gzip, hashlib, json, os, re, shutil, struct, subprocess, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import devbranch

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(os.environ.get('HUB_OUT') or ROOT / '_artifact')
SRC = ROOT / 'tools' / 'hub'
WORK = Path(os.environ.get('SHPC_HUB_WORK') or Path.home() / '.shp-hub')   # the versions' files, kept between builds
OWNER = WORK / 'owner'   # plans, decisions and their news: never a file of the artifact. They go in its database under owner/ (only Ethan reads it)
OWNP = ('decide', 'plans')
REPO = 'ethvz/SmartHomePros'
BRANCHES = (('claude/artifact-next', 'Refinements'), ('claude/project-thread-42zz2x', 'New 3D Home'), ('claude/home-sunset', 'New 3D Home'), ('claude/project-thread-hmed8m', 'Wider product tiles'), ('claude/specs-3d-view', 'Specs in 3D'))   # shown in the demo before they are live
SAY = {'19a23dd2': 'The house opens in day or night like the app’s own look, and its tiles and buttons follow it. The buttons at the top are plain words.', '5d1dcd75': 'While two sections scroll past each other, each one’s own color reaches both screen edges. No text or tiles move.', '67d4d303': 'The graphic fills most of the header, with only a see-through fade under the title and description. One rule for every announcement, built in or posted.', 'a53d57b7': 'The header stays in front, every widget grows under the mouse, and a click anywhere on it opens it.', '62f0d362': 'Rebuilt from the official pictures: the ribs, the vents, the three gray buttons and the openings.', '60a1ba3d': 'Bathroom mirrors show the room, the garage has its own light, and plain walls and doors have no smudges.', 'b5d6bc7a': 'The Motion Sensor, Glass Break, Firefighter and myQ are closer to the official pictures.', 'f8cacfee': 'Shadows and words are there from the first moment, tiles are frosted glass, and photos keep more of their color. On the Duo, About, Videos and Yard Sign have their own pill.', '4ee789c7': 'Compatibility and History rest at their very end, and a tap on the section menu stays where it lands.', 'd7ca1bc7': 'The Smart Plug, Smoke & CO, Firefighter, Glass Break, Motion Sensor, Panic Pendant and Smart Lock are closer to the official pictures. myQ also turns in 3D in Specs.', '258b54a4': 'Words are dark from the first moment, the background photos are back, and buttons and menus have no shadows behind them.', 'c9752992': 'Products throw soft, real shadows. The doorbell\u2019s back plate matches the official picture, also in Specs. The street has small homes, leafy trees and lamps that light up at night.', '626b2682': 'The pictures, files, dates and who sees it can change after posting, and calendar events are edited in place. Two switches in Admin let an owner give this to someone else.', 'b0d3d7d2': 'The Patents page is removed. On About, an arrow shows only on the tiles that open something.', '8fa7c3c7': 'A swipe or a turn of the mouse wheel lands on the next section, up and down. Swiping up no longer jumps to Overview.', '6bf7aba1': 'Closed, the side menu shows icons only. Open and sideways, very small names sit under them.', 'dd320b11': 'Icons and spacing follow the sizes Apple uses for its own side menus. The Bird\u2019s-eye button stays clear of All Products.', 'ebb46449': 'The white rows on Packages reach past the words.', '8aa110d1': 'A trial. One house with one set of colors by day and by night: new stone, siding, roof, front door, pillars, lawn, kitchen counters, garage lights and house keys.', '168847df': 'A trial. In Light, every page of Fast Pitch and Fast Recruit is light. Sections that are one full photo keep the photo and white words, and Specs stays dark.', '1df85153': 'They no longer start as the old tiles until you edit, and the layout stays when you use the other version.', 'f08d1337': 'Open and sideways, the words on Hardware are easier to read and never run under the menu.', '065fe98a': 'Every product sits in the exact middle on every screen, and gets a little smaller where its labels would reach the menu.', 'b35c02db': 'A trial. Closed, or open and sideways, every menu pill stands under the clock on the right. Open and upright, it runs along the bottom. The pills are frosted glass with names.', '5bb54f7c': 'A trial. Fast Pitch, Fast Recruit, Pulse and Conveyour can be moved, resized and taken off the Dashboard like the other widgets.', '139faf77': 'A trial. New layouts for iPhone, the upright iPad, the Duo and computers, and a light look for Fast Pitch and Fast Recruit.', 'claude/project-thread-jqh2lv': 'In Fast Pitch, the Overview button in each product\u2019s section menu shows that product instead of one shared icon. Approved, and waiting for its turn to go live.', '43b1d87e': 'Waiting for Ethan\u2019s look. Stone and vertical walnut on the outside, a day and night switch at the bottom right with menus that read clearly by day, closer Smart Hub screens, and a loading fix. The sunset and sunrise are not in it yet.', 'a302afa5': 'Waiting for Ethan\u2019s look. The Motion Sensor, Firefighter, myQ, Indoor Camera, Key Fob and Panic Pendant, corrected from the real pictures. The new shapes are in Specs too, except myQ, which has no 3D there.', 'claude/specs-3d-view': 'Every product turns as you go between Hardware and Specs, like the Smart Hub. On iPads and computers it is live 3D and you can drag it; iPhones and the Duo play a short ready-made turn to save memory. See inside is out for now.', 'claude/project-thread-42zz2x': 'Ready to look at: the Indoor, Outdoor and Doorbell cameras, Spotlight Pro, the Smart Lock, and every room of the house.'}   # what to say about a branch, in place of its own notes
PIN = {'claude/home-sunset': '9b720746', 'claude/project-thread-42zz2x': 'f08b4549', 'claude/project-thread-hmed8m': '35639dcc', 'claude/specs-3d-view': '46264336'}   # a branch shown only up to this commit: what came after is not ready to look at
# a branch that is only on this Mac so far, and the commit of another shown branch it stands on (its own work is what comes after that)
LOCAL = {'claude/home-sunset': 'f08b4549', 'claude/project-thread-42zz2x': 'origin/main'}
# a version number on a line both sides changed: the demo's copy takes the branch's number for the merge, and its own again after it
STAMP = {'claude/specs-3d-view': ('pitch/index.html', r'(assets/tour/index\.html\?v=)(\d+)')}
# words main's side added to a line the branch changed too: out for the merge, back in after it, so the line keeps both
BOTH = {'claude/specs-3d-view': ('pitch/index.html', "accelerometer'); tourRdy=false; box.appendChild(f);", "accelerometer'); box.appendChild(f);")}
# single commits taken from further up a pinned branch, without what lies between
PICK = {'claude/specs-3d-view': ['61276a79', '90290ac9', '66ee3bfa', '317a2c0e', 'fa18ef40']}
# work that stands on an earlier copy of the Dev Branch or on other work shown here: only what it adds to that goes on top of everything else, last and in this order. (branch, its commit, the commit it stands on, name)
ONTOP = [('claude/project-thread-hmed8m', '139faf77', '3a57cfd2', 'Screen sizes'), ('app-widgets-trial', '5bb54f7c', '67ad81e5', 'App widgets'), ('hardware-center-trial', '065fe98a', '96a20ffb', 'Hardware'), ('claude/project-thread-hmed8m', 'b35c02db', '96a20ffb', 'Duo menus'), ('duo-margin-trial', 'f08d1337', '70e6acf5', 'Hardware'), ('app-widgets-fit-trial', '1df85153', 'e5b4b10b', 'App widgets'), ('claude/project-thread-hmed8m', '168847df', '5d614b7c', 'Light look'), ('claude/home-one-light', '8aa110d1', '5d614b7c', 'New 3D Home'), ('claude/project-thread-hmed8m', 'dd320b11', 'be90464a', 'Duo menus'), ('packages-light-trial', 'ebb46449', '3e61a6d8', 'Light look'), ('claude/project-thread-hmed8m', '6bf7aba1', '87d32e8a', 'Duo menus'), ('patents-trial', 'b0d3d7d2', '9de6ae69', 'About'), ('claude/home-one-light', 'c9752992', '3635b516', 'New 3D Home'), ('claude/project-thread-hmed8m', '258b54a4', '53e827dd', 'Light look'), ('claude/home-one-light', 'd7ca1bc7', 'c9752992', 'New 3D Home'), ('claude/project-thread-hmed8m', 'f8cacfee', '5f593286', 'Light look'), ('claude/home-house-for-dev', 'b5d6bc7a', '1009652a', 'New 3D Home'), ('claude/home-house-for-dev', '60a1ba3d', 'b5d6bc7a', 'New 3D Home'), ('claude/home-house-for-dev', '62f0d362', '60a1ba3d', 'New 3D Home'), ('widgets-hover', 'a53d57b7', '9adfa33b', 'Dashboard'), ('widgets-hover', '67d4d303', 'a53d57b7', 'Dashboard'), ('home-myq-frame', '19a23dd2', '62f0d362', 'New 3D Home'), ('edge-to-edge', '5d1dcd75', 'fec41bdf', 'Product pages')]   # (widgets-hover, patents-trial, claude/home-one-light, claude/home-house-for-dev, packages-light-trial = d32c8637 fitted to main v12.30.1, app-widgets-trial, app-widgets-fit-trial = 390d45b0 fitted to dev, duo-margin-trial and hardware-center-trial, eabe5454 + b0af9ced fitted to dev, are only on this Mac)
# clearer words for a change whose own title is out of date ('' = not listed: another entry says it)
TITLE = {'19a23dd2': '3D Home: buttons and tiles follow day and night', '5d1dcd75': 'Product pages scroll edge to edge', '67d4d303': 'Dashboard: the announcement fills the header', 'a53d57b7': 'Dashboard: widgets that grow and open on a click', '62f0d362': '3D Home and Specs: a new Smoke & CO', '60a1ba3d': '3D Home: mirrors, garage, car and smooth walls', 'b5d6bc7a': '3D Home and Specs: four products corrected again', 'f8cacfee': 'Light look: right from the first moment', '4ee789c7': 'Product pages: two more scrolling fixes', 'd7ca1bc7': '3D Home and Specs: seven products corrected, and myQ in 3D', '258b54a4': 'Light look: no blink, photos back, no shadows behind buttons', 'c9752992': '3D Home: soft shadows, the doorbell\u2019s back plate and a new neighborhood', '626b2682': 'Announcements and events can be fully edited in the app', 'b0d3d7d2': 'About: no Patents page, and arrows only where a tile opens', '8fa7c3c7': 'Product pages: scrolling stops at every section', '6bf7aba1': 'iPhone Duo: no names on the closed screen, very small ones on the open one', 'dd320b11': 'iPhone Duo: the side menu has larger icons and Apple\u2019s spacing', 'ebb46449': 'Packages in Light: the rows reach past the words', '8aa110d1': '3D Home: the house rebuilt inside and out', '168847df': 'The light look on every page', '1df85153': 'The four apps are widgets right away', 'f08d1337': 'iPhone Duo: Hardware words are bigger and stay clear of the menu', '065fe98a': 'Hardware and Specs: every product in the middle', 'b35c02db': 'iPhone Duo: menus down the right side, or along the bottom', '5bb54f7c': 'The four Dashboard apps are widgets', '139faf77': 'New layouts for every screen size, and a light look', '4f2596b6': '3D Home: sunset and sunrise with a moving sun', 'cb8a4a86': '', 'd2a41e97': '', '3cfd2995': '3D Home: menus and buttons are readable by day', 'e3127791': '3D Home: the Outdoor Camera\u2019s light ring matches its frame', '5fe6d243': '3D Home: the phone and the Door Sensor corrected', 'e8f8161f': '3D Home: the light bars glow like the real ones', '43b1d87e': '3D Home: day and night, and a new outside', 'a302afa5': '3D Home: six products shaped like the real ones', '4f21e822': '3D Home: the cameras always keep their new look', '206bef60': 'Overview icon is the product itself', 'e55bafae': '', '1a9eb66b': '', '5598f063': '', '62f36b2c': '', '1381b5f7': 'Works With: the tiles stay still when you pick another product', '7f43adbd': '', 'd71d36e0': '',
         'd44b8b98': '', '6c734f91': 'Works With: Smart Actions on every product, behind its own green button', '46264336': 'Hardware and Specs: each product turns in 3D', 'f4511fab': 'Fast Pitch: a link to a section lands on it even when the page above is still loading'}
GOES = {'19a23dd2': 'pitch:3d', '5d1dcd75': 'pitch:chime/specs', '67d4d303': 'shp:', 'a53d57b7': 'shp:', '62f0d362': 'pitch:3d', '60a1ba3d': 'pitch:3d', 'b5d6bc7a': 'pitch:3d', 'f8cacfee': 'recruit:awards', '4ee789c7': 'pitch:compat', 'd7ca1bc7': 'pitch:3d', '258b54a4': 'recruit:awards', 'c9752992': 'pitch:3d', '626b2682': 'shp:ann', 'b0d3d7d2': 'pitch:about', '8fa7c3c7': 'pitch:ocp', '206bef60': 'pitch:lock', '1381b5f7': 'pitch:ocp/with', '43b1d87e': 'pitch:3d', 'a302afa5': 'pitch:3d', '6c734f91': 'pitch:ocp/act', '46264336': 'pitch:ocp/specs'}   # where a tap on one of them goes, when the words point elsewhere
# open pull requests the demo leaves out, and why
LEAVE_OUT = {}
# open pull requests that are in the demo already, as a commit in ONTOP: the pull request's commit it stands for (509 = 8fa7c3c7)
FITTED = {}
# a second thing in the same pull request that gets a line of its own on the list
ALSO = {}
# the same for one commit in ONTOP that brings several things: each gets its own line, under the commit that made it
WITH = {'19a23dd2': [{'c': '26fa641c', 'b': 'New 3D Home', 't': '3D Home: the Smart Lock sits flat, and myQ has its cord', 's': 'Every wall and door product touches what it is mounted on. The garage controller’s cord runs down to an outlet, only in the 3D Home.', 'a': ['Fast Pitch'], 'go': 'pitch:3d'}],
        'b5d6bc7a': [{'c': 'de043b9b', 'b': 'New 3D Home', 't': '3D Home: the Doorbell Camera like its marketing picture', 's': 'Up close and standing still, it gets soft light, a deep black face and one reflection across it.', 'a': ['Fast Pitch'], 'go': 'pitch:3d'}, {'c': '916260f7', 'b': 'New 3D Home', 't': 'Specs: the Thermostat’s and Keypad’s light falls on the wall', 's': 'It follows the product as it turns. A swipe beside a product scrolls the page.', 'a': ['Fast Pitch'], 'go': 'pitch:therm/specs'}],
        'f8cacfee': [{'c': 'ffc2418c', 'b': 'Duo menus', 't': 'iPhone Duo: About, Videos and Yard Sign in their own pill', 's': 'They stand below the categories. The open Duo’s About photo stays clear of the buttons above it.', 'a': ['Fast Pitch'], 'go': 'pitch:home'}],
        '258b54a4': [{'c': '3fe37013', 'b': 'Duo menus', 't': 'iPhone Duo: the side menu steps back into its corner', 's': 'Left alone for 2 seconds it fades and gets smaller, and a scroll brings it back. Its names are light gray, it also holds About, Videos and Yard Sign, and pages use the space on the left.', 'a': ['Fast Pitch', 'Fast Recruit', 'Dashboard'], 'go': 'pitch:home'}],
        '8aa110d1': [{'c': '60f6e592', 'b': 'New 3D Home', 't': '3D Home: move freely around the house', 's': 'Pinch to move in, slide with two fingers, or tap the floor to stand there.', 'a': ['Fast Pitch'], 'go': 'pitch:3d'},
                     {'c': '24fbceb7', 'b': 'New 3D Home', 't': 'PreView: products open upright and turn freely', 's': 'One finger turns them any way.', 'a': ['Fast Pitch'], 'go': 'pitch:3d'}]}
# one branch that holds several pull requests at once (they clash one by one): it goes in instead of them, they stay listed one by one
TOGETHER = {}
# unreleased pages Ethan took off the GitHub link but keeps here (2026-12-28): the merge that removed them is undone in Not published.
# Bringing one back for real: put its parts back in the app and take its line out here (the whole entry once none is left)
KEPT = {'ce3b80be': [('Dashboard: Forum', 'shp:forum')],
        '2e06ebb6': [('Fast Recruit: %s section' % n, 'recruit:' + k) for n, k in (('Vs. Pest Control', 'vs-pest-control'), ('Vs. Solar', 'vs-solar'), ('Vs. Life Insurance', 'vs-life-insurance'),
                     ('Swag', 'swag'), ('Competitions', 'competitions'), ('Actual Earnings', 'actual-earnings'), ('Pro Spotlight', 'pro-spotlight'))]
                    + [('Dashboard: %s widget (hold a widget, then +)' % n, 'shp:') for n in ('My FP+', 'Watch list', 'Team board')] + [('Notifications: Activity tab', 'shp:ann'), ('Fast Pitch: Privacy Policy link in the menu', 'pitch:home')]}
# a removal that came with other things that stay (504 also brought the customer videos): this commit puts only that part back (a branch only on this Mac)
BACK = {'ce3b80be': ('forum-stays-v2', '5fccca32'), '2e06ebb6': ('unfinished-stay-trial', '5057d4ba')}   # (both fitted to main v12.30.2)
LIVE_URL = 'https://ethvz.github.io/SmartHomePros/'
TEXT = ('.html', '.js', '.css', '.json', '.webmanifest')
PAGES = ('index.html', 'pitch/index.html', 'recruit/index.html')
# written by the build from other files: when two changes both rewrote one, main's copy is taken and the build runs again
BUILT = {'nav/ver.js', 'pitch/offline.json', 'recruit/index.html', 'recruit/sw.js', 'recruit/proto.json', 'sw.js', 'connect/whatsnew.js'}
# checks the Dev Branch's own work replaced or took out (the Duo's new menus, no Patents page, the Forum and unreleased pages kept here)
GONE_CHECKS = {   # (banner_words_are_whole...: its place was taken by every_banner_picture_fills_the_header, the banner Ethan approved 2026-12-30)
               'banner_words_are_whole_and_clear_of_the_header', 'duo_closed_buttons_clear_of_the_clock_and_footer_bar_full_width', 'duo_upright_side_bar_button_below_the_status_bar', 'pitch_patents_end_above_the_footer',
               'reviews_and_patents_rows_fade_at_the_edge', 'the_forum_stays_off_the_live_app', 'unreleased_pages_stay_off_the_live_app'}
SERVED = re.compile(r'^(index\.html|dock\.js|sw\.js|manifest\.webmanifest|nav/|connect/|pitch/|recruit/|tools/(build|navstamp)\.py|tools/applock)')
# never needed in the artifact: notes, server files and offline helpers (it has no offline mode)
DROP = re.compile(r'(\.md|\.sql)$|^(pitch|recruit)/sw\.js$|^screens\.html$')
SITE = 'connect/site/'   # the public recruiting site (signed-out people only; the artifact is always signed in): left out for the 512-file cap
MB = 1024 * 1024


def sh(*a, cwd=ROOT, env=None, check=True):
    r = subprocess.run([str(x) for x in a], cwd=str(cwd), capture_output=True, text=True, env={**os.environ, **(env or {})})
    if check and r.returncode: raise SystemExit('hub: %s failed\n%s' % (' '.join(map(str, a[:4])), (r.stdout + r.stderr)[-1500:]))
    return r.stdout.strip() if check else r


def git(*a, cwd=ROOT, check=True):
    return sh('git', '-c', 'core.hooksPath=/dev/null', '-c', 'user.name=hub', '-c', 'user.email=hub@localhost', *a, cwd=cwd, check=check)


def tree(name, rev):
    """A clean copy of one version's files in WORK/<name>."""
    d = WORK / name
    if not (d / '.git').exists():
        git('worktree', 'prune'); WORK.mkdir(parents=True, exist_ok=True)
        git('worktree', 'add', '-f', '--detach', d, rev)
    git('merge', '--abort', cwd=d, check=False)
    git('reset', '-q', '--hard', cwd=d); git('checkout', '-q', '--detach', rev, cwd=d); git('clean', '-fdq', cwd=d)
    return d


def ver(rev):
    m = re.search(r"SHP_VER = '([\d.]+)'", git('show', '%s:nav/ver.js' % rev, check=False).stdout)
    return m and m.group(1)


def fetch(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'hub-build'}), timeout=20).read().decode()


# ---- what is different -------------------------------------------------------------------------------------------------------------
AREAS = (('Fast Pitch', re.compile(r'^pitch/')), ('Fast Recruit', re.compile(r'^recruit/')),
         ('Dashboard', re.compile(r'^(index\.html|connect/|dock\.js|sw\.js|manifest|[^/]+\.png$)')), ('Side bar and menus', re.compile(r'^nav/shpnav')),
         ('Database', re.compile(r'^supabase')))
NOISE = {'nav/ver.js', 'pitch/offline.json', 'recruit/sw.js', 'sw.js', 'recruit/proto.json', 'connect/whatsnew.js', 'connect/search.json'}


def areas(files):
    fs = [f for f in files if f not in NOISE and not f.endswith(('.md', '.sql')) or f.startswith('supabase')]
    if 'recruit/src/index.src.html' not in fs and [f for f in fs if f.startswith('recruit/')] == ['recruit/index.html']: fs.remove('recruit/index.html')
    n = 0; own = []
    for f in fs:   # pages whose only change is the stamped number of a shared file do not count (told apart by the caller's file list)
        for a, rx in AREAS:
            if rx.search(f): own.append(a); break
    c = collections.Counter(own)
    return [a for a, _ in AREAS if c[a]]


def real_files(base, head):
    """Files that changed for real between two commits: a page whose only change is a ?v= number is left out."""
    out = []
    for ln in git('diff', '--numstat', '--no-renames', base, head).splitlines():
        a, b, f = ln.split('\t')
        if f in PAGES and a.isdigit() and int(a) + int(b) <= 8:
            d = [l for l in git('diff', '-U0', base, head, '--', f).splitlines() if re.match(r'[+-](?![+-])', l)]
            strip = lambda l: re.sub(r'\?v=[0-9A-Za-z]+', '', l[1:])
            if sorted(strip(l) for l in d if l[0] == '+') == sorted(strip(l) for l in d if l[0] == '-'): continue
        out.append(f)
    return out


def tidy(t):
    t = re.sub(r'\s*\((?:#\d+|v[\d.]+)\)', '', t).strip()
    return t[:1].upper() + t[1:]


def history(base, head):
    """Every change that went live between two versions, newest first."""
    out = []
    for rec in git('log', '--first-parent', '--format=%H%x1f%cs%x1f%s%x1f%b%x1e', '%s..%s' % (base, head)).split('\x1e'):
        rec = rec.strip('\n')
        if not rec: continue
        h, day, s, body = rec.split('\x1f')
        m = re.match(r'Merge pull request #(\d+)', s); n = m and int(m.group(1))
        if m: s = next((l for l in body.splitlines() if l.strip()), s)
        elif re.match(r'Merge ', s): continue
        else:
            m = re.search(r'\(#(\d+)\)\s*$', s); n = m and int(m.group(1))
        fs = real_files(h + '^1', h); ar = areas(fs)
        out.append(place({'t': tidy(s), 'd': day, 'pr': n, 'v': ver(h), 'a': ar, 'c': h[:8]}, body))
    return out


def what_changed(body):
    """The plain-English part of a pull request's text."""
    m = re.search(r'^##+ *(?:What changed|What changes|Summary|What this does)[^\n]*\n(.*?)(?=^##+ |\Z)', body or '', re.S | re.M | re.I)
    t = m.group(1) if m else re.sub(r'<!--.*?-->|^_Requested by.*?$|^🤖.*$|^##.*$|^---.*', '', body or '', flags=re.S if False else re.M)
    t = re.sub(r'<!--.*?-->|^@/\S+|^_Generated.*$|^Version v[\d.]+\S*', '', t, flags=re.M); t = re.sub(r'\[([^\]]+)\]\([^)]*\)', r'\1', t).replace('**', '').replace('`', '')
    t = re.sub(r'\s*\n\s*(?=[^-*\n])', ' ', t.strip())
    t = ' '.join(re.sub(r'^\s*[-*] *', '', l) for l in t.splitlines()).strip()
    if len(t) > 420: t = t[:420].rsplit('. ', 1)[0].rstrip('.') + '.'
    return t


# ---- where to look: the page of the demo that shows a change -------------------------------------------------------------------------
# A commit or pull request can say it itself with a line "Hub-Go: pitch:compat". Otherwise the first line here that fits its title wins.
PLACES = tuple((re.compile(a, re.I), g) for a, g in (
    (r'^(tell dark-mode|remove the last ties|people list sync|download only what changed|auto-update|fix two dashboard crash|send to claude: start)|third-party email|about half the memory|allow a few outside emails', '-'),
    (r'^guards? ', '-'), (r'desktop side bar', 'shp:'),
    (r'compatib', 'pitch:compat'), (r'go!control', 'pitch:hub/cmp'), (r'doorbell history|packages and doorbell', 'pitch:dbcp/hist'), (r'^history:', 'pitch:history'), (r'old screenshot pages', 'pitch:ai'),
    (r'smart hub compare', 'pitch:hub/cmp'), (r'smart hub, upright|smart hub on a', 'pitch:hub'), (r'patents', 'pitch:patents'), (r'product videos', 'pitch:ocp'), (r'camera specs|pitch specs', 'pitch:ocp/specs'), (r'pale product photos', 'pitch:therm'),
    (r'monitoring', 'pitch:monitoring'), (r'protection', 'pitch:protection'), (r'pitch comparison', 'pitch:comparisons'), (r'works with', 'pitch:ocp/with'), (r'section menu.s end', 'pitch:ocp'), (r'\breviews', 'pitch:reviews'), (r'pricing', 'pitch:pricing'),
    (r'doorbell highlights', 'pitch:dbcp/feat'), (r'pitch nrg', 'pitch:nrg'), (r'pitch about', 'pitch:about'), (r'3d home', 'pitch:3d'), (r'gives back', 'pitch:gives'), (r'buyouts', 'pitch:buyouts'), (r'smart thermostat', 'pitch:therm'), (r'ocp highlights', 'pitch:ocp/feat'),
    (r'arrows switch fast pitch', 'pitch:ocp'), (r'recruit products|products pop-up', 'recruit:products'), (r'summer job', 'recruit:summer-job-comparison'), (r'recruit nrg', 'recruit:nrg'), (r'job description', 'recruit:job-description'), (r'recruit travel', 'recruit:travel'),
    (r'environment', 'recruit:environment'), (r'3 year plan', 'recruit:3-year-plan'), (r'calculators', 'recruit:override-calculator'), (r'five freedoms', 'recruit:freedom'), (r'recruit awards', 'recruit:awards'), (r'sales tools', 'recruit:sales-tools'), (r'faqs', 'recruit:faqs'),
    (r'half-screen photos|long section|empty section|header|panels|real phone size|section menu no|wheel over the section|section previews', 'recruit:why-vivint'), (r'recruit menu|recruit hover', 'recruit:recruiting-home'),
    (r'recently deleted|calendar', 'shp:cal'), (r'contacts', 'shp:calls'), (r'counter', 'shp:doors'), (r'insights', 'shp:insights'), (r'admin >|permissions|view as', 'shp:admin'), (r'^push the owner|gear icon', 'shp:settings'),
    (r'sign-in|sign in with|first and last name', 'shp:account'), (r'feedback|edit mode', 'shp:sendfb')))
HOME = {'Fast Pitch': 'pitch:home', 'Fast Recruit': 'recruit:recruiting-home', 'Dashboard': 'shp:', 'Side bar and menus': 'shp:'}
SEEN_ON = tuple((re.compile(a, re.I), e) for a, e in ((r'sideways[^.]*ipad', 'pro side'), (r'upright[^.]*ipad|upright ipad', 'pro up'), (r'sideways[^.]*iphone|iphone[^.]*sideways', 'ip side'), (r'iphone', 'ip up'), (r'desktop|computer|command k|mouse|wheel|control\+|on a mac|escape|hover', 'mac'), (r'upright', 'pro up')))


def place(x, body=''):
    """Adds go (the page to open; '-' = nothing to see), and on (the device it shows on) to one change."""
    m = re.search(r'^Hub-Go: *(\S+)', body or '', re.M | re.I); t = x['t']
    x['go'] = m.group(1) if m else next((g for rx, g in PLACES if rx.search(t)), None) or next((HOME[a] for a in x['a'] if a in HOME), '-')
    if x['go'] != '-': x.update({'on': e for rx, e in SEEN_ON[::-1] if rx.search(t)})
    return x


# ---- the not-released version ------------------------------------------------------------------------------------------------------
NUM = re.compile(r'(\?v=|\bTOURV = )(\d+)\b')
MAINS = {'connect/search.js'}   # bringing the unreleased pages back clashes here with how contacts load since v12.28.7: main's lines stay


def higher(m):
    """One clash: when the two sides differ only in version numbers (?v=12, TOURV = 107), the higher ones; else the clash as it was."""
    a, b = m.group(1), m.group(2)
    if NUM.sub(r'\1', a) != NUM.sub(r'\1', b): return m.group(0)
    bs = iter([int(x[1]) for x in NUM.findall(b)]); return NUM.sub(lambda x: x.group(1) + str(max(int(x.group(2)), next(bs))), a)


def stamps(d, f, mains=False):
    """Clashes that are none: version stamps and numbers of the shared files, and data files that are one long line (merged again piece by
    piece). True when nothing else clashed."""
    t = WORK / 'clash'; t.mkdir(parents=True, exist_ok=True); ps = []; src = []
    for n in (2, 1, 3):
        r = git('show', ':%d:%s' % (n, f), cwd=d, check=False)
        if r.returncode: return False
        src.append(r.stdout)
    one = f.endswith('.json') and not any('\n' in x.rstrip('\n') for x in src)
    for n, x in enumerate(src):
        x = re.sub(r'(\?v=)[0-9a-f]{8}\b', r'\g<1>00000000', x)
        if one: x = re.sub(r'(\\n|\},|",|;|>(?=<))', r'\1\n', x.rstrip('\n')) + '\n'
        ps.append(t / str(n)); ps[-1].write_text(x, encoding='utf-8')
    r = subprocess.run(['git', 'merge-file', '-p', *(['--ours'] if mains and f in MAINS else []), *map(str, ps)], capture_output=True, encoding='utf-8'); s = r.stdout
    if r.returncode: s = re.sub(r'^<<<<<<< [^\n]*\n(.*?)^=======\n(.*?)^>>>>>>> [^\n]*\n', higher, s, flags=re.S | re.M)
    if re.search(r'^(<<<<<<<|>>>>>>>) ', s, re.M): return False
    if one: s = s.replace('\n', '') + '\n'; json.loads(s)
    (d / f).write_text(s, encoding='utf-8'); return True


def merge(d, ref):
    """Merges one line of work into the demo's copy. Returns '' or why it does not fit."""
    r = git('merge', '--no-edit', '--no-ff', '-q', ref, cwd=d, check=False)
    return settle(d, 'merge', r)


def checks(s):
    """guards.py in pieces, in order: {name: text}, a check with its marks and the notes above it"""
    top = ast.parse(s).body; ls = s.splitlines(True); out = collections.OrderedDict(); a = 0
    for i, n in enumerate(top):
        e = n.end_lineno if i < len(top) - 1 else len(ls); x = ''.join(ls[a:e]); a = e
        k = getattr(n, 'name', '') or ast.dump(n.targets[0] if isinstance(n, ast.Assign) else n)[:200]
        while k in out: k += '+'
        out[k] = x
    return out


def blend(d, f):
    """A test, note or build-written file that both sides changed. True when it is merged. Before Dec 30 2026 one whole side was kept, and dev lost six checks and a line of sw.js"""
    src = [git('show', ':%d:%s' % (n, f), cwd=d, check=False) for n in (2, 1, 3)]
    if any(r.returncode for r in src): return False
    src = [r.stdout if r.stdout.endswith('\n') else r.stdout + '\n' for r in src]
    if f == 'tools/guards.py':
        us, base, them = map(checks, src); names = list(them)
        for k in list(us):
            if k in base and us[k] == base[k] and k not in them: del us[k]
            elif k in them and us[k] == base.get(k): us[k] = them[k]
        for i, k in enumerate(names):
            if k in us or k in base: continue   # (already there, or taken out on our side)
            at = next((x for x in reversed(names[:i]) if x in us), None); l = list(us.items()); j = [x for x, _ in l].index(at) + 1 if at else 0
            us = collections.OrderedDict(l[:j] + [(k, them[k])] + l[j:])
        s = ''.join(us.values()); ast.parse(s)
    else:
        t = WORK / 'clash'; t.mkdir(parents=True, exist_ok=True); ps = [t / str(n) for n in range(3)]
        for q, x in zip(ps, src): q.write_text(x, encoding='utf-8')
        s = subprocess.run(['git', 'merge-file', '-p', '--ours', *map(str, ps)], capture_output=True, encoding='utf-8').stdout
        if f.endswith('.json'):
            try: json.loads(s)
            except ValueError: return False
    (d / f).write_text(s, encoding='utf-8'); return True


def all_checks_there(d, refs):
    """every check that any part of the Dev Branch brings is in it, except the ones its own work took out (GONE_CHECKS)"""
    have = set(checks((d / 'tools/guards.py').read_text(encoding='utf-8'))); lost = {}
    for r in refs:
        for k in checks(git('show', r + ':tools/guards.py') + '\n'):
            if k.isidentifier() and k not in have and k not in GONE_CHECKS: lost.setdefault(k, r[:12])
    if lost: raise SystemExit('hub: the Dev Branch lost checks: ' + ', '.join('%s (from %s)' % x for x in sorted(lost.items())))


def settle(d, how, r):
    if not r.returncode: return ''
    clash = bad = git('diff', '--name-only', '--diff-filter=U', cwd=d).splitlines()
    bad = [f for f in bad if not (SERVED.search(f) and f not in BUILT and stamps(d, f, how == 'revert'))]
    real = sorted(f for f in bad if SERVED.search(f) and f not in BUILT)   # (tests and notes that clash do not matter to the demo)
    if not clash or real:
        git(how, '--abort', cwd=d, check=False); git('reset', '-q', '--hard', cwd=d)
        return 'Not in the demo: it changes the same lines as something newer (%s), so it has to be brought up to date first.' % ', '.join(real[:3])
    for f in bad:   # (only what clashes keeps our side; everything else both sides changed comes along)
        if not blend(d, f) and git('checkout', '--ours', '--', f, cwd=d, check=False).returncode: git('rm', '-q', '--ignore-unmatch', '--', f, cwd=d, check=False)
    git('add', '-A', cwd=d); git('commit', '-q', '--no-edit', cwd=d)
    return ''


def build_next(live, warn):
    """main + BRANCHES + every open pull request that merges cleanly. Returns (folder, list of changes, refs shown)."""
    try: prs = json.loads(fetch('https://api.github.com/repos/%s/pulls?state=open&per_page=100' % REPO))
    except Exception as e: raise SystemExit('hub: could not read the open pull requests from GitHub (%s)' % e)
    d = tree('next', live); out = []; refs = []; kept = []
    for c, names in KEPT.items():   # (first, so everything else lands on top of it)
        if git('merge-base', '--is-ancestor', c, live, check=False).returncode: continue
        why = settle(d, 'cherry-pick', git('cherry-pick', git('rev-parse', BACK[c][1]), cwd=d, check=False)) if c in BACK else settle(d, 'revert', git('revert', '--no-edit', '-m', '1', c, cwd=d, check=False)); day = git('show', '-s', '--format=%cs', c)
        if why: warn.append('unreleased pages are NOT in Not published: ' + why)
        kept += [{'c': c + '-' + str(i), 'b': 'Unreleased pages', 't': t, 's': 'Unreleased. Taken off the Main Branch and kept here.', 'd': day, 'a': [t.split(':')[0].replace('Notifications', 'Dashboard')], 'go': go, 'shown': not why, 'kept': 1, **({'why': why} if why else {})} for i, (t, go) in enumerate(names)]
    for b, name in BRANCHES:
        ref = 'refs/heads/' + b if b in LOCAL else 'origin/' + b
        if b not in LOCAL and git('fetch', '-q', 'origin', '+refs/heads/%s:refs/remotes/%s' % (b, ref), check=False).returncode:
            if git('ls-remote', '--heads', 'origin', b): raise SystemExit('hub: could not read the branch ' + b)
            git('update-ref', '-d', 'refs/remotes/' + ref, check=False); continue   # (not started yet, or gone after it went live)
        if b in PIN:
            if git('merge-base', '--is-ancestor', PIN[b], ref, check=False).returncode: raise SystemExit('hub: %s no longer holds %s (PIN)' % (b, PIN[b]))
            if git('rev-parse', PIN[b]) != git('rev-parse', ref) and b not in [x[0] for x in ONTOP]: warn.append('%s has newer work that is not shown (PIN %s)' % (b, PIN[b]))
            ref = git('rev-parse', PIN[b])
        refs.append(ref); f, rx = STAMP.get(b, ('', '')); mine = re.search(rx, (d / f).read_text(encoding='utf-8')) if f else None
        def num(n):
            (d / f).write_text(re.sub(rx, lambda m: m[1] + n, (d / f).read_text(encoding='utf-8')), encoding='utf-8'); git('commit', '-qam', 'version number', cwd=d, check=False)
        if mine: num(re.search(rx, git('show', '%s:%s' % (ref, f)))[2])
        bf, long, short = BOTH.get(b, ('', '', '')); two = bool(bf) and (d / bf).read_text(encoding='utf-8').count(long) == 1
        def swap(x, y):
            t = (d / bf).read_text(encoding='utf-8')
            if t.count(x) != 1: raise SystemExit('hub: %s cannot keep both sides of a line in %s any more (BOTH)' % (b, bf))
            (d / bf).write_text(t.replace(x, y), encoding='utf-8'); git('commit', '-qam', 'both sides of a line', cwd=d, check=False)
        if two: swap(long, short)
        why = merge(d, ref)
        if two: swap(short, long)
        for c in PICK.get(b, []) if not why else []:
            if git('merge-base', '--is-ancestor', c, live, check=False).returncode == 0: continue
            w = settle(d, 'cherry-pick', git('cherry-pick', c, cwd=d, check=False))
            if w: warn.append('%s from %s is NOT in the demo: %s' % (c, b, w))
        if mine: num(mine[2])
        if why: warn.append('%s is NOT in the demo: %s' % (b, why))
        for rec in git('log', '--reverse', '--no-merges', '--first-parent', '--format=%H%x1f%cs%x1f%s%x1f%b%x1e', '%s..%s' % (LOCAL.get(b, live), ref)).split('\x1e'):
            if not rec.strip(): continue
            h, day, t, body = rec.strip('\n').split('\x1f'); ar = areas(real_files(h + '^', h))
            t = TITLE.get(h[:8], t)
            if ar and t: out.append(place({'c': h[:8], 'b': name, 't': tidy(t), 's': SAY.get(h[:8]) or SAY.get(b) or what_changed(re.sub(r'^[A-Z][\w-]+: .*$', '', body, flags=re.M)), 'd': day, 'a': ar, 'shown': not why, **({'why': why} if why else {})}, body))
            if ar and t and h[:8] in GOES: out[-1]['go'] = GOES[h[:8]]
    byone = {}
    for n, (b, c, has) in TOGETHER.items():
        if not {p['number'] for p in prs} & set(has): continue   # (all live or closed)
        git('fetch', '-q', 'origin', '+refs/heads/%s:refs/remotes/origin/%s' % (b, b)); ref = git('rev-parse', c)
        if ref != git('rev-parse', 'origin/' + b): warn.append('%s has newer work that is not shown (TOGETHER %s)' % (b, c))
        why = merge(d, ref); byone.update({x: why for x in has})
        if why: warn.append('%s is NOT in the demo: %s' % (b, why))
        else: refs.append(ref)
    for p in sorted(prs, key=lambda p: p['number']):
        if p['number'] in TOGETHER: continue
        if p['head']['ref'] in dict(BRANCHES): continue
        if p['number'] in FITTED:
            if p['head']['sha'][:8] != FITTED[p['number']]: warn.append('pull request %d has newer work that is not shown (FITTED %s)' % (p['number'], FITTED[p['number']]))
            continue
        ref = 'origin/' + p['head']['ref']
        git('fetch', '-q', 'origin', '+refs/heads/%s:refs/remotes/%s' % (p['head']['ref'], ref))
        if p['head']['ref'] in PIN:
            c = git('rev-parse', PIN[p['head']['ref']])
            if git('merge-base', '--is-ancestor', c, ref, check=False).returncode: raise SystemExit('hub: %s no longer holds %s (PIN)' % (p['head']['ref'], c[:8]))
            if c != git('rev-parse', ref): warn.append('%s has newer work that is not shown (PIN %s)' % (p['head']['ref'], c[:8]))
            ref = c
        base = git('merge-base', live, ref); fs = real_files(base, ref); ar = areas(fs)
        item = {'pr': p['number'], 't': TITLE.get(p['number']) or tidy(p['title']), 's': what_changed(p.get('body')), 'd': p['updated_at'][:10], 'a': ar, 'draft': p['draft'], 'h': p['head']['sha'][:8], 'shown': False}; place(item, p.get('body'))
        if p['number'] in GOES: item['go'] = GOES[p['number']]
        out.append(item)
        if not ar:
            off = {f for f in fs if SERVED.search(f)} & {'pitch/offline.json', 'sw.js', 'recruit/sw.js'}
            item['why'] = 'It changes offline downloads, which the demo does not have.' if off else 'Nothing to see in the app: it changes tools or notes.'
            if off: item['a'] = ['Offline downloads']
            continue
        n = p['number']; why = LEAVE_OUT.get(n) or (byone[n] if n in byone else merge(d, ref))
        if why: item['why'] = why; continue
        item['shown'] = True
        if n not in byone: refs.append(ref)
        for x in ALSO.get(n, []): out.append({'d': item['d'], 'shown': True, **x})
    for b, c, on, name in ONTOP:
        ref = 'refs/heads/' + b if git('ls-remote', '--heads', 'origin', b) == '' else 'origin/' + b
        if git('merge-base', '--is-ancestor', c, ref, check=False).returncode: raise SystemExit('hub: %s no longer holds %s (ONTOP)' % (b, c))
        if git('rev-parse', c) != git('rev-parse', ref) and c == [x[1] for x in ONTOP if x[0] == b][-1]: warn.append('%s has newer work that is not shown (ONTOP %s)' % (b, c))
        one = git('commit-tree', c + '^{tree}', '-p', on, '-m', TITLE[c])
        why = settle(d, 'cherry-pick', git('cherry-pick', one, cwd=d, check=False)); refs.append(git('rev-parse', c))
        if why: raise SystemExit('hub: %s does not fit on top any more: %s' % (c, why))
        out.append({'c': c, 'b': name, 't': TITLE[c], 's': SAY[c], 'd': git('show', '-s', '--format=%cs', c), 'a': areas(real_files(on, c)), 'go': GOES.get(c, 'shp:'), 'shown': True})
        out += [{'d': git('show', '-s', '--format=%cs', x['c']), 'shown': True, **x} for x in WITH.get(c, [])]
    all_checks_there(d, [live, *refs])
    if any(i['shown'] for i in kept + out):
        sh(sys.executable, 'tools/build.py', cwd=d); sh(sys.executable, 'tools/navstamp.py', cwd=d)
        f = d / 'nav/ver.js'; s = re.sub(r"(SHP_VER = ')[^']+", lambda m: m[1] + ver(live) + ' preview', f.read_text())   # never a number a launch has used or will use
        if ver(live) + ' preview' not in s: sys.exit('hub: could not mark the Not published version as a preview')
        f.write_text(s)
    return d, kept + out, refs


def points(todo, warn):
    """the Not published page's list: one entry per thing that can go live by itself (tools/hub/launch.json), each with its parts"""
    left = {str(u.get('pr') or u['c']): u for u in todo if not u.get('kept')}; out = []
    for q in json.load(open(SRC / 'launch.json'))['points']:
        u = [left.pop(str(k)) for k in q['of'] if str(k) in left]
        if not u and q['st'] != 'live' and not q.get('far'): raise SystemExit('hub: launch.json: %s is not in Not published any more (live? then st = live and its version)' % q['id'])
        if q['st'] == 'live' and (u or not q.get('v')): raise SystemExit('hub: launch.json: %s says live, but %s' % (q['id'], 'it is still only in Not published' if u else 'has no version'))
        if q['st'] == 'ask' and not all(x['shown'] for x in u): raise SystemExit('hub: %s can be pushed but is not in the demo' % q['id'])
        x = {k: v for k, v in q.items() if k != 'far'}
        if u: x.update(s=q.get('s') or u[0]['s'], d=max(i['d'] for i in u), a=sorted({a for i in u for a in i['a']}), parts=[i['t'] for i in u] if len(u) > 1 else [])
        g = next((i for i in u if i['shown'] and i.get('go', '-') != '-'), None)
        if g and 'try' not in x: x['try'] = {k: g[k] for k in ('go', 'on') if g.get(k)}
        if q.get('far') or u and not any(i['shown'] for i in u): x['out'] = 1   # not in the Dev Branch version
        out.append(x)
    miss = ['%s %s' % (k, u['t']) for k, u in left.items() if u['a']]
    if miss: raise SystemExit('hub: in Not published, but not in launch.json: ' + '; '.join(miss))
    kept = collections.OrderedDict()   # pages that stay in the hub: one entry for each app, its pages inside
    for u in todo:
        if u.get('kept'): kept.setdefault(u['a'][0], []).append(u)
    for a, l in kept.items():
        out.append({'id': 'kept-' + a.lower().replace(' ', '-'), 'c': '', 'st': 'off', 't': '%s: %s' % (a, 'pages that are not ready' if len(l) > 1 else l[0]['t'].split(': ', 1)[-1]), 's': 'Unfinished, or filled with sample content.' if len(l) > 1 else '', 'a': [a],
                    'parts': [{'t': u['t'].split(': ', 1)[-1], 'go': u['go']} for u in l] if len(l) > 1 else [], **({'try': {'go': l[0]['go']}} if len(l) == 1 else {})})
    if len({x['id'] for x in out}) != len(out): raise SystemExit('hub: launch.json: two points share an id')
    pg = (SRC / 'index.html').read_text(encoding='utf-8')   # the Dev Branch page draws groups() and the demo's tracker the same points
    for f, g in (('track', 'pts()'), ('changes', 'groups()')):
        b = pg[pg.index('function %s() {' % f):]; b = b[:b.index('\n}\n')]
        if b.count(g) != 1 or 'D.unreleased' in b or 'D.points' in b: raise SystemExit('hub: %s() no longer draws the one shared list (%s)' % (f, g))
    return out


def before(rev):
    """the app as it was at one commit, ready to be photographed (WORK/was/app)"""
    d = tree('old', rev); a = art(d, 'old'); r = WORK / 'was'; shutil.rmtree(r, ignore_errors=True); r.mkdir(); shutil.move(str(a), str(r / 'app')); return r


def pictures(pts, live, warn, since):
    """Before | after: one pair (or more: pics) for each point. Ready to push: hub/shots.webp, on the Dev Branch page and in the lists. All others: hub/shots2.webp, only loaded when one is
    opened in What's new. A picture belongs to the commit it was taken of (before: the live version, after: the point's own commit) and to how it was taken; when one changes it is
    taken again. For a point that is live: before = the version just before its launch, after = the live app; those are taken once and kept."""
    from PIL import Image
    keep = WORK / 'shots'; keep.mkdir(parents=True, exist_ok=True); jobs = {}; rows = []; how = hashlib.sha1('\n'.join(l for l in (SRC / 'shoot.py').read_text(encoding='utf-8').splitlines() if 'errs' not in l).encode()).hexdigest()[:8]
    for p in pts:
        out = p.get('out') or p['st'] == 'off'; pics = [] if out else p.get('pics') or ([p['try']] if p['st'] == 'ask' and p.get('try') else [])
        if p['st'] == 'ask' and not pics: warn.append('launch.json: %s has no screen for its before and after pictures' % p['id'])
        was = ([x['c'] for x in since if x['v'] == p.get('v')] or [''])[-1] if p['st'] == 'live' else ''   # (the launch itself: a later merge without app changes keeps its version)
        if p['st'] == 'live' and not was: continue
        for q in pics:
            pair = []
            for v, c in ((('was', git('rev-parse', was + '^1')), ('live', was)) if was else (('live', live[:8]), ('next', p['c']))):
                if q.get('new') and not pair: pair.append(None); continue
                j = {'v': 'live' if v == 'was' else v, 'go': q['go'], 'on': q.get('on', 'pro side'), 'do': q.get('do', '') if v == 'next' or not q.get('doafter') else '', 'wait': q.get('wait', 0) if v == 'next' or not q.get('doafter') else 0, **({'box': q['box']} if q.get('box') else {}), **({'lt': 1} if q.get('lt') else {}), **({'hov': q['hov']} if q.get('hov') else {})}
                f = keep / (hashlib.sha1(json.dumps([c, '' if was else how, j], sort_keys=True).encode()).hexdigest()[:16] + '.png'); pair.append(f); l = jobs.setdefault(c if v == 'was' else '', [])
                if not f.exists() and not any(x['out'] == str(f) for x in l): l.append({**j, 'out': str(f)})
            rows.append((p, q, pair))
    for c, l in jobs.items():
        for again in range(3):   # (the test browser itself goes down now and then: only the pictures still missing are taken again, and the build says so)
            l = [j for j in l if not Path(j['out']).exists()]
            if not l: break
            (WORK / 'jobs.json').write_text(json.dumps(l)); r = sh(Path.home() / '.shp-sweep/bin/python', SRC / 'shoot.py', before(c) if c else OUT, WORK / 'jobs.json', check=False)
            if not r.returncode: break
            e = r.stdout + r.stderr
            if again == 2 or not re.search('Target crashed|TargetClosed|Timeout|getShaderPrecisionFormat', e): raise SystemExit('hub: shoot.py failed\n' + e[-1500:])
            print('note: the test browser went down while taking pictures, trying again')
    used = {f for _, _, pair in rows for f in pair if f}
    for f in keep.glob('*.png'):
        if f not in used: f.unlink()
    for p in pts:   # (pg = every page a change is on: What's new lists it on each of them)
        g = {q['go'] for q in (p.get('pics') or []) + (p.get('parts') or []) + [p.get('try') or {}] if isinstance(q, dict) and q.get('go')}; g and p.update(pg=sorted(g)); p.pop('pics', None)
    def pack(mine, name):
        ims = {f: Image.open(f) for _, _, pair in mine for f in pair if f}; W = 1080; at = {}; x = y = tall = 0   # side by side while they fit, then a new row
        for f, i in ims.items():
            if x + i.width > W: x = 0; y += tall; tall = 0
            at[f] = [x, y, i.width, i.height, name]; x += i.width; tall = max(tall, i.height)
        return ims, W, y + tall, at
    sheets = [('', [r for r in rows if r[0]['st'] == 'ask'])]; n = 2; cur = []
    for r in [r for r in rows if r[0]['st'] != 'ask']:   # (a sheet holds what fits in 12000 pixels of height, one point's pair always together)
        if cur and pack(cur + [r], '')[2] > 12000: sheets.append((str(n), cur)); n += 1; cur = []
        cur.append(r)
    sheets.append((str(n), cur))
    small = []
    for name, mine in sheets:
        if not mine: continue
        ims, W, H, at = pack(mine, name)
        if H > 16000: raise SystemExit('hub: too many pictures for one file (shots%s)' % name)
        im = Image.new('RGB', (W, H))
        for f, i in ims.items(): im.paste(i, tuple(at[f][:2]))
        im.save(OUT / 'hub' / ('shots%s.webp' % name), 'WEBP', quality=62, method=6)
        for p, q, pair in mine:
            p.setdefault('shots', []).append({'a': at.get(pair[0]), 'b': at[pair[1]], 'z': [W, H], **({'move': q['move']} if q.get('move') else {})})
            small += [(p['shots'][-1], m, ims[f]) for m, f in zip('ab', pair) if f]
    small_pics(small)


def small_pics(small):
    """Small copies of the before and after pictures for the What's new list, which shows all of them at once: hub/thumbs<n>.webp, about 5 KB a picture. The large ones load when one is opened."""
    from PIL import Image
    sheets = [[]]; x = y = tall = 0
    for s, m, im in small:
        w = 300 if im.width >= im.height else 200; h = round(im.height * w / im.width)
        if x + w > 1200: x = 0; y += tall; tall = 0
        if y + h > 5000: sheets.append([]); x = y = tall = 0
        sheets[-1].append((s, m, im, x, y, w, h)); x += w; tall = max(tall, h)
    for n, l in enumerate(sheets):
        if not l: continue
        H = max(y + h for *_, y, w, h in l); sh = Image.new('RGB', (1200, H))
        for s, m, im, x, y, w, h in l: sh.paste(im.convert('RGB').resize((w, h), Image.LANCZOS), (x, y)); s['t' + m] = [x, y, w, h, 't%d' % n]; s.setdefault('tz', {})['t%d' % n] = [1200, H]
        sh.save(OUT / 'hub' / ('thumbs%d.webp' % n), 'WEBP', quality=52, method=6)


# ---- tasks a commit finished -------------------------------------------------------------------------------------------------------
def finished(given, live, refs, warn):
    """{task: {d, proof, v}} from Hub-Task / Hub-Proof lines (v = the version it went live in, none while it is only in the demo), and
    {task: {d}} for the ones that are started: Hub-Task without a proof."""
    ids = {t['id'] for t in json.load(open(SRC / 'tasks.json'))['tasks']} | {t['id'] for t in (json.load(open(OWNER / 'lists.json'))['tasks'] if (OWNER / 'lists.json').exists() else [])}; out = {}; started = {}
    for rec in git('log', '--reverse', '-i', '--grep=^Hub-Task:', '--format=%H%x1f%cs%x1f%b%x1e', '^' + given, live, *refs).split('\x1e'):
        if not rec.strip(): continue
        h, day, body = rec.strip('\n').split('\x1f'); cur = []
        for k, v in re.findall(r'^Hub-(Task|Proof): *(.+?) *$', body, re.M | re.I):
            if k.lower() == 'task': cur = re.split(r'[,\s]+', v); continue
            for i in cur:
                if i not in ids: warn.append('%s names a task that does not exist: %s' % (h[:8], i)); continue
                out[i] = {'d': day, 'proof': v, 'c': h[:8]}
                if not git('merge-base', '--is-ancestor', h, live, check=False).returncode:
                    on = git('rev-list', '--first-parent', '--ancestry-path', '--reverse', '%s..%s' % (h, live)).split()
                    out[i]['v'] = ver(live if not on else h if h in git('rev-list', '--first-parent', live).split() else on[0])
        for v in re.findall(r'^Hub-Task: *(.+?) *$', body, re.M | re.I):
            for i in re.split(r'[,\s]+', v):
                if i in ids and i not in out: started[i] = {'d': day, 'c': h[:8]}
    return out, started


# ---- what's new, by itself ---------------------------------------------------------------------------------------------------------
def news(data):
    """Compares the hub with how it was at the last build and adds what is different to tools/hub/news.json."""
    f = SRC / 'news.json'; led = json.load(open(f)) if f.exists() else {'state': None, 'news': []}
    h = lambda b: hashlib.sha256(b if isinstance(b, bytes) else b.encode()).hexdigest()[:12]
    today = datetime.date.today().isoformat(); was, add = led['state'], []
    def say(p, t, s=''): add.append({'k': h('%s|%s|%s|%s' % (today, p, t, s)), 'd': today, 'p': p, 't': t, 's': s})
    lh = lambda x: h(json.dumps({k: v for k, v in x.items() if k != 'at'}, sort_keys=True))   # ('at' = where a tap leads: changing it is not news)
    names = lambda l, n=4: '; '.join(l[:n]) + ('; and %d more.' % (len(l) - n) if len(l) > n else '.')
    one = lambda n, a: '%d %s%s' % (n, a, '' if n == 1 else 's')
    T = json.load(open(SRC / 'tasks.json'))['tasks']; Q = json.load(open(SRC / 'decisions.json'))['decisions']
    log = json.load(open(SRC / 'log.json'))['log']; un = {str(u.get('pr') or u['c']): u for u in data['unreleased'] if not u.get('kept')}; rel = {x['pr'] for x in data['since'] if x['pr']}
    built = lambda u: u and (u['shown'] or not u['why'].startswith('Not in the demo'))
    done = lambda t: '' if t.get('real') else 'live' if t.get('hub') or t.get('doc') or t.get('v') or t.get('pr') in rel or data['done'].get(t['id'], {}).get('v') else 'art' if t['id'] in data['done'] or t.get('pr') and built(un.get(str(t['pr']))) else ''
    priv = OWNER / 'plans.json'; plans = {p['k']: h(p['md']) for p in json.load(open(priv))['plans']} if (OUT / 'hub' / 'private.json').exists() else None
    now = {'sent': len(data['given']['history']), 'live': data['live']['v'], 'given': data['given']['c'], 'shown': {k: u['t'] for k, u in un.items() if u['shown']}, 'waiting': {k: u['t'] for k, u in un.items()},
           'since': [x['c'] for x in data['since'] if x['a']], 'tasks': {t['id']: done(t) for t in T}, 'decide': {q['id']: bool(q.get('done')) for q in Q},
           'design': h((SRC / 'design.json').read_bytes()), 'plans': plans if plans is not None else (was or {}).get('plans', {}), 'missing': [m['t'] for m in data['missing']],
           'page': h((SRC / 'index.html').read_bytes() + (SRC / 'sync.js').read_bytes() + (SRC / 'shot.js').read_bytes()), 'log': [lh(x) for x in log]}
    fresh = [x for x, k in zip(log, now['log']) if not was or k not in was['log']]
    if was and now['page'] != was['page'] and not fresh and not os.environ.get('HUB_NOTHING_NEW'):
        raise SystemExit("hub: tools/hub/index.html changed but tools/hub/log.json has no new line. Say what is new, or set HUB_NOTHING_NEW=1 for something nobody can see.")
    for x in reversed(fresh): add.append({'k': lh(x), 'd': x['d'], 'p': x['p'], 't': x['t'], 's': x['s']})
    if was:
        title = {t['id']: t['t'] for t in T}; new = lambda k: [i for i in now[k] if i not in was[k]]
        if len(data['given']['history']) > was.get('sent', 0) and was.get('sent'): say('package', 'A handoff was added to the history', data['given']['history'][0]['t'] + '.')
        if now['given'] != was['given']: say('demo', 'A new package was handed over', 'The comparison now starts from v%s.' % data['given']['v']); say('package', 'A new package was handed over', 'This list starts again from v%s.' % data['given']['v'])
        if now['live'] != was['live']: say('demo', 'The Main Branch is now v' + now['live'], 'The version here moved with it.')
        a = [now['shown'][i] for i in new('shown')]
        if a: say('demo', one(len(a), 'change') + ' added to the Dev Branch', names(a))
        a = [now['waiting'][i] for i in new('waiting')]
        if a: say('changes', one(len(a), 'change') + ' done, not on the Main Branch yet', names(a))
        a = [x['t'] for x in data['since'] if x['a'] and x['c'] not in was['since']]
        if a and now['given'] == was['given']: say('changes', one(len(a), 'change') + ' published, now v' + now['live'], names(a)); say('package', one(len(a), 'more change') + ' to send', names(a))
        hubs = {t['id'] for t in T if t.get('hub')}; a = [title[i] for i, v in now['tasks'].items() if v and not was['tasks'].get(i) and i not in hubs]   # (the hub's own tasks are news of the hub: log.json)
        if a: say('tasks', one(len(a), 'task') + ' checked off', names(a))
        a = [title[i] for i, v in now['tasks'].items() if v == 'live' and was['tasks'].get(i) == 'art']
        if a: say('tasks', one(len(a), 'finished task') + ' published', names(a))
        a = [title[i] for i, v in now['tasks'].items() if was['tasks'].get(i) and not v]
        if a: say('tasks', one(len(a), 'task') + ' open again', names(a))
        a = [title[i] for i in new('tasks') if not now['tasks'][i]]
        if a: say('tasks', one(len(a), 'new task'), names(a))
        a = [q['t'] for q in Q if q['id'] not in was['decide']]
        if a: say('decide', one(len(a), 'new question') + ' for you', names(a))
        a = [q['t'] for q in Q if q.get('done') and not was['decide'].get(q['id'])]
        if a: say('decide', one(len(a), 'question') + ' settled', names(a))
        if now['design'] != was['design']: say('design', 'The design system was updated')
        if plans is not None and plans != was['plans']: say('plans', 'A plan was added' if set(plans) - set(was['plans']) else 'The plans were updated')
        a = [m for m in now['missing'] if m not in was['missing']]
        if a: say('about', 'More had to be left out of the demo', names(a))
        a = [m for m in was['missing'] if m not in now['missing']]
        if a: say('about', 'Back in the demo', names(a))
    have = {x['k'] for x in add}; every = add[::-1] + [x for x in led['news'] if x['k'] not in have]; n = collections.Counter(); keep = []
    for x in every:   # the newest 30 of each page
        n[x['p']] += 1
        if n[x['p']] <= 30: keep.append(x)
    to = {**{(x['p'], x['t']): x.get('at') for x in log}, **{lh(x): x.get('at') for x in log}}
    for x in keep:
        x.pop('at', None)
        at = to.get(x['k']) or to.get((x['p'], x['t']))
        if at: x['at'] = at
    f.write_text(json.dumps({'about': 'Written by tools/hub.py: what is new on each page of the hub, and how the hub was at the last build. Never edit it; commit it with the manifest.', 'news': keep, 'state': now}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    for x in add: print('new on %s: %s' % (x['p'], x['t']))
    return keep


# ---- one version's files -----------------------------------------------------------------------------------------------------------
SAFE = re.compile(r'env\(\s*safe-area-inset-(top|right|bottom|left)\s*(,\s*[^()]*)?\)')
SIMQ = "location.search+(/^shpsim/.test(window.name)?(location.search?'&':'?')+window.name.slice(7):'')"
SIMJS = ("<script id=\"hubsim\">/* the hub's demo names its frame \"shpsim&sim=phone&ua=i&scr=393,852&safe=top,right,bottom,left\": the device the app should believe it is on */"
         "try{(function(){var q=/^shpsim&.*ua=([ipm]).*scr=(\\d+),(\\d+)/.exec(window.name),d=function(o,k,v){Object.defineProperty(o,k,{configurable:true,get:function(){return v}})};"
         "if(q&&q[1]=='m'){if(navigator.maxTouchPoints){d(navigator,'userAgent','Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15');d(navigator,'platform','MacIntel');d(navigator,'maxTouchPoints',0)}d(screen,'width',+q[2]);d(screen,'height',+q[3])}"
         "else if(q){d(navigator,'userAgent',q[1]=='i'?'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'"
         ":'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15');d(navigator,'maxTouchPoints',5);d(navigator,'platform',q[1]=='i'?'iPhone':'MacIntel');d(screen,'width',+q[2]);d(screen,'height',+q[3])}"
         "var m=/^shpsim&.*safe=([\\d.,]+)/.exec(window.name);if(m)m[1].split(',').forEach(function(v,i){document.documentElement.style.setProperty('--sim'+'trbl'[i],v+'px')})})()}catch(e){}</script>")


def art(d, name, ref=None):
    """tools/art.py's packed copy of one version, in WORK/art-<name>, ready to be framed at any device size."""
    out = WORK / ('art-' + name)
    env = {'SHPC_ROOT': str(d), 'SHPC_ART': str(out)}
    if ref: env.update(SHPC_VAR=name, SHPC_REF=str(ref))
    sh(sys.executable, ROOT / 'tools' / 'art.py', env=env)
    for f in sorted(files(out), key=lambda f: f == 'pitch/index.html'):   # (Fast Pitch's page last: it joins files done before it)
        p = out / f
        if DROP.search(f) or f.startswith(SITE): p.unlink(); continue
        if not f.endswith(('.html', '.css', '.js')) or not p.exists(): continue
        s = o = p.read_text(encoding='utf-8')
        s = SAFE.sub(lambda m: 'var(--sim%s,%s)' % (m.group(1)[0], m.group(0)), s)   # (a desktop browser reports no margins: the hub gives them)
        if f == 'recruit/index.html': s = s.replace('new URLSearchParams(location.search)', 'new URLSearchParams(%s)' % SIMQ)
        if f == 'dock.js': s = s.replace('/[?&]sim=/.test(location.search)', '(/^shpsim/.test(window.name)||/[?&]sim=/.test(location.search))')
        if f == 'pitch/index.html': s = join(out, s)
        if f == 'pitch/assets/tour/index.html': s = full(models(out, s))
        if re.match(r'nav/shpnav\.(\w+\.)?js$', f) and 'function deskOn()' in s:   # the desktop layout only starts in the outermost window: in the demo that is the device's own frame
            if s.count('!deskBad && TOPWIN &&') != 1: raise SystemExit('hub: the desktop layout has no switch to open for the demo (art)')
            s = s.replace('!deskBad && TOPWIN &&', '!deskBad && (TOPWIN || (function () { try { return !!parent.HubSync; } catch (e) { return false; } })()) &&')
        if f in PAGES or f == 'recruit/social.html': s = re.sub(r'(<head>\s*(?:<meta charset=[^>]*>)?)', lambda m: m.group(1) + SIMJS, s, count=1)
        if s != o: p.write_text(s, encoding='utf-8')
    return out


def full(s):
    """The 3D Home takes "it was still open" as a crash and shows a plainer house for a month (no reflections, rough edges). In the demo several versions
    are open at once in one browser, so each took the other for a crash (Ethan 2026-12-29: the cameras lost their gloss). Here only a touch device whose whole
    page went away counts, under names of its own, so what a browser remembered before is ignored."""
    new = "if(dead.length){ LS('fpTourLite', String(Date.now()));"   # since 4f21e822 the app tells two open homes apart itself, but not from an older version's note, and a computer never needs the plainer house
    if s.count(new) == 1 and s.count("LS('fpTourLite')") == 1 and s.count("K = 'fpTourOpen'") == 1:
        s = s.replace(new, "if(dead.length){ if(navigator.maxTouchPoints > 1) LS('fpTourLite', String(Date.now()));")
        s = s.replace("K = 'fpTourOpen'", "K = 'hubTourOpen2'").replace("'fpTourLite'", "'hubTourLite'")
        return s.replace("const SS = (k, v) => {", "const SS = (k, v) => { k += location.pathname.split('/').pop();", 1)
    a = "if(+LS('fpTourOpen') > 0){ LS('fpTourLite', String(Date.now())); LS('fpTourOpen', null); }"
    if s.count(a) != 1 or s.count("? String(Date.now()) : null") != 2 or s.count("LS('fpTourLite')") != 1 or s.count("const SS = (k, v) => {") != 1:
        raise SystemExit('hub: the 3D Home notices a crash another way now (full)')
    s = s.replace(a, """const HUBP = (() => { let w = window; try { while(w.parent !== w && w.parent.document) w = w.parent; }catch(e){} return String(w.performance.timeOrigin); })();
{ const m = LS('fpTourOpen'); if(m){ if(navigator.maxTouchPoints > 1 && m.split('|')[1] !== HUBP) LS('fpTourLite', String(Date.now())); LS('fpTourOpen', null); } }""")
    s = s.replace("? String(Date.now()) : null", "? Date.now() + '|' + HUBP : null").replace("'fpTourOpen'", "'hubTourOpen'").replace("'fpTourLite'", "'hubTourLite'")
    return s.replace("const SS = (k, v) => {", "const SS = (k, v) => { k += location.pathname.split('/').pop();", 1)


def models(out, s):
    """The 3D Home's products are one small script each: here they sit in the page itself. As a file of their own (until 2026-12-29) one failed
    download could put every product back on its old built-in model without a word. The new Doorbell also fell back (the red ring Ethan saw) when it was
    built before the logo it prints had arrived, so a page whose models read that picture waits for it first."""
    old = "import('./prod/' + k + '.js?v=' + bust + (n ? '&r=' + n : ''))"; d = out / 'pitch/assets/tour/prod'; ps = sorted(d.glob('*.js')); parts = []
    if s.count(old) != 1 or not ps: raise SystemExit('hub: the 3D Home loads its products another way now (models)')
    for p in ps:
        t = p.read_text(encoding='utf-8'); n = re.subn(r'^export default (?=H => )', 'M[%s] = ' % json.dumps(p.stem), t, flags=re.M)
        if n[1] != 1 or re.search(r'^(?:import|export)\b', n[0], re.M): raise SystemExit('hub: %s is not a plain product file any more (models)' % p.name)
        parts.append('{\n%s\n}' % n[0]); p.unlink()
    d.rmdir(); js = "'use strict';\nconst M = {};\n" + '\n'.join(parts) + '\nreturn M;'; at = '<script type="importmap">'
    if '</script' in js.lower() or s.count(at) != 1: raise SystemExit('hub: the 3D Home models cannot go into the page (models)')
    s = s.replace(at, '<script>window.__HUBM = (() => {' + js + '\n})();</script>\n' + at)
    if 'DEC.logo.image' in js:
        w = 'await Promise.all(keys.map(k => load(k).then('
        if s.count(w) != 1: raise SystemExit('hub: the 3D Home builds its products another way now (models, logo)')
        s = s.replace(w, 'await new Promise(r => { const t0 = performance.now(); (function c(){ const i = DEC.logo.image; if((i && i.width && i.complete !== false) || performance.now() - t0 > 20000) r(); else setTimeout(c, 30); })(); });\n  ' + w)
    return s.replace(old, "Promise.resolve({ default: window.__HUBM[k] })")


def join(out, s):
    """Fast Pitch's upright layouts are 24 small files loaded one after the other: here one .css and one .js per layout (the artifact holds 512 files)."""
    for k in ('pp', 'ipp'):
        for rx, ext, tag in ((r'<link rel="stylesheet" href="%s/(\w+)\.css[^"]*">' % k, 'css', '<link rel="stylesheet" href="%s/all.css">'), (r'<script src="%s/(\w+)\.js[^"]*" defer></script>' % k, 'js', '<script src="%s/all.js" defer></script>')):
            ns = re.findall(rx, s)
            if len(ns) < 2: continue
            ps = [out / 'pitch' / k / ('%s.%s' % (n, ext)) for n in ns]
            (out / 'pitch' / k / ('all.' + ext)).write_text('\n;\n'.join(p.read_text(encoding='utf-8') for p in ps) if ext == 'js' else '\n'.join(p.read_text(encoding='utf-8') for p in ps), encoding='utf-8')
            if ext == 'css':   # a rule that looks at a picture's name must also find the pictures that come out of a bundle (as tools/pack.py does in the page)
                f = out / 'pitch' / k / 'all.css'; f.write_text(re.sub(r'img\[src\*="([^"]+)"\]', r'img:is([src*="\1"],[data-pk-o-src*="\1"])', f.read_text(encoding='utf-8')), encoding='utf-8')
            for p in ps: p.unlink()
            it = iter(range(len(ns))); s = re.sub(rx, lambda m: tag % k if next(it) == 0 else '', s)
    return s


def files(d):
    d = str(d)
    for dp, _, fs in os.walk(d):
        for f in fs:
            if f != '.DS_Store': yield os.path.relpath(os.path.join(dp, f), d)


# names put together while the app runs ('boards_' + page + '.json'): the code gets the list of the pages this version has its own copy of
FAM_RX = re.compile(r"(boards_|pv_)' \+ ([\w.]+(?:\('\.dc\.html', ''\))?) \+ '(\.(?:json|webp))")
REF = re.compile(r'(?<![\w.\-])((?:\.{1,2}/)*(?:[\w\-]+/)*)([\w\-]+)(\\?\.)([a-z0-9]{2,11})(?![\w.])')


NOTES = re.compile(r'(?:(?<=[\s;{}(),>])|^)/\*.*?\*/|<!--.*?-->|(?:(?<=\s)|^)//[^\n]*', re.S | re.M)   # (a file named in a comment does not make a copy needed)


def variant(live, d, name, out):
    """Adds one version to the artifact: only the files that differ from live's, under their own names. Returns (files added, warnings)."""
    L, V = set(files(live)), set(files(d))
    def same(f):
        if f not in L: return False
        a, b = (live / f).read_bytes(), (d / f).read_bytes()
        return a == b or (f.endswith('.json') and json.loads(a) == json.loads(b))   # (the same data written in another order)
    diff = {f for f in V if not same(f)}
    if not diff: return [], []
    new = {f for f in diff if f not in L and not (out / f).exists() and not f.endswith(TEXT)}   # a picture only this version has keeps its name
    ren = {f: re.sub(r'(\.[^./]+)$', '.' + name + r'\1', f) for f in (diff - new) | set(PAGES)}
    texts = {f: (d / f).read_text(encoding='utf-8') for f in V if f.endswith(TEXT)}
    code = {f: NOTES.sub(' ', s) for f, s in texts.items()}
    by = collections.defaultdict(list); hit = set()
    def rewrite(f, s):
        def sub(m):
            base = m.group(2) + '.' + m.group(4)
            if base not in by: return m.group(0)
            for at in dict.fromkeys((os.path.dirname(f), '', 'pitch', 'recruit')):
                t = os.path.normpath(os.path.join(at, m.group(1) + base))
                if t in ren: hit.add(t); return m.group(1) + m.group(2) + m.group(3) + name + m.group(3) + m.group(4)
            return m.group(0)
        s = REF.sub(sub, s)
        if f == 'recruit/index.html':
            def fam(m):
                k = 'recruit/' + m.group(1); mine = sorted(x for x in ren if x.startswith(k) and x.endswith(m.group(3)))
                hit.update(mine); own = json.dumps([x[len(k):-len(m.group(3))] for x in mine]).replace('"', "'")
                return m.group(1) + "' + " + m.group(2) + (" + (%s.includes(%s) ? '.%s' : '') + '" % (own, m.group(2), name) if mine else " + '") + m.group(3)
            s = FAM_RX.sub(fam, s)
        return s
    while True:   # a file that points to a renamed one is a copy too, and so is what points to that
        by.clear()
        for f in ren: by[os.path.basename(f)].append(f)
        more = {f for f, s in code.items() if f not in ren and rewrite(f, s) != s}
        if not more: break
        for f in more: ren[f] = re.sub(r'(\.[^./]+)$', '.' + name + r'\1', f)
    hit.clear(); added = []
    for f in sorted(new | set(ren)):
        to = out / ren.get(f, f); to.parent.mkdir(parents=True, exist_ok=True)
        if f in texts: to.write_text(rewrite(f, texts[f]), encoding='utf-8')
        else: shutil.copyfile(d / f, to)
        added.append(ren.get(f, f))
    return added, sorted(f for f in ren if f not in hit)


# ---- what the artifact leaves out --------------------------------------------------------------------------------------------------
GAPS = (   # (which files, what they are, what you see instead); a file no line covers is listed by name
    (r'^pitch/assets/vl/', 'Product commercials in Fast Pitch', 'The Video Library, the product pages and Customer videos show the still picture.'),
    (r'^pitch/assets/oc/', 'Outdoor camera comparison clips', 'Compare shows a still frame of each clip.'),
    (r'^pitch/assets/db/seasons', 'Doorbell seasons loop', 'The page shows a still picture.'),
    (r'^pitch/assets/db/', 'Doorbell comparison clips', 'Compare shows a still frame of each clip.'),
    (r'^recruit/vid_bg_', 'Extra shapes of the Opportunity background clips', 'Those sections play the nearest shape, cropped.'),
    (r'^recruit/vid_', 'Fast Recruit’s full commercials', 'Their buttons open the YouTube link.'),
    (r'^recruit/social_', 'Second copies of the recruiting stories', 'Nothing is missing on screen: the Dashboard’s copies are used.'),
    (r'^connect/vcf/', 'Contact cards', 'Contacts shows Copy instead of saving the card.'),
    (r'^connect/ocr/', 'The scanner that reads text from a photo', 'Scanning a card works on the live link only.'),
    (r'^pitch/assets/ar/', 'Product files for Apple’s own AR viewer', 'Nothing is missing on screen: PreView draws the products itself.'),
    (r'^nav/(comments|editmode)\.js$', 'Page feedback', 'Tapping a spot to leave feedback works on the live link only.'),
    (r'^connect/site/', 'The public recruiting site people see before they sign in', 'You are always signed in here, so it never shows.'),
)


JOINED = re.compile(r'^pitch/i?pp/\w+\.(css|js)$')   # (in the artifact as one file each: join)


def missing(tree_, art_):
    have = set(files(art_)); packed = set()
    for a in ('pitch', 'recruit'): packed |= {a + '/' + k for k in json.load(open(str(art_) + '.%s.packs.json' % a))}
    served = {'index.html', 'dock.js', 'manifest.webmanifest'}
    gone = collections.OrderedDict()
    for f in git('ls-files', '-z', cwd=tree_).split('\0'):
        if not (f in served or f.startswith(('pitch/', 'recruit/', 'connect/', 'nav/'))) or f.startswith('recruit/src/'): continue
        if f in have or f in packed or DROP.search(f) or JOINED.search(f) or f.endswith('.nojekyll') or re.search(r' \d+\.[^.]+$', f): continue
        g = next((g for g in GAPS if re.search(g[0], f)), None) or ('', 'Other files', 'Works on the live link only.')
        e = gone.setdefault(g[1], {'t': g[1], 's': g[2], 'n': 0, 'b': 0, 'f': []})
        e['n'] += 1; e['b'] += os.path.getsize(tree_ / f); e['f'].append(f)
    return sorted(gone.values(), key=lambda e: -e['b'])


# ---- the last package: without what was left out of it on purpose ---------------------------------------------------------------------
def trim(d):
    """The packages leave out offline downloads, the app's own sign-in, the public recruiting site and the calendar feed (their SPEC.md says
    so; handoffs.json "left"). The first three are switched off here the way the package does it; the site is never in the demo."""
    f = d / 'connect/poc/shp-data.js'; s = f.read_text(encoding='utf-8'); a = 'sso: !!(EXT && EXT.sso),'
    if s.count(a) != 1: raise SystemExit('hub: the handed-over app has no sign-in switch to turn off (trim)')
    f.write_text(s.replace(a, 'sso: true,'), encoding='utf-8')
    f = d / 'recruit/index.html'; s = f.read_text(encoding='utf-8')   # (the package blanked the old feedback form's key and address too)
    s, n = re.subn(r"KEY = '[0-9a-f-]{36}'", "KEY = ''", s); s = re.sub(r'[\w.+-]+@gmail\.com', '', s)
    if n != 1: raise SystemExit('hub: the old form key was not found in the handed-over Fast Recruit (trim)')
    f.write_text(s, encoding='utf-8')
    f = d / 'nav/shpnav.css'; s = f.read_text(encoding='utf-8')
    f.write_text(s + '\n.shpn-rdl,.pz-sub-b,.hubcut{display:none!important}\n', encoding='utf-8')
    f = d / 'index.html'; s = f.read_text(encoding='utf-8')
    rx = re.compile(r'<div class="lb">(Offline downloads</div>\s*)<div class="grp">(.*?)<p class="note" id="dlNote">', re.S)
    if len(rx.findall(s)) != 1: raise SystemExit('hub: the handed-over Settings have no Offline downloads to hide (trim)')
    f.write_text(rx.sub(lambda m: '<div class="lb hubcut">' + m.group(1) + '<div class="grp hubcut">' + m.group(2) + '<p class="note hubcut" id="dlNote">', s), encoding='utf-8')


THUMBS = """/* the hub: the social library's small pictures travel in one file here (one version holds 512 files). A picture shows as an empty one of its size until the file is in */
var SOCT = (function () { var AT = %s, B = {}, ask = 0; function name(u) { var c = /^(.*)pitch\\/assets\\/vl\\/(\\w+)\\.webp/.exec(u || ''); if (c) u = c[1] + 'connect/social/vl_' + c[2] + '.jpg'; var m = /^(.*connect\\/social\\/)([\\w-]+\\.jpg)$/.exec(u || ''); return m && AT[m[2]] ? m : null; }
  function load(dir) { if (ask) return; ask = 1; fetch(dir + 'small.jpg').then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(function (b) {
    for (var k in AT) B[k] = URL.createObjectURL(new Blob([b.slice(AT[k][0], AT[k][0] + AT[k][1])], { type: 'image/jpeg' }));
    ['src', 'poster'].forEach(function (a) { document.querySelectorAll('[' + a + '*="#soct="]').forEach(function (e) { e.setAttribute(a, B[e.getAttribute(a).split('#soct=')[1]]); }); }); }).catch(function () { ask = 0; }); }
  return function (u) { var m = name(u); if (!m) return u; if (B[m[2]]) return B[m[2]]; load(m[1]); var z = AT[m[2]]; return 'data:image/svg+xml,%%3Csvg xmlns=%%27http://www.w3.org/2000/svg%%27 width=%%27' + z[2] + '%%27 height=%%27' + z[3] + '%%27/%%3E#soct=' + m[2]; }; })();
"""

NOROOM = ("'This video needs internet'", "'The demo has no room for this video'", """if (x.cust) { failed = 1; load = function () { toast('The demo has no room for this video'); }; $('.soc-vm', v).insertAdjacentHTML('afterend', '<p style="margin:14px 18px 0;font-size:14px;line-height:1.45;opacity:.75">The video plays in the app itself. The demo has no room for it, so you see its picture.</p>'); } else""")


def thumbs(app):
    """The social library's small pictures (41 files, and one for each customer video) in one file, connect/social/small.jpg, for all three versions. The full pictures and videos stay
    files, but the customer videos (100 MB) have no room here: they open with their picture and a line that says so."""
    from PIL import Image
    for v in {x['img'].split('/')[-1].split('.')[0] for f in (app / 'connect/social').glob('videos*.json') for x in json.loads(f.read_text(encoding='utf-8'))}:
        im = Image.open(next(q for q in (WORK / n / 'pitch/assets/vl' / (v + '.webp') for n in ('live', 'next')) if q.exists())).convert('RGB'); im.thumbnail((520, 520)); im.save(app / ('connect/social/vl_%s.jpg' % v), quality=72)
    d = app / 'connect/social'; fs = sorted(p for p in d.glob('*.jpg') if re.fullmatch(r'\w[\w-]*(_t|-v?thumb)\.jpg|vl_\w+\.jpg', p.name)); at = {}; blob = b''
    for p in fs:
        b = p.read_bytes(); w, h = jpeg_size(b); at[p.name] = [len(blob), len(b), w, h]; blob += b
    code = THUMBS % json.dumps(at, separators=(',', ':')); done = 0
    for p in sorted((app / 'connect/poc').glob('shp-poc*.js')):
        s = p.read_text(encoding='utf-8')
        cust = s.count('function custVids'); new = 'if (x.cust) load(); else'
        if s.count('esc(x.th)') != (4 if cust else 2) or s.count(new) != cust or s.count(NOROOM[0]) != cust or s.count('esc(th)') != 1: raise SystemExit('hub: %s draws the social library another way now (thumbs)' % p.name)
        p.write_text(code + s.replace('esc(x.th)', 'esc(SOCT(x.th))').replace('esc(th)', 'esc(SOCT(th))').replace(new, NOROOM[2]).replace(NOROOM[0], NOROOM[1]), encoding='utf-8'); done += 1
    for p in sorted((app / 'recruit').glob('social*.html')):
        s = p.read_text(encoding='utf-8'); a = "DIR + x.id + (x.kind === 'vid' ? '-vthumb.jpg' : '-thumb.jpg')"; b = "DIR + x.id + '-vthumb.jpg\" "; c = 'const ITEMS = '
        if (s.count(a), s.count(b), s.count(c)) != (1, 1, 1): raise SystemExit('hub: %s draws its pictures another way now (thumbs)' % p.name)
        p.write_text(s.replace(a, 'SOCT(%s)' % a).replace(b, "SOCT(DIR + x.id + '-vthumb.jpg') + '\" ").replace(c, code + c), encoding='utf-8'); done += 1
    if done < 4: raise SystemExit('hub: the social library is missing from a version (thumbs)')
    (d / 'small.jpg').write_bytes(blob)
    for p in fs: p.unlink()


def jpeg_size(b):
    i = 2
    while i < len(b):
        k, n = b[i + 1], int.from_bytes(b[i + 2:i + 4], 'big')
        if 0xC0 <= k <= 0xCF and k not in (0xC4, 0xC8, 0xCC): return int.from_bytes(b[i + 7:i + 9], 'big'), int.from_bytes(b[i + 5:i + 7], 'big')
        i += 2 + n
    raise SystemExit('hub: a picture of the social library is not a JPEG')


def inline(app):
    """The app list's small icons and covers travel inside resources.json."""
    p = app / 'connect/res/resources.json'; t = p.read_text(encoding='utf-8'); d = app / 'connect/res/apps'
    for f in sorted(d.glob('*.webp')) if d.is_dir() else []:
        u = 'connect/res/apps/' + f.name
        if '"%s"' % u in t and not any(u in q.read_text(encoding='utf-8') for q in app.rglob('*') if q.suffix in ('.js', '.html', '.css')):
            t = t.replace('"%s"' % u, '"data:image/webp;base64,%s"' % base64.b64encode(f.read_bytes()).decode()); f.unlink()
    json.loads(t); p.write_text(t, encoding='utf-8')


# ---- packed tighter ------------------------------------------------------------------------------------------------------------------
UNZIP = "new Response(%s.stream().pipeThrough(new DecompressionStream('gzip'))%s)"
TOUR_OLD = "const [o2,l,t] = idx[k]; m[k] = URL.createObjectURL(new Blob([new Uint8Array(buf,base+o2,l)],{type:t}));"
TOUR_NEW = "const [o2,l,t,z] = idx[k], b = new Blob([new Uint8Array(buf,base+o2,l)],{type:t}); m[k] = URL.createObjectURL(z ? await " + UNZIP % ('b', ',{headers:{\'content-type\':t}}') + ".blob() : b);"
BOARD_RX = re.compile(r"(fetch\('boards_'[^\n]{0,200}?)'\.json', \{ cache: 'no-cache' \}\)\.then\(r => r\.json\(\)\)")


KTX_NO = "catch(e){ console.warn('ktx', e); return null; } })();"
KTX_BAD = "console.warn('ktx', k, e); if(onError) onError(e); });"
NEED_NEW = """window.__needNew = () => { if(document.getElementById('needNew')) return; window.__ldHold = 0; const d = document.createElement('div'); d.id = 'needNew'; d.setAttribute('role', 'alert'); d.textContent = 'The 3D Home in this demo needs a newer browser.';
  d.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:0 40px;text-align:center;background:#060b0a;color:#fff;font-size:17px;line-height:1.45'; document.body.appendChild(d); };
if(!KTX){ window.__needNew(); await new Promise(() => {}); }"""


def spare(app):
    """The 3D Home holds many textures and models twice: a compressed copy (k/...), which it uses, and the plain one it falls back to where the compressed one cannot
    load. The demo leaves the plain ones out (8 MB; the app on GitHub and the dev branch keep both). Their names stay, empty: the page finds the compressed copy by the
    plain one's name. A browser that cannot load the compressed copies says so instead of showing a house without its textures."""
    tour = app / 'pitch/assets/tour'; packs = {p: p.read_bytes() for p in sorted(tour.glob('*.jpg')) if re.match(r'(pack|ktx|house|day)(\.\w+)?\.jpg$', p.name)}; idx = {}
    for p, b in packs.items(): n = struct.unpack('<I', b[:4])[0]; idx[p] = (json.loads(b[4:4 + n]), 4 + n)
    both = set(idx[tour / 'ktx.jpg'][0]); saved = 0
    for p, b in packs.items():
        old, at = idx[p]; out, new, pos = [], {}, 0; twin = both | set(old)
        for k, (o, l, t) in old.items():
            x = b[at + o:at + o + l]
            if not k.startswith('k/') and ('k/' + k if k.endswith('.glb') else 'k/' + k + '.ktx2') in twin: saved += len(x); x = b''
            new[k] = [pos, len(x), t]; out.append(x); pos += len(x)
        head = json.dumps(new, separators=(',', ':')).encode(); p.write_bytes(struct.pack('<I', len(head)) + head + b''.join(out))
    if not saved: raise SystemExit('hub: the 3D Home has no spare copies any more (spare): take this step out')
    for p in sorted(tour.glob('index*.html')):
        s = p.read_text(encoding='utf-8')
        for a in (KTX_NO, KTX_BAD):
            if s.count(a) != 1: raise SystemExit('hub: %s loads its compressed textures another way now (spare)' % p.name)
        s, n = re.subn(r"(one\('ktx\.jpg\?v=\d+', 2\))\.catch\(\(\) => \(\{\}\)\)", r'\1', s)   # (it is needed now: when it does not arrive, the page's own Try again)
        if n != 1: raise SystemExit('hub: %s asks for its compressed copies another way now (spare)' % p.name)
        p.write_text(s.replace(KTX_NO, KTX_NO + '\n' + NEED_NEW).replace(KTX_BAD, KTX_BAD.replace('if(onError)', 'window.__needNew(); if(onError)')), encoding='utf-8')
    print('hub: 3D Home spare copies left out: %.1f MB' % (saved / 1e6))


def squeeze(app):
    """The 3D Home's models and Fast Recruit's page files are plain data: here they are gzipped and the pages unpack them (byte for byte the
    same once open). Pictures and videos are not touched. Saves about 16 MB of the 256."""
    gz = lambda b: gzip.compress(b, 9, mtime=0)
    tour = app / 'pitch/assets/tour'
    for p in sorted(q for q in tour.glob('*.jpg') if re.match(r'(pack|ktx|house)(\.\w+)?\.jpg$', q.name)):
        b = p.read_bytes(); n = struct.unpack('<I', b[:4])[0]; idx = json.loads(b[4:4 + n]); out, at, new = [], 0, {}
        for k, (o, l, t) in idx.items():
            x = b[4 + n + o:4 + n + o + l]; z = gz(x); own = len(z) < len(x) * .97
            if own: x = z
            new[k] = [at, len(x), t] + ([1] if own else []); out.append(x); at += len(x)
        head = json.dumps(new, separators=(',', ':')).encode(); p.write_bytes(struct.pack('<I', len(head)) + head + b''.join(out))
    for p in sorted(tour.glob('index*.html')):
        s = p.read_text(encoding='utf-8')
        if s.count(TOUR_OLD) != 1: raise SystemExit('hub: %s opens its bundles another way now (squeeze)' % p.name)
        p.write_text(s.replace(TOUR_OLD, TOUR_NEW), encoding='utf-8')
    for p in sorted((app / 'recruit').glob('index*.html')):
        s, n = BOARD_RX.subn(lambda m: m.group(1) + "'.jpg', { cache: 'no-cache' }).then(r => r.blob()).then(b => " + UNZIP % ('b', '') + ".json())", p.read_text(encoding='utf-8'))
        if n != 1 or len(re.findall(r"fetch\('boards_", s)) != 1: raise SystemExit('hub: %s reads its pages another way now (squeeze)' % p.name)
        p.write_text(s, encoding='utf-8')
    for p in sorted((app / 'recruit').glob('boards_*.json')): p.with_suffix('.jpg').write_bytes(gz(p.read_bytes())); p.unlink()


def store(app):
    """Videos that also live in the artifact's file store (store.json): Not published plays them from there, with the copy in app/ as the backup."""
    ids = json.load(open(SRC / 'store.json'))['files']; pg = app / 'index.next.html'; s = pg.read_text(encoding='utf-8')
    for f, i in ids.items():
        s, n = re.subn(r'<video([^>]*) src="(%s[^"]*)"' % re.escape(f), lambda m: '<video%s src="/_blob/%s" data-from="store" onerror="this.onerror=null;this.dataset.from=\'backup\';this.src=\'%s\'"' % (m.group(1), i, m.group(2)), s)
        if n != 1 or not (app / f).exists(): raise SystemExit('hub: %s is not on the Dashboard any more (store.json)' % f)
    pg.write_text(s, encoding='utf-8')
    t = OUT / 'hub/vtest.html'; t.write_text(t.read_text(encoding='utf-8').replace('STORE_ID', json.dumps(ids['connect/pulse_reps.mp4'])), encoding='utf-8')


# ---- honest names (HUB_PLAIN=1, not in use yet) ---------------------------------------------------------------------------------------
def swap(s, a, b, what, n=1):
    if s.count(a) != n: raise SystemExit('hub: %s reads its files another way now (plain)' % what)
    return s.replace(a, b)


B64 = "const s = atob(%s), a = new Uint8Array(s.length); for(let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);"
MAX = 95   # pictures in one text file (a file with several hundred embedded ones cannot be reviewed for sharing)


def plain(app):
    """Every bundle that carries a picture's ending without being one becomes a text file that says what is in it:
    {"about": ..., "files": {path: [type, base64]}}. Nothing is zipped, no .jpg is anything but a picture."""
    b64 = lambda b: base64.b64encode(b).decode()
    def save(p, about, **k): p.write_text(json.dumps({'about': about, **k}, separators=(',', ':')), encoding='utf-8')
    def entries(b): n = struct.unpack('<I', b[:4])[0]; return {k: [t, b[4 + n + o:4 + n + o + l]] for k, (o, l, t) in json.loads(b[4:4 + n]).items()}
    def edit(d, fn, rx='index*.html'):
        for p in sorted((app / d).glob(rx)): p.write_text(fn(p.read_text(encoding='utf-8'), p.name), encoding='utf-8')
    say = 'Files of the app kept together, because one version holds 512 files. Each entry is path: [type, the file as base64 text].'
    for a in ('pitch', 'recruit'):
        moved = {}   # (pack, file) -> the part it went to
        for p in sorted((app / a / 'packs').glob('*.jpg')):
            es = list(entries(p.read_bytes()).items())
            for i in range(0, len(es), MAX):
                name = p.stem + ('' if not i else '-part%d' % (i // MAX + 1)); save(p.with_name(name + '.json'), say, files={k: [t, b64(x)] for k, (t, x) in es[i:i + MAX]})
                if i: moved.update({(p.stem, k): name for k, _ in es[i:i + MAX]})
            p.unlink()
        def remap(s, what):
            m = re.search(r'window\.PK_MAP=(\{.*?\});window\.PK_FIRST=(\[.*?\]);', s)
            if not m: raise SystemExit('hub: %s has no list of its bundles (plain)' % what)
            pm = json.loads(m.group(1)); first = json.loads(m.group(2)); new = {k: moved.get((v, k), v) for k, v in pm.items()}
            first = list(dict.fromkeys(y for f in first for y in [f] + sorted({n for (o, k), n in moved.items() if o == f and new.get(k) == n})))
            s = s[:m.start()] + 'window.PK_MAP=%s;window.PK_FIRST=%s;' % (json.dumps(new, separators=(',', ':')), json.dumps(first)) + s[m.end():]
            i = s.index('  function open(u){ return f0.call(window,u)'); j = s.index('  window.PK_OPEN = open;', i)
            s = s[:i] + "  function open(u){ return f0.call(window,u).then(r=>{ if(!r.ok) throw 0; return r.json(); }).then(j => { const out = {};\n    for(const k in j.files){ " + B64 % 'j.files[k][1]' + " out[k] = new Blob([a],{type:j.files[k][0]}); } return out; }); }\n" + s[j:]
            s = swap(s, "open('packs/'+p+'.jpg?v='", "open('packs/'+p+'.json?v='", what)
            return s.replace("PK_OPEN('../pitch/packs/' + p + '.jpg')", "PK_OPEN('../pitch/packs/' + p + '.json')")
        edit(a, remap)
        if a == 'pitch':
            for p in (app / 'pitch/packs').glob('index*.json'): p.write_text(json.dumps({k: moved.get((v, k), v) for k, v in json.loads(p.read_text()).items()}, separators=(',', ':'), sort_keys=True), encoding='utf-8')
    # the 3D Home's models, textures and pictures
    for p in sorted(q for q in (app / 'pitch/assets/tour').glob('*.jpg') if re.match(r'(pack|ktx|house)(\.\w+)?\.jpg$', q.name)):
        save(p.with_suffix('.json'), say, files={k: [t, b64(x)] for k, (t, x) in entries(p.read_bytes()).items()}); p.unlink()
    def tour(s, what):
        i = s.index('    const u8 = new Uint8Array(got[i]);'); j = s.index('return m; };', i)
        s = s[:i] + "    const j = JSON.parse(await new Blob(parts).text()), m = {};\n    for(const k in j.files){ " + B64 % 'j.files[k][1]' + " m[k] = URL.createObjectURL(new Blob([a],{type:j.files[k][0]})); } " + s[j:]
        s, n = re.subn(r"one\('(pack|ktx|house)((?:\.\w+)?)\.jpg\?", r"one('\1\2.json?", s)
        if n != 3: raise SystemExit('hub: %s opens other bundles now (plain)' % what)
        return s
    edit('pitch/assets/tour', tour)
    # the Smart Hub's shape in the emulator
    p = app / 'pitch/assets/emu/hubmdl.jpg'; save(p.with_suffix('.json'), 'The 3D shape of the Smart Hub, as base64 text.', data=b64(p.read_bytes())); p.unlink()
    edit('pitch/assets/emu', lambda s, w: swap(s, "const buf = await (await fetch('hubmdl.jpg')).arrayBuffer();", "const buf = (d => { " + B64 % 'd' + " return a.buffer; })((await (await fetch('hubmdl.json')).json()).data);", w))
    # two old scroll animations no page shows any more (nothing has a data-seq)
    for p in sorted((app / 'pitch/assets/seq').glob('*-frames.jpg')):
        if any('data-seq' in q.read_text(encoding='utf-8') for q in app.rglob('*') if q.suffix in ('.html', '.js', '.json')): raise SystemExit('hub: %s is shown again (plain)' % p.name)
        p.unlink()
    left = [str(p.relative_to(app)) for p in app.rglob('*.jpg') if p.read_bytes()[:3] != b'\xff\xd8\xff']
    if left: raise SystemExit('hub: named .jpg but not a picture: ' + ', '.join(left))


# ---- the hub's own page ------------------------------------------------------------------------------------------------------------
def page():
    """tools/hub/ -> the artifact's root (index.html, hub/...)."""
    (OUT / 'hub').mkdir(parents=True, exist_ok=True)
    for f in files(SRC):
        if f.endswith(('handoffs.json', 'log.json', 'news.json', 'decisions.json', 'team.json', 'pages.json', 'store.json', 'launch.json', 'shoot.py')): continue
        t = OUT / ('index.html' if f == 'index.html' else 'hub/' + f); t.parent.mkdir(parents=True, exist_ok=True); shutil.copyfile(SRC / f, t)
    priv = Path(git('rev-parse', '--path-format=absolute', '--git-common-dir')) / 'shp-hub-private'
    if priv.is_dir():
        p = {'person': '', 'plans': []}
        if (priv / 'person.txt').exists(): p['person'] = (priv / 'person.txt').read_text().strip()
        for f in sorted(priv.glob('*.md')): p['plans'].append({'k': f.stem, 'md': f.read_text(encoding='utf-8')})
        (OUT / 'hub' / 'private.json').write_text(json.dumps({'person': p['person'], **({'perms': json.loads((priv / 'perms.json').read_text())} if (priv / 'perms.json').exists() else {})}, ensure_ascii=False), encoding='utf-8')
        OWNER.mkdir(parents=True, exist_ok=True); (OWNER / 'plans.json').write_text(json.dumps({'plans': p['plans']}, ensure_ascii=False), encoding='utf-8')
    OWNER.mkdir(parents=True, exist_ok=True); (OWNER / 'decisions.json').write_text(json.dumps({'decisions': json.load(open(SRC / 'decisions.json'))['decisions']}, ensure_ascii=False), encoding='utf-8')


def pages():
    """Every page of the app as the demo names them (k = app:page), from the list the app's own computer menu uses, plus the Tools. m = its row in the match checklist.
    say = the description of a page: what changed and why (tools/hub/pages.json)."""
    j = json.load(open(SRC / 'pages.json')); L = json.load(open(OUT / 'app/connect/desk/pages.next.json')) if (OUT / 'app/connect/desk/pages.next.json').exists() else json.load(open(OUT / 'app/connect/desk/pages.json'))
    al = [{'k': 'home:', 'app': 'home', 'n': 'Dashboard'}] + [{'k': 'home:' + k, 'app': 'home', 'n': n} for k, n in j['tools'].items()]
    for a in ('pitch', 'recruit'): al += [{'k': a + ':', 'app': a, 'n': 'Home'}] + [{'k': a + ':' + x['s'], 'app': a, 'n': x['n'], **({'g': x['g']} if x.get('g') else {})} for x in L[a] if not x.get('ph')]
    for x in al: x['m'] = j['match'].get(x['k']) or j['match'].get(x['app'] + ':*', '')
    lost = [k for k in j['say'] if k not in {x['k'] for x in al}]
    if lost: raise SystemExit('hub: pages.json describes pages that are not in the app: ' + ', '.join(lost))
    return {'all': al, 'say': j['say'], 'match': j['match'], 'start': j.get('start', []), 'guide': j.get('guide', {}), 'sug': j.get('sug', [])}   # (start, guide: the build guide's words)


def main():
    if '--quick' in sys.argv: page(); return
    git('fetch', '-q', 'origin', 'main'); live = git('rev-parse', 'origin/main')
    hand = json.load(open(SRC / 'handoffs.json'))['handoffs']; base = next(x for x in hand if x.get('base')); given = git('rev-parse', base['commit'])
    for x in hand:
        if x.get('prompt'): x['promptText'] = git('show', x.pop('prompt'))
    left = [y for x in hand if x.get('commit') == base['commit'] for y in x.get('left', [])]
    warn = []
    try:
        on = re.search(r"SHP_VER = '([\d.]+)'", fetch(LIVE_URL + 'nav/ver.js')).group(1)
        if on != ver(live): warn.append('the live link serves v%s while main is v%s (GitHub is still publishing, or it failed)' % (on, ver(live)))
    except Exception: on = None; warn.append('could not reach the live link to compare its version')
    tl = tree('live', live); tn, todo, refs = build_next(live, warn); tg = tree('given', given)
    snap, said = devbranch.snapshot(tn, live, 'on v' + ver(live)); tn = tree('next', snap); print('dev: %s, %s' % (snap[:8], said))   # the demo is packed from this very commit; `artifact-sync.sh mark` pushes it
    al = art(tl, 'live')
    with ThreadPoolExecutor(2) as ex: an, ag = ex.map(lambda a: art(*a, al), ((tn, 'next'), (tg, 'given')))
    trim(ag)
    if OUT.exists(): shutil.rmtree(OUT)
    app = OUT / 'app'; shutil.copytree(al, app)
    res = Path(git('rev-parse', '--path-format=absolute', '--git-common-dir')) / 'shp-artifact-resources.json'
    if res.exists(): (app / 'connect' / 'res').mkdir(parents=True, exist_ok=True); shutil.copyfile(res, app / 'connect/res/resources.json'); inline(app)
    # what only signed-in people get on the live app: the corporate contacts and the pay scale pages (nav/shpnav.js SHPPrivate, connect/poc/shp-data.js ccList)
    con = res.with_name('shp-artifact-contacts.json'); pri = res.with_name('shp-private')
    if con.exists(): shutil.copyfile(con, app / 'connect/res/contacts.json')
    if pri.is_dir(): shutil.copytree(pri, app / 'private', ignore=shutil.ignore_patterns('.*'))
    if not (con.exists() and pri.is_dir()): warn.append('contacts or pay scales are missing on this Mac: the demo would show samples or nothing')
    count = {}
    for name, d in (('next', an), ('given', ag)):
        added, lost = variant(al, d, name, app); count[name] = len(added)
        lost = [f for f in lost if f not in PAGES]
        for f in lost:   # (a copy no page asks for only takes up one of the 512 places)
            c = app / re.sub(r'(\.\w+)$', r'.%s\1' % name, f)
            if c.exists(): c.unlink(); count[name] -= 1
        if lost: warn.append('%s: nothing points to the changed copy of %s' % (name, ', '.join(lost)))
    bo = app / 'recruit/boards_Opportunity.given.json'; tw = [p for p in sorted((app / 'recruit').glob('ps-*.jpg')) if (app / 'private/recruit' / p.name).exists() and (app / 'private/recruit' / p.name).read_bytes() == p.read_bytes()]
    if tw and bo.exists():   # the handed-over version kept its pay scale pages beside Fast Recruit; the very same files are in private/ for the other two, so it reads those
        bs = bo.read_text(encoding='utf-8'); a = 'const r = await fetch(f); if (!r.ok) throw new Error(f);'
        if bs.count(a) != 1: raise SystemExit('hub: the handed-over version opens its pay scale pages another way now')
        bo.write_text(bs.replace(a, a.replace('fetch(f)', "fetch((/^(%s)$/.test(f) ? '../private/recruit/' : '') + f)" % '|'.join(p.stem + '.jpg' for p in tw))), encoding='utf-8')
        for p in tw: p.unlink(); count['given'] -= 1
    for a in ('pitch', 'recruit'):   # the two versions can carry the very same pack: kept once, under the handed-over one's name
        for x in sorted((app / a / 'packs').glob('next*.jpg')):
            y = x.with_name('given' + x.name[4:]); pg = app / a / 'index.next.html'
            if y.exists() and x.read_bytes() == y.read_bytes(): pg.write_text(pg.read_text(encoding='utf-8').replace('"%s"' % x.stem, '"%s"' % y.stem), encoding='utf-8'); x.unlink(); count['next'] -= 1
    thumbs(app)
    spare(app)
    (plain if os.environ.get('HUB_PLAIN') else squeeze)(app)
    page(); store(app)
    names = git('diff', '--name-status', '--no-renames', given, live, '--', 'index.html', 'dock.js', 'sw.js', 'manifest.webmanifest', 'nav', 'connect', 'pitch', 'recruit', 'supabase', 'port').splitlines()
    done, started = finished(given, live, refs, warn)
    data = {
        'live': {'v': ver(live), 'c': live[:8], 'd': git('log', '-1', '--format=%cs', live), 'on': on},
        'next': {'n': sum(i['shown'] for i in todo), 'has': count['next'] > 0},
        'given': {'v': ver(given), 'c': given[:8], 'd': base['made'], 'history': hand, 'left': left},
        'unreleased': todo, 'points': points(todo, warn),
        'since': history(given, live),
        'files': {k: [l.split('\t', 1)[1] for l in names if l[0] == c] for k, c in (('added', 'A'), ('changed', 'M'), ('deleted', 'D'))},
        'missing': missing(tl, al),
        'done': done, 'started': started,
        'built': sh('date', '+%Y-%m-%dT%H:%M:%S%z'),
    }
    for p in data['points']:   # a live point's date and app come from its launch
        s = next((x for x in data['since'] if x['v'] == p.get('v')), None) if p['st'] == 'live' else None
        if s: p.setdefault('d', s['d']); p.setdefault('a', s['a']); p.setdefault('go', s.get('go', ''))
    pictures(data['points'], live, warn, data['since'])
    data['pages'] = pages()
    data['team'] = {k: v for k, v in json.load(open(SRC / 'team.json')).items() if k != 'about'}
    every = news(data); mine = {(x['p'], x['t']) for x in json.load(open(SRC / 'log.json'))['log']}
    for x in every:   # h = about this hub itself (written by hand in log.json, or what the demo leaves out): the header's What's new. The rest is about the app
        if (x['p'], x['t']) in mine or x['p'] == 'about': x['h'] = 1
    data['news'] = [x for x in every if x['p'] not in OWNP]
    (OWNER / 'news.json').write_text(json.dumps({'news': [x for x in every if x['p'] in OWNP]}, ensure_ascii=False), encoding='utf-8')
    (OUT / 'hub' / 'data.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    for p in list(OUT.rglob('* [0-9]*.*')):   # iCloud's own copies of files this build just replaced ("name 2.ext"): no file of the app is named like that
        if p.is_file() and re.search(r' \d+\.[^/]+$', p.name) and p.with_name(re.sub(r' \d+(\.[^/]+)$', r'\1', p.name)).exists(): p.unlink()
    fs = list(files(OUT)); size = sum(os.path.getsize(OUT / f) for f in fs)
    print('hub: live v%s, %d of %d not released shown, given v%s | %d files (next +%d, given +%d), %.1f MiB' % (ver(live), data['next']['n'], len(todo), ver(given), len(fs), count['next'], count['given'], size / MB))
    print('owner only: copy %s into the database (owner/plans, owner/decisions, owner/news) if they changed' % OWNER)
    for w in warn: print('note:', w)
    if len(fs) > 512 or size > 256 * MB: raise SystemExit('hub: over the artifact cap (512 files, 256 MiB)')


if __name__ == '__main__': main()
