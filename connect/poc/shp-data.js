/* Smart Home Pros accounts and data (window.SHPData).
   Every screen reads and writes through here, never straight from storage or a server.
   Accounts: email + password, with name, phone and sales division. Two places they can live:
   - SERVER (Supabase): set config.supabase.url and .key (the project's URL and its public "anon" key) and run
     connect/poc/supabase.sql once in that project. Then accounts work on every device, and the admin page sees everyone.
   - THIS DEVICE (until the server is set): the same screens, with accounts saved in this browser only (passwords hashed).
   Roles, lowest first: Rep (every new account), Manager, Admin, Owner. The owner's account is recognised by its
   email (kept here only as a SHA-256 fingerprint, the repo is public); owners control everyone's access and can make
   other owners. Managers, admins and owners see the Admin page (people and usage); only owners change access.
   FP+ numbers are still SAMPLE numbers (made up per person per day) until Pulse / Snowflake is connected.
   All calls return Promises. */
(function () {
  'use strict';
  var config = {
    beta: true,   /* the Beta pill beside the Dashboard title and the one-time Beta welcome (shp-poc.js maybeBeta): false when the app leaves beta */
    supabase: { url: 'https://clnfoxrdymusstlmiepi.supabase.co', key: 'sb_publishable_N2cKfNspCpd1emcDobTUqw_cRN0Z2_G' }        /* e.g. url: 'https://abcd1234.supabase.co', key: 'eyJ...' (the anon / publishable key, safe in a web page) */
  };
  /* window.SHPBackend (optional, loaded before this file): a host's own server in place of Supabase, e.g. Pulse on Snowflake
     (port/pulse/). It implements the same methods as SB below; when it is there, Supabase is never called. */
  var EXT = window.SHPBackend || null;
  var SERVER = function () { return !!EXT || !!(config.supabase.url && config.supabase.key); };
  /* the claude.ai artifact copy (tools/art.py): no sign-in there. It opens as an owner kept in that browser only (accounts on
     this device), so every screen can be seen without the server. ?art does the same anywhere (for testing). */
  var ART = /(^|\.)claudeusercontent\.com$/.test(location.hostname) || /[?&]art\b/.test(location.search);

  /* ---------- roles, divisions, apps ---------- */
  /* lv = what the role may do (0 rep, 1 leader, 2 admin, 3 owner); rk = seniority order
     (Rep < Manager < Area Director < Sr Manager < Regional < Sr Regional < Partner < Admin < Owner, Fast Recruit's path to progression).
     Manager = MGMT Group Leader; Area Director = the group leader who runs the office. Every level from Manager to Partner is a
     leader (lv 1); the levels above Manager are earned, so not every organization has each one. Who reports to whom is profiles.reports_to (boss): Vivint's org chart in the Snowflake app, set by an owner in the beta. */
  var ROLES = { rep: { n: 'Rep', lv: 0, rk: 0 }, manager: { n: 'Manager', lv: 1, rk: 1 }, director: { n: 'Area Director', s: 'Area Dir.', lv: 1, rk: 2 }, srmanager: { n: 'Sr Manager', lv: 1, rk: 3 },
    regional: { n: 'Regional', lv: 1, rk: 4 }, srregional: { n: 'Sr Regional', lv: 1, rk: 5 }, partner: { n: 'Partner', lv: 1, rk: 6 }, admin: { n: 'Admin', lv: 2, rk: 7 }, owner: { n: 'Owner', lv: 3, rk: 8 } };
  var ROLE_ORDER = Object.keys(ROLES);
  var DIVS = { evolution: 'Evolution', puma: 'Puma', coalition: 'Coalition', triumph: 'Triumph', corporate: 'Corporate' };   // Corporate: corporate employees, no sales division
  var TEAMS = Object.keys(DIVS).map(function (k) { return { id: k, n: DIVS[k] }; });
  var APPS = { home: 'Dashboard', pitch: 'Fast Pitch', recruit: 'Fast Recruit', pulse: 'Pulse', book: 'Conveyour' };   /* home off: the person goes straight to their app (index.html, nav/shpnav.js) */
  /* Tools (Calendar, Contacts, Door counter: cards over the open app): each one on or off per person, set by an owner in
     Admin > People. Kept in the same profiles.apps list as the apps (no database change; a missing key means on) */
  var TOOLS = { cal: 'Calendar', calls: 'Contacts', doors: 'Door counter' };
  var ALL_APPS = { home: true, pitch: true, recruit: true, pulse: true, book: true, cal: true, calls: true, doors: true };
  /* Permissions (Admin > Permissions, Ethan 2026-12-12): what each role and each division sees, switched by owners in the app.
     A rule is feature + scope ('role:<role>' or 'div:<division>') + on/off (table perm_rules, supabase.sql). No rule = the feature's
     default: on, unless its scope is listed in off (a division-only feature lists the other divisions). A person sees a feature only
     when their role AND their division allow it AND their own switch (Admin > People) is on. Owners always see everything.
     The result goes into the person's access.apps, so every place that already hides a turned-off app or Tool (Dashboard tiles,
     side bar, menus, Fast Pitch / Fast Recruit via shp_gate) follows it. To add a feature: one line here, then hide it where
     shp_gate.apps[key] === false (see fpx in pitch/index.html). */
  var RANKS = ['rep', 'manager', 'director', 'srmanager', 'regional', 'srregional', 'partner'];   /* sales ranks; admin and owner are app powers */
  var FEATS = [
    /* (Dashboard: on People's Apps switches from the start; on this list too since Dec 17 2026, so the two show the same apps. Off: the
       person goes straight to their app) */
    { g: 'Apps', k: 'home', n: 'Dashboard' }, { g: 'Apps', k: 'pitch', n: 'Fast Pitch' }, { g: 'Apps', k: 'recruit', n: 'Fast Recruit' }, { g: 'Apps', k: 'pulse', n: 'Pulse' }, { g: 'Apps', k: 'book', n: 'Conveyour' },
    { g: 'Tools', k: 'cal', n: 'Calendar' }, { g: 'Tools', k: 'calls', n: 'Contacts' }, { g: 'Tools', k: 'doors', n: 'Door counter' },
    { g: 'Dashboard', k: 'ann', n: 'Announcements' },
    { g: 'Dashboard', k: 'res', n: 'Resources' },
    /* inside an app or a Tool (in: its key): rows at the top of its drop-down (Ethan 2026-12-12). PreView and Bird's-eye view were one
       switch, fpx: until their own rule is set, each follows fpx's (INH), so nothing changed for anyone when they were split */
    { in: 'pitch', k: 'fp3d', n: '3D Home' }, { in: 'pitch', k: 'fpbe', n: 'Bird’s-eye view' },
    { in: 'pitch', k: 'fpsoc', n: 'Shareable content', d: 'Selling posts' },
    { in: 'recruit', k: 'frsoc', n: 'Shareable content', d: 'Recruiting posts' },
    { in: 'res', k: 'res_apps', n: 'App Downloads' }, { in: 'res', k: 'res_docs', n: 'Documents' }, { in: 'res', k: 'res_comp', n: 'Compliance' },
    { in: 'res', k: 'res_hs', n: 'Health & Safety' }, { in: 'res', k: 'res_hr', n: 'HR' },
    { in: 'res', k: 'resedit', n: 'Add and edit resources', d: 'Admins and owners to start', off: RANKS.map(function (r) { return 'role:' + r; }) },
    /* Edit mode (nav/editmode.js, Ethan 2026-12-15): admins and owners only (the server refuses anyone else, supabase/edit-mode.sql), so the
       rank columns stay off; owners can turn it off for the Admins column or for one admin */
    /* Feedback (nav/editmode.js, Ethan 2026-12-15): tap a spot and leave a specific comment; managers and up to start, owners switch it
       on for single reps in their People card (server: shp_perm('comments', ['role:rep']) in supabase/comments.sql) */
    /* three switches (Ethan 2026-12-17): `fb` General feedback = the first Feedback, a form about the app as a whole (everyone to start;
       off and without Page comments, every Feedback link is gone: nav/shpnav.js fbSync, html.shp-nofb); `comments` Page comments = tap a
       spot and comment on it (with `fb` its top bar also offers General); `editmode` Send to Claude = owners only to start: off for every
       rank and for the Admins column, an owner switches it on for the Admins column or for one admin (the server refuses the ranks) */
    { g: 'Feedback', k: 'fb', n: 'General feedback', d: 'The Feedback form: ideas and problems about the app as a whole' },
    { g: 'Feedback', k: 'comments', n: 'Page comments', d: 'Tap any spot and leave a comment on it. Managers and up to start', off: ['role:rep'] },
    { g: 'Feedback', k: 'editmode', need: 'comments', n: 'Send to Claude', d: 'Turn a comment into a change Claude makes. Needs Page comments. Owners only to start', off: RANKS.concat(['admin']).map(function (r) { return 'role:' + r; }) },
    /* Feedback push (Ethan 2026-12-18): a lock-screen notification when someone sends the form or leaves a page comment. Owners only to
       start; the server only ever sends it to admins and owners (the people who may read feedback) and keeps the same off list
       (shp_feat_off in supabase/feedback-push.sql). Each of them can turn it off in Settings > Feedback (shpc_fbpush '0') */
    { g: 'Feedback', k: 'fbpush', n: 'Feedback push', d: 'A notification on your lock screen when someone leaves feedback. Admins and owners only; owners to start', off: RANKS.concat(['admin']).map(function (r) { return 'role:' + r; }) },
    { in: 'cal', k: 'caladd', n: 'Add to calendar' },
    /* content editors (Ethan 2026-12-30): corporate staff keep the calendar and the announcements up to date without being admins. Off for every
       rank, on for the Admins column; an owner turns one on for a person (server: shp_cal_all / shp_ann_all in supabase/content-editors.sql) */
    { in: 'cal', k: 'calall', n: 'Manage the whole calendar', d: 'Add, edit and delete events for everyone. Admins and owners to start', off: RANKS.map(function (r) { return 'role:' + r; }) },
    /* Contacts > Corporate (connect/contacts.js, Ethan 2026-12-16): edit a team's name, numbers (call only / text only), emails, keys to press,
       description and website, add or remove teams, and drag them into the order everyone sees. Admins and owners to start (server:
       shp_perm('ccedit', ranks) in supabase/corp-contacts.sql) */
    { in: 'calls', k: 'ccedit', n: 'Edit corporate contacts', d: 'Admins and owners to start', off: RANKS.map(function (r) { return 'role:' + r; }) },
    { in: 'ann', k: 'annpost', n: 'Post announcements', off: ['role:rep'] },
    { in: 'ann', k: 'annall', n: 'Manage all announcements', d: 'Post to everyone, edit, hide and delete any. Admins and owners to start', off: RANKS.map(function (r) { return 'role:' + r; }) },
    /* made for one division or role (Admin > Permissions lists these under "Made for a division or role" so they can be tracked):
       for = who it was made for; off = where it starts off. Add every new personalization here. */
    { g: 'Made for a division or role', k: 'rcalc', n: 'Recruiter override calculator', app: 'recruit', for: 'Evolution', off: ['div:puma', 'div:coalition', 'div:triumph', 'div:corporate'], wip: 1 },
    /* not a personalization, only not out yet (Ethan 2026-12-12): Fast Recruit's coming-soon sections, all at once. It sits at the top of
       Fast Recruit's drop-down (in:), so a coming-soon section added later starts hidden from the ranks; each one also has its own switch. */
    { in: 'recruit', k: 'frsoon', n: 'All coming-soon sections', off: RANKS.map(function (r) { return 'role:' + r; }) }
  ];
  /* pages inside an app (Admin > Permissions, the drop-down under each app): key fp_<page> for Fast Pitch (pitch/index.html go()),
     fr_<section> for Fast Recruit (recruit/proto.json sections; recruit/src hides them like coming-soon sections). No rule = on. */
  var FP_PAGES = [['hub', 'Smart Hub Pro'], ['dbcp', 'Doorbell Camera Pro'], ['ocp', 'Outdoor Camera Pro'], ['therm', 'Thermostat'],
    ['about', 'About'], ['videos', 'Videos'], ['awards', 'Awards'], ['sign', 'Yard Sign'], ['packages', 'Packages'], ['pricing', 'Pricing Options'], ['protection', 'Protection Plans'],
    ['playback', 'Video Plans'], ['monitoring', 'Monitoring'], ['comparisons', 'Comparison'], ['history', 'History'], ['install', 'Professional Installation'], ['verify', 'Verify a Rep'],
    ['nrg', 'NRG'], ['reviews', 'Reviews'], ['compat', 'Compatibility'], ['buyouts', 'Buyouts'], ['military', 'Military'], ['moves', 'Moves'], ['social', 'Social'], ['psa', 'PSA'], ['ai', 'AI Technologies']];
  function pageKey(app, id) { return ((app === 'pitch' ? 'fp_' : 'fr_') + String(id).toLowerCase().replace(/[^a-z0-9]+/g, '_')).slice(0, 24); }
  function featDef(f, s) { var x = FEATS.filter(function (y) { return y.k === f; })[0]; return !(x && x.off && x.off.indexOf(s) >= 0); }
  var INH = { fpbe: 'fpx' };   /* (a split switch: its old one's rules until it has its own) */
  /* Fast Recruit's coming-soon sections (recruit/proto.json `ph`; guard permission_switches_sync_and_work keeps this list in step). Each
     has its own switch; "All coming-soon sections" (frsoon) is all of them at once (Ethan 2026-12-17: the two did not follow each
     other). For a rank or a division a section follows frsoon until it has a rule of its own; frsoon shows on only when every one is
     on; a tap on frsoon sets them all (setPerm). A coming-soon section added later starts wherever frsoon is. */
  var SOON = [].map(function (x) { return pageKey('recruit', x); });
  /* None in this build since Dec 28 2026 (Ethan: unreleased pages live only in the Design Hub's Not published version). With nothing to switch
     the "All coming-soon sections" row goes too. GONE = the sections taken out: their rules stay in perm_rules, this build only skips them
     (refreshPerms). To bring a section back: move it from GONE to SOON. */
  var GONE = ['vs-pest-control', 'vs-solar', 'vs-life-insurance', 'swag', 'competitions', 'actual-earnings', 'pro-highlights'].map(function (x) { return pageKey('recruit', x); });
  GONE.push('fppv');   /* PreView (Ethan 2026-12-29): only in the Not published version */
  if (!SOON.length) { FEATS = FEATS.filter(function (x) { return x.k !== 'frsoon'; }); GONE.push('frsoon'); }
  GONE.push('forum', 'fmpost', 'fmdel');   /* (the Forum left the live app Dec 29 2026, Ethan; its switches and rules stay stored. Its data functions below stay too, for the Dev Branch and the Snowflake port) */
  function isSoon(k) { return SOON.indexOf(k) >= 0; }
  /* the switch this one sits inside: turned off, everything inside it is off too (an app's pages, a Tool's own switches) */
  function parentOf(k) { var x = FEATS.filter(function (y) { return y.k === k; })[0]; return x ? x.in || x.need || null : /^fp_/.test(k) ? 'pitch' : /^fr_/.test(k) ? 'recruit' : null; }
  function permDef(R, f, s) { var v = INH[f] && R && R[INH[f] + '|' + s]; if (typeof v === 'boolean') return v;
    if (isSoon(f) && !/^user:/.test(s)) { v = R && R['frsoon|' + s]; return typeof v === 'boolean' ? v : featDef('frsoon', s); } return featDef(f, s); }
  function permOn(R, f, s) { var v = R && R[f + '|' + s]; return typeof v === 'boolean' ? v : permDef(R, f, s); }
  /* what a person gets from their rank (or the Admins column) and division alone, before their own settings */
  function permBase(R, m, k) {
    var pw = powerOf(m), rk = rankOf(m); if (pw === 'owner') return true; if (pw === 'admin') return permOn(R, k, 'role:admin');
    return !(rk && !permOn(R, k, 'role:' + rk)) && !(m.team && !permOn(R, k, 'div:' + m.team)); }
  /* (in place, so the screens holding this person see the change; access.own keeps the person's own switches) */
  /* Admin and Owner are app powers, separate from sales rank (Ethan 2026-12-12: he is Owner and also an Area Director in Evolution).
     Owner power: everything. Admin power: the Admins column ('role:admin'), whatever their rank or division. Everyone else: their
     sales rank AND their division. rank / power come from the person when the data has them (role tiers work), else from role. */
  var POWERS = { admin: 1, owner: 1 };
  function rankOf(m) { return m.rank || (POWERS[m.role] ? null : m.role); }
  function powerOf(m) { return m.power || (POWERS[m.role] ? m.role : null); }
  function applyPerms(m) {
    if (!m) return m; if (!m.access.own) m.access.own = Object.assign({}, m.access.apps);
    var R = get('perms', null) || {}, a = Object.assign({}, m.access.own), blk = {}, pw = powerOf(m), rk = rankOf(m);
    /* every catalogued feature, plus any page that has a rule (pages are on unless a rule says otherwise) */
    var keys = FEATS.map(function (x) { return x.k; }).concat(SOON); Object.keys(R).forEach(function (k) { var f = k.split('|')[0]; if (keys.indexOf(f) < 0) keys.push(f); });
    if (pw !== 'owner') keys.forEach(function (k) {
      var r, d = false, u = R[k + '|user:' + m.id];   /* (the owner's setting for this one person wins over rank and division) */
      if (typeof u !== 'boolean' && isSoon(k)) u = R['frsoon|user:' + m.id];   /* (set for them before the sections had their own answer) */
      if (typeof u === 'boolean') { r = !u; if (r) { a[k] = false; blk[k] = 'user'; } else if (a[k] !== false) a[k] = true; return; }
      if (pw === 'admin') r = !permOn(R, k, 'role:admin');
      else { r = !!rk && !permOn(R, k, 'role:' + rk); d = !!m.team && !permOn(R, k, 'div:' + m.team); }
      if (r || d) { a[k] = false; blk[k] = r && d ? 'both' : r ? 'role' : 'div'; }
      else if (a[k] !== false) a[k] = true;   /* (said out loud, so the apps don't fall back to their old role checks: frsoon) */ });
    if (pw !== 'owner') {
      /* "All coming-soon sections" is on only when every coming-soon section is (each one carries its own answer) */
      a.frsoon = SOON.every(function (k) { return a[k] !== false; }); if (!a.frsoon && !blk.frsoon) blk.frsoon = 'role';
      /* inside something that is off: off too (Fast Pitch off -> its pages, 3D Home...; Forum off -> Post and comment; twice for two levels) */
      for (var n = 0; n < 2; n++) keys.forEach(function (k) { var p = parentOf(k); if (p && a[p] === false && a[k] !== false) { a[k] = false; blk[k] = blk[k] || 'in'; } });
    }
    m.access.apps = a; m.access.ruled = blk; return m;
  }
  /* what a role can do (apps are set per person by the owner) */
  function caps(role) { var lv = (ROLES[role] || ROLES.rep).lv; return { widgets: true, people: true, post: lv >= 1, usage: lv >= 1, perms: lv >= 3 }; }
  /* the owner's email, as its SHA-256 fingerprint */
  var OWNER = ['09648ebf18df10eea0f01624ed81ab5574b720680ddfd3777d90d800c610f388'];
  function sha(t) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)).then(hex); }
  function ownerEmail(email) { return sha(cleanEmail(email)).then(function (h) { return OWNER.indexOf(h) >= 0; }); }

  /* ---------- storage on this device ---------- */
  var NS = 'shpd_';
  function get(k, d) { try { var v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function put(k, v) { try { if (v == null) localStorage.removeItem(NS + k); else localStorage.setItem(NS + k, JSON.stringify(v)); } catch (e) {} }
  put('cfg', SERVER() && !ART && !EXT ? { url: config.supabase.url, key: config.supabase.key } : null);   /* for the apps' SHPPrefs (nav/shpnav.js): your settings on every device */

  /* ---------- dates (local, weeks start Monday) ---------- */
  function dayNum(d) { d = d || new Date(); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); }
  function fromDay(n) { var u = new Date(n * 864e5); return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate()); }
  var TODAY = dayNum(), WK0 = TODAY - (new Date().getDay() + 6) % 7;   /* this week's Monday */

  /* ---------- sample FP+ numbers: the same person on the same day always gets the same number ---------- */
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rnd(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function skill(uid) { return .55 + rnd(hash(uid + 'skill'))() * 1.1; }
  function fpDay(uid, n) {
    var d = fromDay(n), r = rnd(hash(uid + ':' + n)), k = skill(uid);
    if (d.getDay() === 0) return 0;                                        /* Sundays off */
    var a = r(), b = r(), v = Math.round(a * b * 8 * k + r() * 1.6 * k);
    if (n === TODAY) { var h = new Date().getHours(); v = Math.round(v * (.5 + .5 * Math.max(0, Math.min(1, (h - 9) / 11)))); }   /* today fills in through the day */
    return v;
  }
  function sum(uid, a, b) { var s = 0; for (var n = a; n <= b; n++) s += fpDay(uid, n); return s; }
  function periodStarts() { var t = fromDay(TODAY), dow = (t.getDay() + 6) % 7; return { wtd: TODAY - dow, mtd: dayNum(new Date(t.getFullYear(), t.getMonth(), 1)), ytd: dayNum(new Date(t.getFullYear(), 0, 1)) }; }
  var CACHE = {};
  function statsFor(uid) {
    var c = CACHE[uid]; if (c && c.day === TODAY) return c;
    var p = periodStarts(), days = [];
    for (var n = TODAY - 29; n <= TODAY; n++) days.push({ d: n, v: fpDay(uid, n) });
    return (CACHE[uid] = { day: TODAY, uid: uid, today: fpDay(uid, TODAY), wtd: sum(uid, p.wtd, TODAY), mtd: sum(uid, p.mtd, TODAY), ytd: sum(uid, p.ytd, TODAY), lastWtd: sum(uid, p.wtd - 7, TODAY - 7), days: days, demo: true });
  }

  /* ---------- a stored profile row -> the person the screens use ---------- */
  function norm(r) {
    if (!r) return null;
    var role = ROLES[r.role] ? r.role : 'rep', apps = Object.assign({}, ALL_APPS, r.apps || {});
    /* the founding owner can look at the app as a rep, manager or admin (this device only; the server still knows them as owner) */
    var real = role, founder = real === 'owner' && !r.promoted, canView = founder || (ART && real === 'owner'), va = canView ? get('viewas', null) : null;   /* (the artifact's own owner is Ethan too) */
    if (va && ROLES[va] && va !== real) role = va;
    /* ...and as any division sees it, as can admins and other owners (this device only too: the saved division and the server's division scope never change) */
    var rdiv = r.division || '', canDiv = canView || real === 'admin' || real === 'owner', vd = canDiv ? get('viewdiv', null) : null; vd = vd && vd.u === r.id ? vd.d : null;   /* (kept with the account it is for: other admins in a list keep their own division) */
    var div = vd && DIVS[vd] ? vd : rdiv;
    if (founder) apps = Object.assign({}, ALL_APPS);   /* (the founding owner always has every app) */
    /* rank: the sales rank (Rep to Partner); power: the app power ('' | 'admin' | 'owner'), set apart since an owner can also be an Area Director */
    var power = ROLES[real] && ROLES[real].lv >= 2 ? real : '', rank = !power ? real : ROLES[r.rank] && ROLES[r.rank].lv < 2 ? r.rank : 'rep';
    /* (View as: the previewed role decides both, or an owner viewing as a Rep still had owner power and saw every switched-off feature) */
    if (role !== real) { if (ROLES[role].lv >= 2) power = role; else { power = ''; rank = role; } }
    return { realRole: real, viewAs: role !== real ? role : null, rank: rank, rankName: ROLES[rank].n, power: power, canView: canView, canDiv: canDiv, id: r.id, n: r.name || r.email || 'New user', email: r.email || '', phone: r.phone || '', badge: r.badge || '', team: div, teamName: DIVS[div] || '', realTeam: rdiv, viewDiv: div !== rdiv ? div : null,
      role: role, roleName: ROLES[role].n, access: { role: role, apps: apps, caps: caps(role) }, av: r.avatar || '', disabled: !!r.disabled, founder: founder,
      boss: r.reports_to || null, created: r.created_at ? Date.parse(r.created_at) : null, lastSeen: r.last_seen ? Date.parse(r.last_seen) : null, watch: r.watch || [] };
  }
  var BADGE = /^[A-Za-z0-9-]{3,20}$/;   /* Vivint badge ID: letters, numbers and dashes */
  function err(m) { var e = new Error(m); e.shp = 1; return e; }
  /* what to tell someone when something didn't work: say(error, 'Couldn’t save'). The app's own plain messages pass; no signal says so;
     a raw system message is never shown (it goes in the log that rides along with feedback and crash reports) */
  var RAWM = /[_{}"=<>]|error \d|violates|relation|column|constraint|schema|function|syntax|not allowed|JWT|token|undefined|null|is not (a|an|defined)\b|timeout|failed|invalid input|fetch|duplicate key|denied|server error|upstream|gateway|unavailable|quota/i;
  function say(x, t) {
    var m = String((x && x.message) || '');
    if (navigator.onLine === false || /^No connection|^Load failed|failed to fetch|networkerror|network connection/i.test(m)) return 'No signal. Try again.';
    if (/this hour/i.test(m)) return 'That is a lot this hour. Try again later.';
    if (m && !RAWM.test(m)) return m;
    if (m) try { console.warn(t + ': ' + m); } catch (e) {}
    return t + '. Try again.';
  }
  function cleanEmail(e) { return String(e || '').trim().toLowerCase(); }
  /* accounts are for Vivint people: a Vivint or Smart Home Pros work email (also enforced by the database, supabase.sql) */
  var WORK = /^[^@\s]+@(vivint|smarthomepros)\.com$/;
  function workEmail(e) { return WORK.test(cleanEmail(e)); }
  var WORK_MSG = 'Use your Vivint email (@vivint.com or @smarthomepros.com)';
  /* names: first AND last are required (Ethan, 2026-12-16). The database keeps one name column, "First Last" (Pulse / Okta fills it
     whole later), so the first word is the first name and the rest is the last name. */
  function sq(v) { return String(v || '').trim().replace(/\s+/g, ' '); }
  function nameParts(n) { n = sq(n); if (n.indexOf('@') >= 0) n = '';   /* (no name saved: the app shows the email instead) */
    var i = n.indexOf(' '); return i < 0 ? { f: n, l: '' } : { f: n.slice(0, i), l: n.slice(i + 1) }; }
  function joinName(f, l) { return (sq(f) + ' ' + sq(l)).trim(); }
  function nameCheck(f, l) {
    f = sq(f); l = sq(l);
    if (!/[A-Za-z\u00C0-\u024F]/.test(f)) return 'Enter your first name';
    if (f.indexOf(' ') >= 0 && !l) return 'Put your last name in its own box';
    if (!/[A-Za-z\u00C0-\u024F]/.test(l)) return 'Enter your last name';
    if (joinName(f, l).length > 60) return 'That name is too long';
    return '';
  }
  /* a first-name-only account: the name its Vivint email suggests (first.last@vivint.com, case-insensitive, numbers dropped), or null
     when the email doesn't fit or its first part isn't their first name (the saved name can also be the last name: "Spiegel") */
  function capWord(w) { return w.split(/([-'])/).map(function (x) { return x && /[a-z]/i.test(x) ? x.charAt(0).toUpperCase() + x.slice(1).toLowerCase() : x; }).join(''); }
  function nameGuess(name, email) {
    var p = nameParts(name); if (p.l) return null;
    var seg = String(email || '').toLowerCase().split('@')[0].split('.').map(function (x) { return x.replace(/\d+$/, ''); }).filter(Boolean);
    if (seg.length < 2 || seg.some(function (x) { return !/^[a-z][a-z'-]*$/.test(x); })) return null;
    var fe = seg[0], le = seg.slice(1).join(' '); if (le.length < 2 || /^(vivint|smarthomepros|shp|sales|rep)$/.test(le)) return null;
    var n = p.f.toLowerCase();
    if (!n || n === fe) return { f: p.f || capWord(fe), l: seg.slice(1).map(capWord).join(' ') };
    if (n === le) return { f: capWord(fe), l: p.f };
    if (n === fe + le.replace(/ /g, '')) return { f: capWord(fe), l: seg.slice(1).map(capWord).join(' ') };   /* typed as one word: "MarioAguirre" */
    return null;
  }
  function checkUp(f) {
    if (f.first != null || f.last != null) { var nm = nameCheck(f.first, f.last); if (nm) return nm; f.name = joinName(f.first, f.last); }
    else if (!nameParts(f.name).l) return 'Enter your first and last name';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail(f.email))) return 'Enter a valid email';
    if (!workEmail(f.email) && B0() !== SB) return WORK_MSG;   /* (with the server, the database decides: it also lets in the few outside emails an owner allowed, supabase/outside-emails.sql) */
    if (String(f.phone || '').replace(/\D/g, '').length < 10) return 'Enter a 10 digit phone number';
    if (!DIVS[f.division]) return 'Pick your sales division';
    if (!BADGE.test(String(f.badge || '').trim())) return 'Enter your Vivint badge ID';
    return '';
  }

  /* =====================================================================================================================
     BACKEND 1: this device (until the server is set)
     ===================================================================================================================== */
  function hex(buf) { return [].map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  var LOCAL = {
    users: function () { return get('users', {}); },
    save: function (u) { put('users', u); },
    row: function (id) { var u = LOCAL.users()[id]; if (!u) return null; var r = Object.assign({}, u); delete r.pw; delete r.salt; return r; },
    signUp: function (f) {
      var u = LOCAL.users(), email = cleanEmail(f.email);
      if (Object.keys(u).some(function (k) { return u[k].email === email; })) return Promise.reject(err('That email already has an account. Sign in instead.'));
      var id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      return ownerEmail(email).then(function (own) {
        var x = [null, own]; u = LOCAL.users();
        u[id] = { id: id, email: email, name: f.name.trim(), phone: f.phone.trim(), badge: String(f.badge || '').trim().toUpperCase(), division: f.division, role: x[1] ? 'owner' : 'rep',
          apps: f.division === 'corporate' && !x[1] ? { home: false, pitch: true, recruit: false, pulse: false, book: false } : Object.assign({}, ALL_APPS),   /* (Corporate: Fast Pitch only to start, as supabase.sql) */
          disabled: false, watch: [], created_at: new Date().toISOString(), last_seen: null };
        LOCAL.save(u); put('sess', id); return { me: LOCAL.row(id) };
      });
    },
    /* no server, nothing to email a code from: the email alone opens the account kept on this device */
    signIn: function (email) {
      var u = LOCAL.users(), e = cleanEmail(email), id = Object.keys(u).filter(function (k) { return u[k].email === e; })[0];
      if (!id) { var x = err('No account with this email on this device yet. Create one below.'); x.noacct = 1; return Promise.reject(x); }
      put('sess', id); return LOCAL.fix(id).then(function (r) { return { me: r }; });
    },
    restore: function () { var id = get('sess', null) || (ART ? LOCAL.artMe() : null); return id ? LOCAL.fix(id) : Promise.resolve(null); },
    artMe: function () {
      var u = LOCAL.users(), id = 'art-owner';
      if (!u[id]) { u[id] = { id: id, email: 'owner@artifact.local', name: 'Owner', phone: '', division: 'evolution', role: 'owner', promoted: true, apps: Object.assign({}, ALL_APPS),
        disabled: false, watch: [], created_at: new Date().toISOString(), last_seen: null }; LOCAL.save(u); }
      put('sess', id); return id;
    },
    /* the owner's email is always an owner; an owner nobody promoted (the old first-account rule) becomes a Rep; Standard (gone) is now Rep */
    fix: function (id) {
      var u = LOCAL.users(); if (!u[id]) return Promise.resolve(null);
      return ownerEmail(u[id].email).then(function (own) {
        var role = own ? 'owner' : (u[id].role === 'owner' && !u[id].promoted) || !ROLES[u[id].role] ? 'rep' : u[id].role;
        if (role !== u[id].role || (own && u[id].disabled)) { u[id].role = role; if (own) { u[id].disabled = false; u[id].promoted = false; } LOCAL.save(u); }
        return LOCAL.row(id);
      });
    },
    signOut: function () { put('sess', null); return Promise.resolve(); },
    verify: function () { return Promise.reject(err('Not available yet')); },
    rows: function () { var u = LOCAL.users(); return Promise.resolve(Object.keys(u).map(LOCAL.row)); },
    setApps: function (id, apps) { return LOCAL.update(id, { apps: apps }).then(function (r) { return r.apps; }); },
    update: function (id, patch) { var u = LOCAL.users(); if (!u[id]) return Promise.reject(err('Not found')); if (!u[id].rank && ROLES[u[id].role] && ROLES[u[id].role].lv < 2) u[id].rank = u[id].role; Object.assign(u[id], patch); if (ROLES[u[id].role] && ROLES[u[id].role].lv < 2) u[id].rank = u[id].role; if ('role' in patch) u[id].promoted = patch.role === 'owner'; LOCAL.save(u); return Promise.resolve(LOCAL.row(id)); },
    events: function (list) { var a = get('use', []); a = a.concat(list); if (a.length > 5000) a = a.slice(-5000); put('use', a); return Promise.resolve(); },
    usageRows: function () { return Promise.resolve(get('use', []).filter(function (e) { return e.t > Date.now() - 31 * 864e5; }).map(function (e) { return { u: e.u, d: dayNum(new Date(e.t)), a: e.a, n: 1 }; })); },
    anns: function () { return Promise.resolve(get('ann2', [])); },
    upload: function (f) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(err('Couldn’t read ' + (f.name || 'that file'))); }; r.readAsDataURL(f.blob || f); }); },
    post: function (a) { var l = get('ann2', []); a.id = 'a' + Date.now(); a.created_at = new Date().toISOString(); l.push(a); put('ann2', l); return Promise.resolve(a); },
    annEdit: function (id, patch) { var l = get('ann2', []), a = l.filter(function (x) { return String(x.id) === String(id); })[0]; if (!a) return Promise.reject(err('That announcement is gone')); Object.assign(a, patch); put('ann2', l); return Promise.resolve(a); },
    annDel: function (id) { put('ann2', get('ann2', []).filter(function (x) { return String(x.id) !== String(id); })); return Promise.resolve(); },
    /* Recently deleted (this device only without a server): t 'ann' | 'cal' | 'cc'; on = move there, else restore */
    trash: function (t, id, on) { var k = { ann: 'ann2', cal: 'cal', cc: 'ccl' }[t], l = get(k, []), x = l.filter(function (r) { return String(r.id) === String(id); })[0];
      if (!x && t === 'cc' && on) { x = { id: id, data: {}, ord: 0 }; l.push(x); }   /* (a built-in team nobody had changed yet) */
      if (!x) return Promise.reject(err('That one is gone')); x.deleted_at = on ? new Date().toISOString() : null; if (t === 'cc') x.hidden = false; put(k, l); return Promise.resolve(String(id)); },
    socs: function () { return Promise.resolve(get('soc', [])); },
    socPost: function (a) { var l = get('soc', []); a.id = 's' + Date.now(); a.created_at = new Date().toISOString(); l.push(a); put('soc', l); return Promise.resolve(a); },
    socDel: function (id) { put('soc', get('soc', []).filter(function (x) { return x.id !== id; })); return Promise.resolve(); },
    socLay: function () { return Promise.resolve(get('soclay', {})); },
    /* (the private claude.ai copy has no server: it reads the list tools/artifact-sync.sh puts beside it, connect/res/resources.json) */
    resList: function () { var l = get('resl', null); if (l || !/(^|\.)claudeusercontent\.com$/.test(location.hostname)) return Promise.resolve(l || []);
      return fetch('connect/res/resources.json').then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }); },
    resSave: function (a) { var l = get('resl', null) || get('res', []), o = a.id ? l.filter(function (x) { return x.id === a.id; })[0] : null;
      if (o) { o.data = a.data; o.ord = a.ord; o.updated_at = new Date().toISOString(); } else { o = { id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), sec: a.sec, kind: a.kind, data: a.data, ord: a.ord, updated_at: new Date().toISOString() }; l.push(o); }
      put('resl', l); return Promise.resolve(o); },
    resDel: function (id) { put('resl', (get('resl', null) || get('res', [])).filter(function (x) { return x.id !== id; })); return Promise.resolve(); },
    /* Contacts > Corporate without a server: the teams come from a file beside the page with this device's edits ('ccl':
       [{ id, data, ord, hidden }]) laid over them. The private claude.ai copy reads the list tools/artifact-sync.sh puts beside it
       (connect/res/contacts.json); anywhere else (local testing) it is the placeholder list connect/contacts-sample.json. */
    ccList: function () { var f = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw 0; return r.json(); }); };
      return (/(^|\.)claudeusercontent\.com$/.test(location.hostname) ? f('connect/res/contacts.json') : Promise.reject(0)).then(null, function () { return f('connect/contacts-sample.json'); })
        .then(function (b) { return Array.isArray(b) ? b : []; }, function () { return []; }).then(function (b) { var by = {}, out = b.slice(); out.forEach(function (x, i) { by[x.id] = i; });
          get('ccl', []).forEach(function (x) { if (x.id in by) { var o = out[by[x.id]]; out[by[x.id]] = Object.assign({}, x, { data: x.data && x.data.n ? x.data : o.data }); } else out.push(x); }); return out; }); },
    ccSave: function (rows) { var l = get('ccl', []), by = {}; l.forEach(function (x) { by[x.id] = x; });
      rows.forEach(function (r) { by[r.id] = { id: r.id, data: r.data, ord: r.ord, hidden: !!r.hidden, deleted_at: by[r.id] ? by[r.id].deleted_at || null : null, updated_at: new Date().toISOString() }; });
      put('ccl', Object.keys(by).map(function (k) { return by[k]; })); return Promise.resolve(); },
    cals: function () { return Promise.resolve(get('cal', [])); },
    /* permissions (this device only without a server): [{ feature, scope, allowed }] */
    perms: function () { return Promise.resolve(get('permrules', [])); },
    permSet: function (f, sc, on) { var l = get('permrules', []).filter(function (x) { return !(x.feature === f && x.scope === sc); }); if (on != null) l.push({ feature: f, scope: sc, allowed: !!on, updated_at: new Date().toISOString(), updated_by: me ? me.id : null }); put('permrules', l); return Promise.resolve(); },
    /* usage insights from this device's own record (nav/shpnav.js SHPTrack keeps it in shpd_ev when there is no server) */
    insights: function (days) { return Promise.resolve(insightsOf(get('ev', []), days)); },
    /* social shares on this device (shpd_soshare) */
    socShare: function (a) { var l = get('soshare', []); a.u = me ? me.id : ''; a.name = me ? me.name : ''; a.at = new Date().toISOString(); l.push(a); put('soshare', l.slice(-500)); return Promise.resolve(); },
    socStats: function (days) { var from = Date.now() - (days || 30) * 864e5; return Promise.resolve(socStatsOf(get('soshare', []).filter(function (x) { return Date.parse(x.at) >= from; }))); },
    /* the Door counter on this device (connect/doors.js keeps it in shpc_dt_<user>), the same shape as shp_doors_insights */
    doorStats: function (days) { var o = null; try { o = JSON.parse(localStorage.getItem('shpc_dt_' + (me ? me.id : 'me')) || localStorage.getItem('shpc_dt_me') || 'null'); } catch (e) {}
      return Promise.resolve(me && o ? doorStatsOf([{ u: me.id, v: o }], days) : []); },
    calPost: function (a) { var l = get('cal', []); a.id = 'c' + Date.now(); a.created_at = new Date().toISOString(); l.push(a); put('cal', l); return Promise.resolve(a); },
    calEdit: function (id, patch) { var l = get('cal', []), a = l.filter(function (x) { return String(x.id) === String(id); })[0]; if (!a) return Promise.reject(err('That event is gone')); Object.assign(a, patch); put('cal', l); return Promise.resolve(a); },
    calDel: function (id) { put('cal', get('cal', []).filter(function (x) { return String(x.id) !== String(id); })); return Promise.resolve(); },
    calKey: function () { return Promise.resolve(null); },   /* (no private calendar feed without a server) */
    socLaySave: function (lib, o) { var l = get('soclay', {}); l[lib] = o; put('soclay', l); return Promise.resolve(); },
    /* forum (this device only without a server): { p: posts, c: comments, v: votes, r: reports, n: next id } */
    fm: function () { var f = get('fm', null); return f && f.p ? f : { p: [], c: [], v: [], r: [], n: 1 }; },
    fmList: function () { var f = LOCAL.fm(); return Promise.resolve({ posts: f.p.slice(), votes: f.v.filter(function (x) { return x.user_id === me.id; }) }); },
    fmThread: function (id) { var f = LOCAL.fm(); return Promise.resolve({ post: f.p.filter(function (x) { return x.id === id; })[0] || null, comments: f.c.filter(function (x) { return x.post === id; }), votes: f.v.filter(function (x) { return x.user_id === me.id; }) }); },
    /* personal contacts: this device's own copy is the store (connect/contacts.js), nothing to sync to */
    pcPull: function () { return Promise.resolve(null); }, pcPush: function () { return Promise.resolve(null); },
    /* rep locations (nav/shpnav.js SHPWhere keeps them in shpd_where without a server) */
    /* What's new entries deleted for everyone (no server: this device's list) */
    wnHidden: function () { return Promise.resolve((get('wnhid', []) || []).map(function (k) { return { k: k }; })); },
    wnHide: function (k) { var l = get('wnhid', []) || []; if (l.indexOf(k) < 0) l.push(k); put('wnhid', l); return Promise.resolve(); },
    wnUnhide: function (k) { put('wnhid', (get('wnhid', []) || []).filter(function (x) { return x !== k; })); return Promise.resolve(); },
    locs: function () { var m = get('where', {}) || {}; return Promise.resolve(Object.keys(m).map(function (k) { return Object.assign({ user_id: k }, m[k]); })); },
    fmPost: function (row) { var f = LOCAL.fm(); row.id = f.n++; row.created_at = new Date().toISOString(); row.score = 0; row.comments = 0; f.p.push(row); put('fm', f); return Promise.resolve(row); },
    fmComment: function (row) { var f = LOCAL.fm(), po = f.p.filter(function (x) { return x.id === row.post; })[0]; if (!po) return Promise.reject(err('That post is gone'));
      row.id = f.n++; row.created_at = new Date().toISOString(); row.score = 0; f.c.push(row); po.comments = (po.comments || 0) + 1; put('fm', f); return Promise.resolve(row); },
    fmVote: function (kind, id, v) { var f = LOCAL.fm(), t = (kind === 'post' ? f.p : f.c).filter(function (x) { return x.id === id; })[0]; if (!t) return Promise.reject(err('That is gone'));
      var old = f.v.filter(function (x) { return x.user_id === me.id && x.kind === kind && x.target === id; })[0], was = old ? old.v : 0;
      f.v = f.v.filter(function (x) { return x !== old; }); if (v) f.v.push({ user_id: me.id, kind: kind, target: id, v: v, created_at: new Date().toISOString() }); t.score = (t.score || 0) + v - was; put('fm', f); return Promise.resolve(); },
    fmDel: function (kind, id) { var f = LOCAL.fm(), gone = [];
      if (kind === 'post') { f.p = f.p.filter(function (x) { return x.id !== id; }); f.c = f.c.filter(function (x) { return x.post !== id; }); }
      else { var c = f.c.filter(function (x) { return x.id === id; })[0]; if (c) { gone = f.c.filter(function (x) { return x.id === id || x.parent === id; }).map(function (x) { return x.id; });
        f.c = f.c.filter(function (x) { return gone.indexOf(x.id) < 0; }); var po = f.p.filter(function (x) { return x.id === c.post; })[0]; if (po) po.comments = Math.max(0, (po.comments || 0) - gone.length); } }
      f.r.forEach(function (r) { if (r.status === 'open' && ((r.kind === kind && r.target === id) || (kind === 'post' && r.post === id) || (r.kind === 'comment' && gone.indexOf(r.target) >= 0))) { r.status = 'removed'; r.handled_by = me.id; r.handled_at = new Date().toISOString(); } });
      put('fm', f); return Promise.resolve(); },
    fmReport: function (o) { var f = LOCAL.fm(), t = (o.kind === 'post' ? f.p : f.c).filter(function (x) { return x.id === o.target; })[0]; if (!t) return Promise.reject(err('That is gone'));
      if (f.r.some(function (r) { return r.status === 'open' && r.reporter === me.id && r.kind === o.kind && r.target === o.target; })) return Promise.resolve();
      f.r.push({ id: f.n++, created_at: new Date().toISOString(), reporter: me.id, kind: o.kind, target: o.target, post: o.kind === 'post' ? t.id : t.post, about: t.author, reason: o.reason, note: o.note || '', snap: (t.title ? t.title + '\n' : '') + (t.body || ''), status: 'open' });
      put('fm', f); return Promise.resolve(); },
    fmReports: function () { return Promise.resolve(LOCAL.fm().r.slice().reverse()); },
    fmReportSet: function (id, status) { var f = LOCAL.fm(); f.r.forEach(function (r) { if (r.id === id) { r.status = status; r.handled_by = me.id; r.handled_at = new Date().toISOString(); } }); put('fm', f); return Promise.resolve(); },
    /* what others did with your posts and comments (the server's shp_forum_activity, worked out here from this device's own record) */
    fmVoters: function (kind, id) { return Promise.resolve(LOCAL.fm().v.filter(function (x) { return x.kind === kind && x.target === id; })); },
    fmActivity: function () { var f = LOCAL.fm(), out = [], pid = {}, cid = {}, ups = {};
      f.p.forEach(function (p) { pid[p.id] = p; }); f.c.forEach(function (c) { cid[c.id] = c; });
      f.c.forEach(function (c) { var p = pid[c.post], par = c.parent ? cid[c.parent] : null; if (!p || c.author === me.id) return;
        if (par && par.author === me.id) out.push({ kind: 'reply', at: c.created_at, actor: c.author, post: p.id, title: p.title, snip: c.body, n: 1 });
        else if (p.author === me.id) out.push({ kind: 'comment', at: c.created_at, actor: c.author, post: p.id, title: p.title, snip: c.body, n: 1 }); });
      f.v.forEach(function (v) { if (v.v !== 1 || v.user_id === me.id) return; var t = v.kind === 'post' ? pid[v.target] : cid[v.target]; if (!t || t.author !== me.id) return;
        var p = v.kind === 'post' ? t : pid[t.post]; if (!p) return; var k = v.kind + ':' + v.target, u = ups[k];
        if (!u) { u = ups[k] = { kind: 'up', at: v.created_at || p.created_at, actor: null, post: p.id, title: p.title, snip: v.kind === 'post' ? '' : t.body, n: 0 }; out.push(u); }
        u.n++; if (ROLES[me.role].lv >= 2 && (!u.actor || (v.created_at && v.created_at >= u.at))) u.actor = v.user_id; if (v.created_at && v.created_at > u.at) u.at = v.created_at; });
      f.p.forEach(function (p) { if (p.author !== me.id) out.push({ kind: 'post', at: p.created_at, actor: p.author, post: p.id, title: p.title, snip: p.body || '', n: 1 }); });
      if (ROLES[me.role].lv >= 1) f.r.forEach(function (r) { if (r.status === 'open' && r.reporter !== me.id) out.push({ kind: 'report', at: r.created_at, actor: r.reporter, post: r.post, title: (pid[r.post] || {}).title || '', snip: r.snap || '', n: 1 }); });
      return Promise.resolve(out); },
    fmUser: function (uid) { var f = LOCAL.fm(); return Promise.resolve({ posts: f.p.filter(function (x) { return x.author === uid; }), comments: f.c.filter(function (x) { return x.author === uid; }) }); }
  };

  /* =====================================================================================================================
     BACKEND 2: the server (Supabase: its sign-in service and its database, called straight over HTTPS, no library)
     ===================================================================================================================== */
  var SB = {
    h: function (tok, extra) { var h = { apikey: config.supabase.key, 'Content-Type': 'application/json' }; if (tok) h.Authorization = 'Bearer ' + tok; return Object.assign(h, extra || {}); },
    msg: function (j, status) {
      var m = (j && (j.error_description || j.msg || j.message || j.error)) || ('Error ' + status); SB.raw = m;
      var wk = j && j.weak_password && j.weak_password.reasons || [];
      if (wk.indexOf('pwned') >= 0) return 'That password has shown up in a data leak. Pick a different one.';
      if (wk.indexOf('characters') >= 0) return 'Use a capital letter, a small letter, a number and a symbol (like ! or #).';
      if (/invalid login/i.test(m)) return 'Wrong email or password';
      if (/database error saving new user|shp_work_email/i.test(m)) return WORK_MSG;
      if (/error sending|email address .* is invalid/i.test(m)) return 'Couldn’t send the confirmation email. Try again later, or ask the owner.';
      if (/already registered|already exists/i.test(m)) return 'That email already has an account. Sign in instead.';
      if (/not confirmed/i.test(m)) return 'Confirm your email first: enter the code we sent you.';
      if (/token.*(expired|invalid)|otp.*(expired|invalid)/i.test(m)) return 'That code is wrong or expired. Check the newest email, or send a new code.';
      var wt = /only request this after (\d+)/i.exec(m); if (wt) return 'Wait ' + wt[1] + ' seconds, then send a new code.';
      if (/rate limit|too many/i.test(m)) return 'Too many tries. Wait a minute and try again.';
      if (/same.*password|password.*different/i.test(m)) return 'Pick a password you haven’t used here before.';
    if (/shp_work_email/i.test(m)) return WORK_MSG;
    if (/email.*(exists|registered)|already.*email/i.test(m)) return 'That email already has an account';
    if (/password/i.test(m) && /least|short|weak/i.test(m)) return 'Pick a stronger password (at least 8 characters).';
      return m;
    },
    auth: function (path, body, method, tok) {
      return fetch(config.supabase.url + '/auth/v1/' + path, { method: method || 'POST', headers: SB.h(tok), body: body ? JSON.stringify(body) : undefined })
        .then(function (r) { return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {} if (!r.ok) { var x = err(SB.msg(j, r.status)); x.st = r.status; x.raw = SB.raw; throw x; } return j; }); },
          function () { throw err('No connection. Check your signal and try again.'); });
    },
    keep: function (j) { if (!j || !j.access_token) return null; var s = { at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, uid: j.user && j.user.id }; put('sb', s); return s; },
    /* the sign-in ticket for a server call, renewed when it is about to run out. force: renew it now (the server said it had
       already run out, e.g. a renewal right after an iPad woke failed on a network that was not back yet and kept the old one).
       Calls made together share one renewal, so the refresh token is used once. */
    tok: function (force) {
      var s = get('sb', null); if (!s) return Promise.resolve(null);
      if (!force && s.exp - Date.now() > 60e3) return Promise.resolve(s.at);
      if (SB._rf && SB._rf.rt === s.rt) return SB._rf.p;
      var p = SB.auth('token?grant_type=refresh_token', { refresh_token: s.rt }).then(function (j) { return SB.keep(j).at; },
        /* only the server saying this sign-in is over ends it: no signal or a
           server having a bad minute (5xx) keeps you in, since getting back in now takes an emailed code */
        function (e) { if (/connection/i.test(e.message) || e.st >= 500 || e.st === 429) return s.at;
          var n = get('sb', null); if (n && n.rt !== s.rt) return n.at;   /* (another page renewed it first: still signed in) */
          put('sb', null); return null; });
      SB._rf = { rt: s.rt, p: p }; p.then(function () { if (SB._rf && SB._rf.p === p) SB._rf = null; });
      return p;
    },
    rest: function (path, opt, again) {
      opt = opt || {}; var sent = null;
      return SB.tok(again === true).then(function (t) {
        if (!t) throw err('Signed out'); sent = t;
        return fetch(config.supabase.url + '/rest/v1/' + path, { method: opt.method || 'GET', headers: SB.h(t, opt.prefer ? { Prefer: opt.prefer } : null), body: opt.body ? JSON.stringify(opt.body) : undefined });
      }).then(function (r) { return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
        if (!r.ok) {
          /* the server says the ticket ran out: renew it (once; calls made together share it) and try again */
          if (!again && r.status === 401 && /jwt expired/i.test(t)) { var s = get('sb', null); return s && s.at !== sent ? SB.rest(path, opt, 2) : SB.rest(path, opt, true); }
          throw err(SB.msg(j, r.status));
        }
        /* (count: the total from Content-Range, "0-497/498"; without the count=exact preference it reads "0-497/*", whose range still
           gives the total for a request with no limit) */
        if (opt.count) { var cr = r.headers.get('content-range') || '', m = /\/(\d+)$/.exec(cr), q = /^(\d+)-(\d+)\//.exec(cr); return { body: j, n: m ? +m[1] : q ? +q[2] + 1 : /^\*\//.test(cr) ? 0 : -1 }; }
        return j; }); });
    },
    /* a list kept on this device that downloads only what changed (Supabase download limits, Dec 18 2026: the list of everyone was
       downloaded whole on every page and Tool card, about 3,900 times a day). Each open asks for the rows changed since the newest
       one kept (updated_at, stamped by the server) and how many rows there are now; a removed row (the count is off) or a first open
       downloads the whole list again. Nothing changed = an empty answer of a few bytes. sig: who asked (another account or role
       gets its own list). Rows without updated_at (the database not updated yet) are downloaded whole every time, as before. */
    sync: function (name, sig, base, ord, idf, sort) {
      var K = 'sync_' + name, c = get(K, null), hiOf = function (l) { var h = ''; l.forEach(function (x) { if (x && x.updated_at && x.updated_at > h) h = x.updated_at; }); return h; };
      var whole = function () { return SB.rest(base + ord).then(function (r) { r = r || []; var h = hiOf(r); put(K, h ? { s: sig, hi: h, r: r } : null); return r; }); };
      if (!c || c.s !== sig || !c.hi || !Array.isArray(c.r)) return whole();
      /* (the count comes from a separate HEAD request: PostgREST counts only the rows a filter keeps, so the changed-rows answer can't
         tell how many rows there are in all; a HEAD carries the count with no rows) */
      return Promise.all([SB.rest(base + '&updated_at=gt.' + encodeURIComponent(c.hi)), SB.rest(base, { method: 'HEAD', count: 1, prefer: 'count=exact' })]).then(function (a) { var ch = a[0] || [], x = a[1];
        if (!ch.length && x.n === c.r.length) return c.r;
        var at = {}, l = c.r.slice(); l.forEach(function (r, i) { at[idf(r)] = i; });
        ch.forEach(function (r) { var k = idf(r); if (k in at) l[at[k]] = r; else { at[k] = l.length; l.push(r); } });
        if (l.length !== x.n) return whole();
        if (sort) l.sort(sort); put(K, { s: sig, hi: hiOf(l), r: l }); return l; }); },
    me: function () { var s = get('sb', null); if (!s) return Promise.resolve(null);
      return SB.lite('profiles?select=' + SB.PCOLS + '&id=eq.' + s.uid, 'profiles?select=*&id=eq.' + s.uid).then(function (a) { var r = a && a[0];
        if (r && !('avatar' in r)) { var c = get('mecache', null); if (c && c.id === r.id && c.avatar_v === r.avatar_v) r.avatar = c.avatar || ''; }
        return r ? SB.photos([r]).then(function (x) { put('mecache', x[0]); return x[0]; }) : null; },
        function (e) { if (/Signed out/.test(e.message)) return null; return get('mecache', null); }); },
    /* No passwords (Ethan, Dec 17 2026): the Vivint email plus a 6-digit code sent to that inbox, at sign-up and at every sign-in.
       /otp emails the code: a new account is made from the form (create_user, the profile fields ride along as before), sign-in
       never makes one. The code is checked by verify() below. */
    signUp: function (f) {
      return SB.auth('otp', { email: cleanEmail(f.email), create_user: true,
        data: { name: f.name.trim(), phone: f.phone.trim(), badge: String(f.badge || '').trim().toUpperCase(), division: f.division } }).then(function () { return { confirm: true }; });
    },
    signIn: function (email) {
      return SB.auth('otp', { email: cleanEmail(email), create_user: false }).then(function () { return { confirm: true }; },
        function (e) { if (/signups? not allowed|user not found/i.test(e.raw || '')) { var x = err('No account with that email yet. Create one below.'); x.noacct = 1; throw x; } throw e; });
    },
    restore: function () {
      /* coming back from an email link (older emails carried one): signed in */
      var h = new URLSearchParams(location.hash.slice(1));
      if (h.get('access_token')) {
        SB.keep({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: +h.get('expires_in') || 3600, user: { id: JSON.parse(atob(h.get('access_token').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub } });
        history.replaceState(null, '', location.pathname + location.search);
      }
      return SB.me();
    },
    signOut: function () { var s = get('sb', null); put('sb', null); put('mecache', null); put('av', null); put('sync_people', null); put('cc', null); put('sync_cc', null); try { if (window.SHPPrivate) SHPPrivate.clear(); } catch (e) {} if (s) SB.auth('logout', null, 'POST', s.at).catch(function () {}); return Promise.resolve(); },
    /* email check at sign-up: the 6-digit code from the email (works in the Home Screen app, where a link would open Safari) */
    verify: function (email, code) {
      var b = function (t) { return SB.auth('verify', { type: t, email: cleanEmail(email), token: String(code || '').replace(/\D/g, '') }); };
      return b('email').catch(function (e) { if (/wrong or expired/.test(e.message)) return b('signup'); throw e; }).then(function (j) { SB.keep(j); return SB.me(); });
    },
    /* admins and the owner read every profile; everyone else reads the public list (name, division, role) */
    rows: function () { var full = !!(me && caps(me.role).usage && ROLES[me.role].lv >= 2), byName = function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); };
      var old = function () { return (full ? SB.lite('profiles?select=' + SB.PCOLS + '&order=name', 'profiles?select=*&order=name') : SB.rest('people?select=*&order=name')); };
      var l = SB.noUpd || (full && SB.noV) ? old() : SB.sync('people', (me ? me.id : '') + (full ? '|p' : '|v'), full ? 'profiles?select=' + SB.PCOLS + ',updated_at' : 'people?select=*', '&order=name', function (r) { return r.id; }, byName)
        .then(null, function (e) { if (/updated_at|avatar_v|rank/.test(e.message)) { SB.noUpd = 1; return old(); } throw e; });
      return l.then(SB.photos); },
    /* profile photos (Supabase download limits, Dec 2026): a row carries avatar_v, a short fingerprint of its photo (supabase.sql), never the
       photo itself. A photo is downloaded (people_avatars) only when its fingerprint is new to this device, then kept here (localStorage,
       then Cache Storage when that is full). Rows that still carry avatar (the database not updated yet, or another backend) are used as they come. */
    PCOLS: 'id,email,name,phone,division,role,apps,disabled,watch,created_at,last_seen,promoted,badge,reports_to,avatar_v,rank',
    lite: function (path, full) { if (SB.noV) return SB.rest(full); return SB.rest(path).then(null, function (e) { if (/avatar_v|rank/.test(e.message)) { SB.noV = 1; return SB.rest(full); } throw e; }); },
    avMem: {}, avGet: {},
    avBox: function () { try { return window.caches && caches.open ? caches.open('shp-av-1').then(null, function () { return null; }) : Promise.resolve(null); } catch (e) { return Promise.resolve(null); } },
    avLs: function () { return get('av', null) || {}; },   /* (this device: { id: [fingerprint, photo] }; Cache Storage takes over if it ever runs out of room) */
    avKey: function (r) { return 'https://shp.local/av/' + r.id + '/' + r.avatar_v; },
    photos: function (list) {
      list = list || []; var need = list.filter(function (r) { return r && !('avatar' in r) && 'avatar_v' in r; });
      if (!need.length) return Promise.resolve(list);
      return SB.avBox().then(function (box) {
        return Promise.all(need.map(function (r) { if (!r.avatar_v) { r.avatar = ''; return null; }
          var k = SB.avKey(r); if (SB.avMem[k] != null) { r.avatar = SB.avMem[k]; return null; }
          var ls = SB.avLs()[r.id]; if (ls && ls[0] === r.avatar_v) { r.avatar = SB.avMem[k] = ls[1]; return null; }
          return (box ? box.match(k).then(function (m) { return m ? m.text() : null; }, function () { return null; }) : Promise.resolve(null)).then(function (t) { if (t != null) { r.avatar = SB.avMem[k] = t; return null; } return r; });
        })).then(function (x) {
          var miss = x.filter(Boolean); if (!miss.length) return list;
          /* (a photo already on its way for another list is waited for, not asked for again) */
          var ask = miss.filter(function (r) { return !SB.avGet[SB.avKey(r)]; }), parts = [];
          for (var i = 0; i < ask.length; i += 40) parts.push(ask.slice(i, i + 40));
          parts.forEach(function (g) {
            var q = SB.rest('people_avatars?select=id,avatar,avatar_v&id=in.(' + g.map(function (r) { return r.id; }).join(',') + ')').then(function (a) {
              var got = {}, ls = SB.avLs(), lsOk = true; (a || []).forEach(function (p) { got[p.id] = p; var k = SB.avKey(p); SB.avMem[k] = p.avatar || ''; ls[p.id] = [p.avatar_v, p.avatar || '']; });
              try { localStorage.setItem(NS + 'av', JSON.stringify(ls)); } catch (e) { lsOk = false; }
              if (!lsOk && box) (a || []).forEach(function (p) { try { box.put(SB.avKey(p), new Response(p.avatar || '', { headers: { 'Content-Type': 'text/plain' } })).catch(function () {}); } catch (e) {} });
              return got; }, function () { return {}; });
            g.forEach(function (r) { var k = SB.avKey(r); SB.avGet[k] = q.then(function (got) { delete SB.avGet[k]; return got[r.id] ? got[r.id].avatar || '' : ''; }); });
          });
          return Promise.all(miss.map(function (r) { return SB.avGet[SB.avKey(r)].then(function (a) { r.avatar = a; }); })).then(function () { return list; });
        });
      });
    },
    setApps: function (id, apps) { return SB.rest('rpc/shp_set_apps', { method: 'POST', body: { target: id, p_apps: apps } }); },
    update: function (id, patch) { return SB.rest('profiles?id=eq.' + id, { method: 'PATCH', body: patch, prefer: 'return=representation' }).then(function (a) { if (!a || !a[0]) throw err('Not allowed'); return a[0]; }); },
    events: function (list) { return SB.rest('usage', { method: 'POST', body: list.map(function (e) { return { a: e.a, t: new Date(e.t).toISOString() }; }) }); },
    usageRows: function () { return SB.rest('rpc/usage_summary', { method: 'POST', body: {} }).then(function (a) { return (a || []).map(function (x) { return { u: x.u, d: dayNum(new Date(x.d + 'T12:00:00')), a: x.a, n: x.n }; }); }); },
    anns: function () { return SB.rest('announcements?select=*&order=created_at.desc&limit=100'); },
    post: function (a) { delete a.author; if (!a.files || !a.files.length) delete a.files;
      return SB.rest('announcements', { method: 'POST', body: a, prefer: 'return=representation' }).then(function (r) { return r && r[0]; },
        function (e) { if (a.files && /files/i.test(e.message)) throw err('Attachments need the latest database update (supabase.sql). Post without files for now.'); throw e; }); },
    annEdit: function (id, patch) { return SB.rest('announcements?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: patch, prefer: 'return=representation' }).then(function (r) { if (!r || !r[0]) throw err('You can’t edit that announcement'); return r[0]; },
      function (e) { if (/permission|42501|403/i.test(e.message)) throw err('Editing announcements needs the latest database update (ann-cal-edit.sql).'); throw e; }); },
    annDel: function (id) { return SB.rest('announcements?id=eq.' + encodeURIComponent(id), { method: 'DELETE', prefer: 'return=representation' }).then(function (r) { if (Array.isArray(r) && !r.length) throw err('Removing announcements needs the latest database update (supabase.sql).'); return r; }); },
    /* social media library (social_posts): everyone reads, admins and the owner add, the author or an owner removes */
    socs: function () { return SB.rest('social_posts?select=*&order=created_at.desc&limit=300').then(null, function () { return []; }); },
    socPost: function (a) { delete a.author; return SB.rest('social_posts', { method: 'POST', body: a, prefer: 'return=representation' }).then(function (r) { return r && r[0]; },
      function (e) { if (/social_posts|relation|404/i.test(e.message)) throw err('The library needs the latest database update (supabase.sql).'); throw e; }); },
    socDel: function (id) { return SB.rest('social_posts?id=eq.' + encodeURIComponent(id), { method: 'DELETE' }); },
    /* Resources page (resources): everyone reads the sections switched on for them, resedit (admins and owners) adds, edits, removes.
       null = no table yet or no connection (the page keeps this device's last copy) */
    resList: function () { return SB.sync('res', '1', 'resources?select=id,sec,kind,data,ord,updated_at', '&order=sec.asc,ord.asc,id.asc&limit=1000', function (r) { return r.id; },
      function (a, b) { return a.sec < b.sec ? -1 : a.sec > b.sec ? 1 : (+a.ord || 0) - (+b.ord || 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); }).then(function (r) { return r || []; }, function () { return null; }); },
    resSave: function (a) { var miss = function (e) { if (/resources|relation|404|PGRST205/i.test(e.message)) throw err('Resources need the latest database update (supabase.sql).'); if (/row-level|42501|permission/i.test(e.message)) throw err('Only admins can edit Resources'); throw e; };
      if (a.id) return SB.rest('resources?id=eq.' + encodeURIComponent(a.id), { method: 'PATCH', body: { data: a.data, ord: a.ord }, prefer: 'return=representation' }).then(function (r) { if (!r || !r[0]) throw err('Only admins can edit Resources'); return r[0]; }, miss);
      return SB.rest('resources', { method: 'POST', body: { sec: a.sec, kind: a.kind, data: a.data, ord: a.ord }, prefer: 'return=representation' }).then(function (r) { return r && r[0]; }, miss); },
    resDel: function (id) { return SB.rest('resources?id=eq.' + encodeURIComponent(id), { method: 'DELETE', prefer: 'return=representation' }).then(function (r) { if (Array.isArray(r) && !r.length) throw err('Only admins can edit Resources'); }); },
    /* Contacts > Corporate (corp_contacts, supabase/corp-contacts.sql): everyone signed in reads, ccedit (admins and owners) writes.
       null = no connection (the sheet keeps this device's last copy). The whole corporate list lives here: the app carries none. */
    ccList: function () { return SB.sync('cc', '1', 'corp_contacts?select=id,data,ord,hidden,updated_at,deleted_at', '&order=ord.asc&limit=1000', function (r) { return r.id; }, function (a, b) { return a.ord - b.ord; })
      .then(function (r) { return r || []; }, function () { return null; }); },   /* (only the rows changed since the last read come down: SB.sync) */
    /* Recently deleted (supabase/recently-deleted.sql): rpc shp_trash moves a row there (on) or back; null = not allowed */
    trash: function (t, id, on) { return SB.rest('rpc/shp_trash', { method: 'POST', body: { p_t: t, p_id: String(id), p_on: !!on } }).then(function (r) { if (r == null) throw err(on ? 'You can’t delete that one' : 'You can’t restore that one'); return r; },
      function (e) { if (/shp_trash|PGRST202|404/i.test(e.message)) throw err('Recently deleted needs the latest database update (recently-deleted.sql).'); throw e; }); },
    ccSave: function (rows) { return SB.rest('corp_contacts?on_conflict=id', { method: 'POST', body: rows.map(function (r) { return { id: r.id, data: r.data, ord: r.ord, hidden: !!r.hidden }; }), prefer: 'resolution=merge-duplicates,return=representation' })
      .then(function (r) { if (!r || r.length !== rows.length) throw err('Only admins can edit corporate contacts'); return r; }, function (e) {
        if (/corp_contacts|relation|404|PGRST205/i.test(e.message)) throw err('Editing contacts needs the latest database update (corp-contacts.sql).');
        if (/row-level|42501|permission|403/i.test(e.message)) throw err('Only admins can edit corporate contacts'); throw e; }); },
    cals: function () { return SB.rest('cal_events?select=*&order=created_at.asc&limit=1000').then(null, function () { return []; }); },
    /* permissions: every signed-in person reads the rules (perm_rules), only owners change them (row security in supabase.sql).
       null = the table is not there yet (keep what this device has) */
    perms: function () { return SB.sync('perms', '1', 'perm_rules?select=feature,scope,allowed,updated_at,updated_by', '', function (r) { return r.feature + '|' + r.scope; }).then(function (r) { return r || []; }, function () { return null; }); },
    permSet: function (f, sc, on) {
      var q = SB.rest(on == null ? 'perm_rules?feature=eq.' + encodeURIComponent(f) + '&scope=eq.' + encodeURIComponent(sc) : 'perm_rules?on_conflict=feature,scope',
        on == null ? { method: 'DELETE' } : { method: 'POST', body: { feature: f, scope: sc, allowed: !!on, updated_at: new Date().toISOString() }, prefer: 'resolution=merge-duplicates,return=representation' });
      return q.then(function (r) { if (on != null && Array.isArray(r) && !r.length) throw err('Only owners can change permissions'); },
        function (e) { if (/perm_rules|relation|404|PGRST205/i.test(e.message)) throw err('Permissions need the latest database update (supabase.sql).'); if (/row-level|42501|permission/i.test(e.message)) throw err('Only owners can change permissions'); throw e; }); },
    /* every share, save and caption copy in the social library (social_shares), and the per-post totals with who (shp_social_stats) */
    socShare: function (a) { return SB.rest('social_shares', { method: 'POST', body: a, prefer: 'return=minimal' }).then(null, function () {}); },
    /* each person's Door counter totals (shp_doors_insights); null when the database doesn't have it yet */
    doorStats: function (days) { return SB.rest('rpc/shp_doors_insights', { method: 'POST', body: { p_days: days || 7 } }).then(function (r) { return Array.isArray(r) ? r : null; }, function () { return null; }); },
    socStats: function (days) { return SB.rest('rpc/shp_social_stats', { method: 'POST', body: { p_days: days || 30 } }).then(function (r) { return r || []; }, function () { return []; }); },
    insights: function (days) { return SB.rest('rpc/shp_insights', { method: 'POST', body: { p_days: days } }).then(null, function (e) {
      if (/shp_insights|function|404|PGRST/i.test(e.message)) throw err('Insights need the latest database update: run supabase.sql in Supabase.'); throw e; }); },
    calPost: function (a) { delete a.author; return SB.rest('cal_events', { method: 'POST', body: a, prefer: 'return=representation' }).then(function (r) { return r && r[0]; },
      function (e) { if (/\b(st|et)\b|column/i.test(e.message)) throw err('Event times need the latest database update: run supabase.sql in Supabase.'); if (/cal_events|relation|404/i.test(e.message)) throw err('The calendar needs the latest database update (supabase.sql).'); throw e; }); },
    /* change an event in place (supabase/ann-cal-edit.sql) */
    calEdit: function (id, patch) { return SB.rest('cal_events?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: patch, prefer: 'return=representation' }).then(function (r) { if (!r || !r[0]) throw err('You can’t edit that event'); return r[0]; },
      function (e) { if (/permission|42501|403|column/i.test(e.message)) throw err('Editing events needs the latest database update (ann-cal-edit.sql).'); throw e; }); },
    calDel: function (id) { return SB.rest('cal_events?id=eq.' + encodeURIComponent(id), { method: 'DELETE', prefer: 'return=representation' }).then(function (r) { if (Array.isArray(r) && !r.length) throw err('You can only remove events you added for your organization'); return r; }); },
    /* this person's private calendar feed key (role tiers step 3): the feed then carries their leaders' "My organization" events. null = not there yet */
    calKey: function () { return SB.rest('rpc/shp_cal_key', { method: 'POST', body: {} }).then(function (k) { return typeof k === 'string' && k ? k : null; }, function () { return null; }); },
    socLay: function () { return SB.rest('social_layout?select=*').then(function (r) { var o = {}; (r || []).forEach(function (x) { o[x.lib] = { hide: x.hide || [], ord: x.ord || [] }; }); return o; }, function () { return {}; }); },
    socLaySave: function (lib, o) { return SB.rest('social_layout?on_conflict=lib', { method: 'POST', body: { lib: lib, hide: o.hide || [], ord: o.ord || [], updated_at: new Date().toISOString() }, prefer: 'resolution=merge-duplicates' })
      .then(null, function (e) { if (/social_layout|relation|404/i.test(e.message)) throw err('Editing the library needs the latest database update (supabase.sql).'); throw e; }); },
    /* an attachment: into the ann-files bucket under a random name; its public address comes back */
    /* forum: tables forum_posts / forum_comments / forum_votes / forum_reports (supabase.sql). Scores and comment counts are kept by the database */
    fmMissing: function (e) { if (/forum_|schema cache|does not exist|404/i.test(e.message || '')) throw err('The forum needs the latest database update (supabase.sql).'); throw e; },
    fmList: function () { return Promise.all([SB.rest('forum_posts?select=*&order=created_at.desc&limit=300'), SB.rest('forum_votes?select=kind,target,v&user_id=eq.' + me.id + '&limit=5000')]).then(function (r) { return { posts: r[0] || [], votes: r[1] || [] }; }, SB.fmMissing); },
    fmThread: function (id) { return Promise.all([SB.rest('forum_posts?select=*&id=eq.' + (+id)), SB.rest('forum_comments?select=*&post=eq.' + (+id) + '&order=created_at.asc&limit=1000'), SB.rest('forum_votes?select=kind,target,v&user_id=eq.' + me.id + '&limit=5000')]).then(function (r) { return { post: (r[0] || [])[0] || null, comments: r[1] || [], votes: r[2] || [] }; }, SB.fmMissing); },
    /* personal contacts (personal_contacts, only your own rows): what changed on the server since t, and send this device's changes */
    pcPull: function (since) { return SB.rest('personal_contacts?select=*&order=synced_at.asc&limit=1000' + (since ? '&synced_at=gt.' + encodeURIComponent(since) : '')); },
    locs: function () { return SB.rest('rep_locations?select=user_id,city,state,at'); },
    /* push notifications (connect/push.js; supabase.sql push_subs, function shp-push). The sender's public key comes from the function itself */
    /* What's new entries deleted for everyone (supabase.sql wn_hidden: everyone reads, admins and owners add and remove) */
    wnHidden: function () { return SB.rest('wn_hidden?select=k&limit=1000'); },
    wnHide: function (k) { return SB.rest('wn_hidden?on_conflict=k', { method: 'POST', body: { k: k }, prefer: 'resolution=ignore-duplicates,return=minimal' }); },
    wnUnhide: function (k) { return SB.rest('wn_hidden?k=eq.' + encodeURIComponent(k), { method: 'DELETE', prefer: 'return=minimal' }); },
    pushKey: function () { return fetch(config.supabase.url + '/functions/v1/shp-push?key=1', { headers: { apikey: config.supabase.key } }).then(function (r) { if (!r.ok) throw err('Error ' + r.status); return r.json(); }).then(function (j) { return j.key; }); },
    /* tz: the device's time zone, so the What's new summary comes at 7 AM where the person is (a database without p_tz yet: saved without it) */
    pushSave: function (s) { var b = { p_endpoint: s.endpoint, p_p256dh: s.p256dh, p_auth: s.auth, p_ua: s.ua || '' }, go = function (x) { return SB.rest('rpc/shp_push_save', { method: 'POST', body: x }); };
      if (!s.tz) return go(b); var bt = Object.assign({ p_tz: s.tz }, b); return go(bt).catch(function () { return go(b); }); },
    /* (signing out: the token in hand right now, never a refresh, so a late answer can't sign the device back in) */
    pushDrop: function (endpoint) { var s = get('sb', null); if (!s) return Promise.resolve();
      return fetch(config.supabase.url + '/rest/v1/rpc/shp_push_drop', { method: 'POST', headers: SB.h(s.at), body: JSON.stringify({ p_endpoint: endpoint }) }).then(function () {}); },
    pushTest: function () { return SB.tok().then(function (t) { if (!t) throw err('Signed out');
      return fetch(config.supabase.url + '/functions/v1/shp-push', { method: 'POST', headers: SB.h(t), body: '{"op":"test"}' }); }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw err(j.error || 'Error ' + r.status); return j; }); }); },
    pcPush: function (rows) { return SB.rest('personal_contacts?on_conflict=id', { method: 'POST', body: rows, prefer: 'resolution=merge-duplicates,return=minimal' }); },
    fmPost: function (row) { return SB.rest('forum_posts', { method: 'POST', body: row, prefer: 'return=representation' }).then(function (r) { return r && r[0]; }, SB.fmMissing); },
    fmComment: function (row) { return SB.rest('forum_comments', { method: 'POST', body: row, prefer: 'return=representation' }).then(function (r) { return r && r[0]; }, SB.fmMissing); },
    fmVote: function (kind, id, v) {
      return v ? SB.rest('forum_votes?on_conflict=user_id,kind,target', { method: 'POST', body: { user_id: me.id, kind: kind, target: +id, v: v }, prefer: 'resolution=merge-duplicates,return=minimal' })
        : SB.rest('forum_votes?user_id=eq.' + me.id + '&kind=eq.' + kind + '&target=eq.' + (+id), { method: 'DELETE' }); },
    fmDel: function (kind, id) { return SB.rest((kind === 'post' ? 'forum_posts' : 'forum_comments') + '?id=eq.' + (+id), { method: 'DELETE', prefer: 'return=representation' }).then(function (r) { if (Array.isArray(r) && !r.length) throw err('You can’t delete that'); }); },
    fmReport: function (o) { return SB.rest('rpc/shp_forum_report', { method: 'POST', body: { p_kind: o.kind, p_target: +o.target, p_reason: o.reason, p_note: o.note || '' } }).then(null, SB.fmMissing); },
    fmReports: function () { return SB.rest('forum_reports?select=*&order=created_at.desc&limit=300').then(function (r) { return r || []; }, SB.fmMissing); },
    fmReportSet: function (id, status) { return SB.rest('forum_reports?id=eq.' + (+id), { method: 'PATCH', body: { status: status }, prefer: 'return=representation' }).then(function (r) { if (Array.isArray(r) && !r.length) throw err('Not allowed'); }); },
    fmVoters: function (kind, id) { return SB.rest('forum_votes?select=user_id,v,created_at&kind=eq.' + kind + '&target=eq.' + (+id) + '&order=created_at.desc&limit=2000').then(function (r) { return r || []; }); },
    fmActivity: function () { return SB.rest('rpc/shp_forum_activity', { method: 'POST', body: {} }).then(function (r) { return r || []; }); },
    fmUser: function (uid) { return Promise.all([SB.rest('forum_posts?select=*&author=eq.' + encodeURIComponent(uid) + '&order=created_at.desc&limit=100'), SB.rest('forum_comments?select=id,score,post&author=eq.' + encodeURIComponent(uid) + '&limit=2000')]).then(function (r) { return { posts: r[0] || [], comments: r[1] || [] }; }, SB.fmMissing); },
    upload: function (f) {
      var ext = (/\.([A-Za-z0-9]{1,6})$/.exec(f.name || '') || [, f.type === 'image/jpeg' ? 'jpg' : 'bin'])[1].toLowerCase();
      var path = 'a/' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12) + '.' + ext;
      return SB.tok().then(function (t) {
        if (!t) throw err('Signed out');
        return fetch(config.supabase.url + '/storage/v1/object/ann-files/' + path, { method: 'POST', headers: { apikey: config.supabase.key, Authorization: 'Bearer ' + t, 'Content-Type': f.type || 'application/octet-stream', 'x-upsert': 'false', 'cache-control': 'max-age=31536000' }, body: f.blob || f });   /* (a file's name is new each time and never overwritten: phones may keep it for a year) */
      }).then(function (r) { if (!r.ok) throw err(r.status === 404 || r.status === 400 ? 'Attachments need the latest database update (supabase.sql).' : 'Couldn’t upload ' + (f.name || 'a file') + '. Try again.');
        return config.supabase.url + '/storage/v1/object/public/ann-files/' + path; },
        function (e) { if (e.shp) throw e; throw err('No connection. Check your signal and try again.'); });
    }
  };
  function B0() { return EXT || (SERVER() && !ART ? SB : LOCAL); }
  /* View as a person (Admin > People, Ethan 2026-12-15): while an admin or owner looks at the app as someone else, it is look only.
     Every write to the server fails with a plain message (RO 1) or is quietly skipped (RO 2: usage counts and share counts), so
     nothing is saved as that person or as the admin. The sign-in underneath stays the admin's own. */
  var RO = { setApps: 1, update: 1, post: 1, annEdit: 1, annDel: 1, trash: 1, socPost: 1, socDel: 1, resSave: 1, resDel: 1, ccSave: 1, permSet: 1,
    calPost: 1, calEdit: 1, calDel: 1, calKey: 1, socLaySave: 1, wnHide: 1, wnUnhide: 1, pushSave: 1, pushDrop: 1, pushTest: 1, pcPush: 1, fmPost: 1, fmComment: 1, fmVote: 1,
    fmDel: 1, fmReport: 1, fmReportSet: 1, upload: 1, verify: 1, events: 2, socShare: 2 };
  function viewing() { return !!(me && me.viewUser); }
  function viewMsg() { return 'View only: you’re seeing ' + (me && me.viewUser ? me.viewUser.n.split(' ')[0] + '’s' : 'their') + ' view. Nothing is saved.'; }
  function roOf(b) { if (b.__ro) return b.__ro; var o = Object.create(b);
    Object.keys(RO).forEach(function (k) { if (typeof b[k] === 'function') o[k] = RO[k] === 2 ? function () { return Promise.resolve(null); } : function () { return Promise.reject(err(viewMsg())); }; });
    try { Object.defineProperty(b, '__ro', { value: o }); } catch (e) {} return o; }
  function B() { var b = B0(); return viewing() ? roOf(b) : b; }

  /* ---------- session ---------- */
  var me = null, ROWS = null;
  var RAW = null;   /* (the stored row behind me: a role or division preview re-reads it at once, so shp_gate is right before the page reloads) */
  /* no last name saved (Ethan, 2026-12-16: blocked until they add it): the apps send them to the Dashboard's name card (shp_gate.nm) */
  function needLast() { return !!(me && !ART && !me.viewUser && !(EXT && EXT.sso) && !nameParts(me.n).l); }   /* (not the artifact's built-in Owner) */
  function setMe(r) { if (!me || !r || (me.realId || me.id) !== r.id) ROWS = null; RAW = r; me = applyPerms(imp(norm(r))); gate(); return me; }
  /* View as a person: { u: the admin's own id, p: that person's row as Admin > People had it } (this device only). Only an admin or
     owner, by the role the server gave them, and never as an owner, as themselves, or (for an admin) as another admin. Anything else
     drops it. The result is that person: their name, photo, rank, division, apps and permissions (their own user:<id> rules too). */
  function imp(m) {
    var v = get('viewuser', null); if (!m || !v) return m;
    var ok = v.u === m.id && v.p && v.p.id && v.p.id !== m.id && (m.realRole === 'owner' || m.realRole === 'admin'), t = ok ? norm(v.p) : null;
    if (!t || t.realRole === 'owner' || (m.realRole === 'admin' && t.realRole === 'admin')) { put('viewuser', null); return m; }
    t.realId = m.id; t.realName = m.n; t.realPw = m.realRole; t.viewUser = { id: t.id, n: t.n }; t.canView = false; t.canDiv = false; t.founder = false; t.viewAs = null; t.viewDiv = null;
    return t;
  }
  /* Fast Pitch and Fast Recruit read this (nav/shpnav.js) to send signed-out people, removed people and turned-off apps back here */
  /* Edit mode while an admin or owner previews the app as someone else (View as a role, a division or a person): their own power still counts */
  function edReal() { var rr = me && (me.viewUser ? me.realPw : me.realRole); if (!me || (!me.viewAs && !me.viewDiv && !me.viewUser) || !POWERS[rr]) return undefined;
    var R = get('perms', null) || {}, u = R['editmode|user:' + (me.realId || me.id)];
    if (rr === 'owner') return 1; if (typeof u === 'boolean') return u ? 1 : undefined; return permOn(R, 'editmode', 'role:admin') ? 1 : undefined; }
  function gate() { try { localStorage.setItem('shp_gate', JSON.stringify(me ? { u: me.id, off: me.disabled, apps: me.access.apps, role: me.role, div: me.team, bad: mustSwitch(), nm: needLast() || undefined, vu: me.viewUser ? me.viewUser.n : undefined, vp: !me.viewUser && (me.viewAs || me.viewDiv) ? [me.viewAs ? me.roleName : '', me.viewDiv ? me.teamName : ''].filter(Boolean).join(' · ') : undefined, ed: edReal() } : { u: null })); } catch (e) {}
    try { if (window.SHPNav && SHPNav.reorder) SHPNav.reorder(); } catch (e) {} }   /* (a Tool turned on or off: the side bar follows at once) */
  /* a server account still on a personal email (made before Vivint emails were required) must switch before anything else */
  function mustSwitch() { return !!me && B0() === SB && !viewing() && !workEmail(me.email) && get('eok', null) !== cleanEmail(me.email); }
  /* an outside email an owner allowed (an outside developer, Ethan 2026-12-20: table email_allow, supabase/outside-emails.sql): the server
     says so once, then this device remembers it (eok). Until the SQL is applied the call fails and nothing changes. */
  function emailOk() {
    if (!mustSwitch()) return Promise.resolve(true);
    var e = cleanEmail(me.email);
    return SB.rest('rpc/shp_my_email_ok', { method: 'POST', body: {} }).then(function (r) { if (r === true && me && cleanEmail(me.email) === e) { put('eok', e); gate(); return true; } return false; }, function () { return false; });
  }
  var ROWSP = null;   /* (one download for the screens that ask at the same moment) */
  /* one rule: on true / false, or null = back to the default. Owners only (the server checks too) */
  function set1(f, sc, on) {
    if (!me || me.realRole !== 'owner') return Promise.reject(err('Only owners can change permissions'));
    if (on != null && !/^user:/.test(sc) && on === permDef(get('perms', null) || {}, f, sc)) on = null;   /* (the default: no rule kept; a person's own setting is always kept) */
    return B().permSet(f, sc, on).then(function () { var R = get('perms', null) || {}, w = get('permwho', null) || {}; if (on == null) { delete R[f + '|' + sc]; delete w[f + '|' + sc]; } else { R[f + '|' + sc] = on; w[f + '|' + sc] = { at: new Date().toISOString(), by: me.id }; }
      put('perms', R); put('permwho', w); applyPerms(me); gate(); }); }
  function rows(fresh) { if (fresh && !ROWSP) ROWS = null; return ROWS ? Promise.resolve(ROWS) : ROWSP || (ROWSP = B().rows().then(function (r) { ROWSP = null; ROWS = (r || []).map(norm); setTimeout(function () { ROWS = null; }, 20e3); return ROWS; }, function (e) { ROWSP = null; throw e; })); }
  function byId(list, id) { return list.filter(function (p) { return p.id === id; })[0] || null; }
  /* everyone under a person in the reporting tree (reports_to), at every level; a loop in the data stops at the first repeat */
  function under(list, id) {
    var kids = {}, out = [], seen = {}; seen[id] = 1;
    list.forEach(function (p) { if (p.boss) (kids[p.boss] = kids[p.boss] || []).push(p); });
    (function walk(b) { (kids[b] || []).forEach(function (p) { if (seen[p.id]) return; seen[p.id] = 1; out.push(p); walk(p.id); }); })(id);
    return out;
  }
  /* who someone looks after: a leader their whole organization (everyone under them at every level), admins and the owner
     everyone. Until anyone reports to a leader, they keep the old view: their division's reps (the server's shp_seen_ids does the same) */
  function scope(list) {
    var lv = ROLES[me.role].lv, org = lv === 1 ? under(list, me.id) : [];
    if (org.length) return org.filter(function (p) { return !p.disabled; });
    return list.filter(function (p) { return p.id !== me.id && !p.disabled && (lv >= 2 || (lv === 1 && p.team === me.team && p.role === 'rep')); });
  }
  /* may I turn apps and Tools on or off for p? owners: anyone but the founding owner; admins: anyone below admin; leaders: anyone in
     their organization below admin (server: shp_can_apps). Never yourself. `list` is everyone I can see (for the reporting tree) */
  function canApps(p, list) {
    if (!me || !p || p.id === me.id || p.founder) return false;
    var lv = ROLES[me.role].lv, pl = (ROLES[p.role] || ROLES.rep).lv;
    if (lv >= 3) return true;
    if (pl >= 2) return false;
    return lv === 2 || (lv === 1 && under(list || [], me.id).some(function (q) { return q.id === p.id; }));
  }

  /* ---------- usage ---------- */
  var Q = [];
  function flush() { if (!me || !Q.length) return; var q = Q; Q = []; B().events(q.map(function (e) { return { u: me.id, a: e.a, t: e.t }; })).catch(function () { Q = q.concat(Q); }); }
  setInterval(flush, 20000); addEventListener('pagehide', flush); document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });
  /* "last active" (last_seen) is set by the server from real use: time the apps log (shp_track) and Dashboard taps (usage).
     The server ignores it from the app, because an old copy left open on a computer kept writing it and showed that person
     as "Active now" all day. Without a server (preview), the app keeps it here. */
  var lastSeen = 0, lastIn = Date.now(); ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (t) { addEventListener(t, function () { lastIn = Date.now(); }, { capture: true, passive: true }); });
  function seen() { if (!me || SERVER() || Date.now() - lastSeen < 4 * 60e3 || Date.now() - lastIn > 600e3) return; lastSeen = Date.now(); B().update(me.id, { last_seen: new Date().toISOString() }).catch(function () {}); }
  setInterval(function () { if (!document.hidden) seen(); }, 60e3); document.addEventListener('visibilitychange', function () { if (!document.hidden) seen(); });
  function summarize(people, ev) {
    var by = {}; ev.forEach(function (e) { (by[e.u] = by[e.u] || []).push(e); });
    return people.map(function (p) {
      var days = {}, apps = {}, wk = 0, last = -1;
      /* "this week" is the calendar week from Monday, the same as the time totals (it was the last 7 days, so it dropped as old days fell off) */
      (by[p.id] || []).forEach(function (e) { days[e.d] = (days[e.d] || 0) + e.n; if (e.d >= WK0) { wk += e.n; if (/^(pitch|recruit|pulse|book|home)$/.test(e.a)) apps[e.a] = (apps[e.a] || 0) + e.n; } if (e.d > last) last = e.d; });
      if (p.lastSeen) last = Math.max(last, dayNum(new Date(p.lastSeen)));
      var top = Object.keys(apps).sort(function (a, b) { return apps[b] - apps[a]; })[0], spark = [];
      for (var n = TODAY - 13; n <= TODAY; n++) spark.push(days[n] || 0);
      return { p: p, week: wk, last: last, top: top, spark: spark, activeDays: Object.keys(days).filter(function (d) { return d >= WK0; }).length };
    });
  }

  /* ---------- usage insights (the same shape as the server's shp_insights) ---------- */
  var DEN = null; try { DEN = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit' }); } catch (e) {}
  function denDay(back) { var d = new Date(Date.now() - (back || 0) * 864e5); try { if (DEN) return DEN.format(d); } catch (e) {} return d.toISOString().slice(0, 10); }
  function insightsOf(ev, days) {
    var today = denDay(0), from = denDay(Math.max(1, days || 7) - 1), d30 = denDay(29), wd = new Date(today + 'T12:00:00Z').getUTCDay(), week = denDay((wd + 6) % 7);
    var r = ev.filter(function (e) { return e.day >= from && e.day <= today; });
    function group(list, key, f) { var m = {}; list.forEach(function (e) { var k = key(e), o = m[k] || (m[k] = { _u: {} }); f(o, e); o._u[e.u] = 1; }); return Object.keys(m).map(function (k) { var o = m[k]; o.users = Object.keys(o._u).length; delete o._u; return o; }); }
    var users = group(ev.filter(function (e) { return e.kind === 'time'; }), function (e) { return e.u; }, function (o, e) {
      o.u = e.u; o.today = (o.today || 0) + (e.day === today ? e.ms : 0); o.week = (o.week || 0) + (e.day >= week ? e.ms : 0); o.total = (o.total || 0) + e.ms;
      o._d = o._d || {}; if (e.day >= d30) o._d[e.day] = 1; o.apps = o.apps || {}; o.apps[e.app] = (o.apps[e.app] || 0) + e.ms; if (!o.last || e.day > o.last) o.last = e.day;
      if (!o.first || e.day < o.first) o.first = e.day; o._r = o._r || {}; if (e.day >= from && e.ms > 0) { o.rng = (o.rng || 0) + e.ms; o._r[e.day] = 1; } });
    users.forEach(function (o) { o.days30 = Object.keys(o._d).length; o.rdays = Object.keys(o._r).length; delete o._d; delete o._r; delete o.users;
      o.sess30 = ev.filter(function (e) { return e.u === o.u && e.kind === 'sess' && e.day >= d30; }).reduce(function (a, e) { return a + e.n; }, 0); });
    function kind(k) { return r.filter(function (e) { return e.kind === k; }); }
    function top(list, n) { return list.sort(function (a, b) { return b.n - a.n; }).slice(0, n); }
    return {
      users: users,
      apps: group(r.filter(function (e) { return e.kind === 'time' || e.kind === 'open'; }), function (e) { return e.app; }, function (o, e) { o.a = e.app; o.ms = (o.ms || 0) + (e.kind === 'time' ? e.ms : 0); o.opens = (o.opens || 0) + (e.kind === 'open' ? e.n : 0); }),
      secs: top(group(kind('sec'), function (e) { return e.app + '\u0001' + e.k; }, function (o, e) { o.a = e.app; o.k = e.k; o.n = (o.n || 0) + e.n; o.ms = (o.ms || 0) + e.ms; }), 400),
      flow: top(group(kind('flow'), function (e) { return e.k; }, function (o, e) { o.k = e.k; o.n = (o.n || 0) + e.n; }), 60),
      taps: top(group(kind('tap'), function (e) { return e.k; }, function (o, e) { o.k = e.k; o.n = (o.n || 0) + e.n; }), 60),
      devs: group(kind('sess'), function (e) { return e.k; }, function (o, e) { o.k = e.k; o.n = (o.n || 0) + e.n; }),
      hours: group(kind('hour'), function (e) { return e.k; }, function (o, e) { o.k = e.k; o.ms = (o.ms || 0) + e.ms; }),
      daily: group(ev.filter(function (e) { return e.kind === 'time' && e.day >= d30; }), function (e) { return e.day; }, function (o, e) { o.d = e.day; o.ms = (o.ms || 0) + e.ms; }).sort(function (a, b) { return a.d < b.d ? -1 : 1; }),
      errs: top(group(kind('err'), function (e) { return e.app + '\u0001' + e.k; }, function (o, e) { o.a = e.app; o.k = e.k; o.n = (o.n || 0) + e.n; }), 30),
      sess: kind('sess').reduce(function (a, e) { return a + e.n; }, 0),
      today: today
    };
  }

  /* Door counter totals per person over the last `days` days (doors.js days{'YYYY-MM-DD': {s, inst, upg}}), the same shape as the server's shp_doors_insights */
  function doorStatsOf(list, days) {
    var from = denDay(Math.max(1, days || 7) - 1), to = denDay(-1);
    return list.map(function (x) { var t = { u: x.u, doors: 0, inst: 0, upg: 0, days: 0, last: null }, D = (x.v && x.v.days) || {};
      Object.keys(D).forEach(function (k) { if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || k < from || k > to) return; var d = D[k] || {}, n = 0;
        Object.keys(d.s || {}).forEach(function (s) { if (s !== 'nosolicit' && s !== 'vacant') n += +d.s[s] || 0; });
        var i = +d.inst || 0, g = +d.upg || 0; t.doors += n; t.inst += i; t.upg += g; if (n + i + g > 0) { t.days++; if (!t.last || k > t.last) t.last = k; } });
      return t; }).filter(function (t) { return t.doors + t.inst + t.upg > 0; }).sort(function (a, b) { return b.doors - a.doors; });
  }

  /* per-post share totals, the same shape as the server's shp_social_stats */
  function socStatsOf(l) {
    var m = {};
    l.forEach(function (x) { var o = m[x.k] || (m[x.k] = { k: x.k, lib: x.lib, th: x.th, cap: x.cap, shares: 0, saves: 0, copies: 0, total: 0, last: x.at, _w: {} });
      o[x.act === 'share' ? 'shares' : x.act === 'save' ? 'saves' : 'copies']++; o.total++; if (x.at > o.last) o.last = x.at;
      var w = o._w[x.u] || (o._w[x.u] = { u: x.u, name: x.name, sh: 0, n: 0, last: x.at }); w.n++; if (x.act === 'share') w.sh++; if (x.at > w.last) w.last = x.at; });
    return Object.keys(m).map(function (k) { var o = m[k]; o.who = Object.keys(o._w).map(function (u) { return o._w[u]; }).sort(function (a, b) { return b.n - a.n; }); delete o._w; return o; })
      .sort(function (a, b) { return b.shares - a.shares || b.total - a.total; });
  }

  /* ---------- announcements ---------- */
  var AUD = { all: 'Everyone' };
  /* "My organization" (aud 'team', role tiers step 3): everyone under the poster in the reporting tree. f = the poster */
  function orgName(f, mine) { return mine ? 'My organization' : f && f.n ? String(f.n).split(' ')[0] + '\u2019s organization' : 'Their organization'; }
  function audName(a, f) { return a.aud === 'all' ? 'Everyone' : a.aud === 'team' ? orgName(f, me && a.author === me.id) : (DIVS[a.division] || 'Division'); }
  /* how many people are under me (filled by D.orgReady; 0 until then): a leader with nobody under them gets no "My organization" */
  var ORGN = 0;
  function orgCount() { return rows().then(function (l) { ORGN = me ? under(l, me.id).filter(function (p) { return !p.disabled; }).length : 0; return ORGN; }, function () { return ORGN; }); }
  /* may I add calendar events for my organization? a leader (or an admin or owner who leads people), with Calendar > Add to calendar on */
  function teamCal() { return !!me && ROLES[me.role].lv >= 1 && ORGN > 0 && !(me.access && me.access.apps.caladd === false); }

  /* pictures and files: the ones already online stay as they are, new ones are uploaded -> [{ n, u, ty, sz }] */
  function upAll(fl) { return Promise.all(fl.map(function (f) { return f.u ? Promise.resolve(f) : B().upload(f).then(function (u) { return { n: f.name || 'File', u: u, ty: f.type || '', sz: f.size || 0 }; }); })); }
  function each(l, f) { return Promise.all(l.map(function (x) { return f(x).then(null, function () {}); })); }
  /* a calendar form's answers as a cal_events row */
  function calRow(a) { var TM = /^\d\d:\d\d$/, t = TM.test(a.tm || '');
    return { title: String(a.t).slice(0, 120), kind: a.k || 'event', s: a.s, e: a.e && a.e > a.s ? a.e : a.s, st: t ? a.tm : null, et: t && TM.test(a.te || '') ? a.te : null,
      divs: a.org ? [] : (a.divs || []).filter(function (d) { return DIVS[d]; }), org: a.org ? me.id : null }; }
  function plain(t) { return String(t || '').toLowerCase().replace(/[\s\u2013\u2014-]+/g, ' ').trim(); }   /* (as annT in index.html) */

  /* ---------- public API ---------- */
  var D = window.SHPData = {
    config: config, ROLES: ROLES, ROLE_ORDER: ROLE_ORDER, downline: under, canApps: canApps, APPS: APPS, TOOLS: TOOLS, CAPS: { post: 'Send announcements', usage: 'See app usage', perms: 'Admin page' }, AUD: AUD, DIVS: DIVS, TEAMS: TEAMS, TODAY: TODAY, fromDay: fromDay,
    newDay: function () { TODAY = D.TODAY = dayNum(); WK0 = TODAY - (new Date().getDay() + 6) % 7; },   /* (index.html newDay: midnight passed while the app was open) */
    say: say,
    server: SERVER, art: ART,
    sso: !!(EXT && EXT.sso),                               /* the host signs people in (Pulse): no email, password or sign-out controls here */
    isDemo: function () { return true; },                  /* FP+ numbers are samples until Pulse is connected */
    isOwner: function () { return !!me && me.role === 'owner'; },
    /* a Tool this person may use (signed out, or a key that is not a Tool: true) */
    toolOn: function (k) { return !(me && TOOLS[k] && me.access.apps[k] === false); },
    /* any switch on Admin > Permissions (an app, a Tool, a feature like fp3d, a page like fp_awards): false only when it is off for this person */
    can: function (k) { return !(me && me.access && me.access.apps[k] === false); },
    /* a link inside the app ('pitch:3d', 'recruit:history', 'shp:social', ...): does it lead to something switched off for this person?
       (What's New and search leave those out, so nobody sees what they don't have) */
    goOff: function (go) {
      if (!me || !go) return false; var A = me.access.apps, no = function (k) { return A[k] === false; }, m = /^(pitch|recruit|shp):([\w-]+)/.exec(go); if (!m) return false;
      if (m[1] === 'pitch') { if (no('pitch')) return true; if (m[2] === '3d') return no('fp3d'); if (m[2] === 'preview') return no('fp3d'); if (m[2] === 'birdseye') return no('fpbe'); return no(pageKey('pitch', m[2])); }
      if (m[1] === 'recruit') return no('recruit') || no(pageKey('recruit', m[2]));
      var t = m[2]; if (t === 'social') return no('fpsoc') && no('frsoc'); if (t === 'custvids') return no('pitch') || no('fpsoc') || no(pageKey('pitch', 'videos')); if (t === 'newann') return no('ann') || (no('annpost') && no('annall'));
      if (t === 'res') { var rs = /^shp:res\/(\w+)/.exec(go); return no('res') || (!!rs && no('res_' + rs[1])); }
      if (t === 'forum' || t === 'reports') return true;   /* (not in the live app) */
      return /^(cal|calls|doors)$/.test(t) && no(t);
    },
    /* permissions (Admin > Permissions): the catalog, the rules as { 'feature|scope': on }, and owners' switches */
    FEATS: FEATS, FP_PAGES: FP_PAGES, pageKey: pageKey, RANKS: RANKS, permOn: permOn, featDef: featDef, INH: INH,
    permBase: function (m, k) { return permBase(get('perms', null) || {}, m, k); },
    /* one person's own setting for a feature: true / false, or undefined (follows rank and division) */
    /* what one person really gets for an app, Tool or feature: their own setting, else their rank and division, and their Apps and
       Tools switch on. The People card's Apps / Tools switches and its Permissions list both show this, so they always agree (Ethan 2026-12-17) */
    permEff: function (m, k) { var o = (m.access.own || m.access.apps)[k], u, p = parentOf(k); if (powerOf(m) === 'owner') return o !== false;
      if (k === 'frsoon') return SOON.every(function (x) { return D.permEff(m, x); });
      if (p && !D.permEff(m, p)) return false;   /* (inside something that is off for them) */
      u = D.permUser(m.id, k); return !!(u !== undefined ? u : D.permBase(m, k)) && o !== false; },
    SOON: SOON, isSoon: isSoon, permParent: parentOf,
    /* a rank's or division's answer for "All coming-soon sections": true (every section on), false (none) or 'some' */
    soonAll: function (sc) { var R = get('perms', null) || {}, n = SOON.filter(function (k) { return permOn(R, k, sc); }).length; return n === SOON.length ? true : n ? 'some' : false; },
    /* one person's coming-soon sections, all at once (People card): each section gets the answer, kept only where it differs from their rank and division */
    setSoonUser: function (m, on, one) { var sc = 'user:' + m.id, R = get('perms', null) || {}, W = {};   /* (one: only that section changes; the rest keep what they have now) */
      SOON.forEach(function (k) { var u = D.permUser(m.id, k), b = D.permBase(m, k), now = u !== undefined ? u : b, to = !one || one === k ? !!on : now; W[k] = to === b ? null : to; });
      var q = typeof R['frsoon|' + sc] === 'boolean' ? set1('frsoon', sc, null) : Promise.resolve();
      SOON.forEach(function (k) { q = q.then(function () { var u = (get('perms', null) || {})[k + '|' + sc]; if ((typeof u === 'boolean' ? u : null) !== W[k]) return set1(k, sc, W[k]); }); }); return q; },
    permUser: function (id, k) { var R = get('perms', null) || {}, v = R[k + '|user:' + id]; if (typeof v !== 'boolean' && isSoon(k)) v = R['frsoon|user:' + id]; return typeof v === 'boolean' ? v : undefined; },
    /* everyone with a setting of their own: { id: count } */
    permUsers: function () { var o = {}; Object.keys(get('perms', null) || {}).forEach(function (k) { var m = /\|user:(.+)$/.exec(k); if (m) o[m[1]] = (o[m[1]] || 0) + 1; }); return o; },
    permRules: function () { return get('perms', null) || {}; },
    /* fetch the rules; when they changed, this person's apps and Tools follow at once (and Fast Pitch / Fast Recruit through shp_gate) */
    refreshPerms: function () {
      var b = B(); if (!b.perms) return Promise.resolve(false);
      return b.perms().then(function (l) { if (!l) return false; var R = {}, who = {};
        l.forEach(function (x) { if (x && x.feature && x.scope && GONE.indexOf(x.feature) < 0) { R[x.feature + '|' + x.scope] = !!x.allowed; who[x.feature + '|' + x.scope] = { at: x.updated_at || null, by: x.updated_by || null }; } });
        put('permwho', who); var ch = JSON.stringify(R) !== JSON.stringify(get('perms', null) || {}); put('perms', R);
        if (ch && me) { applyPerms(me); gate(); } return ch; }, function () { return false; });
    },
    permWho: function () { return get('permwho', null) || {}; },
    /* on: true / false, or null = back to the default. Owners only (the server checks too) */
    setPerm: function (f, sc, on) {
      if (!me || me.realRole !== 'owner') return Promise.reject(err('Only owners can change permissions'));
      var usr = /^user:/.test(sc), R0 = function () { return get('perms', null) || {}; };
      /* the coming-soon switches follow each other for a rank or a division: frsoon sets every section (their own rules go); a section
         that makes them all the same again moves frsoon there, so a section added later starts with the rest */
      var clear = function () { var q = Promise.resolve(); SOON.forEach(function (k) { q = q.then(function () { if (typeof R0()[k + '|' + sc] === 'boolean') return set1(k, sc, null); }); }); return q; };
      if (!usr && f === 'frsoon' && on != null) return set1(f, sc, !!on).then(clear);
      if (!usr && isSoon(f)) return set1(f, sc, on).then(function () { var v = SOON.map(function (k) { return permOn(R0(), k, sc); }), same = v.every(function (x) { return x === v[0]; });
        if (same && permOn(R0(), 'frsoon', sc) !== v[0]) return set1('frsoon', sc, v[0]).then(clear); });
      return set1(f, sc, on); },
    /* the founding owner's role preview: role key below owner, or 'owner' for their own view again (the page reloads) */
    viewAs: function (role) { if (!me || !me.canView) return; put('viewas', role && role !== 'owner' && ROLES[role] ? role : null); if (RAW) setMe(RAW); },
    /* ...and their division preview: a division key, or their own division (or null) for their own view again (the page reloads) */
    /* View as a person (Admin > People > View as this rep): p = the person as the People list has them; null = back to my own view.
       The page reloads after. Look only (B above); the side bar's pill (nav/shpnav.js) brings the admin back from any app. */
    viewUser: function (p) {
      if (!p) { put('viewuser', null); return true; }
      var real = me && (me.realId ? null : me.realRole); if (!real || (real !== 'owner' && real !== 'admin') || !p.id || p.id === me.id) return false;
      var rr = p.realRole || p.role; if (rr === 'owner' || (real === 'admin' && rr === 'admin')) return false;
      put('viewas', null); put('viewdiv', null);
      put('viewuser', { u: me.id, p: { id: p.id, name: p.n, email: p.email || '', phone: p.phone || '', badge: p.badge || '', role: rr, rank: p.rank, division: p.realTeam != null ? p.realTeam : p.team,
        apps: (p.access && (p.access.own || p.access.apps)) || {}, reports_to: p.boss || null, avatar: p.av || '', created_at: p.created ? new Date(p.created).toISOString() : null, watch: p.watch || [] } });
      return true;
    },
    viewing: function () { return me && me.viewUser ? { id: me.viewUser.id, n: me.viewUser.n, admin: me.realName } : null; },
    canViewAs: function (p) { var real = me && !me.realId && me.realRole; if (!p || !(real === 'owner' || real === 'admin') || p.id === me.id || p.disabled) return false;
      var rr = p.realRole || p.role; return rr !== 'owner' && !(real === 'admin' && rr === 'admin'); },
    viewDiv: function (k) { if (!me || !me.canDiv) return; put('viewdiv', k && DIVS[k] && k !== me.realTeam ? { u: me.id, d: k } : null); if (RAW) setMe(RAW); },
    /* accounts */
    check: checkUp, nameParts: nameParts, joinName: joinName, nameCheck: nameCheck, nameGuess: nameGuess,
    signUp: function (f) { var m = checkUp(f); if (m) return Promise.reject(err(m)); return B().signUp(f).then(function (r) { if (r.me) { setMe(r.me); D.track('signup'); } return { me: r.me ? me : null, confirm: !!r.confirm }; }); },
    /* the badge ID is asked when the account is made (or once, for accounts from before badge IDs), not at sign-in */
    /* step 1 of signing in: the email. With the server a code is emailed ({ confirm }), then verifyEmail() finishes; on this device
       alone the account opens straight away ({ me }). */
    signIn: function (email) {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail(email))) return Promise.reject(err('Enter your Vivint email'));
      return B().signIn(email).then(function (r) {
        if (!r || !r.me) return { confirm: true };
        if (r.me.disabled) { B().signOut(); throw err('Your access has been removed. Talk to your manager.'); }
        setMe(r.me); D.track('signin'); return { me: me };
      });
    },
    /* someone signed in before badge IDs: they add theirs once */
    /* Account settings: the name you go by and your phone (people may change their own; supabase.sql shp_guard) */
    setNamePhone: function (k, v) { v = String(v || '').trim().replace(/\s+/g, ' ');
      if (k === 'name') { var np = nameParts(v), nm = nameCheck(np.f, np.l); if (nm) return Promise.reject(err(nm === 'Enter your last name' ? 'Enter your first and last name' : nm)); return D.updateMe({ name: v.slice(0, 60) }); }
      if (v.replace(/\D/g, '').length < 10) return Promise.reject(err('Enter a 10 digit phone number')); return D.updateMe({ phone: v.slice(0, 20) }); },
    setBadge: function (badge) { badge = String(badge || '').trim().toUpperCase(); if (!BADGE.test(badge)) return Promise.reject(err('Enter your Vivint badge ID')); return D.updateMe({ badge: badge }); },
    /* step 2: the 6-digit code from the email (how: 'signup' for a new account, else a sign-in) */
    verifyEmail: function (email, code, how) { if (!/^\d{6,10}$/.test(String(code || '').replace(/\s/g, ''))) return Promise.reject(err('Enter the code from the email'));
      return B().verify(email, code).then(function (r) {
        if (!r) throw err('Your account is not set up yet. Try again in a minute.');
        if (r.disabled) { B().signOut(); throw err('Your access has been removed. Talk to your manager.'); }
        setMe(r); D.track(how === 'signup' ? 'signup' : 'signin'); return me; }); },
    session: function () {
      return B().restore().then(function (r) {
        if (r && r.disabled) { B().signOut(); D.removed = true; r = null; }
        me = null; if (r) setMe(r); else gate(); if (me) seen(); return me;
      });
    },
    /* (this device stops getting the account's push notifications first: connect/push.js keeps its subscription in pushep) */
    signOut: function () { put('viewuser', null); var ep = get('pushep', null); if (ep && me && B().pushDrop) B().pushDrop(ep).catch(function () {}); put('pushep', null);
      flush(); me = null; gate(); return B().signOut(); },
    me: function () { return me; },
    workEmail: workEmail, mustSwitch: function () { return mustSwitch(); }, emailOk: function () { return emailOk(); },
    /* account settings: the person's own photo (the sign-in email is fixed: a code to that inbox is the whole sign-in) */
    setPhoto: function (dataUrl) { if (dataUrl && dataUrl.length >= 150000) return Promise.reject(err('That photo is too big')); return D.updateMe({ avatar: dataUrl || '' }); },
    updateMe: function (patch) { return B().update(me.id, patch).then(function (r) { ROWS = null; return setMe(r); }); },
    /* numbers (samples until Pulse is connected) */
    stats: function (uid) { return Promise.resolve(statsFor(uid || me.id)); },
    people: function () { return me.access.caps.people ? rows().then(scope) : Promise.resolve([]); },
    person: function (uid) { if (uid === me.id) return Promise.resolve(me); return me.access.caps.people ? rows().then(function (l) { return byId(l, uid); }) : Promise.resolve(null); },
    allPeople: function () { return me.access.caps.people ? rows() : Promise.resolve([me]); },
    /* watch list: the people someone follows (kept on their profile) */
    watchlist: function () { if (!me.access.caps.people) return Promise.resolve([]); return rows().then(function (l) { return (me.watch || []).filter(function (id) { return byId(l, id); }); }); },
    setWatchlist: function (ids) { me.watch = ids; return B().update(me.id, { watch: ids }).then(function (r) { setMe(r); return ids; }); },
    candidates: function () { if (!me.access.caps.people) return Promise.resolve([]); return rows().then(function (l) { return l.filter(function (p) { return p.id !== me.id && !p.disabled; }); }); },
    /* announcements: managers post to their division, admins and the owner to any division or everyone */
    audiences: function () {
      if (!me || !(me.access.caps.post || D.annAll())) return [];
      var org = me.access.caps.post && ORGN > 0 ? [{ k: 'team', n: 'My organization' }] : [];   /* (call D.orgReady() first) */
      if (D.annAll()) return [{ k: 'all', n: 'Everyone' }].concat(org, TEAMS.map(function (t) { return { k: 'div:' + t.id, n: t.n }; }));
      return org;   /* leaders: their organization only; Everyone and divisions are for admins and owners (Ethan 2026-12-12) */
    },
    /* counts the people under me, for audiences() and canTeamCal(); resolves with the count */
    orgReady: function () { return me ? orgCount() : Promise.resolve(0); },
    canTeamCal: function () { return teamCal(); },
    /* may I manage every announcement / the whole calendar? (annall / calall on Admin > Permissions: admins and owners to start, and
       whoever an owner turned it on for) */
    annAll: function () { return !!me && D.can('ann') && D.can('annall'); },
    calAll: function () { return !!me && D.can('cal') && D.can('calall'); },
    /* may I post announcements at all? (Announcements > Post on, and someone to post to: admins and owners anyone, a leader their organization) */
    canPost: function () { return !!me && ((D.annAll() && (ROLES[me.role].lv < 2 || D.can('annpost'))) || (D.can('ann') && D.can('annpost') && ROLES[me.role].lv === 1 && ORGN > 0)); },
    announcements: function () {
      return Promise.all([B().anns(), rows()]).then(function (r) {
        var read = get('read_' + me.id, {}), l = r[1], all = D.annAll();
        return (r[0] || []).filter(function (a) { return !a.deleted_at && ((B0() !== LOCAL && !viewing()) || all || a.author === me.id || a.aud === 'all' || (a.aud === 'team' ? under(l, a.author).some(function (p) { return p.id === me.id; }) : a.division === me.team)); })
          .map(function (a) { var f = a.author === me.id ? me : byId(l, a.author), co = a.aud === 'all';
            /* sent to Everyone: a company-wide announcement, from Smart Home Pros, never a person's name (Ethan 2026-12-12). by = the real author */
            return { id: a.id, from: co ? 'smarthomepros' : a.author, by: a.author, fromName: co || !f ? 'Smart Home Pros' : f.n, fromRole: co || !f ? '' : f.roleName, aud: a.aud, div: a.division || null, audName: audName(a, f), t: Date.parse(a.created_at), urgent: !!a.urgent, title: a.title, body: a.body, files: Array.isArray(a.files) ? a.files : [], read: !!read[a.id] || a.author === me.id }; })
          .sort(function (a, b) { return b.t - a.t; });
      });
    },
    post: function (a) {
      var div = /^div:/.test(a.aud) ? a.aud.slice(4) : null;
      var row = { author: me.id, aud: div ? 'division' : a.aud === 'team' ? 'team' : 'all', division: div, title: a.title, body: a.body, urgent: !!a.urgent };
      /* attachments (photos come in already shrunk): uploaded first, then the post lists them { n: name, u: address, ty: type, sz: bytes } */
      return upAll(a.files || [])
        .then(function (files) { if (files.length) row.files = files; return B().post(row); }).then(function (r) { D.track('post'); return r; });
    },
    /* edit any announcement (annAll). a: title, body, urgent always; aud ('all' | 'team' | 'div:<id>') and files only when they changed:
       files is the whole new list, the ones already online as { n, u, ty, sz } and new ones as picked */
    editAnn: function (id, a) {
      if (!D.annAll()) return Promise.reject(err('Only admins can edit announcements'));
      var p = { title: a.title, body: a.body, urgent: !!a.urgent }, div = /^div:/.test(a.aud || '') ? a.aud.slice(4) : null;
      if (a.aud) { p.aud = div ? 'division' : a.aud === 'team' ? 'team' : 'all'; p.division = div; }
      return (a.files ? upAll(a.files) : Promise.resolve(null)).then(function (fl) { if (fl) p.files = fl; return B().annEdit(id, p); }).then(function (r) { D.track('ann-edit'); return r; });
    },
    /* the calendar events that belong to an announcement: linked to it (ann), or, from before links, a Posts event with its title */
    annEvents: function (l, a) { var k = plain(a.title); return (l || []).filter(function (e) { return e.ann != null ? String(e.ann) === String(a.id) : e.k === 'post' && plain(e.t) === k; }); },
    /* delete an announcement, or restore it (on false): its dates on the calendar go and come back with it. A date that can't follow never
       stops the announcement itself; only dates deleted together with it come back */
    removeAnn: function (a) { if (!D.annAll()) return Promise.reject(err('Only admins can remove announcements'));
      return D.calendar().then(function (c) { return D.annEvents(c.events, a); }, function () { return []; }).then(function (l) {
        return B().trash('ann', a.id, true).then(function (r) { D.track('trash-ann'); return each(l, function (e) { return B().trash('cal', e.id, true); }).then(function () { return r; }); }); }); },
    restoreAnn: function (id) {
      return Promise.all([D.annTrash(), D.calendar().then(null, function () { return { trash: [] }; })]).then(function (r) {
        var a = r[0].filter(function (x) { return String(x.id) === String(id); })[0], l = a ? D.annEvents(r[1].trash, a).filter(function (e) { return e.at >= a.at && e.at - a.at < 3e4; }) : [];
        return D.trash('ann', id, false).then(function (x) { return each(l, function (e) { return B().trash('cal', e.id, false); }).then(function () { return x; }); }); }); },
    /* Recently deleted (supabase/recently-deleted.sql): what was removed in the last 30 days, for the people who may restore it.
       t: 'ann' | 'cal' | 'cc'. trashed() is when a removed row went (its deleted_at, or for a hides row its created_at), in ms */
    TRASH_DAYS: 30,
    trashLeft: function (at) { return Math.max(0, Math.ceil((at + 30 * 864e5 - Date.now()) / 864e5)); },
    trash: function (t, id, on) { return B().trash(t, id, on).then(function (r) { D.track((on ? 'trash-' : 'restore-') + t); return r; }); },
    annTrash: function () {
      if (!D.annAll()) return Promise.resolve([]);
      return B().anns().then(function (l) { return (l || []).filter(function (a) { return a.deleted_at && D.trashLeft(Date.parse(a.deleted_at)) > 0; })
        .map(function (a) { return { id: a.id, title: a.title, files: Array.isArray(a.files) ? a.files : [], at: Date.parse(a.deleted_at) }; }).sort(function (a, b) { return b.at - a.at; }); }); },
    /* social media library: what admins added (the starter content is in shp-poc.js). lib: 'recruit' | 'sell' */
    social: function () {
      return B().socs().then(function (l) { return (l || []).map(function (a) { return { id: a.id, lib: a.lib, cap: a.caption || '', files: Array.isArray(a.files) ? a.files : [], t: Date.parse(a.created_at), mine: a.author === me.id }; })
        .sort(function (a, b) { return b.t - a.t; }); });
    },
    socialPost: function (a) {
      if (ROLES[me.role].lv < 2) return Promise.reject(err('Only admins can add to the library'));
      var fl = a.files || [];
      return Promise.all(fl.map(function (f) { return B().upload(f).then(function (u) { return { n: f.name || 'File', u: u, ty: f.type || '', sz: f.size || 0 }; }); }))
        .then(function (files) { return B().socPost({ author: me.id, lib: a.lib === 'sell' ? 'sell' : 'recruit', caption: a.cap || '', files: files }); }).then(function (r) { D.track('social-add'); return r; });
    },
    socialDel: function (id) { return B().socDel(id); },
    /* Resources page (connect/resources.js): five sections of items an editor adds (resources table). The last list read is kept on
       this device (shpd_res), so the page opens offline and at once. resEdit: who may add, edit and remove (resedit on Admin > Permissions) */
    RES_SECS: ['apps', 'docs', 'comp', 'hs', 'hr'],
    resCached: function () { return get('res', null); },
    resources: function () { var b = B(); if (!b.resList) b = LOCAL;
      return b.resList().then(function (l) { if (l == null) return get('res', null) || []; l = l.map(function (x) { return { id: x.id, sec: x.sec, kind: x.kind, data: x.data || {}, ord: +x.ord || 0 }; }); put('res', l); return l; }); },
    resEdit: function () { return !!me && D.can('resedit'); },   /* (applyPerms: off for every rank until an owner turns it on; admins and owners on) */
    resSave: function (a) { if (!D.resEdit()) return Promise.reject(err('Only admins can edit Resources')); var b = B(); if (!b.resSave) b = LOCAL;
      return b.resSave(a).then(function (r) { D.track('res-' + (a.id ? 'edit' : 'add')); return r; }); },
    resDel: function (id) { if (!D.resEdit()) return Promise.reject(err('Only admins can edit Resources')); var b = B(); if (!b.resDel) b = LOCAL; return b.resDel(id); },
    /* Contacts > Corporate (connect/contacts.js): the changes admins made to the built-in list, as rows { id, data, ord, hidden }.
       The last list read is kept on this device (shpd_cc), so the sheet opens offline with them. ccEdit: who may edit (ccedit) */
    ccCached: function () { return get('cc', null); },
    corpContacts: function () { var b = B(); if (!b.ccList) b = LOCAL; if (!me) return Promise.resolve(get('cc', null));
      return b.ccList().then(function (l) { if (l == null) return get('cc', null); l = l.map(function (x) { return { id: x.id, data: x.data || {}, ord: +x.ord || 0, hidden: !!x.hidden, del: x.deleted_at ? Date.parse(x.deleted_at) : 0 }; }); put('cc', l); return l; }, function () { return get('cc', null); }); },
    ccEdit: function () { return !!me && D.can('ccedit'); },   /* (applyPerms: off for every rank until an owner turns it on; admins and owners on) */
    ccSave: function (rows) { if (!D.ccEdit()) return Promise.reject(err('Only admins can edit corporate contacts')); var b = B(); if (!b.ccSave) b = LOCAL;
      return b.ccSave(rows).then(function (r) { var l = get('cc', null) || [], by = {}; l.forEach(function (x) { by[x.id] = x; });
        rows.forEach(function (x) { by[x.id] = { id: x.id, data: x.data, ord: x.ord, hidden: !!x.hidden, del: by[x.id] ? by[x.id].del || 0 : 0 }; }); put('cc', Object.keys(by).map(function (k) { return by[k]; }));
        D.track('cc-edit'); return r; }); },
    /* remove a team (to Recently deleted, 30 days) or restore it. row { id, data, ord }: a built-in team nobody changed yet gets its row first */
    ccTrash: function (row, on) { if (!D.ccEdit()) return Promise.reject(err('Only admins can edit corporate contacts'));
      var c = get('cc', null) || [], has = c.some(function (x) { return x.id === row.id; });
      return (on && !has ? D.ccSave([{ id: row.id, data: row.data, ord: row.ord, hidden: false }]) : Promise.resolve()).then(function () { return D.trash('cc', row.id, on); }).then(function (r) {
        var l = get('cc', null) || []; l.forEach(function (x) { if (x.id === row.id) { x.del = on ? Date.now() : 0; x.hidden = false; } }); put('cc', l); return r; }); },
    upload: function (f) { return B().upload(f); },
    /* calendar: events admins add (everyone, or chosen divisions) and built-in events they removed.
       { events: [{ id, t, k, s, e, divs, audName }], hides: [built-in keys] } */
    calendar: function () {
      return Promise.all([B().cals(), rows().then(null, function () { return []; })]).then(function (r) { var l = r[0], pl = r[1], all = D.calAll(), annE = D.annAll(), ev = [], hides = [];
        var trash = [], gone = [];
        (l || []).forEach(function (x) { if (x.hides) { hides.push(x.hides);
            /* a removed built-in (not an edit's stand-in, title '~edit'; not an archived announcement): Recently deleted, admins only */
            var at = Date.parse(x.created_at); if ((/^annr:/.test(x.hides) ? annE : /^b:/.test(x.hides) && all) && !x.title && D.trashLeft(at) > 0) gone.push({ id: x.id, key: x.hides, at: at }); return; }
          if (x.deleted_at) { var da = Date.parse(x.deleted_at); if ((all || (annE && x.kind === 'post') || (x.org && x.author === me.id)) && D.trashLeft(da) > 0) trash.push({ id: x.id, t: x.title, ann: x.ann == null ? null : x.ann, k: x.kind || 'event', s: x.s, e: x.e || x.s, tm: x.st || null, at: da }); return; }
          var dv = Array.isArray(x.divs) ? x.divs : [], org = x.org || null, mine = !!org && org === me.id;
          if ((B0() === LOCAL || viewing()) && !all && !(annE && x.kind === 'post') && (org ? !mine && !under(pl, org).some(function (p) { return p.id === me.id; }) : dv.length && dv.indexOf(me.team) < 0)) return;
          /* ed: may I edit or remove it? admins and up any event; a leader the ones they added for their organization */
          ev.push({ id: x.id, t: x.title, k: x.kind || 'event', s: x.s, e: x.e || x.s, tm: x.st || null, te: x.st && x.et || null, divs: dv, org: org, ann: x.ann == null ? null : x.ann, ed: all || (annE && x.kind === 'post') || mine,
            audName: org ? orgName(byId(pl, org), mine) : dv.length ? dv.map(function (d) { return DIVS[d] || d; }).join(', ') : 'Everyone' }); });
        return { events: ev, hides: hides, trash: trash, gone: gone }; });
    },
    calAdd: function (a) {
      /* a.org: for my organization only (leaders: the only choice; admins and up: one of them). a.ann: the announcement this date belongs to */
      if (!D.calAll() && !(a.org && teamCal()) && !(a.k === 'post' && D.annAll())) return Promise.reject(err('Only admins can add to the calendar'));
      if (!a.t || !a.s) return Promise.reject(err('Add a title and a date'));
      var row = calRow(a); row.author = me.id; if (a.org) row.org = me.id; else delete row.org; if (a.ann != null) row.ann = a.ann;
      if (!row.st) { delete row.st; delete row.et; }   /* times only when set: untimed events need no database change */
      return B().calPost(row);
    },
    /* change an added event in place. o: { id, key, org } as shown, a: as calAdd, plus a.keep = still shared with the same people */
    calSave: function (o, a) {
      if (!a.t || !a.s) return Promise.reject(err('Add a title and a date'));
      if (o.id == null || !B().calEdit) return D.calAdd(a).then(function () { return D.calRemove({ id: o.id, key: o.key, org: o.org, k: o.k, edit: 1 }); });   /* (a built-in one: a copy takes its place) */
      var row = calRow(a); if (a.keep) { delete row.org; delete row.divs; }
      return B().calEdit(o.id, row);
    },
    /* remove: an added event goes; a built-in one is hidden for everyone */
    calRemove: function (o) {
      var ann = o.id == null ? /^ann[hr]:/.test(o.key || '') : o.k === 'post';
      if (!(D.calAll() && (o.id != null || !ann)) && !(ann && D.annAll()) && !(o.id != null && o.org && o.org === me.id)) return Promise.reject(err('Only admins can change the calendar'));
      /* o.edit: the old copy of an edited event goes for good; a real removal goes to Recently deleted (30 days) */
      return o.id != null ? (o.edit ? B().calDel(o.id) : B().trash('cal', o.id, true)) : B().calPost({ author: me.id, title: o.edit ? '~edit' : '', hides: String(o.key).slice(0, 200), divs: [] });
    },
    /* "Add to my calendar": this person's private feed key (null without a server or before the database update) */
    calKey: function () { return me && B().calKey ? B().calKey() : Promise.resolve(null); },
    calRestore: function (key) { return B().cals().then(function (l) { var x = (l || []).filter(function (r) { return r.hides === key; })[0]; return x ? B().calDel(x.id) : null; }); },
    /* the library's layout { recruit: { hide: [keys], ord: [keys] }, sell: ... }: admins hide and reorder, everyone sees it */
    socialLayout: function () { return B().socLay(); },
    saveSocialLayout: function (lib, o) {
      if (ROLES[me.role].lv < 2) return Promise.reject(err('Only admins can edit the library'));
      return B().socLaySave(lib === 'sell' ? 'sell' : 'recruit', o);
    },
    markRead: function (id) { var r = get('read_' + me.id, {}); r[id] = 1; put('read_' + me.id, r); return Promise.resolve(); },
    /* owners' controls: role (owners can make owners), apps, access. Nobody changes their own; the founding owner stays */
    setAccess: function (uid, o) {
      /* leaders and admins: apps and Tools only, through shp_set_apps (the server checks it is someone they may change) */
      if (!D.isOwner()) { var ks = Object.keys(o); if (!o.apps || ks.length !== 1 || !B().setApps) return Promise.reject(err('Only an owner can change access'));
        if (uid === me.id) return Promise.reject(err('You can’t change your own access'));
        return rows().then(function (l) { if (!canApps(byId(l, uid), l)) throw err('Not allowed'); return B().setApps(uid, o.apps); })
          .then(function (a) { ROWS = null; D.track('perm'); return rows().then(function (l) { var p = byId(l, uid); if (p && a) p.access.apps = Object.assign({}, ALL_APPS, a); return p; }); }); }
      if (uid === me.id && Object.keys(o).some(function (k) { return k !== 'rank' && k !== 'boss'; })) return Promise.reject(err('You can’t change your own access'));
      var patch = {}; if (o.role && ROLES[o.role]) patch.role = o.role; if (o.rank && ROLES[o.rank] && ROLES[o.rank].lv < 2) patch.rank = o.rank; if ('boss' in o) { if (o.boss === uid) return Promise.reject(err('Someone can’t report to themselves')); patch.reports_to = o.boss || null; } if (o.apps) patch.apps = o.apps; if ('disabled' in o) patch.disabled = !!o.disabled;
      return rows().then(function (l) { var t = byId(l, uid); if (t && t.founder && Object.keys(patch).some(function (k) { return k !== 'rank' && k !== 'reports_to'; })) throw err('The founding owner can’t be changed');
        return B().update(uid, patch); }).then(function (r) { ROWS = null; D.track('perm'); return norm(r); });
    },
    /* usage */
    track: function (a) { if (!me || viewing()) return; Q.push({ t: Date.now(), a: a }); if (!SERVER()) flush(); try { if (window.SHPTrack) SHPTrack.hit(a); } catch (e) {} },
    /* usage insights for the last `days` days, with each person's row joined in; people with no record yet are listed with zeros */
    insights: function (days) {
      try { if (window.SHPTrack) SHPTrack.flush(); } catch (e) {}
      return new Promise(function (res) { setTimeout(res, 400); }).then(function () { return Promise.all([rows(true), B().insights(days)]); }).then(function (r) {
        var lv = ROLES[me.role].lv, ps = lv >= 2 ? r[0].filter(function (p) { return !p.disabled; }) : scope(r[0]).concat([me]), x = r[1] || {};
        var by = {}; (x.users || []).forEach(function (u) { by[u.u] = u; });
        /* "last" is the later of the last day with logged time and the last sign-on (last_seen): time is only logged since Dec 2 and
           only by up-to-date apps, so someone who clearly used the app must not show as "Never" */
        var DF = null; try { DF = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit' }); } catch (e) {}
        function dstr(t) { var d = new Date(t); try { if (DF) return DF.format(d); } catch (e) {} return d.toISOString().slice(0, 10); }
        x.people = ps.map(function (p) { var u = by[p.id] || {}, last = u.last || null, sd = p.lastSeen ? dstr(p.lastSeen) : null; if (sd && (!last || sd > last)) last = sd;
          return { p: p, today: +u.today || 0, week: +u.week || 0, total: +u.total || 0, rng: +u.rng || 0, rdays: +u.rdays || 0, first: u.first || null, days30: +u.days30 || 0, sess30: +u.sess30 || 0, apps: u.apps || {}, last: last }; });
        x.wk0 = dstr(fromDay(WK0).getTime() + 12 * 36e5);   /* this week's Monday */
        x.days = days; return x;
      });
    },
    /* social library: log a share / save / caption copy (k: the post, th: its picture, cap: the start of its caption), and the totals for admins */
    socialShare: function (act, x, lib) { if (!me || !x || !x.k) return; var a = { act: act, lib: String(lib || '').slice(0, 20), k: String(x.k).slice(0, 300),
      th: String(x.th || x.u || '').slice(0, 500), cap: String(x.cap || '').replace(/\s+/g, ' ').slice(0, 140) }; try { B().socShare(a); } catch (e) {} },
    socialStats: function (days) { return B().socStats(days); },
    /* each person's Door counter totals for Insights ({u, doors, inst, upg, days, last}); null when the server can't give them yet */
    doorStats: function (days) { var b = B(); return b.doorStats ? b.doorStats(days).then(null, function () { return null; }) : Promise.resolve(null); },
    usage: function (everyone) {
      flush();
      return Promise.all([rows(true), B().usageRows()]).then(function (r) { var ps = everyone ? r[0] : scope(r[0]).concat([me]); return summarize(ps, r[1]); });
    },
    /* ---------- forum: questions and answers for everyone, Reddit style. Posts have a topic, a score (up minus down votes) and comments
       (one level of replies). Everyone posts, votes and reports; managers and up delete anything, authors their own; reports go to the
       Admin dashboard. Ids are numbers. */
    FORUM_TOPICS: [['general', 'General'], ['sales', 'Sales'], ['recruiting', 'Recruiting'], ['products', 'Products'], ['wins', 'Wins']],
    FORUM_REASONS: [['profanity', 'Profanity'], ['inappropriate', 'Inappropriate'], ['false', 'False claim'], ['other', 'Something else']],
    /* forum notifications: the kinds a person can turn on or off in Settings ('report' is for managers and up; 'post' starts off, forum.js NOPT) */
    FORUM_NOTIF: [['comment', 'Comments on your posts', 'Someone answers a question you asked'], ['reply', 'Replies to your comments', 'Someone replies to something you wrote'],
      ['up', 'Upvotes', 'Your post or comment gets upvoted'], ['post', 'New posts', 'Every new post in the Forum'], ['report', 'Reports to review', 'Someone flags a post or comment']],
    forumActivity: function () { if (!me) return Promise.resolve([]);
      return Promise.all([B().fmActivity(), rows()]).then(function (r) { return (r[0] || []).filter(function (x) { return x.kind !== 'report' || D.forumMod(); }).map(function (x) {
        return { kind: x.kind, t: Date.parse(x.at) || 0, by: x.actor ? D._fmWho(r[1], x.actor) : null, post: x.post, title: x.title || '', snip: String(x.snip || '').replace(/\s+/g, ' ').slice(0, 160), n: +x.n || 1 }; })
        .sort(function (a, b) { return b.t - a.t; }); }); },
    /* personal contacts (Contacts > Customers / Prospects / Recruits): rows as in personal_contacts (supabase.sql). null = no server
       to sync with (artifact, demo): the device's copy is all there is. Signed out: nothing. */
    /* general locations (city, state, time) of the people this person may see on the Admin page, by id; {} when none
       (rep_locations: the database only returns the rows a manager, admin or owner may read) */
    locations: function () { if (!me || !me.access.caps.usage || !B().locs) return Promise.resolve({});
      return B().locs().then(function (l) { var m = {}; (l || []).forEach(function (r) { if (r && r.user_id && (r.city || r.state)) m[r.user_id] = { city: r.city || '', state: r.state || '', at: r.at ? Date.parse(r.at) : null }; }); return m; }, function () { return {}; }); },
    contactsPull: function (since) { if (!me) return Promise.resolve(null); return B().pcPull ? B().pcPull(since || null) : Promise.resolve(null); },
    contactsPush: function (rows) { if (!me) return Promise.reject(err('Signed out')); if (!rows || !rows.length || !B().pcPush) return Promise.resolve(null);
      return B().pcPush(rows.map(function (r) { return { id: r.id, kind: r.kind, name: r.name || '', phone: r.phone || '', email: r.email || '', address: r.address || '', notes: r.notes || '',
        source: r.source || 'manual', ext_id: r.ext_id || null, deleted: !!r.deleted, created_at: r.created_at, updated_at: r.updated_at }; })); },
    /* push notifications on this device (connect/push.js): a server that sends them, and someone signed in */
    pushOk: function () { return !!me && !ART && !!B().pushSave; },
    /* What's new: the keys ("<d> <t>") of entries an admin deleted for everyone; null = can't tell right now. Only admins and owners
       (their real role, not a preview) delete and undo; the database holds the same rule. */
    wnHidden: function () { if (!me || !B().wnHidden) return Promise.resolve(null); return B().wnHidden().then(function (l) { return (l || []).map(function (r) { return r.k; }); }, function () { return null; }); },
    wnCanHide: function () { return !!me && !!B().wnHide && ['admin', 'owner'].indexOf(me.realRole || me.access.role) >= 0 && ROLES[me.access.role].lv >= 2; },
    wnHide: function (k) { return D.wnCanHide() ? B().wnHide(k) : Promise.reject(err('Admins only')); },
    wnUnhide: function (k) { return D.wnCanHide() ? B().wnUnhide(k) : Promise.reject(err('Admins only')); },
    pushKey: function () { return B().pushKey(); },
    pushSave: function (s) { if (!D.pushOk()) return Promise.reject(err('Signed out')); put('pushep', s.endpoint); return B().pushSave({ kind: 'web', endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth, ua: s.ua || '', tz: s.tz || '' }); },
    pushDrop: function (endpoint) { put('pushep', null); return me && B().pushDrop ? B().pushDrop(endpoint) : Promise.resolve(); },
    pushTest: function () { return D.pushOk() && B().pushTest ? B().pushTest() : Promise.reject(err('Signed out')); },
    forumMod: function () { return !!me && ROLES[me.role].lv >= 1; },   /* (sees and settles reports) */
    /* deleting someone else's post or comment: Permissions > Forum (fmdel, Managers and up to start; the server checks the same rule,
       shp_perm in supabase.sql); everyone deletes their own */
    forumDel: function () { return !!me && me.access.apps.fmdel !== false; },
    forumCanPost: function () { return !!me && me.access.apps.fmpost !== false; },
    _fmWho: function (l, id) { var p = id === me.id ? me : byId(l, id); return p ? { id: p.id, n: p.n, av: p.av || '', roleName: p.roleName, role: p.realRole || p.role, teamName: p.teamName, created: p.created } : { id: id || '', n: 'Former member', av: '', roleName: '', role: 'rep', teamName: '', gone: true }; },
    _fmVotes: function (v) { var o = {}; (v || []).forEach(function (x) { o[x.kind + ':' + x.target] = x.v; }); return o; },
    _fmPost: function (x, l, my) { return { id: x.id, t: Date.parse(x.created_at), topic: x.topic || 'general', title: x.title || '', body: x.body || '', score: +x.score || 0, n: +x.comments || 0, by: D._fmWho(l, x.author),
      my: my['post:' + x.id] || 0, mine: x.author === me.id, canDel: x.author === me.id || D.forumDel() }; },
    forum: function () { return Promise.all([B().fmList(), rows()]).then(function (r) { var my = D._fmVotes(r[0].votes); return (r[0].posts || []).map(function (x) { return D._fmPost(x, r[1], my); }); }); },
    forumThread: function (id) { return Promise.all([B().fmThread(+id), rows()]).then(function (r) { if (!r[0].post) throw err('That post was removed'); var my = D._fmVotes(r[0].votes);
      return { post: D._fmPost(r[0].post, r[1], my), comments: (r[0].comments || []).map(function (c) { return { id: c.id, post: c.post, parent: c.parent || null, t: Date.parse(c.created_at), body: c.body || '', score: +c.score || 0, by: D._fmWho(r[1], c.author),
        my: my['comment:' + c.id] || 0, mine: c.author === me.id, canDel: c.author === me.id || D.forumDel() }; }) }; }); },
    forumPost: function (a) { var t = String(a.title || '').trim().replace(/\s+/g, ' '), b = String(a.body || '').trim();
      if (t.length < 3) return Promise.reject(err('Add a title')); if (t.length > 140) return Promise.reject(err('Keep the title under 140 characters')); if (b.length > 4000) return Promise.reject(err('That is too long'));
      var tp = D.FORUM_TOPICS.some(function (x) { return x[0] === a.topic; }) ? a.topic : 'general';
      return B().fmPost({ author: me.id, topic: tp, title: t, body: b }).then(function (r) { D.track('forum-post'); return r; }); },
    forumComment: function (post, body, parent) { var b = String(body || '').trim(); if (!b) return Promise.reject(err('Write something first')); if (b.length > 2000) return Promise.reject(err('That is too long'));
      var row = { author: me.id, post: +post, body: b }; if (parent) row.parent = +parent; return B().fmComment(row).then(function (r) { D.track('forum-reply'); return r; }); },
    /* who voted on a post or comment, newest first: { up: [person], dn: [person] }. Admins and up only (the server refuses the rest) */
    forumSeeVotes: function () { return !!me && ROLES[me.role].lv >= 2; },
    forumVoters: function (kind, id) { if (!D.forumSeeVotes()) return Promise.reject(err('Admins only')); return Promise.all([B().fmVoters(kind === 'comment' ? 'comment' : 'post', +id), rows()]).then(function (r) { var o = { up: [], dn: [] };
      (r[0] || []).slice().sort(function (a, b) { return String(b.created_at || '') < String(a.created_at || '') ? -1 : 1; }).forEach(function (x) { (x.v > 0 ? o.up : o.dn).push(D._fmWho(r[1], x.user_id)); }); return o; }); },
    forumVote: function (kind, id, v) { return B().fmVote(kind === 'comment' ? 'comment' : 'post', +id, v > 0 ? 1 : v < 0 ? -1 : 0); },
    forumRemove: function (kind, id) { return B().fmDel(kind === 'comment' ? 'comment' : 'post', +id).then(function () { D.track('forum-del'); }); },
    forumReport: function (kind, id, reason, note) { if (!D.FORUM_REASONS.some(function (x) { return x[0] === reason; })) return Promise.reject(err('Pick a reason'));
      return B().fmReport({ kind: kind === 'comment' ? 'comment' : 'post', target: +id, reason: reason, note: String(note || '').trim().slice(0, 500) }).then(function () { D.track('forum-report'); }); },
    forumReports: function () { if (!D.forumMod()) return Promise.resolve([]);
      return Promise.all([B().fmReports(), rows()]).then(function (r) { return (r[0] || []).map(function (x) { return { id: x.id, t: Date.parse(x.created_at), kind: x.kind, target: x.target, post: x.post, reason: x.reason, note: x.note || '', snap: x.snap || '', status: x.status || 'open',
        by: D._fmWho(r[1], x.reporter), about: D._fmWho(r[1], x.about), handler: x.handled_by ? D._fmWho(r[1], x.handled_by) : null }; }); }); },
    forumReportSet: function (id, status) { if (!D.forumMod()) return Promise.reject(err('Only managers and up')); return B().fmReportSet(+id, status === 'open' ? 'open' : 'dismissed'); },
    forumProfile: function (uid) { return Promise.all([B().fmUser(uid), rows(), B().fmList()]).then(function (r) { var my = D._fmVotes(r[2].votes), k = 0;
      (r[0].posts || []).forEach(function (x) { k += +x.score || 0; }); (r[0].comments || []).forEach(function (x) { k += +x.score || 0; });
      return { p: D._fmWho(r[1], uid), karma: k, nPosts: (r[0].posts || []).length, nComments: (r[0].comments || []).length, posts: (r[0].posts || []).map(function (x) { return D._fmPost(x, r[1], my); }).sort(function (a, b) { return b.t - a.t; }) }; }); }
  };
})();
