"""Smart Home Pros build.

  python3 tools/build.py            rebuild Fast Recruit from its source in this repo (recruit/src/index.src.html), then patch both apps

All three apps live in this repo: the Dashboard (index.html, connect/), Fast Pitch (pitch/, edited in place) and Fast Recruit
(recruit/: edit recruit/src/index.src.html, never recruit/index.html; this script writes recruit/index.html from it, keeps the
menu's section lists in step with the pages, versions recruit/sw.js and applies the Smart Home Pros patches below).

Patches (all idempotent, applied on every run):
  * both apps use the Smart Home Pros manifest and icon, so "Add to Home Screen" from anywhere installs the app
  * each app records itself as the last app used (the picker reopens it on launch)
  * a "Switch app" button in each app's menu goes back to the picker
  * the offline helpers only clear their own caches (they used to clear everything that wasn't theirs)
  * Fast Pitch's art-board edits live in fp_layout / fp_nav (Fast Recruit already uses layout / nav)
"""
import hashlib, json, os, re, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


# switching apps: the screen is black from the first frame until nav/shpnav.js assembles it (shp_asm, set by the side bar / SHP page)
SHPASM = '<script id="shpasm">/* switching apps: black from the first frame until nav/shpnav.js assembles the screen */try{var t=+sessionStorage.getItem(\'shp_asm\')||0;if(t&&Date.now()-t<6000&&!/[?&]embed=/.test(location.search)&&!(window.matchMedia&&matchMedia(\'(prefers-reduced-motion: reduce)\').matches))document.documentElement.classList.add(\'shpn-asm0\')}catch(e){}</script><style id="shpasms">html.shpn-asm0::before{content:"";position:fixed;top:0;right:0;bottom:0;left:var(--shpn-rx,0px);z-index:99989;background:#000;pointer-events:none}</style>'

# app switches: the old screen holds until this one is drawn, then blends across (nav/shpnav.js leave)
SHPVT = '<style id="shpvt">@view-transition{navigation:auto}::view-transition-group(root){animation-duration:.24s;animation-timing-function:ease-out}</style><script id="shpvtj">/* app switches (Ethan, Dec 13 2026: "the whole app stutters"): the old screen stays on until this one is drawn, then blends across (cross-document view transitions, Safari 18.2+) */try{addEventListener(\'pagereveal\',function(e){if(e.viewTransition){var h=document.documentElement;h.classList.add(\'shpn-vt\')}})}catch(e){}</script>'

# switching apps: the minimized Door counter from the first frame (nav/shpnav.js pillCache / pillMake)
SHPDP = '<script id="shpdp">/* switching apps: the Door counter dim backdrop (full counter open) and the minimized counter (tile or edge tab) from the first frame, a copy of the last page\'s (sessionStorage shpc_dpillc), so it stays put through the blend; nav/shpnav.js swaps in the live one */try{(function(){if(window.top!==window||/[?&](embed|peek)\\b/.test(location.search))return;var t=+sessionStorage.getItem(\'shpn_dcopen\')||0;if(t&&Date.now()-t<6e3){var m=document.createElement(\'div\');m.className=\'shpn-dcdim\';document.documentElement.appendChild(m)}var o=JSON.parse(localStorage.getItem(\'shpc_dpill\')||\'null\'),c=JSON.parse(sessionStorage.getItem(\'shpc_dpillc\')||\'null\');if(!o||!o.on||!c||c.w!==innerWidth||c.h!==innerHeight||Date.now()-c.t>6e4)return;var d=document.createElement(\'div\');d.className=c.c+\' shpn-dpre\';d.setAttribute(\'aria-hidden\',\'true\');d.style.cssText=c.s;d.innerHTML=c.x;document.documentElement.appendChild(d)})()}catch(e){}</script>'

