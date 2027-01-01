/* The desktop side bar (Ethan, Dec 28 2026: "better optimized for desktop"), only with a mouse in a wide window (html.shpn-desk,
   nav/shpnav.js deskOn): words instead of icons alone, each app's pages, pinned Tools, the pages you were on last, a small picture of a
   page when the mouse rests on its name, and Command K to jump anywhere. nav/shpnav.js loads it and does the actual opening (SHPNav.desk),
   so a button here always does what the iPad bar's button does. Styles: the end of nav/shpnav.css. The page lists and pictures come from
   connect/desk/pages.json (tools/desk_pages.py, every build) and pv_*.webp (tools/desk_previews.py). */
(function () {
  var N = window.SHPNav, K = N && N.desk; if (!K || window.SHPDesk) return;
  var H = document.documentElement, V = ((document.currentScript || {}).src || '').match(/\?v=\w+/); V = V ? V[0] : '';
  var MAC = /Mac/.test(navigator.platform), CMD = MAC ? '\u2318' : 'Ctrl ';
  var get = function (k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  var put = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var gate = function () { return K.gate() || {}; }, uid = function () { return gate().u || ''; };
  var IC = {
    ch: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    all: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/></svg>',
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l-.8 6 3.3 3.2H6.5L9.800 10z"/><path d="M12 13.500V20"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    adm: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.500l7 2.600v5.400c0 4.300-2.900 7.500-7 9-4.100-1.500-7-4.700-7-9V6.100z"/><path d="M9.200 12l2 2 3.700-3.900"/></svg>'
  };

  /* ---------- what there is ---------- */
  var PG = { pitch: [], recruit: [], pv: {} };
  /* Tools: k = the switch it follows (nav/shpnav.js toolOff), go = where it leads */
  var TOOLS = [
    { k: 'cal', n: 'Calendar', ic: K.ic.cal, emb: 'cal', x: 'Trainings, competitions and blitzes' },
    { k: 'calls', n: 'Contacts', ic: K.ic.con, emb: 'calls', x: 'Who to call' },
    { k: 'forum', n: 'Forum', ic: K.ic.forum, emb: 'forum', x: 'Questions and tips' },
    { k: 'doors', n: 'Counter', ic: K.ic.doors, emb: 'doors', x: 'Doors knocked and installs' },
    { k: 'ann', n: 'Notifications', ic: K.ic.ann, emb: 'ann', x: 'Announcements and what\u2019s new' },
    { k: 'res', n: 'Resources', ic: K.sec.res, go: 'shp:res', x: 'Apps, links and files' },
    { k: 'vid', n: 'Video library', ic: K.sec.vid, go: 'shp:videos', x: 'Every video in one place' },
    { k: 'soc', n: 'Shareable content', ic: K.sec.soc, emb: 'social', x: 'Posts to share' },
    { k: 'admin', n: 'Admin', ic: IC.adm, go: 'shp:admin', x: 'People and permissions' }
  ];
  /* (Admin is for managers and up, as in the Settings menu; anything switched off for this person is not there at all) */
  var APPX = { pitch: 'Win the door, build the package', recruit: 'Show them the opportunity', pulse: 'Your numbers and leaderboard', book: 'Every training video' };
  function toolOk(t) { if (t.k === 'admin') { var r = gate().role; return !!r && r !== 'rep'; } if (t.k === 'ann') return K.can('ann'); return !K.off(t.k); }
  function tools() { return TOOLS.filter(toolOk); }
  function tool(k) { return TOOLS.filter(function (t) { return t.k === k; })[0]; }
  function pins() { var p = get('shpc_deskpin', null); return Array.isArray(p) ? p : ['cal', 'calls', 'forum', 'doors']; }
  function pin(k, on) { var p = pins().filter(function (x) { return x !== k; }); if (on) p.push(k); put('shpc_deskpin', p); draw(); }
  function mains() { return (K.nodash ? [] : ['home']).concat(K.order().filter(function (k) { return !K.off(k); })); }
  function mainInfo(k) { return k === 'home' ? { n: 'Dashboard', ic: K.ic.dash } : (function (a) { return { n: a.full, ic: a.ic, ext: a.ext }; })(K.info(k)); }
  function pkey(app, id) { return ((app === 'pitch' ? 'fp_' : 'fr_') + String(id).toLowerCase().replace(/[^a-z0-9]+/g, '_')).slice(0, 24); }
  /* the same answers Fast Pitch, Fast Recruit and SHPData.goOff give (Admin > Permissions) */
  function pageOk(app, p) {
    if (K.off(app)) return false; var g = gate(), A = g.apps || {};
    if (app === 'pitch') return p.s === '3d' ? K.can('fp3d') : p.s === 'birdseye' ? K.can('fpbe') : K.can(pkey('pitch', p.s));
    if (p.s === 'override-calculator') return typeof A.rcalc === 'boolean' ? A.rcalc : g.div === 'evolution' || g.role === 'admin' || g.role === 'owner';
    var o = A[pkey('recruit', p.id || p.s)]; if (o === false) return false;
    if (p.ph && o !== true) return 'frsoon' in A ? A.frsoon !== false : g.role === 'admin' || g.role === 'owner';
    return true;
  }
  function pages(app) { return (PG[app] || []).filter(function (p) { return pageOk(app, p); }); }
  function page(app, s) { return pages(app).filter(function (p) { return p.s === s; })[0]; }
  function goOk(go) { var m = /^(pitch|recruit|shp):([\w-]+)/.exec(go || ''); if (!m) return false;
    if (m[1] === 'shp') { var t = m[2] === 'social' ? 'soc' : m[2] === 'videos' ? 'vid' : m[2]; var q = tool(t); return !q || toolOk(q); }
    var p = (PG[m[1]] || []).filter(function (x) { return x.s === m[2]; })[0]; return pageOk(m[1], p || { s: m[2] }); }

  /* ---------- where you are ---------- */
  function here() {
    var t = { con: 'calls', cal: 'cal', forum: 'forum', doors: 'doors' }[K.cur()] || K.embKey(), s = '';
    if (!t && K.app === 'home' && K.homeNow() === 'ann') t = 'ann';
    if (K.app === 'pitch') { try { s = String(window.fpHere() || '').split('/')[0]; } catch (e) {} if (s === 'shp2') s = 'hub'; if (s === 'home') s = ''; }
    if (K.app === 'recruit') { try { s = decodeURIComponent(location.hash.slice(1)); } catch (e) {} if (s === 'recruiting-home') s = ''; }
    return { app: K.app, page: s && page(K.app, s) ? s : '', tool: t && tool(t) ? t : t === 'social' ? 'soc' : '' };
  }

  /* ---------- opening ---------- */
  function openGo(go) {
    var m = /^(pitch|recruit|shp):(.+)$/.exec(go); if (!m) return; hidePv(true);
    if (m[1] === 'pitch') return K.link('pitch/index.html#go=' + m[2], 'pitch');
    if (m[1] === 'recruit' && K.app !== 'recruit') try { sessionStorage.removeItem('fr_pos'); } catch (e) {}   /* (or it opens where you last were on that page instead of this section) */
    if (m[1] === 'recruit') return K.link('recruit/index.html#' + m[2], 'recruit');
    if (K.app === 'home') { K.close(); if (window.shpcGo) shpcGo(go); return; }
    var e = { cal: 'cal', calls: 'calls', forum: 'forum', doors: 'doors', ann: 'ann', wn: 'ann', social: 'social', account: 'account', settings: 'appset' }[m[2]];
    if (e) { K.close(); K.emb(e); } else K.link('index.html?pick#shp=' + m[2], 'home');
  }
  function openTool(k) { var t = tool(k); if (!t || !toolOk(t)) return; hidePv(true); closeAll();
    if (t.go) return openGo(t.go);
    if (k === 'soc') return N.social();
    if (k === 'ann') { if (K.app === 'home') K.homePg('ann'); else { K.close(); K.emb('ann'); } return; }
    K.go(k === 'calls' ? 'con' : k); }
  function openMain(k) { hidePv(true); closeAll(); if (k !== K.app) K.embClose(); K.go(k); }
  function act(b) {
    if (b.dataset.k) return openMain(b.dataset.k);
    if (b.dataset.t) return openTool(b.dataset.t);
    if (b.dataset.go) { closeAll(); return openGo(b.dataset.go); }
  }

  /* ---------- the bar ---------- */
  var bar = null, last = '', built = false;
  function key(n) { return '<kbd>' + n + '</kbd>'; }
  function row(attr, ic, n, cls, tail) { return '<button type="button" class="shpd-i' + (cls ? ' ' + cls : '') + '" ' + attr + ' aria-label="' + esc(n) + '"><i>' + ic + '</i><span>' + esc(n) + '</span>' + (tail || '') + '</button>'; }
  function me() { var m = get('shpc_me', {}) || {}, ph = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(m.av || ''), n = String(m.n || '').trim();
    var ini = n.split(/\s+/).map(function (w) { return w[0] || ''; }).slice(0, 2).join('').toUpperCase();
    return '<button type="button" class="shpd-i shpd-me" data-a="me" aria-label="Settings' + (n ? ' for ' + esc(n) : '') + '"><i>' + (ph ? '<img src="' + m.av + '" alt="" draggable="false" decoding="sync">' : '<b>' + esc(ini || '\u2022') + '</b>') + '</i><span>' + esc(n || 'Settings') + '<small>Settings</small></span></button>'; }
  function recents() { var r = get('shpc_deskrec', {}); return r && r.u === uid() && Array.isArray(r.l) ? r.l : []; }
  function recRows() { return recents().map(function (g) { var m = /^(pitch|recruit|tool):(.+)$/.exec(g); if (!m) return null;
      if (m[1] === 'tool') { var t = tool(m[2]); return t && toolOk(t) && pins().indexOf(t.k) < 0 ? { a: 'data-t="' + t.k + '"', ic: t.ic, n: t.n } : null; }
      var p = page(m[1], m[2]); return p ? { a: 'data-go="' + g + '"', ic: mainInfo(m[1]).ic, n: p.n } : null; }).filter(Boolean); }
  function html() {
    var h = '<div class="shpd-top"><button type="button" class="shpd-b" data-a="tg" aria-label="' + (K.min() ? 'Open the side bar' : 'Close the side bar to icons') + '">' + K.ic.side + '</button>'
      + '<button type="button" class="shpd-b shpd-bk" data-a="back" aria-label="Back">' + K.ic.back + '</button></div>';
    h += '<div class="shpd-hd">' + row('data-a="find"', K.sec.srch, 'Search', 'shpd-sr', key(CMD + 'K')) + '</div><div class="shpd-mid">';
    mains().forEach(function (k, i) { var a = mainInfo(k), sub = PG[k] && pages(k).length;
      h += '<div class="shpd-r' + (sub ? ' has' : '') + '">' + row('data-k="' + k + '"', a.ic, a.n) + (sub ? '<button type="button" class="shpd-ch" data-x="' + k + '" aria-haspopup="dialog" aria-label="' + esc(a.n) + ' pages">' + IC.ch + '</button>' : '') + '</div>'; });
    var P = pins().map(tool).filter(function (t) { return t && toolOk(t); });
    h += '<div class="shpd-l">Tools</div>' + P.map(function (t) { return row('data-t="' + t.k + '"', t.ic, t.n); }).join('') + row('data-a="all" aria-haspopup="dialog"', IC.all, 'All tools');
    var R = recRows(); if (R.length) h += '<div class="shpd-l shpd-rl">Recent</div><div class="shpd-rc">' + R.map(function (r) { return row(r.a, r.ic, r.n); }).join('') + '</div>';
    h += '</div><div class="shpd-bot">' + (K.fb() ? row('data-a="fb"', K.ic.cm, 'Feedback') : '') + me() + (window.SHP_VER ? '<div class="shpd-v">v' + esc(window.SHP_VER) + '</div>' : '') + '</div>';
    return h;
  }
  function draw() {
    if (!bar) return; var h = html(); if (h === last) { lit(); return; } last = h;
    var mid = bar.querySelector('.shpd-mid'), t = mid ? mid.scrollTop : +sessionStorage.getItem('shpc_desksc') || 0;
    bar.innerHTML = h; mid = bar.querySelector('.shpd-mid'); mid.scrollTop = t;
    [].forEach.call(bar.querySelectorAll('button'), K.press); lit(true); ends(mid); mid.addEventListener('scroll', function () { ends(mid); hidePv(); }, { passive: true }); cache();
  }
  function ends(s) { s.classList.toggle('up', s.scrollTop > 1); s.classList.toggle('dn', s.scrollTop < s.scrollHeight - s.clientHeight - 1); }
  /* (what the next page draws before its first frame: the inline shprail script) */
  function cache() { try { var c = bar.innerHTML.replace(/ (shpd-on|shpd-in|pressed|up|dn)\b/g, ''); if (localStorage.getItem('shpc_deskc') !== c) localStorage.setItem('shpc_deskc', c); } catch (e) {} }
  var litK = '';
  function lit(force) {
    if (!bar || !K.live()) return; var h = here(), k = h.app + '|' + h.page + '|' + h.tool + '|' + K.canBack(); if (k === litK && !force) return;
    litK = k;
    [].forEach.call(bar.querySelectorAll('.shpd-on, .shpd-in'), function (b) { b.classList.remove('shpd-on', 'shpd-in'); b.removeAttribute('aria-current'); });
    var on = function (q, c) { var b = bar.querySelector(q); if (b) { b.classList.add(c); if (c === 'shpd-on') b.setAttribute('aria-current', 'page'); } return b; };
    on('[data-k="' + h.app + '"]', 'shpd-on'); if (h.tool) { if (!on('.shpd-mid > [data-t="' + h.tool + '"]', 'shpd-on')) on('[data-a="all"]', 'shpd-on'); }
    bar.classList.toggle('noback', !K.canBack()); litPages();
  }
  /* a page counts as visited once you have stayed on it for 3 seconds */
  var dw = '', dt = 0;
  function recent() { var h = here(), k = h.tool ? 'tool:' + h.tool : h.page ? h.app + ':' + h.page : ''; if (k !== dw) { dw = k; dt = Date.now(); return; }
    if (!k || !dt || Date.now() - dt < 3000) return; dt = 0; var r = get('shpc_deskrec', {}) || {}, l = recents().slice(0, 4), at = r.u === uid() && r.at || {}, now = Date.now();
    /* four fixed places (Ethan, Dec 28 2026: a menu's buttons never move when you pick one): a listed page keeps its place, a new one takes a
       free place, then the place of the one opened longest ago */
    if (l.indexOf(k) < 0) { if (l.length < 4) l.push(k); else l[l.reduce(function (m, x, i) { return (at[x] || 0) < (at[l[m]] || 0) ? i : m; }, 0)] = k; }
    var a2 = {}; l.forEach(function (x) { a2[x] = x === k ? now : at[x] || 0; }); put('shpc_deskrec', { u: uid(), l: l, at: a2 }); draw(); }

  function build() {
    if (built) return; built = true;
    bar = document.createElement('nav'); bar.className = 'shpd'; bar.setAttribute('aria-label', 'Smart Home Pros');
    bar.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; e.stopPropagation(); var a = b.dataset.a;
      if (b.dataset.x) return pageList(b);
      if (a !== 'all') closeAll(); hidePv(true);
      if (a === 'tg') return K.toggle(); if (a === 'back') return K.back(); if (a === 'find') return find(); if (a === 'all') return allTools(b); if (a === 'menu') return K.menu();
      if (a === 'fb') { K.embClose(); return N.feedback(); } if (a === 'me') { K.settings(); return glass(); }
      act(b); });
    bar.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); var b = e.target.closest('button'), l = []; hidePv(true);
      if (b && (b.dataset.k || b.dataset.t || b.dataset.go)) { l.push(['Open', function () { act(b); }]);
        var u = b.dataset.go ? link(b.dataset.go) : b.dataset.k === 'pitch' || b.dataset.k === 'recruit' ? K.home + b.dataset.k + '/index.html' : ''; if (u) l.push(['Open in a new window', function () { window.open(u, '_blank'); }]); }
      if (b && b.dataset.k && PG[b.dataset.k]) l.push(['Show its pages', function () { pageList(b); }]);
      if (b && b.dataset.t) { var k = b.dataset.t, on = pins().indexOf(k) >= 0; l.push([on ? 'Unpin from the side bar' : 'Pin to the side bar', function () { pin(k, !on); }]); }
      l.push([K.min() ? 'Open the side bar' : 'Close to icons', K.toggle, CTL('B')]); menu(e.clientX, e.clientY, l); });
    bar.addEventListener('pointerover', function (e) { if (e.pointerType !== 'mouse') return; var b = e.target.closest('button'); if (b) showPv(b); else hidePv(); });
    bar.addEventListener('pointerleave', function () { hidePv(); });
    /* the arrow keys step through the bar's names once one has the keyboard's focus */
    bar.addEventListener('keydown', function (e) { var d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation();
      var l = [].slice.call(bar.querySelectorAll('button:not(.shpd-ch)')).filter(function (b) { return b.offsetParent; }), i = l.indexOf(document.activeElement); (l[i + d] || l[d > 0 ? 0 : l.length - 1]).focus(); });
    document.body.appendChild(bar); draw();
    addEventListener('resize', function () { [].forEach.call(bar.querySelectorAll('.shpd-mid'), ends); });
    addEventListener('pagehide', function () { try { sessionStorage.setItem('shpc_desksc', bar.querySelector('.shpd-mid').scrollTop); } catch (e) {} });
    var pre = document.querySelector('.shpd-pre'), im = bar.querySelector('.shpd-me img'), drop = function () { if (pre) { pre.remove(); pre = null; } bar.classList.add('ready'); };
    if (pre && im && im.decode) { im.decode().then(drop, drop); setTimeout(drop, 400); } else drop();
    setInterval(function () { if (document.hidden || !H.classList.contains('shpn-desk')) return; lit(); recent(); frames(); }, 250);
    addEventListener('storage', function (e) { if (/^(shpc_(me|order|desk(pin|rec))|shp_gate)$/.test(e.key || '')) draw(); });
    setInterval(function () { if (!document.hidden) draw(); }, 5000);   /* (a photo, an order or a permission changed in this page) */
  }
  /* Settings over an app opens in a see-through frame, and glass inside a frame has only the frame to blur: the glass is drawn out here, under the frame, following the menu */
  var gl = null, glOn = false;
  function glass() {
    if (K.app === 'home' || glOn) return; glOn = true; var t0 = Date.now();
    (function step() {
      var f = document.querySelector('.shpn-emb'), m = null; try { m = f && f.contentDocument && f.contentDocument.querySelector('.gmenu'); } catch (e) {}
      var o = m ? +f.contentWindow.getComputedStyle(m).opacity : 0, up = !!f && f.classList.contains('on') && !!m && m.classList.contains('on');
      if (up) t0 = Date.now(); else if (Date.now() - t0 > (gl ? 500 : 9000)) { if (gl) { gl.remove(); gl = null; } if (m) { m.style.removeProperty('background'); m.style.removeProperty('backdrop-filter'); m.style.removeProperty('-webkit-backdrop-filter'); } glOn = false; return; }
      if (up && !gl) { gl = document.createElement('div'); gl.className = 'shpd-gl'; f.parentNode.insertBefore(gl, f); gl.style.zIndex = getComputedStyle(f).zIndex; m.style.setProperty('background', 'none', 'important'); m.style.setProperty('backdrop-filter', 'none', 'important'); m.style.setProperty('-webkit-backdrop-filter', 'none', 'important'); }
      if (gl && m) { var r = m.getBoundingClientRect(), q = f.getBoundingClientRect(), s = gl.style; s.left = q.left + r.left + 'px'; s.top = q.top + r.top + 'px'; s.width = r.width + 'px'; s.height = r.height + 'px'; s.borderRadius = f.contentWindow.getComputedStyle(m).borderRadius; s.opacity = f.classList.contains('on') ? o : 0; }
      requestAnimationFrame(step);
    })();
  }
  function link(go) { var m = /^(pitch|recruit):(.+)$/.exec(go); return m ? K.home + m[1] + '/index.html#' + (m[1] === 'pitch' ? 'go=' : '') + m[2] : ''; }
  function CTL(k) { return MAC ? '\u2303' + k : 'Ctrl ' + k; }

  /* ---------- the small picture of a page ---------- */
  var pv = null, pvT = 0, pvOn = false, pvB = null;
  function pvImg(k, n) { var c = PG.pv[k]; if (!c) return '';   /* (one sheet per app, two pictures across: connect/desk/pv_*.webp) */
    return '<div class="shpd-im" style="background-image:url(' + K.home + 'connect/desk/' + c[0] + V + ');background-size:200% auto;background-position:' + (c[1] % 2 ? 100 : 0) + '% ' + (c[2] > 1 ? Math.floor(c[1] / 2) / (c[2] - 1) * 100 : 0) + '%"><b>' + esc(n) + '</b></div>'; }
  function pvFor(b) { var d = b.dataset, i;
    if (d.k) { i = mains().indexOf(d.k) + 1; var a = mainInfo(d.k); return { n: a.n, k: 'main:' + d.k, h: String(i), s: a.ext ? 'Opens in a new window' : '' }; }
    if (d.t) { var t = tool(d.t); return { n: t.n, k: 'tool:' + t.k, s: t.x }; }
    if (d.go) { var m = d.go.split(':'), p = page(m[0], m[1]); return p && { n: p.n, k: d.go, s: mainInfo(m[0]).n }; }
    var L = { tg: [K.min() ? 'Open the side bar' : 'Close to icons', CTL('B')], back: ['Back', ''], find: ['Search', CMD + 'K'], all: ['All tools', ''], fb: ['Feedback', ''], me: ['Settings', ''] }[d.a];
    return L && (K.min() || d.a === 'tg' || d.a === 'back') ? { n: L[0], h: L[1], tip: 1 } : null; }
  function showPv(b) { if (b === pvB) return; pvB = b; clearTimeout(pvT); if (pal || (pop && !pop.contains(b))) return;
    var o = pvFor(b); if (!o) { hidePv(); pvB = b; return; }
    pvT = setTimeout(function () { if (!b.isConnected) return;
      if (!pv) { pv = document.createElement('div'); pv.className = 'shpd-pv'; pv.setAttribute('aria-hidden', 'true'); document.body.appendChild(pv); }
      var im = o.tip ? '' : pvImg(o.k, o.n); if (!im && !K.min() && !o.tip) { pv.classList.remove('on'); pvOn = false; return; }   /* (nothing to add to a name you can already read) */
      pv.classList.toggle('tip', !im); pv.innerHTML = im || '<div class="shpd-pt"><b>' + esc(o.n) + '</b>' + (o.h ? key(o.h) : '') + '</div>';
      var r = b.getBoundingClientRect(), h = pv.offsetHeight; pv.style.left = (pop && pop.contains(b) ? pop : bar).getBoundingClientRect().right + 10 + 'px'; pv.style.top = Math.round(Math.max(12, Math.min(innerHeight - h - 12, r.top + r.height / 2 - Math.min(h / 2, 90)))) + 'px';
      pv.classList.add('on'); pvOn = true; }, pvOn ? 40 : 380); }
  function hidePv(now) { pvB = null; clearTimeout(pvT); var f = function () { pvOn = false; if (pv) pv.classList.remove('on'); }; if (now) f(); else pvT = setTimeout(f, 90); }

  /* ---------- pop-ups: All tools and right-click menus ---------- */
  var pop = null;
  function closePop() { if (!pop) return; pop.remove(); pop = null; }
  function closeAll() { closePop(); closeFind(); closeKeys(); }
  document.addEventListener('pointerdown', function (e) { if (pop && !pop.contains(e.target) && !(e.target.closest && e.target.closest('[data-a="all"], [data-x]'))) closePop(); }, true);
  addEventListener('blur', function () { hidePv(true); });
  /* an app's pages, beside the bar (never inside it: opening them would push the buttons below down). It stays open while you go from page to page in the same app */
  function pageList(b) {
    var k = b.dataset.x || b.dataset.k; if (pop && pop.dataset.p === k) return closePop(); closePop(); hidePv(true); var g = '';
    pop = document.createElement('div'); pop.className = 'shpd-pop shpd-pl'; pop.dataset.p = k; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', mainInfo(k).n + ' pages');
    pop.innerHTML = '<div class="shpd-sub">' + pages(k).map(function (p) { var l = p.g && p.g !== g ? '<div class="shpd-g">' + esc(g = p.g) + '</div>' : ''; return l + '<button type="button" class="shpd-p' + (p.h ? ' hd' : '') + '" data-go="' + k + ':' + p.s + '">' + esc(p.n) + '</button>'; }).join('') + '</div>'
      + (k === K.app ? '<button type="button" class="shpd-p shpd-fm" data-a="menu">Full menu</button>' : '');
    document.body.appendChild(pop); var r = b.getBoundingClientRect(), L = pop.firstChild; pop.style.left = bar.getBoundingClientRect().right + 10 + 'px'; pop.style.top = Math.max(12, Math.min(innerHeight - pop.offsetHeight - 12, r.top - 12)) + 'px';
    litPages(); var on = L.querySelector('.shpd-on'); if (on) L.scrollTop = Math.max(0, on.offsetTop - L.clientHeight / 2); ends(L);
    L.addEventListener('scroll', function () { ends(L); hidePv(); }, { passive: true });
    pop.addEventListener('pointerover', function (e) { if (e.pointerType !== 'mouse') return; var t = e.target.closest('button[data-go]'); if (t) showPv(t); else hidePv(); }); pop.addEventListener('pointerleave', function () { hidePv(); });
    pop.addEventListener('click', function (e) { var t = e.target.closest('button'); if (!t) return; e.stopPropagation(); hidePv(true); if (t.dataset.a) { closePop(); return K.menu(); } K.embClose(); if (k !== K.app) closePop(); openGo(t.dataset.go); });
    pop.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); var t = e.target.closest('button[data-go]'); if (!t) return; var go = t.dataset.go; menu(e.clientX, e.clientY, [['Open', function () { openGo(go); }], ['Open in a new window', function () { window.open(link(go), '_blank'); }]]); });
    pop.addEventListener('keydown', function (e) { var d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); var l = [].slice.call(pop.querySelectorAll('button')), i = l.indexOf(document.activeElement); (l[i + d] || l[d > 0 ? 0 : l.length - 1]).focus(); });
  }
  function litPages() { if (!pop || !pop.classList.contains('shpd-pl')) return; var h = here(); [].forEach.call(pop.querySelectorAll('[data-go]'), function (b) { b.classList.toggle('shpd-on', b.dataset.go === h.app + ':' + h.page); }); }
  function allTools(b) {
    if (pop && pop.dataset.p === 'all') return closePop(); closePop();
    pop = document.createElement('div'); pop.className = 'shpd-pop shpd-all'; pop.dataset.p = 'all'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'All tools');
    /* (the four apps are Tools too, Ethan 2026-12-29: first, and always on the bar, so without a pin) */
    var fill = function () { pop.innerHTML = '<h3>All tools</h3><div class="shpd-ag">' + mains().filter(function (k) { return k !== 'home'; }).map(function (k) { var a = mainInfo(k);
      return '<div class="shpd-tc"><button type="button" class="shpd-tb" data-k="' + k + '"><i>' + a.ic + '</i><span><b>' + esc(a.n) + '</b><small>' + esc(APPX[k] || '') + '</small></span></button></div>'; }).join('') + tools().map(function (t) { var on = pins().indexOf(t.k) >= 0;
      return '<div class="shpd-tc"><button type="button" class="shpd-tb" data-t="' + t.k + '"><i>' + t.ic + '</i><span><b>' + esc(t.n) + '</b><small>' + esc(t.x) + '</small></span></button><button type="button" class="shpd-pn' + (on ? ' on' : '') + '" data-pin="' + t.k + '" aria-pressed="' + on + '" aria-label="' + (on ? 'Unpin ' : 'Pin ') + esc(t.n) + '">' + IC.pin + '</button></div>'; }).join('') + '</div>'; };
    fill(); document.body.appendChild(pop);
    var r = b.getBoundingClientRect(); pop.style.left = bar.getBoundingClientRect().right + 10 + 'px'; pop.style.top = Math.max(12, Math.min(innerHeight - pop.offsetHeight - 12, r.top - 60)) + 'px';
    pop.addEventListener('click', function (e) { var t = e.target.closest('button'); if (!t) return; e.stopPropagation(); if (t.dataset.pin) { pin(t.dataset.pin, pins().indexOf(t.dataset.pin) < 0); fill(); return; } if (t.dataset.k) return openMain(t.dataset.k); openTool(t.dataset.t); });
  }
  /* menu(x, y, [[name, fn, key], ...]): any page may use it for its own right-click menu (SHPDesk.menu) */
  function menu(x, y, list) {
    closePop(); hidePv(true); if (!list.length) return; pop = document.createElement('div'); pop.className = 'shpd-pop shpd-cm'; pop.setAttribute('role', 'menu');
    list.forEach(function (it) { var b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.innerHTML = '<span>' + esc(it[0]) + '</span>' + (it[2] ? key(it[2]) : ''); b.addEventListener('click', function (e) { e.stopPropagation(); closePop(); it[1](); }); pop.appendChild(b); });
    pop.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    pop.addEventListener('keydown', function (e) { var d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); var l = [].slice.call(pop.children), i = l.indexOf(document.activeElement); (l[i + d] || l[d > 0 ? 0 : l.length - 1]).focus(); });
    document.body.appendChild(pop); pop.style.left = Math.min(x, innerWidth - pop.offsetWidth - 8) + 'px'; pop.style.top = Math.min(y, innerHeight - pop.offsetHeight - 8) + 'px'; pop.firstChild.focus({ preventScroll: true });
  }

  /* ---------- Command K ---------- */
  var pal = null, IX = null, ixP = null, res = [], sel = 0, back = null;
  addEventListener('shp:cc', function () { ixP = null; });   /* (the teams arrived or changed: read again at the next search) */
  function index() {
    if (ixP) return ixP; var j = function (u) { return fetch(K.home + u).then(function (r) { return r.json(); }).catch(function () { return {}; }); };
    return ixP = j('connect/search.json?v=3').then(function (r) {
      IX = (r.items || []).map(function (i) { return { t: i.t, s: (i.p ? i.p + ' \u00b7 ' : '') + i.g, go: i.go, x: i.x || '', ic: i.g === 'Fast Recruit' ? 'recruit' : 'pitch' }; });
      /* corporate teams: the account's list, kept on this device (shpd_cc, connect/contacts.js) */
      try { (JSON.parse(localStorage.getItem('shpd_cc') || '[]') || []).forEach(function (r) { var c = r && r.data; if (!c || !c.n || c.x || r.del || r.hidden) return;
        IX.push({ t: c.n, s: [].concat(c.c || [], c.t || [])[0] || 'Contact', go: 'shp:calls', x: c.d || '', con: 1 }); }); } catch (e) {} });
  }
  function base() { var l = mains().map(function (k, i) { var a = mainInfo(k); return { t: a.n, s: a.ext ? 'Opens in a new window' : '', main: k, svg: a.ic, key: String(i + 1), b: 30 }; });
    tools().forEach(function (t) { l.push({ t: t.n, s: t.x, tool: t.k, svg: t.ic, b: 20 }); });
    l.push({ t: 'Settings', s: 'Your account and this app', fn: K.settings, svg: K.ic.gear, b: 10 }, { t: 'Keyboard shortcuts', s: 'Every key in one list', fn: keys, svg: K.sec.srch, key: '?', b: 5 }); return l; }
  function score(i, q, w) { var t = i.t.toLowerCase(), s = (i.s || '').toLowerCase(), x = (i.x || '').toLowerCase(), b = i.b || 0;
    if (t === q) return 200 + b; if (t.indexOf(q) === 0) return 150 + b - t.length / 10; if ((' ' + t).indexOf(' ' + q) >= 0) return 120 + b - t.length / 10;
    var ts = ' ' + t + ' ' + s; if (w.every(function (y) { return ts.indexOf(' ' + y) >= 0; })) return 90 + b; if (t.indexOf(q) >= 0) return 70 + b;
    if (q.length > 2 && x.indexOf(q) >= 0) return 40 + b; if (q.length > 2 && w.every(function (y) { return (ts + ' ' + x).indexOf(y) >= 0; })) return 20 + b; return 0; }
  function look(q) { q = q.toLowerCase().trim();
    if (!q) { var r = recents().map(function (g) { var m = g.split(':'); if (m[0] === 'tool') { var t = tool(m[1]); return t && toolOk(t) && { t: t.n, s: t.x, tool: t.k, svg: t.ic }; } var p = page(m[0], m[1]); return p && { t: p.n, s: mainInfo(m[0]).n, go: g, svg: mainInfo(m[0]).ic }; }).filter(Boolean).slice(0, 4);
      return (r.length ? [{ h: 'Recent' }].concat(r) : []).concat([{ h: 'Go to' }], base()); }
    var w = q.split(/\s+/), l = base().concat((IX || []).filter(function (i) { return goOk(i.go); })).map(function (i) { return [score(i, q, w), i]; }).filter(function (p) { return p[0]; }).sort(function (a, b) { return b[0] - a[0]; });
    return l.slice(0, 24).map(function (p) { var i = p[1], o = {}; for (var k in i) o[k] = i[k]; if (p[0] <= 45 && i.x) { var at = i.x.toLowerCase().indexOf(q); if (at >= 0) o.s = (at > 24 ? '\u2026' : '') + i.x.slice(Math.max(0, at - 24), at + 60); } return o; }); }
  function pvKey(i) { return i.main ? 'main:' + i.main : i.tool ? 'tool:' + i.tool : i.con ? 'tool:calls' : i.go ? i.go.replace(/\/.*/, '') : ''; }
  function paint() { var L = pal.querySelector('.shpd-fl'), n = -1; res = [];
    var l = look(pal.querySelector('input').value);
    L.innerHTML = l.map(function (i) { if (i.h) return '<div class="shpd-l">' + i.h + '</div>'; res.push(i); n++; var ic = i.svg || (i.con ? K.ic.con : /^recruit/.test(i.go) ? mainInfo('recruit').ic : mainInfo('pitch').ic);
      return '<button type="button" class="shpd-fr" role="option" id="shpdO' + n + '" data-n="' + n + '" tabindex="-1"><i>' + ic + '</i><span><b>' + esc(i.t) + '</b>' + (i.s ? '<small>' + esc(i.s) + '</small>' : '') + '</span>' + (i.key ? key(i.key) : '') + '</button>'; }).join('') || '<p class="shpd-no">Nothing found</p>';
    L.scrollTop = 0; pick(0); }
  function pick(n) { sel = Math.max(0, Math.min(res.length - 1, n)); [].forEach.call(pal.querySelectorAll('.shpd-fr'), function (b) { var on = +b.dataset.n === sel; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); if (on) b.scrollIntoView({ block: 'nearest' }); });
    pal.querySelector('input').setAttribute('aria-activedescendant', 'shpdO' + sel); var i = res[sel], P = pal.querySelector('.shpd-fp'), im = i ? pvImg(pvKey(i), i.t) : ''; P.innerHTML = i ? (im || '<div class="shpd-im none">' + (i.svg || (i.con ? K.ic.con : mainInfo(/^recruit/.test(i.go) ? 'recruit' : 'pitch').ic)) + '</div><b>' + esc(i.t) + '</b>') + '<small>' + esc(i.s || '') + '</small>' : ''; }
  function run(i) { if (!i) return; closeFind(); if (i.main) return openMain(i.main); if (i.tool) return openTool(i.tool); if (i.fn) return i.fn(); openGo(i.go); }
  function find() {
    if (pal) return closeFind(); closePop(); closeKeys(); hidePv(true); K.close(); K.embClose(); back = document.activeElement;
    pal = document.createElement('div'); pal.className = 'shpd-ov'; pal.innerHTML = '<div class="shpd-find" role="dialog" aria-modal="true" aria-label="Search"><label class="shpd-fi">' + K.sec.srch + '<input type="text" role="combobox" aria-expanded="true" aria-controls="shpdL" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Search pages, tools and contacts" aria-label="Search pages, tools and contacts">' + key('esc') + '</label><div class="shpd-fb"><div class="shpd-fl" id="shpdL" role="listbox" aria-label="Results"></div><div class="shpd-fp" aria-hidden="true"></div></div></div>';
    document.body.appendChild(pal); var inp = pal.querySelector('input'); paint(); index().then(function () { if (pal && inp.value) paint(); }); inp.focus();
    inp.addEventListener('input', paint);
    pal.addEventListener('keydown', function (e) { e.stopPropagation(); if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); return closeFind(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); pick(sel + (e.key === 'ArrowDown' ? 1 : -1)); } else if (e.key === 'Enter') { e.preventDefault(); run(res[sel]); } else if (e.key === 'Escape') { e.preventDefault(); closeFind(); } else if (e.key === 'Tab') e.preventDefault(); });
    pal.addEventListener('pointermove', function (e) { var b = e.target.closest('.shpd-fr'); if (b && +b.dataset.n !== sel) pick(+b.dataset.n); });
    pal.addEventListener('click', function (e) { e.stopPropagation(); var b = e.target.closest('.shpd-fr'); if (b) run(res[+b.dataset.n]); else if (e.target === pal) closeFind(); });
  }
  function closeFind() { if (!pal) return; pal.remove(); pal = null; try { if (back && back !== document.body) back.focus({ preventScroll: true }); } catch (e) {} }

  /* ---------- the shortcuts list (?) ---------- */
  var ks = null;
  function closeKeys() { if (ks) { ks.remove(); ks = null; } }
  function keys() {
    if (ks) return closeKeys(); closeAll(); hidePv(true); K.embClose();
    var L = [['Go to', mains().map(function (k, i) { return [mainInfo(k).n, String(i + 1)]; })],
      ['Anywhere', [['Search', CMD + 'K'], ['Side bar: words or icons', CTL('B')], ['Dashboard', CTL('D')], ['Fast Pitch', CTL('P')], ['Fast Recruit', CTL('R')], ['Close or go back', 'esc'], ['This list', '?']].filter(function (r) { return !(r[0] === 'Dashboard' && K.nodash) && !(r[0] === 'Fast Pitch' && K.off('pitch')) && !(r[0] === 'Fast Recruit' && K.off('recruit')); })],
      ['In a page', [['Next or previous section', '\u2191 \u2193'], ['Next or previous tab', '\u2190 \u2192'], ['Move through a list', '\u2191 \u2193'], ['Close a Tool', 'esc']]]];
    ks = document.createElement('div'); ks.className = 'shpd-ov'; ks.innerHTML = '<div class="shpd-keys" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts"><div class="shpd-kh"><h3>Keyboard shortcuts</h3><button type="button" class="shpd-b" aria-label="Close">' + IC.x + '</button></div><div class="shpd-kg">' + L.map(function (g) { return '<div><div class="shpd-l">' + g[0] + '</div>' + g[1].map(function (r) { return '<p><span>' + esc(r[0]) + '</span>' + key(r[1]) + '</p>'; }).join('') + '</div>'; }).join('') + '</div></div>';
    document.body.appendChild(ks); ks.addEventListener('click', function (e) { e.stopPropagation(); if (e.target === ks || e.target.closest('button')) closeKeys(); }); ks.querySelector('button').focus();
  }

  /* ---------- keys, from this page and from the frames inside it (the 3D Home, a Tool over an app) ---------- */
  function onKey(e) {
    if (!H.classList.contains('shpn-desk') || e.repeat || e.altKey || !K.live()) return; var t = e.target, fld = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    var k = e.key || '';
    if ((e.metaKey || (e.ctrlKey && !MAC)) && !e.shiftKey && k.toLowerCase() === 'k') { e.preventDefault(); e.stopImmediatePropagation(); find(); return; }
    if (k === 'Escape' && (pop || ks || pal)) { e.preventDefault(); e.stopImmediatePropagation(); if (pop) closePop(); else if (ks) closeKeys(); else closeFind(); return; }
    if (fld || e.metaKey || e.ctrlKey || pal) return;
    if (k === '?') { e.preventDefault(); keys(); return; }
    if (/^[1-9]$/.test(k) && !e.shiftKey && !ks) { var m = mains()[+k - 1]; if (m) { e.preventDefault(); openMain(m); } }
  }
  addEventListener('keydown', onKey, true);
  function frames() { [].forEach.call(document.getElementsByTagName('iframe'), function (f) { try { var w = f.contentWindow; if (w && !w.__shpdk && w.document) { w.__shpdk = 1; w.addEventListener('keydown', onKey, true); w.addEventListener('pointerdown', closePop, true); } } catch (e) {} }); }

  window.SHPDesk = { sync: function (on) { if (on && document.body) { build(); draw(); } else if (!on) { hidePv(true); closeAll(); } }, menu: menu, find: find, keys: keys, on: function () { return H.classList.contains('shpn-desk'); } };
  fetch(K.home + 'connect/desk/pages.json' + V).then(function (r) { return r.json(); }).then(function (j) { PG = j; }).catch(function () {}).then(function () { if (SHPDesk.on()) SHPDesk.sync(true); });
})();
