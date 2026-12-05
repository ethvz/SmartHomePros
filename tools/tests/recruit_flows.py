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


STUB = """([cloud, hold]) => {
  // stands in for nav/shpnav.js's account sync: an account kept in session storage (so it outlives a reload), with every
  // read and write of this page load recorded. With hold, reads wait for window.__cloudRelease().
  const keep = () => sessionStorage.setItem('__cloud', JSON.stringify(window.__cloud));
  window.__cloud = JSON.parse(sessionStorage.getItem('__cloud') || 'null') || cloud; keep(); window.__sets = []; window.__gets = [];
  let go; const gate = hold ? new Promise(r => { go = r; }) : Promise.resolve(); window.__cloudRelease = () => go && go();
  const stub = { _cfg: () => null, _tok: () => Promise.resolve(null), _req: () => Promise.resolve(null),
    get: k => { window.__gets.push(k); return gate.then(() => k in window.__cloud ? JSON.parse(JSON.stringify(window.__cloud[k])) : null); },
    set: (k, v) => { window.__sets.push([k, JSON.parse(JSON.stringify(v))]); window.__cloud[k] = JSON.parse(JSON.stringify(v)); keep(); return Promise.resolve(null); } };
  Object.defineProperty(window, 'SHPPrefs', { get: () => stub, set: () => {}, configurable: true });
}"""


def stub_prefs(page, cloud=None, hold=False):
    """Replace the account sync (SHPPrefs) with a stub serving `cloud` ({key: value}); call before open_app."""
    page.add_init_script(script=f"({STUB})({json.dumps([cloud or {}, hold])})")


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
    """Tap the flow button of the page on screen (Home: start the flow; a page in the flow: All Sections). Some layouts keep
    a page's button hidden until its last section, so it is clicked from script."""
    page.evaluate("() => { const b = [...document.querySelectorAll('.layer .pgflow')].pop(); b.click(); }")
    idle(page, 400)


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


if __name__ == '__main__':
    main()