# sign-in gate, first thing in <head>: signed out or removed people go back to the SHP page before anything shows
def gate(s, root='../'):
    s = re.sub(r'<script id="shpgate">.*?</script>', '', s, flags=re.S)
    s = re.sub(r'<script id="shprail">.*?</script>', '', s, flags=re.S)
    s = re.sub(r'<script id="shpasm">.*?</script><style id="shpasms">.*?</style>', '', s, flags=re.S)
    s = re.sub(r'<style id="shpvt">.*?</style><script id="shpvtj">.*?</script>', '', s, flags=re.S)
    s = re.sub(r'<script id="shpdp">.*?</script>', '', s, flags=re.S)
    m = re.search(r'<head>(<meta charset=[^>]*>)?', s); assert m, 'patch target missing: gate'
    g = ('<script id="shpgate">/* Smart Home Pros: signed out or removed, back to the SHP page (sign in). Apps turned off: nav/shpnav.js */'
         "try{var g=JSON.parse(localStorage.getItem('shp_gate')||'null');if(!g||!g.u||g.off){document.documentElement.style.visibility='hidden';location.replace('" + root + "index.html?pick')}}catch(e){}</script>")
    g += '<script id="shprail">/* iPad / iPhone Duo: the side bar from the first frame (a copy of the last one, laid out as it was at this width; nav/shpnav.js swaps in the live bar) */try{(function(){var h=document.documentElement,p=location.pathname,a=/\\/pitch\\//.test(p)?\'pitch\':/\\/recruit\\//.test(p)?\'recruit\':\'\';var u=/iPhone/.test(navigator.userAgent);if(!a||Math.min(innerWidth,innerHeight)<600||(!u&&Math.min(screen.width,screen.height)<600))return;if(u){var i=document.createElement(\'i\');i.style.cssText=\'position:fixed;visibility:hidden;width:env(safe-area-inset-right,0px);height:env(safe-area-inset-top,0px)\';h.appendChild(i);var ir=i.offsetWidth,it=i.offsetHeight;i.remove();h.classList.add(\'shp-duo\',\'shp-duo-in\',innerHeight>innerWidth?\'shp-duo-up\':ir>=40?\'shp-strip\':\'shp-duo-side\');h.style.setProperty(\'--duo-ht\',(it?it+2:12)+\'px\')}var bk=0;try{var s=sessionStorage,t=JSON.parse(s.getItem(\'shpn_trail\')||\'[]\'),L=JSON.parse(s.getItem(\'shpn_last\')||\'null\');bk=(t&&t.length)||(!s.getItem(\'shpn_viaback\')&&L&&L.u&&L.a!==a&&Date.now()-(L.t||0)<12e4)}catch(e){}h.classList.add(\'shpn-\'+a,\'shpn-hasrail\');if(!bk)h.classList.add(\'shpn-noback\');if(!u&&!navigator.maxTouchPoints&&innerWidth>=1000&&matchMedia(\'(hover: hover) and (pointer: fine)\').matches){/* a computer: the bar with words (connect/desk/desk.js) */var mn=localStorage.getItem(\'shpc_deskmin\')===\'1\',w=(mn?72:innerWidth>=1680?264:232)+\'px\';h.classList.add(\'shpn-railon\',\'shpn-desk\');if(mn)h.classList.add(\'shpn-deskmin\');h.style.setProperty(\'--shpn-rw\',w);h.style.setProperty(\'--shpn-rx\',w);var dc=localStorage.getItem(\'shpc_deskc\');if(dc){var n=document.createElement(\'nav\');n.className=\'shpd shpd-pre\'+(bk?\'\':\' noback\');n.setAttribute(\'aria-hidden\',\'true\');n.innerHTML=dc;var q=n.querySelector(\'[data-k="\'+a+\'"]\');if(q)q.classList.add(\'shpd-on\');h.appendChild(n);var md=n.querySelector(\'.shpd-mid\'),sy=0,k=0,fx=function(){if(!md||!n.parentNode)return;if(getComputedStyle(n).position!==\'fixed\'){if(++k<60)requestAnimationFrame(fx);return}try{sy=+sessionStorage.getItem(\'shpc_desksc\')||0}catch(e){}md.scrollTop=sy;md.classList.toggle(\'up\',md.scrollTop>1);md.classList.toggle(\'dn\',md.scrollTop<md.scrollHeight-md.clientHeight-1)};requestAnimationFrame(fx)}return}var z=null;try{var m=JSON.parse(localStorage.getItem(\'shpc_railz\')||\'{}\')||{},bd=121;for(var k in m){var dd=Math.abs(k-innerWidth);if(dd<bd){bd=dd;z=m[k]}}}catch(e){}var lm=z?!!z.l:u&&innerWidth>innerHeight;if(lm)h.classList.add(\'shpn-rlist\');try{var rh=(JSON.parse(localStorage.getItem(\'shpc_railh\')||\'{}\')||{})[innerWidth];if(rh&&Math.abs(rh-innerHeight)<=64)h.style.setProperty(\'--shpn-rh\',rh+\'px\')}catch(e){}if(z){if(z.rz)h.style.setProperty(\'--shpn-rz\',z.rz);if(z.dz)h.style.setProperty(\'--shpn-dz\',z.dz);if(z.sh)h.style.setProperty(\'--shpn-rsh\',z.sh)}if(!u&&localStorage.getItem(\'shpc_rail\')!==\'off\'){h.classList.add(\'shpn-railon\');h.style.setProperty(\'--shpn-rx\',u?\'84px\':\'76px\')}var c=localStorage.getItem(\'shpc_railc\');if(!c)return;var d=document.createElement(\'div\');d.innerHTML=c;[].forEach.call(d.querySelectorAll(\'.shpn-ron\'),function(x){x.classList.remove(\'shpn-ron\')});var o=d.querySelector(\'[data-ra="\'+a+\'"]\');if(o)o.classList.add(\'shpn-ron\');while(d.firstChild){var e=d.firstChild;if(e.nodeType===1)e.classList.add(\'shpn-pre\');h.appendChild(e)}h.classList.add(\'shpn-rpre\');if(lm){var n=0,f=function(){var sc=h.querySelector(\'.shpn-pre .shpn-rscr\');if(!sc)return;var cs=getComputedStyle(sc);if(cs.display!==\'flex\'){if(++n<60)requestAnimationFrame(f);return}if(z&&z.sh)sc.style.height=z.sh;var q=sc.querySelector(\'.shpn-ron\');if(q)sc.scrollTop=Math.max(0,q.offsetTop-(sc.clientHeight-q.offsetHeight)/2)};requestAnimationFrame(f)}})()}catch(e){}</script>'
    g += SHPASM + SHPVT + SHPDP
    return s[:m.end()] + g + s[m.end():]

