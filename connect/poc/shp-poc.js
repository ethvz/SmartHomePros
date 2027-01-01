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
  var ON = true;   /* sign-in is on for everyone (was an opt-in preview) */
  /* ---------- little pieces ---------- */
  var IC = {
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>', rep: '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 9M20 4v5h-5M20 12a8 8 0 0 1-13.7 5.6L4 15M4 20v-5h5"/>',
    bolt: '<path d="M13 2L4.5 13.5H12L11 22l8.5-11.5H12z"/>', eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    mega: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>', trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
    door: '<path d="M5 21h14M7 21V4.5A1.5 1.5 0 0 1 8.5 3h7A1.5 1.5 0 0 1 17 4.5V21"/><path d="M14 12.5h.01"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', up: '<path d="M7 14l5-5 5 5"/>', down: '<path d="M7 10l5 5 5-5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M5 12.5l4.5 4.5L19 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 4.5a3 3 0 0 1 0 6M21 20a6 6 0 0 0-4-5.6"/>', out: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
    swap: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>', chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', cal: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', chev: '<path d="M9 5l7 7-7 7"/>', sort: '<path d="M4 7h11M4 12h7M4 17h4M17 9v9M14 15l3 3 3-3"/>', trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
    clip: '<path d="M20 11.5l-7.8 7.8a5 5 0 0 1-7.1-7.1l8.3-8.3a3.4 3.4 0 0 1 4.8 4.8l-8.3 8.3a1.7 1.7 0 0 1-2.4-2.4l7.6-7.6"/>',
    img: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-9 9"/>', doc: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z"/>', flag: '<path d="M5.5 21V4M5.5 4.5H17l-2.2 4 2.2 4H5.5"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5A8 8 0 1 1 21 12z"/>', bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
    bug: '<rect x="7.5" y="7" width="9" height="13" rx="4.5"/><path d="M12 7v13M9 7a3 3 0 0 1 6 0M3.5 13h4M16.5 13h4M5 8l3 2M19 8l-3 2M5 19l3-2M19 19l-3-2"/>', alert: '<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.5h.01"/>',
    fit: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
    pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
    camera: '<path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.6"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M16.5 6.5l2.5 2.5M14 9l2 2"/>'
  };
  IC.undo = '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/>';
  function ic(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC[k] + '</svg>'; }
  function initials(n) { return String(n || '?').split(' ').map(function (w) { return w[0]; }).slice(0, 2).join(''); }
  function hue(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function av(p, cls) { var ph = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.av || '');
    return '<span class="pz-av' + (cls ? ' ' + cls : '') + (ph ? ' ph' : '') + '" style="--h:' + hue(p.id) + '">' + (ph ? '<img src="' + p.av + '" alt="" draggable="false">' : esc(initials(p.n))) + '</span>'; }
  function ago(t) { var m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'now' : m < 60 ? m + 'm' : m < 1440 ? Math.round(m / 60) + 'h' : Math.round(m / 1440) + 'd'; }
  function dayAgo(d) { var n = D.TODAY - d; return d < 0 ? 'Never' : n === 0 ? 'Today' : n === 1 ? 'Yesterday' : n + ' days ago'; }
  function first(n) { return String(n).split(' ')[0]; }
  var demoTag = function () { return D.isDemo() ? '<em class="pz-dm">Sample</em>' : ''; };
  function wt(i, t) { return '<div class="wt">' + ic(i) + '<span>' + esc(t) + '</span>' + demoTag() + '</div>'; }
  var APPN = { pitch: 'Fast Pitch', recruit: 'Fast Recruit', pulse: 'Pulse', book: 'Conveyour', home: 'Dashboard', signin: 'Sign-in', post: 'Announcement' };

  /* ---------- calendar: Subscribe (real, for everyone). The feed is live: Supabase function shp-ics = the built-in dates
     (connect/cal-base.json, tools/ics.py) + what admins add or remove in the app; ?div= adds your division's events ---------- */
  (function () {
    var lg = $('#secCal .lg'); if (!lg) return;
    var FEED0 = 'https://clnfoxrdymusstlmiepi.supabase.co/functions/v1/shp-ics', FEED = FEED0, WC = '';
    var b = document.createElement('button'); b.type = 'button'; b.className = 'pz-sub-b'; b.innerHTML = ic('plus') + '<span>Add to my calendar</span>'; lg.parentNode.insertBefore(b, lg.nextSibling);
    /* Recently deleted (in the open calendar card, for people who removed something in the last 30 days: html.shp-caltr, index.html) */
    var tb = document.createElement('button'); tb.type = 'button'; tb.className = 'pz-trb'; tb.innerHTML = ic('trash') + '<span>Recently deleted</span>'; b.parentNode.insertBefore(tb, b.nextSibling);
    tb.addEventListener('click', function (e) { e.stopPropagation(); if (window.shpcCalTrash) shpcCalTrash(); });
    var row = function (k, i, t, s) { return '<button type="button" data-cs="' + k + '"><span class="gi">' + i + '</span><span class="gt"><b>' + t + '</b><small>' + s + '</small></span><span class="ga">' + ic('plus') + '</span></button>'; };
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      var m = window.SHPData && SHPData.me && SHPData.me(); FEED = FEED0 + (m && (m.realTeam || m.team) ? '?div=' + encodeURIComponent(m.realTeam || m.team) : '');   /* (their own division: a calendar subscription outlives a division preview) */ WC = FEED.replace(/^https?:/, 'webcal:');
      /* their private key: the feed then also carries their leaders' "My organization" events (role tiers step 3). It comes in
         while the sheet opens; until then (or with no database update yet) the link is the plain one */
      var f0 = FEED; if (m && SHPData.calKey) SHPData.calKey().then(function (k) { if (k && FEED === f0) { FEED = f0 + (f0.indexOf('?') < 0 ? '?' : '&') + 'k=' + encodeURIComponent(k); WC = FEED.replace(/^https?:/, 'webcal:'); } });
      var s = sheet('Subscribe', '<p class="pz-note" style="margin:0 4px 14px">Season dates, incentives, blitzes and pay dates in your own calendar. Anything added here shows there too.</p><div class="pz-gal">' +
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
  /* ---------- widgets everyone has (Door tracker, Calendar, Who to call) and the ones signed-in people add ---------- */
  var ME = null;
  var WDEF = [
    { k: 'me', n: 'My FP+', sz: 'm', i: 'bolt', d: 'Today, week, month and year' },
    { k: 'watch', n: 'Watch list', sz: 'm', i: 'eye', d: 'Reps you follow' },
    { k: 'ann', n: 'Announcements', sz: 'm', i: 'mega', d: 'From your leadership' },
    { k: 'team', n: 'Team board', sz: 'm', i: 'trophy', d: 'Your org, ranked', min: 1 },
    { k: 'forum', n: 'Forum', sz: 'l', i: 'chat', d: 'Ask the team, answer each other' }
  ];
  var OLD = { pitch: ['bolt', 'Win the door'], recruit: ['users', 'Show them the opportunity'], pulse: ['chart', 'Your numbers'], book: ['play', 'Training videos'], doors: ['door', 'Knocks, goals and past days'], cal: ['cal', 'Season dates'], calls: ['users', 'Support numbers'], res: ['doc', 'Apps, documents and HR'] };
  var HIDE_K = function () { return 'shpc_whide2' + (ME ? '_' + ME.id : ''); };
  /* everyone gets Calendar and Who to call; the other widgets are for admins and up, off the screen until they add them (+) */
  var EVERY = ['doors', 'cal', 'calls', 'forum', 'res'];   /* (the Forum widget is for everyone too; res: the Resources widget, connect/resources.js, for everyone who has Resources) */
  function extraKeys() { var a = $$(':scope > .wg', grid).map(function (el) { return el.dataset.k; }).concat(WDEF.map(function (w) { return w.k; }));
    return a.filter(function (k, i) { return EVERY.indexOf(k) < 0 && a.indexOf(k) === i; }); }
  /* a Tool an owner turned off for this person (Admin > People > Tools): its widget is never on the screen or in the + list */
  function toolOff(k) { if (k === 'res') return !D.can('res'); if (ME) return !D.toolOn(k) || (k === 'ann' && !D.can('ann')); var g = null; try { g = JSON.parse(localStorage.getItem('shp_gate') || 'null'); } catch (e) {} return !!(D.TOOLS[k] && g && g.apps && g.apps[k] === false); }
  function hidden() { var h = hiddenOwn(); Object.keys(D.TOOLS).concat(['ann', 'res']).forEach(function (k) { if (toolOff(k) && h.indexOf(k) < 0) h.push(k); }); return h; }
  function hiddenOwn() {
    var h = null; try { h = JSON.parse(ls(HIDE_K()) || 'null'); } catch (e) {}
    var admin = !!ME && lv() >= 2;
    if (!Array.isArray(h)) h = admin ? extraKeys() : [];
    if (!admin) extraKeys().forEach(function (k) { if (h.indexOf(k) < 0) h.push(k); });
    return h;
  }
  function setHidden(a) { var own = hiddenOwn(); ls(HIDE_K(), JSON.stringify(a.filter(function (k) { return !toolOff(k) || own.indexOf(k) >= 0; }))); }   /* (a Tool that is off is not saved as hidden by the person: it comes back when turned on) */
  /* ---------- edit home screen: remove (−) and add (+) widgets ---------- */
  /* every tile that can be taken off: the widgets and the four apps (in their block or among the widgets) */
  function tiles() { return $$(':scope > .wg', grid).concat($$('main .card[data-k]')); }
  function isApp(el) { return el.classList.contains('card'); }
  function addRm() { tiles().forEach(function (el) { if ($(':scope > .pz-rm', el)) return; var b = document.createElement(isApp(el) ? 'span' : 'button'); if (isApp(el)) b.setAttribute('role', 'button'); else b.type = 'button'; b.className = 'pz-rm'; b.setAttribute('aria-label', 'Remove ' + (el.dataset.n || '')); b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 12h12"/></svg>'; el.appendChild(b); }); }
  function remove(el) {
    var k = el.dataset.k, h = hidden(); if (h.indexOf(k) < 0) h.push(k); setHidden(h);
    el.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.6)', opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.4,0,.2,1)' }).onfinish = function () { el.hidden = true; if (isApp(el) && ME) locks(); if (window.shpcFit) window.shpcFit(); };
    toast((el.dataset.n || 'Widget') + ' removed', 'Undo', function () { show(k, true); });
  }
  /* an added widget goes to the bottom of the screen (Undo puts a removed one back where it was) */
  function show(k, keep) {
    var el = tiles().filter(function (x) { return x.dataset.k === k; })[0]; if (!el) return; setHidden(hidden().filter(function (x) { return x !== k; }));
    el.hidden = false; if (isApp(el)) { if (ME) locks(); if (window.shpcPlay) shpcPlay(); } if (!keep && el.parentNode === grid) grid.insertBefore(el, plus.parentNode === grid ? plus : null); window.SHPW.render(el); if (window.shpcFit) window.shpcFit();
    el.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
    if (window.shpcSave) shpcSave();
    el.scrollIntoView({ behavior: 'smooth', block: keep ? 'center' : 'end' });
  }
  /* window capture runs before the home screen's own hold-and-drag handlers, so the − button is never a drag */
  addEventListener('pointerdown', function (e) { if (body.classList.contains('wedit') && e.target.closest && e.target.closest('.pz-rm')) e.stopPropagation(); }, true);
  addEventListener('click', function (e) { var b = body.classList.contains('wedit') && e.target.closest && e.target.closest('.pz-rm'); if (!b) return; e.preventDefault(); e.stopPropagation(); remove(b.parentNode); }, true);
  (function () {
    var rs = $('.rbar .rreset'); if (!rs) return;
    rs.addEventListener('click', function () { var was = ls(HIDE_K()); window.shpcUnhide = function () { ls(HIDE_K(), was); var h = hidden(); tiles().forEach(function (el) { el.hidden = h.indexOf(el.dataset.k) >= 0; }); if (ME) locks(); };   /* (Undo takes off again what was off) */
      ls(HIDE_K(), null); var h = hidden(); tiles().forEach(function (el) { el.hidden = h.indexOf(el.dataset.k) >= 0; });   /* (back to what a new person starts with) */ if (ME) locks(); if (window.shpcFit) window.shpcFit(); });
  })();
  /* the + tile: always the last tile on the grid, only in edit mode; opens the list of widgets that are not on the screen */
  var plus = document.createElement('button'); plus.type = 'button'; plus.className = 'pz-plus'; plus.setAttribute('aria-label', 'Add widget');
  plus.innerHTML = '<i><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></i><span>Add widget</span>';
  function plusLast() { if (grid.lastElementChild !== plus) grid.appendChild(plus); }
  plusLast(); new MutationObserver(plusLast).observe(grid, { childList: true });
  addEventListener('pointerdown', function (e) { if (body.classList.contains('wedit') && e.target.closest && e.target.closest('.pz-plus')) e.stopPropagation(); }, true);
  addEventListener('click', function (e) { if (!(body.classList.contains('wedit') && e.target.closest && e.target.closest('.pz-plus'))) return; e.preventDefault(); e.stopPropagation(); gallery(); }, true);
  /* widgets taken off the screen stay off, and every tile gets its − (signed-in people get their own list once they sign in) */
  (function () { var h = hidden(); tiles().forEach(function (el) { el.hidden = h.indexOf(el.dataset.k) >= 0; }); addRm(); })();
  function gallery() {
    var h = hidden(), list = tiles().filter(function (el) { return h.indexOf(el.dataset.k) >= 0 && !toolOff(el.dataset.k) && !el.classList.contains('pz-lock') && (isApp(el) || EVERY.indexOf(el.dataset.k) >= 0 || (ME && lv() >= 2)); });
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
    /* the keyboard (and VoiceOver) starts in the sheet, on the panel itself so iOS shows no keyboard, and goes back where it was after */
    var from = document.activeElement, pn = $('.pn', s); pn.tabIndex = -1; s._from = from && from !== body ? from : null;
    body.appendChild(s); requestAnimationFrame(function () { s.classList.add('on'); if (!s.contains(document.activeElement)) pn.focus({ preventScroll: true }); });
    try { window.SHPNav && SHPNav.sheet && SHPNav.sheet(true); } catch (e) {}
    s.addEventListener('click', function (e) { if (s.classList.contains('pz-must')) return; if (e.target.closest('.x')) askClose(s); else if (e.target.classList.contains('scrim') && !typed(s)) closeSheet(s); });
    typing(s); return s;
  }
  /* a form with something typed in it is never thrown away by one tap: a tap outside does nothing, and the X or Escape asks once in the title */
  function typing(s) { var on = function (e) { if (e.target.closest('form')) s._typed = 1; }; s.addEventListener('input', on); s.addEventListener('change', on); s.addEventListener('submit', function () { s._typed = 0; }); }
  function typed(s) { return !!s._typed || $$('form .pz-err.on', s).some(function (x) { return x.offsetWidth; }); }   /* (sent but refused: still not saved) */
  function askClose(s) {
    if (!typed(s) || s._ask) return closeSheet(s);
    var h = $('.hd h2', s), t = h.textContent; h.textContent = 'Tap again to discard'; h.classList.add('ask'); h.setAttribute('role', 'alert');
    s._ask = setTimeout(function () { s._ask = 0; h.textContent = t; h.classList.remove('ask'); h.removeAttribute('role'); }, 3000);
  }
  window.shpcSheetAsk = { typing: typing, typed: typed, close: askClose };   /* (connect/resources.js's editor is a sheet of its own) */
  function closeSheet(s) { var a = document.activeElement; s.classList.remove('on'); if (s._from && s._from.isConnected && (!a || a === body || s.contains(a))) s._from.focus({ preventScroll: true }); try { window.SHPNav && SHPNav.sheet && SHPNav.sheet(false); } catch (e) {} setTimeout(function () { s.remove(); }, 420); }
  addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (window.shpcForum && shpcForum.isOpen()) return;   /* (a reported post open over the Admin page) */
    var v = $('.soc-v.on'); if (v) { $('.x', v).click(); return; }   /* (an open post is over the library) */
    var s = $$('.pz-sh.on').pop(); if (s && !s.classList.contains('pz-must')) askClose(s); } });

  if (!ON) return;
  body.classList.add('pz');

  /* ---------- sign in / create account ---------- */
  function fmtPhone(v) { var d = String(v).replace(/\D/g, '').replace(/^1(?=\d{10})/, '').slice(0, 10); return d.length < 4 ? d : d.length < 7 ? '(' + d.slice(0, 3) + ') ' + d.slice(3) : '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6); }
  function field(name, label, type, ac, extra) {
    return '<label class="pz-fl"><span>' + label + '</span><input name="' + name + '" type="' + type + '" autocomplete="' + ac + '" autocapitalize="' + (type === 'text' && /^(name|first|last)$/.test(name) ? 'words' : 'off') + '" autocorrect="off" spellcheck="false"' + (extra || '') + '>' +
      (type === 'password' ? '<button type="button" class="pz-eye" aria-label="Show password">' + ic('eye') + '</button>' : '') + '</label>';
  }
  /* first and last name side by side, both required (Ethan, 2026-12-16; saved together as one "First Last" name, shp-data.js nameCheck) */
  function nameFields() { return '<div class="pz-nm2">' + field('first', 'First name', 'text', 'given-name', ' maxlength="30"') + field('last', 'Last name', 'text', 'family-name', ' maxlength="40"') + '</div>'; }
  function signInScreen(mode) {
    var el = document.createElement('div'); el.className = 'pz-in'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Sign in');
    el.innerHTML = '<div class="pz-ic"><img src="connect/shp-mark.png?v=3" alt="" draggable="false"><h1>Smart Home Pros</h1><p class="pz-tag"></p><form class="pz-f" novalidate></form>' +
      (D.server() ? '' : '<p class="pz-loc">' + ic('lock') + '<span>Preview: accounts are saved on this device until the team server is connected.</span></p>') + '</div>';
    body.appendChild(el); requestAnimationFrame(function () { el.classList.add('on'); });
    var f = $('.pz-f', el), tag = $('.pz-tag', el), email = '', again = null, how = 'signin', BADGEF = field('badge', 'Badge ID', 'text', 'off', ' maxlength="20" placeholder="Your Vivint badge ID"');
    var V = {
      /* No passwords (Ethan, Dec 17 2026): the Vivint email, then a 6-digit code sent to that inbox */
      in: ['Sign in to your tools, numbers and messages.', '<div class="pz-okta">' + ic('lock') + '<p><b>No password.</b> Enter your Vivint email and we email you a 6-digit code. This is not your Vivint Okta login. No account yet? <button type="button" data-v="up">Create one</button></p></div>' + field('email', 'Vivint email', 'email', 'username', ' inputmode="email" placeholder="you@vivint.com"') +
        '<p class="pz-err" role="alert"></p><button type="submit" class="pz-go2">Email me a code</button>' +
        '<div class="pz-or"><span>New here?</span></div><button type="button" class="pz-alt" data-v="up">Create an account</button>' + (PUBLIC_SITE ? '<button type="button" class="pz-lnk" data-pub>Back to smarthomepros.com</button>' : '')],
      up: ['Create your account. It takes a minute.', nameFields() + field('email', 'Vivint email', 'email', 'email', ' inputmode="email" placeholder="you@vivint.com"') + field('phone', 'Phone', 'tel', 'tel', ' inputmode="tel" placeholder="(801) 555-0123"') + BADGEF +
        '<div class="pz-fl"><span>Sales division</span><div class="pz-div" role="radiogroup" aria-label="Sales division">' + D.TEAMS.map(function (t) { return '<button type="button" role="radio" aria-checked="false" data-div="' + t.id + '">' + esc(t.n) + '</button>'; }).join('') + '</div></div>' +
        '<p class="pz-err" role="alert"></p><button type="submit" class="pz-go2">Create account</button><button type="button" class="pz-lnk" data-v="in">I already have an account</button>'],
      code: ['', '<div class="pz-msg2">' + ic('send') + '<b>Check your email</b><span></span></div><label class="pz-fl"><span>Code from the email</span><input name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="6-digit code" class="pz-code"></label>' +
        '<p class="pz-err" role="alert"></p><button type="submit" class="pz-go2">Continue</button><button type="button" class="pz-lnk" data-resend>Send a new code</button><button type="button" class="pz-lnk" data-v="in">Back to sign in</button>'],
      /* iPhone / iPad in Safari (Ethan, Dec 18 2026: "people are being logged out repeatedly to verify"): iOS keeps the Home Screen
         app's saved sign-in apart from Safari's, so signing in here and then adding the app meant a second emailed code. The Home
         Screen steps come first; signing in here stays one tap away. */
      hs: ['Add the app to your Home Screen first.', '<div class="pz-okta">' + ic('lock') + '<p><b>Sign in once, in the app.</b> The Home Screen app keeps its own sign-in, so add it first and sign in there.</p></div>' +
        '<ol class="pz-a2s pz-hs">' + a2Steps(platform()).map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ol>' +
        '<button type="button" class="pz-alt" data-v="in">Sign in here in ' + (/CriOS/.test(navigator.userAgent) ? 'Chrome' : 'Safari') + ' instead</button>' + (PUBLIC_SITE ? '<button type="button" class="pz-lnk" data-pub>Back to smarthomepros.com</button>' : '')],
      badge: ['Add your Vivint badge ID to finish your account.', BADGEF + '<p class="pz-err" role="alert"></p><button type="submit" class="pz-go2">Continue</button>']
    };
    function show(v, note) {
      mode = v; tag.textContent = V[v][0]; f.innerHTML = V[v][1]; f.dataset.mode = v;
      if (note) { var s = $('.pz-msg2 span', f), e = $('.pz-err', f); if (s) s.textContent = note; else if (e) { e.textContent = note; e.classList.add('on'); } }
      var em = $('[name=email]', f); if (em && email) em.value = email;
      f.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    function fail(m) { var e = $('.pz-err', f); if (e) { e.textContent = m; e.classList.add('on'); e.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], { duration: 240 }); } }
    function busy(on, label) { var b = $('.pz-go2', f); if (!b) return; if (on) { b._t = b.textContent; b.textContent = label; b.setAttribute('aria-busy', 'true'); } else { b.textContent = b._t || b.textContent; b.removeAttribute('aria-busy'); } }
    var HSF = !mode && D.server() && !INSTALLED && !D.removed && !ls('shpc_hsweb') && /^(iphone|ipad)$/.test(platform());   /* (shpc_hsweb: this browser chose to sign in here, so it is not asked again) */
    show(mode || (HSF ? 'hs' : 'in'), D.removed ? 'Your access has been removed. Talk to your manager.' : '');
    return new Promise(function (done) {
      function finish(me) { el.classList.remove('on'); setTimeout(function () { el.remove(); }, 450); done(me); }
      el.addEventListener('click', function (e) {
        if (e.target.closest('[data-pub]')) { publicSite(); return; }
        var rs = e.target.closest('[data-resend]'); if (rs) { if (rs.disabled) return; rs.disabled = true; rs.textContent = 'Sending…';
          (again ? again() : Promise.reject(new Error('Go back and enter your email again'))).then(function () { var n = 60, t = setInterval(function () { if (!rs.isConnected || --n <= 0) { clearInterval(t); rs.disabled = false; rs.textContent = 'Send a new code'; } else rs.textContent = 'New code sent · again in ' + n + 's'; }, 1000); rs.textContent = 'New code sent'; var s = $('.pz-msg2 span', f); if (s) s.textContent = 'A new code is on its way to ' + email.trim() + '.'; },
            function (x) { rs.disabled = false; rs.textContent = 'Send a new code'; fail(x.message); }); return; }
        var v = e.target.closest('[data-v]'); if (v) { var em = $('[name=email]', f); if (em) email = em.value; if (mode === 'hs') { ls('shpc_hsweb', '1'); D.track('a2hs:web'); } show(v.dataset.v); return; }
        var d = e.target.closest('[data-div]'); if (d) { $$('[data-div]', f).forEach(function (x) { x.setAttribute('aria-checked', String(x === d)); }); return; }
        var eye = e.target.closest('.pz-eye'); if (eye) { var i = eye.previousElementSibling, on = i.type === 'password'; i.type = on ? 'text' : 'password'; eye.classList.toggle('on', on); eye.setAttribute('aria-label', on ? 'Hide password' : 'Show password'); }
      });
      f.addEventListener('input', function (e) { if (e.target.name === 'phone') e.target.value = fmtPhone(e.target.value);
        if (e.target.name === 'code') { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10); if (e.target.value.length === 6 && !$('.pz-go2[aria-busy]', f)) setTimeout(function () { if (e.target.value.length === 6) f.requestSubmit ? f.requestSubmit() : $('.pz-go2', f).click(); }, 150); } var er = $('.pz-err.on', f); if (er) er.classList.remove('on'); });
      f.addEventListener('submit', function (e) {
        e.preventDefault(); if ($('.pz-go2[aria-busy]', f)) return;
        var val = function (n) { var i = f.elements[n]; return i ? i.value : ''; }; email = val('email') || email;
        if (mode === 'in') { busy(true, 'Sending…'); email = val('email'); how = 'signin'; again = function () { return D.signIn(email); };
          again().then(function (r) { if (r.me) finish(r.me); else show('code', 'We sent a 6-digit code to ' + email.trim() + '. Enter it here to sign in. It can take a few minutes to arrive.'); },
            function (x) { busy(false); if (x.noacct) show('up', x.message); else fail(x.message); }); }
        else if (mode === 'up') {
          var div = ($('[data-div][aria-checked="true"]', f) || { dataset: {} }).dataset.div;
          var form = { first: val('first'), last: val('last'), email: val('email'), phone: val('phone'), badge: val('badge'), division: div }, m = D.check(form); if (m) { fail(m); return; }
          busy(true, 'Creating account…');
          how = 'signup'; again = function () { return D.signUp(form); };
          again().then(function (r) { if (r.me) finish(r.me); else { email = form.email; show('code', 'We sent a 6-digit code to ' + form.email.trim() + '. Enter it here to finish. It can take a few minutes to arrive.'); } }, function (x) { busy(false); fail(x.message); });
        }
        else if (mode === 'code') { busy(true, 'Checking…'); D.verifyEmail(email, val('code'), how).then(function (me) { finish(me); }, function (x) { busy(false); fail(x.message); }); }
        else if (mode === 'badge') { busy(true, 'Saving…'); D.setBadge(val('badge')).then(finish, function (x) { busy(false); fail(x.message); }); }
      });
    });
  }

  /* ---------- state ---------- */
  var S = { stats: null, watch: [], ann: [], team: [], forum: [] };
  function lv() { return D.ROLES[ME.access.role].lv; }
  function load() {
    return Promise.all([D.stats(ME.id), D.watchlist(), D.announcements(), lv() >= 1 ? D.people() : Promise.resolve([]), D.forum().then(null, function () { return []; })]).then(function (r) {
      S.forum = r[4] || []; if (window.shpcForumNotif) shpcForumNotif(); S.stats = r[0]; S.ann = r[2]; try { if (window.__annDb) window.__annDb(S.ann, D.annAll()); } catch (x) {} annTrashLoad();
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
    forum: function (sz) {
      /* the hottest posts (connect/forum.js opens the page; a row opens its post) */
      var l = S.forum.slice().sort(function (a, b) { return (b.score - a.score) + (b.t - a.t) / 432e5; }), n = sz === 's' ? 1 : sz === 'm' ? 3 : 7, wt = function (i, t) { return '<div class="wt">' + ic(i) + '<span>' + esc(t) + '</span></div>'; };   /* (real posts: no Sample tag) */
      if (sz === 's') return wt('chat', 'Forum') + '<div class="pz-big"><b>' + S.forum.length + '</b><small>' + (S.forum.length === 1 ? 'Post' : 'Posts') + '</small></div>' + (l[0] ? '<div class="pz-sub ell">' + esc(l[0].title) + '</div>' : '');
      if (!l.length) return wt('chat', 'Forum') + '<div class="pz-empty">' + ic('plus') + '<span>Ask the first question</span></div>';
      return wt('chat', 'Forum') + '<div class="pz-fml">' + l.slice(0, n).map(function (x) {
        return '<div class="pz-fmr" data-wa="fp:' + x.id + '"><b class="' + (x.score < 0 ? 'neg' : '') + '">' + x.score + '</b><span><b>' + esc(x.title) + '</b><small>' + esc(first(x.by.n)) + ' · ' + x.n + (x.n === 1 ? ' comment' : ' comments') + ' · ' + ago(x.t) + '</small></span></div>';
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
        '<div class="pz-chl">Last 30 days</div>' + bars(s.days, 30) + '<p class="pz-note">' + (D.isDemo() ? 'Sample numbers. These become your real FP+ from Pulse once it is connected.' : 'Live from Pulse.') + '</p>';
    },
    watch: function () {
      var h = '<h2>Watch list ' + demoTag() + '<button type="button" class="pz-hb" data-pz="wedit">' + (watchEdit ? ic('check') + 'Done' : ic('plus') + 'Edit') + '</button></h2>';
      if (watchEdit) return h + '<div class="pz-pick" data-pz-pick></div>';
      return h + (S.watch.length ? table(S.watch, true) : '<div class="pz-empty big">' + ic('eye') + '<span>Tap Edit to follow reps</span></div>');
    },
    ann: function () {
      var aud = D.audiences(), h = '<h2>Announcements' + (aud.length ? '<button type="button" class="pz-hb" data-pz="compose">' + (compose ? ic('x') + 'Cancel' : ic('plus') + 'New') + '</button>' : '') + '</h2>';
      if (compose) h += '<form class="pz-cmp" data-pz-form><input name="title" maxlength="80" placeholder="Title" required autocomplete="off"><textarea name="body" rows="4" maxlength="1000" placeholder="Message" required></textarea>' +
        '<div class="pz-cr"><div class="pz-seg" role="radiogroup" aria-label="Send to">' + aud.map(function (a, i) { return '<button type="button" role="radio" aria-checked="' + (i === 0) + '" data-aud="' + a.k + '">' + esc(a.n) + '</button>'; }).join('') + '</div>' +
        '<button type="button" class="pz-urg" role="switch" aria-checked="false">Urgent</button><button type="submit" class="pz-go">' + ic('send') + 'Send</button></div></form>';
      return h + '<div class="pz-feed">' + (S.ann.length ? S.ann.map(function (x) {
        return '<article class="pz-msg' + (x.read ? '' : ' un') + (x.urgent ? ' ur' : '') + '" data-id="' + x.id + '"><header>' + av({ id: x.from, n: x.fromName }) + '<span><b>' + esc(x.fromName) + '</b><small>' + (x.fromRole ? esc(x.fromRole) + ' → ' : '') + esc(x.audName) + ' · ' + ago(x.t) + '</small></span>' + (x.urgent ? '<em>Urgent</em>' : '') + '</header><h3>' + esc(x.title) + '</h3><p>' + esc(x.body) + '</p>' + files(x.files) + '</article>';
      }).join('') : '<div class="pz-empty big"><span>No announcements yet</span></div>') + '</div>';
    },
    team: function () { return '<h2>Team board ' + demoTag() + '</h2>' + table(S.team, lv() >= 2); },
    forum: function () { return ''; }   /* (never enlarged: the widget opens the Forum page, index.html openOv) */
  };
  /* the Forum page loaded or changed its posts (connect/forum.js): the widget follows */
  window.shpcForumNotif = function () { if (window.shpcForum && shpcForum.notif) shpcForum.notif.start(); };
  window.shpcForumChanged = function (l) { S.forum = l || []; if (window.SHPW) $$('.pzw[data-k="forum"]', grid).forEach(window.SHPW.render); };

  /* attachments on a post: photos as thumbnails, other files as chips; each opens in a new tab */
  function safeUrl(u) { return /^(https:\/\/|data:(image|video|application|text)\/)/.test(u || '') ? u : ''; }
  function files(l) {
    l = (l || []).filter(function (f) { return f && safeUrl(f.u); }); if (!l.length) return '';
    return '<div class="pz-att">' + l.map(function (f) { var u = esc(safeUrl(f.u));
      return /^image\//.test(f.ty) ? '<a class="pz-ati" href="' + u + '" target="_blank" rel="noopener" aria-label="' + esc(f.n) + '"><img src="' + u + '" alt="" loading="lazy"></a>'
        : '<a class="pz-chip pz-atf" href="' + u + '" target="_blank" rel="noopener" download="' + esc(f.n) + '">' + ic('doc') + '<span>' + esc(f.n) + '</span></a>'; }).join('') + '</div>';
  }
  /* ---------- New announcement (admins and up): the + beside All announcements ---------- */
  function shrink(f) {   /* photos: at most 1600 px (1200 when kept on this device only), as JPEG; everything else as is (every phone downloads each photo once: keep them small) */
    var max = D.server() && !D.art ? 1600 : 1200;
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(f.type)) return Promise.resolve({ blob: f, name: f.name, type: f.type, size: f.size });
    return new Promise(function (res) {
      var url = URL.createObjectURL(f), im = new Image();
      im.onload = function () { var k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob(function (b) { res(b && (b.size < f.size || f.type !== 'image/jpeg') ? { blob: b, name: (f.name || 'photo').replace(/\.\w+$/, '') + '.jpg', type: 'image/jpeg', size: b.size } : { blob: f, name: f.name, type: f.type, size: f.size }); }, 'image/jpeg', .78); };
      im.onerror = function () { URL.revokeObjectURL(url); res({ blob: f, name: f.name, type: f.type, size: f.size }); };
      im.src = url;
    });
  }
  /* edit / remove (D.annAll: admins and up, and whoever has Manage all announcements), from the announcement's card in the story viewer (index.html) */
  window.shpcAnnEdit = function (a) { newAnn(a); };
  window.shpcAnnHide = function (p, on) {
    if (!D.annAll()) return; var key = 'annh:' + p.id;
    if (window.__annArc) __annArc(p.id, on);
    (on ? D.calRemove({ key: key }) : D.calRestore(key)).then(function () {
      toast(on ? 'Hidden · in Archive' : 'Back for everyone', on ? 'Undo' : null, on ? function () { shpcAnnHide(p, false); } : null); calLoad(); },
      function (x) { if (window.__annArc) __annArc(p.id, !on); toast(D.say(x, 'Couldn’t ' + (on ? 'hide' : 'unhide') + ' it')); });
  };
  window.shpcAnnDel = function (a, done) {
    var s = sheet('Delete announcement', '<p class="pz-note" style="margin-top:0">“' + esc(a.title) + '” will be deleted for everyone. You can restore it from Recently deleted for 30 days.</p><p class="pz-err" role="alert"></p>' +
      '<div class="pz-nfr" style="gap:10px"><button type="button" class="pz-alt" data-no style="flex:1">Keep it</button><button type="button" class="pz-go2 red" data-yes style="flex:1">Delete</button></div>', 'sm');
    var fin = false, end = function (g) { if (fin) return; fin = true; if (done) done(g); };
    $('[data-no]', s).addEventListener('click', function () { closeSheet(s); end(false); });
    $('[data-yes]', s).addEventListener('click', function () { var b = this; if (b.getAttribute('aria-busy')) return; b.setAttribute('aria-busy', 'true'); b.textContent = 'Deleting…';
      (a.key ? D.calRemove({ key: a.key }).then(function () { closeSheet(s); end(true); if (window.__annRem) __annRem(a.id, true); return calLoad(); })
        : D.removeAnn(a).then(function () { closeSheet(s); end(true); calLoad(); return reload(); })).then(function () { toast('Deleted · in Recently deleted', 'Undo', function () { shpcAnnRestore(a.key ? { key: a.key, sid: a.id } : { id: a.id }); }); },
        function (x) { b.removeAttribute('aria-busy'); b.textContent = 'Delete'; var e = $('.pz-err', s); e.textContent = D.say(x, 'Couldn’t delete it'); e.classList.add('on'); }); });
    setTimeout(function () { if (!s.isConnected) end(false); }, 600000);
  };
  /* Recently deleted announcements (admins): posted ones from the database (deleted_at), built-in ones from their 'annr:' hides rows
     (index.html builds the grid's Recently deleted section; restoring a built-in one deletes its hides row) */
  function annTrashLoad() { if (!D.annTrash || !window.__annTrash) return Promise.resolve(); return D.annTrash().then(function (l) { __annTrash(l || []); }, function () {}); }
  window.shpcAnnRestore = function (o) {   /* o: { id } a posted one, or { key, sid } a built-in one */
    return (o.key ? D.calRestore(o.key).then(function () { if (window.__annRem) __annRem(o.sid, false); return calLoad(); })
      : D.restoreAnn(o.id).then(function () { return Promise.all([reload(), annTrashLoad(), calLoad()]); })).then(function () { toast('Restored for everyone'); },
      function (x) { toast(D.say(x, 'Couldn’t restore it')); });
  };
  /* 'Dec 5', 'December 5, 2026', '12/5', '2026-12-05', 'Dec 5 - 12', 'Dec 29 to Jan 3', '12/5-12/12' -> { s, e, txt } (YYYY-MM-DD), or null */
  function annDates(v) {
    var MO = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var now = new Date(), t0 = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    var parts = String(v).toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/,/g, ' ').split(/\s*(?:–|—|-(?!\d{1,2}-)|\bto\b|\bthrough\b|\bthru\b|\buntil\b)\s*/).filter(Boolean);
    if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(v.trim())) parts = [v.trim()];
    if (!parts.length || parts.length > 2) return null;
    function one(p, ref) {   // -> [y|null, m, d] or null
      var m;
      if ((m = p.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return [+m[1], +m[2] - 1, +m[3]];
      if ((m = p.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/))) return [m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : null, +m[1] - 1, +m[2]];
      if ((m = p.match(/^([a-z]{3,9})\.?\s+(\d{1,2})(?:\s+(\d{4}))?$/))) { var i = MO.indexOf(m[1].slice(0, 3)); return i < 0 ? null : [m[3] ? +m[3] : null, i, +m[2]]; }
      if (ref && (m = p.match(/^(\d{1,2})(?:\s+(\d{4}))?$/))) return [m[2] ? +m[2] : ref[0], ref[1], +m[1]];   // 'Dec 5 - 12': the end in the start's month
      return null;
    }
    var a = one(parts[0].trim()); if (!a) return null;
    var b = parts[1] ? one(parts[1].trim(), a) : null; if (parts[1] && !b) return null;
    function ok(x) { return x[1] >= 0 && x[1] < 12 && x[2] >= 1 && x[2] <= new Date(Date.UTC(x[0], x[1] + 1, 0)).getUTCDate(); }
    if (a[0] == null) { a[0] = now.getFullYear(); if (Date.UTC(a[0], a[1], a[2]) < t0 - 120 * 864e5) a[0]++; }   // no year: the coming one (a date long past means next year)
    if (b) { if (b[0] == null) { b[0] = a[0]; if (Date.UTC(b[0], b[1], b[2]) < Date.UTC(a[0], a[1], a[2])) b[0]++; } }
    if (!ok(a) || (b && !ok(b))) return null;
    var iso = function (x) { return x[0] + '-' + ('0' + (x[1] + 1)).slice(-2) + '-' + ('0' + x[2]).slice(-2); }, s = iso(a), e = b ? iso(b) : s;
    if (e < s) return null;
    var txt = MN[a[1]] + ' ' + a[2] + (a[0] !== now.getFullYear() ? ', ' + a[0] : '');
    if (e !== s) txt = MN[a[1]] + ' ' + a[2] + ' – ' + (b[1] === a[1] && b[0] === a[0] ? '' : MN[b[1]] + ' ') + b[2] + (b[0] !== now.getFullYear() ? ', ' + b[0] : '');
    return { s: s, e: e, txt: txt };
  }
  window.__annDates = annDates;
  /* a date written in text (read off a picture): the first one annDates understands, e.g. 'DECEMBER 5TH - 7TH', 'Sat, Dec 5', '12/5/26' */
  function findDate(txt) {
    var t = String(txt || '').replace(/[|_]/g, ' ').replace(/\s+/g, ' '), M = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?', D = '\\d{1,2}(?:st|nd|rd|th)?', Y = '(?:,?\\s*\\d{4})?', R = '\\s*(?:-|–|—|to|through|thru)\\s*';
    var res = [new RegExp('\\b' + M + '\\s+' + D + Y + '(?:' + R + '(?:' + M + '\\s+)?' + D + Y + ')?', 'gi'), /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?(?:\s*(?:-|–|to)\s*\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)?/g];
    for (var i = 0; i < res.length; i++) { var m, re = res[i]; while ((m = re.exec(t))) {
      var c = m[0].replace(/\b(january|february|march|april|june|july|august|september|sept|october|november|december)\b/gi, function (w) { return w.slice(0, 3); }).replace(/\.(?=\s)/g, '');
      var r = annDates(c); if (r) return { raw: m[0].trim(), r: r };
      var one = c.split(new RegExp(R, 'i'))[0]; r = one !== c ? annDates(one) : null; if (r) return { raw: one.trim(), r: r }; } }
    return null;
  }
  window.__findDate = findDate; window.__ocrText = function (f) { return ocrText(f); };
  /* reads the text in a picture on this device (Tesseract.js in connect/ocr, loaded the first time it's needed; nothing leaves the device) */
  var OCR = null;
  function ocrText(file) {
    if (!OCR) OCR = new Promise(function (res, rej) { if (window.Tesseract) return res(); var sc = document.createElement('script'); sc.src = 'connect/ocr/tesseract.min.js'; sc.onload = res; sc.onerror = function () { OCR = null; rej(new Error('ocr')); }; document.head.appendChild(sc); })
      .then(function () { var b = new URL('connect/ocr/', location.href).href; return Tesseract.createWorker('eng', 1, { workerPath: b + 'worker.min.js', corePath: b, langPath: b.replace(/\/$/, ''), workerBlobURL: false, gzip: true }); })
      .catch(function (e) { OCR = null; throw e; });
    return OCR.then(function (w) {
      /* a smaller copy (about 1600 px wide) reads faster and as well */
      return createImageBitmap(file).then(function (bm) { var k = Math.min(1, 1600 / Math.max(bm.width, bm.height)), c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
        c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); if (bm.close) bm.close(); return w.recognize(c); }).then(function (r) { return (r && r.data && r.data.text) || ''; });
    });
  }
  function newAnn(ed) {
    if (ed ? !D.annAll() : !D.canPost()) return;
    /* ed: the announcement to edit, everything about it: a posted one, or a built-in one ({ stat: its id, cal: its dates }), which is
       saved as a posted copy that takes its place */
    var aud = D.audiences(), picked = [], aud0 = ed ? (ed.aud === 'division' ? 'div:' + ed.div : ed.aud || 'all') : null;
    if (ed) { picked = (ed.files || []).map(function (x) { return { f: { name: x.n }, up: x, th: /^image\//.test(x.ty || '') || /\.(jpe?g|png|webp|gif)$/i.test(x.u || '') ? x.u : '' }; });
      /* "My organization" means the author's, so it is only offered on your own; someone else's keeps its own name */
      aud = aud.filter(function (a) { return a.k !== 'team' || ed.by === ME.id; });
      if (!aud.some(function (a) { return a.k === aud0; })) aud = [{ k: aud0, n: ed.audName || 'As it was' }].concat(aud); }
    var files0 = picked.map(function (x) { return x.up; });
    var s = sheet(ed ? 'Edit announcement' : 'New announcement', '<form class="pz-nf" novalidate>' +
      '<label class="pz-fl"><span>Title</span><input name="title" type="text" maxlength="120" autocomplete="off" placeholder="What’s it about?"></label>' +
      '<label class="pz-fl"><span>Description</span><textarea name="body" rows="5" maxlength="2000" placeholder="Write the details"></textarea></label>' +
      ('<label class="pz-fl pz-anw"><span>Date <em>(optional)</em></span><input name="when" type="text" maxlength="40" autocomplete="off" placeholder="e.g. Dec 5 or Dec 5 \u2013 12"><small class="pz-dh" aria-live="polite"></small></label>') +
      ('<div class="pz-fl"><span>Photos &amp; files</span><div class="pz-drop"><div class="pz-fs"></div><div class="pz-fb">' +
        '<button type="button" class="pz-chip" data-add="ph">' + ic('img') + '<span>Photos</span></button><button type="button" class="pz-chip" data-add="fi">' + ic('clip') + '<span>Files</span></button></div></div>' +
        '<input type="file" accept="image/*,video/*" multiple hidden data-in="ph"><input type="file" multiple hidden data-in="fi"></div>') +
      (aud.length === 1 && aud[0].k === 'team' && !ed ? '<p class="pz-note pz-cdo">Goes to your organization: everyone under you.</p>' : '') +
      (aud.length > 1 ? '<div class="pz-lb">Send to</div><div class="pz-seg pz-nfa" role="radiogroup" aria-label="Send to">' + aud.map(function (a, i) { return '<button type="button" role="radio" aria-checked="' + (ed ? a.k === aud0 : i === 0) + '" data-aud="' + a.k + '">' + esc(a.n) + '</button>'; }).join('') + '</div>' : '') +
      '<div class="pz-nfr"><button type="button" class="pz-urg" role="switch" aria-checked="false">Urgent</button></div>' +
      '<p class="pz-err" role="alert"></p><button type="submit" class="pz-go2">' + (ed ? 'Save changes' : 'Post announcement') + '</button></form>', 'sm nann');
    var f = $('form', s), fs = $('.pz-fs', s), er = $('.pz-err', s), go = $('.pz-go2', s);
    if (ed) { f.elements.title.value = ed.title || ''; f.elements.body.value = ed.body || ''; $('.pz-urg', s).setAttribute('aria-checked', String(!!ed.urgent)); }
    function paintFiles() { if (!fs) return;
      fs.innerHTML = picked.map(function (x, i) { return '<span class="pz-fi">' + (x.th ? '<img src="' + x.th + '" alt="">' : ic('doc')) + '<span>' + esc(x.f.name || 'File') + '</span><button type="button" data-rm="' + i + '" aria-label="Remove ' + esc(x.f.name || 'file') + '">' + ic('x') + '</button></span>'; }).join('');
      fs.style.display = picked.length ? '' : 'none';
    }
    paintFiles();
    function fail(m) { er.textContent = m; er.classList.add('on'); go.removeAttribute('aria-busy'); go.textContent = ed ? 'Save changes' : 'Post announcement'; }
    $$('input[type=file]', s).forEach(function (inp) { inp.addEventListener('change', function () {
      [].forEach.call(inp.files || [], function (x) {
        if (x.size > 25 * 1048576) { fail(x.name + ' is over 25 MB'); return; }
        if (picked.length >= 10) { fail('Up to 10 attachments'); return; }
        picked.push({ f: x, th: /^image\//.test(x.type) ? URL.createObjectURL(x) : '' });
        if (/^image\/(?!gif)/.test(x.type)) autoDate(x); });
      inp.value = ''; paintFiles(); }); });
    s.addEventListener('click', function (e) {
      var a = e.target.closest('[data-add]'); if (a) { $('[data-in="' + a.dataset.add + '"]', s).click(); return; }
      var r = e.target.closest('[data-rm]'); if (r) { var x = picked.splice(+r.dataset.rm, 1)[0]; if (x && x.th && !x.up) URL.revokeObjectURL(x.th); paintFiles(); return; }
      var d = e.target.closest('.pz-nfa [data-aud]'); if (d) { $$('.pz-nfa [data-aud]', s).forEach(function (b) { b.setAttribute('aria-checked', String(b === d)); }); return; }
      var u = e.target.closest('.pz-urg'); if (u) u.setAttribute('aria-checked', String(u.getAttribute('aria-checked') !== 'true'));
    });
    /* the optional date: read as typed, shown back in words; a date puts the announcement on the calendar */
    var wIn = f.elements.when, dh = $('.pz-dh', s);
    /* editing: the dates it has on the calendar now (evs). One: its date is in the box, to change or clear. Several (a race's weeks): they
       stay, and Calendar edits each. when0 = the box as it opened: untouched, the date is left alone */
    var evs = [], when0 = '', evP = Promise.resolve(), evKnown = !ed;
    function whenShow() { var w = $('.pz-anw', s); evKnown = true;
      if (evs.length > 1) { wIn.hidden = true; dh.textContent = evs.length + ' dates on the calendar. Change them in Calendar.'; return; }
      wIn.disabled = false; wIn.placeholder = 'e.g. Dec 5 or Dec 5 \u2013 12'; if (!evs.length) return;
      var us = function (d) { var a = d.split('-'); return +a[1] + '/' + +a[2] + '/' + a[0]; }, e = evs[0], x = annDates(us(e.s) + (e.e && e.e !== e.s ? ' to ' + us(e.e) : ''));
      if (x && !wIn.value) { wIn.value = when0 = x.txt; whenTxt(); } }
    if (ed && ed.stat) evs = ed.cal || [];
    else if (ed) { wIn.disabled = true; wIn.placeholder = 'Loading\u2026';
      evP = D.calendar().then(function (c) { evs = D.annEvents(c.events, ed); if (s.isConnected) whenShow(); }, function () { wIn.placeholder = 'Couldn\u2019t load its date. Change it in Calendar.'; }); }
    function whenTxt() { var v = wIn ? wIn.value.trim() : '', r = v ? (v === when0 && evs[0] ? { s: evs[0].s, e: evs[0].e || evs[0].s, txt: v } : annDates(v)) : null;
      if (dh) { dh.textContent = !v ? '' : r ? 'Goes on the calendar: ' + r.txt : 'Try a date like Dec 5, 12/5 or Dec 5 \u2013 12'; dh.classList.toggle('bad', !!v && !r); } return r; }
    /* a picture with a date on it fills the Date box (so the announcement goes on the calendar); only while the box is empty or was
       filled this way, never over what someone typed. They can change or clear it before posting. */
    var autoSet = false, reading = 0, rdP = Promise.resolve();
    function autoDate(file) {
      if (!wIn || wIn.disabled || wIn.hidden || (wIn.value.trim() && !autoSet)) return;
      reading++; if (dh && !wIn.value.trim()) { dh.textContent = 'Looking for a date in the picture…'; dh.classList.remove('bad'); }
      rdP = ocrText(file).then(function (txt) { var d = findDate(txt); if (!s.isConnected || !d || (wIn.value.trim() && !autoSet)) return;
        wIn.value = d.raw; autoSet = true; whenTxt(); if (dh) dh.textContent = 'From the picture: ' + d.r.txt + '. Goes on the calendar.';
        try { wIn.animate([{ boxShadow: '0 0 0 3px rgba(5,229,175,.55)' }, { boxShadow: '0 0 0 0 rgba(5,229,175,0)' }], { duration: 900, easing: 'ease-out' }); } catch (e) {} })
        .catch(function () {}).then(function () { if (--reading === 0 && dh && s.isConnected && !wIn.value.trim()) dh.textContent = ''; });
      var mine = rdP; rdP = Promise.race([mine, new Promise(function (r) { setTimeout(r, 20000); })]);
    }
    s.addEventListener('input', function (e) { if (e.target === wIn) autoSet = false; er.classList.remove('on'); if (evs.length < 2) whenTxt(); });
    if (ed && ed.stat) whenShow();
    f.addEventListener('submit', function (e) {
      e.preventDefault(); if (go.getAttribute('aria-busy')) return;
      /* still reading a picture's date: post once it's done (at most 20 s), so the date isn't missed */
      if (reading > 0) { go.setAttribute('aria-busy', 'true'); go.textContent = 'Reading the date…'; rdP.then(function () { go.removeAttribute('aria-busy'); go.textContent = ed ? 'Save changes' : 'Post announcement'; reading = 0; if (s.isConnected) f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event('submit', { cancelable: true })); }); return; }
      var t = f.elements.title.value.trim(), m = f.elements.body.value.trim(), wd = evs.length > 1 ? null : whenTxt();
      if (!t) { fail('Add a title'); f.elements.title.focus(); return; }
      if (!m) { fail('Write a description'); f.elements.body.focus(); return; }
      if (wIn && !wIn.hidden && wIn.value.trim() && !wd) { fail('Check the date, or leave it empty'); wIn.focus(); return; }
      var ad = $('.pz-nfa [aria-checked="true"]', s), k = ad ? ad.dataset.aud : (aud[0] && aud[0].k) || 'all', kn = ad ? ad.textContent : 'everyone', urg = $('.pz-urg', s).getAttribute('aria-checked') === 'true';
      if (ed) return save(t, m, k, urg, wd);
      go.setAttribute('aria-busy', 'true'); go.textContent = picked.length ? 'Uploading…' : 'Posting…';
      Promise.all(picked.map(function (x) { return shrink(x.f); })).then(function (fl) {
        if (!(D.server() && !D.art) && fl.reduce(function (n, x) { return n + x.size; }, 0) > 3 * 1048576) throw new Error('On this device, attachments can total 3 MB. Pick fewer or smaller files.');
        return D.post({ title: t, body: m, aud: k, urgent: urg, files: fl });
      }).then(function (row) {
        picked.forEach(function (x) { if (x.th) URL.revokeObjectURL(x.th); }); closeSheet(s);
        /* dated: the same title on the calendar, for the same people (a calendar miss never undoes the post) */
        var cal = wd ? D.calAdd(shared({ t: t, k: 'post', s: wd.s, e: wd.e, ann: row && row.id }, k)).then(function () { calLoad(); return true; }, function () { return false; }) : Promise.resolve(null);
        return Promise.all([reload(), cal]);
      }).then(function (r) { toast('Posted to ' + (k === 'all' ? 'everyone' : k === 'team' ? 'your organization' : kn) + (r[1] ? ' and added to the calendar' : r[1] === false ? ' (couldn\u2019t add it to the calendar)' : ''), 'View', function () { window.shpcWidget && shpcWidget.open('ann'); }); }, function (x) { if (s.isConnected) fail(D.say(x, 'Couldn’t post')); });
    });
    /* who a date on the calendar is shared with: the announcement's people */
    function shared(e, k) { e.org = k === 'team'; e.divs = /^div:/.test(k) ? [k.slice(4)] : []; return e; }
    function save(t, m, k, urg, wd) {
      go.setAttribute('aria-busy', 'true'); go.textContent = 'Saving\u2026';
      var same = picked.length === files0.length && picked.every(function (x, i) { return x.up === files0[i]; }), touched = evs.length < 2 && evKnown && wIn.value.trim() !== when0, moved = k !== aud0;
      evP.then(function () { return Promise.all(picked.map(function (x) { return x.up ? x.up : shrink(x.f); })); }).then(function (fl) {
        if (!(D.server() && !D.art) && fl.reduce(function (n, x) { return n + (x.blob ? x.size : 0); }, 0) > 3 * 1048576) throw new Error('On this device, attachments can total 3 MB. Pick fewer or smaller files.');
        if (ed.stat) return D.post({ title: t, body: m, aud: k, urgent: urg, files: fl }).then(function (row) {
          /* its dates move to the copy first (as they were; the one in the box as typed), then the built-in one goes */
          var l = evs.length > 1 ? evs : wd ? [{ t: evs[0] && t === ed.title ? evs[0].t : t, k: evs[0] ? evs[0].k : 'post', s: wd.s, e: wd.e }] : [];
          return dates(l.map(function (e) { return function () { return D.calAdd(shared({ t: e.t, k: e.k, s: e.s, e: e.e, ann: row && row.id }, k)); }; }))
            .then(function (ok) { return D.calRemove({ key: 'annr:' + ed.stat, edit: 1 }).then(function () { if (window.__annRem) __annRem(ed.stat, true); return ok; }); }); });
        return D.editAnn(ed.id, { title: t, body: m, urgent: urg, aud: moved ? k : null, files: same ? null : fl }).then(function () {
          if (!evs.length) return touched && wd ? dates([function () { return D.calAdd(shared({ t: t, k: 'post', s: wd.s, e: wd.e, ann: ed.id }, k)); }]) : true;
          if (evs.length === 1 && touched && !wd) return dates([function () { return D.calRemove({ id: evs[0].id, k: evs[0].k, org: evs[0].org }); }]);
          if (!touched && !moved && t === ed.title) return true;
          return dates(evs.map(function (e) { return function () { var on = touched && wd ? wd : e, own = e.t.toLowerCase() !== String(ed.title).toLowerCase();   /* (a date with its own name keeps it) */
            var x = { t: own ? e.t : t, k: e.k, s: on.s, e: on.e, tm: e.tm, te: e.te, keep: !moved }; return D.calSave(e, moved ? shared(x, k) : x); }; })); });
      }).then(function (ok) { picked.forEach(function (x) { if (x.th && !x.up) URL.revokeObjectURL(x.th); }); closeSheet(s);
        return Promise.all([reload(), calLoad()]).then(function () { toast(ok ? 'Announcement updated' : 'Announcement updated, but not its date. Change it in Calendar.'); }); })
        .then(null, function (x) { if (s.isConnected) fail(D.say(x, 'Couldn’t save')); });
    }
    /* the calendar part of a save, one after the other: true when all of it worked (a miss there never undoes the announcement) */
    function dates(l) { return l.reduce(function (p, f) { return p.then(function (ok) { return f().then(function () { return ok; }, function () { return false; }); }); }, Promise.resolve(true)); }
    setTimeout(function () { try { f.elements.title.focus({ preventScroll: true }); } catch (x) {} }, 350);
  }
  function annPlus() {   // the + is a tile in All announcements now (index.html buildGrid), not a header button
    var b = $('.brand .annp'); if (b) b.parentNode.removeChild(b);
    /* leaders post to their organization only, so the + shows once someone reports to them (D.orgReady counts them first) */
    var on = function () { return D.canPost() ? function () { D.orgReady().then(function () { newAnn(); }); } : null; };
    window.shpcNewAnn = D.annAll() ? on() : null;
    if (lv() === 1 && !D.annAll()) D.orgReady().then(function () { var f = on(); if (!!f !== !!window.shpcNewAnn) { window.shpcNewAnn = f; if (window.__annRe) window.__annRe(); } });   /* (Permissions > Announcements > Post announcements: every rank but Rep to start) */
    if (window.__annRe) window.__annRe();   /* the grid may already be up from the saved copy: add or drop the + tile now */
  }
  function pickRender(box) {
    D.candidates().then(function (ps) {
      var on = {}, byT = {}; S.watch.forEach(function (x) { on[x.p.id] = 1; });
      ps.forEach(function (p) { (byT[p.teamName || 'Other'] = byT[p.teamName || 'Other'] || []).push(p); });
      box.innerHTML = Object.keys(byT).map(function (t) { return '<div class="pz-pg"><div class="pz-pgh">' + esc(t) + '</div><div class="pz-pgl">' + byT[t].map(function (p) {
        return '<button type="button" role="checkbox" aria-checked="' + !!on[p.id] + '" data-pz="watch:' + p.id + '">' + av(p) + '<span>' + esc(p.n) + '</span><i>' + ic('check') + '</i></button>'; }).join('') + '</div></div>'; }).join('');
    });
  }

  /* ---------- widgets on the home grid ---------- */
  var tmpl = $('#secCalls');
  function allowed(w) { return !w.min || lv() >= w.min; }
  function mk(w) {
    var el = document.createElement('div'); el.className = 'wg sec pzw'; el.dataset.k = w.k; el.dataset.n = w.n; el.dataset.d = w.sz;
    var z = {}; try { z = JSON.parse(ls('shpc_wsz') || '{}') || {}; } catch (e) {}
    el.dataset.sz = /^(s|m|l|xl)$/.test(z[w.k]) ? z[w.k] : w.sz;
    el.innerHTML = '<div class="wf"></div>' + ($('.wbig', tmpl) ? $('.wbig', tmpl).outerHTML.replace(/Who to call/g, esc(w.n)) : '') + ($('.wrz', tmpl) ? $('.wrz', tmpl).outerHTML : '') + '<div class="wx"></div>';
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
    WDEF.forEach(function (w) { if (!allowed(w)) return; if (w.k === 'forum') grid.appendChild(mk(w)); else grid.insertBefore(mk(w), first); });
    if (window.SHPC_DEF) { var d0 = SHPC_DEF.secs, wk = WDEF.map(function (w) { return w.k; }); SHPC_DEF.secs = wk.filter(function (k) { return k !== 'forum' && d0.indexOf(k) < 0; }).concat(d0, d0.indexOf('forum') < 0 ? ['forum'] : []); }   /* (Reset layout puts these back where they start too) */
    var o = null; try { o = JSON.parse(ls('shpc_order') || 'null'); } catch (e) {} if (window.shpcOrder) shpcOrder(o || {});   /* (nothing saved: the apps on top, then these) */
    var h = hidden(); $$(':scope > .wg', grid).forEach(function (el) { el.hidden = h.indexOf(el.dataset.k) >= 0; }); $$(':scope > .wph', grid).forEach(function (x) { x.remove(); });   /* (the room index.html kept for them) */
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
    var ab = $('[data-aud][aria-checked="true"]', f) || $('[data-aud]', f); if (!ab) return; var aud = ab.dataset.aud, audN = ab.textContent;
    var go = $('.pz-go', f); go.disabled = true; go.classList.add('busy');
    D.post({ title: t, body: m, aud: aud, urgent: $('.pz-urg', f).getAttribute('aria-checked') === 'true' }).then(function () {
      compose = false; return reload(); }).then(function () { toast('Sent to ' + (aud === 'all' ? 'everyone' : audN)); }, function (x) { go.disabled = false; go.classList.remove('busy'); toast(D.say(x, 'Couldn’t send')); });
  });


  /* ---------- Admin: people and how they use the apps. Managers see their division, admins and owners everyone;
     only owners change roles, apps and access ---------- */
  /* when someone was last on: "Today 3:42 PM", "Yesterday 9:10 AM", "Mon 8:05 PM", "Nov 2, 9:10 AM" */
  function when(t, long) {
    if (!t) return 'Never';
    var d = new Date(t), n = new Date(), day = function (x) { return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
    var dd = Math.round((day(n) - day(d)) / 864e5), tm = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    if (dd === 0) return 'Today ' + tm; if (dd === 1) return 'Yesterday ' + tm;
    if (dd < 7 && dd > 0) return d.toLocaleDateString('en-US', { weekday: long ? 'long' : 'short' }) + ' ' + tm;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' }) + ', ' + tm;
  }
  function locName(l) { return [l.city, l.state].filter(Boolean).join(', '); }
  function dayNumOf(t) { return D.TODAY - Math.round((new Date(new Date().toDateString()) - new Date(new Date(t).toDateString())) / 864e5); }
  function status(r) {
    var p = r.p, m = p.lastSeen ? (Date.now() - p.lastSeen) / 6e4 : Infinity, last = Math.max(r.last, p.lastSeen ? dayNumOf(p.lastSeen) : -1);
    if (p.disabled) return ['off', 'Removed'];
    if (m < 10) return ['now', 'Active now'];
    var k = last === D.TODAY ? 'day' : last > D.TODAY - 7 ? 'wk' : 'old';
    return [k, p.lastSeen ? when(p.lastSeen) : last < 0 ? 'Never' : dayAgo(last)];
  }
  var SORTS = [['active', 'Last active'], ['time', 'Most time this week'], ['used', 'Most opens'], ['new', 'Newest accounts'], ['old', 'Oldest accounts'], ['az', 'Name A–Z'], ['role', 'Role']];
  function byName(a, b) { return a.p.n.localeCompare(b.p.n); }
  var CMP = {
    active: function (a, b) { return (b.p.lastSeen || 0) - (a.p.lastSeen || 0) || b.last - a.last || byName(a, b); },
    time: function (a, b) { return (b.tm ? b.tm.week : -1) - (a.tm ? a.tm.week : -1) || b.week - a.week || byName(a, b); },
    used: function (a, b) { return b.week - a.week || (b.p.lastSeen || 0) - (a.p.lastSeen || 0) || byName(a, b); },
    'new': function (a, b) { return (b.p.created || 0) - (a.p.created || 0) || byName(a, b); },
    old: function (a, b) { return (a.p.created || Infinity) - (b.p.created || Infinity) || byName(a, b); },
    az: byName,
    role: function (a, b) { return D.ROLES[b.p.role].rk - D.ROLES[a.p.role].rk || byName(a, b); }
  };
  /* time spent: 0m, 45m, 2h 05m, 312h */
  function dur(ms) { ms = +ms || 0; if (ms > 0 && ms < 60e3) return Math.round(ms / 1e3) + 's'; var m = Math.round(ms / 60e3); if (m < 60) return m + 'm'; var h = Math.floor(m / 60); return h >= 100 ? h + 'h' : h + 'h ' + ('0' + (m % 60)).slice(-2) + 'm'; }
  /* Dashboard taps (SHPData.track keys) in words */
  function tapName(k) {
    var W = { cal: 'Calendar', who: 'Who to call', fp: 'My FP+', watch: 'Watch list', team: 'Team board', ann: 'Announcements' };
    var m = /^w:(.+)$/.exec(k); if (m) return (W[m[1]] || m[1]) + ' widget';
    m = /^cal:(.+)$/.exec(k); if (m) return 'Calendar · ' + m[1];
    m = /^social[:-](.+)$/.exec(k); if (m) return 'Shareable content · ' + ({ recruit: 'Recruiting', sell: 'Selling', share: 'Share', save: 'Save', copy: 'Copy caption' }[m[1]] || m[1]);
    m = /^a2hs:(.+)$/.exec(k); if (m) return 'Add to Home Screen · ' + m[1];
    return { home: 'Dashboard opened', pitch: 'Fast Pitch tile', recruit: 'Fast Recruit tile', pulse: 'Pulse tile', book: 'Conveyour tile', wn: 'What’s New', signin: 'Sign-in', signup: 'New account', post: 'Announcement posted', 'social-add': 'Social post added', perm: 'Access changed', email: 'Email changed', password: 'Password changed' }[k] || k;
  }
  var INSAPP = [['pitch', 'Fast Pitch'], ['recruit', 'Fast Recruit'], ['home', 'Dashboard']];
  /* a one-measure bar list: name, bar, value (the bar is the share of the largest) */
  function ibars(list, val, lab, sub, cls, rc, mx) {
    mx = mx || Math.max.apply(null, list.map(val).concat([1]));
    return '<div class="pz-ibl' + (cls ? ' ' + cls : '') + '">' + list.map(function (x, i) { return '<div class="pz-ibr' + (rc ? ' ' + (rc(x, i) || '') : '') + '" title="' + esc(lab(x) + ' · ' + sub(x)) + '"><span class="r">' + (i + 1) + '</span><span class="n">' + esc(lab(x)) + '</span><span class="b"><i style="--v:' + Math.min(1, val(x) / mx).toFixed(3) + '"></i></span><span class="v">' + sub(x) + '</span></div>'; }).join('') + '</div>';
  }
  function csv(rows) { return rows.map(function (r) { return r.map(function (c) { c = c == null ? '' : String(c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\n'); }
  function saveFile(name, text) {
    var b = new Blob([text], { type: 'text/csv' }), f = null; try { f = new File([b], name, { type: 'text/csv' }); } catch (e) {}
    if (f && navigator.canShare && navigator.canShare({ files: [f] }) && /iPad|iPhone|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) { navigator.share({ files: [f] }).catch(function () {}); return; }
    var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  /* every place in the apps, so "Used least" lists the ones nobody opened too. Fast Pitch: its pages (the names pitch/index.html
     __fpWhere gives, before ' › tab'); Fast Recruit: its sections and the ones that can go in a Custom flow, read from
     recruit/proto.json (the same way recruit's FR.snapshot and favName name them), or this copy if that can't load */
  var FP_PAGES = ['Home', '3D Home', 'Outdoor Camera Pro', 'Doorbell Camera Pro', 'Smart Hub', 'Smart Thermostat', 'Indoor Camera Pro', 'Motion Sensor', 'Glass Break Detector', 'Door & Window Sensor', 'Water Sensor',
    'Smoke & CO Detector', 'Firefighter', 'Emergency Pendant', 'Key Fob', 'Chime Extender', 'Keypad', 'App', 'Smart Lock', 'Smart Plug', 'Smart Garage Door Controller', 'About Vivint', 'AI detection', 'Awards',
    'Bird’s-eye view', 'Buyouts', 'Comparisons', 'Compatibility', 'Vivint Gives', 'History', 'Install', 'Map', 'Military', 'Monitoring', 'Moves', 'NRG', 'Packages', 'Playback', 'PreView',
    'Protection', 'PSA', 'Reviews', 'Yard sign', 'Social', 'Verify', 'Videos', 'What’s New'];
  var FR_MENU = { 'Main.dc.html': 'Home', 'Why-Vivint.dc.html': 'Why Vivint', 'Experience.dc.html': 'Experience', 'Opportunity.dc.html': 'Opportunity', 'FAQs.dc.html': 'FAQs' };
  var FR_COPY = [['Main.dc.html', 'Recruiting Home'], ['Recruiting-Guide.dc.html', 'Recruiting Guide'], ['Snoop-Dogg-Video.dc.html', 'Snoop Dogg Video'], ['GotG-Video.dc.html', 'GotG Video'], ['Welcome-Video.dc.html', 'Welcome Video'],
    ['Why-Vivint.dc.html', 'Why Vivint', 'History', 'Awards', 'NRG', 'Marketing', 'Products', 'Package Costs', 'Sales Tools'],
    ['Experience.dc.html', 'Experience', 'Job Description', 'Keys to Success', 'Growth', 'Environment', 'Travel', 'Housing', 'Schedule', 'Freedom', 'Incentive Trips', 'Guests', 'Campus'],
    ['Opportunity.dc.html', 'Opportunity', 'US Salaries by Age', 'Career Comparison', 'Summer Job Comparison', 'Hourly Comparison', 'Rookie Scenarios', 'Preseason Projections', 'Averages', '5 Streams of Income',
      'Commission Calculator', 'Override Calculator', 'Retirement Calculator', '3 Year Plan', 'Path to Progression'], ['FAQs.dc.html', 'FAQs']];
  var FRK = null;
  function frKnown() {
    if (FRK) return Promise.resolve(FRK);
    function build(B) {   /* B: [[file, section names (coming-soon ones left out)…]] */
      var secs = [], flow = [];
      B.forEach(function (b) { var fn = b[0], n = b.slice(1), pg = FR_MENU[fn] || n[0]; n.forEach(function (x, i) { secs.push(i === 0 ? pg : pg + ' › ' + x);
        if (FR_MENU[fn] && fn !== 'Main.dc.html' && !(i === 0 && n.length > 1)) flow.push(pg + ' › ' + x); }); });
      return { secs: secs, flow: flow };
    }
    var copy = build(FR_COPY);
    return fetch('recruit/proto.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
      var B = Object.keys(d.boards || {}).map(function (fn) { return [fn].concat(((d.boards[fn] || {}).sections || []).map(function (x) { return x.ph ? null : x.name; })); })
        .filter(function (b) { return b[1]; }).map(function (b) { return b.filter(function (x) { return x !== null; }); });
      FRK = B.length ? build(B) : copy; return FRK;
    }).then(null, function () { FRK = copy; return FRK; });
  }
  /* screen key from nav/shpnav.js SHPTrack ('iPad 820x1180 P') in words */
  function scrName(k) { var m = /^(\w+) (\d+)x(\d+) ([LP])$/.exec(k || ''); if (!m) return { n: k || 'Unknown', d: '' };
    var F = window.SHPFeedback, w = m[4] === 'L' ? m[3] + '×' + m[2] : m[2] + '×' + m[3];
    return { n: w + ' · ' + (m[4] === 'L' ? 'Landscape' : 'Portrait'), d: (F && F.sizeName ? F.sizeName(k) : m[1]) || m[1] }; }
  /* no server (the artifact, local tests): the new measures come from this device's own record, the same shape as shp_insights */
  function localExtra(x, from) {
    if ((D.server() && !D.art) || x.scr) return x;
    var ev = []; try { ev = JSON.parse(ls('shpd_ev') || '[]') || []; } catch (e) {}
    var r = ev.filter(function (e) { return e.day >= from; });
    function agg(kind, byApp) { var m = {}; r.forEach(function (e) { if (e.kind !== kind) return; var key = (byApp ? e.app : '') + '\u0001' + e.k, o = m[key] || (m[key] = { a: e.app, k: e.k, ms: 0, n: 0, _u: {} }); o.ms += +e.ms || 0; o.n += +e.n || 0; o._u[e.u] = 1; });
      return Object.keys(m).map(function (key) { var o = m[key]; o.users = Object.keys(o._u).length; delete o._u; return o; }); }
    var dm = {}; r.forEach(function (e) { if (e.kind !== 'scr') return; var k = e.u + '\u0001' + String(e.k).replace(/ [LP]$/, ''), o = dm[k] || (dm[k] = { u: e.u, k: String(e.k).replace(/ [LP]$/, ''), ms: 0, n: 0 }); o.ms += +e.ms || 0; o.n += +e.n || 0; });
    x.dmix = Object.keys(dm).map(function (k) { return dm[k]; });
    x.scr = agg('scr'); x.ver = agg('ver', 1); x.crash = agg('crash', 1); x.cscr = agg('cscr'); x.cver = agg('cver', 1);
    var fl = window.SHPFeedback ? SHPFeedback.local().filter(function (f) { return f.kind === 'crash' && String(f.last_at || f.created_at || '').slice(0, 10) >= from; }) : [], c = {}, sc = {};
    fl.forEach(function (f) { var k = f.app + '\u0001' + (f.place || ''), o = c[k] || (c[k] = { a: f.app, k: f.place || '', n: 0, users: 1 }); o.n += +f.n || 1;
      var i = f.info || {}, k2 = (i.scr || '') + '\u0001' + (f.model || '') + '\u0001' + (f.orientation || ''), o2 = sc[k2] || (sc[k2] = { scr: i.scr || '', model: f.model || '', o: f.orientation || '', n: 0 }); o2.n += +f.n || 1; });
    x.fbc = Object.keys(c).map(function (k) { return c[k]; }); x.fbs = Object.keys(sc).map(function (k) { return sc[k]; });
    return x;
  }
  var FEAT = ['pitch', 'recruit', 'pulse', 'book', 'w:cal', 'w:who', 'cal:*', 'social:recruit', 'social:sell', 'social:videos', 'social-share', 'social-save', 'social-copy', 'wn'];
  function rate(n, ms) { return ms > 0 ? n / (ms / 36e6) : 0; }   /* per 10 hours in the app */
  function rtxt(v) { return v >= 10 ? Math.round(v) + '' : v >= 1 ? v.toFixed(1) : v > 0 ? v.toFixed(2) : '0'; }
  /* the Admin dashboard's Insights: how the three apps are used (nav/shpnav.js SHPTrack -> supabase.sql shp_insights) and which
     social posts get shared (shp_social_stats). Every list shows every page, section, feature or post, zero use included, with a
     Most first / Least first switch, instead of separate "top" and "least" cards */
  /* a list that couldn't load: says so, with a button to try again (data-again; the page's own click calls load) */
  function noLoad(i, t) { return '<div class="pz-empty big">' + ic(i) + '<b>Couldn’t load ' + t + '</b><span>Check your connection.</span><button type="button" class="pz-chip pz-again" data-again>Try again</button></div>'; }
  function insightsView(box, st, ALL) {
    var R = [['1', 'Today'], ['7', '7 days'], ['30', '30 days'], ['90', '90 days']], days = +(ls('shpc_irng') || 7), X = null, KN = null, S = [], fresh = false;
    var pga = /^(pitch|recruit|home)$/.test(ls('shpc_pga') || '') ? ls('shpc_pga') : 'pitch', pgb = /^(n|ms|avg|u)$/.test(ls('shpc_pgb') || '') ? ls('shpc_pgb') : 'n', pgl = ls('shpc_pgl') === 'sec' ? 'sec' : 'pg';
    var IO = {}; try { IO = JSON.parse(ls('shpc_iord') || '{}') || {}; } catch (e) {}
    var ALLX = {}, SOP = {}, DS = null, dcb = /^(doors|inst|upg)$/.test(ls('shpc_idcb') || '') ? ls('shpc_idcb') : 'doors';
    var dmv = ls('shpc_idmv') === 'size' ? 'size' : 'type';
    if (!R.some(function (r) { return +r[0] === days; })) days = 7;
    box.innerHTML = '<div class="pz-itb"><div class="pz-seg" role="radiogroup" aria-label="Time range">' + R.map(function (r) { return '<button type="button" role="radio" data-rng="' + r[0] + '" aria-checked="' + (+r[0] === days) + '">' + r[1] + '</button>'; }).join('') + '</div>' +
      '<button type="button" class="pz-chip pz-icsv" data-csv>' + ic('doc') + '<span>Export</span></button></div>' +
      '<nav class="pz-inav" aria-label="Jump to" hidden><div class="pz-inv"></div></nav><div class="pz-ibody"><div class="pz-load"></div></div>';
    var body = $('.pz-ibody', box);
    /* Jump to (Ethan, Dec 17 2026: "so much content that it's hard to navigate"): a row of pills that stays at the top while the page
       scrolls, one per card (from the cards' own titles, so a new card joins it by itself); a tap scrolls to that card, and the pill of
       the card you are looking at lights up as you scroll. */
    var nav = $('.pz-inav', box), nvl = $('.pz-inv', box), scl = null, NV = [], nvOn = -1;
    function nvSc() { return scl || (scl = box.closest('.bd') || box.parentNode); }
    function navFill() {
      NV = []; var parts = [].slice.call(body.children).filter(function (el) { return el.classList.contains('pz-its') || el.classList.contains('pz-icd'); });
      parts.forEach(function (el, i) { var t = el.classList.contains('pz-its') ? 'Overview' : (($('.pz-ih > span:last-child', el) || {}).textContent || '').split(' · ')[0].trim();
        if (!t) return; el.setAttribute('data-ij', NV.length); NV.push({ el: el, t: t }); });
      nav.hidden = NV.length < 3; nvOn = -1;
      nvl.innerHTML = NV.map(function (n, i) { return '<button type="button" data-ij="' + i + '">' + esc(n.t) + '</button>'; }).join('');
      nvSpy();
    }
    function nvTop() { return nav.hidden ? 0 : nav.getBoundingClientRect().height; }
    function nvGo(i) { var n = NV[i], sc = nvSc(); if (!n) return;
      var y = n.el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - nvTop() - 10;
      var rm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      try { sc.scrollTo({ top: Math.max(0, y), behavior: rm ? 'auto' : 'smooth' }); } catch (e) { sc.scrollTop = Math.max(0, y); }
      nvMark(i); }
    function nvMark(i) { if (i === nvOn) return; nvOn = i;
      $$('button', nvl).forEach(function (b, j) { if (j === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
      var b = nvl.children[i]; if (!b) return;   /* keep the lit pill in view, sideways only */
      var l = b.offsetLeft - 24, r = b.offsetLeft + b.offsetWidth + 24;
      if (l < nvl.scrollLeft) nvl.scrollTo({ left: l, behavior: 'smooth' }); else if (r > nvl.scrollLeft + nvl.clientWidth) nvl.scrollTo({ left: r - nvl.clientWidth, behavior: 'smooth' }); }
    var nvLock = 0;
    function nvSpy() { if (!NV.length || box.hidden || Date.now() < nvLock) return; var sc = nvSc(), lim = sc.getBoundingClientRect().top + nvTop() + 40, on = 0;
      if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4) { var vis = NV.filter(function (n) { return n.el.getBoundingClientRect().top < sc.getBoundingClientRect().bottom; }); on = NV.indexOf(vis[vis.length - 1]); }
      else NV.forEach(function (n, i) { if (n.el.getBoundingClientRect().top <= lim) on = i; });
      nvMark(Math.max(0, on)); }
    var nvRaf = 0; nvSc().addEventListener('scroll', function () { if (!nvRaf) nvRaf = requestAnimationFrame(function () { nvRaf = 0; nvSpy(); }); }, { passive: true });
    /* a mouse wheel over the pills moves them sideways (on a computer there is no swipe) */
    nvl.addEventListener('wheel', function (e) { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && nvl.scrollWidth > nvl.clientWidth) { nvl.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    nvl.addEventListener('click', function (e) { var b = e.target.closest('[data-ij]'); if (!b) return; e.stopPropagation(); var i = +b.dataset.ij; nvGo(i); nvLock = Date.now() + 700; });
    function load() { body.innerHTML = '<div class="pz-load"></div>';
      Promise.all([D.insights(days), frKnown(), D.socialStats(days).then(null, function () { return []; }), D.doorStats ? D.doorStats(days).then(null, function () { return null; }) : null]).then(function (r) { X = localExtra(r[0] || {}, dayStr(days)); KN = r[1]; S = Array.isArray(r[2]) ? r[2] : []; DS = Array.isArray(r[3]) ? r[3] : null; fresh = true; draw(); },
        function (e) { body.innerHTML = noLoad('chart', 'Insights'); if (e) console.warn('Insights: ' + e.message); $('.pz-again', body).onclick = load; }); }
    var CI = 0;
    function card(t, html, cls, ico) { return '<div class="pz-icd' + (cls ? ' ' + cls : '') + '" style="--i:' + (CI++) + '"><div class="pz-ih">' + (ico ? '<span class="pz-ihi">' + ic(ico) + '</span>' : '') + '<span>' + t + '</span></div>' + html + '</div>'; }
    function none(t) { return '<p class="pz-inone">' + (t || 'Nothing yet for this range') + '</p>'; }
    function seg(attr, list, on, lab) { return '<div class="pz-seg" role="radiogroup" aria-label="' + lab + '">' + list.map(function (b) { return '<button type="button" role="radio" data-' + attr + '="' + b[0] + '" aria-checked="' + (b[0] === on) + '">' + b[1] + '</button>'; }).join('') + '</div>'; }
    function tipA(t) { return 'data-tip="' + esc(t) + '" aria-label="' + esc(t) + '"'; }   /* (a bar says its day and numbers to VoiceOver too) */
    function pl(n, a, b) { return n + ' ' + (n === 1 ? a : b); }
    function fmtv(v, f) { return f === 'dur' ? dur(v) : Math.round(+v || 0) + ''; }
    /* Most first / Least first, kept per list */
    function ord(id) { return IO[id] === 'asc' ? 'asc' : 'desc'; }
    function ordBtn(id) { var a = ord(id) === 'asc'; return '<button type="button" class="pz-iord' + (a ? ' asc' : '') + '" data-iord="' + id + '" aria-label="' + (a ? 'Showing least used first. Tap for most used first' : 'Showing most used first. Tap for least used first') + '">' + ic('down') + '<span>' + (a ? 'Least first' : 'Most first') + '</span></button>'; }
    /* a full ranked list: every row, zero use included (marked "Never"), 12 at a time */
    function rlist(id, rows, val, lab, sub, zlab, cls) {
      var a = ord(id) === 'asc';
      rows = rows.slice().sort(function (p, q) { var d = val(p) - val(q); if (!d) d = (p.n || 0) - (q.n || 0); if (!d) d = (p.ms || 0) - (q.ms || 0); return (a ? d : -d) || String(lab(p)).localeCompare(String(lab(q))); });
      var mx = Math.max.apply(null, rows.map(val).concat([1])), all = ALLX[id] || rows.length <= 14, show = all ? rows : rows.slice(0, 12);
      return '<div class="pz-ibl pz-ifl' + (cls ? ' ' + cls : '') + '">' + show.map(function (x, i) { var z = !x.n && !x.ms;
        return '<div class="pz-ibr' + (z ? ' zero' : '') + '" style="--d:' + Math.min(i, 20) + '" title="' + esc(lab(x)) + '"><span class="r">' + (i + 1) + '</span><span class="n">' + esc(lab(x)) + '</span><span class="b"><i style="--v:' + Math.min(1, val(x) / mx).toFixed(3) + '"></i></span><span class="v">' +
          (z ? '<b>Never</b><small>' + (zlab || 'opened') + '</small>' : sub(x)) + '</span></div>'; }).join('') + '</div>' +
        (rows.length > 14 ? '<button type="button" class="pz-imore" data-iall="' + id + '">' + (all ? 'Show fewer' : 'Show all ' + rows.length) + ic(all ? 'up' : 'down') + '</button>' : '');
    }
    /* every Fast Pitch page (its tabs added up) or page › tab, every Fast Recruit page or section (recruit/proto.json), every Dashboard place */
    function placeRows(x, a, lvl) {
      var m = {}, kn = a === 'pitch' ? FP_PAGES : a === 'recruit' ? ((KN && KN.secs) || []) : [];
      kn.forEach(function (k) { var kk = lvl === 'pg' ? String(k).split(' › ')[0] : k; if (!m[kk]) m[kk] = { k: kk, n: 0, ms: 0, u: 0 }; });
      (x.secs || []).forEach(function (r) { if (r.a !== a || !r.k) return; var k = lvl === 'pg' ? String(r.k).split(' › ')[0] : r.k, o = m[k] || (m[k] = { k: k, n: 0, ms: 0, u: 0 });
        o.n += +r.n || 0; o.ms += +r.ms || 0; o.u = Math.max(o.u, +r.users || 0); });
      return Object.keys(m).map(function (k) { return m[k]; });
    }
    var PGV = { n: function (r) { return r.n; }, ms: function (r) { return r.ms; }, avg: function (r) { return r.n ? r.ms / r.n : 0; }, u: function (r) { return r.u; } };
    function flab(r) { return r.k.replace(/^(.+) › \1$/, '$1'); }
    function flowRows(x) { var fm = {}; ((KN && KN.flow) || []).forEach(function (k) { fm[k] = { k: k, n: 0, u: 0 }; });
      (x.flow || []).forEach(function (r) { var o = fm[r.k] || (fm[r.k] = { k: r.k, n: 0, u: 0 }); o.n += +r.n || 0; o.u = Math.max(o.u, +r.users || 0); }); return Object.keys(fm).map(function (k) { return fm[k]; }); }
    function featRows(x) { var tm = {}; FEAT.forEach(function (k) { tm[k] = { k: k, n: 0, u: 0 }; });
      (x.taps || []).forEach(function (r) { if (/^(signin|signup|perm|email|password|home|post|social-add)$/.test(r.k) || /^(a2hs|dc):/.test(r.k)) return; var k = /^cal:/.test(r.k) ? 'cal:*' : r.k, o = tm[k] || (tm[k] = { k: k, n: 0, u: 0 }); o.n += +r.n || 0; o.u = Math.max(o.u, +r.users || 0); });
      return Object.keys(tm).map(function (k) { return tm[k]; }); }
    function tlab(r) { return r.k === 'cal:*' ? 'Add to my calendar' : tapName(r.k); }
    function dts(t) { var d = new Date(t); try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); } catch (e) { return d.toISOString().slice(0, 10); } }
    function md(s) { return new Date(String(s).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }
    function ago(t) { var m = Math.round((Date.now() - Date.parse(t)) / 60e3); return m < 2 ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : md(t); }
    /* the Door counter (Ethan, Dec 11 2026): what reps logged (each person's own counter, D.doorStats -> shp_doors_insights) and
       how the counter itself is used (nav/shpnav.js SHPTrack.door: 'dc:' taps, and opening it as the Dashboard place 'Door counter').
       Without the per-person totals yet (database not updated), the team totals come from the logged changes instead. */
    function dcTap(x, k) { var o = { n: 0, u: 0 }; (x.taps || []).forEach(function (r) { if (r.k === 'dc:' + k) { o.n += +r.n || 0; o.u = Math.max(o.u, +r.users || 0); } }); return o; }
    function dcNet(x, k) { return Math.max(0, dcTap(x, k + '+').n - dcTap(x, k + '-').n); }
    function doorsCard(x, P) {
      var who = {}; P.forEach(function (r) { who[r.p.id] = r.p; });
      var L = (DS || []).filter(function (r) { return who[r.u]; }).map(function (r) { return { p: who[r.u], doors: +r.doors || 0, inst: +r.inst || 0, upg: +r.upg || 0, days: +r.days || 0, last: r.last || '' }; });
      var sum = function (k) { return L.reduce(function (a, r) { return a + r[k]; }, 0); };
      var tDoors = DS ? sum('doors') : dcNet(x, 'doors'), tInst = DS ? sum('inst') : dcNet(x, 'inst'), tUpg = DS ? sum('upg') : dcNet(x, 'upg');
      var lg = DS ? L.length : Math.max(dcTap(x, 'doors+').u, dcTap(x, 'inst+').u, dcTap(x, 'upg+').u, dcTap(x, 'row+').u);
      var op = { n: 0, u: 0 }; (x.secs || []).forEach(function (r) { if (r.a === 'home' && r.k === 'Door counter') { op.n += +r.n || 0; op.u = Math.max(op.u, +r.users || 0); } });
      var pill = dcTap(x, 'pill+'), via = dcTap(x, 'viapill+');
      var use = [op.n ? 'Opened ' + pl(op.n, 'time', 'times') + ' by ' + pl(op.u, 'person', 'people') : 'Not opened as a card yet',
        pill.n ? 'Minimized to the pill ' + pl(pill.n, 'time', 'times') : '', via.n ? pl(via.n, 'tap', 'taps') + ' on the pill' : ''].filter(Boolean).join(' · ');
      var tiles = '<div class="pz-ins2 pz-idc4"><div class="ok"><b>' + tDoors + '</b><small>Doors knocked</small></div><div class="y"><b>' + tInst + '</b><small>Installs</small></div><div class="u"><b>' + tUpg + '</b><small>Upgrades</small></div><div><b>' + lg + '</b><small>' + (lg === 1 ? 'Person counting' : 'People counting') + '</small></div></div>';
      var V = { doors: function (r) { return r.doors; }, inst: function (r) { return r.inst; }, upg: function (r) { return r.upg; } }, NM = { doors: ['door', 'doors'], inst: ['install', 'installs'], upg: ['upgrade', 'upgrades'] };
      var LS = L.slice().sort(function (a, b) { return V[dcb](b) - V[dcb](a) || b.doors - a.doors || a.p.n.localeCompare(b.p.n); });
      var list = !DS ? '<p class="pz-itip2">Each person’s totals show here after the next database update.</p>' : LS.length ? '<div class="pz-isub">' + seg('dcb', [['doors', 'Doors'], ['inst', 'Installs'], ['upg', 'Upgrades']], dcb, 'Rank by') + '</div>' +
        ibars(LS.slice(0, ALLX.dc ? 200 : 10), V[dcb], function (r) { return r.p.n; }, function (r) {
          return '<b>' + pl(V[dcb](r), NM[dcb][0], NM[dcb][1]) + '</b><small>' + ['doors', 'inst', 'upg'].filter(function (k) { return k !== dcb; }).map(function (k) { return pl(r[k], NM[k][0], NM[k][1]); }).concat([pl(r.days, 'day', 'days')]).join(' · ') + '</small>'; }, 'ppl') +
        (LS.length > 10 ? '<button type="button" class="pz-imore" data-iall="dc">' + (ALLX.dc ? 'Show fewer' : 'Show all ' + LS.length) + ic(ALLX.dc ? 'up' : 'down') + '</button>' : '') : none('Nobody has logged doors in this range');
      return card('Door counter', tiles + '<div class="pz-isub"><span class="pz-isum">' + use + '</span></div>' + list, 'wide', 'door');
    }
    /* Device mix (Ethan, Dec 17 2026): what share of people use the apps on a computer, an iPhone, the iPhone Duo or an iPad, and on
       which screen sizes. Each person counts once, on the device they used most in the range (then, inside it, the size they used
       most), so the shares add up to 100%. From shp_insights 'dmix' (time per person and screen); before that database update it
       estimates from the screen totals ('scr'), where someone on two sizes counts twice. Keys come from nav/shpnav.js SHPTrack scrK. */
    var DMT = [['desk', 'Computer'], ['iphone', 'iPhone'], ['duo', 'iPhone Duo'], ['ipad', 'iPad'], ['android', 'Android'], ['other', 'Other']];
    function dmKind(k) { var m = /^(\w+) (\d+)x(\d+)/.exec(k || ''); if (!m) return { t: 'other', s: 'Unknown' };
      var t = m[1], a = +m[2], b = +m[3], F = window.SHPFeedback, nm = function () { return (F && F.sizeName ? F.sizeName(m[1] + ' ' + m[2] + 'x' + m[3]) : '') || ''; };
      if (t === 'Duo') return { t: 'duo', s: a >= 600 ? 'Open' : 'Closed', d: b + '×' + a };
      if (t === 'iPhone' && b < 1.7 * a) return { t: 'duo', s: 'Open or closed (before Dec 17)', d: b + '×' + a };
      if (t === 'iPad' && b > 1.8 * a) return { t: 'iphone', s: 'iPhone (desktop site)', d: b + '×' + a };
      if (t === 'iPad') return { t: 'ipad', s: nm() || 'iPad', d: b + '×' + a };
      if (t === 'iPhone') return { t: 'iphone', s: nm() || 'iPhone', d: b + '×' + a };
      if (t === 'Computer') return { t: 'desk', s: b + '×' + a + ' screen', d: '' };
      if (t === 'Android') return { t: 'android', s: b + '×' + a + ' screen', d: '' };
      return { t: 'other', s: t, d: b + '×' + a }; }
    function devMix(x) {
      var est = !x.dmix, T = {}, Z = {}, n = 0, multi = 0;
      DMT.forEach(function (d) { T[d[0]] = { k: d[0], lab: d[1], u: 0, ms: 0 }; Z[d[0]] = {}; });
      if (!est) {
        var per = {}; x.dmix.forEach(function (r) { var p = per[r.u] || (per[r.u] = {}), c = dmKind(r.k), q = p[c.t] || (p[c.t] = { ms: 0, n: 0, z: {} }), z = q.z[c.s] || (q.z[c.s] = { ms: 0, n: 0, d: c.d });
          q.ms += +r.ms || 0; q.n += +r.n || 0; z.ms += +r.ms || 0; z.n += +r.n || 0; });
        var top = function (o) { return Object.keys(o).sort(function (a, b) { return o[b].ms - o[a].ms || o[b].n - o[a].n; })[0]; };
        Object.keys(per).forEach(function (u) { var p = per[u], t = top(p); if (!t) return; n++; if (Object.keys(p).length > 1) multi++;
          Object.keys(p).forEach(function (k) { T[k].ms += p[k].ms; }); T[t].u++;   /* (time: everyone's time on that device) */
          var sz = top(p[t].z), o = Z[t][sz] || (Z[t][sz] = { k: sz, d: p[t].z[sz].d, u: 0 }); o.u++; });
      } else {
        var bk = {}; (x.scr || []).forEach(function (r) { var k = String(r.k || '').replace(/ [LP]$/, ''), o = bk[k] || (bk[k] = { u: 0, ms: 0 }); o.u = Math.max(o.u, +r.users || 0); o.ms += +r.ms || 0; });
        Object.keys(bk).forEach(function (k) { var c = dmKind(k), o = bk[k]; n += o.u; T[c.t].u += o.u; T[c.t].ms += o.ms; var z = Z[c.t][c.s] || (Z[c.t][c.s] = { k: c.s, d: c.d, u: 0 }); z.u += o.u; });
      }
      return { n: n, multi: multi, est: est, T: T, Z: Z };
    }
    function pct(v, n) { if (!n || !v) return '0%'; var p = 100 * v / n; return (p < 1 ? '<1' : Math.round(p)) + '%'; }
    function mixCard(x) {
      var M = devMix(x), n = M.n, CL = { desk: 'g', iphone: 'y', duo: 'w', ipad: 'g2', android: 'w2', other: 'w2' };
      var TL = DMT.map(function (d) { return M.T[d[0]]; }).filter(function (t) { return /^(desk|iphone|duo|ipad)$/.test(t.k) || t.u; });
      var head = '<div class="pz-isub">' + seg('dmv', [['type', 'Devices'], ['size', 'Screen sizes']], dmv, 'Show') + '</div>';
      if (!n) return card('Device mix', head + none(D.server() && !D.art && !('scr' in x) ? 'Starts once the latest database update is in (supabase.sql)' : 'No device data yet for this range'), 'wide', 'phone');
      var stack = '<div class="pz-dmx" role="img" aria-label="' + esc(TL.map(function (t) { return t.lab + ' ' + pct(t.u, n); }).join(', ')) + '">' +
        TL.filter(function (t) { return t.u; }).map(function (t) { return '<i class="' + CL[t.k] + '" style="--v:' + (t.u / n).toFixed(4) + '"></i>'; }).join('') + '</div>';
      var html;
      if (dmv === 'type') {
        html = stack + '<div class="pz-dml">' + TL.map(function (t) { return '<div class="' + (t.u ? '' : 'zero') + '"><i class="' + CL[t.k] + '"></i><span>' + t.lab + '</span><b>' + pct(t.u, n) + '</b><small>' + pl(t.u, 'person', 'people') + (t.ms ? ' · ' + dur(t.ms) : '') + '</small></div>'; }).join('') + '</div>';
      } else {
        var mx = 0; TL.forEach(function (t) { Object.keys(M.Z[t.k]).forEach(function (s) { mx = Math.max(mx, M.Z[t.k][s].u); }); });
        html = TL.filter(function (t) { return t.u; }).sort(function (a, b) { return b.u - a.u; }).map(function (t) {
          var L = Object.keys(M.Z[t.k]).map(function (s) { return M.Z[t.k][s]; }).sort(function (a, b) { return b.u - a.u || a.k.localeCompare(b.k); });
          var cut = !ALLX['dm' + t.k] && L.length > 6, show = cut ? L.slice(0, 5) : L;
          return '<div class="pz-dmg"><small class="pz-ivl"><i class="' + CL[t.k] + '"></i>' + t.lab + ' · ' + pct(t.u, n) + '</small>' +
            ibars(show, function (r) { return r.u; }, function (r) { return r.k + (r.d && r.k.indexOf(r.d) < 0 ? ' · ' + r.d : ''); }, function (r) { return '<b>' + pct(r.u, n) + '</b><small>' + pl(r.u, 'person', 'people') + '</small>'; }, 'dm ' + CL[t.k], null, mx || 1) +
            (L.length > 6 ? '<button type="button" class="pz-imore" data-iall="dm' + t.k + '">' + (cut ? 'Show all ' + L.length : 'Show fewer') + ic(cut ? 'down' : 'up') + '</button>' : '') + '</div>'; }).join('');
      }
      var foot = M.est ? 'An estimate until the latest database update is in: someone on two screens counts twice.'
        : 'Of ' + pl(n, 'person', 'people') + ', each counted once on the device they used most' + (M.multi ? ' (' + M.multi + ' also used another)' : '') + '.';
      return card('Device mix', head + html + '<p class="pz-itip2">' + foot + '</p>', 'wide', 'phone');
    }
    /* sessions by how the app was opened: the Home Screen app or a browser tab ('iPad · Home Screen' -> 'Home Screen') */
    function hsRows(L) { var m = {}; L.forEach(function (r) { var k = /Home Screen/.test(r.k) ? 'Home Screen app' : 'Browser'; m[k] = (m[k] || 0) + (+r.n || 0); });
      return Object.keys(m).map(function (k) { return { k: k, n: m[k] }; }).sort(function (a, b) { return b.n - a.n; }); }
    function rngName() { return R.filter(function (r) { return +r[0] === days; })[0][1].toLowerCase(); }
    function draw() {
      CI = 0;
      /* errors with nothing to fix ("Script error." the browser hides, wallet / extension scripts, ResizeObserver notes) left out; older app copies still sent them */
      if (X && X.errs) X.errs = X.errs.filter(function (r) { return !/^Script error\.?( · :0)?$|ResizeObserver loop|ethereum|web3|extension:|webkit-masked-url/i.test(String(r.k || '')); });
      var x = X, P = x.people || [], from = dayStr(days), act = P.filter(function (r) { return r.last && r.last >= from; }).length;
      var tot = (x.apps || []).reduce(function (a, r) { return a + (+r.ms || 0); }, 0), ss = +x.sess || 0;
      var now = P.filter(function (r) { return r.p.lastSeen && Date.now() - r.p.lastSeen < 10 * 60e3; }).length;
      var ret = P.filter(function (r) { return r.rdays >= 2; }).length, shares = S.reduce(function (a, s) { return a + (+s.shares || 0); }, 0);
      /* active people per day, last 30 days */
      var dl = [], dm = {}; (x.daily || []).forEach(function (d) { dm[d.d] = d; }); for (var i = 29; i >= 0; i--) { var ds = dayStr(i + 1), o = dm[ds] || {}; dl.push({ d: ds, u: +o.users || 0, ms: +o.ms || 0 }); }
      var mx = Math.max.apply(null, dl.map(function (d) { return d.u; }).concat([1]));
      var spark = '<svg class="pz-spk" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="' + dl.map(function (d, i) { return (i ? 'L' : 'M') + (i * 100 / 29).toFixed(1) + ' ' + (26 - 24 * d.u / mx).toFixed(1); }).join('') + '"/></svg>';
      var T = [
        { v: now, f: 'n', lab: 'Active now', ic: 'bolt', cls: 'live' + (now ? '' : ' idle') },
        { v: act, f: 'n', lab: 'Active people', sub: P.length ? 'of ' + P.length : '', ic: 'users', cls: 'pz-itop', x: spark },
        { v: tot, f: 'dur', lab: 'Time in the apps', ic: 'clock' },
        { v: act ? tot / act : 0, f: 'dur', lab: 'Per active person', ic: 'eye' },
        { v: ss, f: 'n', lab: 'Sessions', ic: 'play' },
        { v: ss ? tot / ss : 0, f: 'dur', lab: 'Average session', ic: 'chart' },
        { v: ret, f: 'n', lab: days > 1 ? 'Came back 2+ days' : 'Came back', sub: act ? 'of ' + act : '', ic: 'rep' },
        { v: shares, f: 'n', lab: 'Social shares', ic: 'send', cls: 'y' }];
      var kp = '<div class="pz-its">' + T.map(function (k, i) { return '<div class="pz-it ' + (k.cls || '') + '" style="--i:' + i + '"><span class="ico">' + ic(k.ic) + '</span>' +
        '<b><span data-cu="' + (+k.v || 0) + '" data-fmt="' + k.f + '">' + fmtv(k.v, k.f) + '</span>' + (k.sub ? ' <i>' + k.sub + '</i>' : '') + '</b><small>' + k.lab + '</small>' + (k.x || '') + '</div>'; }).join('') + '</div>';
      var daily = '<div class="pz-idc" role="group" aria-label="Active people per day, last 30 days">' + dl.map(function (d, i) { var dt = new Date(d.d + 'T12:00:00');
        return '<button type="button" class="' + (i >= 30 - days ? 'in' : '') + '" style="--d:' + i + '" ' + tipA(dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + pl(d.u, 'person', 'people') + ' · ' + dur(d.ms)) + '><i style="--v:' + (d.u / mx).toFixed(3) + '"></i></button>'; }).join('') +
        '</div><div class="pz-idx"><span>' + new Date(dl[0].d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + '</span><b class="pz-itip">Tap a day</b><span>Today</span></div>';
      var apps = INSAPP.map(function (a) { var r = (x.apps || []).filter(function (y) { return y.a === a[0]; })[0] || {}; return { n: a[1], ms: +r.ms || 0, o: +r.opens || 0, u: +r.users || 0 }; });
      var hrs = []; for (var h = 0; h < 24; h++) hrs.push(0); (x.hours || []).forEach(function (r) { hrs[+r.k] = +r.ms || 0; });
      var hm = Math.max.apply(null, hrs.concat([1])), devT = (x.devs || []).reduce(function (a, r) { return a + (+r.n || 0); }, 0);
      var quiet = P.filter(function (r) { return r.week === 0 && !(r.last && x.wk0 && r.last >= x.wk0) && r.p.id !== ME.id; }).sort(function (a, b) { return (b.last || '').localeCompare(a.last || '') || a.p.n.localeCompare(b.p.n); });
      var rngOf = function (r) { return r.rng || (days <= 7 ? r.week : 0); };
      var topP = P.filter(function (r) { return rngOf(r) > 0; }).sort(function (a, b) { return rngOf(b) - rngOf(a); }).slice(0, 10);
      /* every page or section */
      var PR = placeRows(x, pga, pga === 'home' ? 'sec' : pgl), pz = PR.filter(function (r) { return !r.n && !r.ms; }).length;
      var pages = card('Every ' + (pga === 'home' ? 'Dashboard place' : pgl === 'pg' ? 'page' : 'section') + (pz ? ' · <em class="pz-iz">' + pz + ' never opened</em>' : ''),
        '<div class="pz-isub">' + seg('pga', INSAPP, pga, 'App') + (pga === 'home' ? '' : seg('pgl', [['pg', 'Pages'], ['sec', 'Sections']], pgl, 'Show')) + '</div>' +
        '<div class="pz-isub">' + seg('pgb', [['n', 'Views'], ['ms', 'Time'], ['avg', 'Avg stay'], ['u', 'People']], pgb, 'Rank by') + ordBtn('pg') + '</div>' +
        (PR.length ? rlist('pg', PR, PGV[pgb], function (r) { return r.k; }, function (r) {
          return '<b>' + (pgb === 'ms' ? dur(r.ms) : pgb === 'avg' ? dur(PGV.avg(r)) + ' avg' : pgb === 'u' ? pl(r.u, 'person', 'people') : pl(r.n, 'view', 'views')) + '</b><small>' +
            [pgb === 'n' ? '' : pl(r.n, 'view', 'views'), pgb === 'ms' ? '' : dur(r.ms), pgb === 'u' ? '' : pl(r.u, 'person', 'people')].filter(Boolean).join(' · ') + '</small>'; }, 'opened', 'secs') : none()), 'wide', 'doc');
      /* social media shares: each post, how often it was shared, saved or its caption copied, and by whom */
      var who = {}; P.forEach(function (r) { who[r.p.id] = r.p; });
      var SL = S.slice().sort(function (a, b) { var d = (+a.shares || 0) - (+b.shares || 0) || (+a.total || 0) - (+b.total || 0); return ord('so') === 'asc' ? d : -d; });
      var soc = card('Shareable content shares' + (shares ? ' · ' + shares : ''), (SL.length ? '<div class="pz-isub"><span class="pz-isum">' + pl(SL.length, 'post', 'posts') + ' · ' + pl(S.reduce(function (a, s) { return a + (+s.total || 0); }, 0), 'action', 'actions') + '</span>' + ordBtn('so') + '</div>' +
        '<div class="pz-iso">' + SL.slice(0, ALLX.so ? 100 : 8).map(function (s, i) { var W = s.who || [], op = !!SOP[s.k], th = safeUrl(s.th || '') || (/^connect\/social\/[\w.-]+$/.test(s.th || '') ? s.th : '');
          return '<div class="pz-isr' + (op ? ' op' : '') + '" style="--d:' + i + '"><button type="button" class="pz-ish" data-isoc="' + esc(s.k) + '" aria-expanded="' + op + '">' +
            '<span class="th">' + (th ? '<img src="' + esc(th) + '" alt="" loading="lazy" draggable="false">' : ic('img')) + '</span>' +
            '<span class="tx"><b>' + esc(s.cap || 'Post') + '</b><small>' + libName(s.lib) + ' · last ' + ago(s.last) + '</small>' +
            '<span class="wh">' + W.slice(0, 5).map(function (w) { var p = who[w.u]; return p ? av(p) : '<span class="pz-av">' + esc(String(w.name || '?').charAt(0)) + '</span>'; }).join('') + (W.length > 5 ? '<em>+' + (W.length - 5) + '</em>' : '') + '</span></span>' +
            '<span class="ct"><span class="sh"><b>' + (+s.shares || 0) + '</b><small>' + ((+s.shares || 0) === 1 ? 'share' : 'shares') + '</small></span><span class="mn">' + (+s.saves || 0) + ' saved · ' + (+s.copies || 0) + ' copied</span></span>' + ic('down') + '</button>' +
            (op ? '<div class="pz-isw">' + W.map(function (w) { var p = who[w.u];
              return '<div>' + (p ? av(p) : '<span class="pz-av">' + esc(String(w.name || '?').charAt(0)) + '</span>') + '<b>' + esc((p && p.n) || w.name || 'Someone') + '</b><small>' + (p && p.teamName ? esc(p.teamName) + ' · ' : '') + ago(w.last) + '</small>' +
                '<span>' + (+w.sh ? pl(+w.sh, 'share', 'shares') : '') + (+w.n > +w.sh ? (+w.sh ? ' · ' : '') + ((+w.n) - (+w.sh)) + ' saved / copied' : '') + '</span></div>'; }).join('') + '</div>' : '') + '</div>'; }).join('') + '</div>' +
        (SL.length > 8 ? '<button type="button" class="pz-imore" data-iall="so">' + (ALLX.so ? 'Show fewer' : 'Show all ' + SL.length) + ic(ALLX.so ? 'up' : 'down') + '</button>' : '')
        : none(D.server() || D.art ? 'No posts shared from Shareable content in this range' : 'Shares show here once people share from Shareable content')), 'wide', 'send');
      /* divisions side by side */
      var DV = ALL ? D.TEAMS.map(function (t) { var ps = P.filter(function (r) { return r.p.team === t.id; }), a = ps.filter(function (r) { return r.last && r.last >= from; });
        return { n: t.n, ms: ps.reduce(function (s, r) { return s + rngOf(r); }, 0), a: a.length, t: ps.length }; }).filter(function (d) { return d.t; }) : [];
      var divs = DV.length > 1 ? card('Divisions', ibars(DV.sort(function (a, b) { return b.ms - a.ms; }), function (d) { return d.ms; }, function (d) { return d.n; }, function (d) {
        return '<b>' + dur(d.ms) + '</b><small>' + d.a + ' of ' + d.t + ' active · ' + (d.a ? dur(d.ms / d.a) : '0m') + ' each</small>'; }), '', 'trophy') : '';
      /* new accounts and who hasn't started yet */
      var NW = P.filter(function (r) { return r.p.created && dts(r.p.created) >= from; }).sort(function (a, b) { return b.p.created - a.p.created; });
      var NV = P.filter(function (r) { return !r.total && r.p.id !== ME.id; });
      var newc = card('New accounts', '<div class="pz-ins2"><div><b>' + NW.length + '</b><small>joined ' + (days === 1 ? 'today' : 'in ' + rngName()) + '</small></div><div class="' + (NV.length ? 'warn' : 'ok') + '"><b>' + NV.length + '</b><small>never used an app</small></div></div>' +
        (NW.length ? '<div class="pz-iq">' + NW.slice(0, 16).map(function (r) { return '<span>' + av(r.p) + '<b>' + esc(r.p.n) + '</b><small>' + md(dts(r.p.created)) + ' · ' + (r.total ? dur(r.total) + ' so far' : 'not started') + '</small></span>'; }).join('') + '</div>' : '') +
        (NV.length ? '<small class="pz-ivl pz-ivg">Signed up, never used an app</small><div class="pz-iq">' + NV.slice(0, 24).map(function (r) { return '<span>' + av(r.p) + '<b>' + esc(r.p.n) + '</b><small>' + esc(r.p.teamName || '') + '</small></span>'; }).join('') + (NV.length > 24 ? '<span class="more">+' + (NV.length - 24) + '</span>' : '') + '</div>' : ''), '', 'users');
      /* who keeps coming back */
      var RD = P.filter(function (r) { return r.rdays > 0; }).sort(function (a, b) { return b.rdays - a.rdays || rngOf(b) - rngOf(a); }).slice(0, 10);
      var back = days > 1 ? card('Most days active', RD.length ? ibars(RD, function (r) { return r.rdays; }, function (r) { return r.p.n; }, function (r) { return '<b>' + pl(r.rdays, 'day', 'days') + '</b><small>' + dur(rngOf(r)) + '</small>'; }, 'ppl', null, Math.min(days, 30)) : none(), '', 'cal') : '';
      var FR = flowRows(x), FT = featRows(x), dcard = doorsCard(x, P);
      body.innerHTML = kp +
        card('Active people per day', daily, 'wide', 'users') +
        card('Time by app', ibars(apps, function (a) { return a.ms; }, function (a) { return a.n; }, function (a) { return '<b>' + dur(a.ms) + '</b><small>' + pl(a.u, 'person', 'people') + ' · ' + pl(a.o, 'open', 'opens') + '</small>'; }), '', 'clock') +
        card('Most time · ' + rngName(), topP.length ? ibars(topP, rngOf, function (r) { return r.p.n; }, function (r) { return '<b>' + dur(rngOf(r)) + '</b><small>' + esc(r.p.teamName || '') + '</small>'; }, 'ppl') : none('No time logged in this range yet'), '', 'trophy') +
        dcard + pages + soc + divs + back + newc +
        card('Custom flow' + (FR.filter(function (r) { return !r.n; }).length ? ' · <em class="pz-iz">' + FR.filter(function (r) { return !r.n; }).length + ' never added</em>' : ''),
          FR.length ? '<div class="pz-isub"><span class="pz-isum">Fast Recruit sections added to a Custom flow</span>' + ordBtn('fl') + '</div>' + rlist('fl', FR, function (r) { return r.n; }, flab, function (r) { return '<b>' + pl(r.n, 'add', 'adds') + '</b><small>' + pl(r.u, 'person', 'people') + '</small>'; }, 'added', 'secs') : none(), '', 'plus') +
        card('Dashboard features' + (FT.filter(function (r) { return !r.n; }).length ? ' · <em class="pz-iz">' + FT.filter(function (r) { return !r.n; }).length + ' never tapped</em>' : ''),
          '<div class="pz-isub"><span class="pz-isum">Taps on the Dashboard</span>' + ordBtn('ft') + '</div>' + rlist('ft', FT, function (r) { return r.n; }, tlab, function (r) { return '<b>' + pl(r.n, 'tap', 'taps') + '</b><small>' + pl(r.u, 'person', 'people') + '</small>'; }, 'tapped'), '', 'bolt') +
        card('When people use it', '<div class="pz-ihr" role="group" aria-label="Time in the apps by hour of day">' + hrs.map(function (v, h) { return '<button type="button" style="--d:' + h + '" ' + tipA(((h % 12) || 12) + (h < 12 ? ' am' : ' pm') + ' · ' + dur(v)) + '><i style="--v:' + (v / hm).toFixed(3) + '"></i></button>'; }).join('') +
          '</div><div class="pz-idx"><span>12 am</span><span>6 am</span><span>Noon</span><span>6 pm</span><span>11 pm</span></div><p class="pz-itip2">Each person’s own time of day</p>', '', 'clock') +
        mixCard(x) +
        card('Home Screen app or browser', devT ? hsRows(x.devs || []).map(function (r) { var pc = Math.round(100 * r.n / devT); return '<div class="pz-idv"><span>' + esc(r.k) + '</span><b>' + pc + '%</b><i style="--v:' + (pc / 100).toFixed(3) + '"></i></div>'; }).join('') + '<p class="pz-itip2">Share of sessions</p>' : none(), '', 'fit') +
        card('Not active this week' + (quiet.length ? ' · ' + quiet.length : ''), quiet.length ? '<div class="pz-iq">' + quiet.slice(0, 24).map(function (r) { return '<span>' + av(r.p) + '<b>' + esc(r.p.n) + '</b><small>' + (r.last ? 'Last ' + md(r.last) : 'Never') + '</small></span>'; }).join('') + (quiet.length > 24 ? '<span class="more">+' + (quiet.length - 24) + '</span>' : '') + '</div>' : none('Everyone has used the apps this week'), 'wide', 'alert') +
        works(x, tot, ss) +
        ((x.errs || []).length ? card('App errors', '<p class="pz-itip2">Problems the apps ran into on people’s devices. Send this to whoever fixes the app.</p>' + (x.errs || []).slice(0, 10).map(function (r) { return '<div class="pz-ier"><span>' + esc((APPN[r.a] || r.a) + ' · ' + r.k) + '</span><b>' + r.n + '×</b></div>'; }).join(''), 'wide', 'bug') : '') +
        (D.server() ? '' : '<p class="pz-note">Preview: these numbers come from this device only. Once the team server is connected they cover everyone.</p>');
      navFill();
      if (fresh) { fresh = false; body.classList.remove('anim'); void body.offsetWidth; body.classList.add('anim'); countUp(body); clearTimeout(body._at); body._at = setTimeout(function () { body.classList.remove('anim'); }, 1600); }
    }
    /* numbers count up from 0 when the dashboard opens or the range changes (not with reduced motion) */
    function countUp(root) {
      var rm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; if (rm) return;
      $$('[data-cu]', root).forEach(function (el) { var to = +el.dataset.cu || 0, f = el.dataset.fmt, t0 = 0; if (!to) return;
        function step(t) { if (!t0) t0 = t; var p = Math.min(1, (t - t0) / 1000), e = 1 - Math.pow(1 - p, 3); el.textContent = fmtv(f === 'dur' ? Math.round(to * e / 60e3) * 60e3 : to * e, f); if (p < 1 && el.isConnected) requestAnimationFrame(step); else el.textContent = fmtv(to, f); }
        el.textContent = fmtv(0, f); requestAnimationFrame(step); });
    }
    function never(r) { return r.n ? '' : 'zero'; }
    /* crashes: by section, screen size + orientation and version, each against the time spent there (per 10 hours active) */
    function works(x, tot, ss) {
      var NEW = D.server() && !D.art && !('scr' in x), upd = none('Starts once the latest database update is in (supabase.sql)');
      /* crashes */
      var CR = (x.crash || []).map(function (r) { return { a: r.a, k: r.k, n: +r.n || 0, u: +r.users || 0 }; }), fromFb = false;
      if (!CR.length && (x.fbc || []).length) { fromFb = true; CR = x.fbc.map(function (r) { return { a: r.a, k: r.k || 'Unknown', n: +r.n || 0, u: +r.users || 0 }; }); }
      var secT = {}; (x.secs || []).forEach(function (r) { secT[r.a + '\u0001' + r.k] = (secT[r.a + '\u0001' + r.k] || 0) + (+r.ms || 0); });
      CR.forEach(function (r) { r.ms = secT[r.a + '\u0001' + r.k] || 0; r.rt = r.ms ? r.n / (r.ms / 36e5) : 0; });
      CR.sort(function (a, b) { return b.n - a.n || b.rt - a.rt; });
      var nCr = (x.cscr || []).reduce(function (a, r) { return a + (+r.n || 0); }, 0) || CR.reduce(function (a, r) { return a + r.n; }, 0);
      var free = ss ? Math.max(0, Math.round(1000 * (1 - Math.min(1, nCr / ss))) / 10) : null, errN = (x.errs || []).reduce(function (a, r) { return a + (+r.n || 0); }, 0);
      var skp = '<div class="pz-kp pz-iskp">' + [[nCr, 'Crashes', nCr ? 'bad' : 'ok'], [free == null ? '–' : free + '%', 'Crash-free sessions', free == null ? '' : free >= 99 ? 'ok' : free < 95 ? 'bad' : ''], [rtxt(rate(nCr, tot)), 'Per 10 h in the apps', ''], [errN, 'Script errors', errN ? 'warn' : 'ok']]
        .map(function (k) { return '<div class="' + k[2] + '"><b>' + k[0] + '</b><small>' + k[1] + '</small></div>'; }).join('') + '</div>';
      var bySec = card('Crashes by section', CR.length ? ibars(CR.slice(0, 12), function (r) { return r.n; }, function (r) { var an = APPN[r.a] || r.a || ''; return r.k && r.k !== an ? an + ' › ' + r.k : an; }, function (r) {
          return '<b>' + r.n + (r.n === 1 ? ' crash' : ' crashes') + '</b><small>' + r.u + (r.u === 1 ? ' person' : ' people') + (r.ms ? ' · ' + rtxt(r.rt) + ' per hour there' : '') + '</small>'; }, 'secs bad') +
          (fromFb ? '<p class="pz-itip2">From crash reports (Settings › Feedback)</p>' : '') : NEW && !(x.fbc || []).length ? upd : '<p class="pz-inone pz-iok">' + ic('check') + 'No crashes in this range</p>', 'wide', 'alert');
      /* by screen size + orientation, normalised by time on that screen */
      var sm = {}; (x.scr || []).forEach(function (r) { sm[r.k] = { k: r.k, ms: +r.ms || 0, s: +r.n || 0, n: 0 }; });
      (x.cscr || []).forEach(function (r) { var o = sm[r.k] || (sm[r.k] = { k: r.k, ms: 0, s: 0, n: 0 }); o.n += +r.n || 0; });
      var SC = Object.keys(sm).map(function (k) { var o = sm[k]; o.rt = rate(o.n, o.ms); o.ok = o.ms >= 30 * 60e3; return o; })
        .sort(function (a, b) { return (b.ok - a.ok) || b.rt - a.rt || b.n - a.n || b.ms - a.ms; });
      var okL = SC.filter(function (r) { return r.ok; }), worst = okL.length > 1 && okL[0].rt > 0 ? okL[0].k : '', best = okL.length > 1 ? okL[okL.length - 1].k : '';
      var scrHtml = SC.length ? ibars(SC.slice(0, 12), function (r) { return r.rt; }, function (r) { var nm = scrName(r.k); return nm.n + ' · ' + nm.d; }, function (r) {
          return '<b>' + (r.ms >= 60e3 ? rtxt(r.rt) + ' / 10 h' : r.n + (r.n === 1 ? ' crash' : ' crashes')) + '</b><small>' + r.n + (r.n === 1 ? ' crash · ' : ' crashes · ') + dur(r.ms) + (r.ok ? '' : ' · little use') + '</small>'; }, 'secs bad scr',
          function (r) { return (r.k === worst ? 'worst' : r.k === best ? 'best' : '') + (r.n ? '' : ' zero'); }) +
          '<p class="pz-itip2">Crashes per 10 hours used on each screen' + (worst || best ? ' · <i class="pz-dot bad"></i>worst <i class="pz-dot ok"></i>best' : '') + '</p>'
        : (x.fbs || []).length ? ibars(x.fbs.slice(0, 10), function (r) { return +r.n; }, function (r) { var nm = scrName(r.scr); return r.scr ? nm.n + ' · ' + nm.d : (r.model || 'Unknown') + ' · ' + (r.o || ''); }, function (r) { return '<b>' + r.n + '</b><small>crash reports</small>'; }, 'secs bad')
        : NEW ? upd : none('No screen data yet for this range');
      var byScr = card('Crashes by screen', scrHtml, '', 'phone');
      /* by version */
      var vm = {}; (x.ver || []).forEach(function (r) { var k = r.a + '\u0001' + r.k; vm[k] = { a: r.a, k: r.k, ms: +r.ms || 0, n: 0 }; });
      (x.cver || []).forEach(function (r) { var k = r.a + '\u0001' + r.k, o = vm[k] || (vm[k] = { a: r.a, k: r.k, ms: 0, n: 0 }); o.n += +r.n || 0; });
      var VL = Object.keys(vm).map(function (k) { var o = vm[k]; o.rt = rate(o.n, o.ms); return o; }).filter(function (o) { return o.ms >= 60e3 || o.n; }).sort(function (a, b) { return b.rt - a.rt || b.ms - a.ms; });
      var byVer = card('Crashes by version', VL.length ? ibars(VL.slice(0, 10), function (r) { return r.rt; }, function (r) { return (APPN[r.a] || r.a) + ' ' + r.k; }, function (r) {
          return '<b>' + (!r.n ? 'No crashes' : r.ms >= 60e3 ? rtxt(r.rt) + ' / 10 h' : r.n + (r.n === 1 ? ' crash' : ' crashes')) + '</b><small>' + r.n + (r.n === 1 ? ' crash · ' : ' crashes · ') + dur(r.ms) + '</small>'; }, 'secs bad', never) : NEW ? upd : none('No version data yet for this range'));
      return '<h3 class="pz-isec">Stability</h3>' + skp + bySec + byScr + byVer;
    }
    function dayStr(back) { var d = new Date(Date.now() - (back - 1) * 864e5); try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); } catch (e) { return d.toISOString().slice(0, 10); } }
    /* a post's picture that is gone (removed post): the placeholder icon instead */
    box.addEventListener('error', function (e) { var t = e.target; if (t && t.tagName === 'IMG' && t.parentNode && t.parentNode.classList.contains('th')) t.outerHTML = ic('img'); }, true);
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-rng]'); if (b) { days = +b.dataset.rng; ls('shpc_irng', String(days)); $$('[data-rng]', box).forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); }); load(); return; }
      b = e.target.closest('[data-pga]'); if (b) { pga = b.dataset.pga; ls('shpc_pga', pga); ALLX.pg = false; draw(); return; }
      b = e.target.closest('[data-pgl]'); if (b) { pgl = b.dataset.pgl; ls('shpc_pgl', pgl); ALLX.pg = false; draw(); return; }
      b = e.target.closest('[data-pgb]'); if (b) { pgb = b.dataset.pgb; ls('shpc_pgb', pgb); draw(); return; }
      b = e.target.closest('[data-dmv]'); if (b) { dmv = b.dataset.dmv; ls('shpc_idmv', dmv); draw(); return; }
      b = e.target.closest('[data-dcb]'); if (b) { dcb = b.dataset.dcb; ls('shpc_idcb', dcb); draw(); return; }
      b = e.target.closest('[data-iord]'); if (b) { var k = b.dataset.iord; IO[k] = ord(k) === 'asc' ? 'desc' : 'asc'; ls('shpc_iord', JSON.stringify(IO)); draw(); return; }
      b = e.target.closest('[data-iall]'); if (b) { ALLX[b.dataset.iall] = !ALLX[b.dataset.iall]; draw(); return; }
      b = e.target.closest('[data-isoc]'); if (b) { SOP[b.dataset.isoc] = !SOP[b.dataset.isoc]; draw(); return; }
      b = e.target.closest('[data-tip]'); if (b) { var t = $('.pz-itip', b.closest('.pz-icd')) || $('.pz-itip2', b.closest('.pz-icd')); $$('[data-tip].on', box).forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); if (t) t.textContent = b.dataset.tip; return; }
      if (e.target.closest('[data-csv]') && X) {
        var rows = [['Name', 'Division', 'Role', 'Today (min)', 'This week (min)', 'In range (min)', 'Days active in range', 'Since Dec 2 (min)', 'Fast Pitch (min)', 'Fast Recruit (min)', 'Dashboard (min)', 'Active days (30)', 'Sessions (30)', 'First day', 'Last active', 'Joined']];
        var m = function (v) { return Math.round((+v || 0) / 60e3); };
        (X.people || []).forEach(function (r) { rows.push([r.p.n, r.p.teamName, r.p.roleName, m(r.today), m(r.week), m(r.rng), r.rdays, m(r.total), m(r.apps.pitch), m(r.apps.recruit), m(r.apps.home), r.days30, r.sess30, r.first || '', r.last || '', r.p.created ? dts(r.p.created) : '']); });
        rows.push([]); rows.push(['App', 'Section', 'Views', 'Minutes', 'People']);
        (X.secs || []).forEach(function (r) { rows.push([APPN[r.a] || r.a, r.k, r.n, m(r.ms), r.users]); });
        rows.push([]); rows.push(['Custom flow section', 'Adds', 'People']); flowRows(X).sort(function (p, q) { return q.n - p.n; }).forEach(function (r) { rows.push([flab(r), r.n, r.u]); });
        rows.push([]); rows.push(['Every page: app', 'Page', 'Views', 'Minutes', 'People']);
        ['pitch', 'recruit', 'home'].forEach(function (a) { placeRows(X, a, a === 'home' ? 'sec' : 'pg').sort(function (p, q) { return q.n - p.n; }).forEach(function (r) { rows.push([APPN[a], r.k, r.n, m(r.ms), r.u]); }); });
        rows.push([]); rows.push(['Every section: app', 'Section', 'Views', 'Minutes', 'People']);
        ['pitch', 'recruit'].forEach(function (a) { placeRows(X, a, 'sec').sort(function (p, q) { return q.n - p.n; }).forEach(function (r) { rows.push([APPN[a], r.k, r.n, m(r.ms), r.u]); }); });
        rows.push([]); rows.push(['Dashboard feature', 'Taps', 'People']); featRows(X).sort(function (p, q) { return q.n - p.n; }).forEach(function (r) { rows.push([tlab(r), r.n, r.u]); });
        rows.push([]); rows.push(['Door counter: name', 'Division', 'Doors knocked', 'Installs', 'Upgrades', 'Days logged', 'Last day']);
        var pw = {}; (X.people || []).forEach(function (r) { pw[r.p.id] = r.p; });
        (DS || []).forEach(function (r) { var p = pw[r.u]; if (p) rows.push([p.n, p.teamName, +r.doors || 0, +r.inst || 0, +r.upg || 0, +r.days || 0, r.last || '']); });
        rows.push([]); rows.push(['Social post', 'Library', 'Shares', 'Saves', 'Caption copies', 'Who']);
        S.forEach(function (s) { rows.push([s.cap || s.k, libName(s.lib), +s.shares || 0, +s.saves || 0, +s.copies || 0, (s.who || []).map(function (w) { return (w.name || '') + ' (' + w.n + ')'; }).join('; ')]); });
        rows.push([]); rows.push(['Crashes: app', 'Section', 'Crashes', 'People']); (X.crash || []).forEach(function (r) { rows.push([APPN[r.a] || r.a, r.k, r.n, r.users]); });
        rows.push([]); rows.push(['Screen', 'Device', 'Minutes', 'Crashes', 'Crashes per 10 h']);
        var sm = {}; (X.scr || []).forEach(function (r) { sm[r.k] = [+r.ms || 0, 0]; }); (X.cscr || []).forEach(function (r) { (sm[r.k] = sm[r.k] || [0, 0])[1] += +r.n || 0; });
        Object.keys(sm).forEach(function (k) { var nm = scrName(k); rows.push([nm.n, nm.d, m(sm[k][0]), sm[k][1], rtxt(rate(sm[k][1], sm[k][0]))]); });
        rows.push([]); rows.push(['Version: app', 'Version', 'Minutes', 'Crashes']);
        var vm = {}; (X.ver || []).forEach(function (r) { vm[r.a + '\u0001' + r.k] = [r.a, r.k, +r.ms || 0, 0]; }); (X.cver || []).forEach(function (r) { (vm[r.a + '\u0001' + r.k] = vm[r.a + '\u0001' + r.k] || [r.a, r.k, 0, 0])[3] += +r.n || 0; });
        Object.keys(vm).forEach(function (k) { var v = vm[k]; rows.push([APPN[v[0]] || v[0], v[1], m(v[2]), v[3]]); });
        saveFile('SHP usage ' + rngName() + ' ' + dayStr(1) + '.csv', csv(rows));
      }
    });
    load();
  }
  /* ---------- Admin > Map (Ethan, 2026-12-12): a dot at the city of each person this viewer may see on People, from their shared
     general location (rep_locations: city + state only, never a spot; Settings > Location > Share my city off = no row, so no dot).
     The dot sits on the city's centre (connect/cities.json, the same list the device matches against). Kept a very general view:
     zoom runs from the whole country down to about one state, no closer. Dots near each other on screen merge into one with a count.
     Filters use the same "last active" as People: Active now = used the app in the last 10 minutes (last_seen, written by the server
     from real use); Today = since midnight; This week = the last 7 days; This month = the last 30 days; All time = everyone with a city.
     Map: Leaflet (pitch/assets/cover, loaded the first time Map opens) over Esri's dark gray canvas, online only. ---------- */
  var LFL = null, CITY = null;
  function leaflet() {
    if (!LFL) LFL = new Promise(function (res, rej) { if (window.L && L.map) return res();
      var c = document.createElement('link'); c.rel = 'stylesheet'; c.href = 'pitch/assets/cover/leaflet.css'; document.head.appendChild(c);
      var sc = document.createElement('script'); sc.src = 'pitch/assets/cover/leaflet.js'; sc.onload = function () { res(); }; sc.onerror = function () { LFL = null; rej(new Error('map')); }; document.head.appendChild(sc); });
    return LFL;
  }
  /* "City|ST" -> [lat, lng]; a state's own centre (the middle of its cities) for a city that is not on the list */
  function cityIndex() {
    if (!CITY) CITY = fetch('connect/cities.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (l) {
      var m = {}, st = {}; l.forEach(function (c) { m[(c[2] + '|' + c[3]).toLowerCase()] = [c[0], c[1]]; var s = st[c[3]] = st[c[3]] || [0, 0, 0]; s[0] += c[0]; s[1] += c[1]; s[2]++; });
      Object.keys(st).forEach(function (k) { var s = st[k]; m[('|' + k).toLowerCase()] = [s[0] / s[2], s[1] / s[2]]; });
      return m; }).catch(function (e) { CITY = null; throw e; });
    return CITY;
  }
  var MAPF = [['now', 'Active now', 'Now'], ['day', 'Today', 'Today'], ['wk', 'This week', 'Week'], ['mo', 'This month', 'Month'], ['all', 'All time', 'All']];
  function mapActive(r, f) {
    var p = r.p; if (p.disabled) return false; if (f === 'all') return true;
    if (f === 'now') return status(r)[0] === 'now';
    var last = Math.max(r.last, p.lastSeen ? dayNumOf(p.lastSeen) : -1);
    return last >= 0 && last > D.TODAY - ({ day: 1, wk: 7, mo: 30 }[f]);
  }
  function mapView(box, st, ALL, toPerson, onDiv) {
    var f = MAPF.some(function (x) { return x[0] === ls('shpc_amapf'); }) ? ls('shpc_amapf') : 'day', sel = null, map = null, lay = null, idx = null, groups = [];
    box.innerHTML = '<div class="pz-mtb"><div class="pz-seg pz-mf" role="radiogroup" aria-label="Active">' + MAPF.map(function (x) {
      return '<button type="button" role="radio" data-mf="' + x[0] + '" aria-checked="' + (x[0] === f) + '">' + (x[0] === 'now' ? '<i class="pz-live"></i>' : '') + '<span class="l">' + x[1] + '</span><span class="s">' + x[2] + '</span><em></em></button>'; }).join('') + '</div>' +
      (ALL ? '<div class="pz-seg pz-mdv" role="radiogroup" aria-label="Division"><button type="button" role="radio" data-mdv="">All</button>' + D.TEAMS.map(function (t) { return '<button type="button" role="radio" data-mdv="' + t.id + '">' + esc(t.n) + '</button>'; }).join('') + '</div>' : '') + '</div>' +
      '<div class="pz-mapw"><div class="pz-map"></div><button type="button" class="pz-mhome" aria-label="Whole country">' + ic('fit') + '</button><div class="pz-mmsg"><div class="pz-load"></div></div></div>' +
      '<div class="pz-mlist"></div><p class="pz-note">Each dot is the city someone’s app was last near, never their exact spot. People who turned off Share my city, or never allowed Location, are not on the map. Active now means using the app in the last 10 minutes.</p>';
    var mw = $('.pz-map', box), msg = $('.pz-mmsg', box), list = $('.pz-mlist', box);
    function fail(t) { msg.innerHTML = '<div class="pz-empty">' + ic('pin') + '<span>' + t + '</span></div>'; msg.hidden = false; }
    var US = [[25.5, -123.5], [48.5, -68.5]];   /* (the lower 48, trimmed a little so it fills an upright iPad at a whole zoom step) */
    function home() { if (map) map.fitBounds(US, { animate: true }); }
    Promise.all([leaflet(), cityIndex()]).then(function (r) {
      idx = r[1]; if (!box.isConnected) return;
      map = L.map(mw, { zoomControl: false, attributionControl: true, zoomSnap: 1, zoomDelta: 1, wheelPxPerZoomLevel: 120, worldCopyJump: false,
        maxBounds: [[8, -179], [72, -50]], maxBoundsViscosity: 1, minZoom: 1, maxZoom: 6, tap: true, bounceAtZoomLimits: false });
      var E = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_';
      L.tileLayer(E + 'Base/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 16, attribution: 'Esri', className: 'pz-mbase' }).addTo(map);
      L.tileLayer(E + 'Reference/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 16, pane: 'shadowPane' }).addTo(map);
      map.attributionControl.setPrefix(false);
      lay = L.layerGroup().addTo(map);
      fit(); map.on('zoomend', paint); map.on('click', function () { if (sel) { sel = null; paint(); } });
      msg.hidden = true; draw();
    }, function () { fail('The map needs an internet connection'); });
    /* whole zoom steps only (tiles drawn between steps show hairline seams): the farthest shows Alaska and Hawaii too, the closest about a state */
    function fit() { if (!map) return; map.invalidateSize(false); var z = map.getBoundsZoom(US, false, L.point(0, 0)); map.setMinZoom(Math.max(1, z - 1)); map.setMaxZoom(z + 2); home(); }
    function draw() {
      var rows = st.rows.filter(function (r) { return r.loc && !(st.div && r.p.team !== st.div); });
      $$('[data-mdv]', box).forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.mdv === (st.div || ''))); });
      $$('[data-mf]', box).forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.mf === f)); $('em', b).textContent = rows.filter(function (r) { return mapActive(r, b.dataset.mf); }).length; });
      if (!idx) return;
      var by = {};
      rows.filter(function (r) { return mapActive(r, f); }).forEach(function (r) {
        var k = (r.loc.city + '|' + r.loc.state).toLowerCase(), at = idx[k] || idx[('|' + r.loc.state).toLowerCase()]; if (!at) return;
        (by[k] = by[k] || { k: k, at: at, name: locName(r.loc), ppl: [] }).ppl.push(r); });
      groups = Object.keys(by).map(function (k) { return by[k]; });
      paint();
    }
    /* merge dots that land within about 30 px of each other at this zoom (biggest first) */
    function paint() {
      if (!map) return; lay.clearLayers();
      var cl = [];
      groups.slice().sort(function (a, b) { return b.ppl.length - a.ppl.length; }).forEach(function (g) {
        var pt = map.latLngToLayerPoint(g.at), c = cl.filter(function (c) { return c.pt.distanceTo(pt) < 30; })[0];
        if (c) c.g.push(g); else cl.push({ pt: pt, g: [g] }); });
      cl.forEach(function (c) {
        var n = 0, la = 0, lo = 0, live = false; c.g.forEach(function (g) { var k = g.ppl.length; n += k; la += g.at[0] * k; lo += g.at[1] * k; live = live || g.ppl.some(function (r) { return status(r)[0] === 'now'; }); });
        var key = c.g.map(function (g) { return g.k; }).sort().join(';'), on = sel && sel.key === key, d = Math.round(Math.min(34, 14 + Math.sqrt(n - 1) * 6));
        var mk = L.marker([la / n, lo / n], { icon: L.divIcon({ className: 'pz-mdot' + (live ? ' live' : '') + (on ? ' on' : ''), iconSize: [d, d], html: n > 1 ? '<b>' + n + '</b>' : '' }), keyboard: false, riseOnHover: true });
        mk.on('click', function (e) { L.DomEvent.stop(e); sel = on ? null : { key: key, g: c.g }; if (sel) sel.g = c.g; paint(); });
        lay.addLayer(mk);
      });
      if (sel && !cl.some(function (c) { return c.g.map(function (g) { return g.k; }).sort().join(';') === sel.key; })) sel = null;
      side(cl);
    }
    /* under the map: the people at the tapped dot, or the busiest cities */
    function side(cl) {
      var tot = groups.reduce(function (a, g) { return a + g.ppl.length; }, 0);
      if (sel) {
        var ppl = []; sel.g.forEach(function (g) { g.ppl.forEach(function (r) { ppl.push({ r: r, c: g.name }); }); });
        ppl.sort(function (a, b) { return CMP.active(a.r, b.r); });
        list.innerHTML = '<div class="pz-mh"><b>' + esc(sel.g.length === 1 ? sel.g[0].name : sel.g.length + ' cities nearby') + '</b><small>' + ppl.length + (ppl.length === 1 ? ' person' : ' people') + '</small><button type="button" class="pz-mx" aria-label="Back to all cities">' + ic('x') + '</button></div>' +
          ppl.map(function (x) { var k = status(x.r); return '<button type="button" class="pz-mp" data-mu="' + x.r.p.id + '">' + av(x.r.p) + '<span class="nm"><b>' + esc(x.r.p.n) + '</b><small>' + esc((sel.g.length > 1 ? x.c + ' · ' : '') + (x.r.p.teamName || x.r.p.roleName)) + '</small></span><span class="pz-ast s-' + k[0] + '"><i></i>' + esc(k[1]) + '</span>' + ic('chev') + '</button>'; }).join('');
        return;
      }
      if (!tot) { list.innerHTML = '<div class="pz-empty">' + ic('pin') + '<span>' + (f === 'now' ? 'No one with a city is on right now' : 'No one with a city here yet') + '</span></div>'; return; }
      list.innerHTML = '<div class="pz-mh"><b>' + tot + (tot === 1 ? ' person' : ' people') + '</b><small>in ' + groups.length + (groups.length === 1 ? ' city' : ' cities') + '</small></div><div class="pz-mcs">' +
        groups.slice().sort(function (a, b) { return b.ppl.length - a.ppl.length || a.name.localeCompare(b.name); }).map(function (g) { return '<button type="button" class="pz-mc" data-mk="' + esc(g.k) + '"><i></i><span>' + esc(g.name) + '</span><b>' + g.ppl.length + '</b></button>'; }).join('') + '</div>';
    }
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-mf]'); if (b) { f = b.dataset.mf; ls('shpc_amapf', f); sel = null; draw(); return; }
      /* (the same division choice as People) */
      var dv = e.target.closest('[data-mdv]'); if (dv) { st.div = dv.dataset.mdv; sel = null; draw(); onDiv(); return; }
      if (e.target.closest('.pz-mhome')) { sel = null; home(); paint(); return; }
      if (e.target.closest('.pz-mx')) { sel = null; paint(); return; }
      var c = e.target.closest('[data-mk]'); if (c && map) { var g = groups.filter(function (g) { return g.k === c.dataset.mk; })[0]; if (!g) return;
        sel = { key: g.k, g: [g] }; map.flyTo(g.at, Math.max(map.getZoom(), map.getMaxZoom() - 1), { duration: .6 }); paint(); return; }
      var p = e.target.closest('[data-mu]'); if (p) toPerson(p.dataset.mu);
    });
    var ro = window.ResizeObserver ? new ResizeObserver(function () { if (map && mw.offsetWidth) { map.invalidateSize(false); paint(); } }) : null; if (ro) ro.observe(mw);
    return { draw: draw, show: function () { if (map) { map.invalidateSize(false); paint(); } } };
  }
  /* ---------- Admin > Permissions (Ethan, 2026-12-12): what each rank and each division sees, switched here so nobody needs a code
     change. A grid of features (apps, Tools, Fast Pitch features, things made for one division or role: D.FEATS) by rank or by division;
     a dot is on (green tick) or off (ring). Fast Pitch and Fast Recruit open into their own pages (the drop-down: D.FP_PAGES, Fast
     Recruit's sections from recruit/proto.json). Admin and Owner are app powers, not sales ranks, so: someone sees a feature when their
     sales rank and their division both have it on; anyone with Admin power follows the Admins column instead; Owners always see
     everything (no lock-outs; they check with View as in Account settings). A switch on People still turns it off for one person.
     Under the grid: what was made for one division or role, and everything switched off right now. Owners change it, admins look. ---------- */
  function permView(box, st) {
    var OWN = ME.realRole === 'owner' && !ME.viewAs, by = ls('shpc_pby') === 'div' ? 'div' : 'role', busy = {}, open = {}, FR = null;
    var RK = D.RANKS.concat(['admin']), G = [];
    D.FEATS.forEach(function (f) { if (f.g && G.indexOf(f.g) < 0) G.push(f.g); });
    try { open = JSON.parse(ls('shpc_pex') || '{}') || {}; } catch (e) {}
    box.innerHTML = '<div class="pz-ptb"><div class="pz-seg pz-pby" role="radiogroup" aria-label="Show"><button type="button" role="radio" data-pby="role">By rank</button><button type="button" role="radio" data-pby="div">By division</button></div>' +
      '<span class="pz-pkey"><i class="pz-pc on">' + ic('check') + '</i>On<i class="pz-pc"></i>Off</span></div><div class="pz-pwrap"><div class="pz-pgrid"></div></div><p class="pz-note pz-pnote"></p><div class="pz-preg"></div>';
    var grid = $('.pz-pgrid', box), note = $('.pz-pnote', box), reg = $('.pz-preg', box);
    /* Fast Recruit's pages: its sections, page by page, from the same list its menus use (titles and single-page boards left out) */
    fetch('recruit/proto.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (P) {
      FR = []; Object.keys(P.boards || {}).forEach(function (fn) { var S = (P.boards[fn].sections || []).filter(function (x) { return x.sid; }); if (S.length < 2) return;
        FR.push({ n: S[0].name, l: S.slice(1).map(function (x) { return { k: D.pageKey('recruit', x.sid), n: x.name, soon: !!x.ph }; }) }); });
      draw();
    }, function () { FR = []; draw(); });
    function cols() { return by === 'role' ? RK.map(function (k) { return { s: 'role:' + k, n: k === 'admin' ? 'Admins' : D.ROLES[k].s || D.ROLES[k].n, pw: k === 'admin' }; }) : D.TEAMS.map(function (t) { return { s: 'div:' + t.id, n: t.n }; }); }
    function rankName(k) { return k === 'admin' ? 'Admins' : D.ROLES[k].n + 's'; }
    /* where a feature is off in the other view, so both can be tracked from either */
    function elsewhere(f, R) {
      var o = by === 'role' ? D.TEAMS.filter(function (t) { return !D.permOn(R, f, 'div:' + t.id); }).map(function (t) { return t.n; })
        : RK.filter(function (k) { return !D.permOn(R, f, 'role:' + k); }).map(rankName);
      return o.length ? 'Off for ' + o.join(', ') : '';
    }
    /* who has it now, in words: "Admins only", "Evolution · all ranks and admins" */
    function onFor(f, R) {
      var rk = D.RANKS.filter(function (k) { return D.permOn(R, f, 'role:' + k); }), ad = D.permOn(R, f, 'role:admin'),
        dv = D.TEAMS.filter(function (t) { return D.permOn(R, f, 'div:' + t.id); });
      if (!rk.length || !dv.length) return ad ? 'Admins only' : 'Owners only';
      var r = rk.length === D.RANKS.length ? 'all ranks' : rk.map(rankName).join(', '), d = dv.length === D.TEAMS.length ? 'every division' : dv.map(function (t) { return t.n; }).join(', ');
      return d + ' · ' + r + (ad ? ' and admins' : ' · not admins');
    }
    function names() { var o = {}; D.FEATS.forEach(function (f) { o[f.k] = (f.in ? featName(f.in) + ' › ' : '') + f.n; }); D.FP_PAGES.forEach(function (p) { o[D.pageKey('pitch', p[0])] = 'Fast Pitch › ' + p[1]; });
      (FR || []).forEach(function (b) { b.l.forEach(function (x) { o[x.k] = 'Fast Recruit › ' + b.n + ' › ' + x.n; }); }); return o; }
    function row(f, C, R, cls, lead) {
      var ew = [f.d, elsewhere(f.k, R)].filter(Boolean).join(' · ');
      return '<div class="pz-pf' + (cls ? ' ' + cls : '') + '">' + (lead || '') + '<b>' + esc(f.n) + (f.soon ? '<em class="pz-psoon">Soon</em>' : '') + (f.wip ? '<em class="pz-psoon">Being built</em>' : '') + '</b>' + (ew ? '<small>' + esc(ew) + '</small>' : '') + '</div>' + C.map(function (c) {
        /* "All coming-soon sections": on when every coming-soon section is on for that column, a dash when only some are. Inside
           something that is off for that column (Fast Pitch off for Reps -> its pages): dimmed, the parent comes first */
        var sa = f.k === 'frsoon' ? D.soonAll(c.s) : null, on = sa === null ? D.permOn(R, f.k, c.s) : sa === true, par = D.permParent(f.k), gone = !!par && !pOn(R, par, c.s);
        return '<div class="pz-pcw' + (c.pw ? ' pz-ppw' : '') + (cls ? ' ' + cls : '') + '"><button type="button" class="pz-pc' + (on ? ' on' : '') + (sa === 'some' ? ' some' : '') + (gone ? ' gone' : '') + (busy[f.k + '|' + c.s] ? ' busy' : '') + '" data-pf="' + f.k + '" data-ps="' + c.s + '" aria-pressed="' + (sa === 'some' ? 'mixed' : on) + '" aria-label="' + esc(f.n + ', ' + c.n + ': ' + (gone ? 'off, ' + featName(par) + ' is off' : sa === 'some' ? 'some on' : on ? 'on' : 'off')) + '"' + (OWN && !gone ? '' : ' disabled') + '>' + ic('check') + '</button></div>';
      }).join('');
    }
    function sub(t) { return '<div class="pz-psg">' + esc(t) + '</div>'; }
    /* is it on for that column, counting what it sits inside (two levels: a section inside Fast Recruit) */
    function pOn(R, k, s) { var p = D.permParent(k); return (k === 'frsoon' ? D.soonAll(s) === true : D.permOn(R, k, s)) && (!p || pOn(R, p, s)); }
    function featName(k) { var x = D.FEATS.filter(function (y) { return y.k === k; })[0]; return x ? x.n : k; }
    function draw() {
      var R = D.permRules(), C = cols(), h = '';
      $$('[data-pby]', box).forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.pby === by)); });
      grid.style.setProperty('--pc', C.length);
      h += '<div class="pz-ph pz-pf"></div>' + C.map(function (c) { return '<div class="pz-ph' + (c.pw ? ' pz-ppw' : '') + '">' + (c.pw ? '<small>App power</small>' : '') + esc(c.n) + '</div>'; }).join('');
      G.forEach(function (g) {
        h += '<div class="pz-pg">' + esc(g) + '</div>';
        D.FEATS.filter(function (f) { return f.g === g; }).forEach(function (f) {
          /* a drop-down: what is inside it (FEATS with in:), then, for Fast Pitch and Fast Recruit, their pages */
          var kids = D.FEATS.filter(function (y) { return y.in === f.k; }), pages = f.k === 'pitch' || f.k === 'recruit', dd = pages || kids.length, ex = dd && open[f.k];
          h += row(f, C, R, dd ? 'pz-pex' : '', dd ? '<button type="button" class="pz-pdd' + (ex ? ' on' : '') + '" data-pex="' + f.k + '" aria-expanded="' + !!ex + '" aria-label="' + esc(f.n) + (pages ? ' pages' : ' settings') + '">' + ic('down') + '</button>' : '');
          if (!ex) return;
          kids.forEach(function (y) { h += row(y, C, R, 'pz-psub'); });
          if (f.k === 'pitch') { h += sub('Pages'); D.FP_PAGES.forEach(function (p) { h += row({ k: D.pageKey('pitch', p[0]), n: p[1] }, C, R, 'pz-psub'); }); }
          else if (f.k === 'recruit') { if (!FR) h += sub('Loading pages…'); else FR.forEach(function (b) { h += sub(b.n); b.l.forEach(function (x) { h += row({ k: x.k, n: x.n, soon: x.soon || D.isSoon(x.k) }, C, R, 'pz-psub'); }); }); }
        });
      });
      grid.innerHTML = h;
      var W = D.permWho(), last = null;
      Object.keys(W).forEach(function (k) { var w = W[k]; if (w && w.at && (!last || w.at > last.at)) last = w; });
      var who = last && last.by ? st.rows.filter(function (r) { return r.p.id === last.by; })[0] : null;
      note.innerHTML = (OWN ? 'Tap a dot to turn it on or off for everyone with that ' + (by === 'role' ? 'rank' : 'division') + '. Tap an arrow to see what is inside an app or Tool. ' : 'Only owners change these. ') +
        'Someone sees a feature when their sales rank and their division both have it on. Admin and Owner are app powers on top of a rank: admins follow the Admins column in every division, owners always see everything. A switch on People still turns it off for one person' +
        (ME.canView ? '. To check, use View as in Account settings' : '') + '.' +
        (last ? '<br>Last change ' + esc(when(Date.parse(last.at), true)) + (who ? ' by ' + esc(who.p.n) : '') + '.' : '');
      /* tracking: what was made for one division or role (and who has it now), then every switch that is off right now */
      var N = names(), mine = D.FEATS.filter(function (f) { return f.for; }), offs = {}, ks = Object.keys(N), SC = RK.map(function (k) { return 'role:' + k; }).concat(D.TEAMS.map(function (t) { return 'div:' + t.id; }));
      Object.keys(R).forEach(function (k) { var f = k.split('|')[0]; if (ks.indexOf(f) < 0) ks.push(f); });
      /* every switch that is off for a rank or a division (a person's own settings show on their card in People) */
      ks.forEach(function (k) { if (Object.keys(D.INH).some(function (x) { return D.INH[x] === k; })) return; if (k === 'frsoon') return;   /* (its sections are listed one by one) */ SC.forEach(function (s) { if (!D.permOn(R, k, s)) (offs[k] = offs[k] || []).push(s); }); });
      var scName = function (s) { var p = s.split(':'); return p[0] === 'div' ? D.DIVS[p[1]] || p[1] : rankName(p[1]); };
      reg.innerHTML = '<div class="pz-lb">Made for a division or role</div><div class="pz-pmade">' + mine.map(function (f) {
          return '<div class="pz-pmi"><b>' + esc(f.n) + (f.wip ? '<em class="pz-psoon">Being built</em>' : '') + '</b><span>' + esc(D.APPS[f.app] || '') + ' · made for ' + esc(f.for) + '</span><small>Now: ' + esc(onFor(f.k, R)) + '</small></div>'; }).join('') + '</div>' +
        '<div class="pz-lb">Off right now</div>' + (Object.keys(offs).length ? '<div class="pz-poff">' + Object.keys(offs).map(function (k) {
          return '<div><b>' + esc(N[k] || k) + '</b><span>Off for ' + esc(offs[k].map(scName).join(', ')) + '</span></div>'; }).join('') + '</div>' : '<p class="pz-note">Everything is on for everyone.</p>');
    }
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pby]'); if (b) { by = b.dataset.pby; ls('shpc_pby', by); draw(); return; }
      var x = e.target.closest('[data-pex]'); if (x) { open[x.dataset.pex] = !open[x.dataset.pex]; ls('shpc_pex', JSON.stringify(open)); draw(); return; }
      var c = e.target.closest('button.pz-pc'); if (!c || c.disabled || !OWN) return;
      var f = c.dataset.pf, sc = c.dataset.ps, k = f + '|' + sc, on = !c.classList.contains('on'); if (busy[k]) return;
      busy[k] = 1; c.classList.toggle('on', on); c.classList.remove('some'); c.classList.add('busy'); c.setAttribute('aria-pressed', String(on));
      D.setPerm(f, sc, on).then(function () { delete busy[k]; draw(); locks(); menu(); },
        function (x) { delete busy[k]; draw(); toast(D.say(x, 'Couldn’t save')); });
    });
    draw(); D.refreshPerms().then(function () { draw(); });
    return { draw: draw };
  }
  function adminPage(openId) {
    var st = { q: '', div: '', f: 'all', open: openId || null, rows: [], sort: CMP[ls('shpc_asort')] ? ls('shpc_asort') : 'active' }, OWN = D.isOwner(), ALL = lv() >= 2;
    var s = sheet(ALL ? 'Admin dashboard' : 'Admin dashboard · ' + (D.DIVS[ME.team] || 'My division'), '<div class="pz-adm' + (OWN ? '' : ' ro') + '"><div class="pz-seg pz-atab" role="radiogroup" aria-label="View"><button type="button" role="radio" data-atab="people" aria-checked="true">' + ic('users') + 'People</button><button type="button" role="radio" data-atab="ins" aria-checked="false">' + ic('chart') + 'Insights</button><button type="button" role="radio" data-atab="rep" aria-checked="false">' + ic('flag') + 'Reports</button><button type="button" role="radio" data-atab="map" aria-checked="false">' + ic('pin') + 'Map</button>' + (ALL ? '<button type="button" role="radio" data-atab="perm" aria-checked="false">' + ic('key') + 'Permissions</button>' : '') + '</div><div class="pz-apeo"><div class="pz-kp pz-akp"></div><div class="pz-atb"><label class="pz-srch">' + ic('search') + '<input type="search" aria-label="Search people" placeholder="' + (ALL ? 'Search name, email or phone' : 'Search by name') + '" autocomplete="off" autocorrect="off" spellcheck="false"></label>' +
      '<div class="pz-sortw"><button type="button" class="pz-sortb" aria-haspopup="menu" aria-expanded="false">' + ic('sort') + '<span>' + SORTS.map(function (o) { return '<i data-l="' + o[0] + '">' + o[1] + '</i>'; }).join('') + '</span>' + ic('down') + '</button><div class="pz-sortm" role="menu" aria-label="Sort by">' +
      SORTS.map(function (o) { return '<button type="button" role="menuitemradio" data-sort="' + o[0] + '">' + o[1] + ic('check') + '</button>'; }).join('') + '</div></div>' +
      (ALL ? '<div class="pz-seg pz-adiv" role="radiogroup" aria-label="Division"><button type="button" role="radio" aria-checked="true" data-dv="">All</button>' + D.TEAMS.map(function (t) { return '<button type="button" role="radio" aria-checked="false" data-dv="' + t.id + '">' + esc(t.n) + '</button>'; }).join('') + '</div>' : '') + '</div>' +
      '<div class="pz-acl pz-alist"><div class="pz-load"></div></div>' + (D.server() ? '' : '<p class="pz-note">Preview: this list shows accounts made on this device. Once the team server is connected it shows everyone.</p>') + '</div><div class="pz-ains" hidden></div><div class="pz-arep" hidden></div><div class="pz-amap" hidden></div><div class="pz-aperm" hidden></div></div>', 'wide adm');
    var ins = $('.pz-ains', s), peo = $('.pz-apeo', s), rep = $('.pz-arep', s), mp = $('.pz-amap', s), pm = $('.pz-aperm', s), insOn = false, mv = null, pv = null;
    function tab(k) { if (k === 'perm' && !ALL) k = 'people'; $$('[data-atab]', s).forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.atab === k)); }); peo.hidden = k !== 'people'; ins.hidden = k !== 'ins'; rep.hidden = k !== 'rep'; mp.hidden = k !== 'map'; pm.hidden = k !== 'perm'; ls('shpc_atab', k);
      if (k === 'perm') { if (!pv) pv = permView(pm, st); else pv.draw(); }
      if (k === 'rep' && window.shpcForum) shpcForum.reports(rep);
      /* Map: tapping a person there opens them on People */
      if (k === 'map') { if (!mv) mv = mapView(mp, st, ALL, function (u) { st.open = u; st.f = 'all'; st.q = ''; var si = $('.pz-srch input', s); if (si) si.value = ''; tab('people'); draw();
        var c = $('.pz-ac[data-u="' + u + '"]', list); if (c) c.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, function () { $$('[data-dv]', s).forEach(function (x) { x.setAttribute('aria-checked', String(x.dataset.dv === st.div)); }); draw(); }); else mv.show(); }
      if (k === 'ins' && !insOn) { insOn = true; insightsView(ins, st, ALL); } var pn = $('.pn', s); if (pn) pn.scrollTop = 0; }
    var kp = $('.pz-akp', s), list = $('.pz-alist', s);
    function load() { return Promise.all([D.usage(ALL), D.insights(7).then(null, function () { return null; }), D.locations ? D.locations() : {}]).then(function (r) {
      var tm = {}, lc = r[2] || {}; ((r[1] && r[1].people) || []).forEach(function (x) { tm[x.p.id] = x; }); st.noTime = !r[1];
      st.rows = r[0].map(function (x) { x.tm = tm[x.p.id] || null; x.loc = lc[x.p.id] || null; return x; });
      /* a leader with people under them sees their organization, not their division */
      if (!ALL && D.downline(st.rows.map(function (x) { return x.p; }), ME.id).length) { var h = $('.hd h2', s); if (h) h.textContent = 'Admin dashboard · My organization'; s.setAttribute('aria-label', 'Admin dashboard · My organization'); }
      draw(); if (mv) mv.draw(); }).then(null, function (e) { if (e) console.warn('People: ' + e.message); if (st.rows.length) return;   /* (what is on screen stays; it tries again every minute) */
      list.innerHTML = noLoad('users', 'people'); $('.pz-again', list).onclick = function () { list.innerHTML = '<div class="pz-load"></div>'; load(); }; }); }
    function shown() {
      var q = st.q.toLowerCase().replace(/[()\-\s]/g, '');
      return st.rows.filter(function (r) { var p = r.p, k = status(r)[0];
        if (st.div && p.team !== st.div) return false;
        if (st.f === 'act' && !(k === 'now' || k === 'day' || k === 'wk')) return false;
        if (st.f === 'now' && !(k === 'now' && !p.disabled)) return false;
        if (st.f === 'idle' && !(k === 'old')) return false;
        if (st.f === 'off' && !p.disabled) return false;
        return !q || (p.n + p.email + p.phone + (p.badge || '')).toLowerCase().replace(/[()\-\s]/g, '').indexOf(q) >= 0; })
        .sort(CMP[st.sort]);
    }
    function draw() {
      var R = st.rows, act = R.filter(function (r) { return !r.p.disabled && r.last > D.TODAY - 7; }).length, now = R.filter(function (r) { return !r.p.disabled && status(r)[0] === 'now'; }).length;
      var off = R.filter(function (r) { return r.p.disabled; }).length, idle = R.filter(function (r) { return status(r)[0] === 'old'; }).length;
      var opens = R.reduce(function (a, r) { return a + r.week; }, 0), tw = R.reduce(function (a, r) { return a + (r.tm ? r.tm.week : 0); }, 0);
      kp.innerHTML = [['all', R.length, 'People'], ['now', now, 'Active now'], ['act', act, 'Active this week'], st.noTime ? ['open', opens, 'App opens this week'] : ['open', dur(tw), 'Time in apps this week'], ['idle', idle, 'Not active 7+ days'], ['off', off, 'Access removed']].map(function (k) {
        return '<button type="button" data-f="' + k[0] + '" class="' + (st.f === k[0] || (k[0] === 'open' && st.sort === (st.noTime ? 'used' : 'time')) ? 'on' : '') + (k[0] === 'idle' && idle ? ' warn' : '') + (k[0] === 'now' ? ' live' + (now ? '' : ' zero') : '') + '"><b>' + (k[0] === 'now' ? '<i class="pz-live"></i>' : '') + k[1] + '</b><small>' + k[2] + '</small></button>'; }).join('');
      sortName();
      $$('[data-sort]', s).forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.sort === st.sort)); });
      var l = shown(); PU = D.permUsers();
      list.innerHTML = l.length ? l.map(row).join('') : '<div class="pz-empty big">' + ic('users') + '<span>' + (R.length ? 'No one matches' : 'No accounts yet') + '</span></div>';
      if (st.open) { var c = $('.pz-ac[data-u="' + st.open + '"]', list); if (c) { $('.pz-ab', c).innerHTML = detail(st.rows.filter(function (r) { return r.p.id === st.open; })[0]); c.classList.add('on'); } }
    }
    /* can I turn this person's apps and Tools on or off? (owners use OWN; leaders: their organization; admins: anyone below admin) */
    function CAN(p) { return !OWN && D.canApps(p, st.rows.map(function (x) { return x.p; })); }
    function row(r) {
      var p = r.p, k = status(r), apps = Object.keys(D.APPS).filter(function (a) { return D.permEff(p, a); }).length, tls = Object.keys(D.TOOLS).filter(function (a) { return D.permEff(p, a); }).length;   /* (what they really get: rank, division and their own settings too) */
      return '<div class="pz-ac' + (p.disabled ? ' off' : '') + '" data-u="' + p.id + '"><button type="button" class="pz-ah">' + av(p) + '<span class="nm"><b>' + esc(p.n) + (p.id === ME.id ? ' <i class="pz-you">You</i>' : '') + (ALL && PU[p.id] ? '<i class="pz-pov" title="Has their own permissions" aria-label="Has their own permissions">' + ic('key') + '</i>' : '') + '</b><small>' + (r.loc ? esc(locName(r.loc)) + ' · ' : '') + esc(p.email || p.phone || p.roleName + (p.teamName ? ' · ' + p.teamName : '')) + '</small><small class="pz-lo s-' + k[0] + '">' + esc(k[1]) + '</small></span>' +
        '<span class="pz-adv">' + esc(p.teamName || '–') + '</span>' + (st.noTime ? '' : '<span class="pz-atm"><b>' + (r.tm ? dur(r.tm.week) : '0m') + '</b><small>this week</small></span>') + spark(r.spark).replace('pz-sp', 'pz-sp pz-asp') + '<span class="pz-arl r-' + p.role + '">' + esc(D.ROLES[p.role].s || p.roleName) + '</span><span class="pz-ast s-' + k[0] + '"><i></i>' + esc(k[1]) + '</span>' + ((OWN || CAN(p)) && apps < Object.keys(D.APPS).length && !p.disabled ? '<span class="pz-apn">' + apps + '/' + Object.keys(D.APPS).length + ' apps</span>' : (OWN || CAN(p)) && tls < Object.keys(D.TOOLS).length && !p.disabled ? '<span class="pz-apn">' + tls + '/' + Object.keys(D.TOOLS).length + ' tools</span>' : '<span class="pz-apn"></span>') + ic('down') + '</button><div class="pz-ab"></div></div>';
    }
    /* Permissions, at the bottom of an open card (admins and up see it, owners change it): every switch on the Permissions tab for
       this one person, filled from their rank and division. A change that differs from those is kept for them alone (perm_rules
       scope user:<id>) and their closed card shows a key (Ethan 2026-12-12) */
    var PU = {}, FRP = null;
    function permBox(p) {
      if (!ALL) return '';
      var o = st.pp === p.id, n = PU[p.id] || 0;
      var h = '<button type="button" class="pz-ppd' + (o ? ' on' : '') + '" data-ppd aria-expanded="' + o + '">' + ic('key') + '<span>Permissions</span>' + (n ? '<em>' + n + ' set for ' + esc(first(p.n)) + '</em>' : '') + ic('down') + '</button>';
      if (!o) return h;
      if (p.role === 'owner') return h + '<p class="pz-note pz-rn">Owners always see everything.</p>';
      var line = function (k, nm, cls) {
        var b = D.permBase(p, k), u = D.permUser(p.id, k), own = p.access.apps[k], on = D.permEff(p, k), par = D.permParent(k), gone = par && !D.permEff(p, par);
        /* "All coming-soon sections" is every coming-soon section at once: on when they all are, set for this person when one of them is */
        if (k === 'frsoon') { b = D.SOON.every(function (x) { return D.permBase(p, x); }); u = D.SOON.some(function (x) { return D.permUser(p.id, x) !== undefined; }) ? on : undefined; }
        /* inside something that is off for them (Fast Pitch off -> its pages): off, dimmed, and it says what to turn on first */
        return '<button type="button" role="switch" class="pz-sw pz-psw' + (cls ? ' ' + cls : '') + (u !== undefined && !gone ? ' pz-pmine' : '') + '" aria-checked="' + on + '" data-pk="' + k + '"' + (OWN && !p.disabled && !gone ? '' : ' disabled') + '><span>' + esc(nm) +
          (gone ? '<small>' + esc(pname(par)) + ' is off</small>' : u !== undefined ? '<small>Set for ' + esc(first(p.n)) + ' · ' + (b ? 'on' : 'off') + ' for their rank and division</small>' : own === false ? '<small>Turned off in Apps and Tools above</small>' : '') + '</span><i></i></button>'; };
      function pname(k) { var x = D.FEATS.filter(function (y) { return y.k === k; })[0]; return x ? x.n : k; }
      var G = []; D.FEATS.forEach(function (f) { if (f.g && f.g !== 'Made for a division or role' && G.indexOf(f.g) < 0) G.push(f.g); });
      var body = G.map(function (g) { return '<div class="pz-lb">' + esc(g) + '</div><div class="pz-sws pz-psws">' + D.FEATS.filter(function (f) { return f.g === g; }).map(function (f) {
          var t = line(f.k, f.n); D.FEATS.filter(function (y) { return y.in === f.k; }).forEach(function (y) { t += line(y.k, y.n, 'pz-pss'); });
          if (f.k === 'pitch' || f.k === 'recruit') { var pg = f.k === 'pitch' ? D.FP_PAGES.map(function (x) { return [D.pageKey('pitch', x[0]), x[1]]; }) : (FRP || []), po = st.ppg === f.k;
            t += '<button type="button" class="pz-ppg' + (po ? ' on' : '') + '" data-ppg="' + f.k + '" aria-expanded="' + po + '"><span>' + (f.k === 'pitch' ? 'Pages' : 'Sections') + (pg.length ? ' (' + pg.length + ')' : '') + '</span>' + ic('down') + '</button>';
            if (po) pg.forEach(function (x) { t += line(x[0], x[1], 'pz-pss'); }); }
          return t; }).join('') + '</div>'; }).join('');
      var mine = D.FEATS.filter(function (f) { return f.for; });
      if (mine.length) body += '<div class="pz-lb">Made for a division or role</div><div class="pz-sws pz-psws">' + mine.map(function (f) { return line(f.k, f.n); }).join('') + '</div>';
      return h + '<div class="pz-pbox">' + body + '<p class="pz-note pz-rn">' + (OWN ? 'Filled in from ' + esc(first(p.n)) + '’s rank and division. Change one to set it for ' + esc(first(p.n)) + ' alone; set it back to match and it follows them again.' : 'Only owners change these.') + '</p></div>';
    }
    function frPages() {
      if (FRP) return; FRP = [];
      fetch('recruit/proto.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (P) { var l = [];
        Object.keys(P.boards || {}).forEach(function (fn) { var S = (P.boards[fn].sections || []).filter(function (x) { return x.sid; }); if (S.length < 2) return;
          S.slice(1).forEach(function (x) { l.push([D.pageKey('recruit', x.sid), S[0].name + ' › ' + x.name]); }); });
        FRP = l; if (st.pp) draw(); }, function () {});
    }
    function detail(r) { var h = detail0(r); return h.slice(0, -6) + vuBtn(r.p) + permBox(r.p) + '</div>'; }
    /* View as this rep (Ethan 2026-12-15): admins and owners see the whole app as this person sees it (their rank, division, apps and
       permissions), look only; a frosted "Revert to admin view" pill at the top brings them back (nav/shpnav.js) */
    function vuBtn(p) { return D.canViewAs && D.canViewAs(p) ? '<button type="button" class="pz-vu" data-vu>' + ic('eye') + '<span>View as this rep</span></button>' : ''; }
    /* a person's phone number: a tap opens Call and Text beside it (Ethan, 2026-12-17) */
    function phoneAct(ph) {
      var n = esc(ph.replace(/[^\d+]/g, ''));
      return '<span class="pz-tel"><button type="button" data-ph aria-expanded="false">' + ic('phone') + esc(fmtPhone(ph)) + '</button><span class="pz-telc"><a href="tel:' + n + '">' + ic('phone') + 'Call</a><a href="sms:' + n + '">' + ic('chat') + 'Text</a></span></span>';
    }
    function detail0(r) {
      var p = r.p, a = p.access, own = p.founder || p.id === ME.id;
      /* Apps and Tools show what the person really gets, the same answer as the Permissions list below (Ethan 2026-12-17: the two did
         not agree). Off because of their rank, division or an owner's setting: an owner's tap turns it on for them alone; a leader
         cannot change it, so it is dimmed and says why */
      var sw = function (k, n) { var on = D.permEff(p, k), rule = !on && a.apps[k] !== false, u = D.permUser(p.id, k);
        return '<button type="button" role="switch" class="pz-sw pz-psw" aria-checked="' + on + '" data-app="' + k + '"' + (p.disabled || (rule && !OWN) ? ' disabled' : '') + '><span>' + esc(n) + (rule ? '<small>' + (u === false ? 'Turned off for ' + esc(first(p.n)) : 'Off for their rank or division') + '</small>' : '') + '</span><i></i></button>'; };
      var rankSeg = '<div class="pz-lb">Rank</div><div class="pz-seg pz-seg5 pz-seg6 pz-seg7" role="radiogroup" aria-label="Rank">' + D.ROLE_ORDER.filter(function (k) { return D.ROLES[k].lv < 2; }).map(function (k) { return '<button type="button" role="radio" data-rank="' + k + '" aria-checked="' + (k === p.rank) + '"' + (p.disabled ? ' disabled' : '') + '>' + D.ROLES[k].n + '</button>'; }).join('') + '</div>';
      var swAT = '<div class="pz-lb">Apps</div><div class="pz-sws">' + Object.keys(D.APPS).map(function (k) { return sw(k, D.APPS[k]); }).join('') + '</div>' +
        /* Tools: turned off, it leaves this person's side bar, menus, Dashboard widgets, search and notifications */
        '<div class="pz-lb">Tools</div><div class="pz-sws">' + Object.keys(D.TOOLS).map(function (k) { return sw(k, D.TOOLS[k]); }).join('') + '</div>';
      return '<div class="pz-al2"><div class="pz-ainfo">' + (p.badge ? '<span>' + ic('lock') + 'Badge ' + esc(p.badge) + '</span>' : '') + (p.phone ? phoneAct(p.phone) : '') + (p.email ? '<a href="mailto:' + esc(p.email) + '">' + ic('mail') + esc(p.email) + '</a>' : '') +
        /* general location: the nearest city to where the rep's app last was, shared from its Location permission (nav/shpnav.js SHPWhere) */
        (r.loc ? '<span class="pz-aloc">' + ic('pin') + 'Near ' + esc(locName(r.loc)) + (r.loc.at ? '<small>' + esc(when(r.loc.at)) + '</small>' : '') + '</span>' : '') +
        (r.tm || !st.noTime ? '<div class="pz-a3t">' + [['Today', r.tm ? r.tm.today : 0], ['This week', r.tm ? r.tm.week : 0], ['Since Dec 2', r.tm ? r.tm.total : 0]].map(function (t) { return '<span><b>' + dur(t[1]) + '</b><small>' + t[0] + '</small></span>'; }).join('') +
          (r.tm && r.tm.total ? '<span class="ap">' + INSAPP.map(function (a) { var v = +r.tm.apps[a[0]] || 0; return v ? '<em>' + a[1] + ' <b>' + dur(v) + '</b></em>' : ''; }).join('') + '<em>' + r.tm.days30 + ' active days · ' + r.tm.sess30 + ' sessions in 30 days</em></span>' : '') + '</div>' : '') +
        (p.created ? '<span>Joined ' + new Date(p.created).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + '</span>' : '') + '<span>Last on ' + esc(p.lastSeen ? when(p.lastSeen, true) : 'never') + '</span><span>' + r.week + ' opens this week · most used ' + esc(APPN[r.top] || '–') + '</span>' + spark(r.spark) + '</div>' +
        /* leaders (their organization) and admins (anyone below admin): apps and Tools only; role, Reports to and Remove access stay with owners */
        (!OWN ? (CAN(p) ? swAT + '<p class="pz-note pz-rn">' + (lv() >= 2 ? 'Role and access are changed by an owner.' : 'You can turn apps and tools on or off for anyone in your organization. Role and access are changed by an owner.') + '</p>' : '') : own ? '<p class="pz-note">' + (p.id === ME.id ? 'This is you. Another owner can change your access. You can set your own rank and who you report to.' : 'This is the founding owner. It always has every app and the Admin page.') + '</p>' + rankSeg + (window.SHPBackend ? '' : bossPick(p)) :
        /* Rank (the sales ladder) and App power (Admin, Owner) are set apart: an owner can also be an Area Director (Ethan, 2026-12-12) */
        rankSeg +
        '<div class="pz-lb">App power</div><div class="pz-seg pz-seg5" role="radiogroup" aria-label="App power">' + [['', 'None'], ['admin', 'Admin'], ['owner', 'Owner']].map(function (k) { return '<button type="button" role="radio" data-power="' + k[0] + '" aria-checked="' + (k[0] === p.power) + '"' + (p.disabled ? ' disabled' : '') + '>' + k[1] + '</button>'; }).join('') + '</div>' +
        '<p class="pz-note pz-rn">' + { owner: 'Owners see everyone on the Admin page and control access for everyone.', rep: 'Reps see their own numbers, their watch list and announcements.', manager: 'Managers and every leader above them see their whole organization (everyone under them, at every level) on the Admin page and team board, and turn apps and tools on or off for them. Until someone reports to them they see their division. They post announcements to their division.', director: 'Area Directors are the group leaders who run the office. For now they see and post like a manager.', srmanager: 'Sr Managers lead managers and area directors. For now they see and post like a manager.', regional: 'Regionals lead managers and sr managers. For now they see and post like a manager.', srregional: 'Sr Regionals lead regionals. For now they see and post like a manager.', partner: 'Partners lead regionals and sr regionals. For now they see and post like a manager.', admin: 'Admins also see everyone on the Admin page and team board, and post announcements to any division or everyone.' }[a.role] + (p.power ? ' Their rank, ' + esc(D.ROLES[p.rank].n) + ', places them in the organization.' : '') + '</p>' + (window.SHPBackend ? '' : bossPick(p)) +
        swAT + '<button type="button" class="pz-kill' + (p.disabled ? ' undo' : '') + '" data-kill>' + (p.disabled ? ic('check') + 'Give access back' : ic('lock') + 'Remove access') + '</button>') + '</div>';
    }
    /* Reports to (owners only, BETA ONLY: in the Snowflake app reports_to comes from Vivint's org chart, so this is hidden there): who this person reports to. Their downline is everyone under them at every level.
       Leaders only (Manager and up), never the person or anyone already under them (no loops). */
    function bossPick(p) {
      var all = st.rows.map(function (x) { return x.p; }), no = {}; no[p.id] = 1; D.downline(all, p.id).forEach(function (q) { no[q.id] = 1; });
      var l = all.filter(function (q) { return !no[q.id] && !q.disabled && D.ROLES[q.role].lv >= 1; })
        .sort(function (a, b) { return D.ROLES[b.role].rk - D.ROLES[a.role].rk || a.n.localeCompare(b.n); });
      var cur = p.boss && all.filter(function (q) { return q.id === p.boss; })[0], n = D.downline(all, p.id).length;
      return '<div class="pz-lb">Reports to</div><div class="pz-boss"><select class="pz-sel" data-boss aria-label="Reports to"' + (p.disabled ? ' disabled' : '') + '><option value="">No one</option>' +
        (cur && no[cur.id] ? '<option value="' + cur.id + '" selected>' + esc(cur.n) + '</option>' : '') +
        l.map(function (q) { return '<option value="' + q.id + '"' + (cur && q.id === cur.id ? ' selected' : '') + '>' + esc(q.n + ' · ' + (q.power ? q.roleName + ' · ' : '') + q.rankName) + '</option>'; }).join('') + '</select>' +
        (n ? '<small>' + n + (n === 1 ? ' person reports' : ' people report') + ' up to ' + esc(first(p.n)) + '</small>' : '') + '</div><p class="pz-note pz-rn">Beta only. Vivint’s org chart fills this in once the app runs on Vivint data.</p>';
    }
    function change(uid, o, msg) {
      var r = st.rows.filter(function (x) { return x.p.id === uid; })[0]; if (!r) return;
      var before = JSON.parse(JSON.stringify(r.p));
      /* show it right away; put it back if the save fails */
      if (o.role) { r.p.role = r.p.access.role = o.role; r.p.roleName = D.ROLES[o.role].n; r.p.power = D.ROLES[o.role].lv >= 2 ? o.role : ''; if (!r.p.power) { r.p.rank = o.role; r.p.rankName = D.ROLES[o.role].n; } }
      if (o.rank) { r.p.rank = o.rank; r.p.rankName = D.ROLES[o.rank].n; }
      if (o.apps) r.p.access.apps = o.apps; if ('disabled' in o) r.p.disabled = o.disabled; if ('boss' in o) r.p.boss = o.boss || null; draw();
      D.setAccess(uid, o).then(function (p) { r.p = Object.assign(p, { lastSeen: r.p.lastSeen }); draw(); if (msg) toast(msg); },
        function (e) { r.p = before; draw(); toast(D.say(e, 'Couldn’t save')); });
    }
    s.addEventListener('input', function (e) { if (e.target.type === 'search') { st.q = e.target.value; draw(); } });
    s.addEventListener('change', function (e) { var b = e.target.closest('[data-boss]'), c = b && b.closest('.pz-ac'); if (!c || !OWN) return;
      var p = (st.rows.filter(function (x) { return x.p.id === c.dataset.u; })[0] || {}).p, v = b.value || null, to = v && st.rows.filter(function (x) { return x.p.id === v; })[0];
      if (p) change(p.id, { boss: v }, first(p.n) + (to ? ' now reports to ' + first(to.p.n) : ' reports to no one')); });
    var sw = $('.pz-sortw', s);
    /* every choice's name sits in the button, only the picked one showing: it is always as wide as the longest, so nothing beside it moves */
    function sortName() { $$('.pz-sortb i', s).forEach(function (i) { i.classList.toggle('on', i.dataset.l === st.sort); }); }
    function sortMenu(on) { sw.classList.toggle('on', on); $('.pz-sortb', s).setAttribute('aria-expanded', String(on)); }
    function setSort(k) { st.sort = k; ls('shpc_asort', k); draw(); }
    s.addEventListener('pointerdown', function (e) { if (sw.classList.contains('on') && !e.target.closest('.pz-sortw')) sortMenu(false); });
    s.addEventListener('click', function (e) {
      if (e.target.closest('.pz-sortb')) { sortMenu(!sw.classList.contains('on')); return; }
      var so = e.target.closest('[data-sort]'); if (so) { sortMenu(false); setSort(so.dataset.sort); return; }
      var at = e.target.closest('[data-atab]'); if (at) { tab(at.dataset.atab); return; }
      if (e.target.closest('.pz-ains, .pz-arep, .pz-amap')) return;
      var f = e.target.closest('[data-f]'); if (f && f.dataset.f === 'open') { var su = st.noTime ? 'used' : 'time'; st.f = 'all'; setSort(st.sort === su ? 'active' : su); return; }
      if (f) { st.f = st.f === f.dataset.f ? 'all' : f.dataset.f; draw(); return; }
      var dv = e.target.closest('[data-dv]'); if (dv) { st.div = dv.dataset.dv; $$('[data-dv]', s).forEach(function (x) { x.setAttribute('aria-checked', String(x === dv)); }); draw(); if (mv) mv.draw(); return; }
      var c = e.target.closest('.pz-ac'); if (!c) return; var uid = c.dataset.u, p = (st.rows.filter(function (x) { return x.p.id === uid; })[0] || {}).p; if (!p) return;
      if (e.target.closest('.pz-ah')) { st.open = st.open === uid ? null : uid; draw(); return; }
      var ph = e.target.closest('[data-ph]'); if (ph) { var po = ph.getAttribute('aria-expanded') !== 'true'; ph.setAttribute('aria-expanded', String(po)); ph.parentNode.classList.toggle('on', po); return; }
      if (e.target.closest('[data-ppd]')) { st.pp = st.pp === uid ? null : uid; frPages(); draw(); return; }
      if (e.target.closest('[data-vu]')) { if (!D.viewUser(p)) { toast('You can’t view the app as ' + first(p.n)); return; }
        var vb = e.target.closest('[data-vu]'); vb.disabled = true; vb.querySelector('span').textContent = 'Opening ' + first(p.n) + '’s view…';
        setTimeout(function () { var w = window.top || window; try { w.location.replace(w.location.pathname + w.location.search); } catch (x) { location.replace('index.html?pick'); } }, 250); return; }
      var pgb = e.target.closest('[data-ppg]'); if (pgb) { st.ppg = st.ppg === pgb.dataset.ppg ? null : pgb.dataset.ppg; draw(); return; }
      var pk = e.target.closest('[data-pk]');
      if (pk) { if (!OWN || pk.disabled) return;
        var k = pk.dataset.pk, b0 = D.permBase(p, k), u0 = D.permUser(uid, k), own0 = p.access.apps[k], nv = !D.permEff(p, k);
        pk.setAttribute('aria-checked', String(nv));
        /* the coming-soon switches follow each other: "All coming-soon sections" sets every section, a section only itself */
        if (k === 'frsoon' || D.isSoon(k)) { D.setSoonUser(p, nv, k === 'frsoon' ? null : k).then(function () { draw(); }, function (er) { draw(); toast(D.say(er, 'Couldn’t save')); }); return; }
        if (nv && own0 === false) { var ap2 = Object.assign({}, p.access.apps); ap2[k] = true; change(uid, { apps: ap2 }); }   /* (it was off in Apps and Tools: that switch comes back on) */
        D.setPerm(k, 'user:' + uid, nv === b0 ? null : nv).then(function () { draw(); }, function (er) { draw(); toast(D.say(er, 'Couldn’t save')); });
        return; }
      if (!OWN && !CAN(p)) return;
      var ap = e.target.closest('[data-app]'); if (ap && !ap.disabled) { var ak = ap.dataset.app, aon = D.permEff(p, ak), apps = Object.assign({}, p.access.apps), ab = D.permBase(p, ak);
        /* off -> on: whatever holds it off lets go (their own switch, and for an owner a setting for this person alone when their rank
           or division has it off); on -> off: their own switch, as before (or the setting that held it on for them alone) */
        if (aon && OWN && !ab && D.permUser(uid, ak) === true) { D.setPerm(ak, 'user:' + uid, null).then(function () { draw(); }, function (er) { draw(); toast(D.say(er, 'Couldn’t save')); }); return; }   /* (it was on for them alone: that setting goes, and they follow their rank and division again) */
        if (aon) { apps[ak] = false; change(uid, { apps: apps }); return; }
        if (apps[ak] === false) { apps[ak] = true; change(uid, { apps: apps }); }
        if (!D.permEff(p, ak)) { if (!OWN) { draw(); return; } D.setPerm(ak, 'user:' + uid, ab ? null : true).then(function () { draw(); }, function (er) { draw(); toast(D.say(er, 'Couldn’t save')); }); }
        return; }
      if (!OWN) return;
      /* a rank change moves the role too unless they hold an app power; App power None puts the role back to their rank */
      var rk = e.target.closest('[data-rank]'); if (rk && !rk.disabled && rk.dataset.rank !== p.rank) { var k = rk.dataset.rank; change(uid, p.power ? { rank: k } : { role: k, rank: k }, first(p.n) + ' is now ' + (k === 'director' ? 'an ' : 'a ') + D.ROLES[k].n); return; }
      var pw = e.target.closest('[data-power]'); if (pw && !pw.disabled && pw.dataset.power !== p.power) { var w = pw.dataset.power; change(uid, w ? { role: w } : { role: p.rank }, w ? first(p.n) + ' is now an ' + D.ROLES[w].n.toLowerCase() : first(p.n) + ' no longer has an app power'); return; }
      if (e.target.closest('[data-kill]')) {
        if (p.disabled) { change(uid, { disabled: false }, first(p.n) + ' has access again'); return; }
        var b = e.target.closest('[data-kill]');
        if (!b.classList.contains('sure')) { b.classList.add('sure'); b.innerHTML = ic('lock') + 'Tap again to remove ' + esc(first(p.n)); setTimeout(function () { if (b.isConnected && b.classList.contains('sure')) { b.classList.remove('sure'); b.innerHTML = ic('lock') + 'Remove access'; } }, 3500); return; }
        change(uid, { disabled: true }, first(p.n) + ' can no longer sign in');
      }
    });
    /* the six number tiles and the sort button at their final size while the list loads (they used to appear with it and push the list down) */
    kp.innerHTML = ['People', 'Active now', 'Active this week', 'Time in apps this week', 'Not active 7+ days', 'Access removed'].map(function (t, i) {
      return '<button type="button" disabled class="' + (i === 1 ? 'live zero' : '') + '"><b>' + (i === 1 ? '<i class="pz-live"></i>' : '') + '–</b><small>' + t + '</small></button>'; }).join('');
    sortName();
    load(); if (openId) tab('people'); else if (ls('shpc_atab') === 'ins') tab('ins'); else if (ls('shpc_atab') === 'rep') tab('rep'); else if (ls('shpc_atab') === 'map') tab('map'); else if (ls('shpc_atab') === 'perm' && ALL) tab('perm');
    /* open forum reports: a count on the Reports tab */
    if (window.shpcForum) shpcForum.openCount().then(function (n) { var tb = $('[data-atab="rep"]', s); if (tb && n) tb.dataset.n = n > 99 ? '99+' : n; });
    var live = setInterval(function () { if (!s.isConnected) { clearInterval(live); return; } if (!document.hidden && (!peo.hidden || !mp.hidden)) load(); }, 60e3);
  }

  /* ---------- Feedback: the form (every app's Feedback link, SHPNav.feedback) and Settings > Feedback (admins and owners only).
     Reports go up through SHPFeedback (nav/shpnav.js) with where you were and the device; crashes send themselves. A scheduled
     Claude task fixes crashes and builds ideas on a branch; a build waits for an owner's Approve here before it goes live. ---------- */
  var FBK = [['idea', 'Idea', 'bulb'], ['bug', 'Problem', 'bug'], ['content', 'Wrong info', 'doc'], ['other', 'Other', 'chat']];
  var FBST = { 'new': 'New', working: 'Claude is on it', ready: 'Ready for your OK', approved: 'Approved, going live', fixed: 'Fixed', done: 'Done', declined: 'Declined' };
  function feedbackSheet() {
    if (ME && !D.can('fb')) return;   /* (General feedback switched off for this person: Admin > Permissions) */
    var F = window.SHPFeedback; if (!F) return;
    var c = F.ctx(), meta = [['Where', c.appName + (c.place && c.place !== c.appName ? ' › ' + c.place : '')], ['Device', c.model], ['Screen', c.screen.split(' (')[0] + ' · ' + c.orientation]];
    var s = sheet('Feedback', '<form class="pz-nf pz-fbf" novalidate><p class="pz-fbl">Ideas, problems, wrong info, anything. It goes straight to the team.</p>' +
      '<div class="pz-seg pz-fbk" role="radiogroup" aria-label="Type">' + FBK.map(function (k, i) { return '<button type="button" role="radio" aria-checked="' + (i === 0) + '" data-k="' + k[0] + '">' + ic(k[2]) + k[1] + '</button>'; }).join('') + '</div>' +
      '<label class="pz-fl"><span>Your feedback</span><textarea name="body" rows="5" maxlength="4000" placeholder="What’s on your mind?"></textarea></label>' +
      '<p class="pz-fbn">Sent with it, so we see what you saw</p><dl class="pz-fbm">' + meta.map(function (m) { return '<dt>' + m[0] + '</dt><dd>' + esc(m[1]) + '</dd>'; }).join('') + '</dl>' +
      '<p class="pz-err" role="alert"></p><button type="submit" class="pz-go2">Send feedback</button></form>', 'sm fbs');
    var f = $('form', s), go = $('.pz-go2', s), er = $('.pz-err', s);
    s.addEventListener('click', function (e) { var k = e.target.closest('.pz-fbk [data-k]'); if (!k) return; $$('.pz-fbk [data-k]', s).forEach(function (b) { b.setAttribute('aria-checked', String(b === k)); }); });
    setTimeout(function () { try { f.elements.body.focus({ preventScroll: true }); } catch (x) {} }, 350);
    f.addEventListener('input', function () { er.classList.remove('on'); });
    f.addEventListener('submit', function (e) {
      e.preventDefault(); if (go.getAttribute('aria-busy')) return;
      var body = f.elements.body.value.trim(), k = ($('.pz-fbk [aria-checked="true"]', s) || {}).dataset || {};
      if (!body) { er.textContent = 'Type your feedback first'; er.classList.add('on'); f.elements.body.focus(); return; }
      go.setAttribute('aria-busy', 'true'); go.textContent = 'Sending…';
      F.send(k.k || 'idea', body, { name: ME && ME.n, ctx: c }).then(function (ok) { closeSheet(s); toast(ok ? 'Thanks! Feedback sent' : 'Saved. It sends when you’re back online'); });
    });
  }
  /* (Dec 15 2026) Feedback is now tap-a-spot comments (nav/editmode.js) for everyone allowed it; the form stays for anyone else */
  window.shpcFeedback = function () { if (!ME) return; if (!D.can('fb') && !D.can('comments')) return; var o = !EMB && window.__shpeOk && window.__shpeOk(); if (o && o.cm && window.SHPNav && SHPNav.comment) return SHPNav.comment(); feedbackSheet(); };

  function fbApi(path, opt) { return SHPPrefs._tok().then(function (a) { if (!a) throw new Error('Sign in again to see feedback'); return SHPPrefs._req(a, path, opt); }); }
  function fbLoad() {
    if (!(window.SHPPrefs && SHPPrefs._cfg())) return Promise.resolve(window.SHPFeedback ? SHPFeedback.local() : []);
    return fbApi('feedback?select=*&order=last_at.desc&limit=300');
  }
  function fbSet(id, status) {
    if (!(window.SHPPrefs && SHPPrefs._cfg())) { var l = SHPFeedback.local(); l.forEach(function (x) { if (x.id === id) x.status = status; }); SHPFeedback.setLocal(l); return Promise.resolve(); }
    return fbApi('feedback?id=eq.' + id, { method: 'PATCH', body: { status: status }, prefer: 'return=minimal' });
  }
  /* how many new ones (the dot on Settings > Feedback) */
  function fbNew() { return fbLoad().then(function (l) { return (l || []).filter(function (x) { return x.status === 'new' || x.status === 'ready'; }).length; }, function () { return 0; }); }
  function feedbackPage() {
    if (lv() < 2) return;
    var st = { f: ls('shpc_fbf') || 'open', k: 'all', open: null, rows: [] }, OWNR = D.isOwner();
    var s = sheet('Feedback', '<div class="pz-fbp"><div class="pz-fbt"><div class="pz-seg pz-fbkf" role="radiogroup" aria-label="Type"></div>' +
      '<div class="pz-seg pz-fbsf" role="radiogroup" aria-label="Show"><button type="button" role="radio" data-sf="open">Open</button><button type="button" role="radio" data-sf="closed">Closed</button></div></div>' +
      '<div class="pz-fbl2"><div class="pz-load"></div></div>' + (window.SHPPrefs && SHPPrefs._cfg() ? '' : '<p class="pz-note">Preview: this shows feedback sent from this device. Once the team server is connected it shows everyone’s.</p>') + '</div>', 'wide fbp');
    var list = $('.pz-fbl2', s), kf = $('.pz-fbkf', s);
    var OPEN = { 'new': 1, working: 1, ready: 1, approved: 1 };
    function kindOf(r) { return r.kind === 'crash' ? ['crash', 'Crash', 'alert'] : (FBK.filter(function (k) { return k[0] === r.kind; })[0] || FBK[3]); }
    function match(r, t) { return t === 'all' || (t === 'crash' ? r.kind === 'crash' : t === 'idea' ? r.kind === 'idea' : r.kind !== 'idea' && r.kind !== 'crash'); }
    function shown() { return st.rows.filter(function (r) { return (st.f === 'open') === !!OPEN[r.status] && match(r, st.k); }); }
    function pre(o) { try { return esc(typeof o === 'string' ? o : JSON.stringify(o, null, 2)); } catch (e) { return ''; } }
    function detail(r) {
      var i = r.info || {}, an = r.app === 'pitch' ? 'Fast Pitch' : r.app === 'recruit' ? 'Fast Recruit' : 'Dashboard', dv = i.dev || {}, md = i.media || {};
      var rows = [['Who', who(r)], ['Where', an + (r.place && r.place !== an ? ' › ' + r.place : '')], ['Device', r.device || r.model], ['Screen', r.screen], ['Orientation', r.orientation], ['Version', r.version]];
      if (r.kind === 'crash') rows.push(['Error', (i.name && String(i.error || r.body).indexOf(i.name) !== 0 ? i.name + ': ' : '') + (i.error || r.body)], ['At', i.at], ['Times', (r.n || 1) + (r.n > 1 ? ' (last ' + when(new Date(r.last_at).getTime()) + ')' : '')],
        ['People hit', (i.people || []).join(', ')], ['App open for', i.upSec != null ? dur(i.upSec * 1000) : ''],
        ['Memory', [i.heapMB != null ? i.heapMB + ' MB used' + (i.heapLimitMB ? ' of ' + i.heapLimitMB : '') : '', dv.memGB ? dv.memGB + ' GB device' : ''].filter(Boolean).join(' · ')],
        ['On screen', md.video != null ? md.video + ' videos (' + (md.playing || 0) + ' playing) · ' + md.canvas + ' canvas · ' + md.iframe + ' frames · ' + md.nodes + ' elements' : ''],
        ['Setup', [dv.standalone === true ? 'Home Screen app' : dv.standalone === false ? 'Browser' : '', i.online === false ? 'offline' : '', i.rail === '0' ? 'side bar hidden' : i.rail === '1' ? 'side bar open' : '', dv.zoom && dv.zoom !== 1 ? 'zoom ' + dv.zoom : ''].filter(Boolean).join(' · ')]);
      var t0 = new Date(r.created_at).getTime(), tl = i.trail || i.trailBefore || [];
      var tr = tl.map(function (t) { return esc(t[0]) + ' <i>' + Math.max(0, Math.round((t0 - t[1]) / 1000)) + 's before</i>'; });
      var cl = (i.console || []).map(function (c) { return (c[0] === 'error' ? '✕ ' : '! ') + c[1] + '  ' + c[2]; }).join('\n');
      return '<dl class="pz-fbm">' + rows.filter(function (x) { return x[1]; }).map(function (x) { return '<dt>' + x[0] + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('') + '</dl>' +
        (tr.length ? '<div class="pz-lb">Last places</div><ol class="pz-fbtr">' + tr.slice(-12).map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ol>' : '') +
        (i.stack ? '<div class="pz-lb">Details</div><pre class="pz-fbpre">' + pre(i.stack) + '</pre>' : '') +
        (cl ? '<div class="pz-lb">Console</div><pre class="pz-fbpre">' + esc(cl) + '</pre>' : '') +
        (i.app ? '<div class="pz-lb">App state</div><pre class="pz-fbpre">' + pre(i.app) + '</pre>' : '') +
        (r.note ? '<div class="pz-fbcl">' + ic('bolt') + '<span><b>Claude</b>' + esc(r.note) + (r.branch ? '<small>Branch ' + esc(r.branch) + '</small>' : '') + '</span></div>' : '') +
        '<div class="pz-fba">' + (r.status === 'ready' && OWNR ? '<button type="button" class="pz-go2" data-st="approved">' + ic('check') + 'Approve, put it live</button><button type="button" class="pz-chip" data-st="declined">Decline</button>' :
          OPEN[r.status] ? '<button type="button" class="pz-chip" data-st="done">' + ic('check') + 'Mark done</button>' + (r.status === 'new' ? '<button type="button" class="pz-chip" data-st="declined">Decline</button>' : '') :
          '<button type="button" class="pz-chip" data-st="new">Reopen</button>') + '<button type="button" class="pz-chip" data-fbcp>' + ic('copy') + 'Copy report</button></div>';
    }
    /* the person whose device sent it (the server stamps it from their account) */
    function who(r) { var u = (r.info && r.info.user) || {}, n = r.name || u.name || ''; return [n, r.email, (D.ROLES[r.role] || {}).n, D.DIVS[r.division]].filter(Boolean).join(' · ') || (r.author ? 'Signed-in account' : ''); }
    function card(r) {
      var k = kindOf(r), on = st.open === r.id;
      var nm = r.name || (r.info && r.info.user && r.info.user.name) || '';
      return '<div class="pz-fbc k-' + k[0] + (on ? ' on' : '') + '" data-id="' + r.id + '"><button type="button" class="pz-fbh"><span class="pz-fbi">' + ic(k[2]) + '</span><span class="nm"><b>' + esc(r.kind === 'crash' ? (r.place || 'Crash') : (nm || 'Someone')) + '</b>' +
        '<small>' + esc(k[1] + ' · ' + when(new Date(r.created_at).getTime()) + (r.kind === 'crash' && nm ? ' · ' + nm : '') + (r.kind !== 'crash' && r.place ? ' · ' + r.place : '') + (r.kind === 'crash' && r.n > 1 ? ' · ' + r.n + ' times' : '')) + '</small></span>' +
        '<span class="pz-fbs s-' + r.status + '">' + esc(FBST[r.status] || r.status) + '</span>' + ic('down') + '</button>' +
        '<p class="pz-fbb">' + esc(r.kind === 'crash' ? (r.info && r.info.error) || r.body : r.body) + '</p><div class="pz-fbd">' + (on ? detail(r) : '') + '</div></div>';
    }
    function draw() {
      ls('shpc_fbf', st.f); $$('[data-sf]', s).forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.sf === st.f)); });
      var base = st.rows.filter(function (r) { return (st.f === 'open') === !!OPEN[r.status]; }), cnt = function (t) { return base.filter(function (r) { return match(r, t); }).length; };
      kf.innerHTML = [['all', 'All'], ['idea', 'Ideas'], ['fb', 'Feedback'], ['crash', 'Crashes']].map(function (t) { return '<button type="button" role="radio" aria-checked="' + (st.k === t[0]) + '" data-kf="' + t[0] + '">' + t[1] + ' <i>' + cnt(t[0]) + '</i></button>'; }).join('');
      var l = shown();
      list.innerHTML = l.length ? l.map(card).join('') : '<div class="pz-empty big">' + ic('chat') + '<span>' + (st.f === 'open' ? 'Nothing waiting. New feedback shows up here.' : 'Nothing closed yet') + '</span></div>';
    }
    function load() { return fbLoad().then(function (r) { st.rows = r || []; draw(); }, function (e) { if (e) console.warn('Feedback: ' + e.message); if (st.rows.length) return; list.innerHTML = noLoad('chat', 'feedback'); $('.pz-again', list).onclick = function () { list.innerHTML = '<div class="pz-load"></div>'; load(); }; }); }
    s.addEventListener('click', function (e) {
      var b = e.target.closest('[data-sf]'); if (b) { st.f = b.dataset.sf; st.open = null; draw(); return; }
      b = e.target.closest('[data-kf]'); if (b) { st.k = b.dataset.kf; draw(); return; }
      var c = e.target.closest('.pz-fbc'); if (!c) return; var id = +c.dataset.id, r = st.rows.filter(function (x) { return x.id === id; })[0]; if (!r) return;
      if (e.target.closest('.pz-fbh')) { st.open = st.open === id ? null : id; draw(); return; }
      if (e.target.closest('[data-fbcp]')) { var txt = ''; try { txt = JSON.stringify(r, null, 2); } catch (x) {}
        (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { toast('Report copied'); }, function () { toast('Couldn’t copy. Try again.'); }); return; }
      b = e.target.closest('[data-st]'); if (!b || b.getAttribute('aria-busy')) return;
      var to = b.dataset.st, old = r.status; b.setAttribute('aria-busy', 'true');
      r.status = to; draw();
      fbSet(id, to).then(function () { toast(to === 'approved' ? 'Approved. Claude puts it live on its next check.' : to === 'done' ? 'Marked done' : to === 'declined' ? 'Declined' : 'Reopened'); },
        function (x) { r.status = old; draw(); toast(x.message === 'Only an owner can approve' ? x.message : 'Couldn’t save that. Try again.'); });
    });
    load(); var live = setInterval(function () { if (!s.isConnected) { clearInterval(live); return; } if (!document.hidden && !st.open) load(); }, 60e3);
  }

  /* ---------- Account settings (tap your name in the gear menu): profile photo, email, password ---------- */
  /* the iPad side bar (nav/shpnav.js) shows your photo in every app: a small copy of who you are */
  function cacheMe() { if (!ME) return; var mb = $('.brand .meb'), h = av(ME); if (mb && mb.innerHTML !== h) mb.innerHTML = h; ls('shpc_me', JSON.stringify({ id: ME.id, n: ME.n, av: ME.av || '' })); ls('shpc_meb', h);   /* (shpc_meb: the header's first frame draws it, index.html) */ try { window.SHPNav && SHPNav.me && SHPNav.me(); } catch (e) {} }
  function paintWho(w) { w = w || $('.gmenu .pz-who'); if (w) w.innerHTML = av(ME) + '<span class="pz-wn"><b>' + esc(ME.n) + '</b><small>' + esc(ME.roleName + (ME.teamName ? ' · ' + ME.teamName : '')) + '</small></span><span class="cv">' + ic('chev') + '</span>'; }
  /* a square, small JPEG of the middle of the photo (about 30 KB) */
  function squarePhoto(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var w = im.naturalWidth, h = im.naturalHeight, n = Math.min(w, h), S = 256, c = document.createElement('canvas'); c.width = c.height = S;
        var x = c.getContext('2d'); x.fillStyle = '#222'; x.fillRect(0, 0, S, S); x.drawImage(im, (w - n) / 2, (h - n) / 2, n, n, 0, 0, S, S); URL.revokeObjectURL(url);
        var q = .8, d = c.toDataURL('image/jpeg', q); while (d.length > 40000 && q > .4) { q -= .15; d = c.toDataURL('image/jpeg', q); } res(d);
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('That file isn’t a photo we can open. Try another one.')); };
      im.src = url;
    });
  }
  function accountPage() {
    var row = function (k, i, t, v, form) { return '<div class="pz-arow" data-r="' + k + '"><button type="button" class="pz-arh" aria-expanded="false"><span class="gi">' + ic(i) + '</span><span class="gt"><small>' + t + '</small><b>' + v + '</b></span><span class="cv">' + ic('chev') + '</span></button>' +
      '<form class="pz-arf" novalidate>' + form + '<p class="pz-err" role="alert"></p></form></div>'; };
    var s = sheet('Account settings', '<div class="pz-acct"><div class="pz-ap"><button type="button" class="pz-aph" aria-label="Change profile photo"></button><b class="nm"></b><small></small><div class="pz-apb"></div>' +
      '<input type="file" accept="image/*" hidden></div><div class="pz-arows">' +
      row('name', 'users', 'Name', '', nameFields() + '<button type="submit" class="pz-go2">Save name</button>') +
      row('phone', 'phone', 'Phone', '', field('phone', 'Phone number', 'tel', 'tel', ' maxlength="20" inputmode="tel"') + '<button type="submit" class="pz-go2">Save phone</button>') +
      (D.sso ? '' : row('email', 'mail', 'Email', '', '<p class="pz-anote">You sign in with a code sent to this email, so it can’t be changed here. Ask an admin if your Vivint email changes.</p>')) +
      row('badge', 'users', 'Vivint badge ID', '', field('badge', 'Badge ID', 'text', 'off', ' maxlength="20" placeholder="Your Vivint badge ID"') + '<button type="submit" class="pz-go2">Save badge ID</button>') +
      '</div>' + (ME.canDiv ? '<div class="pz-vas">' + (ME.canView ? '<div class="pz-lb">View the app as</div><div class="pz-seg" role="radiogroup" aria-label="View the app as">' +
        D.ROLE_ORDER.map(function (k) { return '<button type="button" role="radio" aria-checked="' + (ME.role === k) + '" data-va="' + k + '">' + D.ROLES[k].n + '</button>'; }).join('') +
        '</div><div class="pz-lb pz-vdl">In the division</div>' : '<div class="pz-lb">View the app in the division</div>') + '<div class="pz-seg" role="radiogroup" aria-label="View the app in the division">' +
        D.TEAMS.map(function (t) { return '<button type="button" role="radio" aria-checked="' + (ME.team === t.id) + '" data-vd="' + t.id + '">' + esc(t.n) + '</button>'; }).join('') +
        '</div><p class="pz-note">' + (ME.canView ? 'Only you can do this' : 'Only admins and owners can do this') + '. It changes what this device shows, not your access.</p></div>' : '') + '</div>', 'sm acct');
    var fi = $('input[type=file]', s), ap = $('.pz-aph', s);
    s.addEventListener('click', function (e) { var b = e.target.closest('[data-va],[data-vd]'); if (!b || b.getAttribute('aria-checked') === 'true') return;
      var k = b.dataset.va ? 'va' : 'vd'; $$('[data-' + k + ']', s).forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); });
      if (k === 'va') D.viewAs(b.dataset.va); else D.viewDiv(b.dataset.vd);   /* (the division preview: what a division sees, this device only) */
      setTimeout(function () { try { (window.top || window).location.reload(); } catch (x) { location.reload(); } }, 250); });
    function paint() {
      ap.innerHTML = av(ME, 'xl') + '<i>' + ic('camera') + '</i>'; $('.pz-ap .nm', s).textContent = ME.n; $('.pz-ap small', s).textContent = ME.roleName + (ME.teamName ? ' · ' + ME.teamName : '');
      $('.pz-apb', s).innerHTML = '<button type="button" class="pz-chip" data-ph="pick">' + ic('camera') + '<span>' + (ME.av ? 'Change photo' : 'Add photo') + '</span></button>' + (ME.av ? '<button type="button" class="pz-chip" data-ph="rm">' + ic('trash') + '<span>Remove</span></button>' : '');
      $('[data-r="name"] .gt b', s).textContent = D.nameParts(ME.n).l ? ME.n : ME.n + ' · add your last name'; $('[data-r="phone"] .gt b', s).textContent = ME.phone || 'Add it'; if (!D.sso) $('[data-r="email"] .gt b', s).textContent = ME.email; $('[data-r="badge"] .gt b', s).textContent = ME.badge || 'Add it'; paintWho(); cacheMe();
    }
    paint();
    function photo(d, msg, undo) {
      ap.classList.add('busy'); ap.setAttribute('aria-busy', 'true');
      return D.setPhoto(d).then(function (m) { ME = m; paint(); toast(msg, undo ? 'Undo' : null, undo ? function () { photo(undo, 'Photo put back'); } : null); },
        function (e) { toast(D.say(e, 'Couldn’t save your photo')); }).then(function () { ap.classList.remove('busy'); ap.removeAttribute('aria-busy'); });
    }
    function toggle(r, on) {
      $$('.pz-arow', s).forEach(function (x) { var o = x === r && on; if (x.classList.contains('open') === o) return; x.classList.toggle('open', o); $('.pz-arh', x).setAttribute('aria-expanded', String(o));
        var f = $('.pz-arf', x); if (o) { f.reset(); if (f.elements.first && x.dataset.r === 'name') { var np = D.nameParts(ME.n), ng = !np.l && D.nameGuess(ME.n, ME.email); f.elements.first.value = ng ? ng.f : np.f; f.elements.last.value = ng ? ng.l : np.l; } if (f.elements.phone && x.dataset.r === 'phone') f.elements.phone.value = ME.phone || ''; $$('.pz-err', f).forEach(function (e) { e.classList.remove('on'); }); f.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' }); setTimeout(function () { var i = $('input', f); if (i) i.focus({ preventScroll: true }); }, 60); } });
    }
    s.addEventListener('click', function (e) {
      if (e.target.closest('.pz-aph, [data-ph="pick"]')) { fi.value = ''; fi.click(); return; }
      if (e.target.closest('[data-ph="rm"]')) { var old = ME.av; photo('', 'Photo removed', old); return; }
      var h = e.target.closest('.pz-arh'); if (h) { var r = h.parentNode; toggle(r, !r.classList.contains('open')); return; }
      var eye = e.target.closest('.pz-eye'); if (eye) { var i = eye.previousElementSibling, on = i.type === 'password'; i.type = on ? 'text' : 'password'; eye.classList.toggle('on', on); eye.setAttribute('aria-label', on ? 'Hide password' : 'Show password'); }
    });
    fi.addEventListener('change', function () { var f = fi.files && fi.files[0]; if (!f) return; ap.classList.add('busy'); squarePhoto(f).then(function (d) { return photo(d, 'Photo saved'); }, function (e) { ap.classList.remove('busy'); toast(D.say(e, 'Couldn’t save your photo')); }); });
    s.addEventListener('input', function (e) { var f = e.target.form, er = f && $('.pz-err.on', f); if (er) er.classList.remove('on'); });
    s.addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target, r = f.parentNode.dataset.r, b = $('.pz-go2', f); if (b.getAttribute('aria-busy')) return;
      var v = function (n) { return f.elements[n] ? f.elements[n].value : ''; };
      var fail = function (x) { b.textContent = b._t; b.removeAttribute('aria-busy'); var er = $('.pz-err', f); er.textContent = D.say(x, 'Couldn’t save'); er.classList.add('on'); er.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], { duration: 240 }); };
      b._t = b.textContent; b.setAttribute('aria-busy', 'true'); b.textContent = 'Saving…';
      if (r === 'email') { b.textContent = b._t; b.removeAttribute('aria-busy'); }
      else if (r === 'name' && D.nameCheck(v('first'), v('last'))) fail({ message: D.nameCheck(v('first'), v('last')) });
      else if (r === 'name' || r === 'phone') D.setNamePhone(r, r === 'name' ? D.joinName(v('first'), v('last')) : v(r)).then(function (m) { b.textContent = b._t; b.removeAttribute('aria-busy'); if (m && m.id) ME = m; paint(); toggle(null); toast(r === 'name' ? 'Name saved' : 'Phone saved'); }, fail);
      else if (r === 'badge') D.setBadge(v('badge')).then(function (m) { b.textContent = b._t; b.removeAttribute('aria-busy'); if (m && m.id) ME = m; else ME.badge = v('badge').trim().toUpperCase(); paint(); toggle(null); toast('Badge ID saved'); }, fail);
    });
  }

  /* ---------- Add to Home Screen: offered once per device after someone signs in, unless this already is the Home Screen app.
     Also in the gear menu while it isn't. ---------- */
  var INSTALLED = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true || !!D.art;   /* (the claude.ai artifact can't be installed: no prompt there) */
  var BIP = null;   /* Chrome / Edge / Android: their own install prompt, kept for our Install button */
  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); BIP = e; });
  addEventListener('appinstalled', function () { BIP = null; ls('shpc_a2hs', 'installed'); });
  function platform() {
    var ua = navigator.userAgent, ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    if (ios) return /iPad/.test(ua) || (/Macintosh/.test(ua)) ? 'ipad' : 'iphone';
    if (/Android/.test(ua)) return 'android';
    if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua)) return 'mac';
    return 'desktop';
  }
  var HI = {
    share: '<path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11v8a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-8"/>', add: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/>',
    dots: '<circle cx="12" cy="5.5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="12" cy="18.5" r="1.3"/>', inst: '<rect x="3" y="4" width="18" height="13" rx="2.5"/><path d="M12 7.5v6M9.5 11l2.5 2.5 2.5-2.5M8 20.5h8"/>',
    full: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 9V8h1M16 9V8h-1M8 15v1h1M16 15v1h-1"/>', off: '<path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0"/><path d="M3 3l18 18"/>',
    tap: '<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M11 18.5h2"/><path d="M9.5 9.5l2 2 3.5-4"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/>', chat: '<path d="M4 5.5h16v10.5H9.5L5 20v-4H4z"/>',
    up: '<path d="M12 19V6M6.5 11.5L12 6l5.5 5.5"/>'
  };
  function hi(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + HI[k] + '</svg>'; }
  function a2Steps(pf) {
    var chip = function (k, t) { return '<span class="pz-a2k">' + hi(k) + t + '</span>'; }, steps;
    if (pf === 'iphone' || pf === 'ipad') steps = ['Tap ' + chip('share', 'Share') + (pf === 'ipad' ? ' at the top right' : ' at the bottom of the screen') + ' (in Chrome it’s in the address bar)', 'Scroll down and tap ' + chip('add', 'Add to Home Screen'), 'Tap <b>Add</b>, then open Smart Home Pros from your Home Screen'];
    else if (pf === 'android') steps = ['Tap ' + chip('dots', 'Menu') + ' at the top right', 'Tap <b>Add to Home screen</b> or <b>Install app</b>', 'Tap <b>Install</b>, then open it from your Home screen'];
    else if (pf === 'mac') steps = ['In the menu bar, click <b>File</b>', 'Click <b>Add to Dock</b>', 'Click <b>Add</b>, then open it from your Dock'];
    else steps = ['Click ' + chip('inst', 'Install') + ' at the right end of the address bar', 'Or open the browser menu and choose <b>Install Smart Home Pros</b>', 'Open it from your desktop or taskbar'];
    return steps;
  }
  function homeScreen() {
    var pf = platform(), steps = a2Steps(pf);
    var ben = [['full', 'Full screen', 'No address bar or tabs. It looks and feels like a real app.'], ['off', 'Works with no signal', 'Download Fast Pitch and Fast Recruit once, then present anywhere.'], ['tap', 'One tap away', 'Opens right from its icon, ready to go.']];
    var s = sheet('Add to your Home Screen', '<div class="pz-a2"><div class="pz-a2i"><img src="icon-192.png" alt="" draggable="false"></div>' +
      '<div class="pz-a2b">' + ben.map(function (b) { return '<div><span class="gi">' + hi(b[0]) + '</span><span><b>' + b[1] + '</b><small>' + b[2] + '</small></span></div>'; }).join('') + '</div>' +
      (BIP ? '' : '<div class="pz-lb">How</div><ol class="pz-a2s">' + steps.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ol>') +
      (pf === 'iphone' || pf === 'ipad' ? '<p class="pz-note">The Home Screen app keeps its own sign-in, so sign in once more there.</p>' : '') +
      '<button type="button" class="pz-go2" data-a2="go">' + (BIP ? 'Install' : 'Got it') + '</button><button type="button" class="pz-lnk" data-a2="later">Not now</button></div>', 'sm a2hs');
    s.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a2]'); if (!b) return;
      if (b.dataset.a2 === 'go' && BIP) { var p = BIP; BIP = null; p.prompt(); p.userChoice.then(function (c) { if (c && c.outcome === 'accepted') toast('Installing Smart Home Pros'); }, function () {}); }
      D.track('a2hs:' + b.dataset.a2); closeSheet(s);
    });
  }
  function maybeHomeScreen() {
    if (INSTALLED || ls('shpc_a2hs')) return;
    ls('shpc_a2hs', 'shown'); setTimeout(function () { if (!$('.pz-sh.on')) homeScreen(); }, 900);
  }

  /* ---------- push notifications: offered once per device in the Home Screen app (iOS only asks for permission after a tap).
     "Not now", the X or a tap outside: never offered again on this device; Settings > Forum notifications keeps the switch
     (and Settings > What's new the morning summary's). ---------- */
  function pushOffer() {
    var P = window.SHPPush; ls('shpc_pushask', '1');
    var ben = [['chat', 'Answers to your questions', 'The moment someone comments on your post.'], ['up', 'Replies and upvotes', 'When someone replies to you or upvotes what you wrote.'], ['bell', 'What’s new, at 7 AM', 'One morning summary when the app gets something new.']];
    var s = sheet('Turn on notifications', '<div class="pz-a2"><div class="pz-a2i"><img src="icon-192.png" alt="" draggable="false"></div>' +
      '<div class="pz-a2b">' + ben.map(function (b) { return '<div><span class="gi">' + hi(b[0]) + '</span><span><b>' + b[1] + '</b><small>' + b[2] + '</small></span></div>'; }).join('') + '</div>' +
      '<p class="pz-note">Even when the app is closed. Pick which ones in Settings.</p>' +
      '<button type="button" class="pz-go2" data-pn="go">Turn on</button><button type="button" class="pz-lnk" data-pn="later">Not now</button></div>', 'sm a2hs');
    s.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pn]'); if (!b) return; D.track('pushask:' + b.dataset.pn); closeSheet(s);
      if (b.dataset.pn === 'go') P.on().then(function (r) { toast(r === 'on' ? 'Notifications are on' : r === 'denied' ? 'Turn them on in Settings > Notifications > Smart Home Pros' : 'Notifications are off. Turn them on in Settings'); });
    });
  }
  function maybePush() {
    var P = window.SHPPush; if (!P || window.top !== window) return;
    P.sync();
    if (P.offer()) setTimeout(function () { if (!$('.pz-sh.on') && P.offer()) pushOffer(); }, 2500);
  }

  /* ---------- Beta welcome: once per person, the first time they sign in (Ethan, Dec 12 2026). Seen = shpc_betaok holding their
     account id; that key follows the account (SHPSync, nav/shpnav.js), so it never comes back on another device, and a shared
     iPad still shows it to the next person. Before showing it on a device that hasn't synced yet, the account's copy is read.
     The Beta pill beside the title and this card both follow D.config.beta (connect/poc/shp-data.js): set it false when the
     app leaves beta (or in the Pulse / Snowflake copy) and both go away. ---------- */
  function betaOn() { return !(D.config && D.config.beta === false); }
  if (!betaOn()) document.documentElement.classList.add('shp-nobeta');
  function betaCard(then) {
    var rows = [['bug', 'Expect a few bugs', 'This is a test version, so some things may break.'], ['rep', 'Things will change', 'Features may look or work differently by launch.'],
      ['chat', 'Your feedback builds it', 'Found a bug or have an idea? Send it from Feedback in the menu.']];
    var s = sheet('Welcome to the beta', '<div class="pz-a2 pz-beta"><p class="pz-bt-in"><span class="pz-bt-p">Beta</span>Smart Home Pros is made by sales reps, for sales reps. Help us build the best all-in-one sales tool the industry has ever seen.</p>' +
      '<div class="pz-a2b">' + rows.map(function (r) { return '<div><span class="gi">' + ic(r[0]) + '</span><span><b>' + r[1] + '</b><small>' + r[2] + '</small></span></div>'; }).join('') + '</div>' +
      '<button type="button" class="pz-go2" data-bt="ok">Let\u2019s go</button><button type="button" class="pz-lnk" data-bt="fb">Send feedback</button></div>', 'sm betaw');
    var done = 0, fin = function (fb) { if (done) return; done = 1; ls('shpc_betaok', String(ME.id)); removeEventListener('keydown', esc0); D.track('beta:' + (fb ? 'fb' : 'ok'));
      if (fb) setTimeout(feedbackSheet, 450); else if (then) setTimeout(then, 600); };
    s.addEventListener('click', function (e) { var b = e.target.closest('[data-bt]');
      if (b) { closeSheet(s); fin(b.dataset.bt === 'fb'); } else if (e.target.closest('.x') || e.target.classList.contains('scrim')) fin(false); });
    var esc0 = function (e) { if (e.key === 'Escape' && !done) { fin(false); removeEventListener('keydown', esc0); } }; addEventListener('keydown', esc0);
  }
  /* ---------- last name missing (accounts made before both names were required). Ethan 2026-12-16: blocked until they add it. One card that
     can't be closed (like Switch to your Vivint email), the boxes filled from the Vivint email when it fits (shp-data.js nameGuess), so most
     people just tap Save; Sign out is the only other way. Fast Pitch and Fast Recruit send them back here (shp_gate.nm, nav/shpnav.js).
     Not while viewing as someone, nor inside a host's single sign-on. ---------- */
  function needName() { return ME && ME.id && !D.art && !ME.viewUser && !D.sso && !D.nameParts(ME.n).l; }
  function maybeName(then) {
    if (!needName()) return then && then();
    if ($('.pz-sh.lname')) return;
    var np = D.nameParts(ME.n), ng = D.nameGuess(ME.n, ME.email) || { f: np.f, l: '' };
    var s = sheet('Add your last name', '<form class="pz-a2 pz-lnf" novalidate><p class="pz-note">Add your last name to keep using Smart Home Pros.</p>' + nameFields() +
      '<p class="pz-err" role="alert"></p><button type="submit" class="pz-go2">Save</button><button type="button" class="pz-mustout">Sign out</button></form>', 'sm lname pz-must');
    var f = $('form', s);
    f.elements.first.value = ng.f; f.elements.last.value = ng.l;
    $('.pz-mustout', f).addEventListener('click', function () { ls('shpc_me', null); ls('shpc_meb', null); D.signOut().then(function () { location.reload(); }); });
    f.addEventListener('input', function () { var er = $('.pz-err.on', f); if (er) er.classList.remove('on'); });
    f.addEventListener('submit', function (e) {
      e.preventDefault(); var b = $('.pz-go2', f), er = $('.pz-err', f); if (b.getAttribute('aria-busy')) return;
      var bad = function (m) { b.textContent = 'Save'; b.removeAttribute('aria-busy'); er.textContent = m; er.classList.add('on'); er.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], { duration: 240 }); };
      var m = D.nameCheck(f.elements.first.value, f.elements.last.value); if (m) { bad(m); return; }
      b.setAttribute('aria-busy', 'true'); b.textContent = 'Saving…';
      D.setNamePhone('name', D.joinName(f.elements.first.value, f.elements.last.value)).then(function (r) { if (r && r.id) ME = r; cacheMe(); paintWho(); D.track('lname:save'); closeSheet(s); toast('Name saved'); if (then) setTimeout(then, 500); },
        function (x) { bad(D.say(x, 'Couldn’t save your name')); });
    });
  }
  function maybeBeta(then) {
    if (!betaOn() || !ME || !ME.id || ls('shpc_betaok') === String(ME.id)) return then && then();
    var ask = window.SHPPrefs && SHPPrefs._cfg && SHPPrefs._cfg() ? SHPPrefs.get('settings').then(null, function () { return null; }) : Promise.resolve(null);
    ask.then(function (r) {
      if (r && r.v && r.v.shpc_betaok === String(ME.id)) { ls('shpc_betaok', String(ME.id)); return then && then(); }
      setTimeout(function () { if ($('.pz-sh.on')) return then && then(); betaCard(then); }, 700);
    });
  }

  /* ---------- gear menu: who is signed in, Admin (owner), Usage (managers and admins), sign out ---------- */
  function menu() {
    var gm = $('.gmenu'); if (!gm || $('.pz-who', gm)) return;
    var who = document.createElement('button'); who.type = 'button'; who.className = 'pz-who'; who.setAttribute('role', 'menuitem'); who.dataset.pm = 'acct'; who.setAttribute('aria-label', 'Account settings'); paintWho(who);
    gm.insertBefore(who, gm.firstChild);
    var items = [];
    if (ME.access.caps.usage) items.push(['admin', 'chart', 'Admin dashboard']);
    if (lv() >= 2) items.push(['fb', 'chat', 'Feedback']);
    if (!INSTALLED) items.push(['a2hs', 'plus', 'Add to Home Screen']);
    if (!D.sso) items.push(['out', 'out', 'Sign out']);   /* (inside a host's own single sign-on, e.g. Pulse, there is no signing out here) */
    if (lv() >= 2) setTimeout(function () { fbNew().then(function (n) { var b = $('[data-pm="fb"]', gm); if (b && n) { var d = document.createElement('i'); d.className = 'pz-fbdot'; d.textContent = n; b.appendChild(d); } }); }, 1500);
    items.forEach(function (it) { var b = document.createElement('button'); b.setAttribute('role', 'menuitem'); b.dataset.pm = it[0]; b.innerHTML = '<span class="mi">' + ic(it[1]) + '</span>' + it[2]; gm.appendChild(b); });
    gm.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pm]'); if (!b) return; var g = $('.gear'); if (g) g.click();
      if (b.dataset.pm === 'acct') setTimeout(accountPage, 120);
      else if (b.dataset.pm === 'a2hs') setTimeout(homeScreen, 120);
      else if (b.dataset.pm === 'admin') setTimeout(adminPage, 120);
      else if (b.dataset.pm === 'fb') setTimeout(feedbackPage, 120);
      else { ls('shpc_me', null); ls('shpc_meb', null); D.signOut().then(function () { (EMB ? top : window).location.reload(); }); }
    });
  }

  window.shpcAccount = function () { if (ME) accountPage(); };
  window.shpcGear = function () { var g = $('.gear'); if (g) g.click(); };

  /* ---------- app tiles: locked when an app is turned off for this person; every open is counted ---------- */
  /* an app turned off for this person is not there at all (Ethan 2026-12-12: as if it didn't exist), and the tiles left close up */
  function locks() {
    $$('main .card[data-k]').forEach(function (c) { var k = c.dataset.k, off = k in ME.access.apps && !ME.access.apps[k]; c.classList.toggle('pz-lock', off);
      var b = $(':scope > .pz-lk', c); if (b) b.remove(); });
    if (window.shpcFoot) shpcFoot();   /* (the phones' footer pill: the same switches) */
    /* the rest of the Dashboard's switches (Admin > Permissions): announcements, posting them, Add to calendar */
    var H = document.documentElement; H.classList.toggle('shp-noann', !D.can('ann')); H.classList.toggle('shp-noannpost', !D.can('annpost')); H.classList.toggle('shp-nocaladd', !D.can('caladd'));
    window.__annOff = !D.can('ann'); if (!!window.shpcNewAnn !== D.canPost()) annPlus(); else if (window.__annRe) window.__annRe();
  }
  addEventListener('click', function (e) {
    var c = e.target.closest && e.target.closest('main .card[data-k]'); if (!c || !ME || body.classList.contains('wedit')) return;
    if (c.classList.contains('pz-lock')) { e.preventDefault(); e.stopPropagation(); toast((D.APPS[c.dataset.k] || 'This app') + ' is off for you. Ask your manager.'); return; }
    D.track(c.dataset.k);
  }, true);

  /* ---------- Social media library (every menu: SHP page, Fast Pitch, Fast Recruit): Recruiting | Selling ----------
     The starter content ships with the app (connect/social/); admins add more from the + tile (D.socialPost). */
  var SOC = {
    recruit: [
      ['r_0001', 'Summer starts with the team. Who’s in? #SmartHomePros'],
      ['r_0017', 'Built different. Ask me what a summer with Smart Home Pros looks like.'],
      ['r_0027', 'This team shows up. Message me to hear how it works.'],
      ['r_0083', 'Building something here. Looking for a few more people who want to grow.'],
      ['r_0111', 'Confidence comes from reps. Want in on next summer?'],
      ['r_0182', 'My summer job turned into a career. Ask me how.'],
      ['r_0259', 'Sun’s out, doors open. Message me if you want to see a day in the life.'],
      ['r_0298', 'Grow, travel and learn sales from the best. Spots open this season.'],
      ['r_0371', 'Every street is a new opportunity. #SmartHomePros'],
      ['r_0386', 'Golden hour, last door of the day.'],
      ['r_0434', 'Show up every day and the results take care of themselves.'],
      ['r_0489', 'Proud of this team. Want to join us? Message me.']
    ],
    sell: [
      ['s_flyer', 'Your whole home in one app: cameras, locks, lights and the doorbell working together. Message me to see it.'],
      ['s_refer', 'Love your Vivint? Refer 3 friends and get $500. Message me for details.'],
      ['s_upgrade', 'Stuck in a security contract? Vivint can help pay it off when you switch. Ask me how.'],
      ['s_adt', 'How to find your ADT contract in 3 steps.'],
      ['s_buyout', 'Switched to Vivint? Here’s how to get your Buy Out gift card.']
    ]
  };
  /* the Instagram-story posts made for Fast Recruit (each a video and a picture, 9:16), first in Recruiting */
  var FR_STORIES = [['us-annual-salaries', 'The average 25-year-old makes $52,602.'], ['career-comparison', 'Four years of school, $25k of debt. About $90k to start.'],
    ['summer-jobs', 'The average summer job pays $15,764.'], ['hourly-comparison', '800 hours this summer. What are they worth?'], ['rookie-scenarios', 'Pick your pace. See your summer.'],
    ['preseason-projections', 'One preseason sale. 5× the summer.'], ['averages', 'Rookies average $38,000. Managers, $249,685.'], ['six-streams', 'More than a summer job.'],
    ['pay-scales', 'Your summer. Your number.'], ['override-calculator', 'Build a team. Earn on every sale.'], ['three-year-plan', 'Year 3: $183,138.'], ['positions', 'Age 19 to 35: $35k to $521k.']];
  /* Customer videos (Ethan 2026-12-29): every video in Fast Pitch's Video Library, to send to a customer who isn't there in person. The list is
     connect/social/videos.json, written from pitch/index.html by tools/navstamp.py on every build, so a new library video shows up here by
     itself; the files are Fast Pitch's own (no copies). A tile with data-noshare there stays out. The video itself is shared, never a link:
     the customer has no sign-in. */
  var LIBS = [['recruit', 'Recruiting'], ['sell', 'Selling'], ['videos', 'Customer videos']];
  function libName(k) { return (LIBS.filter(function (l) { return l[0] === k; })[0] || LIBS[0])[1]; }
  function custVids() {
    return fetch('connect/social/videos.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (l) {
      return l.map(function (v) { return { k: 'v:' + v.k, u: 'pitch/' + v.src, th: 'pitch/' + v.img, vid: true, cust: true, t: v.t, d: v.d, mb: v.mb, cap: '',
        n: 'Vivint ' + v.t.replace(/[^\wÀ-ÿ &-]+/g, ' ').replace(/ +/g, ' ').trim() + '.mp4' }; }); });
  }
  function socItems(lib, added) {
    var a = added.filter(function (x) { return x.lib === lib && x.files.length; }).map(function (x) {
      var f = x.files[0]; return { id: x.id, k: 'p:' + x.id, u: safeUrl(f.u), th: safeUrl(f.u), vid: /^video\//.test(f.ty), n: f.n || 'Post', cap: x.cap, mine: x.mine, more: x.files.length - 1 }; });
    var st = [];
    if (lib === 'recruit') FR_STORIES.forEach(function (x) { var b = 'connect/social/fr_' + x[0];
      st.push({ k: 'fr:' + x[0] + ':v', u: b + '.mp4', th: b + '-vthumb.jpg', vid: true, story: true, n: 'vivint-' + x[0] + '.mp4', cap: x[1] }, { k: 'fr:' + x[0] + ':p', u: b + '.jpg', th: b + '-thumb.jpg', story: true, n: 'vivint-' + x[0] + '.jpg', cap: x[1] }); });
    return a.concat(st, SOC[lib].map(function (s) { return { k: 's:' + s[0], u: 'connect/social/' + s[0] + '.jpg', th: 'connect/social/' + s[0] + '_t.jpg', n: 'smart-home-pros-' + s[0].slice(2) + '.jpg', cap: s[1] }; }));
  }
  /* the library's layout (admins: hold a post to edit; x hides it, drag to reorder), shared with everyone: { recruit: { hide: [], ord: [] }, sell: ... } */
  function socArrange(l, lay) {
    lay = lay || {}; var hide = lay.hide || [], ord = lay.ord || [];
    l = l.filter(function (x) { return hide.indexOf(x.k) < 0; });
    var fresh = l.filter(function (x) { return ord.indexOf(x.k) < 0; }), placed = l.filter(function (x) { return ord.indexOf(x.k) >= 0; })
      .sort(function (a, b) { return ord.indexOf(a.k) - ord.indexOf(b.k); });
    return fresh.concat(placed);   /* anything new (not placed yet) shows first */
  }
  function socLibs() { return LIBS.filter(function (l) { return D.can(l[0] === 'recruit' ? 'frsoc' : 'fpsoc') && !(l[0] === 'videos' && D.goOff('pitch:videos')); }); }   /* (Selling and Customer videos = Fast Pitch's, Recruiting = Fast Recruit's; no Video Library page = no customer videos) */
  function socialLib(lib) {
    var LS = socLibs(); if (!LS.length) return;
    if (!LS.some(function (l) { return l[0] === lib; })) lib = LS[0][0];
    var added = [], lays = {}, cust = null, editing = false, s = sheet('Shareable content', '<div class="pz-seg soc-tabs" role="tablist" aria-label="Library"' + (LS.length < 2 ? ' hidden' : '') + '>' + LS.map(function (l) {
      return '<button type="button" role="tab" data-lib="' + l[0] + '" aria-selected="' + (l[0] === lib) + '">' + l[1] + '</button>'; }).join('') + '</div>' +
      '<p class="soc-hint"></p><div class="soc-g" role="list"></div>', 'wide soc');
    var g = $('.soc-g', s), admin = lv() >= 2;
    if (admin) { var hd = $('.hd', s), dn = document.createElement('button'); dn.type = 'button'; dn.className = 'soc-done'; dn.textContent = 'Done'; hd.insertBefore(dn, $('.x', hd));
      dn.addEventListener('click', function () { edit(false); }); }
    function paint() {
      var cv = lib === 'videos'; g.classList.toggle('soc-cv', cv);
      $('.soc-hint', s).textContent = cv ? 'Send a video to a customer. No sign-in needed to watch.' : 'Tap a post to share it, save it or copy its caption.';
      if (cv) {   /* (no + tile and no hold-to-edit: the list is Fast Pitch's Video Library) */
        g._l = cust || [];
        g.innerHTML = cust && !cust.length ? '<p class="soc-none">Customer videos need internet.</p>' : g._l.map(function (x, i) { return '<div class="soc-i" role="listitem" tabindex="0" data-si="' + i + '" data-k="' + esc(x.k) + '" aria-label="' + esc(x.t) + '"><span class="soc-im"><img src="' + esc(x.th) + '" alt="" loading="lazy" draggable="false"><span class="soc-pl">' + ic('play') + '</span>' +
          (x.d ? '<span class="soc-more">' + esc(x.d) + '</span>' : '') + '</span><b>' + esc(x.t) + '</b></div>'; }).join('');
        return;
      }
      var l = socArrange(socItems(lib, added), lays[lib]);
      g.innerHTML = (admin ? '<button type="button" class="soc-add" data-sadd="1">' + ic('plus') + '<span>Add to ' + (lib === 'sell' ? 'Selling' : 'Recruiting') + '</span></button>' : '') +
        l.map(function (x, i) { return '<div class="soc-i" role="listitem" tabindex="0" data-si="' + i + '" data-k="' + esc(x.k) + '" aria-label="' + esc(x.cap || x.n) + '" style="--jd:' + (-(i % 5) * .07).toFixed(2) + 's">' +
          (admin ? '<button type="button" class="pz-rm" data-srm="' + i + '" aria-label="Remove from the library">' + ic('x') + '</button>' : '') +
          (x.vid && x.th === x.u ? '<video src="' + esc(x.u) + '#t=0.1" muted playsinline preload="metadata"></video>' : '<img src="' + esc(x.th) + '" alt="" loading="lazy" draggable="false">') + (x.vid ? '<span class="soc-pl">' + ic('play') + '</span>' : '') +
          (x.more > 0 ? '<span class="soc-more">+' + x.more + '</span>' : '') + '</div>'; }).join('');
      g._l = l;
    }
    paint();
    D.social().then(function (l) { added = l; if (s.isConnected && !editing) paint(); }, function () {});
    function vids() { if (cust && cust.length) return; custVids().then(function (l) { cust = l; }, function () { cust = []; }).then(function () { if (s.isConnected && lib === 'videos') paint(); }); }
    if (LS.some(function (l) { return l[0] === 'videos'; })) vids();
    D.socialLayout().then(function (l) { lays = l || {}; if (s.isConnected && !editing) paint(); }, function () {});
    function edit(on) {
      if (editing === on || (on && lib === 'videos')) return; editing = on; s.classList.toggle('soc-ed', on);
      if (on) { try { navigator.vibrate && navigator.vibrate(12); } catch (x) {} }
    }
    function saveLay() {
      var L = lays[lib] || (lays[lib] = { hide: [], ord: [] });
      L.ord = $$('.soc-i', g).map(function (el) { return el.dataset.k; }).filter(function (k) { return (L.hide || []).indexOf(k) < 0; });
      return D.saveSocialLayout(lib, L).then(null, function (er) { toast(D.say(er, 'Couldn’t save the library')); });
    }
    /* admins: hold a post to edit (as on the home screen); x hides it for everyone (Undo in the toast), drag to reorder */
    if (admin) {
      var hold = null, drag = null, sx = 0, sy = 0;
      g.addEventListener('pointerdown', function (e) {
        var it = e.target.closest('.soc-i'); if (!it || e.target.closest('.pz-rm')) return;
        sx = e.clientX; sy = e.clientY;
        if (lib === 'videos') return;
        if (!editing) { hold = setTimeout(function () { hold = null; edit(true); it.__held = true; }, 480); return; }
        drag = { el: it, id: e.pointerId, on: false };
      });
      g.addEventListener('pointermove', function (e) {
        if (hold && Math.hypot(e.clientX - sx, e.clientY - sy) > 8) { clearTimeout(hold); hold = null; }
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.on) { if (Math.hypot(e.clientX - sx, e.clientY - sy) < 8) return; drag.on = true; var r = drag.el.getBoundingClientRect(); drag.nl = r.left; drag.nt = r.top; drag.ox = sx - r.left; drag.oy = sy - r.top;
          drag.el.classList.add('soc-drag'); try { g.setPointerCapture(e.pointerId); } catch (x) {} }
        e.preventDefault();
        var put = function () { drag.el.style.transform = 'translate(' + (e.clientX - drag.ox - drag.nl) + 'px,' + (e.clientY - drag.oy - drag.nt) + 'px) scale(1.06)'; };
        put();
        drag.el.style.visibility = 'hidden';
        var over = document.elementFromPoint(e.clientX, e.clientY); over = over && over.closest('.soc-i');
        drag.el.style.visibility = '';
        if (over && over !== drag.el && over.parentNode === g) {
          var all = $$('.soc-i', g), a = all.indexOf(drag.el), b = all.indexOf(over);
          g.insertBefore(drag.el, a < b ? over.nextSibling : over);
          drag.el.style.transform = ''; var r1 = drag.el.getBoundingClientRect(); drag.nl = r1.left; drag.nt = r1.top; put();
        }
      }, { passive: false });
      var end = function (e) {
        if (hold) { clearTimeout(hold); hold = null; }
        if (!drag || (e && e.pointerId !== drag.id)) return; var d = drag; drag = null;
        if (d.on) { d.el.classList.remove('soc-drag'); d.el.style.transform = ''; d.el.__moved = true; saveLay(); }
      };
      g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
      g.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }
    s.addEventListener('click', function (e) {
      var rm = e.target.closest('[data-srm]'); if (rm) { var el = rm.closest('.soc-i'), k = el.dataset.k, L = lays[lib] || (lays[lib] = { hide: [], ord: [] });
        L.hide = (L.hide || []).concat([k]); el.classList.add('soc-out');
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); saveLay(); }, 220);
        toast('Removed from ' + (lib === 'sell' ? 'Selling' : 'Recruiting'), 'Undo', function () { L.hide = L.hide.filter(function (h) { return h !== k; }); paint(); saveLay(); });
        return; }
      var held = e.target.closest('.soc-i'); if (held && (held.__held || held.__moved)) { held.__held = held.__moved = false; return; }
      if (editing && !e.target.closest('[data-lib],[data-sadd],.soc-done,.x')) { if (!e.target.closest('.soc-i')) edit(false); return; }
      var t = e.target.closest('[data-lib]'); if (t) { edit(false); lib = t.dataset.lib; $$('[data-lib]', s).forEach(function (b) { b.setAttribute('aria-selected', String(b === t)); }); paint(); if (lib === 'videos') vids(); g.scrollTop = 0; D.track('social:' + lib); return; }
      if (e.target.closest('[data-sadd]')) { socAdd(lib, function () { D.social().then(function (l) { added = l; paint(); }); }); return; }
      var i = e.target.closest('[data-si]'); if (i) socView(g._l[+i.dataset.si], lib, function () { D.social().then(function (l) { added = l; paint(); }); });
    });
    D.track('social:' + lib);
    return s;
  }
  window.shpcSocial = function (lib) { if (ME) socialLib(lib); };
  function socView(x, lib, changed) {
    var blob = null, failed = 0, ab = null, bu = '', v = document.createElement('div'); v.className = 'soc-v'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true'); v.setAttribute('aria-label', x.t || 'Post');
    v.innerHTML = '<div class="scrim"></div><div class="soc-vc' + (x.cust ? ' soc-cust' : '') + '"><button type="button" class="x" aria-label="Close">' + ic('x') + '</button>' + (x.t ? '<h3 class="soc-vt">' + esc(x.t) + '</h3>' : '') +
      '<div class="soc-vm">' + (x.cust ? '<video poster="' + esc(x.th) + '" playsinline muted loop></video><i class="soc-bar"></i>' : x.vid ? '<video src="' + esc(x.u) + '"' + (x.th !== x.u ? ' poster="' + esc(x.th) + '"' : '') + ' controls playsinline autoplay muted loop></video>' : '<img src="' + esc(x.u) + '" alt="" draggable="false">') + '</div>' +
      '<div class="soc-vb">' + (x.cap ? '<p class="soc-cap">' + esc(x.cap) + '</p>' : '') +
      '<div class="soc-act"><button type="button" class="pz-go2" data-sa="share">' + ic('send') + '<span>Share</span></button>' +
      '<a class="pz-chip" data-sa="save" href="' + esc(x.u) + '" download="' + esc(x.n) + '">' + ic('down') + '<span>Save</span></a>' +
      (x.cap ? '<button type="button" class="pz-chip" data-sa="copy">' + ic('copy') + '<span>Copy caption</span></button>' : '') +
      (x.id && (x.mine || D.isOwner()) ? '<button type="button" class="pz-chip soc-rm" data-sa="rm">' + ic('trash') + '<span>Delete</span></button>' : '') + '</div></div></div>';
    body.appendChild(v); requestAnimationFrame(function () { v.classList.add('on'); });
    /* the file is fetched now so Share opens straight from the tap (iOS only allows sharing right after a tap) */
    if (x.cust) load(); else fetch(x.u).then(function (r) { return r.blob(); }).then(function (b) { blob = b; }, function () { failed = 1; });
    /* a customer video is downloaded once, for both watching and sending: the Share button counts up while it comes, then opens the share menu */
    function say(t, p) { var b = $('[data-sa="share"]', v); $('span', b).textContent = t; b.classList.toggle('soc-wait', p != null); $('.soc-bar', v).style.transform = 'scaleX(' + (p == null ? 0 : p) + ')'; }
    function load() {
      failed = 0; say('0%', 0); try { ab = new AbortController(); } catch (e) {}
      fetch(x.u, ab ? { signal: ab.signal } : {}).then(function (r) {
        if (!r.ok) throw new Error('video ' + r.status);
        var all = +r.headers.get('content-length') || x.mb * 1e6, got = 0, parts = [], rd = r.body && r.body.getReader && r.body.getReader(); if (!rd) return r.blob();
        return (function next() { return rd.read().then(function (c) { if (c.done) return new Blob(parts); parts.push(c.value); got += c.value.length; var p = Math.min(.99, got / all); say(Math.round(p * 100) + '%', p); return next(); }); })();
      }).then(function (b) {
        if (!v.isConnected) return; blob = new Blob([b], { type: 'video/mp4' }); say('Share'); var vd = $('video', v); vd.src = bu = URL.createObjectURL(blob); vd.controls = true;
        var pl = vd.play(); if (pl) pl.then(null, function () {});
      }).then(null, function () { if (!v.isConnected) return; failed = 1; say('Try again'); });
    }
    var lg = { k: x.k, th: x.th, u: x.u, cap: x.cap || x.t };   /* (what the share log keeps) */
    function close() { if (ab) ab.abort(); if (bu) setTimeout(function () { URL.revokeObjectURL(bu); }, 6e4); v.classList.remove('on'); setTimeout(function () { v.remove(); }, 350); }
    function copy(quiet) { if (!x.cap) return; try { navigator.clipboard.writeText(x.cap).then(function () { if (!quiet) toast('Caption copied'); }, function () {}); } catch (e) {} }
    /* Save: the picture itself. A posted one lives on the server's address, where a plain download link only opens it: iPhone and iPad get the
       share sheet (Save Image), a computer a real download. The link stays as the way out when the picture could not be fetched. */
    function saveIt(e) {
      if (x.cust && !blob) { e.preventDefault(); toast(failed ? 'This video needs internet' : 'Still loading. Try again in a moment'); return; }
      if (blob === null) { if (navigator.onLine !== false && !failed) { e.preventDefault(); toast('Still loading. Try again in a moment'); return; } }
      else {
        var file = new File([blob], x.n, { type: blob.type || 'image/jpeg' }), ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
        e.preventDefault();
        if (ios && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).then(function () { D.socialShare('save', lg, lib); }, function () {}); return; }
        var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = x.n; a.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 6e4);
      }
      try { D.socialShare('save', lg, lib); } catch (er) {}
    }
    v.addEventListener('click', function (e) {
      if (e.target.closest('.x') || e.target.classList.contains('scrim')) return close();
      var a = e.target.closest('[data-sa]'); if (!a) return;
      var k = a.dataset.sa; D.track('social-' + k);
      /* shares, saves and caption copies are logged per post with who did it (Admin dashboard > Social media shares) */
      function logged(act) { try { D.socialShare(act, lg, lib); } catch (er) {} }
      if (k === 'copy') { logged('copy'); return copy(); }
      if (k === 'save') { saveIt(e); return; }
      if (k === 'rm') { a.setAttribute('aria-busy', 'true'); D.socialDel(x.id).then(function () { close(); toast('Deleted'); changed(); }, function (er) { a.removeAttribute('aria-busy'); toast(D.say(er, 'Couldn’t delete it')); }); return; }
      if (k === 'share' && x.cust) {   /* the video itself or nothing: a link into the app would stop at the sign-in */
        if (!blob) { if (failed) load(); return; }
        var cf = new File([blob], x.n, { type: 'video/mp4' });
        if (navigator.canShare && navigator.canShare({ files: [cf] })) navigator.share({ files: [cf] }).then(function () { logged('share'); }, function () {});
        else { saveIt(e); toast('Video saved. Attach it to your message'); }
        return;
      }
      if (k === 'share') {
        var file = blob ? new File([blob], x.n, { type: blob.type || 'image/jpeg' }) : null;
        if (!file && blob === null && x.vid) { toast('Still loading the video. Try again in a moment'); return; }
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
          copy(true);   /* most apps drop the text when a photo is shared: the caption is on the clipboard to paste */
          navigator.share({ files: [file] }).then(function () { logged('share'); if (x.cap) toast('Caption copied. Paste it in your post'); }, function () {});
        } else if (navigator.share) navigator.share({ title: 'Smart Home Pros', text: x.cap || '', url: new URL(x.u, location.href).href }).then(function () { logged('share'); }, function () {});
        else { copy(true); toast('Saved. Caption copied'); var l = $('[data-sa="save"]', v); if (l) l.click(); }
      }
    });
  }
  function socAdd(lib, done) {
    if (lv() < 2) return;
    var picked = [];
    var s = sheet('Add to ' + (lib === 'sell' ? 'Selling' : 'Recruiting'), '<form class="pz-nf" novalidate>' +
      '<div class="pz-fl"><span>Photo or video</span><div class="pz-drop"><div class="pz-fs"></div><div class="pz-fb">' +
        '<button type="button" class="pz-chip" data-add="ph">' + ic('img') + '<span>Choose</span></button></div></div>' +
        '<input type="file" accept="image/*,video/*" multiple hidden data-in="ph"></div>' +
      '<label class="pz-fl"><span>Caption</span><textarea name="cap" rows="4" maxlength="2000" placeholder="What should reps post with it?"></textarea></label>' +
      '<p class="pz-err" role="alert"></p><button type="submit" class="pz-go2">Add to library</button></form>', 'sm nann');
    var f = $('form', s), fs = $('.pz-fs', s), er = $('.pz-err', s), go = $('.pz-go2', s);
    function paintFiles() {
      fs.innerHTML = picked.map(function (x, i) { return '<span class="pz-fi">' + (x.th ? '<img src="' + x.th + '" alt="">' : ic('play')) + '<span>' + esc(x.f.name || 'File') + '</span><button type="button" data-rm="' + i + '" aria-label="Remove ' + esc(x.f.name || 'file') + '">' + ic('x') + '</button></span>'; }).join('');
      fs.style.display = picked.length ? '' : 'none';
    }
    paintFiles();
    function fail(m) { er.textContent = m; er.classList.add('on'); go.removeAttribute('aria-busy'); go.textContent = 'Add to library'; }
    $('input[type=file]', s).addEventListener('change', function () {
      var inp = this; [].forEach.call(inp.files || [], function (x) {
        if (!/^(image|video)\//.test(x.type)) { fail(x.name + ' isn’t a photo or video'); return; }
        if (x.size > 25 * 1048576) { fail(x.name + ' is over 25 MB'); return; }
        if (picked.length >= 10) { fail('Up to 10 at a time'); return; }
        picked.push({ f: x, th: /^image\//.test(x.type) ? URL.createObjectURL(x) : '' }); });
      inp.value = ''; paintFiles(); });
    s.addEventListener('click', function (e) {
      var a = e.target.closest('[data-add]'); if (a) { $('[data-in="ph"]', s).click(); return; }
      var r = e.target.closest('[data-rm]'); if (r) { var x = picked.splice(+r.dataset.rm, 1)[0]; if (x && x.th) URL.revokeObjectURL(x.th); paintFiles(); }
    });
    s.addEventListener('input', function () { er.classList.remove('on'); });
    f.addEventListener('submit', function (e) {
      e.preventDefault(); if (go.getAttribute('aria-busy')) return;
      if (!picked.length) { fail('Choose a photo or video'); return; }
      go.setAttribute('aria-busy', 'true'); go.textContent = 'Uploading…';
      var cap = f.elements.cap.value.trim();
      Promise.all(picked.map(function (x) { return shrink(x.f); })).then(function (fl) {
        if (!(D.server() && !D.art) && fl.reduce(function (n, x) { return n + x.size; }, 0) > 3 * 1048576) throw new Error('On this device, uploads can total 3 MB. Pick fewer or smaller files.');
        /* each photo or video is its own post with the same caption */
        return fl.reduce(function (p, x) { return p.then(function () { return D.socialPost({ lib: lib, cap: cap, files: [x] }); }); }, Promise.resolve());
      }).then(function () { picked.forEach(function (x) { if (x.th) URL.revokeObjectURL(x.th); }); closeSheet(s); toast('Added to ' + (lib === 'sell' ? 'Selling' : 'Recruiting')); done(); },
        function (x) { if (s.isConnected) fail(D.say(x, 'Couldn’t add it')); });
    });
  }

  /* ---------- What's New: its own pill in Notifications (index.html .annx .wnp), data in connect/whatsnew.js, newest first;
     a tap goes straight to the place; each day is its own card, dated on its first row only. Settings keeps one row that opens it. New entries count on the bell (with new announcements)
     and on the pill until the pill is opened. ---------- */
  /* once a day: an entry shows from 7 AM the morning after its date (d), with that morning's push, so the bell's count changes at most
     once a day (Ethan, 2026-12-12). The same rule is in supabase.sql shp_wn_digest. */
  function wnDay() { var n = new Date(); n.setHours(n.getHours() - 7); return n.getFullYear() + '-' + ('0' + (n.getMonth() + 1)).slice(-2) + '-' + ('0' + n.getDate()).slice(-2); }   /* (before 7 AM still counts as yesterday) */
  function wnList(all) { var l = window.SHP_WN || [], t = wnDay(); return l.filter(function (w) { return w.d < t && (!w.lv || lv() >= w.lv) && (!w.div || lv() >= 2 || (ME && ME.team) === w.div) && !(w.f && !D.can(w.f)) && !D.goOff(w.go) && (all || !WNH[wnKey(w)]); }); }   /* f: a switch the entry is about (Admin > Permissions). div: only that division (admins and up see all). all: deleted ones too */
  function wnKey(w) { return w ? w.d + ' ' + w.t : ''; }
  /* entries an admin deleted for everyone (supabase.sql wn_hidden): this device keeps the last list it got (shpd_wnhid), so they stay
     gone offline; fetched again when What's new opens and when the app comes back */
  var WNH = {}; (function () { try { (JSON.parse(ls('shpd_wnhid') || '[]') || []).forEach(function (k) { WNH[k] = 1; }); } catch (e) {} })();
  var wnHidAt = 0;
  function wnHidLoad(now) {
    if (!D.wnHidden || (!now && Date.now() - wnHidAt < 20e3)) return; wnHidAt = Date.now();
    D.wnHidden().then(function (l) { if (!l) { wnHidAt = 0; return; } var o = {}; l.forEach(function (k) { o[k] = 1; });
      var a = Object.keys(o).sort().join('\n'), b = Object.keys(WNH).sort().join('\n'); if (a === b) return;
      WNH = o; ls('shpd_wnhid', JSON.stringify(Object.keys(o))); if (!wnBusy()) { paintWn(); wnCount(); } });
  }
  function wnBusy() { var b = $('.annx .wnp'); return !!(b && b.querySelector('.wnsw.open, .wnsw.mv, .wnsw.gone')); }   /* (never repaint under a finger or an open Delete) */
  function wnDate(d) { var p = d.split('-'); return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+p[1] - 1] + ' ' + (+p[2]); }
  /* how many entries are newer than the last one seen (an entry since removed: stop at its date) */
  function wnNew() { var l = wnList(true), s = ls('shpc_wnseen'); if (!s || !l[0]) return 0; var sd = s.slice(0, 10), n = 0;
    for (var i = 0; i < l.length; i++) { if (wnKey(l[i]) === s || l[i].d < sd) break; if (!WNH[wnKey(l[i])]) n++; } return n; }   /* (deleted ones still mark the place, so the last one read can be deleted) */
  function paintWn() {
    var box = $('.annx .wnp'); if (!box) return;
    var l = wnList(), k = wnNew();
    /* one card per day, the date on its first row only */
    /* admins and owners: each row sits in a .wnsw that swipes left to Delete (wnSwipe); everyone else gets plain rows */
    var adm = D.wnCanHide && D.wnCanHide(); box.classList.toggle('wnadm', !!adm);
    box.innerHTML = l.map(function (w, i) { var first = !i || l[i - 1].d !== w.d;
      /* (an entry that leads nowhere is plain text: no arrow, not a button) */
      var r = '<' + (w.go ? 'button type="button" class="wnr"' : 'div class="wnr flat"') + ' data-wn="' + i + '"><span class="wnd">' + (first ? wnDate(w.d) : '') + '</span><span class="ot"><b>' + esc(w.t) + (i < k ? '<i class="wnn">New</i>' : '') + '</b><small>' + esc(w.s) + '</small></span>' + (w.go ? ic('chev') + '</button>' : '</div>');
      if (adm) r = '<div class="wnsw" data-k="' + esc(wnKey(w)) + '"><button type="button" class="wnx" tabindex="-1" aria-label="Delete for everyone"><span>Delete</span></button>' + r + '</div>';
      return (first ? (i ? '</div>' : '') + '<div class="grp wng">' : '') + r; }).join('') + (l.length ? '</div>' : '');
    box._l = l;
  }
  function wnCount() { if (window.__annUnread) __annUnread(); }
  function wnSeen() { var l = wnList(); if (l[0]) { var k = wnKey(l[0]); if (ls('shpc_wnseen') !== k) { ls('shpc_wnseen', k); if (window.SHPPrefs) SHPPrefs.set('wn_seen', k); } } wnCount(); }
  /* what's read follows you to every device and through updates: the account keeps the newest entry you've seen (user_prefs 'wn_seen');
     this device's copy and the account's are merged (the later entry wins) when the Dashboard opens and when the app comes back */
  function wnPos(k) { var l = wnList(); for (var i = 0; i < l.length; i++) if (wnKey(l[i]) === k) return i; return -1; }
  function wnLater(a, b) { if (!a || !b) return a || b; var i = wnPos(a), j = wnPos(b); if (i >= 0 && j >= 0) return i <= j ? a : b; return a.slice(0, 10) >= b.slice(0, 10) ? a : b; }
  var wnSyncAt = 0;
  function wnSync() {
    var first = function () { if (ls('shpc_wnseen') === null && wnList()[0]) { ls('shpc_wnseen', wnKey(wnList()[0])); paintWn(); wnCount(); } };   /* (no account copy at all: a new person starts with nothing new) */
    if (!window.SHPPrefs || Date.now() - wnSyncAt < 20e3) { if (!window.SHPPrefs) first(); return; } wnSyncAt = Date.now();
    SHPPrefs.get('wn_seen').then(function (v) {
      var mine = ls('shpc_wnseen'), acc = typeof v === 'string' ? v : null, w = wnLater(mine, acc);
      if (!w) { first(); w = ls('shpc_wnseen'); }
      else if (w !== mine) { ls('shpc_wnseen', w); paintWn(); wnCount(); }
      if (w && w !== acc) SHPPrefs.set('wn_seen', w);
    }, function () { wnSyncAt = 0; first(); });
  }
  var wnShown = '';
  document.addEventListener('visibilitychange', function () { if (document.hidden || !window.__wnNew) return; wnSync(); wnHidLoad();
    var d = wnDay(); if (wnShown && d !== wnShown) { paintWn(); wnCount(); } wnShown = d; });   /* (back after 7 AM: the new day's entries show) */
  function wnSetup() {
    var box = $('.annx .wnp'), st = $('#stWn'); if (!box) return;
    /* first time on this device: nothing is "new" yet. (shpc_wnnew drove the old dot on the gear: gone) */
    wnSync();   /* (first time on this device: the account's copy, else nothing is "new" yet) */
    ls('shpc_wnnew', null); document.documentElement.classList.remove('shp-wnnew');
    window.__wnNew = wnNew;
    var act = $('.annx .seg [data-t="act"]'); if (act && lv() >= 2) act.hidden = false;   /* Activity: admins and up (inside the apps too) */
    paintWn(); wnCount(); wnHidLoad(true);
    if (box._wired) return; box._wired = 1;
    box.addEventListener('click', function (e) {
      if (box._drag) { e.preventDefault(); return; }   /* (a swipe is not a tap) */
      var x = e.target.closest('.wnx'); if (x) { wnDel(x.parentNode); return; }
      var o = box.querySelector('.wnsw.open'); if (o) { wnSnap(o, 0); return; }   /* (a tap with a Delete showing just closes it, like Mail) */
      var r = e.target.closest('[data-wn]'); if (!r) return; var w = box._l[+r.dataset.wn]; if (!w || !w.go) return; D.track('wn'); wnGo(w.go); });
    wnSwipe(box);
    /* opening the pill counts as seen; its New tags stay until you leave it */
    var ax = $('.annx'), on = false;
    ax.addEventListener('axtab', function (e) { if (e.detail === 'wn') { on = true; wnSeen(); wnHidLoad(); } else if (on) { on = false; paintWn(); } });
    new MutationObserver(function () { if (!ax.classList.contains('on') && on) { on = false; paintWn(); } }).observe(ax, { attributes: true, attributeFilter: ['class'] });
    if (st) {
      st.innerHTML = '<button type="button" class="wnr" data-wnopen><span class="ot"><b>What’s new</b><small>Every new feature, in Notifications</small></span>' + ic('chev') + '</button>' + wnPushRow();
      st.addEventListener('click', function (e) {
        var sw = e.target.closest('[data-wnpush]'); if (sw) { var on = sw.getAttribute('aria-checked') !== 'true'; ls('shpc_wnpush', on ? null : '0'); sw.setAttribute('aria-checked', String(on)); D.track('wnpush:' + (on ? 'on' : 'off')); return; }
        if (!e.target.closest('[data-wnopen]')) return; if (window.shpcNotif) shpcNotif('wn'); closeSettings(); });   /* (open first: inside an app the frame closes once nothing is open) */
      addEventListener('storage', function (e) { if (e.key === 'shpc_wnpush') { var b = st.querySelector('[data-wnpush]'); if (b) b.setAttribute('aria-checked', String(ls('shpc_wnpush') !== '0')); } });   /* (the account's copy arriving) */
    }
  }
  /* admins and owners: swipe a What's new row left to delete it for everyone, like Mail. The row follows the finger and a red Delete
     grows in the space it leaves (side by side, never on top of each other); let go past a short pull and Delete stays open (tap it),
     pull past half the row and it goes at once. Deleting is a hide (wn_hidden), with Undo in a toast. The panel's own sideways swipe
     (index.html, next pill) leaves these rows alone. */
  var WNO = 88;   /* (how far an open row stays pulled: the Delete button's width) */
  function wnPos2(sw, x, t) { var r = sw.querySelector('.wnr'), d = sw.querySelector('.wnx'); x = Math.min(0, x);
    r.style.transition = d.style.transition = t ? 'transform .3s var(--ease, ease), width .3s var(--ease, ease)' : 'none';
    r.style.transform = x ? 'translateX(' + x + 'px)' : ''; d.style.width = -x + 'px'; sw._x = x; }
  function wnSnap(sw, x) { wnPos2(sw, x, true); sw.classList.toggle('open', !!x); }
  function wnSwipe(box) {
    var g = null;
    box.addEventListener('pointerdown', function (e) {
      var sw = e.target.closest('.wnsw'); if (!sw || e.target.closest('.wnx') || (e.pointerType === 'mouse' && e.button)) return;
      box.querySelectorAll('.wnsw.open').forEach(function (o) { if (o !== sw) wnSnap(o, 0); });
      g = { sw: sw, x: e.clientX, y: e.clientY, id: e.pointerId, x0: sw._x || 0, lock: 0, dx: 0 };
    });
    box.addEventListener('pointermove', function (e) {
      if (!g || e.pointerId !== g.id) return; var dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.lock) { if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        g.lock = Math.abs(dx) > Math.abs(dy) * 1.3 && (dx < 0 || g.x0) ? 1 : -1;
        if (g.lock > 0) { g.sw.classList.add('mv'); try { box.setPointerCapture(g.id); } catch (er) {} } }
      if (g.lock < 0) return; g.dx = dx;
      var w = g.sw.offsetWidth, x = g.x0 + dx; if (x > 0) x = x * .2;   /* (a little give past closed) */
      wnPos2(g.sw, Math.max(-w, x), false);
    });
    var end = function (e) {
      if (!g || e.pointerId !== g.id) return; var s = g; g = null; if (s.lock <= 0) return;
      s.sw.classList.remove('mv'); box._drag = 1; setTimeout(function () { box._drag = 0; }, 0);
      var w = s.sw.offsetWidth, x = s.sw._x || 0;
      if (e.type !== 'pointercancel' && x < -w * .5) wnDel(s.sw);
      else wnSnap(s.sw, x < -44 && e.type !== 'pointercancel' ? -WNO : 0);
    };
    box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  }
  function wnDel(sw) {
    var k = sw.dataset.k; if (!k || sw.classList.contains('gone')) return;
    sw.classList.add('gone'); wnPos2(sw, -sw.offsetWidth, true);
    sw.style.height = sw.offsetHeight + 'px'; void sw.offsetHeight;
    setTimeout(function () { sw.style.transition = 'height .25s var(--ease, ease)'; sw.style.height = '0px'; }, 220);
    var done = function () { WNH[k] = 1; ls('shpd_wnhid', JSON.stringify(Object.keys(WNH))); paintWn(); wnCount(); };
    setTimeout(done, 480);
    D.track('wndel');
    D.wnHide(k).then(function () {
      toast('Deleted for everyone', 'Undo', function () {
        delete WNH[k]; ls('shpd_wnhid', JSON.stringify(Object.keys(WNH))); paintWn(); wnCount();
        D.wnUnhide(k).then(null, function () { WNH[k] = 1; ls('shpd_wnhid', JSON.stringify(Object.keys(WNH))); paintWn(); wnCount(); toast('Couldn’t undo. Try again.'); });
      });
    }, function () { setTimeout(function () { delete WNH[k]; ls('shpd_wnhid', JSON.stringify(Object.keys(WNH))); paintWn(); wnCount(); toast('Couldn’t delete. Try again.'); }, 500); });
  }
  /* the 7 AM push: one lock-screen summary each morning when there are What's new entries this person hasn't seen (sent by
     supabase/functions/shp-push, scheduled in supabase.sql). On unless turned off here (shpc_wnpush '0', follows the account);
     it reaches the devices where Push notifications are on (Settings > Forum notifications, connect/push.js). */
  function wnPushRow() {
    return '<button type="button" class="dlrow dlauto fm-sw" role="switch" aria-checked="' + (ls('shpc_wnpush') !== '0') + '" data-wnpush><span class="ot"><b>Morning summary</b><span class="st">A notification at 7 AM when there’s something new</span></span><span class="tg" aria-hidden="true"></span></button>';
  }
  /* Settings > Feedback (Ethan 2026-12-18): the push when someone sends the Feedback form or leaves a page comment. Shown only to
     admins and owners with Admin > Permissions "Feedback push" on (owners only to start); on unless turned off here (shpc_fbpush '0',
     follows the account). It reaches the devices where Push notifications are on (Settings > Forum notifications, connect/push.js).
     Sent by supabase/functions/shp-push from supabase/feedback-push.sql. Painted on every Settings open, so a switch change shows. */
  function fbpPaint() {
    var w = $('#stFbW'), box = $('#stFbp'); if (!w || !box) return;
    var ok = !!ME && lv() >= 2 && D.can('fbpush'); w.hidden = !ok; if (!ok) { box.innerHTML = ''; return; }
    box.innerHTML = '<button type="button" class="dlrow dlauto fm-sw" role="switch" aria-checked="' + (ls('shpc_fbpush') !== '0') + '" data-fbpush><span class="ot"><b>Push when someone leaves feedback</b><span class="st">Ideas, problems and page comments, on your lock screen</span></span><span class="tg" aria-hidden="true"></span></button>';
    if (box._wired) return; box._wired = 1;
    box.addEventListener('click', function (e) { var b = e.target.closest('[data-fbpush]'); if (!b) return; var on = b.getAttribute('aria-checked') !== 'true';
      ls('shpc_fbpush', on ? null : '0'); b.setAttribute('aria-checked', String(on)); D.track('fbpush:' + (on ? 'on' : 'off')); });
    addEventListener('storage', function (e) { if (e.key === 'shpc_fbpush') { var b = box.querySelector('[data-fbpush]'); if (b) b.setAttribute('aria-checked', String(ls('shpc_fbpush') !== '0')); } });   /* (the account's copy arriving) */
  }
  window.__fbpPaint = fbpPaint;
  function closeSettings() { var x = $('.sheet.on .x'); if (x) x.click(); }
  /* go: 'pitch:<page>[/<tab>]' | 'recruit:<section>' | 'shp:<place>' (see connect/whatsnew.js) */
  function wnGo(g) {
    var m = /^(pitch|recruit|shp):([\w\/-]*)$/.exec(g || ''); if (!m) return;
    var post = function (u) { try { parent.postMessage({ shp: 'embed-go', u: u, app: m[1] }, location.origin); } catch (e) {} };
    if (m[1] !== 'shp') { var u = m[1] === 'pitch' ? 'pitch/index.html#go=' + m[2] : 'recruit/index.html#' + m[2]; if (EMB) post(u); else location.href = u; return; }
    var p = m[2], inPlace = { social: 1, custvids: 1, account: 1, admin: 1, insights: 1, map: 1, newann: 1, settings: 1, cal: 1, calls: 1, forum: 1, doors: 1 };   /* (the Tools open right over the app too) */
    if (p === 'ann' || p === 'wn') { if (window.shpcNotif) shpcNotif(p); return; }   /* (already in Notifications: just the pill. wn: the What's new pill, from the morning push) */
    if (p === 'cm') {   /* Notifications > Feedback, from the owner's feedback push: its pill shows once nav/comments.js has loaded (a few seconds on a cold start) */
      var t0 = Date.now(), tryCm = function () { var b = $('.annx .seg [data-t="cm"]'); if ((!b || b.hidden) && Date.now() - t0 < 8000) return setTimeout(tryCm, 250); if (window.shpcNotif) shpcNotif(b && !b.hidden ? 'cm' : 'ann'); };
      tryCm(); return; }
    if (EMB && !inPlace[p]) { post('index.html?pick#shp=' + p); return; }
    var axx = $('.annx.on .x');
    if (EMB) { shpGo(p); if (axx) axx.click(); return; }   /* inside an app: open it first, or the frame closes once nothing is open */
    if (axx) axx.click();
    closeSettings(); setTimeout(function () { shpGo(p); }, 380);
  }
  window.shpcGo = function (g) { wnGo(g); };
  /* every way into a Tool asks this first: off for this person (Admin > People > Tools) -> a short note and nothing opens */
  window.shpcToolOff = function (k) { if (!ME || D.toolOn(k)) return false; toast(D.TOOLS[k] + ' is off for you. Ask your manager.'); return true; };
  function shpGo(p) {
    if (p === 'social') return socialLib('recruit');
    if (p === 'custvids') return socialLib('videos');
    if (p === 'account') return accountPage();
    if (p === 'admin') return lv() >= 1 && adminPage();
    if (p === 'insights') { if (lv() < 1) return; ls('shpc_atab', 'ins'); return adminPage(); }
    if (p === 'reports') { if (lv() < 1) return; ls('shpc_atab', 'rep'); return adminPage(); }
    if (p === 'map') { if (lv() < 1) return; ls('shpc_atab', 'map'); return adminPage(); }
    if (p === 'feedback') return lv() >= 2 ? feedbackPage() : feedbackSheet();
    if (p === 'sendfb') return feedbackSheet();
    if (p === 'newann') return newAnn();
    if (p === 'settings') return window.shpcSettings && window.shpcSettings();
    if (p === 'ann') { var b = $('.brand .annb'); if (b) b.click(); return; }
    if (p === 'search') { if (window.shpcSearch) shpcSearch.open(); return; }
    if (window.shpcPage && shpcPage.has(p)) return shpcPage.open(p);   // the full pages (index.html): cal, calls, doors, videos
    var sec = $('.more .sec[data-k="' + p + '"]'); if (sec) { var mo = $('.more'); if (mo) mo.classList.add('open'); sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  }

  /* ---------- start ---------- */
  /* inside an app (?embed, nav/shpnav.js embOpen): open what the app asks for, say when it's all closed */
  var EMB = /[?&]embed=/.test(location.search);
  function embed() {
    var seen = false, idle = 0, post = function (m) { try { parent.postMessage(m, location.origin); } catch (e) {} };
    var anyOn = function () { return !!$('.gmenu.on, .pz-sh.on, .sheet.on, .drawer.on, .soc-v, .wov.on, .mc.on, .fm.on, .evp.on, .annx.on, .story.on'); };
    function open(k, gy, t) {
      if (gy) window.shpcEmbGy = gy;
      if (k === 'account') { if (!$('.pz-sh.on.acct')) { if ($('.gmenu.on')) window.shpcGear(); accountPage(); } }
      else if (k === 'settings') { if (!$('.gmenu.on')) window.shpcGear(); }
      else if (k === 'appset') { if ($('.gmenu.on')) window.shpcGear(); if (!document.querySelector('.sheet.on') && window.shpcSettings) window.shpcSettings(); }   /* the side bar's download ring while it downloads */
      else if (k === 'feedback') { if (!$('.pz-sh.on.fbs')) { if ($('.gmenu.on')) window.shpcGear(); feedbackSheet(); } }
      else if (k === 'social') { if (!$('.pz-sh.on.soc')) { if ($('.gmenu.on')) window.shpcGear(); socialLib(t); } }
      else if (k === 'cal' || k === 'calls') {   /* the nav bar's Calendar and Contacts: Tools, a card over the app; a tap outside closes it */
        if ($('.gmenu.on')) window.shpcGear();
        var tries = 0, go = function () { if (window.shpcPage && (k !== 'calls' || window.shpcContacts)) shpcPage.open(k); else if (++tries < 40) setTimeout(go, 75); }; go(); }
      else if (k === 'forum') {   /* the nav bar's Forum: a Tool card over the app */
        if ($('.gmenu.on')) window.shpcGear();
        var tf = 0, gf = function () { if (window.shpcForum) shpcForum.open(); else if (++tf < 40) setTimeout(gf, 75); }; gf(); }
      else if (k === 'doors') {   /* the nav bar's Door tracker: the tracker card over the app; a tap outside closes it */
        if ($('.gmenu.on')) window.shpcGear();
        var td = 0, gd = function () { if (window.shpcDoors) { if (!$('.wov.on')) shpcDoors.open(); } else if (++td < 40) setTimeout(gd, 75); }; gd(); }
      else if (k === 'ann') {   /* the nav bar's bell: every announcement (tap one to open it) */
        if ($('.gmenu.on')) window.shpcGear();
        var tr = 0, ga = function () { if (window.shpcAnn) { if (!$('.annx.on')) shpcAnn(); } else if (++tr < 40) setTimeout(ga, 75); }; ga(); }
      seen = false; idle = 0;
    }
    function hideAll() {
      if ($('.gmenu.on')) window.shpcGear();
      [].forEach.call(document.querySelectorAll('.pz-sh.on .x, .sheet.on .x, .sheet.on [data-close], .drawer.on .x, .evp.on .scrim, .story.on .x, .annx.on .x'), function (x) { x.click(); });
      try { if (window.shpcWidget) shpcWidget.close(true); if (window.shpcContacts) shpcContacts.close(); if (window.shpcForum) shpcForum.close(); } catch (e) {}
    }
    setInterval(function () {
      if (anyOn()) { seen = true; idle = 0; return; }
      if (seen && ++idle >= 2) { seen = false; post({ shp: 'embed-close' }); }
    }, 150);
    addEventListener('message', function (e) {
      if (e.origin !== location.origin || !e.data) return;
      if (e.data.shp === 'embed-open') open(e.data.k, e.data.gy, e.data.t); else if (e.data.shp === 'embed-hide') { hideAll(); seen = false; }
    });
    var q = /[?&]embed=(\w+)/.exec(location.search), g = /[?&]gy=(\d+)/.exec(location.search), tq = /[?&]t=(\w+)/.exec(location.search);
    post({ shp: 'embed-ready' });
    if (q && q[1] !== 'idle') setTimeout(function () { open(q[1], g && +g[1], tq && tq[1]); }, 60);
  }
  /* ---------- calendar: admins and up add events (everyone or chosen divisions) and remove any event ---------- */
  function calLoad() { return D.calendar().then(function (d) { if (window.shpcCalData) shpcCalData(d); }, function () {}); }
  function calSetup() {
    /* shp-caled: may add events (D.calAll: admins and up, and whoever has Manage the whole calendar; a leader for their organization, once someone reports to them). shp-calall: may edit any */
    var de = document.documentElement; de.classList.toggle('shp-caled', D.calAll()); de.classList.toggle('shp-calall', D.calAll());
    if (lv() === 1 && !D.calAll()) D.orgReady().then(function () { de.classList.toggle('shp-caled', D.canTeamCal()); });
    calLoad();
    window.shpcCalAdd = function (day, ev) { D.orgReady().then(function () { calAdd(day, ev); }); };   /* (first: who is under me, for "My organization") */
    window.shpcCalRemove = function (o) {
      D.calRemove(o).then(function () { calLoad(); toast('Deleted · in Recently deleted', 'Undo', function () { (o.id == null ? D.calRestore(o.key) : D.trash('cal', o.id, false)).then(calLoad); }); },
        function (er) { toast(D.say(er, 'Couldn’t delete it')); });
    };
  }
  /* Calendar > Recently deleted (the bin button beside +): events removed in the last 30 days, newest first, with Restore.
     Added events come back from deleted_at; a removed announcement date ('b:<date>:<title>' hides row) by deleting that row */
  window.shpcCalTrash = function () {
    var MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var day = function (v) { var a = String(v || '').split('-'); return a.length === 3 ? MO[+a[1] - 1] + ' ' + +a[2] : ''; };
    var left = function (at) { var n = Math.max(1, D.trashLeft(at)); return n === 1 ? '1 day left' : n + ' days left'; };
    var s = sheet('Recently deleted', '<p class="pz-note" style="margin-top:0">Deleted events stay here for 30 days, then they\u2019re gone for good.</p><div class="pz-trl"><div class="pz-load"></div></div>', 'sm pz-tr');
    var box = $('.pz-trl', s), items = [];
    function paint() {
      box.innerHTML = items.length ? items.map(function (x, i) { return '<div class="pz-tri"><span class="pz-tric" aria-hidden="true">' + ic('cal') + '</span><span class="pz-trt"><b>' + esc(x.t) + '</b><small>' + esc([x.w, left(x.at)].filter(Boolean).join(' \u00b7 ')) + '</small></span>' +
        '<button type="button" class="pz-trr" data-i="' + i + '" aria-label="' + esc('Restore ' + x.t) + '">' + ic('undo') + '<span>Restore</span></button></div>'; }).join('')
        : '<div class="pz-empty big">' + ic('check') + '<span>Nothing deleted in the last 30 days</span></div>';
    }
    function fill() { return D.calendar().then(function (d) { if (window.shpcCalData) shpcCalData(d);
      items = (d.trash || []).map(function (e) { return { id: e.id, t: e.t || 'Event', w: day(e.s) + (e.e && e.e !== e.s ? ' \u2013 ' + day(e.e) : ''), at: e.at }; })
        .concat((d.gone || []).filter(function (g) { return /^b:/.test(g.key); }).map(function (g) { var m = /^b:([0-9-]+):(.*)$/.exec(g.key) || []; return { key: g.key, t: m[2] || 'Event', w: day(m[1]), at: g.at }; }))
        .sort(function (a, b) { return b.at - a.at; }); paint(); }, function (x) { box.innerHTML = '<div class="pz-empty big">' + ic('x') + '<span>' + esc(D.say(x, 'Couldn’t load')) + '</span></div>'; }); }
    box.addEventListener('click', function (e) { var b = e.target.closest('.pz-trr'); if (!b || b.disabled) return; var x = items[+b.dataset.i]; if (!x) return;
      b.disabled = true; $('span', b).textContent = 'Restoring\u2026';
      (x.key ? D.calRestore(x.key) : D.trash('cal', x.id, false)).then(function () { toast('Restored to the calendar'); return fill(); },
        function (er) { b.disabled = false; $('span', b).textContent = 'Restore'; toast(D.say(er, 'Couldn’t restore it')); }); });
    fill();
  };
  function calAdd(day, ev) {   // ev: an event to edit (changed in place; a built-in one: a copy takes its place)
    if (!D.calAll() && !D.canTeamCal() && !(ev && ev.ed)) return;
    /* leaders add for their organization only; admins and up also get "My organization" when people report to them */
    var only = !D.calAll(), orgB = !only && D.canTeamCal() ? '<button type="button" aria-pressed="false" data-dv="org">My organization</button>' : '';
    var kinds = window.shpcCalKinds ? shpcCalKinds(ev && ev.k === 'post') : [['event', 'Events']];   /* (Posts only on an announcement's own date, so an edit keeps it one) */
    /* an event shared with another leader's organization stays with it unless someone picks other people here */
    var keep = !!(ev && ev.id != null && ((ev.org && ev.org !== ME.id) || (only && ev.org !== ME.id)));
    if (keep && !only) orgB = '<button type="button" aria-pressed="false" data-dv="keep">' + esc(ev.aud || 'Their organization') + '</button>' + orgB;
    var s = sheet(ev ? 'Edit event' : 'Add to the calendar', '<form class="pz-nf pz-cal" novalidate>' +
      '<label class="pz-fl"><span>Title</span><input name="t" maxlength="120" autocomplete="off" placeholder="What\u2019s happening?"></label>' +
      '<div class="pz-lb">Kind</div><div class="pz-ck" role="radiogroup" aria-label="Kind">' + kinds.map(function (k) { return '<button type="button" role="radio" aria-checked="' + (k[0] === 'event') + '" data-ck="' + k[0] + '" style="--c:' + (k[2] || '170,140,255') + '"><i></i>' + esc(k[1]) + '</button>'; }).join('') + '</div>' +
      '<div class="pz-cd"><label class="pz-fl"><span>Starts</span><input type="date" name="s" value="' + esc(day || '') + '"></label><label class="pz-fl"><span>Ends <em>(optional)</em></span><input type="date" name="e"></label></div>' +
      '<div class="pz-cd"><label class="pz-fl"><span>Time <em>(optional)</em></span><input type="time" name="tm" step="300"></label><label class="pz-fl"><span>Until <em>(optional)</em></span><input type="time" name="te" step="300"></label></div>' +
      (only ? '<p class="pz-note pz-cdo">' + (keep ? 'Shared with ' + esc(ev.aud || 'the same people') + '.' : 'Shared with your organization: everyone under you.') + '</p>' :
      '<div class="pz-lb">Share with</div><div class="pz-ck pz-cdv" aria-label="Share with"><button type="button" aria-pressed="true" data-dv="">Everyone</button>' + orgB + D.TEAMS.map(function (t) { return '<button type="button" aria-pressed="false" data-dv="' + t.id + '">' + esc(t.n) + '</button>'; }).join('') + '</div>') +
      '<p class="pz-err" role="alert"></p><button type="submit" class="pz-go2">' + (ev ? 'Save changes' : 'Add to calendar') + '</button></form>', 'sm nann');
    var f = $('form', s), er = $('.pz-err', s), go = $('.pz-go2', s);
    function fail(m) { er.textContent = m; er.classList.add('on'); go.removeAttribute('aria-busy'); go.textContent = ev ? 'Save changes' : 'Add to calendar'; }
    if (ev) { f.t.value = ev.t || ''; f.s.value = ev.s || ''; if (ev.e && ev.e !== ev.s) f.e.value = ev.e; f.tm.value = ev.tm || ''; f.te.value = ev.te || '';
      if ($('[data-ck="' + ev.k + '"]', s)) $$('[data-ck]', s).forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.ck === ev.k)); });
      var on = keep ? 'keep' : ev.org ? 'org' : ''; if (on && $('[data-dv="' + on + '"]', s)) $$('[data-dv]', s).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.dv === on)); });
      else if (ev.divs && ev.divs.length) { $$('[data-dv]', s).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.dv ? ev.divs.indexOf(b.dataset.dv) >= 0 : false)); }); } }
    s.addEventListener('click', function (e) {
      var k = e.target.closest('[data-ck]'); if (k) { $$('[data-ck]', s).forEach(function (b) { b.setAttribute('aria-checked', String(b === k)); }); return; }
      var d = e.target.closest('[data-dv]'); if (d) {
        /* Everyone and My organization stand alone; divisions can be picked together */
        if (!d.dataset.dv || /^(org|keep)$/.test(d.dataset.dv)) $$('[data-dv]', s).forEach(function (b) { b.setAttribute('aria-pressed', String(b === d)); });
        else { d.setAttribute('aria-pressed', String(d.getAttribute('aria-pressed') !== 'true')); $$('[data-dv="org"], [data-dv="keep"]', s).forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
          var any = $$('[data-dv]:not([data-dv=""]):not([data-dv="org"]):not([data-dv="keep"])[aria-pressed="true"]', s).length; $('[data-dv=""]', s).setAttribute('aria-pressed', String(!any)); }
        er.classList.remove('on'); }
    });
    s.addEventListener('input', function () { er.classList.remove('on'); });
    f.addEventListener('submit', function (e) {
      e.preventDefault(); if (go.getAttribute('aria-busy')) return;
      var t = f.t.value.trim(), sd = f.s.value, ed = f.e.value;
      if (!t) { fail('Add a title'); f.t.focus(); return; }
      if (!sd) { fail('Pick the day it starts'); return; }
      if (ed && ed < sd) { fail('It can\u2019t end before it starts'); return; }
      var tm = f.tm.value, te = f.te.value;
      if (te && !tm) { fail('Add the time it starts'); return; }
      if (tm && te && te <= tm && (!ed || ed === sd)) { fail('It can\u2019t end before it starts'); return; }
      var ck = $('[data-ck][aria-checked="true"]', s), kp = keep && (only || !!$('[data-dv="keep"][aria-pressed="true"]', s)), org = !kp && only || !!$('[data-dv="org"][aria-pressed="true"]', s),
        divs = org ? [] : $$('[data-dv]:not([data-dv=""]):not([data-dv="org"]):not([data-dv="keep"])[aria-pressed="true"]', s).map(function (b) { return b.dataset.dv; });
      go.setAttribute('aria-busy', 'true'); go.textContent = ev ? 'Saving\u2026' : 'Adding\u2026';
      var a = { t: t, k: ck ? ck.dataset.ck : 'event', s: sd, e: ed, tm: tm, te: te, divs: divs, org: org, keep: kp };
      (ev ? D.calSave(ev, a) : D.calAdd(a)).then(function () {
        closeSheet(s); calLoad(); toast((ev ? 'Saved' : 'Added to the calendar') + (org ? ' for your organization' : divs.length ? ' for ' + divs.map(function (d) { return D.DIVS[d]; }).join(', ') : ''));
      }, function (er2) { fail(D.say(er2, 'Couldn’t add it')); });
    });
    setTimeout(function () { try { f.t.focus({ preventScroll: true }); } catch (x) {} }, 350);
  }
  function boot(me) {
    ME = me; body.classList.add('pz-in-ok');
    /* the widgets this person has turned off leave before the grid first shows (index.html keeps it hidden until pz-wset) */
    try { var h0 = hidden(); tiles().forEach(function (el) { if (h0.indexOf(el.dataset.k) >= 0) el.hidden = true; }); if (window.shpcFit) window.shpcFit(); } catch (e) {}
    document.documentElement.classList.add('pz-wset');
    locks(); menu(); cacheMe();
    /* Admin > Permissions: fetch the latest rules; if they changed, tiles, menus and the side bar follow (shp-data.js applyPerms) */
    D.refreshPerms().then(function (ch) { if (!ch) return; locks(); menu(); try { var f1 = $('.annx .seg [data-t="fm"]'); if (f1) f1.hidden = !D.toolOn('forum'); } catch (e) {} });
    try { var fmp = $('.annx .seg [data-t="fm"]'); if (fmp) fmp.hidden = !D.toolOn('forum'); } catch (e) {}   /* (Forum off for this person: no Forum pill in Notifications) */
    wnSetup(); fbpPaint();
    /* opened from inside an app (Calendar, Notifications through the side bar): the same posting rights, posted announcements
       and calendar events as the Dashboard (this copy used to show only its saved announcements, no + and no added events) */
    if (EMB) { annPlus(); calSetup(); D.announcements().then(function (a) { S.ann = a || []; if (window.__annDb) window.__annDb(S.ann, D.annAll()); annTrashLoad(); }, function () {}); embed(); return; }
    /* just signed in and the Dashboard is off for this person: on to their app */
    if (!/[?&]peek\b/.test(location.search) && ME.access.apps.home === false && !needName()) { var to0 = ME.access.apps.pitch !== false ? 'pitch' : ME.access.apps.recruit !== false ? 'recruit' : null;
      if (to0) { document.documentElement.style.visibility = 'hidden'; location.replace(to0 + '/index.html'); return; } }
    annPlus(); calSetup();
    if (/[?&]peek\b/.test(location.search)) { load().then(function () { placeWidgets(); }); return; }   /* behind an app while pinching back (nav/shpnav.js): looks only */
    if (D.mustSwitch()) D.emailOk().then(function (ok) { if (!ok) setTimeout(mustWorkEmail, 700); else if (needName() && !ME.viewUser) setTimeout(maybeName, 700); });   /* (an outside email an owner allowed passes) */
    else if (needName() && !ME.viewUser) setTimeout(maybeName, 700);   /* (blocked until they add a last name: the card can't be closed) */
    /* back from View as a person (the pill, nav/shpnav.js): Admin > People again, on that person */
    var vub = null; try { vub = sessionStorage.getItem('shp_vuback'); sessionStorage.removeItem('shp_vuback'); } catch (e) {}
    if (vub && lv() >= 1) setTimeout(function () { adminPage(vub); }, 450);
    /* (a role or division preview shows the green banner at the top, nav/shpnav.js, instead of a toast) */
    D.track('home');
    /* from the side bar in another app: #account opens Account settings, #settings the gear menu */
    var hs = location.hash, hx = /^#shp=(\w+)$/.exec(hs);
    if (hx) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} setTimeout(function () { shpGo(hx[1]); }, 600); }
    else if (hs === '#account' || hs === '#settings') { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      setTimeout(hs === '#account' ? accountPage : window.shpcGear, 500); } else if (ME.viewUser) { /* (viewing as someone: none of the first-time offers, which would also mark them seen) */ } else if (D.mustSwitch()) maybeHomeScreen(); else if (needName()) { /* (the name card first; the welcome offers wait for the next open) */ } else maybeBeta(maybeHomeScreen);
    if (ME.viewUser) { /* (no push offer either) */ } else if (window.SHPPush) maybePush(); else addEventListener('shppush-ready', maybePush, { once: true });
    load().then(function () {
      placeWidgets(); addRm();
      var urg = S.ann.filter(function (a) { return a.urgent && !a.read; })[0];
      if (urg && D.can('ann')) setTimeout(function () { toast('📣 ' + urg.title, 'Open', function () { window.shpcWidget && shpcWidget.open('ann'); }); }, 1400);
    });
    /* new day, new numbers; the app may sit open for hours */
    setInterval(function () { if (!document.hidden) reload(); }, 5 * 60e3);
  }
  /* an account made with a personal email before Vivint emails were required: it must move to a work email before anything
     else (no close button, scrim or Escape; Fast Pitch and Fast Recruit send it back here through shp_gate.bad) */
  function mustWorkEmail() {
    if ($('.pz-sh.pz-must')) return;
    var s = sheet('Use your Vivint email', '<p class="pz-must-p">' + ic('mail') + '<span>Smart Home Pros accounts now use a Vivint email, and signing in is a code sent to that inbox. <b>' + esc(ME.email) + '</b> can’t be used any more. Sign out and create an account with your <b>@vivint.com</b> or <b>@smarthomepros.com</b> email.</span></p>' +
      '<form class="pz-f pz-mustf" novalidate><button type="button" class="pz-go" data-mustout>Sign out</button></form>', 'pz-must');
    $('[data-mustout]', s).addEventListener('click', function () { ls('shpc_me', null); ls('shpc_meb', null); D.signOut().then(function () { location.reload(); }); });
  }
  /* signed out: the public smarthomepros.com site covers everything; its Log in button lifts it off the sign-in form below */
  var PUBLIC_SITE = true;
  function publicSite() {
    var w = document.createElement('div'); w.className = 'pz-site'; w.innerHTML = '<iframe src="connect/site/index.html?v=2" title="Smart Home Pros"></iframe>';
    body.appendChild(w); body.classList.add('pz-pub');
    function bye(e) {
      if (!e.data || e.data.shp !== 'signin' || e.source !== w.firstChild.contentWindow) return; removeEventListener('message', bye);
      body.classList.remove('pz-pub'); w.classList.add('out'); setTimeout(function () { w.remove(); }, 500);
      if (e.data.mode === 'up') { var b = document.querySelector('.pz-in [data-v="up"]'); if (b) b.click(); }
    }
    addEventListener('message', bye);
  }
  D.session().then(function (me) {
    if (me) { boot(me); return; }
    if (PUBLIC_SITE && !me && !D.removed && !/[?&]signin\b/.test(location.search)) fetch('connect/site/index.html?v=2', { method: 'HEAD' }).then(function (r) { if (r.ok && !ME) publicSite(); }, function () {});
    signInScreen(null).then(boot);
  });
})();
