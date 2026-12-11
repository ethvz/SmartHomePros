/* Door tracker: a Dashboard widget (data-k "doors", #secDoors in index.html), ported from Ethan's Street Genie concept
   ("Daily Summary"). Nothing feeds it data yet, so every number is tapped in by the rep:
   - Knock statuses (the Street Genie tray): a tap logs one door with that status, hold takes one off. Every status counts as a
     door knocked except No Soliciting and Vacant (as in Street Genie, where those take the house off the day's count).
   - Doors knocked and Installs rings with daily goals (tap a ring: goal stepper + presets). Installs are tapped in by hand.
   - Your own counters (Doors answered, Full pitch, In home by default): tap +1, hold -1; Edit removes them or adds suggested or
     your own (28 characters).
   - Past days: the last 30 knocking days (no Sundays) with goal dots, each day's rings, statuses and counters, and week totals.
   Saved per person: local storage shpc_dt_<user> right away and the account's user_prefs key 'doors' (SHPPrefs, so SHPBackend
   in the SmartHome Pros port) a moment later. Each day keeps its own time and the newer copy wins day by day.
   Needs Street Genie / Pulse data, so not here yet: addresses and house cards, callback date and Vivint sync, Under Contract
   details, Do Not Knock and Credit Run set by Vivint, Installs and FP+ from the install pipeline. */
