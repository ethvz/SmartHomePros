/* Smart Home Pros data layer (proof of concept).
   Every screen reads and writes through window.SHPData, never straight from storage or an API. Today it runs on DEMO data
   (a made-up org, numbers generated per rep per day, everything else kept on this device). When the real services are ready,
   set SHPData.config.source = 'live' (plus the Okta and API settings below): the same calls then go to the API, which reads
   Snowflake, and nothing in the screens changes. The API contract is in connect/poc/README.md.
   All calls return Promises so demo and live behave the same. */
(function () {
  'use strict';
  var config = {
    source: 'demo',                       /* 'demo' | 'live' */
    api: '',                              /* live: base URL of the SHP API, e.g. https://api.smarthomepros.com */
    okta: { issuer: '', clientId: '', redirectUri: location.origin + location.pathname, scopes: 'openid profile email groups' }
  };

  /* ---------- roles: each level sees its own people and everyone under them ---------- */
  var ROLES = {
    rep: { n: 'Rep', lv: 0 }, manager: { n: 'Manager', lv: 1 }, regional: { n: 'Regional', lv: 2 }, admin: { n: 'Admin', lv: 3 }
  };
  var APPS = { pitch: 'Fast Pitch', recruit: 'Fast Recruit', pulse: 'Pulse', book: 'Conveyour' };
  var CAPS = { post: 'Send announcements', usage: 'See app usage', perms: 'Change access' };
  /* what each role gets by default; an admin can change any single person (their overrides are kept per person) */
  function roleDefaults(role) {
    var lv = ROLES[role].lv;
    return { apps: { pitch: true, recruit: lv >= 1, pulse: true, book: true }, caps: { post: lv >= 1, usage: lv >= 1, perms: lv >= 3 } };
  }

  /* ---------- demo org (made-up people) ---------- */
  var TEAMS = [{ id: 'summit', n: 'Summit' }, { id: 'ridge', n: 'Ridge' }, { id: 'canyon', n: 'Canyon' }];
  var REPS = {
    summit: ['Kai Morgan', 'Lena Ortiz', 'Owen Pratt', 'Maya Chen', 'Eli Brooks', 'Nora Vance', 'Cole Dunn'],
    ridge: ['Ivy Larsen', 'Jace Holt', 'Ruby Kemp', 'Theo Marsh', 'Ada Price', 'Finn Walsh', 'Zoe Hart'],
    canyon: ['Liam Cross', 'Ava Stone', 'Miles Ford', 'Sage Rivers', 'Luca Bell', 'Ella Shaw', 'Remy Cole']
  };
  var PEOPLE = [{ id: 'u-admin', n: 'Casey Admin', role: 'admin', team: null, region: 'provo' },
    { id: 'u-reg', n: 'Jordan Hale', role: 'regional', team: null, region: 'provo' },
    { id: 'u-m-summit', n: 'Avery Brooks', role: 'manager', team: 'summit', region: 'provo' },
    { id: 'u-m-ridge', n: 'Marcus Reed', role: 'manager', team: 'ridge', region: 'provo' },
    { id: 'u-m-canyon', n: 'Taylor Quinn', role: 'manager', team: 'canyon', region: 'provo' }];
  TEAMS.forEach(function (t) { REPS[t.id].forEach(function (n, i) { PEOPLE.push({ id: 'u-' + t.id + '-' + i, n: n, role: 'rep', team: t.id, region: 'provo' }); }); });
  var BY = {}; PEOPLE.forEach(function (p) { BY[p.id] = p; });
  function teamName(id) { var t = TEAMS.filter(function (x) { return x.id === id; })[0]; return t ? t.n : ''; }

  /* ---------- device storage (demo only) ---------- */
  var NS = 'shpd_';
  function get(k, d) { try { var v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function put(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch (e) {} }

  /* ---------- dates (local, weeks start Monday) ---------- */
  function dayNum(d) { d = d || new Date(); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); }
  function fromDay(n) { var u = new Date(n * 864e5); return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate()); }
  var TODAY = dayNum();

  /* ---------- demo numbers: the same rep on the same day always gets the same FP+ ---------- */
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
  function periodStarts() {
    var t = fromDay(TODAY), dow = (t.getDay() + 6) % 7;
    return { wtd: TODAY - dow, mtd: dayNum(new Date(t.getFullYear(), t.getMonth(), 1)), ytd: dayNum(new Date(t.getFullYear(), 0, 1)) };
  }
  var CACHE = {};
  function statsFor(uid) {
    var c = CACHE[uid]; if (c && c.day === TODAY) return c;
    var p = periodStarts(), days = [];
    for (var n = TODAY - 29; n <= TODAY; n++) days.push({ d: n, v: fpDay(uid, n) });
    var lw = sum(uid, p.wtd - 7, TODAY - 7);
    c = CACHE[uid] = { day: TODAY, uid: uid, today: fpDay(uid, TODAY), wtd: sum(uid, p.wtd, TODAY), mtd: sum(uid, p.mtd, TODAY), ytd: sum(uid, p.ytd, TODAY), lastWtd: lw, days: days, demo: true };
    return c;
  }

  /* ---------- session ---------- */
  var me = null;
  function access(uid) {
    var p = BY[uid], d = roleDefaults(p.role), o = get('acc_' + uid, null) || {};
    var role = o.role && ROLES[o.role] ? o.role : p.role; if (o.role) d = roleDefaults(role);
    var apps = {}, caps = {}; Object.keys(APPS).forEach(function (k) { apps[k] = o.apps && k in o.apps ? !!o.apps[k] : d.apps[k]; });
    Object.keys(CAPS).forEach(function (k) { caps[k] = o.caps && k in o.caps ? !!o.caps[k] : d.caps[k]; });
    return { role: role, apps: apps, caps: caps, custom: !!(o.apps || o.caps || o.role) };
  }
  function person(uid) { var p = BY[uid]; if (!p) return null; var a = access(uid); return { id: p.id, n: p.n, role: a.role, roleName: ROLES[a.role].n, team: p.team, teamName: teamName(p.team), region: p.region, access: a }; }
  /* who a person can see: managers their team, regional and admin everyone (one region in the demo) */
  function scope(uid) {
    var a = person(uid); if (!a) return [];
    var lv = ROLES[a.role].lv;
    return PEOPLE.filter(function (p) { return p.id !== uid && (lv >= 2 || (lv === 1 && p.team === a.team && p.role === 'rep')); }).map(function (p) { return person(p.id); });
  }

  /* ---------- Okta (live): Authorization Code + PKCE, run from the page ---------- */
  function b64u(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function oktaStart() {
    var o = config.okta, v = new Uint8Array(32); crypto.getRandomValues(v); var verifier = b64u(v), state = b64u(crypto.getRandomValues(new Uint8Array(12)));
    sessionStorage.setItem('shp_pkce', JSON.stringify({ v: verifier, s: state }));
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)).then(function (h) {
      location.assign(o.issuer + '/v1/authorize?' + new URLSearchParams({ client_id: o.clientId, response_type: 'code', scope: o.scopes, redirect_uri: o.redirectUri, state: state, code_challenge: b64u(h), code_challenge_method: 'S256' }));
    });
  }
  function oktaFinish() {
    var q = new URLSearchParams(location.search), code = q.get('code'), pk = JSON.parse(sessionStorage.getItem('shp_pkce') || 'null');
    if (!code || !pk || q.get('state') !== pk.s) return Promise.resolve(null);
    var o = config.okta;
    return fetch(o.issuer + '/v1/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', client_id: o.clientId, redirect_uri: o.redirectUri, code: code, code_verifier: pk.v }) })
      .then(function (r) { return r.json(); }).then(function (t) { sessionStorage.removeItem('shp_pkce'); history.replaceState(null, '', location.pathname); if (t.access_token) put('tok', t.access_token); return t; });
  }
  function api(path, opt) {
    opt = opt || {}; var h = { 'Authorization': 'Bearer ' + get('tok', '') }; if (opt.body) h['Content-Type'] = 'application/json';
    return fetch(config.api + path, { method: opt.method || 'GET', headers: h, body: opt.body ? JSON.stringify(opt.body) : undefined }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.status === 204 ? null : r.json(); });
  }

  /* ---------- announcements (demo: kept on this device, seeded with a few) ---------- */
  var AUD = { team: 'My team', region: 'My region', all: 'Everyone' };
  function seedAnn() {
    var h = 36e5, now = Date.now();
    return [
      { id: 'a1', from: 'u-reg', aud: 'region', t: now - 2 * h, urgent: true, title: 'Blitz housing locked in', body: 'Evo Provo Blitz housing is confirmed. Check-in Sunday 4pm. Bring your tablet charged and a photo ID.' },
      { id: 'a2', from: 'u-m-summit', aud: 'team', team: 'summit', t: now - 20 * h, title: 'Team meeting moved', body: 'Tomorrow’s team meeting starts at 9:30 instead of 9. Same room.' },
      { id: 'a3', from: 'u-admin', aud: 'all', t: now - 3 * 24 * h, title: 'New: Smart Home Pros app', body: 'Fast Pitch, Fast Recruit, Pulse and training are all in one app now. Add it to your Home Screen.' },
      { id: 'a4', from: 'u-m-ridge', aud: 'team', team: 'ridge', t: now - 5 * h, title: 'Ridge: doors at 1', body: 'We roll out at 1 sharp. Area map is in the group text.' }
    ];
  }
  function annAll() { var a = get('ann', null); if (!a) { a = seedAnn(); put('ann', a); } return a; }
  function canSee(a, uid) { var p = BY[uid], acc = access(uid); if (!p) return false; if (a.from === uid || acc.role === 'admin') return true;
    if (a.aud === 'all') return true; if (a.aud === 'region') return p.region === (BY[a.from] || {}).region; if (a.aud === 'team') return p.team === a.team || (acc.role === 'regional'); return false; }

  /* ---------- usage (demo: this device's real taps plus made-up history for everyone else) ---------- */
  function usageSeed(uid) {
    var r = rnd(hash(uid + 'use')), quiet = r() < .2, act = quiet ? .06 : .3 + r() * .7, out = [], keys = ['pitch', 'recruit', 'pulse', 'book', 'home'], o = hash(uid) % 3;
    keys = keys.slice(o, 4).concat(keys.slice(0, o), ['home']);   /* each person leans on a different app */
    for (var n = TODAY - 29; n <= TODAY; n++) { if (r() > act || (quiet && n > TODAY - 9)) continue; var k = 1 + Math.floor(r() * 6); for (var i = 0; i < k; i++) out.push({ d: n, a: keys[Math.floor(r() * r() * keys.length)] }); }
    return out;
  }
  function usageOf(uid) { var own = get('use_' + uid, []); return usageSeed(uid).concat(own.map(function (e) { return { d: dayNum(new Date(e.t)), a: e.a }; })); }

  /* ---------- public API ---------- */
  var D = window.SHPData = {
    config: config, ROLES: ROLES, APPS: APPS, CAPS: CAPS, AUD: AUD, TEAMS: TEAMS, TODAY: TODAY, fromDay: fromDay,
    isDemo: function () { return config.source !== 'live'; },
    /* sign-in */
    personas: function () { return Promise.resolve(PEOPLE.filter(function (p, i) { return p.role !== 'rep' || /-0$|-1$/.test(p.id) && p.team === 'summit'; }).map(function (p) { return person(p.id); })); },
    session: function () {
      if (!D.isDemo()) return (location.search.indexOf('code=') >= 0 ? oktaFinish() : Promise.resolve()).then(function () { return get('tok', '') ? api('/me').then(function (u) { me = u; return u; }) : null; });
      var id = get('me', null); me = id && BY[id] ? person(id) : null; return Promise.resolve(me);
    },
    signIn: function (uid) { if (!D.isDemo()) return oktaStart(); put('me', uid); me = person(uid); D.track('signin'); return Promise.resolve(me); },
    signOut: function () { put('me', null); put('tok', ''); me = null; return Promise.resolve(); },
    me: function () { return me; },
    /* numbers */
    stats: function (uid) { return D.isDemo() ? Promise.resolve(statsFor(uid || me.id)) : api('/stats/' + encodeURIComponent(uid || me.id)); },
    people: function () { return D.isDemo() ? Promise.resolve(scope(me.id)) : api('/people'); },
    person: function (uid) { return D.isDemo() ? Promise.resolve(person(uid)) : api('/people/' + encodeURIComponent(uid)); },
    allPeople: function () { return D.isDemo() ? Promise.resolve(PEOPLE.map(function (p) { return person(p.id); })) : api('/people?all=1'); },
    /* watch list: the reps someone follows */
    watchlist: function () {
      if (!D.isDemo()) return api('/watchlist');
      var w = get('watch_' + me.id, null);
      if (!w) { var mine = PEOPLE.filter(function (p) { return p.role === 'rep' && p.id !== me.id && (!me.team || p.team === me.team); }); w = mine.slice(0, 5).map(function (p) { return p.id; }); }
      return Promise.resolve(w.filter(function (id) { return BY[id]; }));
    },
    setWatchlist: function (ids) { if (!D.isDemo()) return api('/watchlist', { method: 'PUT', body: ids }); put('watch_' + me.id, ids); return Promise.resolve(ids); },
    candidates: function () { return Promise.resolve(PEOPLE.filter(function (p) { return p.role === 'rep' && p.id !== me.id; }).map(function (p) { return person(p.id); })); },
    /* announcements */
    announcements: function () {
      if (!D.isDemo()) return api('/announcements');
      var read = get('read_' + me.id, {});
      return Promise.resolve(annAll().filter(function (a) { return canSee(a, me.id); }).sort(function (a, b) { return b.t - a.t; })
        .map(function (a) { var f = BY[a.from]; return Object.assign({}, a, { fromName: f ? f.n : 'Smart Home Pros', fromRole: f ? ROLES[access(f.id).role].n : '', read: !!read[a.id] || a.from === me.id, audName: a.aud === 'team' ? teamName(a.team) + ' team' : AUD[a.aud] }); }));
    },
    audiences: function () { if (!me || !access(me.id).caps.post) return []; var r = access(me.id).role; return r === 'admin' ? ['team', 'region', 'all'] : r === 'regional' ? ['region'] : ['team']; },
    post: function (a) {
      if (!D.isDemo()) return api('/announcements', { method: 'POST', body: a });
      var all = annAll(), n = { id: 'a' + Date.now(), from: me.id, aud: a.aud, team: a.aud === 'team' ? (a.team || me.team) : undefined, t: Date.now(), urgent: !!a.urgent, title: a.title, body: a.body };
      all.push(n); put('ann', all); D.track('post'); return Promise.resolve(n);
    },
    markRead: function (id) { if (!D.isDemo()) return api('/announcements/' + id + '/read', { method: 'POST' }); var r = get('read_' + me.id, {}); r[id] = 1; put('read_' + me.id, r); return Promise.resolve(); },
    /* access */
    access: function (uid) { return D.isDemo() ? Promise.resolve(access(uid || me.id)) : api('/people/' + encodeURIComponent(uid || me.id) + '/access'); },
    setAccess: function (uid, o) { if (!D.isDemo()) return api('/people/' + encodeURIComponent(uid) + '/access', { method: 'PUT', body: o }); if (o === null) put('acc_' + uid, null); else put('acc_' + uid, Object.assign(get('acc_' + uid, {}) || {}, o)); return Promise.resolve(access(uid)); },
    /* usage */
    track: function (a) {
      if (!me) return; var e = { t: Date.now(), a: a };
      if (!D.isDemo()) { var q = get('useq', []); q.push(e); put('useq', q); return; }
      var l = get('use_' + me.id, []); l.push(e); if (l.length > 500) l = l.slice(-500); put('use_' + me.id, l);
    },
    usage: function () {
      if (!D.isDemo()) return api('/usage');
      return D.people().then(function (ps) {
        return ps.concat([me]).map(function (p) {
          var ev = usageOf(p.id), days = {}, apps = {}, wk = 0, last = -1;
          ev.forEach(function (e) { days[e.d] = (days[e.d] || 0) + 1; if (e.d > TODAY - 7) { wk++; if (/^(pitch|recruit|pulse|book|home)$/.test(e.a)) apps[e.a] = (apps[e.a] || 0) + 1; } if (e.d > last) last = e.d; });
          var top = Object.keys(apps).sort(function (a, b) { return apps[b] - apps[a]; })[0];
          var spark = []; for (var n = TODAY - 13; n <= TODAY; n++) spark.push(days[n] || 0);
          return { p: p, week: wk, last: last, top: top, spark: spark, activeDays: Object.keys(days).filter(function (d) { return d > TODAY - 7; }).length };
        });
      });
    }
  };
  /* live: send queued usage now and then */
  setInterval(function () { if (D.isDemo() || !get('tok', '')) return; var q = get('useq', []); if (!q.length) return; put('useq', []); api('/usage', { method: 'POST', body: q }).catch(function () { put('useq', q.concat(get('useq', []))); }); }, 30000);
})();
