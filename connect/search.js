/* Dashboard: search / ask (the pill left of the announcements bell).
   Finds any place in the app (Fast Pitch pages, products and tabs; Fast Recruit sections; the Dashboard's own places,
   announcements and contacts) and answers questions with the passage in the app that answers them, with a button to go there.
   Everything it knows comes from the app: connect/search.json (tools/search/build.py) plus what the Dashboard has now
   (window.__shpSearch in index.html). Opening a place uses the What's New links (window.shpcGo, connect/poc/shp-poc.js). */
(function () {
  var brand = document.querySelector('.brand'), bell = document.querySelector('.brand .annb'); if (!brand) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var IC = {
    find: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>',
    spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>',
    go: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    'Fast Pitch': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.2 2.8 5.2 13.4h6.1l-1 7.8 8-10.6h-6.1z"/></svg>',
    'Fast Recruit': '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.2" r="3.3"/><path d="M2.8 20c.4-3.5 3-6 6.2-6s5.8 2.5 6.2 6"/><circle cx="17.2" cy="9.4" r="2.5"/><path d="M16.6 14.3c2.6.2 4.4 2.3 4.7 5.7"/></svg>',
    Dashboard: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11L12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/></svg>',
    Announcement: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5a6 6 0 0 1 12 0c0 4.6 1.8 6.3 2.6 7H3.4c.8-.7 2.6-2.4 2.6-7z"/><path d="M10 19.5a2.2 2.2 0 0 0 4 0"/></svg>',
    Contact: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>'
  };
  var COL = { 'Fast Pitch': '5,229,175', 'Fast Recruit': '223,255,26', Dashboard: '150,190,255', Announcement: '255,135,54', Contact: '5,229,175' };

  /* ---------- the pill ---------- */
  /* (index.html has it in the header from the first frame, so the header never shifts when this file arrives) */
  var pill = $('.brand .srp') || document.createElement('button'); pill.type = 'button'; pill.className = 'srp'; pill.setAttribute('aria-label', 'Search or ask'); pill.setAttribute('aria-haspopup', 'dialog');
  if (!pill.firstChild) pill.innerHTML = IC.find + '<span>Search or ask</span>';
  /* always just left of All announcements (or the admins' + before it), whichever order they are added in */
  function place() { var t = $('.brand .annp') || $('.brand .annb') || $('.brand .gear'); if (t && pill.nextElementSibling !== t) t.parentNode.insertBefore(pill, t); else if (!t && !pill.parentNode) brand.appendChild(pill); }
  place(); new MutationObserver(place).observe(brand, { childList: true });

  /* ---------- the panel ---------- */
  var ov = document.createElement('div'); ov.className = 'srch'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Search or ask');
  ov.innerHTML = '<div class="sr-in"><div class="sr-bar"><label class="sr-f">' + IC.find + '<input type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Search the app or ask a question" aria-label="Search the app or ask a question"><button type="button" class="sr-clr" aria-label="Clear">' + IC.x + '</button></label><button type="button" class="sr-x">Cancel</button></div>' +
    '<div class="sr-body"></div></div>';
  document.body.appendChild(ov);
  var inp = $('input', ov), body = $('.sr-body', ov), opener = null;

  /* ---------- the index ---------- */
  var STOP = {};
  ('a an the and or of to in on for at by with from is are was were be been do does did can could should would will i me my we our you your it its this that these those what whats when where who whom which why how much many there here about into than then so if as get got have has had any some all more most just tell show find give need want vivint please').split(' ').forEach(function (w) { STOP[w] = 1; });
  var SYN = { price: 'price', cost: 'price', costs: 'price', much: 'price', pay: 'pay', paid: 'pay', earn: 'pay', earning: 'pay', earnings: 'pay', make: 'pay', salary: 'pay', commission: 'pay', cam: 'camera', cams: 'camera', phone: 'call', number: 'call', contact: 'call' };
  function stem(w) { if (w.length > 4) w = w.replace(/(ies)$/, 'y').replace(/(ing|ed|es|s)$/, ''); return w; }
  function toks(s, q) {
    var o = [], m = String(s || '').toLowerCase().replace(/[’']/g, '').match(/\$?[a-z0-9]+(?:[.,][0-9]+)*%?/g) || [];
    m.forEach(function (w) {
      if (w.charAt(0) === '$') { o.push('price'); w = w.slice(1); }
      if (STOP[w] && !(q && SYN[w])) return;
      if (SYN[w]) o.push(SYN[w]);
      o.push(stem(w.replace(/,/g, '')));
    });
    return o;
  }
  var IDX = null, JS = null, SIG = '', loading = null;
  function build(json) {
    SIG = sig();
    var items = (json && json.items || []).map(function (it) { return { t: it.t, p: it.p || '', g: it.g, go: it.go, x: it.x || '' }; });
    var D = window.__shpSearch ? window.__shpSearch() : { ann: [], cal: '' };
    var lv = (window.SHPData && SHPData.me && SHPData.me() && SHPData.me().lv) || 0;
    [['Calendar', 'shp:cal', 'Calendar of events, trainings, competitions, blitzes and holidays. Coming up: ' + D.cal],
     ['Who to call', 'shp:calls', 'Phone numbers and texts for Vivint support teams.'],
     ['Door counter', 'shp:doors', 'Count doors knocked, installs and your own counters; goals and past days.'],
     ['Forum', 'shp:forum', 'Ask the team, answer each other: posts, comments and votes.'],
     ['Resources', 'shp:res', 'Links to the apps, documents and HR pages reps use.'],
     ['Video library', 'shp:videos', 'Every video in Fast Pitch and Fast Recruit in one place.'],
     ['Notifications', 'shp:ann', 'Announcements, What\u2019s new and every post.'],
     ['Shareable content', 'shp:social', 'Social media posts to share: recruiting and selling photos and videos, with captions.'],
     ['Account settings', 'shp:account', 'Your name, photo, email, phone and badge ID.'],
     ['Settings', 'shp:settings', 'Open on launch, offline downloads, What’s New, Add to Home Screen.'],
     ['Admin', 'shp:admin', 'People, roles, divisions and app usage.', 1],
     ['New announcement', 'shp:newann', 'Post an announcement with photos and an optional date.', 2]
    ].forEach(function (a) { if (!a[3] || lv >= a[3]) items.push({ t: a[0], g: 'Dashboard', go: a[1], x: a[2] }); });
    D.ann.forEach(function (a) { items.push({ t: a.t, g: 'Announcement', ann: a.id, x: a.x }); });
    /* the teams as Contacts has them now (an admin's new number, a hidden or removed team) */
    ((window.shpcContacts && shpcContacts.list && shpcContacts.list()) || []).forEach(function (c) { items.push({ t: c.n, g: 'Contact', go: 'shp:calls', cc: c.n, x: c.n + ' ' + [].concat(c.c, c.t).map(function (p) { return p.replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3'); }).join(' ') }); });
    /* a Tool turned off for this person (Admin > People > Tools) is not found */
    /* ...and nothing switched off for this person on Admin > Permissions (apps, pages, features) */
    items = items.filter(function (it) { return !window.SHPData || !SHPData.goOff || !SHPData.goOff(it.go || ''); });
    /* passages: windows of about 34 words, overlapping, so an answer is never cut in two */
    var P = [], df = {}, N = 0, tl = 0;
    items.forEach(function (it, i) {
      it.tt = toks(it.t + ' ' + it.p); it.tl = (it.t + ' ' + it.p).toLowerCase();
      var w = it.x.split(/\s+/).filter(Boolean);
      for (var s = 0; s < Math.max(1, w.length); s += 20) {
        var txt = w.slice(s, s + 34).join(' '); if (!txt) break;
        var tk = toks(txt), tf = {}; tk.forEach(function (t) { tf[t] = (tf[t] || 0) + 1; });
        Object.keys(tf).forEach(function (t) { df[t] = (df[t] || 0) + 1; });
        P.push({ i: i, k: s / 20, x: txt, tf: tf, n: tk.length }); tl += tk.length; N++;
        if (s + 34 >= w.length) break;
      }
    });
    IDX = { items: items, P: P, df: df, N: N, avg: tl / Math.max(1, N) };
  }
  /* the calendar, announcements, contacts and permissions as they are now: the index is made again only when one of them changed
     (after the panel is up, so opening never waits for it) */
  function sig() { try { return JSON.stringify([window.__shpSearch ? __shpSearch() : 0, window.shpcContacts && shpcContacts.list ? shpcContacts.list() : 0, window.SHPData && SHPData.me && SHPData.me() ? SHPData.me().access : 0]); } catch (e) { return ''; } }
  function fresh() { if (!JS || sig() === SIG) return; build(JS); if (ov.classList.contains('on')) draw(); }
  addEventListener('shp:cc', function () { if (ov.classList.contains('on')) fresh(); });   /* (the teams arrive from the account a moment after the page, connect/contacts.js) */
  function load() {
    if (loading) return loading;
    loading = fetch('connect/search.json?v=3').then(function (r) { return r.json(); }).catch(function () { return { items: [] }; }).then(function (j) { JS = j; build(j); });
    return loading;
  }

  /* ---------- finding ---------- */
  var QW = /^(what|whats|how|when|where|who|why|which|is|are|can|does|do|should|tell|explain)\b/i;
  function search(q) {
    var qt = toks(q, true), ql = q.toLowerCase().trim(), I = IDX; if (!I || !ql) return { places: [], ans: null };
    var uq = qt.filter(function (t, k) { return qt.indexOf(t) === k; });
    /* places: the name first (starts with > a word starts with > contains), then how well the words on it match */
    var best = {};
    I.P.forEach(function (p) {
      var sc = 0; uq.forEach(function (t) { var f = p.tf[t]; if (!f) return; var idf = Math.log(1 + (I.N - I.df[t] + .5) / (I.df[t] + .5)); sc += idf * f * 2.2 / (f + 1.2 * (.25 + .75 * p.n / I.avg)); });
      if (sc > 0 && (!best[p.i] || sc > best[p.i].s)) best[p.i] = { s: sc, p: p };
    });
    var places = I.items.map(function (it, i) {
      var n = 0, tl = it.tl;
      if (tl.indexOf(ql) === 0) n += 12; else if ((' ' + tl).indexOf(' ' + ql) >= 0) n += 8; else if (tl.indexOf(ql) >= 0) n += 5;
      uq.forEach(function (t) { if (it.tt.indexOf(t) >= 0) n += 3; });
      var b = best[i]; return { it: it, s: n + (b ? Math.min(b.s, 12) * .45 : 0), name: n };
    }).filter(function (r) { return r.s > .8; }).sort(function (a, b) { return b.s - a.s; });
    /* the answer: the best passage, when it's a question or a few words */
    var ans = null, words = ql.split(/\s+/).length;
    if (QW.test(ql) || /\?$/.test(ql) || words >= 3) {
      /* every passage with at least 8 words: its match, + the place's name matching the question, + a price on it when the
         question asks what something costs; the dates of a coming event for "when" */
      var top = null, wantP = uq.indexOf('price') >= 0, wantD = /^when\b/.test(ql);
      I.P.forEach(function (p) {
        if (p.n < 8) return; var b = best[p.i]; if (!b) return;
        var sc = 0; uq.forEach(function (t) { var f = p.tf[t]; if (!f) return; var idf = Math.log(1 + (I.N - I.df[t] + .5) / (I.df[t] + .5)); sc += idf * f * 2.2 / (f + 1.2 * (.25 + .75 * p.n / I.avg)); });
        if (!sc) return;
        /* it has to be about the thing asked: a subject word on the passage or in its place's name */
        var subj = uq.filter(function (t) { return t !== 'price' && t !== 'pay'; }), onIt = I.items[p.i].tt.some(function (t) { return subj.indexOf(t) >= 0; });
        var hits = subj.filter(function (t) { return p.tf[t]; }).length, tt = I.items[p.i].tt;
        var cover = subj.filter(function (t) { return p.tf[t] || tt.indexOf(t) >= 0; }).length;
        if (subj.length && cover < Math.ceil(subj.length * (subj.length <= 3 ? 1 : .6))) return;   // every word of a short question (smart + lock, not just smart)
        if (onIt) sc += 2.5;
        sc += hits * .8;
        if (wantP && p.tf.price && (hits || onIt)) sc += 3;
        if (wantD && /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d/i.test(p.x)) sc += 1.5 + 3 / (1 + p.k);   // the soonest first (the calendar is in date order)
        if (!top || sc > top.s) top = { s: sc, p: p };
      });
      if (top && top.s > 3) ans = { it: I.items[top.p.i], x: snip(top.p.x, uq, wantP), s: top.s };
    }
    return { places: places.slice(0, 12), ans: ans, qt: uq };
  }
  /* the part of a passage that answers: the sentence (or ~22 words) with the most question words, and the next one */
  function snip(x, uq, wantP) {
    /* no look-behind pattern here: iPads before iOS 16.4 cannot read a file that has one, so all of Search was missing there */
    var parts = x.replace(/([.!?:])\s+(?=[A-Z0-9$])/g, '$1\u0001').split('\u0001'), bi = 0, bs = -1;
    if (parts.length < 2) { var w = x.split(' '); parts = []; for (var k = 0; k < w.length; k += 11) parts.push(w.slice(k, k + 11).join(' ')); }
    parts.forEach(function (s, k) { var t = toks(s), n = 0; uq.forEach(function (q) { if (t.indexOf(q) >= 0) n += q === 'price' ? (wantP ? 1.5 : 0) : 1; }); if (n > bs) { bs = n; bi = k; } });
    var out = parts[bi]; if (out.split(' ').length < 18 && parts[bi + 1]) out += ' ' + parts[bi + 1];
    return out;
  }
  function mark(x, qt) {
    return esc(x).replace(/\$?[A-Za-z0-9’']+(?:[.,][0-9]+)*%?/g, function (w) { var t = toks(w, true); return t.some(function (k) { return k !== 'price' && qt.indexOf(k) >= 0; }) ? '<b>' + w + '</b>' : w; });
  }
  function where(it) { return it.g + (it.p ? ' › ' + it.p : ''); }

  /* ---------- drawing ---------- */
  /* what to try: only things that lead somewhere (each question here is one the app answers; TNT only while one is coming up) */
  var SUG = [['Outdoor Camera Pro', 'pitch:ocp'], ['Commission Calculator', 'recruit:commission-calculator'], ['Calendar', 'shp:cal'], ['How do I get paid?', 'recruit:5-streams-of-income'], ['When is the next TNT?', 'shp:cal'], ['What is the Military policy?', 'pitch:military']];
  function sugs() { var c = window.__shpSearch ? __shpSearch().cal : ''; return SUG.filter(function (s) { return !(/TNT/.test(s[0]) && !/\bTNT\b/.test(c)) && !(window.SHPData && SHPData.goOff && SHPData.goOff(s[1])); }).map(function (s) { return s[0]; }); }
  var res = [];
  function row(it, i) {
    return '<button type="button" class="sr-r" data-i="' + i + '" style="--c:' + (COL[it.g] || '255,255,255') + '"><span class="sr-ic">' + (IC[it.g] || IC.find) + '</span><span class="sr-tx"><b>' + esc(it.t) + '</b><small>' + esc(where(it)) + '</small></span><i>' + IC.go + '</i></button>';
  }
  function draw() {
    var q = inp.value; ov.classList.toggle('has', !!q);
    if (!q.trim()) {
      res = [];
      body.innerHTML = '<div class="sr-h">Try</div><div class="sr-sug">' + sugs().map(function (s) { return '<button type="button" data-q="' + esc(s) + '">' + (/\?$/.test(s) ? IC.spark : IC.find) + esc(s) + '</button>'; }).join('') + '</div>' +
        '<p class="sr-note">' + IC.spark + 'Ask about anything in Fast Pitch, Fast Recruit or the Dashboard. Answers come from what’s in the app.</p>';
      return;
    }
    if (!IDX) { body.innerHTML = '<div class="sr-wait"></div>'; load().then(draw); return; }
    var r = search(q), h = ''; res = [];
    if (r.ans) {
      res.push(r.ans.it);
      h += '<div class="sr-ans" style="--c:' + (COL[r.ans.it.g] || '255,255,255') + '"><div class="sr-ah">' + IC.spark + '<span>From ' + esc(where(r.ans.it)) + ' › ' + esc(r.ans.it.t) + '</span></div><p>…' + mark(r.ans.x, r.qt) + '…</p><button type="button" class="sr-open" data-i="0">Open ' + esc(r.ans.it.t) + IC.go + '</button></div>';
    }
    var pl = r.places.filter(function (p) { return !r.ans || p.it !== r.ans.it || p.name > 0; });
    if (pl.length) h += '<div class="sr-h">' + (r.ans ? 'Places' : 'Results') + '</div><div class="sr-list">' + pl.map(function (p) { res.push(p.it); return row(p.it, res.length - 1); }).join('') + '</div>';
    if (!h) h = '<div class="sr-none"><b>No matches</b><span>Try other words, or a product, section or person’s name.</span></div>';
    body.innerHTML = h; body.scrollTop = 0;
  }
  function openIt(it) {
    if (!it) return; close();
    setTimeout(function () {
      if (it.cc && window.shpcContacts && shpcContacts.find) { shpcContacts.find(it.cc); return; }
      if (it.ann) { if (window.__annOpen) __annOpen(it.ann); return; }
      if (it.go && window.shpcGo) shpcGo(it.go);
      else if (it.go) { var m = /^(pitch|recruit):(.*)$/.exec(it.go); if (m) location.href = m[1] === 'pitch' ? 'pitch/index.html#go=' + m[2] : 'recruit/index.html#' + m[2]; }
    }, 220);
  }
  var tmr = 0;
  inp.addEventListener('input', function () { clearTimeout(tmr); tmr = setTimeout(draw, 90); });
  inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); if (res[0]) openIt(res[0]); } });
  ov.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });   /* (from a result or a button too, not only the field) */
  body.addEventListener('click', function (e) {
    var s = e.target.closest('[data-q]'); if (s) { inp.value = s.dataset.q; draw(); inp.focus(); return; }
    var b = e.target.closest('[data-i]'); if (b) openIt(res[+b.dataset.i]);
  });
  $('.sr-clr', ov).addEventListener('click', function () { inp.value = ''; draw(); inp.focus(); });
  $('.sr-x', ov).addEventListener('click', close);
  function open() {
    opener = document.activeElement; load(); setTimeout(fresh, 400);
    inp.value = ''; draw();
    ov.classList.add('on'); document.documentElement.classList.add('sr-open');
    inp.focus({ preventScroll: true });   // (inside the tap, so iOS raises the keyboard)
  }
  function close() { if (!ov.classList.contains('on')) return; ov.classList.remove('on'); document.documentElement.classList.remove('sr-open'); inp.blur(); if (opener && opener.focus) opener.focus({ preventScroll: true }); }
  pill.addEventListener('click', function (e) { e.stopPropagation(); open(); });
  window.shpcSearch = { open: open, close: close, _q: function (q) { return IDX ? search(q) : null; }, load: load };
})();
