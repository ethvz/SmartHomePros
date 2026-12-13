/* Door counter: a Dashboard widget (data-k "doors", #secDoors in index.html), ported from Ethan's Street Genie concept
   ("Daily Summary"). Nothing feeds it data yet, so every number is tapped in by the rep:
   - Knock: one tap logs a door knocked, hold takes one off (Street Genie's knock statuses stay in Street Genie).
   - Doors knocked and Installs rings with daily goals (tap a ring: goal stepper + presets). Installs are tapped in by hand.
   - Your own counters (Doors answered, Full pitch, In home by default): tap +1, hold -1; Edit removes them or adds suggested or
     your own (28 characters).
   - Past days: the last 30 knocking days (no Sundays) with goal dots, each day's rings, statuses and counters, and week totals.
   Saved per person: local storage shpc_dt_<user> right away and the account's user_prefs key 'doors' (SHPPrefs, so SHPBackend
   in the SmartHome Pros port) a moment later. Each day keeps its own time and the newer copy wins day by day.
   Needs Street Genie / Pulse data, so not here yet: addresses and house cards, callback date and Vivint sync, Under Contract
   details, knock statuses, Do Not Knock and Credit Run set by Vivint, Installs and FP+ from the install pipeline. */
(function () {
  'use strict';
  var grid = document.querySelector('.more .in'), el = document.getElementById('secDoors');
  if (!grid || !el || !window.SHPW) return;
  var wx = el.querySelector(':scope > .wx');
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var toast = function (m, a, f) { if (window.shpcToast) window.shpcToast(m, a, f); };
  var vib = function (n) { try { navigator.vibrate && navigator.vibrate(n || 10); } catch (e) {} };

  var G = { door: '<rect x="6" y="3.5" width="12" height="17" rx="1.5"/><path d="M15 12h.01"/>' };
  /* knocks are saved as s.knocked (the old status counts still add up: everything but No Soliciting and Vacant was a door) */
  var NOTDOOR = { nosolicit: 1, vacant: 1 };
  var SUGG = [['laugh', 'Made them laugh'], ['pkg', 'Built a package'], ['dm', 'Spoke to decision maker'], ['credit', 'Ran credit']];
  var SHORT = { ans: 'Answered', pitch: 'Pitched', inhome: 'In home', laugh: 'Laughs', pkg: 'Packages', dm: 'DM talks', credit: 'Credit' };
  var ROWS0 = [{ id: 'ans', l: 'Doors answered' }, { id: 'pitch', l: 'Full pitch' }, { id: 'inhome', l: 'In home' }];
  var GPRE = { doors: [40, 60, 80, 100], inst: [1, 2, 3, 4], upg: [1, 2, 3, 4] }, GSTEP = { doors: 5, inst: 1, upg: 1 }, GNAME = { doors: 'Doors knocked', inst: 'Installs', upg: 'Upgrades' };
  /* the day counts set by hand beside Doors: Installs and Upgrades (Ethan, Dec 11 2026), each a ring with a goal */
  var MAN = { inst: 1, upg: 1 };

  var IX = {
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', back: '<path d="M15 5l-7 7 7 7"/>', fwd: '<path d="M9 5l7 7-7 7"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', cal: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    door: G.door, check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', min: '<path d="M4 14h6v6M20 10h-6V4M10 14l-6.5 6.5M14 10l6.5-6.5"/>'
  };
  function sv(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + IX[k] + '</svg>'; }

  /* ---------- data (per person) ---------- */
  function uid() { try { var s = JSON.parse(localStorage.getItem('shpd_sb') || 'null'); if (s && s.uid) return s.uid; } catch (e) {}
    try { var g = JSON.parse(localStorage.getItem('shp_gate') || 'null'); if (g && g.u) return String(g.u); } catch (e) {} return 'me'; }
  function KEY() { return 'shpc_dt_' + uid(); }
  function dk(d) { d = d || new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function dOf(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function fresh() { return { v: 1, t: 0, goals: { doors: 60, inst: 4, upg: 2 }, rows: ROWS0.map(function (r) { return { id: r.id, l: r.l }; }), flags: {}, days: {} }; }
  var D = fresh(), who = null;
  function load() {
    who = uid(); D = fresh();
    try { var o = JSON.parse(localStorage.getItem(KEY()) || 'null'); if (o && o.v === 1) { D = o; if (!D.days) D.days = {}; if (!D.goals) D.goals = { doors: 60, inst: 4 }; if (!D.goals.upg) D.goals.upg = 2; if (!Array.isArray(D.rows)) D.rows = []; if (!D.flags) D.flags = {}; } } catch (e) {}
  }
  function day(k) { k = k || dk(); var d = D.days[k]; if (!d) { d = D.days[k] = { t: 0, n: {}, s: {}, inst: 0 }; } return d; }
  function peek(k) { return D.days[k] || { t: 0, n: {}, s: {}, inst: 0 }; }
  function doors(d) { var n = 0; Object.keys(d.s || {}).forEach(function (k) { if (!NOTDOOR[k]) n += +d.s[k] || 0; }); return n; }
  function goal(d, k) { return (d.g && d.g[k]) || D.goals[k] || (k === 'upg' ? 2 : 1); }
  var cloudT = 0;
  function save(settings) {
    var now = Date.now(), d = day(); d.t = now; d.g = { doors: D.goals.doors, inst: D.goals.inst, upg: D.goals.upg }; if (settings) D.t = now;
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
  /* each change goes to Insights too (nav/shpnav.js SHPTrack.door; in an app it reaches the app's own copy) */
  function tr(k, by) { if (!by) return; try { if (window.SHPTrack && SHPTrack.door) SHPTrack.door(k, by); } catch (e) {} }
  function knock(k, by) {
    var d = day(), before = doors(d), n = (d.s[k] || 0) + by; if (n < 0) return false;
    if (n) d.s[k] = n; else delete d.s[k];
    save(); var after = doors(d); tr('doors', after - before);
    if (by > 0 && before < goal(d, 'doors') && after >= goal(d, 'doors')) setTimeout(function () { toast('Door goal hit · ' + after + ' knocked'); }, 500);
    return true;
  }
  function count(id, by) {
    var d = day(), n = (MAN[id] ? d[id] || 0 : d.n[id] || 0) + by; if (n < 0) return false;
    if (MAN[id]) { d[id] = n; save(); tr(id, by); if (by > 0 && n === goal(d, id)) setTimeout(function () { toast((id === 'inst' ? 'Install' : 'Upgrade') + ' goal hit · ' + n + ' today'); }, 500); return true; }
    if (n) d.n[id] = n; else delete d.n[id]; save(); tr('row', by); return true;
  }
  function label(id) { if (MAN[id]) return GNAME[id]; var r = D.rows.filter(function (x) { return x.id === id; })[0]; return r ? r.l : id; }
  function shortL(id) { if (MAN[id]) return GNAME[id]; if (SHORT[id]) return SHORT[id]; var l = label(id).split(' ')[0]; return l.length > 10 ? l.slice(0, 10) : l; }

  /* ---------- pieces ---------- */
  function ring(v, g, cls, big) {
    var p = Math.min(1, g ? v / g : 0), r = 42, c = 2 * Math.PI * r;
    return '<span class="dt-ring ' + cls + (v >= g && g ? ' hit' : '') + (big ? ' big' : '') + '"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="tr" cx="50" cy="50" r="' + r + '"/><circle class="pr" cx="50" cy="50" r="' + r + '" stroke-dasharray="' + (c * p).toFixed(1) + ' ' + c.toFixed(1) + '"/></svg>' +
      '<span class="rv"><b>' + v + '</b><small>/ ' + g + '</small></span></span>';
  }
  function chip(id, n, big) { return '<button type="button" class="dt-chip' + (big ? ' big' : '') + '" data-dt="c:' + id + '" data-hold aria-label="' + esc(label(id)) + ', ' + n + '. Tap to add one, hold to take one off"><b>' + n + '</b><small>' + esc(shortL(id)) + '</small></button>'; }
  /* every size has the same buttons (Ethan, Dec 11 2026): Past days sits in the title row of every tile (shrink to the pill is in the open counter only: Ethan took it off the tiles) */
  function wt() { return '<div class="wt dt-wt"><svg viewBox="0 0 24 24">' + G.door + '</svg><span>Door counter</span><span class="dt-wtb">' +
    '<button type="button" class="dt-ib" data-dt="hist" aria-label="Past days">' + sv('cal') + '</button></span></div>'; }

  /* ---------- widget faces (s 2x2, m 4x2, l 4x4) ---------- */
  function face(sz) {
    var d = peek(dk()), dn = doors(d), cs = D.rows.map(function (r) { return chip(r.id, d.n[r.id] || 0); }).join('');
    var knockB = '<button type="button" class="dt-kn" data-dt="s:knocked" data-hold aria-label="Log a knock, ' + (d.s.knocked || 0) + ' so far. Hold to take one off">' + sv('plus') + '<span>Knock</span></button>';
    var rDoors = '<button type="button" class="dt-rb" data-dt="set:doors" aria-label="Doors knocked ' + dn + ' of ' + goal(d, 'doors') + '. Tap to change the count">' + ring(dn, goal(d, 'doors'), 'g') + '<small>Doors</small></button>';
    var rInst = '<button type="button" class="dt-rb" data-dt="set:inst" aria-label="Installs ' + (d.inst || 0) + ' of ' + goal(d, 'inst') + '. Tap to change the count">' + ring(d.inst || 0, goal(d, 'inst'), 'y') + '<small>Installs</small></button>';
    var rUpg = '<button type="button" class="dt-rb" data-dt="set:upg" aria-label="Upgrades ' + (d.upg || 0) + ' of ' + goal(d, 'upg') + '. Tap to change the count">' + ring(d.upg || 0, goal(d, 'upg'), 'u') + '<small>Upgrades</small></button>';
    var rings = '<div class="dt-rr">' + rDoors + rInst + rUpg + '</div>', list = '<div class="dt-cl">' + cs + '</div>';
    /* small: the three rings, the tracked counters in a row that scrolls sideways, Knock; medium: rings | counters + Knock; large: rings over counters, Knock */
    if (sz === 's') return wt() + '<div class="dt-fs">' + rings + list + knockB + '</div>';
    if (sz === 'm') return wt() + '<div class="dt-fm">' + rings + '<div class="dt-cg">' + list + knockB + '</div></div>';
    return wt() + '<div class="dt-fl">' + rings + list + '<div class="dt-lk">' + knockB + '</div></div>';
  }
  window.SHPW.faces.doors = face;

  /* ---------- the full tracker (enlarged, or the Full size in the grid) ---------- */
  var mode = 'main', editing = false, hSel = null;
  function full() {
    if (mode === 'hist') return hist();
    if (/^goal:/.test(mode)) return goalV(mode.split(':')[1]);
    if (/^set:/.test(mode)) return setV(mode.split(':')[1]);
    var d = peek(dk()), dn = doors(d), gd = goal(d, 'doors'), gi = goal(d, 'inst');
    /* the Street Genie feel (Ethan, Dec 11 2026): a compact card, the three rings side by side, a tidy list, Edit at the foot */
    var h = '<button type="button" class="dt-grab" aria-label="Move the counter. Tap to tuck it into the edge, double tap to shrink it"><i></i></button>' +
      '<h2 class="dt-h">Door counter <small>Today</small><span class="dt-hx"><button type="button" class="dt-ib dt-ibl" data-dt="hist" aria-label="Past days">' + sv('cal') + '</button>' +
      '<button type="button" class="dt-min" data-dt="min" aria-label="Shrink the counter to a small tile">' + sv('min') + '</button>' +
      '<button type="button" class="dt-tuck" data-dt="tuck" aria-label="Tuck the counter into the right edge">' + sv('minus') + '</button></span></h2>' +
      '<span class="dt-rsz" aria-hidden="true"><svg viewBox="0 0 22 22"><path d="M20 4.5A15.5 15.5 0 0 1 4.5 20"/></svg></span>';
    h += '<div class="dt-big">' + bigTile(d, 'doors', dn, gd, 'g', '') + bigTile(d, 'inst', d.inst || 0, gi, 'y', '<span class="dt-fp">FP+ <i>with Pulse</i></span>') + bigTile(d, 'upg', d.upg || 0, goal(d, 'upg'), 'u', '') + '</div>';
    h += '<div class="dt-rows' + (editing ? ' ed' : '') + '">' + D.rows.map(function (r) { var n = d.n[r.id] || 0;
      return '<div class="dt-row">' + (editing ? '<button type="button" class="dt-rm" data-dt="rm:' + r.id + '" aria-label="Remove ' + esc(r.l) + '">' + sv('minus') + '</button>' : '') + '<span class="l">' + esc(r.l) + '</span>' +
        '<span class="dt-pm"><button type="button" class="dt-pb" data-dt="m:' + r.id + '" aria-label="One less"' + (n ? '' : ' disabled') + '>' + sv('minus') + '</button><b>' + n + '</b><button type="button" class="dt-pb" data-dt="p:' + r.id + '" aria-label="One more">' + sv('plus') + '</button></span></div>';
    }).join('') + '</div>';
    if (editing || !D.rows.length) {
      var have = D.rows.map(function (r) { return r.l.toLowerCase(); }), sg = SUGG.filter(function (s) { return have.indexOf(s[1].toLowerCase()) < 0; });
      h += '<div class="dt-add"><small>Add to your counter</small>' + (sg.length ? '<div class="dt-sug">' + sg.map(function (s) { return '<button type="button" data-dt="add:' + s[0] + '">' + sv('plus') + esc(s[1]) + '</button>'; }).join('') + '</div>' : '') +
        '<form class="dt-own" data-dt-form><input name="l" maxlength="28" placeholder="Your own, e.g. Got a referral" autocomplete="off" aria-label="Your own counter"><button type="submit">Add</button></form></div>';
    }
    h += '<button type="button" class="dt-ed" data-dt="edit">' + (editing ? 'Done' : 'Edit') + '</button>';
    return '<div class="dt-full">' + h + '</div>';
  }
  /* Doors / Installs / Upgrades: the ring (tap to type the count), its name, Goal, and - / + (Knock for doors) */
  function bigTile(d, k, v, g, cls, extra) {
    var dr = k === 'doors', one = dr ? 'door' : k === 'inst' ? 'install' : 'upgrade';
    return '<div class="dt-tile"><button type="button" class="dt-rb" data-dt="set:' + k + '" aria-label="' + GNAME[k] + ' ' + v + ' of ' + g + '. Tap to change the count">' + ring(v, g, cls, 1) + '</button>' +
      '<b class="nm">' + GNAME[k] + '</b>' + extra + '<button type="button" class="dt-gl" data-dt="goal:' + k + '">Goal ' + g + sv('pen') + '</button>' +
      '<span class="dt-pm"><button type="button" class="dt-pb" data-dt="m:' + (dr ? 'knock' : k) + '" aria-label="One less ' + one + '"' + (v && (!dr || d.s.knocked) ? '' : ' disabled') + '>' + sv('minus') + '</button>' +
      (dr ? '<button type="button" class="dt-kn dt-knb" data-dt="s:knocked" data-hold aria-label="Log a knock">' + sv('plus') + '<span>Knock</span></button>'
        : '<button type="button" class="dt-pb" data-dt="p:' + k + '" aria-label="One more ' + one + '">' + sv('plus') + '</button>') + '</span></div>';
  }
  /* type in today's count (doors knocked or installs), or step it */
  function setV(k) {
    var d = peek(dk()), v = k === 'doors' ? doors(d) : d[k] || 0;
    return '<div class="dt-full"><h2 class="dt-bk"><button type="button" class="dt-back" data-dt="main" aria-label="Back">' + sv('back') + '</button>Today <small>' + GNAME[k] + '</small></h2>' +
      '<form class="dt-step" data-dt-set="' + k + '"><button type="button" class="dt-pb lg" data-dt="sm:' + k + '" aria-label="One less">' + sv('minus') + '</button>' +
      '<input class="dt-num" name="n" type="number" inputmode="numeric" min="0" max="999" value="' + v + '" aria-label="' + GNAME[k] + ' today">' +
      '<button type="button" class="dt-pb lg" data-dt="sp:' + k + '" aria-label="One more">' + sv('plus') + '</button></form>' +
      '<p class="dt-note">Tap the number to type it in. <button type="button" class="dt-gl" data-dt="goal:' + k + '">Goal ' + goal(d, k) + sv('pen') + '</button></p><button type="button" class="dt-done" data-dt="setok:' + k + '">Save</button></div>';
  }
  function setTo(k, n) {
    n = Math.max(0, Math.min(999, Math.round(+n || 0))); var d = day(), was = k === 'doors' ? doors(d) : d[k] || 0;
    if (k === 'doors') { d.s = n ? { knocked: n } : {}; } else if (MAN[k]) d[k] = n;   /* (the count you set is the day's count) */
    save(); tr(k, (k === 'doors' ? doors(d) : d[k] || 0) - was);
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
        '<i class="' + (doors(x) >= goal(x, 'doors') && doors(x) ? 'g' : '') + '"></i><i class="' + ((x.inst || 0) >= goal(x, 'inst') && x.inst ? 'y' : '') + '"></i><i class="' + ((x.upg || 0) >= goal(x, 'upg') && x.upg ? 'u' : '') + '"></i></span></button>'; }).join('') + '</div>';
    h += '<div class="dt-hd"><b>' + WDL[dt.getDay()] + ', ' + MOL[dt.getMonth()] + ' ' + dt.getDate() + '</b>' + (today ? '<em>Live</em>' : '') + '</div>';
    var dn = doors(d);
    h += '<div class="dt-big h"><div class="dt-tile">' + ring(dn, goal(d, 'doors'), 'g', 1) + '<span class="tx"><b>Doors knocked</b></span></div><div class="dt-tile">' + ring(d.inst || 0, goal(d, 'inst'), 'y', 1) + '<span class="tx"><b>Installs</b><span class="dt-fp">FP+ <i>with Pulse</i></span></span></div><div class="dt-tile">' + ring(d.upg || 0, goal(d, 'upg'), 'u', 1) + '<span class="tx"><b>Upgrades</b></span></div></div>';
    var ids = D.rows.map(function (r) { return r.id; }); Object.keys(d.n || {}).forEach(function (k) { if (ids.indexOf(k) < 0 && d.n[k]) ids.push(k); });
    h += '<div class="dt-sh"><b>Tracked</b></div><div class="dt-rows">' + (ids.length ? ids.map(function (id) { var r = D.rows.filter(function (x) { return x.id === id; })[0], l = r ? r.l : (SUGG.filter(function (s) { return s[0] === id; })[0] || [0, 'Removed counter'])[1];
      return '<div class="dt-row"><span class="l">' + esc(l) + '</span><b>' + ((d.n || {})[id] || 0) + '</b></div>'; }).join('') : '<p class="dt-none">Nothing tracked</p>') + '</div>';
    /* the week so far: Monday to the chosen day */
    var m = new Date(dt); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); var wd = 0, wi = 0;
    var wu = 0; for (var c = new Date(m); c <= dt; c.setDate(c.getDate() + 1)) { var x = peek(dk(c)); wd += doors(x); wi += x.inst || 0; wu += x.upg || 0; }
    h += '<div class="dt-wk"><small>Week of ' + MO[m.getMonth()] + ' ' + m.getDate() + '</small><b>' + wd + ' doors · ' + wi + ' install' + (wi === 1 ? '' : 's') + ' · ' + wu + ' upgrade' + (wu === 1 ? '' : 's') + '</b></div>';
    return h + '</div>';
  }

  /* ---------- painting ---------- */
  function paint() {
    if (who !== uid()) load();
    var cl = $('.dt-cl', el), sx = cl ? cl.scrollLeft : 0, sy = cl ? cl.scrollTop : 0;   /* (a tap on a lower counter keeps the list where it is: Ethan, Dec 11 2026) */
    window.SHPW.render(el);
    cl = $('.dt-cl', el); if (cl) { cl.scrollLeft = sx; cl.scrollTop = sy; }
    wx.innerHTML = full();
    if (window.shpcFit) window.shpcFit();
    if (mode === 'hist') stripAt(keepX, 0);
    keepX = null;
  }
  /* put the day strip in place at once (no smooth slide): where it was, or the chosen day at the right edge; waits for the panel to be laid out */
  function stripAt(x, n) {
    var s = $('.dt-days', wx), o = s && $('.on', s); if (!s || !o) return;
    if (!s.clientWidth && n < 30) { requestAnimationFrame(function () { stripAt(x, n + 1); }); return; }
    s.style.scrollBehavior = 'auto'; s.scrollLeft = x != null ? x : o.offsetLeft - s.offsetLeft - s.clientWidth + o.offsetWidth + 8; s.style.scrollBehavior = '';
  }
  var keepX = null; /* a tapped past day keeps the strip where it is (Ethan: it jumped on every tap) */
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
    if (v[0] === 's') { cur = peek(dk()).s[id] || 0; name = 'Knock'; } else { cur = MAN[id] ? peek(dk())[id] || 0 : peek(dk()).n[id] || 0; name = label(id); }
    vib(10); popAt(b, '<button type="button" data-dtp="' + key + '"' + (cur ? '' : ' disabled') + '>' + sv('minus') + '1 ' + esc(name) + '</button>');
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-dtp]');
    if (!t) { if (pop && !pop.contains(e.target) && Date.now() >= ate) closePop(); return; }   /* (the click that ends a hold keeps its menu open) */
    e.preventDefault(); e.stopPropagation(); var v = t.dataset.dtp.split(':');
    if (v[0] === 's') { if (knock(v[1], -1)) { paint(); float('s:' + v[1], '−1', 1); } closePop(); return; }
    if (v[0] === 'c') { if (count(v[1], -1)) { paint(); float('c:' + v[1], '−1', 1); } closePop(); }
  }, true);
  document.addEventListener('submit', function (e) { if (e.target.closest && e.target.closest('.dt-pop')) e.preventDefault(); }, true);

  /* hold: 430 ms, as in Street Genie (the Dashboard's own hold-to-edit leaves [data-hold] alone) */
  var H = null, ate = 0;
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('[data-hold]'); if (!b || document.body.classList.contains('wedit') || !b.closest('#secDoors, .wov')) return;
    H = { b: b, x: e.clientX, y: e.clientY, t: setTimeout(function () { if (!H) return; ate = Date.now() + 700; minusPop(H.b, /^(goal|set):doors$/.test(H.b.dataset.dt) ? 's:knocked' : H.b.dataset.dt); H = null; }, 430) };
  }, true);
  function noHold(e) { if (H && (!e || e.type !== 'pointermove' || Math.hypot(e.clientX - H.x, e.clientY - H.y) > 10)) { clearTimeout(H.t); H = null; } }
  document.addEventListener('pointermove', noHold, true); document.addEventListener('pointerup', noHold, true); document.addEventListener('pointercancel', noHold, true);
  document.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('[data-hold]')) e.preventDefault(); }, true);

  /* minimize: the open card shrinks down into the pill's spot (nav/shpnav.js doorsMin places the pill and says where) */
  /* (Dec 12 2026, Ethan: "clunky and stutters", from his iPad screen recording) one smooth morph, transform and opacity only, so iOS
     runs it on the GPU: the card shrinks evenly (never squashed) towards the tile's spot and fades out early, while the tile (nav/shpnav.js
     doorsMin) starts at the card's size over it and shrinks into place, fading in. Both start on the same frame. The card is measured as
     it shows (after a pinch or a drag on the corner arc), so it starts exactly where it was. */
  var EASE = 'cubic-bezier(.32,.72,0,1)';
  function minimize(b) {
    var c = b.closest('.wov.on') && liftCard(), to = null;
    if (!window.SHPNav || !SHPNav.doorsMin) { if (window.shpcWidget) shpcWidget.close(); return; }
    var from = c ? c.getBoundingClientRect() : null;
    to = SHPNav.doorsMin(from && { left: from.left, top: from.top, width: from.width, height: from.height });
    if (!c || !to || !c.animate) { if (window.shpcWidget) shpcWidget.close(); return; }
    c.getAnimations().forEach(function (a) { a.cancel(); });
    c.style.transition = 'none'; c.style.scale = ''; c.style.transformOrigin = '0 0'; c.style.willChange = 'transform, opacity';
    var w = c.offsetWidth, r0 = c.getBoundingClientRect();   /* (its box without the pinch / drag scale) */
    var k0 = from.width / w, k1 = to.width / w;
    var a0 = 'translate(' + (from.left - r0.left) + 'px,' + (from.top - r0.top) + 'px) scale(' + k0 + ')';
    var a1 = 'translate(' + (to.left - r0.left) + 'px,' + (to.top + (to.height - c.offsetHeight * k1) / 2 - r0.top) + 'px) scale(' + k1 + ')';
    var an = c.animate([{ transform: a0 }, { transform: a1 }], { duration: 440, easing: EASE, fill: 'forwards' });
    var ao = c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, delay: 30, easing: 'linear', fill: 'forwards' });   /* (its own even fade, so the two cross over smoothly) */
    var sc = $('.wov.on .scrim'), sa = sc && sc.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-out', fill: 'forwards' });
    var fin = function () { if (fin.d) return; fin.d = 1; if (window.shpcWidget) shpcWidget.close(true); POS = { x: 0, y: 0 };
      setTimeout(function () { an.cancel(); ao.cancel(); if (sa) sa.cancel(); c.style.transformOrigin = ''; c.style.translate = ''; c.style.transition = ''; c.style.willChange = ''; }, 520); };
    an.onfinish = fin; setTimeout(fin, 460);   /* (a timer too: over an app this frame is hidden right after, and a hidden frame's animation may never finish) */
  }


  /* over an app (Fast Pitch, Fast Recruit: the Dashboard's frame), a tap outside the open counter shrinks it into the pill
     instead of closing it (Ethan, Dec 11 2026). On the Dashboard itself, where the tile is right there, a tap outside still closes. */
  document.addEventListener('click', function (e) {
    if (!/[?&]embed=/.test(location.search) || !window.SHPNav || !SHPNav.doorsMin) return;
    var sc = e.target.closest && e.target.closest('.wov.on .scrim'); if (!sc || !$('.wov.on .dt-full') || mode !== 'main') return;
    e.preventDefault(); e.stopImmediatePropagation(); minimize(sc);
  }, true);

  /* hold the open counter (Ethan, Dec 11 2026): after 500 ms still, the card shrinks into the floating pill under the finger
     (nav/shpnav.js pillGrab) and follows it; let go without moving and the card bounces back. Buttons, fields, the date strip
     and anything that scrolls sideways keep their own touches. */
  var L = null;
  function liftCard() { return $('.wov.on .wp'); }
  document.addEventListener('pointerdown', function (e) {
    if (e.button > 0 || L || !window.SHPNav || !SHPNav.doorsHold) return;
    var wp = e.target.closest && e.target.closest('.wov.on .wp'); if (!wp || !$('.dt-full', wp) || mode !== 'main' || editing) return;
    if (e.target.closest('button, input, a, form, [data-hold], .dt-days, .x')) return;
    L = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, t: setTimeout(function () { if (!L) return; L.on = true;
      var c = liftCard(); if (c) { c.style.transformOrigin = (L.x - c.getBoundingClientRect().left) + 'px ' + (L.y - c.getBoundingClientRect().top) + 'px';
        L.an = c.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.12)', opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }); }
      var sc = $('.wov.on .scrim'); if (sc) L.sa = sc.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' });
      try { document.documentElement.setPointerCapture(L.id); } catch (x) {}
      SHPNav.doorsHold('grab', L.x, L.y); }, 500) };
  }, true);
  document.addEventListener('pointermove', function (e) {
    if (!L || e.pointerId !== L.id) return;
    if (!L.on) { if (Math.hypot(e.clientX - L.x, e.clientY - L.y) > 8) { clearTimeout(L.t); L = null; } return; }
    L.mx = Math.max(L.mx || 0, Math.hypot(e.clientX - L.x, e.clientY - L.y)); SHPNav.doorsHold('move', e.clientX, e.clientY);
  }, true);
  function liftEnd(e) {
    if (!L || e.pointerId !== L.id) return; var l = L; L = null; clearTimeout(l.t); if (!l.on) return;
    try { document.documentElement.releasePointerCapture(l.id); } catch (x) {}
    ate = Date.now() + 400; SHPNav.doorsHold('drop', e.clientX, e.clientY);
    if ((l.mx || 0) < 10) {   /* didn't go anywhere: back to full size with a little bounce */
      if (l.an) l.an.cancel(); if (l.sa) l.sa.cancel();
      var c = liftCard(); if (c) c.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.03)', opacity: 1, offset: .7 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
      vib(8); return;
    }
    if (window.shpcWidget) shpcWidget.close(true);
    setTimeout(function () { if (l.an) l.an.cancel(); if (l.sa) l.sa.cancel(); var c = liftCard() || $('.wov .wp'); if (c) c.style.transformOrigin = ''; }, 520);   /* (after the panel has faded away) */
  }
  document.addEventListener('pointerup', liftEnd, true); document.addEventListener('pointercancel', liftEnd, true);
  document.addEventListener('touchmove', function (e) { if (L && L.on) e.preventDefault(); }, { passive: false, capture: true });   /* (held: the card does not scroll under the finger) */

  /* ---------- gestures on the open counter (Ethan, Dec 12 2026) ----------
     - the grabber at the top: drag to move the card anywhere; let it go past an edge and it tucks into a tab on that side; a tap tucks
       it into the right edge; a double tap shrinks it to the small tile
     - a double tap on an empty part of the card, or a pinch in: shrink it to the small tile
     - a quick swipe in any direction: it tucks into a tab on that side (a swipe up or down that the list can scroll stays a scroll)
     Tucked from full size, a tap on the tab brings the full counter back (nav/shpnav.js doorsDock). Where it was moved to lasts until it
     closes (POS, the panel's CSS translate, so the panel's own open / close animations still run on transform). */
  var POS = { x: 0, y: 0 }, GR = null, gTap = 0, cTap = null, TS = null;
  function onMain() { var c = liftCard(); return c && $('.dt-full', c) && mode === 'main' && !editing ? c : null; }
  function setPos(c) { c.style.translate = POS.x || POS.y ? Math.round(POS.x) + 'px ' + Math.round(POS.y) + 'px' : ''; }
  function quiet(t) { return !t.closest('button, input, textarea, select, a, form, label, [data-hold], .dt-days, .x, .dt-grab, .dt-rsz'); }
  function dock(side, how) {   /* the card slides out past that edge and a tab is left there */
    var c = onMain(); if (!c || !window.SHPNav || !SHPNav.doorsDock) return;
    var r = c.getBoundingClientRect(), dx = side === 'l' ? -(r.right + 20) : side === 'r' ? innerWidth - r.left + 20 : 0, dy = side === 't' ? -(r.bottom + 20) : side === 'b' ? innerHeight - r.top + 20 : 0;
    SHPNav.doorsDock(side, { left: r.left, top: r.top, width: r.width, height: r.height });
    ate = Date.now() + 450; vib(8);
    var an = c.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(' + dx + 'px,' + dy + 'px)', opacity: .4 }], { duration: how === 'swipe' ? 300 : 360, easing: EASE, fill: 'forwards' });
    var sc = $('.wov.on .scrim'), sa = sc && sc.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, fill: 'forwards' });
    var fin = function () { if (fin.d) return; fin.d = 1; if (window.shpcWidget) shpcWidget.close(true); POS = { x: 0, y: 0 }; setTimeout(function () { an.cancel(); if (sa) sa.cancel(); c.style.translate = ''; }, 520); };   /* (no second fade here: tucking has only the slide, crash 65/66) */
    an.onfinish = fin; setTimeout(fin, 330);   /* (see minimize) */
  }
  function shrink() { var c = onMain(); if (c) { ate = Date.now() + 450; minimize(c); } }
  /* the grabber */
  document.addEventListener('pointerdown', function (e) {
    var g = e.target.closest && e.target.closest('.wov.on .dt-grab'); if (!g || e.button > 0 || !onMain()) return;
    e.preventDefault(); e.stopPropagation();
    GR = { id: e.pointerId, x0: e.clientX, y0: e.clientY, px: POS.x, py: POS.y, moved: false };
    try { g.setPointerCapture(e.pointerId); } catch (x) {}
  }, true);
  document.addEventListener('pointermove', function (e) {
    if (!GR || e.pointerId !== GR.id) return; var c = onMain(); if (!c) { GR = null; return; }
    var dx = e.clientX - GR.x0, dy = e.clientY - GR.y0;
    if (!GR.moved) { if (Math.hypot(dx, dy) < 6) return; GR.moved = true; c.classList.add('dt-moving'); }
    POS = { x: GR.px + dx, y: GR.py + dy }; setPos(c);
  }, true);
  function grabEnd(e) {
    if (!GR || e.pointerId !== GR.id) return; var g = GR; GR = null; var c = onMain(); if (!c) return; c.classList.remove('dt-moving');
    if (!g.moved) {   /* a tap: wait a moment for a second tap (shrink); one tap tucks it into the right edge */
      var now = Date.now(); if (now - gTap < 320) { gTap = 0; shrink(); return; } gTap = now;
      setTimeout(function () { if (gTap === now) { gTap = 0; dock('r', 'tap'); } }, 320); return;
    }
    var r = c.getBoundingClientRect(), L0 = (window.SHPNav && SHPNav.railW && !/[?&]embed=/.test(location.search) ? SHPNav.railW() : 0);
    var past = { l: (L0 - r.left) / r.width, r: (r.right - innerWidth) / r.width, t: (0 - r.top) / r.height, b: (r.bottom - innerHeight) / r.height };
    var best = 'l'; ['r', 'b'].forEach(function (k) { if (past[k] > past[best]) best = k; });   /* (never a tab along the top: Ethan, Dec 12 2026) */
    if (past[best] > .22) { dock(best, 'drag'); return; }
    /* still on screen: nudge it fully back inside */
    var nx = Math.max(L0 - r.left, 0) + Math.min(innerWidth - r.right, 0), ny = Math.max(-r.top, 0) + Math.min(innerHeight - r.bottom, 0);
    if (nx || ny) { POS = { x: POS.x + nx, y: POS.y + ny }; c.style.transition = 'translate .3s ' + EASE; setPos(c); setTimeout(function () { c.style.transition = ''; }, 320); }
  }
  document.addEventListener('pointerup', grabEnd, true); document.addEventListener('pointercancel', grabEnd, true);
  /* the size arc in the card's bottom right corner (Ethan, Dec 12 2026: two sizes only, the full counter and the small tile): a tap,
     or a drag inwards, shrinks it into the tile; the card follows the finger down as it goes. Dragged back out, it stays full size. */
  try { localStorage.removeItem('shpc_dtsz'); } catch (x) {}   /* (the old saved card size, from when the arc resized it) */
  var RZ = null;
  function setSz(c) { c.style.width = ''; c.style.height = ''; }
  document.addEventListener('pointerdown', function (e) {
    var z = e.target.closest && e.target.closest('.wov.on .dt-rsz'); if (!z || e.button > 0) return; var c = onMain(); if (!c) return;
    e.preventDefault(); e.stopPropagation(); var r = c.getBoundingClientRect();
    RZ = { id: e.pointerId, x0: e.clientX, y0: e.clientY, w0: r.width, h0: r.height, s: 1, m: 0 }; c.classList.add('dt-sizing');
    try { z.setPointerCapture(e.pointerId); } catch (x) {}
  }, true);
  document.addEventListener('pointermove', function (e) {
    if (!RZ || e.pointerId !== RZ.id) return; var c = onMain(); if (!c) { RZ = null; return; }
    var dx = e.clientX - RZ.x0, dy = e.clientY - RZ.y0; RZ.m = Math.max(RZ.m, Math.hypot(dx, dy)); if (RZ.m < 8) return;
    RZ.s = Math.max(.45, Math.min(1, Math.max((RZ.w0 + dx) / RZ.w0, (RZ.h0 + dy) / RZ.h0))); c.style.transformOrigin = '0 0'; c.style.scale = RZ.s;   /* (its top left stays put, the corner stays under the finger) */
  }, true);
  function rzEnd(e) { if (!RZ || e.pointerId !== RZ.id) return; var r = RZ; RZ = null; var c = onMain(); if (!c) return; c.classList.remove('dt-sizing'); ate = Date.now() + 300;
    if (e.type === 'pointerup' && (r.m < 8 || r.s < .92)) { shrink(); return; }
    c.style.transition = 'scale .25s ' + EASE; c.style.scale = ''; setTimeout(function () { c.style.transition = ''; c.style.transformOrigin = ''; }, 260); }
  document.addEventListener('pointerup', rzEnd, true); document.addEventListener('pointercancel', rzEnd, true);
  /* a double tap on an empty part of the card (two fingers down at once is a pinch, not a double tap) */
  var act = 0, multi = 0;
  document.addEventListener('pointerdown', function (e) { if (e.target.closest && e.target.closest('.wov.on .wp')) { if (++act > 1) { multi = 1; cTap = null; } } }, true);
  document.addEventListener('pointercancel', function () { act = Math.max(0, act - 1); if (!act) multi = 0; }, true);
  document.addEventListener('pointerup', function (e) { var mu = multi; act = Math.max(0, act - 1); if (!act) multi = 0; if (mu) cTap = null; }, true);
  document.addEventListener('pointerup', function (e) { if (multi || act) return;
    var c = e.target.closest && e.target.closest('.wov.on .wp'); if (!c || c !== onMain() || !quiet(e.target) || (TS && TS.n > 1) || Date.now() < ate) return;
    var now = Date.now();
    if (cTap && now - cTap.t < 320 && Math.hypot(e.clientX - cTap.x, e.clientY - cTap.y) < 40) { cTap = null; shrink(); return; }
    cTap = { t: now, x: e.clientX, y: e.clientY };
  }, true);
  /* pinch in (shrink) and quick swipes (tuck), with touches: a swipe still arrives while the list scrolls */
  function tDist(t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY); }
  document.addEventListener('touchstart', function (e) {
    var c = e.target.closest && e.target.closest('.wov.on .wp'); if (!c || c !== onMain() || GR) { TS = null; return; }
    if (e.touches.length === 2) { if (L) { clearTimeout(L.t); L = null; } TS = { n: 2, d0: tDist(e.touches), s: 1 }; return; }
    if (e.touches.length === 1 && !(e.target.closest('.dt-days, input, textarea, .dt-rsz'))) { var t = e.touches[0];
      var sc = e.target.closest('.wb'); TS = { n: 1, x: t.clientX, y: t.clientY, t: Date.now(), st: sc ? sc.scrollTop : 0, sc: sc }; }
  }, { passive: true, capture: true });
  document.addEventListener('touchmove', function (e) {
    if (!TS) return; if (TS.n === 2 && e.touches.length === 2) { e.preventDefault(); var c = onMain(); if (!c) return;
      TS.s = Math.max(.55, Math.min(1.06, tDist(e.touches) / TS.d0)); c.style.transformOrigin = '50% 50%'; c.style.scale = TS.s; return; }
    if (TS.n === 1 && e.touches.length > 1) TS = null;
  }, { passive: false, capture: true });
  document.addEventListener('touchend', function (e) {
    var s = TS; if (!s) return; var c = onMain();
    if (s.n === 2) { if (e.touches.length) return; TS = null; if (!c) return;
      if (s.s < .8) { shrink(); return; }
      c.style.transition = 'scale .25s ' + EASE; c.style.scale = ''; setTimeout(function () { c.style.transition = ''; c.style.transformOrigin = ''; }, 260); return; }
    TS = null; if (!c || L && L.on) return; var t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y, dt = Math.max(1, Date.now() - s.t);
    var ax = Math.abs(dx), ay = Math.abs(dy), d = Math.max(ax, ay); if (d < 70 || d / dt < .55 || dt > 450) return;   /* (a quick flick only) */
    if (ax > ay * 1.3) { if (s.sc && s.sc.scrollWidth > s.sc.clientWidth + 1) return; dock(dx > 0 ? 'r' : 'l', 'swipe'); return; }
    if (ay > ax * 1.3) { var sc = s.sc; if (sc && (sc.scrollTop !== s.st || sc.scrollHeight > sc.clientHeight + 1 && (dy < 0 ? sc.scrollTop + sc.clientHeight < sc.scrollHeight - 1 : sc.scrollTop > 0))) return;   /* (the list scrolled, or could) */
      if (dy > 0) dock('b', 'swipe'); }   /* (a swipe up does nothing: no tabs along the top) */
  }, { capture: true });
  document.addEventListener('touchcancel', function () { var s = TS; TS = null; var c = onMain(); if (s && s.n === 2 && c) { c.style.scale = ''; c.style.transformOrigin = ''; } }, { capture: true });
  /* opening: where it was moved to, and grown out of the tile or tab when it came from there (nav/shpnav.js doorsGrow) */
  (function () { var wov = document.querySelector('.wov'); if (!wov || !window.MutationObserver) return;
    new MutationObserver(function () {
      if (!wov.classList.contains('on') || wov.dataset.k !== 'doors') return; var c = liftCard(); if (!c) return;
      c.style.scale = ''; setSz(c); setPos(c);
      var g = null; try { var T = window.parent !== window && parent.SHPNav ? parent.SHPNav : window.SHPNav; g = T && T.doorsGrow ? T.doorsGrow() : null;
        if (g && window.parent !== window && window.frameElement) { var fr = frameElement.getBoundingClientRect(); g = { left: g.left - fr.left, top: g.top - fr.top, width: g.width, height: g.height }; } } catch (x) {}
      if (!g || !c.animate) return;
      requestAnimationFrame(function () { var b = c.getBoundingClientRect(); if (!b.width) return;
        c.getAnimations().forEach(function (a) { a.cancel(); }); c.style.transformOrigin = '0 0';
        var an = c.animate([{ transform: 'translate(' + (g.left - b.left) + 'px,' + (g.top - b.top) + 'px) scale(' + (g.width / b.width) + ',' + (g.height / b.height) + ')', opacity: 0, borderRadius: '24px' },
          { opacity: 1, offset: .35 }, { transform: 'none', opacity: 1 }], { duration: 480, easing: EASE });
        an.onfinish = function () { c.style.transformOrigin = ''; }; });
    }).observe(wov, { attributes: true, attributeFilter: ['class', 'data-k'] }); })();

  /* ---------- taps (on the tile and in the enlarged panel) ---------- */
  function open(m) { if (window.shpcToolOff && shpcToolOff('doors')) return; mode = m || 'main'; editing = false; paint(); if (window.shpcWidget) shpcWidget.open('doors'); }   /* (an xl tile just scrolls into view, except over an app) */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-dt]'); if (!b || !b.closest('#secDoors, .wov')) return;
    if (document.body.classList.contains('wedit')) return;
    e.preventDefault(); e.stopPropagation();
    if (Date.now() < ate) { ate = 0; return; }
    var v = b.dataset.dt.split(':'), inFace = !!b.closest('.wf');
    switch (v[0]) {
      case 's': if (knock(v[1], 1)) { paint(); float(b.dataset.dt, '+1'); vib(6); } break;
      case 'c': case 'p': if (count(v[1], 1)) { paint(); float('c:' + v[1], '+1'); float('p:' + v[1], '+1'); vib(6); } break;
      case 'm': if (v[1] === 'knock') { if (knock('knocked', -1)) { paint(); float('m:knock', '−1', 1); } break; } if (count(v[1], -1)) { paint(); float('m:' + v[1], '−1', 1); } break;
      case 'goal': if (inFace) open('goal:' + v[1]); else { mode = 'goal:' + v[1]; paint(); } break;
      case 'hist': hSel = null; if (inFace) open('hist'); else { mode = 'hist'; paint(); } break;
      case 'main': mode = 'main'; paint(); break;
      /* minimize (Ethan, Dec 11 2026): the counter becomes a small pill floating over every app (nav/shpnav.js pillMake) */
      case 'min': minimize(b); break;
      case 'tuck': dock('r', 'tap'); break;   /* (−: straight into a tab on the right edge, Ethan, Dec 12 2026) */
      case 'day': var ds = $('.dt-days', wx); keepX = ds ? ds.scrollLeft : null; hSel = v[1]; paint(); break;
      case 'edit': editing = !editing; paint(); break;
      case 'rm': var rr = b.closest('.dt-row'), id = v[1]; if (rr && rr.animate) rr.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateX(-12px)' }], { duration: 200 }).onfinish = function () { D.rows = D.rows.filter(function (r) { return r.id !== id; }); save(true); paint(); }; break;
      case 'add': var s = SUGG.filter(function (x) { return x[0] === v[1]; })[0]; if (s && !D.rows.some(function (r) { return r.id === s[0]; })) { D.rows.push({ id: s[0], l: s[1] }); save(true); paint(); } break;
      case 'gm': case 'gp': D.goals[v[1]] = Math.max(1, D.goals[v[1]] + (v[0] === 'gp' ? 1 : -1) * GSTEP[v[1]]); save(true); paint(); break;
      case 'gs': D.goals[v[1]] = +v[2]; save(true); paint(); break;
      case 'set': if (inFace) open('set:' + v[1]); else { mode = 'set:' + v[1]; paint(); } break;
      case 'sm': case 'sp': var ni = $('[data-dt-set] .dt-num', b.closest('.dt-full')); if (ni) { ni.value = Math.max(0, Math.min(999, (+ni.value || 0) + (v[0] === 'sp' ? 1 : -1))); vib(6); } break;
      case 'setok': var nf = $('[data-dt-set] .dt-num', b.closest('.dt-full')); if (nf) setTo(v[1], nf.value); mode = 'main'; paint(); break;
    }
  }, true);
  document.addEventListener('submit', function (e) {
    var sf = e.target.closest && e.target.closest('[data-dt-set]'); if (sf) { e.preventDefault(); setTo(sf.dataset.dtSet, sf.n.value); mode = 'main'; paint(); return; }
    var f = e.target.closest && e.target.closest('[data-dt-form]'); if (!f) return; e.preventDefault();
    var l = f.l.value.replace(/\s+/g, ' ').trim().slice(0, 28); if (!l) return;
    if (D.rows.some(function (r) { return r.l.toLowerCase() === l.toLowerCase(); })) { toast('Already on your counter'); return; }
    D.rows.push({ id: 'c' + Date.now().toString(36), l: l }); save(true); paint();
    var i = $('[data-dt-form] input', wx); if (i) i.focus();
  }, true);
  /* the panel closed: back to today next time */
  var wov = $('.wov'); if (wov) new MutationObserver(function () { if (!wov.classList.contains('on') && mode !== 'main') { mode = 'main'; editing = false; setTimeout(paint, 450); } }).observe(wov, { attributes: true, attributeFilter: ['class'] });

  /* a new day, another account, or the app coming back: repaint and read the account's copy */
  var today = dk();
  /* (repaint only when something changed: a new day or another account. Repainting on every return rebuilt the counter and
     re-fit the Dashboard in the first frame back from another app, a visible hitch; the account's copy repaints by itself in pull) */
  function wake() { var acc = who !== uid(), nd = dk() !== today; if (acc) { load(); pull(true); } else pull(); if (nd) today = dk(); if (acc || nd) paint(); }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) wake(); });
  addEventListener('storage', function (e) { if (e.key === 'shpd_sb' || e.key === KEY()) { load(); paint(); } });
  setInterval(function () { if (dk() !== today) { today = dk(); paint(); } }, 60e3);
  window.shpcDoors = { open: open, data: function () { return D; }, reload: function () { load(); paint(); } };
  load(); paint(); setTimeout(function () { pull(true); }, 1200);
})();