def sub(s, old, new, label, count=1):
    if new in s:
        return s
    assert old in s, 'patch target missing: ' + label
    return s.replace(old, new, count)


TITLE = '<meta name="apple-mobile-web-app-title" content="Smart Home Pros">'


DOCK = '<script src="../dock.js?v=8" defer></script>\n'   # the shared editor dock (Edit layout + Screens)
# the shared navigation (nav/: corner logo + hamburger, menu with the app selector), versioned by content so the
# Fast Recruit offline helper (cache-first for scripts) picks up every change
NAV_FILES = ('nav/shpnav.css', 'nav/shpnav.js', 'connect/desk/desk.js', 'connect/desk/pages.json', 'connect/desk/tools.js', 'connect/desk/tools.css')
NAV_RE = r'(?:<script src="\.\./nav/ver\.js[^"]*" defer></script>\n)?<link rel="stylesheet" href="\.\./nav/shpnav\.css[^"]*">\n<script src="\.\./nav/shpnav\.js[^"]*" defer></script>\n'


def nav_ver():   # same version as tools/navstamp.py
    h = hashlib.sha1()
    for f in NAV_FILES:
        h.update(open(os.path.join(ROOT, f), 'rb').read())
    return h.hexdigest()[:8]


def head_hook(app):
    return ("<script>window.SHPC = { app: '%s', picker: '../index.html?pick' }; try { localStorage.setItem('shpc_last', '%s'); } catch (e) {}\n"
            "document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-shpc-switch]')) { e.preventDefault(); e.stopPropagation(); location.href = window.SHPC.picker; } }, true);</script>\n" % (app, app))


