#!/usr/bin/env python3
"""Check a built Pulse kit (tools/pulse_kit.py --check runs this).

Serves <kit>/app on a free local port and opens it in WebKit at iPad landscape, iPad portrait and iPhone:
  1. demo mode (no shp-backend.js, ?art): reports 404s and script errors, saves <kit>/reference/<size>.png
  2. host mode: a stand-in SHPBackend (sso, in-memory) injected before the page: the page must use it, never Supabase,
     and Account settings must show no Email, Password or Sign out.
Exit code 1 if anything failed.
"""
import functools, http.server, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright
import silent   # (no sound)

KIT = os.path.abspath(sys.argv[1])
APP, REF = os.path.join(KIT, 'app'), os.path.join(KIT, 'reference')
SIZES = [('ipad-landscape', 1180, 820), ('ipad-portrait', 820, 1180), ('iphone', 390, 844)]

STUB = r"""
(function () {
  var me = { id: 'u-owner', email: 'owner@example.com', name: 'Test Owner', phone: '', badge: 'T1', division: 'corporate', role: 'owner', promoted: false,
    apps: { pitch: true, recruit: true, pulse: true, book: true }, disabled: false, watch: [], avatar: '', created_at: new Date().toISOString(), last_seen: null };
  var ok = function (v) { return function () { window.__shpCalls = (window.__shpCalls || 0) + 1; return Promise.resolve(typeof v === 'function' ? v.apply(null, arguments) : v); }; };
  window.SHPBackend = { sso: true, restore: ok(me), rows: ok([me]), update: ok(function (id, p) { Object.assign(me, p); return me; }), signOut: ok(null),
    anns: ok([]), post: ok({}), annEdit: ok({}), annDel: ok(null), upload: ok('data:,'), cals: ok([]), calPost: ok({}), calDel: ok(null),
    socs: ok([]), socPost: ok({}), socDel: ok(null), socLay: ok({}), socLaySave: ok(null), socShare: ok(null), socStats: ok([]),
    events: ok(null), usageRows: ok([]), insights: ok({ users: [], apps: [], secs: [], flow: [], taps: [], devs: [], hours: [], daily: [], errs: [], sess: 0, today: '' }),
    track: ok(null), prefGet: ok(null), prefSet: ok(null), feedback: ok(null),
    fmList: ok({ posts: [], votes: [] }), fmThread: ok({ post: null, comments: [], votes: [] }), fmPost: ok({}), fmComment: ok({}), fmVote: ok(null), fmDel: ok(null),
    fmReport: ok(null), fmReports: ok([]), fmReportSet: ok(null), fmVoters: ok([]), fmActivity: ok([]), fmUser: ok({ posts: [], comments: [] }) };
  ['signUp', 'signIn', 'verify', 'resend', 'reset', 'newPassword', 'checkPw', 'setEmail', 'setPassword'].forEach(function (k) { window.SHPBackend[k] = function () { return Promise.reject(new Error('n/a')); }; });
})();
"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    h = functools.partial(Quiet, directory=APP)
    s = socketserver.ThreadingTCPServer(('127.0.0.1', 0), h)
    s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, 'http://127.0.0.1:%d/' % s.server_address[1]


def main():
    os.makedirs(REF, exist_ok=True)
    srv, base = serve()
    fails = []
    with sync_playwright() as p:
        br = p.webkit.launch()
        for name, w, h in SIZES:
            for mode in ('demo', 'host'):
                ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if w < 600 else 1,
                                     is_mobile=w < 600, has_touch=True)
                if mode == 'host':
                    ctx.add_init_script(STUB)
                pg = ctx.new_page()
                bad, errs, sb = [], [], []
                pg.on('response', lambda r: bad.append('%d %s' % (r.status, r.url.replace(base, ''))) if r.status >= 400 and r.url.startswith(base) and 'shp-backend.js' not in r.url else None)
                pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
                pg.on('request', lambda r: sb.append(r.url) if 'supabase' in r.url else None)
                pg.goto(base + 'index.html?pick' + ('&art' if mode == 'demo' else ''), wait_until='load')
                pg.wait_for_timeout(3500)
                tag = '%s/%s' % (name, mode)
                font = pg.evaluate("document.fonts.check('16px \"Vivint Sans\"') && [...document.fonts].some(f => f.family.replace(/\"/g,'') === 'Vivint Sans' && f.status === 'loaded')")
                if not font: fails.append(tag + ': Vivint Sans not loaded')
                for b in sorted(set(bad)): fails.append(tag + ': ' + b)
                for e in errs: fails.append(tag + ': script error: ' + e)
                for u in sorted(set(sb)): fails.append(tag + ': called Supabase: ' + u)
                if mode == 'demo':
                    pg.screenshot(path=os.path.join(REF, name + '.png'))
                else:
                    st = pg.evaluate("({ sso: !!(window.SHPData && SHPData.sso), me: !!(window.SHPData && SHPData.me()), calls: window.__shpCalls || 0 })")
                    if not (st['sso'] and st['me'] and st['calls']): fails.append(tag + ': page did not use SHPBackend: %r' % st)
                    # Account settings: no Email / Password rows, no Sign out
                    acct = pg.evaluate("""() => new Promise(res => { try {
                        const b = document.querySelector('.pz-who') || document.querySelector('[data-pm=acct]');
                        const out = !!document.querySelector('[data-pm=out]');
                        if (b) b.click();
                        setTimeout(() => res({ opened: !!document.querySelector('.pz-acct'), email: !!document.querySelector('.pz-acct [data-r=email]'),
                          pw: !!document.querySelector('.pz-acct [data-r=pw]'), out }), 900); } catch (e) { res({ err: String(e) }); } })""")
                    if acct.get('email') or acct.get('pw') or acct.get('out'): fails.append(tag + ': Account settings still shows email/password/sign out: %r' % acct)
                    print('  %-22s host: sso=%s calls=%d account=%r' % (name, st['sso'], st['calls'], acct))
                print('  %-22s %s: %d failed requests, %d script errors, font %s' % (name, mode, len(set(bad)), len(errs), 'ok' if font else 'MISSING'))
                ctx.close()
        br.close()
    srv.shutdown()
    print('reference screenshots: ' + REF)
    if fails:
        print('FAIL\n  ' + '\n  '.join(fails))
        return 1
    print('all clear')
    return 0


if __name__ == '__main__':
    sys.exit(main())
