#!/usr/bin/env python3
"""Fast Recruit's named Custom flows: the flow store, carry-over from the single flow, and account sync.

  ~/.shp-sweep/bin/python tools/tests/recruit_flows.py                 every test, iPad landscape (1180x820)
  ... -k reload                                                          only tests whose name contains "reload"
  ... --size 390x844                                                     another screen size

Each test gets a fresh browser (WebKit, touch) signed in the way the demo sweep does it, then Fast Recruit opened with
FR.whenIdle(). A test fails on a failed assert or on any uncaught error the page logged. Exits 1 when something failed.
Setup once: see tools/sweep/sweep.py.
"""
import argparse, json, sys, time, traceback
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'sweep'))
import sweep                                     # noqa: E402  (serve, sign_in, BASE: BASE is only known once serve() has run)
from sweep import serve, sign_in, ROOT, UA_IPAD, UA_PHONE   # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

APP = 'recruit/index.html?art'


# ---------- harness ----------

def section_keys():
    """Real section keys ('Page.dc.html#sid') a flow can hold, read from the app's own section lists (proto.json = P.boards):
    pages with several sections, without each page's opening title section or the coming-soon ones."""
    P = json.loads((ROOT / 'recruit' / 'proto.json').read_text())
    out = {}
    for fn, b in P['boards'].items():
        s = b.get('sections') or []
        if fn == 'Main.dc.html' or len(s) < 2: continue
        out[fn] = [fn + '#' + x['sid'] for x in s[1:] if x.get('sid') and not x.get('ph')]
    return {fn: ks for fn, ks in out.items() if ks}


KEYS = section_keys()
PAGES = list(KEYS)
A, A2, B = KEYS[PAGES[0]][0], KEYS[PAGES[0]][1], KEYS[PAGES[1]][0]   # two sections on one page, one on another


def seed(page, storage):
    """Put values in local storage before the app loads (call it on the signed-in page, before open_app)."""
    page.evaluate("s => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); }", storage)


STUB = """([cloud, hold, net]) => {
  // stands in for nav/shpnav.js's account sync: an account kept in session storage (so it outlives a reload), with every
  // read and write of this page load recorded. With hold, reads wait for window.__cloudRelease(). net: 'ok' (signed in),
  // 'out' (signed out: no token, and get answers null the way SHPPrefs does) or 'down' (signed in, reads fail); kept in session
  // storage as __net from the first load on, so a test can change it (sessionStorage.__net = 'ok') and reload.
  const keep = () => sessionStorage.setItem('__cloud', JSON.stringify(window.__cloud));
  window.__cloud = JSON.parse(sessionStorage.getItem('__cloud') || 'null') || cloud; keep(); window.__sets = []; window.__gets = [];
  if (sessionStorage.getItem('__net') == null) sessionStorage.setItem('__net', net); const NET = () => sessionStorage.getItem('__net');
  let go; const gate = hold ? new Promise(r => { go = r; }) : Promise.resolve(); window.__cloudRelease = () => go && go();
  const stub = { _cfg: () => null, _tok: () => Promise.resolve(NET() === 'out' ? null : { u: 'me' }), _req: () => Promise.resolve(null),
    get: k => { window.__gets.push(k); return gate.then(() => NET() === 'out' ? null : NET() === 'down' ? Promise.reject(new Error('offline'))
      : k in window.__cloud ? JSON.parse(JSON.stringify(window.__cloud[k])) : null); },
    set: (k, v) => { window.__sets.push([k, JSON.parse(JSON.stringify(v))]); window.__cloud[k] = JSON.parse(JSON.stringify(v)); keep(); return Promise.resolve(null); } };
  Object.defineProperty(window, 'SHPPrefs', { get: () => stub, set: () => {}, configurable: true });
}"""


def stub_prefs(page, cloud=None, hold=False, net='ok'):
    """Replace the account sync (SHPPrefs) with a stub serving `cloud` ({key: value}); call before open_app."""
    page.add_init_script(script=f"({STUB})({json.dumps([cloud or {}, hold, net])})")


def open_app(page):
    page.goto(sweep.BASE + APP, wait_until='load')
    page.evaluate("() => FR.whenIdle()")


def reload(page):
    page.reload(wait_until='load')
    page.evaluate("() => FR.whenIdle()")


def before(fn):
    """Run fn(page) on the signed-in page before Fast Recruit opens (to seed storage or stub the account sync)."""
    def wrap(t):
        t.before = fn; return t
    return wrap


def idle(page, ms=0):
    if ms: page.wait_for_timeout(ms)
    page.evaluate("() => FR.whenIdle()")


def press_flow_button(page):
    """Tap the flow button of the page on screen (Home: start the selected flow; a page: its switcher, then All sections to
    leave the flow). Some layouts keep a page's button hidden until its last section, so it is clicked from script."""
    page.evaluate("() => { const b = [...document.querySelectorAll('.layer .pgflow')].pop(); b.click(); }")
    idle(page, 400)
    if page.evaluate("!!document.querySelector('.cfm:not(.out) [data-cfm=\"all\"]')"):
        page.evaluate("document.querySelector('.cfm:not(.out) [data-cfm=\"all\"]').click()"); idle(page, 400)