GRID = ('<svg class="ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
        '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg>')


def patch_recruit():
    # the Smart Home Pros icon (tools/shp-icon-master.png) replaces Fast Recruit's own
    for f in ('icon.png', 'apple-touch-icon.png'):
        shutil.copy2(os.path.join(ROOT, 'icon-512.png' if f == 'icon.png' else 'apple-touch-icon.png'), os.path.join(ROOT, 'recruit', f))
    p = os.path.join(ROOT, 'recruit/index.html'); s = open(p, encoding='utf-8').read()
    s = sub(s, '<link rel="manifest" href="manifest.webmanifest">', '<link rel="manifest" href="../manifest.webmanifest">', 'fr manifest')
    s = sub(s, '<link rel="apple-touch-icon" href="apple-touch-icon.png">', '<link rel="apple-touch-icon" href="../apple-touch-icon.png">', 'fr touch icon')
    s = sub(s, '<meta name="apple-mobile-web-app-title" content="Vivint Recruiting">', '<meta name="apple-mobile-web-app-title" content="Smart Home Pros">', 'fr title')
    if 'window.SHPC = {' not in s:
        s = s.replace(TITLE, TITLE + '\n' + head_hook('recruit'), 1)
    if 'dock.js' not in s:
        s = s.replace(TITLE, TITLE + '\n' + DOCK, 1)
    if 'id="appLock"' not in s:   # app, not a website (shared with the other apps)
        s = s.replace(TITLE, TITLE + '\n' + open(os.path.join(ROOT, 'tools/applock.html')).read(), 1)
    # menu: a full-width "Switch app" row above the menu's bottom buttons
    btn = ("'<div class=\"dw-foot\">' + (window.SHPC ? '<button type=\"button\" class=\"dw-u dw-app\" data-shpc-switch title=\"Switch app\" aria-label=\"Switch app\">"
           + GRID.replace('class="ic" width="20" height="20" ', '') + "<span>Switch app</span></button>' : '') + '<button type=\"button\" class=\"dw-u dw-social\"")
    s = sub(s, "'<div class=\"dw-foot\"><button type=\"button\" class=\"dw-u dw-social\"", btn, 'fr menu foot')
    if '.dw-foot .dw-dl {' not in s:   # offline download lives in SHP page → Settings now
        s = s.replace('</style>', '  .dw-foot .dw-dl { display: none !important; } .dw-foot { grid-template-columns: repeat(3, minmax(0, 1fr)); }   /* Smart Home Pros: download is in Connect Settings */\n</style>', 1)
    if '.dw-foot .dw-app' not in s:
        s = s.replace('</style>', '  .dw-foot .dw-app { grid-column: 1 / -1; } .dw.short .dw-foot .dw-app span { display: inline; }   /* Smart Home Pros */\n'
                   '  .dw:not(.short) .dw-foot .dw-vid, .dw:not(.short) .dw-foot:has(.dw-vid) .dw-app { grid-column: auto; } .dw.short .dw-foot { grid-template-columns: repeat(4, minmax(0, 1fr)); }   /* Video Library beside Switch app */\n</style>', 1)
    open(p, 'w', encoding='utf-8').write(gate(s))
    p = os.path.join(ROOT, 'recruit/social.html'); t = gate(open(p, encoding='utf-8').read()); open(p, 'w', encoding='utf-8').write(t)
    p = os.path.join(ROOT, 'recruit/sw.js'); s = open(p).read()
    s = sub(s, 'ks.filter(k => k !== V && k !== MC && k !== META)', "ks.filter(k => k.startsWith('fast-recruit-') && k !== V)", 'fr sw caches')
    if 'const carry = ' not in s:
        s = sub(s, "self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).then(() => self.skipWaiting())));",
                "// an update first carries over every saved file whose fingerprint did not change (__hs, kept with each copy), then fetches the rest\n"
                "const carry = async () => { const c = await caches.open(V), got = {};\n"
                "  for (const k of await caches.keys()) { if (k === V || !k.startsWith('fast-recruit-')) continue;\n"
                "    const o = await caches.open(k), m = await o.match('__hs'); if (!m) continue; let oh = {}; try { oh = await m.json(); } catch (err) {}\n"
                "    for (const f of PRE) if (!got[f] && HS[f] && oh[f] === HS[f]) { const r = await o.match(f, { ignoreSearch: true }); if (r) { await c.put(f, r); got[f] = 1; } } }\n"
                "  await c.put('__hs', new Response(JSON.stringify(HS)));\n"
                "  return c.addAll(CORE.filter(f => !got[f])); };\n"
                "self.addEventListener('install', e => e.waitUntil(carry().then(() => self.skipWaiting())));", 'fr sw carry')

    if "u.pathname.includes('/nav/')" not in s:
        s = sub(s, "if (e.request.mode === 'navigate' || /(\\/|\\.html|\\.json|\\.webmanifest)$/.test(u.pathname)) {",
                "if (e.request.mode === 'navigate' || /(\\/|\\.html|\\.json|\\.webmanifest)$/.test(u.pathname) || u.pathname.includes('/nav/')) {", 'fr sw nav fresh')
    # scripts and styles fresh too (only pictures and fonts saved-copy-first): an update shows without closing the app
    if "|\\.webmanifest|\\.js|\\.css)$" not in s:
        s = sub(s, "/(\\/|\\.html|\\.json|\\.webmanifest)$/.test(u.pathname) || u.pathname.includes('/nav/')",
                "/(\\/|\\.html|\\.json|\\.webmanifest|\\.js|\\.css)$/.test(u.pathname) || u.pathname.includes('/nav/')", 'fr sw code fresh')
    open(p, 'w').write(s)
    recruit_nav()


