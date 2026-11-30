/* Smart Home Pros proof of concept: sign-in, per-person widgets, announcements, access and usage.
   Reads everything through window.SHPData (connect/poc/shp-data.js), so when that switches from demo to live data
   these screens show the real numbers with no change here.
   Turned on by default off the live site (localhost, the artifact); on the live site it is opt-in: Settings > Preview, or ?poc. */
(function () {
  'use strict';
  var D = window.SHPData; if (!D) return;
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var body = document.body, app = $('.app'), grid = $('.more .in');
  function toast(m, a, f) { if (window.shpcToast) window.shpcToast(m, a, f); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }

  /* ---------- on / off ---------- */
  var live = /(^|\.)github\.io$|smarthomepros\.com$/.test(location.hostname);
  if (/[?&]poc\b/.test(location.search)) ls('shp_poc', '1');
  var ON = ls('shp_poc') === '1' || (ls('shp_poc') !== '0' && !live);

  /* Settings > Preview: one switch, always there */
  (function () {
    var bdy = $('.sheet .bdy'); if (!bdy) return;
    var g = document.createElement('div');
    g.innerHTML = '<div class="lb">Preview</div><div class="grp"><button class="pz-tg" role="switch" aria-checked="' + ON + '"><span class="ot"><b>Sign-in, stats &amp; messages</b><small>Demo data until Vivint data is connected</small></span><i></i></button></div>';
    bdy.appendChild(g);
    $('.pz-tg', g).addEventListener('click', function () { ls('shp_poc', ON ? '0' : '1'); location.reload(); });
  })();
  /* ---------- little pieces ---------- */
  var IC = {
    bolt: '<path d="M13 2L4.5 13.5H12L11 22l8.5-11.5H12z"/>', eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    mega: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>', trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', up: '<path d="M7 14l5-5 5 5"/>', down: '<path d="M7 10l5 5 5-5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M5 12.5l4.5 4.5L19 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 4.5a3 3 0 0 1 0 6M21 20a6 6 0 0 0-4-5.6"/>', out: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
    swap: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>', chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', cal: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'
  };
  function ic(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC[k] + '</svg>'; }
  function initials(n) { return String(n || '?').split(' ').map(function (w) { return w[0]; }).slice(0, 2).join(''); }
  function hue(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function av(p, cls) { return '<span class="pz-av' + (cls ? ' ' + cls : '') + '" style="--h:' + hue(p.id) + '">' + esc(initials(p.n)) + '</span>'; }
  function ago(t) { var m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'now' : m < 60 ? m + 'm' : m < 1440 ? Math.round(m / 60) + 'h' : Math.round(m / 1440) + 'd'; }
  function dayAgo(d) { var n = D.TODAY - d; return d < 0 ? 'Never' : n === 0 ? 'Today' : n === 1 ? 'Yesterday' : n + ' days ago'; }
  function first(n) { return String(n).split(' ')[0]; }
  var demoTag = function () { return D.isDemo() ? '<em class="pz-dm">Demo</em>' : ''; };
  function wt(i, t) { return '<div class="wt">' + ic(i) + '<span>' + esc(t) + '</span>' + demoTag() + '</div>'; }
  var APPN = { pitch: 'Fast Pitch', recruit: 'Fast Recruit', pulse: 'Pulse', book: 'Conveyour', home: 'SHP page', signin: 'Sign-in', post: 'Announcement' };

  /* ---------- calendar: Subscribe (real, for everyone; the feed is connect/shp.ics, built by tools/ics.py) ---------- */
  (function () {
    var lg = $('#secCal .lg'); if (!lg) return;
    var base = live ? location.origin + location.pathname.replace(/[^/]*$/, '') : 'https://ethvz.github.io/SmartHomePros/', FEED = base + 'connect/shp.ics', WC = FEED.replace(/^https?:/, 'webcal:');
    var b = document.createElement('button'); b.type = 'button'; b.className = 'pz-sub-b'; b.innerHTML = ic('plus') + '<span>Add to my calendar</span>'; lg.parentNode.insertBefore(b, lg.nextSibling);
    var row = function (k, i, t, s) { return '<button type="button" data-cs="' + k + '"><span class="gi">' + i + '</span><span class="gt"><b>' + t + '</b><small>' + s + '</small></span><span class="ga">' + ic('plus') + '</span></button>'; };
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      var s = sheet('Subscribe', '<p class="pz-note" style="margin:0 4px 14px">Season dates, trainings, blitzes and pay dates in your own calendar. Updates on its own.</p><div class="pz-gal">' +
        row('o365', ic('cal'), 'Outlook', 'Work or school account') + row('apple', ic('cal'), 'iPhone, iPad or Mac', 'Apple Calendar') + row('google', ic('cal'), 'Google Calendar', 'Gmail account') +
        row('outlook', ic('cal'), 'Outlook.com', 'Personal Microsoft account') + row('copy', ic('copy'), 'Copy link', 'For any other calendar app') + '</div>', 'sm');
      s.addEventListener('click', function (ev) {
        var c = ev.target.closest('[data-cs]'); if (!c) return; var k = c.dataset.cs, u = encodeURIComponent(FEED), n = encodeURIComponent('Smart Home Pros');
        if (k === 'copy') { (navigator.clipboard ? navigator.clipboard.writeText(FEED) : Promise.reject()).then(function () { toast('Calendar link copied'); }, function () { prompt('Calendar link', FEED); }); return; }
        var url = k === 'o365' ? 'https://outlook.office.com/calendar/0/addfromweb?url=' + u + '&name=' + n : k === 'outlook' ? 'https://outlook.live.com/calendar/0/addfromweb?url=' + u + '&name=' + n
          : k === 'google' ? 'https://calendar.google.com/calendar/r?cid=' + encodeURIComponent(WC) : WC;
        if (k === 'apple') location.href = url; else window.open(url, '_blank', 'noopener');
        closeSheet(s); if (window.SHPData && SHPData.me()) SHPData.track('cal:' + k);
      });
    });
  })();
  /* ---------- widgets everyone has (Calendar, Quick links, Who to call) and the ones signed-in people add ---------- */
  var ME = null;
  var WDEF = [
    { k: 'me', n: 'My FP+', sz: 'm', i: 'bolt', d: 'Today, week, month and year' },
    { k: 'watch', n: 'Watch list', sz: 'm', i: 'eye', d: 'Reps you follow' },
    { k: 'ann', n: 'Announcements', sz: 'm', i: 'mega', d: 'From your leadership' },
    { k: 'team', n: 'Team board', sz: 'm', i: 'trophy', d: 'Your org, ranked', min: 1 }
  ];
  var OLD = { cal: ['cal', 'Season dates'], links: ['link', 'Forms and resources'], calls: ['users', 'Support numbers'] };
  var HIDE_K = function () { return 'shpc_whide' + (ME ? '_' + ME.id : ''); };
  function hidden() { try { return JSON.parse(ls(HIDE_K()) || '[]'); } catch (e) { return []; } }
  function setHidden(a) { ls(HIDE_K(), JSON.stringify(a)); }
  /* ---------- edit home screen: remove (−) and add (+) widgets ---------- */
  function addRm() { $$(':scope > .wg', grid).forEach(function (el) { if ($(':scope > .pz-rm', el)) return; var b = document.createElement('button'); b.type = 'button'; b.className = 'pz-rm'; b.setAttribute('aria-label', 'Remove ' + (el.dataset.n || '')); b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 12h12"/></svg>'; el.appendChild(b); }); }
  function remove(el) {
    var k = el.dataset.k, h = hidden(); if (h.indexOf(k) < 0) h.push(k); setHidden(h);
    el.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.6)', opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.4,0,.2,1)' }).onfinish = function () { el.hidden = true; if (window.shpcFit) window.shpcFit(); };
    toast((el.dataset.n || 'Widget') + ' removed', 'Undo', function () { show(k); });
  }
  function show(k) {
    var el = $(':scope > [data-k="' + k + '"]', grid); if (!el) return; setHidden(hidden().filter(function (x) { return x !== k; }));
    el.hidden = false; grid.insertBefore(el, grid.firstElementChild); window.SHPW.render(el); if (window.shpcFit) window.shpcFit();
    el.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
    try { var o = JSON.parse(ls('shpc_order') || '{}'); o.secs = $$(':scope > [data-k]', grid).map(function (x) { return x.dataset.k; }); if (!o.apps) o.apps = $$('.cards > [data-k]').map(function (x) { return x.dataset.k; }); ls('shpc_order', JSON.stringify(o)); } catch (e) {}
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  /* window capture runs before the home screen's own hold-and-drag handlers, so the − button is never a drag */
  addEventListener('pointerdown', function (e) { if (body.classList.contains('wedit') && e.target.closest && e.target.closest('.pz-rm')) e.stopPropagation(); }, true);
  addEventListener('click', function (e) { var b = body.classList.contains('wedit') && e.target.closest && e.target.closest('.pz-rm'); if (!b) return; e.preventDefault(); e.stopPropagation(); remove(b.parentNode); }, true);
  (function () {
    var rs = $('.rbar .rreset'); if (!rs) return;
    rs.addEventListener('click', function () { var h = hidden(); if (!h.length) return; setHidden([]); $$(':scope > .wg', grid).forEach(function (el) { el.hidden = false; }); if (window.shpcFit) window.shpcFit(); });
  })();
  /* the + tile: always the last tile on the grid, only in edit mode; opens the list of widgets that are not on the screen */
  var plus = document.createElement('button'); plus.type = 'button'; plus.className = 'pz-plus'; plus.setAttribute('aria-label', 'Add widget');
  plus.innerHTML = '<i><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></i><span>Add widget</span>';
  function plusLast() { if (grid.lastElementChild !== plus) grid.appendChild(plus); }
  plusLast(); new MutationObserver(plusLast).observe(grid, { childList: true });
  addEventListener('pointerdown', function (e) { if (body.classList.contains('wedit') && e.target.closest && e.target.closest('.pz-plus')) e.stopPropagation(); }, true);
  addEventListener('click', function (e) { if (!(body.classList.contains('wedit') && e.target.closest && e.target.closest('.pz-plus'))) return; e.preventDefault(); e.stopPropagation(); gallery(); }, true);
  /* widgets taken off the screen stay off, and every tile gets its − (signed-in people get their own list once they sign in) */
  (function () { var h = hidden(); $$(':scope > .wg', grid).forEach(function (el) { el.hidden = h.indexOf(el.dataset.k) >= 0; }); addRm(); })();
  function gallery() {
    var h = hidden(), list = $$(':scope > .wg', grid).filter(function (el) { return h.indexOf(el.dataset.k) >= 0; });
    var info = function (k) { var w = WDEF.filter(function (x) { return x.k === k; })[0]; return w ? [w.i, w.d] : OLD[k] || ['plus', '']; };
    var s = sheet('Add widget', list.length ? '<div class="pz-gal">' + list.map(function (el) { var i = info(el.dataset.k);
      return '<button type="button" data-k="' + el.dataset.k + '"><span class="gi">' + ic(i[0]) + '</span><span class="gt"><b>' + esc(el.dataset.n) + '</b><small>' + esc(i[1]) + '</small></span><span class="ga">' + ic('plus') + '</span></button>'; }).join('') + '</div>'
      : '<div class="pz-empty big">' + ic('check') + '<span>Every widget is already on your home screen</span></div>', 'sm');
    s.addEventListener('click', function (e) { var b = e.target.closest('.pz-gal [data-k]'); if (!b) return; closeSheet(s); setTimeout(function () { show(b.dataset.k); }, 250); });
  }

  /* ---------- sheets (Add widget, Team & access) ---------- */
  function sheet(title, html, cls) {
    var s = document.createElement('div'); s.className = 'pz-sh' + (cls ? ' ' + cls : ''); s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); s.setAttribute('aria-label', title);
    s.innerHTML = '<div class="scrim"></div><div class="pn"><div class="hd"><h2>' + esc(title) + '</h2><button type="button" class="x" aria-label="Close">' + ic('x') + '</button></div><div class="bd">' + html + '</div></div>';
    var t = $('.toast.on'); if (t) t.classList.remove('on');   /* a sheet replaces whatever the toast was saying */
    body.appendChild(s); requestAnimationFrame(function () { s.classList.add('on'); });
    try { window.SHPNav && SHPNav.sheet && SHPNav.sheet(true); } catch (e) {}
    s.addEventListener('click', function (e) { if (e.target.closest('.x') || e.target.classList.contains('scrim')) closeSheet(s); });
    return s;
  }
  function closeSheet(s) { s.classList.remove('on'); try { window.SHPNav && SHPNav.sheet && SHPNav.sheet(false); } catch (e) {} setTimeout(function () { s.remove(); }, 420); }
  addEventListener('keydown', function (e) { if (e.key === 'Escape') { var s = $$('.pz-sh.on').pop(); if (s) closeSheet(s); } });

  if (!ON) return;
  body.classList.add('pz');

  /* ---------- sign-in ---------- */
  function signInScreen() {
    return D.personas().then(function (ps) {
      var el = document.createElement('div'); el.className = 'pz-in'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Sign in');
      var groups = {}; ps.forEach(function (p) { (groups[p.roleName] = groups[p.roleName] || []).push(p); });
      el.innerHTML = '<div class="pz-ic"><img src="connect/shp-mark.png?v=3" alt="" draggable="false"><h1>Smart Home Pros</h1><p>Your numbers, your team, your messages.</p>' +
        '<button class="pz-okta" type="button"><span class="ok"></span>Sign in with Okta</button>' +
        (D.isDemo() ? '<div class="pz-pk"><div class="pz-pkh">Demo · sign in as</div>' + ['Admin', 'Regional', 'Manager', 'Rep'].filter(function (r) { return groups[r]; }).map(function (r) {
          return '<div class="pz-pkg">' + groups[r].map(function (p) { return '<button type="button" data-u="' + p.id + '">' + av(p) + '<span><b>' + esc(p.n) + '</b><small>' + esc(p.roleName + (p.teamName ? ' · ' + p.teamName : '')) + '</small></span></button>'; }).join('') + '</div>';
        }).join('') + '</div>' : '') + '</div>';
      body.appendChild(el); requestAnimationFrame(function () { el.classList.add('on'); });
      return new Promise(function (done) {
        el.addEventListener('click', function (e) {
          if (e.target.closest('.pz-okta')) { if (!D.isDemo()) { D.signIn(); return; } el.classList.add('pick'); return; }
          var b = e.target.closest('[data-u]'); if (!b) return;
          D.signIn(b.dataset.u).then(function (me) { el.classList.remove('on'); setTimeout(function () { el.remove(); }, 450); done(me); });
        });
      });
    });
  }

  /* ---------- state ---------- */
  var S = { stats: null, watch: [], ann: [], team: [] };
  function lv() { return D.ROLES[ME.access.role].lv; }
  function load() {
    return Promise.all([D.stats(ME.id), D.watchlist(), D.announcements(), lv() >= 1 ? D.people() : Promise.resolve([])]).then(function (r) {
      S.stats = r[0]; S.ann = r[2];
      return Promise.all(r[1].map(function (id) { return Promise.all([D.person(id), D.stats(id)]); })).then(function (w) {
        S.watch = w.map(function (x) { return { p: x[0], s: x[1] }; }).filter(function (x) { return x.p; });
        var reps = r[3].filter(function (p) { return p.role === 'rep'; });
        return Promise.all(reps.map(function (p) { return D.stats(p.id).then(function (s) { return { p: p, s: s }; }); })).then(function (t) { S.team = t; });
      });
    });
  }

  /* ---------- widget faces (sizes s / m / l; full and enlarged use .wx) ---------- */
  function num(v, l, ex) { return '<div class="pz-st"><b>' + (v == null ? '–' : v) + '</b><small>' + l + '</small>' + (ex || '') + '</div>'; }
  function delta(a, b) { if (b == null) return ''; var d = a - b; return '<i class="pz-dl ' + (d >= 0 ? 'up' : 'dn') + '">' + ic(d >= 0 ? 'up' : 'down') + Math.abs(d) + '</i>'; }
  function bars(days, n) { var d = days.slice(-n), mx = Math.max(1, Math.max.apply(null, d.map(function (x) { return x.v; })));
    return '<div class="pz-bars" aria-hidden="true">' + d.map(function (x) { return '<i class="' + (x.d === D.TODAY ? 'td' : '') + '" style="--v:' + (x.v / mx).toFixed(3) + '"></i>'; }).join('') + '</div>'; }
  function spark(a) { var mx = Math.max(1, Math.max.apply(null, a)); return '<span class="pz-sp" aria-hidden="true">' + a.map(function (v) { return '<i style="--v:' + (v / mx).toFixed(3) + '"></i>'; }).join('') + '</span>'; }
  var FACE = {
    me: function (sz) {
      var s = S.stats; if (!s) return wt('bolt', 'My FP+');
      if (sz === 's') return wt('bolt', 'My FP+') + '<div class="pz-big"><b>' + s.today + '</b><small>Today</small></div><div class="pz-sub">MTD <b>' + s.mtd + '</b></div>';
      var g = '<div class="pz-sts">' + num(s.today, 'Today') + num(s.wtd, 'WTD', delta(s.wtd, s.lastWtd)) + num(s.mtd, 'MTD') + num(s.ytd, 'YTD') + '</div>';
      return wt('bolt', 'My FP+') + g + (sz === 'l' ? '<div class="pz-chl">Last 14 days</div>' + bars(s.days, 14) : '');
    },
    watch: function (sz) {
      var w = S.watch.slice().sort(function (a, b) { return b.s.today - a.s.today || b.s.wtd - a.s.wtd; });
      if (!w.length) return wt('eye', 'Watch list') + '<div class="pz-empty">' + ic('plus') + '<span>Add reps to follow</span></div>';
      var n = sz === 's' ? 2 : sz === 'm' ? 3 : 7;
      return wt('eye', 'Watch list') + '<div class="pz-wl' + (sz === 's' ? ' sm' : '') + '"><div class="pz-wh"><span></span><span></span><small>Today</small>' + (sz !== 's' ? '<small>WTD</small>' : '') + '</div>' + w.slice(0, n).map(function (x) {
        return '<div class="pz-wr">' + av(x.p) + '<span class="nm">' + esc(sz === 's' ? first(x.p.n) : x.p.n) + '</span><b>' + x.s.today + '</b>' + (sz !== 's' ? '<b class="dim">' + x.s.wtd + '</b>' : '') + '</div>';
      }).join('') + '</div>';
    },
    ann: function (sz) {
      var a = S.ann, un = a.filter(function (x) { return !x.read; }).length;
      if (sz === 's') return wt('mega', 'Announcements') + '<div class="pz-big"><b>' + un + '</b><small>' + 'New' + '</small></div>' + (a[0] ? '<div class="pz-sub ell">' + esc(a[0].fromName) + '</div>' : '');
      if (!a.length) return wt('mega', 'Announcements') + '<div class="pz-empty"><span>All quiet</span></div>';
      return wt('mega', 'Announcements') + '<div class="pz-al">' + a.slice(0, sz === 'm' ? 2 : 4).map(function (x) {
        return '<div class="pz-ar' + (x.read ? '' : ' un') + (x.urgent ? ' ur' : '') + '"><i></i><span><b>' + esc(x.title) + '</b><small>' + esc(x.fromName) + ' · ' + ago(x.t) + '</small></span></div>';
      }).join('') + '</div>';
    },
    team: function (sz) {
      var t = S.team.slice().sort(function (a, b) { return b.s.mtd - a.s.mtd; }), mx = t[0] ? Math.max(1, t[0].s.mtd) : 1, n = sz === 's' ? 3 : sz === 'm' ? 4 : 9;
      return wt('trophy', 'Team board · MTD') + '<div class="pz-tb' + (sz === 's' ? ' sm' : '') + '">' + t.slice(0, n).map(function (x, i) {
        return '<div class="pz-tr"><em>' + (i + 1) + '</em><span class="nm">' + esc(sz === 's' ? first(x.p.n) : x.p.n) + '</span>' + (sz !== 's' ? '<span class="br"><i style="--v:' + (x.s.mtd / mx).toFixed(3) + '"></i></span>' : '') + '<b>' + x.s.mtd + '</b></div>';
      }).join('') + '</div>';
    }
  };

  /* full views (enlarged panel, or the Full size in the grid) */
  var watchEdit = false, sortBy = 'mtd', compose = false;
  function table(rows, withTeam) {
    var cols = ['today', 'wtd', 'mtd', 'ytd'], L = { today: 'Today', wtd: 'WTD', mtd: 'MTD', ytd: 'YTD' };
    rows = rows.slice().sort(function (a, b) { return b.s[sortBy] - a.s[sortBy]; });
    return '<div class="pz-tbl"><div class="pz-th"><span>Rep</span>' + cols.map(function (c) { return '<button type="button" data-pz="sort:' + c + '" class="' + (c === sortBy ? 'on' : '') + '">' + L[c] + '</button>'; }).join('') + '</div>' +
      rows.map(function (x) { return '<div class="pz-trw">' + av(x.p) + '<span class="nm"><b>' + esc(x.p.n) + '</b>' + (withTeam && x.p.teamName ? '<small>' + esc(x.p.teamName) + '</small>' : '') + '</span>' + cols.map(function (c) { return '<b class="' + (c === sortBy ? 'on' : '') + '">' + x.s[c] + '</b>'; }).join('') + '</div>'; }).join('') + '</div>';
  }
  var FULL = {
    me: function () {
      var s = S.stats; return '<h2>My FP+ ' + demoTag() + '</h2><div class="pz-sts big">' + num(s.today, 'Today') + num(s.wtd, 'Week to date', delta(s.wtd, s.lastWtd)) + num(s.mtd, 'Month to date') + num(s.ytd, 'Year to date') + '</div>' +
        '<div class="pz-chl">Last 30 days</div>' + bars(s.days, 30) + '<p class="pz-note">' + (D.isDemo() ? 'Demo numbers. These become your real FP+ from Pulse once it is connected.' : 'Live from Pulse.') + '</p>';
    },
    watch: function () {
      var h = '<h2>Watch list ' + demoTag() + '<button type="button" class="pz-hb" data-pz="wedit">' + (watchEdit ? ic('check') + 'Done' : ic('plus') + 'Edit') + '</button></h2>';
      if (watchEdit) return h + '<div class="pz-pick" data-pz-pick></div>';
      return h + (S.watch.length ? table(S.watch, true) : '<div class="pz-empty big">' + ic('eye') + '<span>Tap Edit to follow reps</span></div>');
    },
    ann: function () {
      var aud = D.audiences(), h = '<h2>Announcements' + (aud.length ? '<button type="button" class="pz-hb" data-pz="compose">' + (compose ? ic('x') + 'Cancel' : ic('plus') + 'New') + '</button>' : '') + '</h2>';
      if (compose) h += '<form class="pz-cmp" data-pz-form><input name="title" maxlength="80" placeholder="Title" required autocomplete="off"><textarea name="body" rows="4" maxlength="1000" placeholder="Message" required></textarea>' +
        '<div class="pz-cr"><div class="pz-seg" role="radiogroup" aria-label="Send to">' + aud.map(function (a, i) { return '<button type="button" role="radio" aria-checked="' + (i === 0) + '" data-aud="' + a + '">' + (a === 'team' ? (ME.teamName ? ME.teamName + ' team' : 'A team') : D.AUD[a]) + '</button>'; }).join('') + '</div>' +
        '<button type="button" class="pz-urg" role="switch" aria-checked="false">Urgent</button><button type="submit" class="pz-go">' + ic('send') + 'Send</button></div></form>';
      return h + '<div class="pz-feed">' + (S.ann.length ? S.ann.map(function (x) {
        return '<article class="pz-msg' + (x.read ? '' : ' un') + (x.urgent ? ' ur' : '') + '" data-id="' + x.id + '"><header>' + av({ id: x.from, n: x.fromName }) + '<span><b>' + esc(x.fromName) + '</b><small>' + esc(x.fromRole) + ' → ' + esc(x.audName) + ' · ' + ago(x.t) + '</small></span>' + (x.urgent ? '<em>Urgent</em>' : '') + '</header><h3>' + esc(x.title) + '</h3><p>' + esc(x.body) + '</p></article>';
      }).join('') : '<div class="pz-empty big"><span>No announcements yet</span></div>') + '</div>';
    },
    team: function () { return '<h2>Team board ' + demoTag() + '</h2>' + table(S.team, lv() >= 2); }
  };

  function pickRender(box) {
    D.candidates().then(function (ps) {
      var on = {}, byT = {}; S.watch.forEach(function (x) { on[x.p.id] = 1; });
      ps.forEach(function (p) { (byT[p.teamName || 'Other'] = byT[p.teamName || 'Other'] || []).push(p); });
      box.innerHTML = Object.keys(byT).map(function (t) { return '<div class="pz-pg"><div class="pz-pgh">' + esc(t) + '</div><div class="pz-pgl">' + byT[t].map(function (p) {
        return '<button type="button" role="checkbox" aria-checked="' + !!on[p.id] + '" data-pz="watch:' + p.id + '">' + av(p) + '<span>' + esc(p.n) + '</span><i>' + ic('check') + '</i></button>'; }).join('') + '</div></div>'; }).join('');
    });
  }

  /* ---------- widgets on the home grid ---------- */
  var tmpl = $('#secLinks');
  function allowed(w) { return !w.min || lv() >= w.min; }
  function mk(w) {
    var el = document.createElement('div'); el.className = 'wg sec pzw'; el.dataset.k = w.k; el.dataset.n = w.n; el.dataset.d = w.sz;
    var z = {}; try { z = JSON.parse(ls('shpc_wsz') || '{}') || {}; } catch (e) {}
    el.dataset.sz = /^(s|m|l|xl)$/.test(z[w.k]) ? z[w.k] : w.sz;
    el.innerHTML = '<div class="wf"></div>' + ($('.wbig', tmpl) ? $('.wbig', tmpl).outerHTML.replace(/Quick links/g, esc(w.n)) : '') + ($('.wrz', tmpl) ? $('.wrz', tmpl).outerHTML : '') + '<div class="wx"></div>';
    return el;
  }
  var cur = null;   /* key of the widget showing in the enlarged panel */
  function refresh() {
    $$('.pzw', grid).forEach(function (el) { window.SHPW.render(el); var wx = el.querySelector(':scope > .wx'); if (wx) { wx.innerHTML = FULL[el.dataset.k](); var p = $('[data-pz-pick]', wx); if (p) pickRender(p); } });
    if (FULL[cur]) { var wx = $('.wov .wb > .wx'); if (wx) { wx.innerHTML = FULL[cur](); var p = $('[data-pz-pick]', wx); if (p) pickRender(p); } }
  }
  function reload() { return load().then(refresh); }

  function placeWidgets() {
    var faces = window.SHPW && window.SHPW.faces; if (!faces) return;
    Object.keys(FACE).forEach(function (k) { faces[k] = FACE[k]; });
    var first = grid.firstElementChild;
    WDEF.forEach(function (w) { if (!allowed(w)) return; grid.insertBefore(mk(w), first); });
    try { var o = JSON.parse(ls('shpc_order') || 'null'); if (o && window.shpcOrder) window.shpcOrder(o); } catch (e) {}
    var h = hidden(); $$(':scope > .wg', grid).forEach(function (el) { el.hidden = h.indexOf(el.dataset.k) >= 0; });
    refresh(); if (window.shpcFit) window.shpcFit();
    /* the enlarged panel: note which widget is open (its .wx has moved into the panel); announcements count as read once shown */
    var wov = $('.wov'); if (wov && !wov._pz) { wov._pz = 1; new MutationObserver(function () {
      var on = wov.classList.contains('on');
      if (on && !cur) { var el = $$(':scope > .wg', grid).filter(function (x) { return !x.querySelector(':scope > .wx'); })[0]; cur = el ? el.dataset.k : '-'; D.track('w:' + cur); if (cur === 'ann') setTimeout(readAll, 900); }
      else if (!on && cur) { cur = null; if (watchEdit || compose) { watchEdit = compose = false; setTimeout(refresh, 450); } }
    }).observe(wov, { attributes: true, attributeFilter: ['class'] }); }
  }
  function readAll() { var u = S.ann.filter(function (a) { return !a.read; }); if (!u.length) return; Promise.all(u.map(function (a) { return D.markRead(a.id); })).then(function () { return D.announcements(); }).then(function (a) { S.ann = a; $$('.pzw[data-k="ann"]', grid).forEach(window.SHPW.render); }); }

  /* actions inside our widgets (they work in the enlarged panel too, which lives outside the grid) */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-pz]'); if (!b) return; var v = b.dataset.pz.split(':');
    if (v[0] === 'sort') { sortBy = v[1]; refresh(); }
    else if (v[0] === 'wedit') { watchEdit = !watchEdit; refresh(); }
    else if (v[0] === 'compose') { compose = !compose; refresh(); if (compose) setTimeout(function () { var i = $('.pz-cmp input'); if (i) i.focus(); }, 60); }
    else if (v[0] === 'watch') {
      var on = b.getAttribute('aria-checked') === 'true'; b.setAttribute('aria-checked', String(!on));
      D.watchlist().then(function (ids) { ids = ids.filter(function (x) { return x !== v[1]; }); if (!on) ids.push(v[1]); return D.setWatchlist(ids); }).then(load).then(function () { $$('.pzw[data-k="watch"]', grid).forEach(window.SHPW.render); });
    }
  });
  document.addEventListener('click', function (e) {
    var a = e.target.closest('.pz-seg [data-aud]'); if (a) { $$('[data-aud]', a.parentNode).forEach(function (x) { x.setAttribute('aria-checked', String(x === a)); }); return; }
    var u = e.target.closest('.pz-urg'); if (u) u.setAttribute('aria-checked', String(u.getAttribute('aria-checked') !== 'true'));
  });
  document.addEventListener('submit', function (e) {
    var f = e.target.closest('[data-pz-form]'); if (!f) return; e.preventDefault();
    var t = f.title.value.trim(), m = f.body.value.trim(); if (!t || !m) return;
    var aud = ($('[data-aud][aria-checked="true"]', f) || {}).dataset; aud = aud ? aud.aud : 'team';
    var go = $('.pz-go', f); go.disabled = true; go.classList.add('busy');
    D.post({ title: t, body: m, aud: aud, urgent: $('.pz-urg', f).getAttribute('aria-checked') === 'true' }).then(function () {
      compose = false; return reload(); }).then(function () { toast('Sent to ' + (aud === 'team' ? ME.teamName + ' team' : D.AUD[aud].toLowerCase())); });
  });


  function consoleSheet(tab) {
    var tabs = []; if (ME.access.caps.usage) tabs.push(['usage', 'Usage']); if (ME.access.caps.perms) tabs.push(['access', 'Access']);
    if (!tabs.length) return; tab = tab || tabs[0][0];
    var s = sheet(lv() >= 2 ? 'Org & access' : 'My team', (tabs.length > 1 ? '<div class="pz-seg pz-tabs" role="tablist">' + tabs.map(function (t) { return '<button type="button" role="tab" data-tab="' + t[0] + '" aria-checked="' + (t[0] === tab) + '">' + t[1] + '</button>'; }).join('') + '</div>' : '') + '<div class="pz-tab"></div>', 'wide');
    var box = $('.pz-tab', s);
    function go(t) { $$('[data-tab]', s).forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.tab === t)); }); box.innerHTML = '<div class="pz-load"></div>'; (t === 'usage' ? usageView : accessView)(box); }
    s.addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); });
    go(tab);
  }
  function usageView(box) {
    D.usage().then(function (rows) {
      rows = rows.filter(function (r) { return r.p.id !== ME.id; }).sort(function (a, b) { return b.week - a.week; });
      var actT = rows.filter(function (r) { return r.last === D.TODAY; }).length, actW = rows.filter(function (r) { return r.last > D.TODAY - 7; }).length, opens = rows.reduce(function (a, r) { return a + r.week; }, 0);
      var quiet = rows.filter(function (r) { return r.last <= D.TODAY - 7; });
      box.innerHTML = (D.isDemo() ? '<p class="pz-note">Demo history for everyone else. Your own taps on this device are real.</p>' : '') +
        '<div class="pz-kp"><div><b>' + actT + '</b><small>Active today</small></div><div><b>' + actW + '<i>/' + rows.length + '</i></b><small>Active this week</small></div><div><b>' + opens + '</b><small>Opens this week</small></div><div class="' + (quiet.length ? 'warn' : '') + '"><b>' + quiet.length + '</b><small>Quiet 7+ days</small></div></div>' +
        '<div class="pz-ul"><div class="pz-uh"><span>Person</span><span>Last 14 days</span><span>Most used</span><span>Last active</span></div>' + rows.map(function (r) {
          return '<div class="pz-ur' + (r.last <= D.TODAY - 7 ? ' quiet' : '') + '">' + av(r.p) + '<span class="nm"><b>' + esc(r.p.n) + '</b><small>' + esc(r.p.roleName + (r.p.teamName ? ' · ' + r.p.teamName : '')) + '</small></span>' + spark(r.spark) + '<span class="tp">' + esc(APPN[r.top] || '–') + '</span><span class="la">' + dayAgo(r.last) + '</span></div>';
        }).join('') + '</div>';
    });
  }
  function accessView(box) {
    D.allPeople().then(function (ps) {
      ps = ps.filter(function (p) { return p.id !== ME.id; });
      var order = ['admin', 'regional', 'manager', 'rep'];
      ps.sort(function (a, b) { return order.indexOf(a.role) - order.indexOf(b.role) || String(a.teamName).localeCompare(b.teamName) || a.n.localeCompare(b.n); });
      box.innerHTML = '<p class="pz-note">Tap a person to change their role, apps and permissions.</p><div class="pz-acl">' + ps.map(row).join('') + '</div>';
    });
    function row(p) {
      var a = p.access, apps = Object.keys(D.APPS).filter(function (k) { return a.apps[k]; }).length;
      return '<div class="pz-ac" data-u="' + p.id + '"><button type="button" class="pz-ah">' + av(p) + '<span class="nm"><b>' + esc(p.n) + '</b><small>' + esc(p.roleName + (p.teamName ? ' · ' + p.teamName : '')) + (a.custom ? ' · Custom' : '') + '</small></span><span class="pz-apn">' + apps + '/4 apps</span>' + ic('down') + '</button><div class="pz-ab"></div></div>';
    }
    function accBody(p) {
      var a = p.access, t = function (grp, k, n, on) { return '<button type="button" role="switch" class="pz-sw" aria-checked="' + on + '" data-g="' + grp + '" data-k="' + k + '"><span>' + esc(n) + '</span><i></i></button>'; };
      return '<div class="pz-al2"><div class="pz-lb">Role</div><div class="pz-seg" role="radiogroup">' + Object.keys(D.ROLES).map(function (r) { return '<button type="button" role="radio" data-role="' + r + '" aria-checked="' + (r === a.role) + '">' + D.ROLES[r].n + '</button>'; }).join('') + '</div>' +
        '<div class="pz-lb">Apps</div><div class="pz-sws">' + Object.keys(D.APPS).map(function (k) { return t('apps', k, D.APPS[k], a.apps[k]); }).join('') + '</div>' +
        '<div class="pz-lb">Can</div><div class="pz-sws">' + Object.keys(D.CAPS).map(function (k) { return t('caps', k, D.CAPS[k], a.caps[k]); }).join('') + '</div>' +
        (a.custom ? '<button type="button" class="pz-rst">Reset to ' + esc(D.ROLES[a.role].n) + ' defaults</button>' : '') + '</div>';
    }
    box.onclick = function (e) {
      var c = e.target.closest('.pz-ac'); if (!c) return; var uid = c.dataset.u, ab = $('.pz-ab', c);
      if (e.target.closest('.pz-ah')) { var open = !c.classList.contains('on'); $$('.pz-ac.on', box).forEach(function (x) { x.classList.remove('on'); }); if (open) { D.person(uid).then(function (p) { ab.innerHTML = accBody(p); c.classList.add('on'); }); } return; }
      var ch = null, sw = e.target.closest('.pz-sw'), rl = e.target.closest('[data-role]');
      if (sw) { var on = sw.getAttribute('aria-checked') !== 'true'; sw.setAttribute('aria-checked', String(on)); ch = D.access(uid).then(function (a) { var o = {}; o[sw.dataset.g] = Object.assign({}, a[sw.dataset.g]); o[sw.dataset.g][sw.dataset.k] = on; return D.setAccess(uid, o); }); }
      else if (rl) ch = D.setAccess(uid, { role: rl.dataset.role, apps: undefined, caps: undefined });
      else if (e.target.closest('.pz-rst')) ch = D.setAccess(uid, null);
      if (ch) ch.then(function () { return D.person(uid); }).then(function (p) { var n = document.createElement('div'); n.innerHTML = row(p); var nr = n.firstChild; $('.pz-ab', nr).innerHTML = accBody(p); nr.classList.add('on'); c.replaceWith(nr); D.track('perm'); });
    };
  }

  /* ---------- gear menu: who is signed in, the console, switch and sign out ---------- */
  function menu() {
    var gm = $('.gmenu'); if (!gm || $('.pz-who', gm)) return;
    var who = document.createElement('div'); who.className = 'pz-who'; who.innerHTML = av(ME) + '<span><b>' + esc(ME.n) + '</b><small>' + esc(ME.roleName + (ME.teamName ? ' · ' + ME.teamName : '')) + (D.isDemo() ? ' · Demo' : '') + '</small></span>';
    gm.insertBefore(who, gm.firstChild);
    var items = [];
    if (ME.access.caps.usage || ME.access.caps.perms) items.push(['console', 'chart', lv() >= 2 ? 'Org & access' : 'My team']);
    if (D.isDemo()) items.push(['switch', 'swap', 'Switch person']);
    items.push(['out', 'out', 'Sign out']);
    items.forEach(function (it) { var b = document.createElement('button'); b.setAttribute('role', 'menuitem'); b.dataset.pm = it[0]; b.innerHTML = '<span class="mi">' + ic(it[1]) + '</span>' + it[2]; gm.appendChild(b); });
    gm.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pm]'); if (!b) return; var g = $('.gear'); if (g) g.click();
      if (b.dataset.pm === 'console') setTimeout(consoleSheet, 120);
      else D.signOut().then(function () { location.reload(); });
    });
  }

  /* ---------- app tiles: locked when an app is turned off for this person; every open is counted ---------- */
  function locks() {
    $$('.cards > .card[data-k]').forEach(function (c) { var k = c.dataset.k, off = k in ME.access.apps && !ME.access.apps[k]; c.classList.toggle('pz-lock', off);
      var b = $(':scope > .pz-lk', c); if (off && !b) { b = document.createElement('span'); b.className = 'pz-lk'; b.innerHTML = ic('lock'); c.appendChild(b); } else if (!off && b) b.remove(); });
  }
  addEventListener('click', function (e) {
    var c = e.target.closest && e.target.closest('.cards > .card[data-k]'); if (!c || !ME || body.classList.contains('wedit')) return;
    if (c.classList.contains('pz-lock')) { e.preventDefault(); e.stopPropagation(); toast((D.APPS[c.dataset.k] || 'This app') + ' is off for you. Ask your manager.'); return; }
    D.track(c.dataset.k);
  }, true);

  /* ---------- start ---------- */
  function boot(me) {
    ME = me; body.classList.add('pz-in-ok');
    locks(); menu(); D.track('home');
    load().then(function () {
      placeWidgets(); addRm();
      var urg = S.ann.filter(function (a) { return a.urgent && !a.read; })[0];
      if (urg) setTimeout(function () { toast('📣 ' + urg.title, 'Open', function () { window.shpcWidget && shpcWidget.open('ann'); }); }, 1400);
    });
    /* new day, new numbers; the app may sit open for hours */
    setInterval(function () { if (!document.hidden) reload(); }, 5 * 60e3);
  }
  D.session().then(function (me) { if (me) boot(me); else signInScreen().then(boot); });
})();