def run_one(pw, test, size):
    w, h = size
    b = pw.webkit.launch()
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, device_scale_factor=2, service_workers='block',   # (always today's build)
                        user_agent=UA_PHONE if min(w, h) < 600 else UA_IPAD)
    page = ctx.new_page(); page.set_default_timeout(20000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    try:
        sign_in(page)
        if getattr(test, 'before', None): test.before(page)
        open_app(page)
        test(page)
        if errors: raise AssertionError('page errors: ' + ' | '.join(errors[:3]))
        return None
    except Exception:
        return traceback.format_exc(limit=3)
    finally:
        try: b.close()
        except Exception: pass

# ---------- after the first release: four small gaps ----------

def _idb_real_record(p):
    # local storage lost the flows but kept an old star list (so start-up carries a flow over), while the database still has the real record
    rec = {'v': 1, 't': int(time.time() * 1000) + 10**6, 'flows': [{'id': 'm1', 'name': 'Mine one', 'favs': [A], 'mord': None}, {'id': 'm2', 'name': 'Mine two', 'favs': [B], 'mord': None}]}
    p.evaluate("""v => new Promise(res => { const rq = indexedDB.open('fast-recruit', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
      rq.onsuccess = () => { const tx = rq.result.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, 'fr_flows'); tx.oncomplete = () => { rq.result.close(); res(); }; }; })""", json.dumps(rec))
    seed(p, {'fr_favs': [A]})
    stub_prefs(p, ACCT, hold=True)


@before(_idb_real_record)
def test_database_real_record_is_not_a_carried_flow(page):
    page.wait_for_function("() => FR.flows.list().length === 2", timeout=5000)
    assert names(page) == ['Mine one', 'Mine two']
    assert page.evaluate("localStorage.getItem('fr_fcarry')") is None, 'a real saved record is not a carried-over flow'
    page.wait_for_function("() => window.__gets.includes('fr_flows')")
    page.evaluate("__cloudRelease()"); idle(page, 1500)
    assert names(page) == ['Mine one', 'Mine two'], 'newer than the account: this device keeps its flows'
    page.evaluate(f"FR.flows.toggle('m1', '{A2}')"); page.wait_for_timeout(1500)
    assert page.evaluate("window.__cloud.fr_flows.flows.map(f => f.name)") == ['Mine one', 'Mine two'], 'and the next change sends them to the account'


def test_names_keep_joined_emoji_whole(page):
    fam, flag = '\U0001F468‍\U0001F469‍\U0001F467', '\U0001F1FA\U0001F1F8'
    if not page.evaluate("typeof Intl.Segmenter === 'function'"): return
    assert page.evaluate("n => FR.flows.create(n).name", 'x' * 23 + fam) == 'x' * 23 + fam, 'a family emoji is one character'
    assert page.evaluate("n => FR.flows.create(n).name", 'y' * 24 + flag) == 'y' * 24
    assert page.evaluate("n => FR.flows.create(n).name", 'z' * 23 + flag + 'q') == 'z' * 23 + flag, 'a flag is never cut in half'


def test_copy_of_list_survives_the_keyboard_leaving(page):
    make_flows(page, ('One', [A]), ('Two', [B]))
    goto(page, PAGES[0])
    open_switcher(page); tap(page, row('New custom flow')); page.wait_for_timeout(400)
    vs = dict(page.viewport_size)
    page.focus('.fsheet input')
    page.set_viewport_size({'width': vs['width'], 'height': vs['height'] - 300}); page.wait_for_timeout(300)   # (the keyboard comes up)
    page.evaluate("document.querySelector('.fsheet .dw-seg button:nth-child(2)').click()"); page.wait_for_timeout(300)
    assert is_open(page), 'Copy of opens its list'
    page.evaluate("document.activeElement && document.activeElement.blur()")
    page.set_viewport_size(vs); page.wait_for_timeout(500)                                                    # (and slides away)
    assert is_open(page), 'the list stays open when the keyboard leaves'


@before(lambda p: (seed(p, {'fr_flows': {'v': 1, 't': 1000, 'flows': [{'id': 'mine', 'name': 'Mine', 'favs': [A, B], 'mord': None}]}, 'fr_fsel': 'mine'}),
                   stub_prefs(p, {'fr_flows': {'v': 1, 't': int(time.time() * 1000) + 10**6, 'flows': [{'id': 'other', 'name': 'Other', 'favs': [B], 'mord': None}]}}, hold=True)))
def test_flows_from_another_device_leave_an_open_sheet(page):
    go_home(page); press_flow_button(page)
    assert page.evaluate("FR.get('flow')") == 'on'
    page.evaluate("document.querySelector('.fsheet') && 0"); open_switcher(page); tap(page, row('New custom flow')); page.wait_for_timeout(400)
    assert page.evaluate("FR.get('ui')") == 'sheet'
    page.evaluate("__cloudRelease()")
    page.wait_for_function("() => FR.flows.list()[0].name === 'Other'", timeout=5000); page.wait_for_timeout(900)
    assert page.evaluate("FR.get('flow')") == 'off', 'the flow that was playing is gone, so it stops'
    assert page.evaluate("!!document.querySelector('.fsheet:not(.closing)')"), 'what you had open stays open'



def main():
    ap = argparse.ArgumentParser(); ap.add_argument('-k', default=''); ap.add_argument('--size', default='1180x820')
    a = ap.parse_args(); size = tuple(int(x) for x in a.size.lower().split('x'))
    tests = [(n, f) for n, f in globals().items() if n.startswith('test_') and callable(f) and a.k in n]
    if not tests: print('no tests match', a.k); sys.exit(1)
    srv = serve(); failed = []; t0 = time.time()
    with sync_playwright() as pw:
        for n, f in tests:
            err = run_one(pw, f, size)
            print(('PASS ' if not err else 'FAIL ') + n, flush=True)
            if err: failed.append(n); print('  ' + err.strip().replace('\n', '\n  '), flush=True)
    srv.shutdown()
    print(f'{len(tests) - len(failed)}/{len(tests)} passed · {size[0]}x{size[1]} · {round(time.time() - t0)}s')
    sys.exit(1 if failed else 0)


# ---------- Task 1: the flow store ----------

L = "FR.flows.list()"


@before(lambda p: seed(p, {'fr_favs': [A, B], 'fr_mord': {'pages': [PAGES[1], PAGES[0]], 'secs': {}}}))
def test_carry_over(page):
    assert page.evaluate(f"{L}.map(f => f.name)") == ["My flow"]
    assert page.evaluate(f"{L}[0].favs.length") == 2
    assert page.evaluate("FR.flows.selected().name") == "My flow"
    assert page.evaluate(f"{L}[0].mord.pages[0]") == PAGES[1], 'the saved order carries over too'
    assert page.evaluate("FR.snapshot().flowName") == "My flow"
    stored = page.evaluate("JSON.parse(localStorage.getItem('fr_flows'))")
    assert stored['v'] == 1 and [f['name'] for f in stored['flows']] == ['My flow']
    assert page.evaluate("localStorage.getItem('fr_fsel')") == stored['flows'][0]['id']


def test_no_stars_means_no_flows(page):
    assert page.evaluate(f"{L}.length") == 0
    assert page.evaluate("FR.flows.selected()") is None
    assert page.evaluate("FR.flows.playing()") is None


def test_create_cap_and_names(page):
    assert page.evaluate("FR.flows.create('First meeting').name") == 'First meeting'
    assert page.evaluate("FR.flows.create('  First meeting ').name") == 'First meeting 2'
    assert page.evaluate("FR.flows.create('   ')") is None
    assert page.evaluate("FR.flows.create('')") is None
    long = 'x' * 30
    assert page.evaluate(f"FR.flows.create('{long}').name") == 'x' * 24
    for i in range(6): page.evaluate(f"FR.flows.create('Flow {i}')")
    assert page.evaluate(f"{L}.length") == 9
    assert page.evaluate("FR.flows.create('Ten').name") == 'Ten'
    assert page.evaluate("FR.flows.create('Eleven')") is None
    assert page.evaluate(f"{L}.length") == 10
    # renaming keeps names unique and in bounds; a flow may keep its own name
    ids = page.evaluate(f"{L}.map(f => f.id)")
    assert page.evaluate(f"FR.flows.rename('{ids[1]}', 'Ten')") is True
    assert page.evaluate(f"{L}[1].name") == 'Ten 2'
    assert page.evaluate(f"FR.flows.rename('{ids[1]}', 'Ten 2')") is True
    assert page.evaluate(f"{L}[1].name") == 'Ten 2'
    assert page.evaluate(f"FR.flows.rename('{ids[1]}', '  ')") is False
    assert page.evaluate(f"{L}[1].name") == 'Ten 2'
    assert page.evaluate("FR.flows.selected().name") == 'First meeting', 'the first flow made is selected'


def test_each_flow_has_its_own_sections_and_order(page):
    one, two = page.evaluate("[FR.flows.create('One').id, FR.flows.create('Two').id]")
    assert page.evaluate(f"FR.flows.toggle('{one}', '{A}')") is True
    assert page.evaluate(f"FR.flows.toggle('{two}', '{B}')") is True
    assert page.evaluate(f"FR.flows.has('{one}', '{A}')") and not page.evaluate(f"FR.flows.has('{one}', '{B}')")
    assert page.evaluate(f"FR.flows.has('{two}', '{B}')") and not page.evaluate(f"FR.flows.has('{two}', '{A}')")
    assert page.evaluate(f"{L}.map(f => f.favs)") == [[A], [B]]
    shown = {}
    for fid in (one, two):
        page.evaluate(f"FR.flows.select('{fid}')")
        assert page.evaluate("FR.flows.selected().id") == fid
        press_flow_button(page)                                   # Home: start the selected flow
        s = page.evaluate("FR.snapshot()")
        assert s['flow'] == 'on' and s['seg'] == 0 and s['flowName'] == page.evaluate("FR.flows.selected().name")
        assert page.evaluate("FR.flows.playing().id") == fid
        shown[fid] = s['page']
        press_flow_button(page)                                   # All Sections: leave the flow
        assert page.evaluate("FR.get('flow')") == 'off'
        page.evaluate("() => { location.hash = '#recruiting-home'; }"); idle(page, 400)
    assert shown[one] != shown[two], shown
    orders = page.evaluate(f"{L}.map(f => f.mord && f.mord.pages[0])")
    assert orders == [PAGES[0], PAGES[1]], orders
    # toggling off again
    assert page.evaluate(f"FR.flows.toggle('{one}', '{A}')") is False
    assert page.evaluate(f"{L}[0].favs") == []


def test_duplicate_and_delete(page):
    x = page.evaluate("FR.flows.create('X').id")
    page.evaluate(f"FR.flows.toggle('{x}', '{A}'); FR.flows.toggle('{x}', '{B}')")
    d = page.evaluate(f"FR.flows.duplicate('{x}')")
    assert d['name'] == 'X 2' and d['id'] != x
    src = page.evaluate(f"{L}[0]")
    assert d['favs'] == src['favs'] and d['mord'] == src['mord'] and src['mord']
    page.evaluate(f"FR.flows.toggle('{d['id']}', '{A2}')")
    assert A2 not in page.evaluate(f"{L}[0].favs"), 'the copy is its own flow'
    page.evaluate(f"FR.flows.select('{x}')")
    page.evaluate(f"FR.flows.remove('{x}')")
    assert page.evaluate(f"{L}.map(f => f.name)") == ['X 2']
    assert page.evaluate("FR.flows.selected().id") == d['id']
    page.evaluate(f"FR.flows.remove('{d['id']}')")
    assert page.evaluate(f"{L}.length") == 0
    assert page.evaluate("FR.flows.selected()") is None
    assert page.evaluate("localStorage.getItem('fr_fsel')") in (None, '')


def test_survives_reload(page):
    a, b = page.evaluate("[FR.flows.create('Alpha').id, FR.flows.create('Beta').id]")
    page.evaluate(f"FR.flows.toggle('{a}', '{A}'); FR.flows.toggle('{b}', '{B}'); FR.flows.select('{b}')")
    before_ = page.evaluate(L)
    reload(page)
    assert page.evaluate(L) == before_
    assert page.evaluate("FR.flows.selected().id") == b


@before(lambda p: seed(p, {'fr_flows': '{oops', 'fr_favs': [A]}))
def test_damaged_storage(page):
    assert page.evaluate(f"{L}.map(f => f.name)") == ['My flow']
    assert page.evaluate(f"{L}[0].favs") == [A]


@before(lambda p: seed(p, {'fr_flows': {'v': 1, 't': 1, 'flows': [
    {'id': 'f1', 'name': 'Mixed', 'favs': ['Why-Vivint.dc.html#nope', B], 'mord': None},
    {'id': 'f1', 'name': 'Same id', 'favs': [A], 'mord': None},           # a repeated id is dropped
    {'id': 'f2', 'name': 42, 'favs': 'no', 'mord': {'pages': 'no'}}]},   # fields of the wrong kind are fixed up
    'fr_fsel': 'f1'}))
def test_missing_section_is_skipped(page):
    fl = page.evaluate(L)
    assert [f['id'] for f in fl] == ['f1', 'f2']
    assert fl[0]['count'] == 1 and len(fl[0]['favs']) == 2
    assert fl[1]['favs'] == [] and fl[1]['mord'] is None and isinstance(fl[1]['name'], str) and fl[1]['name']
    press_flow_button(page)
    s = page.evaluate("FR.snapshot()")
    assert s['flow'] == 'on' and s['page'], s


def test_name_is_not_markup(page):
    name = '<img src=x onerror=1>&"'
    page.evaluate("n => FR.flows.create(n)", name)
    assert page.evaluate(f"{L}[0].name") == name
    reload(page)
    assert page.evaluate(f"{L}[0].name") == name


def _newer_elsewhere(p):
    seed(p, {'fr_flows': {'v': 1, 't': 1, 'flows': [{'id': 'mine', 'name': 'Mine', 'favs': [A], 'mord': None}]}, 'fr_fsel': 'mine', 'fr_flowt': '1'})
    stub_prefs(p, {'fr_flows': {'v': 1, 't': int(time.time() * 1000) + 10**6, 'flows': [{'id': 'other', 'name': 'Other', 'favs': [B], 'mord': None}]}}, hold=True)


@before(_newer_elsewhere)
def test_cloud_record_drops_playing_flow(page):
    press_flow_button(page)
    assert page.evaluate("FR.get('flow')") == 'on'
    here = page.evaluate("FR.snapshot().section")
    page.wait_for_function("() => window.__gets.includes('fr_flows')")
    page.evaluate("__cloudRelease()"); idle(page, 900)
    assert page.evaluate("FR.get('flow')") == 'off'
    assert page.evaluate("FR.snapshot().section") == here
    assert page.evaluate(f"{L}.map(f => f.name)") == ['Other']
    assert page.evaluate("FR.flows.selected().id") == 'other'
    assert page.evaluate("JSON.parse(localStorage.getItem('fr_flows')).flows[0].id") == 'other'


@before(lambda p: stub_prefs(p, {'fr_flow': {'favs': [A], 't': 5}}))
def test_old_cloud_key_read_once(page):
    page.wait_for_function("() => window.__gets.includes('fr_flows')")
    page.wait_for_function("() => FR.flows.list().length > 0", timeout=5000)
    assert page.evaluate(f"{L}.map(f => f.name)") == ['My flow']
    assert page.evaluate(f"{L}[0].favs") == [A]
    page.wait_for_function("() => window.__sets.some(s => s[0] === 'fr_flows')", timeout=5000)
    assert not page.evaluate("window.__sets.some(s => s[0] === 'fr_flow')")
    sent = page.evaluate("window.__sets.find(s => s[0] === 'fr_flows')[1]")
    assert sent['v'] == 1 and [f['name'] for f in sent['flows']] == ['My flow']
    # once the account has the new record, the old key is not asked for again
    reload(page)
    page.wait_for_function("() => window.__gets.includes('fr_flows')")
    page.wait_for_timeout(500)
    assert 'fr_flow' not in page.evaluate("window.__gets")


# ---------- Task 2: the side rail shows dots only ----------

def test_rail_has_no_stars(page):
    fid = page.evaluate("FR.flows.create('Rail').id")
    page.evaluate(f"FR.flows.toggle('{fid}', '{A}')")
    P = json.loads((ROOT / 'recruit' / 'proto.json').read_text())
    name = next(a['name'] for a in P['artboards'].values() if a['board'] == PAGES[0] and a['section'] == 0)
    slug = page.evaluate("n => n.toLowerCase().replace(/’/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')", name)
    page.evaluate("h => { location.hash = '#' + h; }", slug); idle(page, 600)
    assert page.evaluate("FR.snapshot().page") == name, 'the page with the starred section is on screen'
    assert page.evaluate("!document.getElementById('navfav-css')"), 'no style swaps a rail dot for a star'
    sid = A.split('#')[1]
    r = page.evaluate("""sid => { const a = [...document.querySelectorAll('.layer nav a')].find(x => x.getAttribute('href') === '#sec-' + sid);
      if (!a) return null; const sp = a.querySelector(':scope > span:first-child'), dot = sp.querySelector(':scope > span');
      return { dot: dot ? getComputedStyle(dot).opacity : null, after: getComputedStyle(sp, '::after').content }; }""", sid)
    assert r, 'the starred section has a rail entry'
    assert r['dot'] not in (None, '0'), r
    assert r['after'] in ('none', 'normal'), r


# ---------- Task 3: the flow button, its switcher, New custom flow ----------

PROTO = json.loads((ROOT / 'recruit' / 'proto.json').read_text())


def test_home_keeps_the_flow_you_chose(page):
    """The switcher's choice (a flow or All sections) stays until you change it: leaving the flow by going Home keeps it."""
    one, two = make_flows(page, ('One', [A2, B]), ('Two', [A]))
    goto(page, A); pick(page, 'Two'); assert page.evaluate("FR.flows.playing().name") == 'Two'
    go_home(page)
    assert page.evaluate("FR.get('flow')") == 'off' and label(page) == 'Two', 'Home still on Two'
    open_menu(page)
    assert page.evaluate("!document.querySelector('.dw').classList.contains('plain')"), "Home's menu shows Two, not All sections"
    close_menu(page)
    goto(page, PAGES[0]); pick(page, 'All sections'); go_home(page)
    assert label(page) == 'All Sections', 'All sections, chosen, stays chosen on Home'
    link = f"document.querySelector('.layer[data-fn=\"Main.dc.html\"] .hot[data-name=\"({board_name(PAGES[0])})\"]')"
    tap(page, link, hidden_ok=True); idle(page, 900)
    assert page.evaluate("FR.get('flow')") == 'off', 'a Home link opens every section'
    assert page.evaluate("localStorage.getItem('fr_fon')") == '0'
    reload(page); go_home(page)
    assert label(page) == 'All Sections', 'and after a relaunch'


def _chosen_elsewhere(p):
    seed(p, {'fr_flows': {'v': 1, 't': 1, 'flows': [{'id': 'a', 'name': 'Alpha', 'favs': [A], 'mord': None}, {'id': 'b', 'name': 'Beta', 'favs': [B], 'mord': None}]}, 'fr_fsel': 'a', 'fr_flowt': '1'})
    stub_prefs(p, {'fr_flows': {'v': 1, 't': int(time.time() * 1000) + 10**6, 'sel': 'b', 'on': True,
                                'flows': [{'id': 'a', 'name': 'Alpha', 'favs': [A], 'mord': None}, {'id': 'b', 'name': 'Beta', 'favs': [B], 'mord': None}]}})


@before(_chosen_elsewhere)
def test_chosen_flow_follows_the_account(page):
    idle(page, 2200)
    assert page.evaluate("FR.flows.selected().id") == 'b', 'the account record picks Beta'
    go_home(page); assert label(page) == 'Beta'
    goto(page, A); pick(page, 'Alpha'); idle(page, 1000)
    last = page.evaluate("window.__sets.filter(x => x[0] === 'fr_flows').pop()[1]")
    assert last['sel'] == 'a' and last['on'] is True, last
    pick(page, 'All sections'); idle(page, 1000)
    last = page.evaluate("window.__sets.filter(x => x[0] === 'fr_flows').pop()[1]")
    assert last['on'] is False, last


def make_flows(page, *flows):
    """Create flows from (name, [section keys]) pairs, in order; returns their ids. The first one made is selected."""
    return page.evaluate("fl => fl.map(([n, ks]) => { const f = FR.flows.create(n); ks.forEach(k => FR.flows.toggle(f.id, k)); return f.id; })",
                         [[n, list(ks)] for n, ks in flows])


def board_name(fn, i=0):
    """The artboard name of a page's i-th section (section 0's is the page's name in FR.snapshot().page)."""
    return next(a['name'] for a in PROTO['artboards'].values() if a['board'] == fn and a['section'] == i)


def goto(page, key):
    """Go to a section ('Page.dc.html#sid') or a page ('Page.dc.html') through its address, as a link would."""
    fn, _, sid = key.partition('#')
    i = [s['sid'] for s in PROTO['boards'][fn]['sections']].index(sid) if sid else 0
    page.evaluate("n => { location.hash = '#' + n.toLowerCase().replace(/’/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }", board_name(fn, i))
    idle(page, 700)


def go_home(page):
    page.evaluate("() => { location.hash = '#recruiting-home'; }"); idle(page, 700)


def sec_name(key):
    fn, _, sid = key.partition('#')
    return next(s['name'] for s in PROTO['boards'][fn]['sections'] if s['sid'] == sid)


def pph(page):
    return page.evaluate("document.documentElement.classList.contains('pph')")


def tap(page, js, hidden_ok=False):
    """Tap the element `js` (a JS expression) the way a finger would, at its centre; it must be on screen with nothing covering it.
    hidden_ok: a control the layout keeps hidden on purpose (the page flow button on an upright iPhone, where the menu is the way in)
    is clicked from script instead."""
    p = page.evaluate("""([el, ok]) => { el = eval(el); if (!el) return 'missing'; const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const hit = r.width > 0 && x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight && el.contains(document.elementFromPoint(x, y));
      if (hit) return [x, y]; if (!ok) return 'covered'; el.click(); return null; }""", [js, hidden_ok])
    assert p != 'missing', 'nothing to tap: ' + js
    assert p != 'covered', 'off screen or covered: ' + js
    if p: page.mouse.click(p[0], p[1])
    page.wait_for_timeout(250)


CUR = "[...document.querySelectorAll('.layer')].pop()"                     # the page on screen (laid out last)
PGF = f"{CUR}.querySelector('.pgflow')"
HOME_WORDS = "document.querySelector('.layer[data-fn=\"Main.dc.html\"] [data-name=\"Group 6504 hotspot\"]')"
HOME_ARROW = "document.querySelector('.layer[data-fn=\"Main.dc.html\"] .cf-dd')"


def on_home(page):
    return page.evaluate("FR.snapshot().page") == 'Home'


def label(page):
    """The words on the flow button you can see: Home's big button on an upright iPhone, else the page's flow button."""
    if on_home(page) and pph(page):
        return page.evaluate("document.querySelector('.layer[data-fn=\"Main.dc.html\"] p[data-name=\"Begin\"] .cf-t').textContent")
    return page.evaluate(f"{PGF}.querySelector('.pgf-t').textContent")


def press_button(page):
    """Tap the flow button's words (Home: start the selected flow; a page: open the switcher; no flows: New custom flow)."""
    if on_home(page) and pph(page): tap(page, HOME_WORDS)
    else: tap(page, PGF, hidden_ok=pph(page))


def open_switcher(page):
    if on_home(page): tap(page, HOME_ARROW if pph(page) else f"{PGF}.querySelector('.pgf-dd')")
    else: tap(page, PGF, hidden_ok=pph(page))
    assert page.evaluate("!!document.querySelector('.cfm:not(.out)')"), 'the switcher opened'


def menu_rows(page):
    return page.evaluate("[...document.querySelectorAll('.cfm:not(.out) [role^=menuitem]')].map(b => (b.querySelector('.ct') || b).firstChild.textContent.trim())")


def row(name):
    return f"[...document.querySelectorAll('.cfm:not(.out) [role^=menuitem]')].find(b => (b.querySelector('.ct') || b).firstChild.textContent.trim() === {json.dumps(name)})"


def pick(page, name):
    """Open the switcher and choose a row ("All sections" or a flow's name)."""
    open_switcher(page); tap(page, row(name)); idle(page, 700)


def dots(page, name):
    """Open the switcher and the ⋯ actions of a flow."""
    open_switcher(page); tap(page, row(name) + ".parentNode.querySelector('.cfm-dots')")
    assert page.evaluate("!!document.querySelector('.cfm:not(.out)')")


def closed(page):
    page.wait_for_timeout(300)
    return page.evaluate("!document.querySelector('.cfm')")


def names(page):
    return page.evaluate("FR.flows.list().map(f => f.name)")


ARMED = "document.querySelector('.cfm:not(.out) .arm')"


def test_button_names_what_you_are_on(page):
    make_flows(page, ('First meeting', [A]), ('Second meeting', [B, A2]))
    goto(page, PAGES[0])
    assert page.evaluate("FR.get('flow')") == 'off'
    assert label(page) == "All Sections"
    open_switcher(page)
    assert menu_rows(page) == ['All sections', 'First meeting', 'Second meeting', 'New custom flow'], menu_rows(page)
    assert page.evaluate(f"{row('All sections')}.getAttribute('aria-checked')") == 'true'
    assert page.evaluate(f"{row('Second meeting')}.querySelector('small').textContent") == '2 sections'
    assert page.evaluate("document.querySelectorAll('.cfm .cfm-dots').length") == 2
    page.keyboard.press('Escape'); assert closed(page)
    pick(page, "Second meeting")
    assert label(page) == "Second meeting"
    assert page.evaluate("FR.get('flow')") == "on"
    assert page.evaluate("FR.flows.playing().name") == "Second meeting"
    open_switcher(page)
    assert page.evaluate(f"{row('Second meeting')}.getAttribute('aria-checked')") == 'true'
    assert page.evaluate(f"{row('All sections')}.getAttribute('aria-checked')") == 'false'
    page.keyboard.press('Escape'); assert closed(page)
    pick(page, "All sections")
    assert label(page) == "All Sections"
    assert page.evaluate("FR.get('flow')") == "off"


def test_switch_stays_on_section_when_in_both(page):
    make_flows(page, ('One', [A, B]), ('Two', [A, A2]))
    goto(page, A)
    assert page.evaluate("FR.snapshot().section") == sec_name(A)
    on_screen = f"[...{CUR}.querySelectorAll('section[id^=\"sec-\"]')].map(s => s.id.slice(4))"
    pick(page, 'One')
    s = page.evaluate("FR.snapshot()")
    assert s['flow'] == 'on' and s['section'] == sec_name(A) and page.evaluate("FR.flows.playing().name") == 'One', s
    assert A2.split('#')[1] not in page.evaluate(on_screen), 'One has no ' + sec_name(A2)
    pick(page, 'Two')
    s = page.evaluate("FR.snapshot()")
    assert s['flow'] == 'on' and s['section'] == sec_name(A) and page.evaluate("FR.flows.playing().name") == 'Two', s
    assert A2.split('#')[1] in page.evaluate(on_screen), 'the page is rebuilt for Two, not left as One drew it'
    assert label(page) == 'Two'


def test_switch_goes_to_first_when_not_in_flow(page):
    make_flows(page, ('One', [A]), ('Two', [B]))
    goto(page, A)
    pick(page, 'One')
    assert page.evaluate("FR.snapshot().section") == sec_name(A)
    pick(page, 'Two')
    s = page.evaluate("FR.snapshot()")
    assert s['flow'] == 'on' and s['seg'] == 0, s
    assert s['page'] == board_name(PAGES[1]) and s['section'] == PROTO['boards'][PAGES[1]]['sections'][0]['name'], s
    assert page.evaluate("FR.flows.playing().name") == 'Two'


def test_home_page_link_opens_in_selected_flow(page):
    one, two = make_flows(page, ('One', [A2, B]), ('Two', [A]))
    go_home(page)
    page.evaluate(f"FR.flows.select('{one}')"); idle(page, 200)
    assert label(page) == 'One'
    link = lambda fn: f"document.querySelector('.layer[data-fn=\"Main.dc.html\"] .hot[data-name=\"({board_name(fn)})\"]')"   # (Home's page links: "(Experience)", ...)
    tap(page, link(PAGES[1]), hidden_ok=True); idle(page, 900)
    s = page.evaluate("FR.snapshot()")
    assert s['flow'] == 'on' and page.evaluate("FR.flows.playing().name") == 'One' and s['page'] == board_name(PAGES[1]) and s['seg'] == 1, ('the page opens in One, at its part of the flow', s)
    go_home(page)
    assert page.evaluate("FR.get('flow')") == 'off'
    page.evaluate(f"FR.flows.select('{two}')"); idle(page, 200)
    tap(page, link(PAGES[1]), hidden_ok=True); idle(page, 900)
    s = page.evaluate("FR.snapshot()")
    assert s['flow'] == 'off' and s['page'] == board_name(PAGES[1]), ('Two has nothing on that page: it opens as usual', s)


def test_home_words_start_selected_flow_arrow_opens_list(page):
    one, two = make_flows(page, ('One', [A]), ('Two', [B]))
    page.evaluate(f"FR.flows.select('{two}')"); idle(page, 300)
    assert on_home(page)
    assert label(page) == 'Two', 'Home names the selected flow'
    open_switcher(page)
    assert menu_rows(page) == ['All sections', 'One', 'Two', 'New custom flow']
    assert page.evaluate("FR.get('flow')") == 'off', 'the arrow only opens the list'
    page.keyboard.press('Escape'); assert closed(page)
    press_button(page); idle(page, 700)
    s = page.evaluate("FR.snapshot()")
    assert s['flow'] == 'on' and s['page'] == board_name(PAGES[1]), s
    assert page.evaluate("FR.flows.playing().id") == two


def test_no_flows_button_opens_new_flow_sheet(page):
    assert label(page) == 'Create Custom Flow'
    press_button(page)
    assert page.evaluate("FR.get('ui')") == 'sheet'
    assert page.evaluate("!document.querySelector('.cfm')"), 'no switcher with nothing to switch to'
    page.keyboard.press('Escape'); idle(page, 300)
    assert not page.evaluate("!!document.querySelector('.fsheet:not(.closing)')"), 'Escape closes the pop-up while the cursor is in the name'
    goto(page, PAGES[0])
    assert label(page) == 'Create Custom Flow'
    press_button(page)
    assert page.evaluate("FR.get('ui')") == 'sheet'
    assert page.evaluate("document.querySelector('.fsheet .fs-t').textContent") == 'New custom flow'


SHEET_IN = "document.querySelector('.fsheet:not(.closing) input')"
CREATE = "document.querySelector('.fsheet:not(.closing) .fs-done')"


def test_new_flow_sheet(page):
    press_button(page)
    assert page.evaluate(f"{CREATE}.disabled"), 'no name yet'
    page.wait_for_timeout(200)
    f = page.evaluate(f"(() => {{ const i = {SHEET_IN}, cs = getComputedStyle(i); return [document.activeElement === i, cs.borderTopColor, cs.boxShadow]; }})()")
    assert f[0], 'the name field opens focused'
    assert f[1] == 'transparent' or f[1].replace(' ', '').endswith(',0)'), ('no border on the filled field', f)
    assert f[2] != 'none', ('focus shows as an inset ring', f)
    assert page.evaluate("!document.querySelector('.fsheet .dw-seg')"), 'nothing to copy from yet'
    page.fill('.fsheet input', '   ')
    assert page.evaluate(f"{CREATE}.disabled"), 'spaces are not a name'
    page.fill('.fsheet input', 'Athletes')
    assert not page.evaluate(f"{CREATE}.disabled")
    tap(page, CREATE); idle(page, 600)
    assert page.evaluate("FR.flows.selected().name") == 'Athletes'
    assert page.evaluate("FR.get('ui')") == 'menu'
    assert page.evaluate("!!document.querySelector('.dw.edit')"), 'the menu opens in Edit mode to add sections'
    page.keyboard.press('Escape'); idle(page, 500)
    assert label(page) == 'Athletes'
    open_switcher(page)
    assert menu_rows(page) == ['All sections', 'Athletes', 'New custom flow']
    assert page.evaluate(f"!{row('Athletes')}.querySelector('small')"), 'an empty flow shows no number'


def test_new_flow_copy_of(page):
    make_flows(page, ('Base', [A, B]), ('Other', [A2, B]))
    goto(page, PAGES[0])
    open_switcher(page); tap(page, row('New custom flow'))
    assert page.evaluate("FR.get('ui')") == 'sheet'
    seg = "[...document.querySelectorAll('.fsheet .dw-seg button')]"
    assert page.evaluate(f"{seg}.map(b => b.textContent)") == ['Start empty', 'Copy of Base']
    page.fill('.fsheet input', 'Copied')
    tap(page, f"{seg}[1]")
    assert menu_rows(page) == ['Base', 'Other'], 'choose which flow to copy'
    tap(page, row('Other'))
    assert page.evaluate(f"{seg}[1].textContent") == 'Copy of Other'
    assert page.evaluate(f"{seg}[1].getAttribute('aria-checked')") == 'true'
    tap(page, CREATE); idle(page, 600)
    fl = page.evaluate("FR.flows.list()")
    assert [f['name'] for f in fl] == ['Base', 'Other', 'Copied']
    assert fl[2]['favs'] == fl[1]['favs'] and fl[2]['count'] == 2, fl
    assert page.evaluate("FR.flows.selected().name") == 'Copied'


def test_rename_duplicate_delete_from_dots(page):
    x, y = make_flows(page, ('X', [A]), ('Y', [B]))
    goto(page, PAGES[0])
    dots(page, 'X')
    assert menu_rows(page) == ['Edit sections', 'Rename', 'Duplicate', 'Delete']
    tap(page, row('Rename'))
    assert page.evaluate(f"{SHEET_IN}.value") == 'X'
    page.fill('.fsheet input', '  ')
    assert page.evaluate(f"{CREATE}.disabled")
    page.fill('.fsheet input', 'Renamed')
    tap(page, CREATE); idle(page, 300)
    assert names(page) == ['Renamed', 'Y']
    dots(page, 'Renamed'); tap(page, row('Duplicate'))
    fl = page.evaluate("FR.flows.list()")
    assert [f['name'] for f in fl] == ['Renamed', 'Y', 'Renamed 2'] and fl[2]['favs'] == [A]
    dots(page, 'Renamed 2'); tap(page, row('Delete'))
    assert page.evaluate(f"{ARMED}.textContent.trim()") == 'Tap to confirm'
    assert len(names(page)) == 3, 'the first tap only asks'
    tap(page, ARMED)
    assert names(page) == ['Renamed', 'Y']
    # Edit sections: selects the flow and opens the menu in Edit mode for it, without starting it
    dots(page, 'Y'); tap(page, row('Edit sections')); idle(page, 500)
    assert page.evaluate("FR.flows.selected().id") == y
    assert page.evaluate("FR.get('flow')") == 'off'
    assert page.evaluate("FR.get('ui')") == 'menu' and page.evaluate("!!document.querySelector('.dw.edit')")


def test_delete_playing_flow_drops_to_all_sections(page):
    make_flows(page, ('Playing', [A]), ('Other', [B]))
    goto(page, A)
    pick(page, 'Playing')
    assert page.evaluate("FR.get('flow')") == 'on'
    dots(page, 'Playing'); tap(page, row('Delete')); tap(page, ARMED); idle(page, 700)
    s = page.evaluate("FR.snapshot()")
    assert s['flow'] == 'off' and s['section'] == sec_name(A), s
    assert label(page) == 'All Sections'
    assert names(page) == ['Other']


def test_delete_last_flow_returns_to_create(page):
    make_flows(page, ('Only', [A]))
    goto(page, PAGES[0])
    dots(page, 'Only'); tap(page, row('Delete')); tap(page, ARMED); idle(page, 300)
    assert names(page) == []
    assert label(page) == 'Create Custom Flow'
    go_home(page)
    assert label(page) == 'Create Custom Flow'


def test_menu_hides_new_at_ten(page):
    make_flows(page, *[(f'Flow {i}', [A]) for i in range(10)])
    goto(page, PAGES[0])
    open_switcher(page)
    assert 'New custom flow' not in menu_rows(page)
    assert page.evaluate("document.querySelector('.cfm .cfm-q').textContent") == '10 flows is the most'
    box = page.evaluate("(() => { const m = document.querySelector('.cfm'), r = m.getBoundingClientRect(); return [r.top, r.bottom, innerHeight, m.scrollHeight > m.clientHeight]; })()")
    assert box[0] >= 0 and box[1] <= box[2], ('the list stays on screen', box)
    if box[2] < 700: assert box[3], 'a list taller than the screen scrolls'
    page.keyboard.press('Escape'); assert closed(page)
    page.evaluate("FR.flows.remove(FR.flows.list()[9].id)")
    open_switcher(page)
    assert 'New custom flow' in menu_rows(page)


def test_escape_and_outside_tap_close(page):
    make_flows(page, ('One', [A]))
    goto(page, PAGES[0])
    where = page.evaluate("FR.snapshot().page")
    open_switcher(page)
    assert page.evaluate("FR.get('ui')") == 'quickmenu'
    page.keyboard.press('Escape')
    assert closed(page)
    assert page.evaluate("FR.get('ui')") == 'none'
    assert page.evaluate("FR.snapshot().page") == where, 'Escape closed the list, it did not go back a page'
    open_switcher(page)
    tap(page, PGF, hidden_ok=pph(page))                           # the button again: closes it
    assert closed(page) and page.evaluate("FR.get('ui')") == 'none'
    open_switcher(page)
    page.mouse.click(page.viewport_size['width'] * 0.5, page.viewport_size['height'] * 0.45)
    assert closed(page)
    assert page.evaluate("FR.get('ui')") == 'none'
    assert page.evaluate("FR.get('flow')") == 'off'


def test_name_shown_as_text(page):
    make_flows(page, ('<b>x</b>', [A]))
    goto(page, PAGES[0])
    open_switcher(page)
    r = page.evaluate(f"(() => {{ const b = {row('<b>x</b>')}; return b ? [b.textContent, !!b.querySelector('b')] : null; }})()")
    assert r and '<b>x</b>' in r[0] and not r[1], r
    tap(page, row('<b>x</b>')); idle(page, 700)
    assert label(page) == '<b>x</b>'
    assert page.evaluate(f"!{PGF}.querySelector('b')")


def test_long_name_fits(page):
    name = 'W' * 24
    make_flows(page, (name, [A]))
    ov = lambda a, b: bool(a and b and a['r'] > b['l'] + 0.5 and b['r'] > a['l'] + 0.5 and a['b'] > b['t'] + 0.5 and b['b'] > a['t'] + 0.5)
    R = "e => { if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { l: r.left, r: r.right, t: r.top, b: r.bottom, sw: e.scrollWidth, cw: e.clientWidth } : null; }"
    if pph(page):   # upright iPhone: the page button is hidden (the menu is the way in), so Home's big button is the one to check
        idle(page, 1500)
        assert label(page) == name
        q = page.evaluate(f"""(() => {{ const R = {R}, L = document.querySelector('.layer[data-fn="Main.dc.html"] .board'), q = n => L.querySelector('[data-name="' + n + '"]');
          return {{ t: R(L.querySelector('.cf-t')), pill: R(q('Glass arrow pill')), mem: R(q('In memory')), dd: R(L.querySelector('.cf-dd')), w: innerWidth }}; }})()""")
        assert q['t']['sw'] > q['t']['cw'], ('the name is cut with an ellipsis', q)
        assert q['t']['r'] <= q['pill']['r'] and q['t']['l'] >= q['pill']['l'], q
        assert q['pill']['r'] <= q['w'] and q['pill']['l'] >= 0, q
        assert q['dd']['r'] - q['dd']['l'] >= 43, ('the arrow has its own finger-sized target', q)
        assert not ov(q['pill'], q['mem']), q
        return
    goto(page, A)
    pick(page, name)
    assert label(page) == name
    idle(page, 600)
    q = page.evaluate(f"""(() => {{ const R = {R}, L = {CUR}, b = L.querySelector('.pgflow'), sec = L.querySelector('section.frcur > .favpin > .favw');
      return {{ b: R(b), t: R(b.querySelector('.pgf-t')), dd: R(b.querySelector('.pgf-dd')), dn: R(document.querySelector('.secdn:not(.gone):not(.off)')), pills: R(sec), w: innerWidth, h: innerHeight }}; }})()""")
    assert q['t'] and q['t']['sw'] > q['t']['cw'], ('the name is cut with an ellipsis', q)
    assert q['dd']['r'] <= q['b']['r'] + 0.5 and q['t']['l'] >= q['b']['l'] - 0.5, ('the words stay inside the button', q)
    assert q['b']['r'] <= q['w'] and q['b']['b'] <= q['h'], q
    words = {'l': q['t']['l'], 'r': q['dd']['r'], 't': q['t']['t'], 'b': q['t']['b']}
    assert not ov(words, q['dn']), ('clear of the next-section arrow', q)
    assert not ov(words, q['pills']), ('clear of the section star and Sales rules', q)


# ---------- Task 4: the section star adds to one or several flows ----------

def star(page):
    """The star of the section on screen, the one you can see: its copy in the header on an upright iPhone, else the page's own
    (iPhones sideways show it in the bottom row)."""
    return "document.querySelector('#phdr .ph-fav .fstar')" if pph(page) else f"{CUR}.querySelector('section.frcur > .favpin > .favw > .fstar')"


def star_on(page):
    return page.evaluate(f"(() => {{ const b = {star(page)}; return [b.classList.contains('on'), b.getAttribute('aria-pressed')]; }})()")


def toast_text(page):
    return page.evaluate("(document.querySelector('.ftoast') || {}).textContent || ''")


def is_open(page):
    return page.evaluate("!!document.querySelector('.cfm:not(.out)')")


def checked(page, name):
    return page.evaluate(f"{row(name)}.getAttribute('aria-checked')")


def list_box(page):
    return page.evaluate("(() => { const r = document.querySelector('.cfm:not(.out)').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, innerWidth, innerHeight]; })()")


def test_first_star_creates_my_flow(page):
    goto(page, A)
    assert names(page) == []
    tap(page, star(page)); idle(page, 200)
    assert not is_open(page), 'no flows: no list, the star acts at once'
    assert names(page) == ['My flow']
    assert page.evaluate("FR.flows.selected().favs") == [A]
    assert star_on(page) == [True, 'true']
    assert toast_text(page) == '★ Added to My flow · 1 section', toast_text(page)


def test_one_flow_star_toggles_directly(page):
    fid, = make_flows(page, ('My flow', [B]))
    goto(page, A)
    tap(page, star(page)); idle(page, 200)
    assert not is_open(page) and closed(page), 'one flow: no list'
    assert page.evaluate(f"FR.flows.has('{fid}', '{A}')")
    assert star_on(page) == [True, 'true']
    assert toast_text(page) == '★ Added to My flow · 2 sections', toast_text(page)
    tap(page, star(page)); idle(page, 200)
    assert not is_open(page)
    assert not page.evaluate(f"FR.flows.has('{fid}', '{A}')")
    assert star_on(page) == [False, 'false']
    assert toast_text(page) == 'Removed from My flow · 1 left', toast_text(page)


def test_two_flows_star_opens_checklist(page):
    make_flows(page, ('First meeting', [A]), ('Second meeting', [B]))
    goto(page, A)
    was = page.evaluate(L)
    tap(page, star(page))
    assert is_open(page), 'two flows: the star opens the checklist'
    assert page.evaluate("FR.get('ui')") == 'quickmenu'
    assert menu_rows(page) == ['First meeting', 'Second meeting', 'New custom flow'], menu_rows(page)
    assert page.evaluate("[...document.querySelectorAll('.cfm:not(.out) [data-id]')].every(b => b.getAttribute('role') === 'menuitemcheckbox')")
    assert checked(page, 'First meeting') == 'true' and checked(page, 'Second meeting') == 'false'
    assert page.evaluate("!!document.querySelector('.cfm:not(.out) hr')"), 'a line above New custom flow'
    assert page.evaluate(L) == was, 'opening the list changes nothing'
    b = list_box(page)
    assert b[0] >= 0 and b[1] >= 0 and b[2] <= b[4] and b[3] <= b[5], ('the list sits on screen', b)
    tap(page, row('New custom flow')); idle(page, 300)
    assert closed(page)
    assert page.evaluate("document.querySelector('.fname .fs-t').textContent") == 'New custom flow'


def test_checklist_toggles_several_and_stays_open(page):
    ids = make_flows(page, ('First meeting', [A]), ('Second meeting', [B]), ('College athletes', []))
    has = f"{json.dumps(ids)}.map(id => FR.flows.has(id, '{A}'))"
    goto(page, A)
    tap(page, star(page)); assert is_open(page)
    tap(page, row('Second meeting'))
    assert is_open(page), 'the list stays open after a row'
    assert checked(page, 'Second meeting') == 'true'
    assert toast_text(page) == '★ Added to Second meeting · 2 sections', toast_text(page)
    tap(page, row('College athletes'))
    assert is_open(page) and checked(page, 'College athletes') == 'true'
    assert toast_text(page) == '★ Added to College athletes · 1 section', toast_text(page)
    tap(page, row('First meeting'))
    assert is_open(page) and checked(page, 'First meeting') == 'false'
    assert toast_text(page) == 'Removed from First meeting', toast_text(page)
    assert page.evaluate(has) == [False, True, True]
    assert star_on(page) == [False, 'false'], 'the star follows the selected flow (First meeting)'
    tap(page, star(page))                                    # the star again: closes it
    assert closed(page) and page.evaluate("FR.get('ui')") == 'none'
    tap(page, star(page)); assert is_open(page)
    page.mouse.click(page.viewport_size['width'] * 0.3, page.viewport_size['height'] * 0.5)
    assert closed(page), 'a tap outside closes it'
    assert page.evaluate(has) == [False, True, True], 'the outside tap changed nothing'


def test_star_checklist_at_ten(page):
    make_flows(page, *[(f'Flow {i}', [A] if i % 2 else []) for i in range(10)])
    goto(page, A)
    tap(page, star(page)); assert is_open(page)
    assert menu_rows(page) == [f'Flow {i}' for i in range(10)], menu_rows(page)
    assert page.evaluate("document.querySelector('.cfm:not(.out) .cfm-q').textContent") == '10 flows is the most'
    b = list_box(page)
    assert b[1] >= 0 and b[3] <= b[5], ('the list stays on screen', b)
    page.evaluate(f"{row('Flow 9')}.scrollIntoView({{ block: 'nearest' }})")   # (a list taller than the screen scrolls inside itself)
    tap(page, row('Flow 9'))
    assert checked(page, 'Flow 9') == 'false' and is_open(page)


def test_star_filled_follows_selected_flow(page):
    one, two = make_flows(page, ('One', [A]), ('Two', [B]))
    goto(page, A)
    assert star_on(page) == [True, 'true']
    page.evaluate(f"FR.flows.select('{two}')"); page.wait_for_timeout(100)
    assert star_on(page) == [False, 'false']
    tap(page, star(page)); tap(page, row('One'))             # a flow that isn't selected: the star stays as it is
    assert star_on(page) == [False, 'false']
    tap(page, row('Two'))                                    # the selected one: the star fills
    assert star_on(page) == [True, 'true']
    page.keyboard.press('Escape'); assert closed(page)
    page.evaluate(f"FR.flows.select('{one}')"); page.wait_for_timeout(100)
    assert star_on(page) == [False, 'false'], 'One no longer has it'


def test_uncheck_playing_flow_on_screen_section(page):
    sid = A.split('#')[1]
    make_flows(page, ('One', [A, A2, B]), ('Two', [A]))
    goto(page, A)
    pick(page, 'One')
    assert page.evaluate("FR.flows.playing().name") == 'One' and page.evaluate("FR.snapshot().section") == sec_name(A)
    assert page.evaluate(f"{star(page)}.getAttribute('aria-haspopup')") is None, 'in a flow: no checklist'
    tap(page, star(page)); idle(page, 200)
    assert not is_open(page), 'in a flow the star takes it out of that flow at once'
    assert star_on(page) == [False, 'false']
    assert page.evaluate(f"FR.flows.has(FR.flows.list()[1].id, '{A}')"), 'Two is untouched'
    s = page.evaluate("FR.snapshot()")
    assert s['flow'] == 'on' and s['section'] == sec_name(A), ('the section stays on screen for now', s)
    page.wait_for_timeout(3300)
    assert page.evaluate(f"{CUR}.querySelector('.board nav a[href=\"#sec-{sid}\"]').classList.contains('fdrop')"), 'it leaves the side menu after 3 seconds'
    goto(page, A2)
    # (the flow is rebuilt once the page has scrolled to the next section. A test browser counts that scroll in drawn frames, so on a slow computer at a sharp
    # screen's size it takes 3 s or more, about 1 s otherwise: wait for it, up to 12 s, instead of looking after a fixed time)
    try: page.wait_for_function(f"!{CUR}.querySelector('section[id=\"sec-{sid}\"]')", timeout=12000)
    except Exception: pass   # (still there: the check below says so)
    idle(page, 300)
    on_screen = page.evaluate(f"[...{CUR}.querySelectorAll('section[id^=\"sec-\"]')].map(s => s.id.slice(4))")
    assert page.evaluate("FR.get('flow')") == 'on' and sid not in on_screen, ('then it leaves the flow', on_screen)
    assert page.evaluate("FR.flows.playing().favs") == [A2, B]


def test_hold_star_opens_edit(page):
    make_flows(page, ('One', [A]), ('Two', []))
    goto(page, A)
    if pph(page): return   # (upright iPhone: the page's star is hidden and its header copy has no hold, as before)
    p = page.evaluate(f"(() => {{ const r = {star(page)}.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }})()")
    page.mouse.move(*p); page.mouse.down(); page.wait_for_timeout(700); page.mouse.up(); idle(page, 400)
    assert page.evaluate("FR.get('ui')") == 'menu', 'holding the star opens Edit'
    assert not is_open(page), 'and not the checklist'


def test_header_and_page_menu_stars_use_same_rule(page):
    one, two = make_flows(page, ('One', [A]), ('Two', []))
    goto(page, A)
    vis = star(page)
    tap(page, vis); assert is_open(page)
    assert page.evaluate(f"document.querySelector('.cfm:not(.out)')._anchor === {vis}"), 'the list drops from the star you tapped'
    tap(page, row('Two')); assert checked(page, 'Two') == 'true'
    page.keyboard.press('Escape'); assert closed(page)
    assert page.evaluate(f"FR.flows.has('{two}', '{A}')")
    # the page menu that drops from the header's page title: its row stars follow the same rule (they show in a flow)
    pick(page, 'One'); idle(page, 400)
    chev = f"[...{CUR}.querySelectorAll('.board .hchev')].find(c => c.getBoundingClientRect().width > 0 && c.closest('p.hot').textContent.trim() === {json.dumps(board_name(PAGES[0]))})"
    if page.evaluate(f"!!{chev}"):
        tap(page, chev); idle(page, 300)
    else:
        if pph(page): return   # (upright iPhone: no page titles in the header)
        # touch screens have no arrow on the page names (Dec 4 2026): holding the name opens its section menu
        name = f"[...{CUR}.querySelectorAll('.board p.hot')].find(p => p.getBoundingClientRect().width > 0 && p.textContent.trim() === {json.dumps(board_name(PAGES[0]))})"
        xy = page.evaluate(f"(() => {{ const r = {name}.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }})()")
        page.mouse.move(*xy); page.mouse.down(); page.wait_for_timeout(700); page.mouse.up(); idle(page, 300)
    assert page.evaluate("!!document.querySelector('.pmenu')")
    assert page.evaluate("!document.querySelector('.pmenu').classList.contains('pm-plain') && !!document.querySelector('.pmenu .pm-fv').offsetParent"), 'in a flow: stars'
    tap(page, "document.querySelector('.pmenu .pm-seg [data-f=\"all\"]')"); idle(page, 200)   # (a flow opens on its own sections: show them all)
    fv = f"document.querySelector('.pmenu .pm-fv[data-sid=\"{A2.split('#')[1]}\"]')"
    assert page.evaluate(f"{fv}.getAttribute('aria-haspopup')") is None, 'in a flow: no checklist'
    tap(page, fv); idle(page, 200)
    assert not is_open(page), 'in a flow the page menu star adds to that flow at once'
    assert page.evaluate(f"FR.flows.has('{one}', '{A2}')") and not page.evaluate(f"FR.flows.has('{two}', '{A2}')")
    assert page.evaluate(f"{fv}.classList.contains('on')"), 'its star fills: it is in One'
    assert page.evaluate("!!document.querySelector('.pmenu')"), 'the page menu stays open'
    tap(page, fv); idle(page, 200)
    assert not page.evaluate(f"FR.flows.has('{one}', '{A2}')")
    assert not page.evaluate(f"{fv}.classList.contains('on')")
    assert toast_text(page) == 'Removed from One · 1 left', toast_text(page)


def test_star_new_flow_starts_with_the_section(page):
    make_flows(page, ('First meeting', [A]), ('Second meeting', [B]))
    goto(page, A)
    where = page.evaluate("FR.snapshot()")
    tap(page, star(page)); tap(page, row('New custom flow')); idle(page, 300)
    assert page.evaluate("FR.get('ui')") == 'sheet'
    page.fill('.fsheet input', 'Athletes')
    tap(page, CREATE); idle(page, 600)
    fl = page.evaluate("FR.flows.list()")
    assert [f['name'] for f in fl] == ['First meeting', 'Second meeting', 'Athletes'], fl
    assert fl[2]['favs'] == [A], ('the new flow starts with this section', fl[2])
    assert page.evaluate("FR.flows.selected().name") == 'First meeting', 'the selected flow is unchanged'
    assert page.evaluate("!document.querySelector('.dw')") and page.evaluate("FR.get('ui')") == 'none', 'no menu opens'
    s = page.evaluate("FR.snapshot()")
    assert (s['page'], s['section'], s['flow']) == (where['page'], where['section'], where['flow']), ('you stay where you are', s)
    assert toast_text(page) == '★ Added to Athletes · 1 section', toast_text(page)
    assert star_on(page) == [True, 'true'], 'the star still shows First meeting'
    page.evaluate(f"FR.flows.select(FR.flows.list()[1].id)"); page.wait_for_timeout(100)
    assert star_on(page) == [False, 'false']
    # Copy of: the copy plus this section
    tap(page, star(page)); tap(page, row('New custom flow')); idle(page, 300)
    page.fill('.fsheet input', 'Copied')
    tap(page, "[...document.querySelectorAll('.fsheet .dw-seg button')][1]")
    if page.evaluate("!!document.querySelector('.cfm:not(.out)')"): tap(page, row('Second meeting'))
    tap(page, CREATE); idle(page, 600)
    c = page.evaluate("FR.flows.list()")[3]
    assert c['name'] == 'Copied' and sorted(c['favs']) == sorted([B, A]), c
    assert page.evaluate("FR.flows.selected().name") == 'Second meeting'


def test_star_names_say_a_list_opens(page):
    def names_now():
        return page.evaluate(f"""(() => {{ const q = [{star(page)}, ...document.querySelectorAll('.layer .fstar, #phdr .fstar')];
          return [...new Set(q.filter(Boolean).map(b => b.getAttribute('aria-label') + '|' + b.getAttribute('aria-haspopup') + '|' + b.getAttribute('aria-pressed') + '|' + b.classList.contains('on')))]; }})()""")
    one, = make_flows(page, ('One', [A]))
    goto(page, A)
    n = page.evaluate(f"{star(page)}.getAttribute('aria-label')")
    assert n == 'Star this section for your Custom flow', n
    assert page.evaluate(f"{star(page)}.getAttribute('aria-haspopup')") is None
    page.evaluate("FR.flows.create('Two')"); page.wait_for_timeout(100)
    assert page.evaluate(f"{star(page)}.getAttribute('aria-label')") == 'Add this section to your flows'
    assert page.evaluate(f"{star(page)}.getAttribute('aria-haspopup')") == 'menu'
    assert star_on(page) == [True, 'true'], 'aria-pressed still follows the selected flow'
    assert all(x.startswith('Add this section to your flows|menu|') for x in names_now()), names_now()
    chev = f"[...{CUR}.querySelectorAll('.board .hchev')].find(c => c.getBoundingClientRect().width > 0 && c.closest('p.hot').textContent.trim() === {json.dumps(board_name(PAGES[0]))})"
    if page.evaluate(f"!!{chev}"):
        tap(page, chev); idle(page, 300)
        fv = f"document.querySelector('.pmenu .pm-fv[data-sid=\"{A.split('#')[1]}\"]')"
        assert page.evaluate(f"[{fv}.getAttribute('aria-label'), {fv}.getAttribute('aria-haspopup'), {fv}.getAttribute('aria-pressed')]") == ['Add this section to your flows', 'menu', 'true']
        page.evaluate("FR.flows.remove(FR.flows.list()[1].id)"); page.wait_for_timeout(100)
        assert page.evaluate(f"[{fv}.getAttribute('aria-label'), {fv}.getAttribute('aria-haspopup')]") == ['Custom flow', None]
    else:
        page.evaluate("FR.flows.remove(FR.flows.list()[1].id)"); page.wait_for_timeout(100)
    assert page.evaluate(f"{star(page)}.getAttribute('aria-label')") == 'Star this section for your Custom flow'
    assert page.evaluate(f"{star(page)}.getAttribute('aria-haspopup')") is None


def test_star_checklist_row_for_a_gone_flow_closes(page):
    one, two = make_flows(page, ('One', [A]), ('Two', []))
    goto(page, A)
    tap(page, star(page)); assert is_open(page)
    page.evaluate(f"FR.flows.remove('{two}')")                 # (as another device's record would)
    tap(page, row('Two'))
    assert closed(page), 'the list closes'
    assert names(page) == ['One'] and page.evaluate(f"FR.flows.has('{one}', '{A}')")


# ---------- Task 5: the menu's switcher and tools ----------

# the first of these you can see and reach: the hamburger (the side bar's on iPads and computers, the corner's on iPhones), and with the
# menu open its close button (the menu's own X, or on iPhones the corner hamburger, which turns into an X)
SEEN = """(sel => [...document.querySelectorAll(sel)].find(el => { const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  return r.width > 0 && x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight && el.contains(document.elementFromPoint(x, y)); }))"""
BURGER = SEEN + "('.shpn-rmenu, .shpn-corner .shpn-burger')"
CLOSER = SEEN + "('.dw .dw-x, .shpn-rmenu, .shpn-corner .shpn-burger')"
DWF = "document.querySelector('.dw .dw-flow')"
EDL = "document.querySelector('.dw .dw-edl')"


def open_menu(page):
    try: page.wait_for_function(f"!!{BURGER}", timeout=4000)   # (iPhone sideways: the corner steps aside while a page scrolls, back once it stops)
    except Exception: raise AssertionError('a hamburger on screen')
    tap(page, BURGER); idle(page, 600)
    assert page.evaluate("document.querySelectorAll('.dw').length") == 1 and page.evaluate("FR.get('ui')") == 'menu'


def close_menu(page):
    assert page.evaluate(f"!!{CLOSER}"), 'a close button on screen'
    tap(page, CLOSER); idle(page, 900)
    assert page.evaluate("!document.querySelector('.dw')")


def menu_label(page):
    return page.evaluate(f"{DWF}.querySelector('.dw-ft').textContent.trim()")


def editing(page):
    """The line above the tools, or None when it is not shown."""
    return page.evaluate(f"(() => {{ const e = {EDL}; return e && e.offsetParent ? e.textContent.trim() : null; }})()")


def menu_switcher(page):
    tap(page, DWF)
    assert is_open(page), 'the switcher opened from the menu'


def menu_pick(page, name):
    menu_switcher(page); tap(page, row(name)); idle(page, 500)


def menu_keys(page):
    """The section keys the menu lists (one per row star)."""
    return page.evaluate("[...document.querySelectorAll('.dw .dw-st')].map(b => b.dataset.fk)")


def menu_tap(page, js):
    """Tap something in the menu's list, scrolled into view first."""
    page.evaluate(f"{js}.scrollIntoView({{ block: 'center' }})"); page.wait_for_timeout(150); tap(page, js)


def show_starred(page):
    tap(page, "document.querySelector('.dw .dw-seg [data-f=\"fav\"]')"); page.wait_for_timeout(200)


def plain(page):
    """All Sections in the menu: no filter or Edit, no row stars, no Select all."""
    return page.evaluate("(() => { const m = document.querySelector('.dw'); return m.classList.contains('plain') && !m.classList.contains('edit') && !m.querySelector('.dw-tools').offsetParent && [...m.querySelectorAll('.dw-st, .dw-all')].every(b => !b.offsetParent) && m.querySelectorAll('.dw-s').length > 3; })()")


def dots_edit(page, name):
    """Edit sections from a flow's dots in the menu's switcher: the tools act on it without playing it."""
    menu_switcher(page); tap(page, row(name) + ".parentNode.querySelector('.cfm-dots')"); tap(page, row('Edit sections')); idle(page, 400)


def test_page_menu_scrolls_up_and_down_only_with_ringed_dots(page):
    goto(page, PAGES[0])
    if pph(page): return   # (upright iPhone: no page titles in the header)
    name = f"[...{CUR}.querySelectorAll('.board p.hot')].find(p => p.getBoundingClientRect().width > 0 && p.textContent.trim() === {json.dumps(board_name(PAGES[1]))})"
    xy = page.evaluate(f"(() => {{ const r = {name}.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }})()")
    page.mouse.move(*xy); page.mouse.down(); page.wait_for_timeout(700); page.mouse.up(); idle(page, 600)
    L = "document.querySelector('.pmenu .pm-list')"
    cs = page.evaluate(f"(() => {{ const c = getComputedStyle({L}); return [c.overflowX, c.touchAction]; }})()")
    assert cs == ['hidden', 'pan-y'], cs
    ring = page.evaluate(f"getComputedStyle({L}.querySelector('button:not(.done):not(.hl) i')).borderTopColor")
    assert ring == 'rgba(255, 255, 255, 0.32)', ('a section still ahead shows a ring on the line', ring)
    assert page.evaluate("[...document.querySelectorAll('.pmenu .pm-fv, .pmenu .pm-seg')].every(e => !e.offsetParent)"), 'All Sections: no stars or filter'
    page.keyboard.press('Escape'); idle(page, 300)


def test_menu_switcher_label_matches_button(page):
    make_flows(page, ('First meeting', [A]), ('Second meeting', [B, A2]))
    goto(page, PAGES[0])
    open_menu(page)
    assert menu_label(page) == label(page) == 'All Sections'
    assert editing(page) is None and plain(page), 'All Sections: only the sections'
    assert page.evaluate(f"{DWF}.getAttribute('aria-haspopup')") == 'menu'
    menu_switcher(page)
    assert menu_rows(page) == ['All sections', 'First meeting', 'Second meeting', 'New custom flow'], menu_rows(page)
    assert checked(page, 'All sections') == 'true'
    z = page.evaluate("[getComputedStyle(document.querySelector('.cfm')).zIndex, getComputedStyle(document.querySelector('.dw')).zIndex].map(Number)")
    assert z[0] > z[1], ('the list sits above the menu', z)
    page.keyboard.press('Escape'); assert closed(page)
    assert page.evaluate("!!document.querySelector('.dw')") and page.evaluate("FR.get('ui')") == 'menu', 'closing the list leaves the menu open'
    menu_switcher(page)
    tap(page, "document.querySelector('.dw .shpn-dwb span')")       # (a tap elsewhere in the menu: its title, Fast Recruit)
    assert closed(page), 'a tap outside the list closes it'
    assert page.evaluate("!!document.querySelector('.dw')") and page.evaluate("FR.get('ui')") == 'menu', 'and leaves the menu open'
    close_menu(page)
    pick(page, 'Second meeting')
    open_menu(page)
    assert menu_label(page) == label(page) == 'Second meeting'
    assert editing(page) is None, 'the label names the flow: no Editing line'
    assert not plain(page) and page.evaluate("!!document.querySelector('.dw .dw-tools').offsetParent && !!document.querySelector('.dw .dw-st').offsetParent"), 'in a flow: the stars, the filter and Edit'
    menu_switcher(page)
    assert checked(page, 'Second meeting') == 'true' and checked(page, 'All sections') == 'false'


def test_pick_in_menu_redraws_list_then_plays_on_close(page):
    make_flows(page, ('A', [A]), ('B', [B]))
    goto(page, PAGES[0])
    open_menu(page)
    assert plain(page)
    menu_pick(page, 'B'); show_starred(page)
    assert closed(page) and page.evaluate("document.querySelectorAll('.dw').length") == 1, 'the list closes, the menu stays'
    assert menu_keys(page) == [B], 'the list redraws for B straight away'
    assert menu_label(page) == 'B' and editing(page) is None
    assert page.evaluate("FR.flows.selected().name") == 'B'
    assert page.evaluate("FR.get('flow')") == 'off', 'the page behind changes when the menu closes'
    menu_switcher(page)
    assert checked(page, 'B') == 'true', 'the list ticks the flow about to play'
    page.keyboard.press('Escape'); assert closed(page)
    close_menu(page); idle(page, 500)
    assert page.evaluate("FR.get('flow')") == 'on'
    assert page.evaluate("FR.flows.playing().name") == 'B'
    assert label(page) == 'B'
    assert page.evaluate("FR.snapshot().page") == board_name(PAGES[1]), 'B starts at its first section'


def test_pick_in_menu_on_home_only_selects(page):
    make_flows(page, ('One', [A]), ('Two', [B]))
    assert on_home(page)
    open_menu(page)
    menu_pick(page, 'Two')
    assert menu_label(page) == 'Two' and editing(page) is None, 'the switcher names the flow being edited'
    close_menu(page); idle(page, 500)
    assert page.evaluate("FR.get('flow')") == 'off' and on_home(page)
    assert page.evaluate("FR.flows.selected().name") == 'Two'
    assert label(page) == 'Two', 'Home names the flow'


def test_pick_all_sections_in_menu_leaves_flow_in_place(page):
    make_flows(page, ('One', [A, A2]))
    goto(page, A)
    pick(page, 'One')
    assert page.evaluate("FR.get('flow')") == 'on'
    open_menu(page)
    menu_pick(page, 'All sections'); idle(page, 600)
    assert page.evaluate("document.querySelectorAll('.dw').length") == 1 and closed(page), 'the menu stays open'
    assert plain(page) and menu_label(page) == 'All Sections', 'plain: only the sections'
    assert page.evaluate("FR.get('flow')") == 'on', 'the flow ends when the menu closes'
    close_menu(page); idle(page, 600)
    s = page.evaluate("FR.snapshot()")
    assert s['flow'] == 'off' and s['section'] == sec_name(A), s
    assert label(page) == 'All Sections'
    assert page.evaluate("FR.flows.selected().name") == 'One'


def test_menu_row_star_toggles_directly_with_two_flows(page):
    one, two = make_flows(page, ('One', [A]), ('Two', [B]))
    goto(page, PAGES[0])
    open_menu(page); menu_pick(page, 'One')
    tap(page, "document.querySelector('.dw .dw-seg [data-f=\"all\"]')")
    st = f"document.querySelector('.dw .dw-st[data-fk=\"{A2}\"]')"
    menu_tap(page, st)
    assert not is_open(page) and closed(page), 'no checklist in the menu'
    assert page.evaluate(f"FR.flows.has('{one}', '{A2}')") and not page.evaluate(f"FR.flows.has('{two}', '{A2}')")
    assert page.evaluate(f"[{st}.classList.contains('on'), {st}.getAttribute('aria-pressed')]") == [True, 'true']
    assert page.evaluate(f"FR.flows.list()[1].favs") == [B], 'Two is untouched'
    tap(page, st)
    assert not page.evaluate(f"FR.flows.has('{one}', '{A2}')")
    assert page.evaluate(f"{st}.classList.contains('on')") is False


def test_tools_act_on_selected_flow_when_not_playing(page):
    make_flows(page, ('A', [A]), ('B', [B]))
    goto(page, PAGES[0])
    open_menu(page); dots_edit(page, 'A')
    assert menu_label(page) == 'A' and editing(page) is None
    tap(page, "document.querySelector('.dw .dw-ed')")       # (Edit sections opened it in Edit: Done, then the test turns it on itself)
    tap(page, "document.querySelector('.dw .dw-seg [data-f=\"all\"]')")
    tap(page, "document.querySelector('.dw .dw-ed')")
    assert page.evaluate("document.querySelector('.dw').classList.contains('edit')")
    menu_tap(page, f"document.querySelector('.dw .dw-grp[data-fn=\"{PAGES[0]}\"] .dw-all')")
    fl = page.evaluate("FR.flows.list()")
    assert set(KEYS[PAGES[0]]) <= set(fl[0]['favs']), fl[0]
    assert fl[1]['favs'] == [B], ('B is untouched', fl[1])
    assert toast_text(page).endswith(' added to A'), toast_text(page)
    assert page.evaluate("FR.get('flow')") == 'off'


def test_clear_empties_only_this_flow(page):
    make_flows(page, ('A', [A, A2]), ('B', [B, A]))
    goto(page, PAGES[0])
    open_menu(page); menu_pick(page, 'A')
    tap(page, "document.querySelector('.dw .dw-ed')")
    clr = "document.querySelector('.dw .dw-reset')"
    assert page.evaluate(f"{clr}.textContent") == 'Clear'
    tap(page, clr)
    assert page.evaluate(f"[{clr}.textContent, {clr}.classList.contains('arm')]") == ['Tap to confirm', True]
    assert page.evaluate("FR.flows.list()[0].favs") == [A, A2], 'the first tap only asks'
    tap(page, clr)
    fl = page.evaluate("FR.flows.list()")
    assert fl[0]['favs'] == [] and fl[1]['favs'] == [B, A], fl
    assert page.evaluate(f"{clr}.textContent") == 'Clear'
    assert toast_text(page) == 'A cleared', toast_text(page)


def test_empty_state_names_the_flow(page):
    make_flows(page, ('A', []), ('B', [B]))
    goto(page, PAGES[0])
    open_menu(page); menu_pick(page, 'A'); show_starred(page)
    assert page.evaluate("document.querySelector('.dw .dw-empty b').textContent") == 'A is empty'


def test_no_flows_hides_tools(page):
    goto(page, PAGES[0])
    open_menu(page)
    assert menu_label(page) == 'Create Custom Flow'
    assert page.evaluate(f"{DWF}.getAttribute('aria-haspopup')") == 'dialog'
    assert page.evaluate("!document.querySelector('.dw .dw-tools').offsetParent"), 'no tools with no flow'
    assert editing(page) is None
    assert menu_keys(page), 'every section listed, to star'
    tap(page, DWF); idle(page, 300)
    assert page.evaluate("FR.get('ui')") == 'sheet' and page.evaluate("document.querySelector('.fname .fs-t').textContent") == 'New custom flow'
    page.fill('.fsheet input', 'Fresh')
    tap(page, CREATE); idle(page, 700)
    assert page.evaluate("document.querySelectorAll('.dw.edit').length") == 1, 'the menu opens in Edit for the new flow'
    assert menu_label(page) == 'Fresh' and editing(page) is None
    assert page.evaluate("!!document.querySelector('.dw .dw-tools').offsetParent")


def test_new_flow_from_menu_switcher(page):
    make_flows(page, ('One', [A]))
    goto(page, PAGES[0])
    open_menu(page)
    menu_pick(page, 'New custom flow'); idle(page, 300)
    assert page.evaluate("FR.get('ui')") == 'sheet'
    page.fill('.fsheet input', 'Second')
    tap(page, CREATE); idle(page, 700)
    assert names(page) == ['One', 'Second'] and page.evaluate("FR.flows.selected().name") == 'Second'
    assert page.evaluate("document.querySelectorAll('.dw.edit').length") == 1
    assert menu_label(page) == 'Second' and editing(page) is None
    assert page.evaluate("FR.get('flow')") == 'off'


def test_menu_flow_actions_redraw_the_menu(page):
    make_flows(page, ('One', [A]), ('Two', [B]))
    goto(page, PAGES[0])
    open_menu(page)
    menu_switcher(page); tap(page, row('One') + ".parentNode.querySelector('.cfm-dots')")
    tap(page, row('Delete')); tap(page, ARMED); idle(page, 400)
    assert names(page) == ['Two']
    assert page.evaluate("document.querySelectorAll('.dw').length") == 1, 'the menu stays'
    assert editing(page) is None and plain(page), 'nothing chosen: All Sections stays plain'
    menu_switcher(page)
    assert menu_rows(page) == ['All sections', 'Two', 'New custom flow']
    tap(page, row('Two') + ".parentNode.querySelector('.cfm-dots')"); tap(page, row('Rename')); idle(page, 300)
    page.fill('.fsheet input', 'Deux')
    tap(page, CREATE); idle(page, 700)
    assert names(page) == ['Deux']
    assert page.evaluate("document.querySelectorAll('.dw').length") == 1, 'back in the menu after Save'
    assert editing(page) is None and plain(page)


def test_edit_sections_from_dots_opens_menu_without_playing(page):
    one, two = make_flows(page, ('One', [A]), ('Two', [B]))
    goto(page, A)
    pick(page, 'One')
    assert page.evaluate("FR.get('flow')") == 'on'
    open_menu(page)
    menu_switcher(page); tap(page, row('Two') + ".parentNode.querySelector('.cfm-dots')")
    tap(page, row('Edit sections')); idle(page, 400)
    assert page.evaluate("document.querySelectorAll('.dw').length") == 1, 'this menu redraws, no second one'
    assert page.evaluate("document.querySelector('.dw').classList.contains('edit')")
    assert page.evaluate("FR.flows.selected().id") == two
    assert menu_keys(page) == [B], 'Two\'s sections'
    assert menu_label(page) == 'Two' and editing(page) is None, 'the switcher names the flow being edited'
    close_menu(page); idle(page, 500)
    s = page.evaluate("FR.snapshot()")
    assert s['flow'] == 'off' and s['section'] == sec_name(A), ('Two is not started; you stay where you were', s)
    assert page.evaluate("FR.flows.selected().id") == two


# ---------- Task 6: small robustness fixes ----------

COOKIE = "(() => { const m = document.cookie.match(/(?:^|; )fr_favs=([^;]*)/); return m ? JSON.parse(decodeURIComponent(m[1])) : null; })()"


def test_select_rewrites_the_star_cookie(page):
    one, two = make_flows(page, ('One', [A]), ('Two', [B]))
    assert page.evaluate(COOKIE) == [A]
    page.evaluate(f"FR.flows.select('{two}')")
    assert page.evaluate(COOKIE) == [B], 'the cookie holds the newly selected flow\'s stars'
    page.evaluate(f"FR.flows.select('{one}')")
    assert page.evaluate(COOKIE) == [A]


ACCT = {'fr_flows': {'v': 1, 't': 1000, 'flows': [{'id': 'acct', 'name': 'Account', 'favs': [B], 'mord': None}]}}


@before(lambda p: stub_prefs(p, ACCT, hold=True))
def test_star_before_first_account_read_keeps_account(page):
    page.wait_for_function("() => window.__gets.includes('fr_flows')")
    make_flows(page, ('Mine', [A]))                 # (a fresh device: a flow and a star before the account has answered)
    page.wait_for_timeout(1500)
    assert page.evaluate("window.__sets") == [], 'nothing is sent before the account has answered'
    page.evaluate("__cloudRelease()"); idle(page, 1500)
    assert page.evaluate("window.__cloud.fr_flows.flows.map(f => f.name)") == ['Account'], 'the account\'s flows are not overwritten'
    assert names(page) == ['Account']


@before(lambda p: stub_prefs(p, {}, hold=True))
def test_star_before_first_account_read_is_sent_after(page):
    page.wait_for_function("() => window.__gets.includes('fr_flows')")
    make_flows(page, ('Mine', [A]))
    page.wait_for_timeout(1500)
    assert page.evaluate("window.__sets") == []
    page.evaluate("__cloudRelease()")
    page.wait_for_function("() => window.__sets.some(s => s[0] === 'fr_flows')", timeout=5000)
    assert page.evaluate("window.__cloud.fr_flows.flows.map(f => f.name)") == ['Mine'], 'an empty account gets this device\'s flows'


@before(_newer_elsewhere)
def test_error_adopting_account_flows_is_logged(page):
    logged = []
    page.on('console', lambda m: m.type == 'error' and logged.append(m.text))
    page.wait_for_function("() => window.__gets.includes('fr_flows')")
    # a fault while taking in the account's record (not a network failure) must be reported, not passed off as offline: the app's own
    # save of the adopted record throws once (its keys run v, flows, t; the stub's copy of the account's record runs v, t, flows)
    page.evaluate("""() => { const js = JSON.stringify; JSON.stringify = function (v) { if (v && v.v === 1 && Object.keys(v)[1] === 'flows' && v.flows.some(f => f.id === 'other')) { JSON.stringify = js; throw new Error('boom'); } return js.apply(this, arguments); }; }""")
    page.evaluate("__cloudRelease()"); idle(page, 900)
    assert any('[FR]' in t for t in logged), logged
    assert page.evaluate("FR.get('boot')") == 'ready'


def test_pick_in_menu_while_flow_starts_from_home(page):
    # Home with a flow on: only in the moment between starting a flow from Home and its first page arriving (go() ends the flow on any
    # arrival at Home). A flow picked in the menu then is the one that plays, and the menu's label says so.
    one, two = make_flows(page, ('One', [A]), ('Two', [B]))
    assert on_home(page)
    got = page.evaluate("""() => { const L = document.querySelector('.layer[data-fn="Main.dc.html"]');
      L.querySelector('[data-name="Group 6504 hotspot"]').click();                         // start One
      const on = [FR.get('flow'), FR.snapshot().page];
      L.querySelector('[data-x="Menu button"]').click();                                   // the menu, still on Home
      const t0 = performance.now(); while (performance.now() - t0 < 400) {}                // (past the menu's just-opened tap guard; the page can't change meanwhile)
      document.querySelector('.dw .dw-flow').click();
      [...document.querySelectorAll('.cfm:not(.out) [role^=menuitem]')].find(b => (b.querySelector('.ct') || b).firstChild.textContent.trim() === 'Two').click();
      return on.concat([document.querySelector('.dw .dw-ft').textContent.trim()]); }""")
    assert got[:2] == ['on', 'Home'], ('a flow on while Home is on screen', got)
    assert got[2] == 'Two', ('the menu names the picked flow, not the old one', got)
    page.evaluate("document.querySelector('.dw .dw-x').click()"); idle(page, 1200)
    assert page.evaluate("FR.flows.playing() && FR.flows.playing().id") == two
    assert page.evaluate("FR.snapshot().page") == board_name(PAGES[1]), 'Two plays from its start'


def test_menu_row_stars_name_the_flow(page):
    make_flows(page, ('Say "hi"', [A]))
    goto(page, PAGES[0])
    open_menu(page); menu_pick(page, 'Say "hi"')
    st = f"document.querySelector('.dw .dw-st[data-fk=\"{A2}\"]')"
    assert page.evaluate(f"document.querySelector('.dw .dw-st[data-fk=\"{A}\"]').getAttribute('aria-label')") == 'In Say "hi"'
    assert page.evaluate(f"{st}.getAttribute('aria-label')") == 'Add to Say "hi"'
    menu_tap(page, st)
    assert page.evaluate(f"{st}.getAttribute('aria-label')") == 'In Say "hi"', 'the name follows a tap'


# ---------- final review fixes ----------

FUTURE = lambda: str(int(time.time() * 1000) + 10**9)
ACCT2 = {'fr_flows': {'v': 1, 't': 1000, 'flows': [{'id': 'a1', 'name': 'Calls', 'favs': [B], 'mord': None},
                                                    {'id': 'a2', 'name': 'Visits', 'favs': [A2], 'mord': None}]}}
SENT = "window.__sets.filter(s => s[0] === 'fr_flows').map(s => s[1].flows.map(f => f.name))"


def _carried_and_account(p):
    # the old app's single flow, stamped later than the account's new record (the old app bumped fr_flowt on every star)
    seed(p, {'fr_favs': [A], 'fr_flowt': FUTURE()})
    stub_prefs(p, ACCT2)


@before(_carried_and_account)
def test_carried_flow_never_outranks_account(page):
    page.wait_for_function("() => FR.flows.list().length === 2", timeout=5000)
    assert names(page) == ['Calls', 'Visits'], 'the account\'s flows win over the carried-over one, whatever its stamp'
    page.evaluate(f"FR.flows.toggle('a1', '{A}')")
    page.wait_for_function("() => window.__sets.some(s => s[0] === 'fr_flows')", timeout=5000)
    sent = page.evaluate(SENT)
    assert sent and all(x == ['Calls', 'Visits'] for x in sent), sent
    assert page.evaluate("localStorage.getItem('fr_fcarry')") is None, 'confirmed with the account: no longer a carried copy'


def _idb_carried(p):
    # only the database still has the old single flow (local storage and the cookie were cleared)
    p.evaluate("""v => new Promise(res => { const rq = indexedDB.open('fast-recruit', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
      rq.onsuccess = () => { const tx = rq.result.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, 'fr_favs'); tx.oncomplete = () => { rq.result.close(); res(); }; }; })""", json.dumps([A]))
    seed(p, {'fr_flowt': FUTURE()})
    stub_prefs(p, ACCT2, hold=True)


@before(_idb_carried)
def test_database_carried_flow_never_outranks_account(page):
    page.wait_for_function("() => FR.flows.list().length === 1", timeout=5000)
    assert names(page) == ['My flow']
    assert page.evaluate("localStorage.getItem('fr_fcarry')") == '1'
    page.wait_for_function("() => window.__gets.includes('fr_flows')")
    page.evaluate("__cloudRelease()")
    page.wait_for_function("() => FR.flows.list().length === 2", timeout=5000)
    assert names(page) == ['Calls', 'Visits']
    page.wait_for_timeout(1200)
    assert all(x == ['Calls', 'Visits'] for x in page.evaluate(SENT))


@before(lambda p: (seed(p, {'fr_favs': [A], 'fr_flowt': '5'}), stub_prefs(p, {})))
def test_carried_flow_goes_to_empty_account(page):
    page.wait_for_function("() => window.__sets.some(s => s[0] === 'fr_flows')", timeout=5000)
    sent = page.evaluate("window.__sets.find(s => s[0] === 'fr_flows')[1]")
    assert [f['name'] for f in sent['flows']] == ['My flow'] and sent['flows'][0]['favs'] == [A]
    assert page.evaluate("localStorage.getItem('fr_fcarry')") is None


@before(lambda p: stub_prefs(p, {}, net='out'))
def test_signed_out_sends_nothing_until_a_read_works(page):
    page.wait_for_timeout(1500)
    make_flows(page, ('Mine', [A]))
    page.wait_for_timeout(1500)
    assert page.evaluate("window.__sets") == [], 'no account write before one read has worked'
    assert names(page) == ['Mine'], 'signed out, flows still work here'
    # signed in again: the next change, a while later, reads first, then sends (nothing newer on the account)
    page.evaluate("() => { sessionStorage.setItem('__net', 'ok'); const n = Date.now; Date.now = () => n() + 60000; }")
    page.evaluate(f"FR.flows.toggle(FR.flows.list()[0].id, '{A2}')")
    page.wait_for_function("() => window.__sets.some(s => s[0] === 'fr_flows')", timeout=5000)
    assert page.evaluate("window.__gets").count('fr_flows') >= 1
    assert page.evaluate("window.__cloud.fr_flows.flows.map(f => [f.name, f.favs])") == [['Mine', [A, A2]]]


def _synced_then_offline(p):
    seed(p, {'fr_flows': {'v': 1, 't': 5, 'flows': [{'id': 'mine', 'name': 'Mine', 'favs': [A], 'mord': None}]}, 'fr_fsel': 'mine', 'fr_flowt': '5'})
    stub_prefs(p, {'fr_flows': {'v': 1, 't': 1, 'flows': [{'id': 'mine', 'name': 'Mine', 'favs': [], 'mord': None}]}}, net='down')


@before(_synced_then_offline)
def test_failed_read_holds_change_until_a_read_works(page):
    page.wait_for_function("() => window.__gets.includes('fr_flows')")
    page.wait_for_timeout(300)
    page.evaluate(f"FR.flows.toggle('mine', '{A2}')")
    page.wait_for_timeout(1500)
    assert page.evaluate("window.__sets") == [], 'a failed read is not "the account is empty"'
    page.evaluate("sessionStorage.setItem('__net', 'ok')")
    reload(page)                                    # next launch: the read works, the account has nothing newer, the held change goes
    page.wait_for_function("() => window.__sets.some(s => s[0] === 'fr_flows')", timeout=5000)
    assert page.evaluate("window.__cloud.fr_flows.flows.map(f => f.favs)") == [[A, A2]]


@before(lambda p: (seed(p, {'fr_flows': {'v': 1, 't': 5, 'flows': [{'id': 'mine', 'name': 'Mine', 'favs': [A], 'mord': None}]}, 'fr_fsel': 'mine', 'fr_flowt': '5'}),
                   stub_prefs(p, {'fr_flows': {'v': 2, 't': 1, 'flows': [{'id': 'x', 'name': 'Later', 'favs': [B]}], 'more': 1}})))
def test_newer_account_record_is_left_alone(page):
    page.wait_for_function("() => window.__gets.includes('fr_flows')")
    page.wait_for_timeout(500)
    page.evaluate(f"FR.flows.toggle('mine', '{A2}')")
    page.wait_for_timeout(1500)
    assert page.evaluate(SENT) == [], 'a record from a newer version is not overwritten'
    assert page.evaluate("window.__cloud.fr_flows.v") == 2
    assert names(page) == ['Mine'], 'nor taken in'


WELL = "(s => { try { encodeURIComponent(s); return true; } catch (e) { return false; } })"


def test_names_cut_by_whole_characters(page):
    e = '\U0001F600'
    assert page.evaluate("n => FR.flows.create(n).name", 'x' * 23 + e) == 'x' * 23 + e, '24 characters, the emoji counts as one'
    assert page.evaluate("n => FR.flows.create(n).name", 'y' * 23 + e + e) == 'y' * 23 + e
    d = 'z' * 21 + e * 3
    f = page.evaluate("n => FR.flows.create(n)", d)
    assert f['name'] == d
    assert page.evaluate(f"FR.flows.duplicate('{f['id']}').name") == 'z' * 21 + e + ' 2'
    assert page.evaluate(f"FR.flows.list().every(f => {WELL}(f.name))")
    assert page.evaluate(f"JSON.parse(JSON.stringify(JSON.parse(localStorage.getItem('fr_flows')))).flows.every(f => {WELL}(f.name))")
    # the name field keeps the same 24
    page.evaluate("FR.flows.list().forEach(f => FR.flows.remove(f.id))")
    press_button(page)
    page.wait_for_timeout(200)
    page.focus('.fsheet input')
    page.keyboard.insert_text('w' * 23 + e)
    assert page.evaluate(f"{SHEET_IN}.value") == 'w' * 23 + e
    page.keyboard.insert_text('abc')
    v = page.evaluate(f"(() => {{ const v = {SHEET_IN}.value; return [Array.from(v).length, {WELL}(v)]; }})()")
    assert v == [24, True], v


def test_list_closes_on_resize_but_name_sheet_stays(page):
    make_flows(page, ('One', [A]))
    goto(page, PAGES[0])
    open_switcher(page)
    assert page.evaluate("FR.get('ui')") == 'quickmenu'
    vs = dict(page.viewport_size)
    page.set_viewport_size({'width': vs['height'], 'height': vs['width']}); page.wait_for_timeout(400)
    assert closed(page) and page.evaluate("FR.get('ui')") == 'none', 'turning the screen closes the list'
    page.set_viewport_size(vs); idle(page, 600)
    open_switcher(page); tap(page, row('New custom flow')); page.wait_for_timeout(400)
    assert page.evaluate("FR.get('ui')") == 'sheet'
    page.set_viewport_size({'width': vs['width'], 'height': vs['height'] - 300}); page.wait_for_timeout(400)   # (the on-screen keyboard)
    assert page.evaluate("FR.get('ui')") == 'sheet' and page.evaluate("!!document.querySelector('.fsheet:not(.closing)')"), 'the name sheet stays'


def test_list_closes_when_page_changes_from_script(page):
    make_flows(page, ('One', [B]))
    goto(page, PAGES[0])
    # back Home, then (inside the wait after a page change) start the flow and open the list before its page change runs
    got = page.evaluate("""async () => { location.hash = '#recruiting-home';
      while (FR.get('nav') === 'idle' && FR.snapshot().page !== 'Home') await new Promise(r => setTimeout(r, 10));
      await FR.whenIdle();
      const L = document.querySelector('.layer[data-fn="Main.dc.html"]'), ph = document.documentElement.classList.contains('pph');
      L.querySelector('[data-name="Group 6504 hotspot"]').click();
      const q = FR.get('nav'); (ph ? L.querySelector('.cf-dd') : L.querySelector('.pgflow .pgf-dd')).click();
      return [q, !!document.querySelector('.cfm:not(.out)')]; }""")
    assert got == ['queued', True], got
    idle(page, 1200)
    assert page.evaluate("FR.snapshot().page") == board_name(PAGES[1]), 'the flow\'s page came'
    assert closed(page) and page.evaluate("FR.get('ui')") == 'none', 'the list went with the old page'


if __name__ == '__main__':
    main()