def recruit_nav():
    """Fast Recruit's built page loads the shared navigation by version, and the app version (nav/ver.js, the menu's small number);
    the offline helper keeps both. nav/ver.js has no fingerprint (HS): the helper fetches /nav/ fresh and saves what it got, like the
    page, so the number always matches the page that is running, and a new number never makes the helper fetch everything again."""
    nv = nav_ver()
    p = os.path.join(ROOT, 'recruit/index.html'); s = open(p, encoding='utf-8').read()
    s = re.sub(NAV_RE, '', s)
    assert '</head>' in s, 'patch target missing: fr nav include'
    s = s.replace('</head>', '<script src="../nav/ver.js" defer></script>\n<link rel="stylesheet" href="../nav/shpnav.css?v=%s">\n<script src="../nav/shpnav.js?v=%s" defer></script>\n</head>' % (nv, nv), 1)
    open(p, 'w', encoding='utf-8').write(s)
    p = os.path.join(ROOT, 'recruit/sw.js'); s = open(p).read()
    # the offline helper also keeps the shared navigation; its cache name follows the nav version so a nav change refreshes it
    m = re.search(r"const V = '(fast-recruit-[0-9a-f]+)(?:-n[0-9a-f]+)?', PRE = \[(?:\"\.\./nav/shpnav\.css\", \"\.\./nav/shpnav\.js\", )?(?:\"\.\./nav/ver\.js\", )?", s)
    assert m, 'patch target missing: fr sw nav'
    s = s[:m.start()] + "const V = '%s-n%s', PRE = [\"../nav/shpnav.css\", \"../nav/shpnav.js\", \"../nav/ver.js\", " % (m.group(1), nv) + s[m.end():]
    # each saved file's content fingerprint (HS): an update keeps every saved picture that did not change instead of fetching them all
    # again (the cache name changes with every build and every nav change, and the old cache used to be thrown away whole)
    pre = json.loads(re.search(r"PRE = (\[.*?\])", s).group(1)); hs = {}
    for f in pre:
        if f == '../nav/ver.js': continue
        q = os.path.normpath(os.path.join(ROOT, 'recruit', f))
        if os.path.isfile(q): hs[f] = hashlib.sha1(open(q, 'rb').read()).hexdigest()[:10]
    hl = 'const HS = %s;' % json.dumps(hs, separators=(',', ':'))
    if re.search(r'^const HS = .*;$', s, re.M): s = re.sub(r'^const HS = .*;$', lambda m: hl, s, count=1, flags=re.M)
    else: i = s.index('\n', s.index("const V = '")) + 1; s = s[:i] + hl + '\n' + s[i:]
    open(p, 'w').write(s)