(function () {
  'use strict';
  var grid = document.querySelector('.more .in'), el = document.getElementById('secDoors');
  if (!grid || !el || !window.SHPW) return;
  var wx = el.querySelector(':scope > .wx');
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var toast = function (m, a, f) { if (window.shpcToast) window.shpcToast(m, a, f); };
  var vib = function (n) { try { navigator.vibrate && navigator.vibrate(n || 10); } catch (e) {} };

  /* ---------- statuses (Street Genie's tray, its colours) ---------- */
  var G = {
    door: '<rect x="6" y="3.5" width="12" height="17" rx="1.5"/><path d="M15 12h.01"/>',
    cb: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8.5 3v4M15.5 3v4M12 13v2.5l1.7 1"/>',
    star: '<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/>',
    no: '<circle cx="12" cy="12" r="7.5"/><path d="M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6"/>',
    ban: '<circle cx="12" cy="12" r="7.5"/><path d="M6.8 6.8l10.4 10.4"/>',
    key: '<circle cx="8.5" cy="12" r="3.6"/><path d="M12.1 12H20M17 12v3M19.5 12v2.2"/>',
    truck: '<path d="M3 7h10v9H3zM13 10h4l3 3v3h-7z"/><circle cx="7" cy="17.5" r="1.6"/><circle cx="16.5" cy="17.5" r="1.6"/>',
    vac: '<path d="M4 11.5L12 5l8 6.5M6.5 10v9.5h11V10"/><path d="M10 12.5l4 4M14 12.5l-4 4"/>',
    dm: '<circle cx="11" cy="8" r="3.5"/><path d="M4.5 20a6.5 6.5 0 0 1 11-4.6M16.5 15.5l4 4M20.5 15.5l-4 4"/>',
    eye: '<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6S18 18 12 18 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.6"/>',
    ref: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5a6 6 0 0 1 12 0"/><circle cx="16.5" cy="7.5" r="2.5"/><path d="M16 12.6a5 5 0 0 1 5 5"/>',
    doc: '<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4M9.8 12h5.4M9.8 15.5h5.4"/>',
    flag: '<path d="M6.5 20.5v-16M6.5 5h11l-2.5 4 2.5 4h-11"/>'
  };
  var ST = [
    { k: 'knocked', n: 'Knocked', s: 'Knocked', c: '#DFDFDE', f: '#1d2026', g: 'door' },
    { k: 'callback', n: 'Callback', s: 'Callback', c: '#3B80BC', g: 'cb' },
    { k: 'interested', n: 'Interested', s: 'Interested', c: '#4EC0DA', f: '#0b2a33', g: 'star' },
    { k: 'notint', n: 'Not Interested', s: 'Not int.', c: '#5B5B5B', g: 'no' },
    { k: 'nosolicit', n: 'No Soliciting', s: 'No solicit', c: '#E0221B', g: 'ban', x: 1 },
    { k: 'renter', n: 'Renter', s: 'Renter', c: '#858585', g: 'key' },
    { k: 'moving', n: 'Moving', s: 'Moving', c: '#858585', g: 'truck' },
    { k: 'vacant', n: 'Vacant Home', s: 'Vacant', c: '#858585', g: 'vac', x: 1 },
    { k: 'dmnh', n: 'Decision Maker not Home', s: 'DM not home', c: '#BBE3E8', f: '#173a40', g: 'dm' },
    { k: 'goodlook', n: 'Good Look', s: 'Good look', c: '#CFBADA', f: '#3a2a46', g: 'eye' },
    { k: 'referral', n: 'Referral', s: 'Referral', c: '#7FA469', g: 'ref' },
    { k: 'contract', n: 'Under Contract', s: 'Contract', c: '#858585', g: 'doc' },
    { k: 'flag', n: 'Flag', s: 'Flag', g: 'flag', pie: 1 }
  ];
  var FL = [['peach', 'Peach', '#F6D2B5', '#C2652A'], ['butter', 'Butter', '#F2E6AE', '#9C7F14'], ['mint', 'Mint', '#BFE6D3', '#2E8A63'],
    ['lilac', 'Lilac', '#DCD2F3', '#6E55B8'], ['slate', 'Slate', '#C3CDE2', '#3F5A8E'], ['sand', 'Sand', '#E3D3BD', '#86663C']];
  var STK = {}; ST.forEach(function (s) { STK[s.k] = s; });
  FL.forEach(function (f) { STK['flag_' + f[0]] = { k: 'flag_' + f[0], n: f[1] + ' Flag', s: f[1], c: f[2], f: f[3], g: 'flag' }; });
  var PIE = 'conic-gradient(' + FL.map(function (f, i) { return f[2] + ' ' + (i * 60) + 'deg ' + ((i + 1) * 60) + 'deg'; }).join(',') + ')';
  var SUGG = [['laugh', 'Made them laugh'], ['pkg', 'Built a package'], ['dm', 'Spoke to decision maker'], ['credit', 'Ran credit']];
  var SHORT = { ans: 'Answered', pitch: 'Pitched', inhome: 'In home', laugh: 'Laughs', pkg: 'Packages', dm: 'DM talks', credit: 'Credit' };
  var ROWS0 = [{ id: 'ans', l: 'Doors answered' }, { id: 'pitch', l: 'Full pitch' }, { id: 'inhome', l: 'In home' }];
  var GPRE = { doors: [40, 60, 80, 100], inst: [1, 2, 3, 4] }, GSTEP = { doors: 5, inst: 1 }, GNAME = { doors: 'Doors knocked', inst: 'Installs' };

  function icon(s, cls) {
    var st = s.pie ? 'background:' + PIE : 'background:' + s.c + ';color:' + (s.f || '#fff');
    return '<i class="dt-ic' + (cls ? ' ' + cls : '') + '" style="' + st + '"><svg viewBox="0 0 24 24" aria-hidden="true"' + (s.pie ? ' style="color:#2b2e35"' : '') + '>' + G[s.g] + '</svg></i>';
  }
  var IX = {
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', back: '<path d="M15 5l-7 7 7 7"/>', fwd: '<path d="M9 5l7 7-7 7"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', cal: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    door: G.door, check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>'
  };
  function sv(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + IX[k] + '</svg>'; }

  /* ---------- data (per person) ---------- */
  function uid() { try { var s = JSON.parse(localStorage.getItem('shpd_sb') || 'null'); if (s && s.uid) return s.uid; } catch (e) {}
    try { var g = JSON.parse(localStorage.getItem('shp_gate') || 'null'); if (g && g.u) return String(g.u); } catch (e) {} return 'me'; }
  function KEY() { return 'shpc_dt_' + uid(); }
  function dk(d) { d = d || new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function dOf(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function fresh() { return { v: 1, t: 0, goals: { doors: 60, inst: 4 }, rows: ROWS0.map(function (r) { return { id: r.id, l: r.l }; }), flags: {}, days: {} }; }
  var D = fresh(), who = null;
  function load() {
    who = uid(); D = fresh();
    try { var o = JSON.parse(localStorage.getItem(KEY()) || 'null'); if (o && o.v === 1) { D = o; if (!D.days) D.days = {}; if (!D.goals) D.goals = { doors: 60, inst: 4 }; if (!Array.isArray(D.rows)) D.rows = []; if (!D.flags) D.flags = {}; } } catch (e) {}
  }
  function day(k) { k = k || dk(); var d = D.days[k]; if (!d) { d = D.days[k] = { t: 0, n: {}, s: {}, inst: 0 }; } return d; }
  function peek(k) { return D.days[k] || { t: 0, n: {}, s: {}, inst: 0 }; }
  function doors(d) { var n = 0; Object.keys(d.s || {}).forEach(function (k) { var s = STK[k]; if (s && !s.x) n += d.s[k] || 0; }); return n; }
  function goal(d, k) { return (d.g && d.g[k]) || D.goals[k]; }
  var cloudT = 0;
  function save(settings) {
    var now = Date.now(), d = day(); d.t = now; d.g = { doors: D.goals.doors, inst: D.goals.inst }; if (settings) D.t = now;
    var keys = Object.keys(D.days).sort(); if (keys.length > 400) keys.slice(0, keys.length - 400).forEach(function (k) { delete D.days[k]; });
    try { localStorage.setItem(KEY(), JSON.stringify(D)); } catch (e) {}
    clearTimeout(cloudT); cloudT = setTimeout(push, 1500);
  }
  function push() { if (window.SHPPrefs) SHPPrefs.set('doors', D); }
  /* the account's copy: the newer day wins, day by day; goals, counters and flag names go with whichever side changed them last */
  var pullAt = 0;
  function pull(force) {
    if (!window.SHPPrefs || (!force && Date.now() - pullAt < 30e3)) return; pullAt = Date.now();
    SHPPrefs.get('doors').then(function (r) {
      if (!r || r.v !== 1 || who !== uid()) { if (r === null && Object.keys(D.days).length) push(); return; }
      var up = false, ch = false;
      Object.keys(r.days || {}).forEach(function (k) { var a = D.days[k], b = r.days[k]; if (!a || (b.t || 0) > (a.t || 0)) { D.days[k] = b; ch = true; } else if ((a.t || 0) > (b.t || 0)) up = true; });
      Object.keys(D.days).forEach(function (k) { if (!(r.days || {})[k]) up = true; });
      if ((r.t || 0) > (D.t || 0)) { D.goals = r.goals || D.goals; D.rows = r.rows || D.rows; D.flags = r.flags || {}; D.t = r.t; ch = true; } else if ((D.t || 0) > (r.t || 0)) up = true;
      if (ch) { try { localStorage.setItem(KEY(), JSON.stringify(D)); } catch (e) {} paint(); }
      if (up) push();
    }, function () {});
  }

  /* ---------- changes ---------- */
  function knock(k, by) {
    var d = day(), before = doors(d), n = (d.s[k] || 0) + by; if (n < 0) return false;
    if (n) d.s[k] = n; else delete d.s[k];
    save(); var after = doors(d);
    if (by > 0 && before < goal(d, 'doors') && after >= goal(d, 'doors')) setTimeout(function () { toast('Door goal hit · ' + after + ' knocked'); }, 500);
    return true;
  }
  function count(id, by) {
    var d = day(), n = (id === 'inst' ? d.inst || 0 : d.n[id] || 0) + by; if (n < 0) return false;
    if (id === 'inst') { d.inst = n; save(); if (by > 0 && n === goal(d, 'inst')) setTimeout(function () { toast('Install goal hit · ' + n + ' today'); }, 500); return true; }
    if (n) d.n[id] = n; else delete d.n[id]; save(); return true;
  }
  function label(id) { if (id === 'inst') return 'Installs'; var r = D.rows.filter(function (x) { return x.id === id; })[0]; return r ? r.l : id; }
  function shortL(id) { if (id === 'inst') return 'Installs'; if (SHORT[id]) return SHORT[id]; var l = label(id).split(' ')[0]; return l.length > 10 ? l.slice(0, 10) : l; }
  function flagName(k) { var f = k.replace('flag_', ''); return (D.flags[f] || '').trim() || STK[k].n; }
  function sName(k) { return /^flag_/.test(k) ? flagName(k) : STK[k].n; }

  /* ---------- pieces ---------- */
  function ring(v, g, cls, big) {
    var p = Math.min(1, g ? v / g : 0), r = 42, c = 2 * Math.PI * r;
    return '<span class="dt-ring ' + cls + (v >= g && g ? ' hit' : '') + (big ? ' big' : '') + '"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="tr" cx="50" cy="50" r="' + r + '"/><circle class="pr" cx="50" cy="50" r="' + r + '" stroke-dasharray="' + (c * p).toFixed(1) + ' ' + c.toFixed(1) + '"/></svg>' +
      '<span class="rv"><b>' + v + '</b><small>/ ' + g + '</small></span></span>';
  }
  function chip(id, n, big) { return '<button type="button" class="dt-chip' + (big ? ' big' : '') + '" data-dt="c:' + id + '" data-hold aria-label="' + esc(label(id)) + ', ' + n + '. Tap to add one, hold to take one off"><b>' + n + '</b><small>' + esc(shortL(id)) + '</small></button>'; }
  function stBtn(s, n, withName) {
    return '<button type="button" class="dt-st' + (withName ? ' nm' : '') + '" data-dt="' + (s.pie ? 'flag' : 's:' + s.k) + '"' + (s.pie ? '' : ' data-hold') + ' aria-label="' + esc(s.n) + (n ? ', ' + n : '') + '">' + icon(s) + (n ? '<em>' + n + '</em>' : '') + (withName ? '<span>' + esc(s.s) + '</span>' : '') + '</button>';
  }
  function flagN(d) { var n = 0; FL.forEach(function (f) { n += d.s['flag_' + f[0]] || 0; }); return n; }
  function tray(d, withName) { return ST.map(function (s) { return stBtn(s, s.pie ? flagN(d) : d.s[s.k] || 0, withName); }).join(''); }
  function wt() { return '<div class="wt"><svg viewBox="0 0 24 24">' + G.door + '</svg><span>Door tracker</span></div>'; }

  /* ---------- widget faces (s 2x2, m 4x2, l 4x4) ---------- */
  function face(sz) {
    var d = peek(dk()), dn = doors(d), cs = D.rows.slice(0, 3).map(function (r) { return chip(r.id, d.n[r.id] || 0); }).join('');
    var knockB = '<button type="button" class="dt-kn" data-dt="s:knocked" data-hold aria-label="Log a knock, ' + (d.s.knocked || 0) + ' so far. Hold to take one off">' + sv('plus') + '<span>Knock</span></button>';
    var rDoors = '<button type="button" class="dt-rb" data-dt="goal:doors" aria-label="Doors knocked ' + dn + ' of ' + goal(d, 'doors') + '">' + ring(dn, goal(d, 'doors'), 'g') + '<small>Doors</small></button>';
    var rInst = '<button type="button" class="dt-rb" data-dt="c:inst" data-hold aria-label="Installs ' + (d.inst || 0) + ' of ' + goal(d, 'inst') + '. Tap to add one, hold to take one off">' + ring(d.inst || 0, goal(d, 'inst'), 'y') + '<small>Installs</small></button>';
    if (sz === 's') return wt() + '<div class="dt-fs">' + rDoors + knockB + '</div>';
    if (sz === 'm') return wt() + '<div class="dt-fm"><div class="dt-rr">' + rDoors + rInst + '</div><div class="dt-cg">' + cs + knockB + '</div></div>';
    return wt() + '<div class="dt-fl"><div class="dt-rr">' + rDoors + rInst + '<div class="dt-cg c3">' + cs + '</div></div>' +
      '<div class="dt-tray">' + tray(d) + '</div><button type="button" class="dt-past" data-dt="hist">' + sv('cal') + 'Past days</button></div>';
  }
  window.SHPW.faces.doors = face;

  /* ---------- the full tracker (enlarged, or the Full size in the grid) ---------- */
  var mode = 'main', editing = false, hSel = null;
  function full() {
    if (mode === 'hist') return hist();
    if (/^goal:/.test(mode)) return goalV(mode.split(':')[1]);
    var d = peek(dk()), dn = doors(d), gd = goal(d, 'doors'), gi = goal(d, 'inst');
    var h = '<h2>Door tracker <small>Today</small><button type="button" class="dt-hb" data-dt="hist">' + sv('cal') + 'Past days</button></h2>';
    h += '<div class="dt-big">' +
      '<div class="dt-tile"><button type="button" class="dt-rb" data-dt="goal:doors" aria-label="Doors knocked goal">' + ring(dn, gd, 'g', 1) + '</button><span class="tx"><b>Doors knocked</b><button type="button" class="dt-gl" data-dt="goal:doors">Goal ' + gd + sv('pen') + '</button></span></div>' +
      '<div class="dt-tile"><button type="button" class="dt-rb" data-dt="goal:inst" aria-label="Installs goal">' + ring(d.inst || 0, gi, 'y', 1) + '</button><span class="tx"><b>Installs</b><button type="button" class="dt-gl" data-dt="goal:inst">Goal ' + gi + sv('pen') + '</button><span class="dt-fp">FP+ <i>with Pulse</i></span></span>' +
      '<span class="dt-pm"><button type="button" class="dt-pb" data-dt="m:inst" aria-label="One less install"' + ((d.inst || 0) ? '' : ' disabled') + '>' + sv('minus') + '</button><button type="button" class="dt-pb" data-dt="p:inst" aria-label="One more install">' + sv('plus') + '</button></span></div></div>';
    h += '<div class="dt-sh"><b>Knock statuses</b><small>Tap to log a door · hold to take one off</small></div><div class="dt-tray nm">' + tray(d, 1) + '</div>';
    h += '<div class="dt-sh"><b>Tracked</b><button type="button" class="dt-hb" data-dt="edit">' + (editing ? sv('check') + 'Done' : sv('pen') + 'Edit') + '</button></div>';
    h += '<div class="dt-rows' + (editing ? ' ed' : '') + '">' + D.rows.map(function (r) { var n = d.n[r.id] || 0;
      return '<div class="dt-row">' + (editing ? '<button type="button" class="dt-rm" data-dt="rm:' + r.id + '" aria-label="Remove ' + esc(r.l) + '">' + sv('minus') + '</button>' : '') + '<span class="l">' + esc(r.l) + '</span>' +
        '<span class="dt-pm"><button type="button" class="dt-pb" data-dt="m:' + r.id + '" aria-label="One less"' + (n ? '' : ' disabled') + '>' + sv('minus') + '</button><b>' + n + '</b><button type="button" class="dt-pb" data-dt="p:' + r.id + '" aria-label="One more">' + sv('plus') + '</button></span></div>';
    }).join('') + '</div>';
    if (editing || !D.rows.length) {
      var have = D.rows.map(function (r) { return r.l.toLowerCase(); }), sg = SUGG.filter(function (s) { return have.indexOf(s[1].toLowerCase()) < 0; });
      h += '<div class="dt-add"><small>Add to your tracker</small>' + (sg.length ? '<div class="dt-sug">' + sg.map(function (s) { return '<button type="button" data-dt="add:' + s[0] + '">' + sv('plus') + esc(s[1]) + '</button>'; }).join('') + '</div>' : '') +
        '<form class="dt-own" data-dt-form><input name="l" maxlength="28" placeholder="Your own, e.g. Got a referral" autocomplete="off" aria-label="Your own counter"><button type="submit">Add</button></form></div>';
    }
    return '<div class="dt-full">' + h + '</div>';
  }
  function goalV(k) {
    var v = D.goals[k];
    return '<div class="dt-full"><h2 class="dt-bk"><button type="button" class="dt-back" data-dt="main" aria-label="Back">' + sv('back') + '</button>Daily goal <small>' + GNAME[k] + '</small></h2>' +
      '<div class="dt-step"><button type="button" class="dt-pb lg" data-dt="gm:' + k + '" aria-label="Lower"' + (v <= 1 ? ' disabled' : '') + '>' + sv('minus') + '</button><b>' + v + '</b><button type="button" class="dt-pb lg" data-dt="gp:' + k + '" aria-label="Higher">' + sv('plus') + '</button></div>' +
      '<div class="dt-pre">' + GPRE[k].map(function (p) { return '<button type="button" data-dt="gs:' + k + ':' + p + '" class="' + (p === v ? 'on' : '') + '">' + p + '</button>'; }).join('') + '</div>' +
      '<p class="dt-note">Your goal carries over to the next days.</p><button type="button" class="dt-done" data-dt="main">Done</button></div>';
  }
  /* past days: the last 30 knocking days (Sundays off), newest on the right */
  function strip() { var a = [], d = new Date(); d.setHours(12, 0, 0, 0); while (a.length < 30) { if (d.getDay() !== 0 || dk(d) === dk()) a.unshift(dk(d)); d.setDate(d.getDate() - 1); } return a; }
  var WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], WDL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], MOL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function hist() {
    var days = strip(), sel = hSel && days.indexOf(hSel) >= 0 ? hSel : days[days.length - 1], d = peek(sel), dt = dOf(sel), today = sel === dk();
    var h = '<div class="dt-full"><h2 class="dt-bk"><button type="button" class="dt-back" data-dt="main" aria-label="Back to today">' + sv('back') + '</button>Past days</h2>';
    h += '<div class="dt-days" role="tablist" aria-label="Days">' + days.map(function (k) { var x = peek(k), o = dOf(k);
      return '<button type="button" role="tab" aria-selected="' + (k === sel) + '" data-dt="day:' + k + '"' + (k === sel ? ' class="on"' : '') + '><small>' + (k === dk() ? 'Today' : WD[o.getDay()]) + '</small><b>' + o.getDate() + '</b><span>' +
        '<i class="' + (doors(x) >= goal(x, 'doors') && doors(x) ? 'g' : '') + '"></i><i class="' + ((x.inst || 0) >= goal(x, 'inst') && x.inst ? 'y' : '') + '"></i></span></button>'; }).join('') + '</div>';
    h += '<div class="dt-hd"><b>' + WDL[dt.getDay()] + ', ' + MOL[dt.getMonth()] + ' ' + dt.getDate() + '</b>' + (today ? '<em>Live</em>' : '') + '</div>';
    var dn = doors(d);
    h += '<div class="dt-big h"><div class="dt-tile">' + ring(dn, goal(d, 'doors'), 'g', 1) + '<span class="tx"><b>Doors knocked</b></span></div><div class="dt-tile">' + ring(d.inst || 0, goal(d, 'inst'), 'y', 1) + '<span class="tx"><b>Installs</b><span class="dt-fp">FP+ <i>with Pulse</i></span></span></div></div>';
    var sk = Object.keys(d.s || {}).filter(function (k) { return STK[k] && d.s[k]; }).sort(function (a, b) { return d.s[b] - d.s[a]; }), mx = Math.max.apply(null, [1].concat(sk.map(function (k) { return d.s[k]; })));
    h += '<div class="dt-sh"><b>Knock statuses</b></div>' + (sk.length ? '<div class="dt-bars">' + sk.map(function (k) { var s = STK[k];
      return '<div class="dt-bar">' + icon(s, 'sm') + '<span class="l">' + esc(sName(k)) + (s.x ? ' <small>not a door</small>' : '') + '</span><span class="br"><i style="--v:' + (d.s[k] / mx).toFixed(3) + ';background:' + (s.c === '#858585' || s.c === '#5B5B5B' ? 'rgba(255,255,255,.45)' : s.c) + '"></i></span><b>' + d.s[k] + '</b></div>'; }).join('') + '</div>'
      : '<p class="dt-none">No doors logged</p>');
    var ids = D.rows.map(function (r) { return r.id; }); Object.keys(d.n || {}).forEach(function (k) { if (ids.indexOf(k) < 0 && d.n[k]) ids.push(k); });
    h += '<div class="dt-sh"><b>Tracked</b></div><div class="dt-rows">' + (ids.length ? ids.map(function (id) { var r = D.rows.filter(function (x) { return x.id === id; })[0], l = r ? r.l : (SUGG.filter(function (s) { return s[0] === id; })[0] || [0, 'Removed counter'])[1];
      return '<div class="dt-row"><span class="l">' + esc(l) + '</span><b>' + ((d.n || {})[id] || 0) + '</b></div>'; }).join('') : '<p class="dt-none">Nothing tracked</p>') + '</div>';
    /* the week so far: Monday to the chosen day */
    var m = new Date(dt); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); var wd = 0, wi = 0;
    for (var c = new Date(m); c <= dt; c.setDate(c.getDate() + 1)) { var x = peek(dk(c)); wd += doors(x); wi += x.inst || 0; }
    h += '<div class="dt-wk"><small>Week of ' + MO[m.getMonth()] + ' ' + m.getDate() + '</small><b>' + wd + ' doors · ' + wi + ' install' + (wi === 1 ? '' : 's') + '</b></div>';
    return h + '</div>';
  }

  /* ---------- painting ---------- */
  function paint() {
    if (who !== uid()) load();
    window.SHPW.render(el);
    wx.innerHTML = full();
    if (window.shpcFit) window.shpcFit();
    if (mode === 'hist') { var s = $('.dt-days', wx), o = s && $('.on', s); if (s && o) s.scrollLeft = o.offsetLeft - s.clientWidth + o.offsetWidth + 8; }
  }
  function float(key, txt, neg) {
    $$('[data-dt="' + key + '"]').forEach(function (b) {
      if (!b.offsetWidth) return; var f = document.createElement('span'); f.className = 'dt-fly' + (neg ? ' neg' : ''); f.textContent = txt; b.appendChild(f);
      var n = b.querySelector('b, em'); if (n && n.animate) n.animate([{ transform: 'scale(1.35)' }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' });
      setTimeout(function () { f.remove(); }, 800);
    });
  }

  /* ---------- hold to take one off: a small menu above the button ---------- */
  var pop = null;
  function closePop() { if (!pop) return; var p = pop; pop = null; p.classList.add('out'); setTimeout(function () { p.remove(); }, 180); }
  function popAt(b, html) {
    closePop(); var p = document.createElement('div'); p.className = 'dt-pop'; p.innerHTML = html; document.body.appendChild(p); pop = p;
    var r = b.getBoundingClientRect(), w = p.offsetWidth, hgt = p.offsetHeight, top = r.top - hgt - 10;
    if (top < 10) top = r.bottom + 10;
    p.style.left = Math.max(10, Math.min(innerWidth - w - 10, r.left + r.width / 2 - w / 2)) + 'px'; p.style.top = top + 'px';
    return p;
  }
  function minusPop(b, key) {
    var v = key.split(':'), id = v[1], cur, name;
    if (v[0] === 's') { cur = peek(dk()).s[id] || 0; name = sName(id); } else { cur = id === 'inst' ? peek(dk()).inst || 0 : peek(dk()).n[id] || 0; name = label(id); }
    vib(10); popAt(b, '<button type="button" data-dtp="' + key + '"' + (cur ? '' : ' disabled') + '>' + sv('minus') + '1 ' + esc(name) + '</button>');
  }
  function flagPop(b) {
    var d = peek(dk());
    var p = popAt(b, '<div class="dt-flags"><small>Tap a color · tap the pen to rename</small>' + FL.map(function (f) { var k = 'flag_' + f[0], n = d.s[k] || 0;
      return '<div class="dt-fr"><button type="button" class="fa" data-dtp="s:' + k + '">' + icon(STK[k], 'sm') + '<span>' + esc(flagName(k)) + '</span>' + (n ? '<em>' + n + '</em>' : '') + '</button><button type="button" class="fe" data-dtp="rn:' + f[0] + '" aria-label="Rename ' + esc(flagName(k)) + '">' + sv('pen') + '</button></div>'; }).join('') + '</div>');
    p.classList.add('fl');
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-dtp]');
    if (!t) { if (pop && !pop.contains(e.target) && Date.now() >= ate) closePop(); return; }   /* (the click that ends a hold keeps its menu open) */
    e.preventDefault(); e.stopPropagation(); var v = t.dataset.dtp.split(':');
    if (v[0] === 'rn') {
      var f = v[1], cur = flagName('flag_' + f), row = t.parentNode;
      row.innerHTML = '<form class="dt-rnf"><input maxlength="20" value="' + esc(cur) + '" aria-label="Flag name"><button type="submit">' + sv('check') + '</button></form>';
      var i = $('input', row); i.focus(); i.select();
      $('form', row).addEventListener('submit', function (ev) { ev.preventDefault(); D.flags[f] = i.value.trim().slice(0, 20); save(true); closePop(); paint(); });
      return;
    }
    if (v[0] === 's') { if (knock(v[1], t.closest('.dt-flags') ? 1 : -1)) { paint(); float(/^flag_/.test(v[1]) ? 'flag' : 's:' + v[1], t.closest('.dt-flags') ? '+1' : '−1', !t.closest('.dt-flags')); } closePop(); return; }
    if (v[0] === 'c') { if (count(v[1], -1)) { paint(); float('c:' + v[1], '−1', 1); } closePop(); }
  }, true);
  document.addEventListener('submit', function (e) { if (e.target.closest && e.target.closest('.dt-pop')) e.preventDefault(); }, true);

  /* hold: 430 ms, as in Street Genie (the Dashboard's own hold-to-edit leaves [data-hold] alone) */
  var H = null, ate = 0;
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('[data-hold]'); if (!b || document.body.classList.contains('wedit') || !b.closest('#secDoors, .wov')) return;
    H = { b: b, x: e.clientX, y: e.clientY, t: setTimeout(function () { if (!H) return; ate = Date.now() + 700; minusPop(H.b, H.b.dataset.dt === 'goal:doors' ? 's:knocked' : H.b.dataset.dt); H = null; }, 430) };
  }, true);
  function noHold(e) { if (H && (!e || e.type !== 'pointermove' || Math.hypot(e.clientX - H.x, e.clientY - H.y) > 10)) { clearTimeout(H.t); H = null; } }
  document.addEventListener('pointermove', noHold, true); document.addEventListener('pointerup', noHold, true); document.addEventListener('pointercancel', noHold, true);
  document.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('[data-hold]')) e.preventDefault(); }, true);

  /* ---------- taps (on the tile and in the enlarged panel) ---------- */
  function open(m) { mode = m || 'main'; editing = false; paint(); if (window.shpcWidget) shpcWidget.open('doors'); }   /* (an xl tile just scrolls into view, except over an app) */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-dt]'); if (!b || !b.closest('#secDoors, .wov')) return;
    if (document.body.classList.contains('wedit')) return;
    e.preventDefault(); e.stopPropagation();
    if (Date.now() < ate) { ate = 0; return; }
    var v = b.dataset.dt.split(':'), inFace = !!b.closest('.wf');
    switch (v[0]) {
      case 's': if (knock(v[1], 1)) { paint(); float(b.dataset.dt, '+1'); vib(6); } break;
      case 'flag': flagPop(b); break;
      case 'c': case 'p': if (count(v[1], 1)) { paint(); float('c:' + v[1], '+1'); float('p:' + v[1], '+1'); vib(6); } break;
      case 'm': if (count(v[1], -1)) { paint(); float('m:' + v[1], '−1', 1); } break;
      case 'goal': if (inFace) open('goal:' + v[1]); else { mode = 'goal:' + v[1]; paint(); } break;
      case 'hist': hSel = null; if (inFace) open('hist'); else { mode = 'hist'; paint(); } break;
      case 'main': mode = 'main'; paint(); break;
      case 'day': hSel = v[1]; paint(); break;
      case 'edit': editing = !editing; paint(); break;
      case 'rm': var rr = b.closest('.dt-row'), id = v[1]; if (rr && rr.animate) rr.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateX(-12px)' }], { duration: 200 }).onfinish = function () { D.rows = D.rows.filter(function (r) { return r.id !== id; }); save(true); paint(); }; break;
      case 'add': var s = SUGG.filter(function (x) { return x[0] === v[1]; })[0]; if (s && !D.rows.some(function (r) { return r.id === s[0]; })) { D.rows.push({ id: s[0], l: s[1] }); save(true); paint(); } break;
      case 'gm': case 'gp': D.goals[v[1]] = Math.max(1, D.goals[v[1]] + (v[0] === 'gp' ? 1 : -1) * GSTEP[v[1]]); save(true); paint(); break;
      case 'gs': D.goals[v[1]] = +v[2]; save(true); paint(); break;
    }
  }, true);
  document.addEventListener('submit', function (e) {
    var f = e.target.closest && e.target.closest('[data-dt-form]'); if (!f) return; e.preventDefault();
    var l = f.l.value.replace(/\s+/g, ' ').trim().slice(0, 28); if (!l) return;
    if (D.rows.some(function (r) { return r.l.toLowerCase() === l.toLowerCase(); })) { toast('Already on your tracker'); return; }
    D.rows.push({ id: 'c' + Date.now().toString(36), l: l }); save(true); paint();
    var i = $('[data-dt-form] input', wx); if (i) i.focus();
  }, true);
  /* the panel closed: back to today next time */
  var wov = $('.wov'); if (wov) new MutationObserver(function () { if (!wov.classList.contains('on') && mode !== 'main') { mode = 'main'; editing = false; setTimeout(paint, 450); } }).observe(wov, { attributes: true, attributeFilter: ['class'] });

  /* a new day, another account, or the app coming back: repaint and read the account's copy */
  var today = dk();
  function wake() { if (who !== uid()) { load(); pull(true); } else pull(); if (dk() !== today) { today = dk(); } paint(); }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) wake(); });
  addEventListener('storage', function (e) { if (e.key === 'shpd_sb' || e.key === KEY()) { load(); paint(); } });
  setInterval(function () { if (dk() !== today) { today = dk(); paint(); } }, 60e3);
  window.shpcDoors = { open: open, data: function () { return D; } };
  load(); paint(); setTimeout(function () { pull(true); }, 1200);
})();