def patch_pitch():
    p = os.path.join(ROOT, 'pitch/index.html'); s = open(p, encoding='utf-8').read()
    s = sub(s, '<link rel="manifest" href="manifest.webmanifest">', '<link rel="manifest" href="../manifest.webmanifest">', 'fp manifest')
    s = sub(s, '<link rel="apple-touch-icon" href="assets/icon-180.png">', '<link rel="apple-touch-icon" href="../apple-touch-icon.png">', 'fp touch icon')
    s = sub(s, '<meta name="apple-mobile-web-app-title" content="Fast Pitch 2027">', '<meta name="apple-mobile-web-app-title" content="Smart Home Pros">', 'fp title')
    if 'window.SHPC = {' not in s:
        s = s.replace(TITLE, TITLE + '\n' + head_hook('pitch'), 1)
    if 'dock.js' not in s:
        s = s.replace(TITLE, TITLE + '\n' + DOCK, 1)
    s = sub(s, "col=db.collection('layout');", "col=db.collection('fp_layout');", 'fp layout db')
    s = s.replace("db.collection('nav')", "db.collection('fp_nav')")
    s = sub(s, '<i id="dlBar"></i></button>', '<i id="dlBar"></i></button><button class="m2-dl m2-app" data-shpc-switch>' + GRID + '<span>Switch app</span></button>', 'fp menu foot')
    s = sub(s, '#drawer .m2-dl.done{', '#drawer .m2-f .m2-dl{margin-right:0}#drawer .m2-f .m2-app{margin-right:auto}#drawer .m2-app .ic{color:#fff}/* Smart Home Pros */\n#drawer .m2-dl.done{', 'fp menu css')
    open(p, 'w', encoding='utf-8').write(s)
    p = os.path.join(ROOT, 'pitch/sw.js'); s = open(p).read()
    s = sub(s, 'if (k !== CACHE) await caches.delete(k);', "if (k !== CACHE && k.startsWith('fp-')) await caches.delete(k);", 'fp sw caches')
    open(p, 'w').write(s)


def build_recruit():
    """recruit/src/index.src.html -> recruit/index.html (+ proto.json section lists, sw.js version), run inside recruit/."""
    subprocess.run([sys.executable, 'src/rebuild_index.py'], cwd=os.path.join(ROOT, 'recruit'), check=True)


if __name__ == '__main__':
    build_recruit()
    import desk_pages; desk_pages.write()   # the desktop side bar's page lists follow Fast Recruit's sections
    patch_recruit(); patch_pitch()
    import navstamp; navstamp.stamp()   # the SHP page + Fast Pitch load the shared nav by content version
    print("Smart Home Pros built")
