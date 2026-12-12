/* Recorder: a Tool for recording a pitch or a recruiting call to study later (Ethan, Dec 12 2026).
   - Where: the side bar's Recorder button (nav/shpnav.js loads this file the first time it is needed), the Dashboard widget
     (data-k "rec", #secRec in index.html) and the Dashboard menu (shp:rec). The card opens in the top window of whichever app is
     open, so closing it does not stop the recording: a small pill keeps the time and a Stop button over every app.
   - Consent: every recording starts from a pop-up that tells the rep to get the other person's OK first (several states need
     everyone's consent) and that recordings are for their own training only, never to be posted.
   - Private and on this device only: audio and transcripts live in this device's IndexedDB ('shp-rec'), filed per signed-in person.
     Nothing is uploaded, and nobody else (admins included) can see them. SHPRecStore below is the only way in, so a native wrapper
     or the Pulse port can swap the storage without touching the screens.
   - Audio is kept as 16 kHz mono PCM in half-second pieces, saved as it is recorded: if iOS stops the microphone (screen locked,
     app switched, moving between Fast Pitch / Fast Recruit / Dashboard) nothing is lost and "Continue" carries on in the same
     recording. iOS web apps cannot record in the background; the native wrapper planned for later can.
   - Transcripts are made on the device by Whisper (tiny.en) running in a worker (connect/rec-asr.js); the model is a one-time
     download of about 40 MB and the audio never leaves the device. They are made 30 seconds at a time, so a long one resumes.
   - Default title: city (only when location permission was already given: no new prompt), date and time. Tap the title to rename. */
(function () {
  'use strict';
  if (window.SHPRec) return;
  var EMB = /[?&](embed|peek)\b/.test(location.search), TOP = (function () { try { return window.top === window; } catch (e) { return false; } })();
  var HOST = TOP && !EMB;   /* only the top window records and shows the card and the pill */
  var S = document.currentScript, BASE = (function () { try { return new URL('./', S.src).href; } catch (e) { return ''; } })();
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var toast = function (m) { if (window.SHPNav && SHPNav.toast) SHPNav.toast(m); else if (window.shpcToast) window.shpcToast(m); };
  var vib = function (n) { try { navigator.vibrate && navigator.vibrate(n || 10); } catch (e) {} };
  var IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var DEV = /iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone|iPod/.test(navigator.userAgent) ? 'iPhone' : 'device';
  var IX = {
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
    wave: '<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>',
    fwd: '<path d="M9 5l7 7-7 7"/>', pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', people: '<circle cx="9" cy="8.5" r="3.3"/><path d="M2.8 20c.4-3.5 3-6 6.2-6s5.8 2.5 6.2 6"/><circle cx="17" cy="9.5" r="2.5"/><path d="M16.6 14.3c2.6.2 4.4 2.3 4.7 5.7"/>',
    save: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
    noshare: '<path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M5 13v6.5h14V13"/><path d="M3.5 3.5l17 17"/>'
  };
  function sv(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + IX[k] + '</svg>'; }
  var PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>', PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/></svg>';

  /* ---------- who: the same person key as the Door counter (connect/doors.js) ---------- */
  function uid() { try { var s = JSON.parse(localStorage.getItem('shpd_sb') || 'null'); if (s && s.uid) return s.uid; } catch (e) {}
    try { var g = JSON.parse(localStorage.getItem('shp_gate') || 'null'); if (g && g.u) return String(g.u); } catch (e) {} return 'me'; }
  function off() { try { var g = JSON.parse(localStorage.getItem('shp_gate') || 'null'); return !!(g && g.u && g.apps && g.apps.rec === false); } catch (e) { return false; } }

  /* ---------- storage (this device only) ---------- */
  var SR = 16000, PIECE = SR / 2;   /* half a second per saved piece */
  var dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('no storage')); return; }
      var q = indexedDB.open('shp-rec', 1);
      q.onupgradeneeded = function () { var d = q.result;
        if (!d.objectStoreNames.contains('recs')) d.createObjectStore('recs', { keyPath: 'id' }).createIndex('u', 'u');
        if (!d.objectStoreNames.contains('pcm')) d.createObjectStore('pcm', { keyPath: ['r', 'q'] }); };
      q.onsuccess = function () { var d = q.result; d.onversionchange = function () { d.close(); dbp = null; }; res(d); };
      q.onerror = function () { rej(q.error); };
    });
    return dbp;
  }
  function tx(stores, mode, fn) { return db().then(function (d) { return new Promise(function (res, rej) {
    var t = d.transaction(stores, mode), out; t.oncomplete = function () { res(out); }; t.onerror = t.onabort = function () { rej(t.error); };
    out = fn(t); }); }); }
  function reqP(r) { return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
  var Store = window.SHPRecStore = {
    list: function () { var u = uid(); return tx(['recs'], 'readonly', function (t) { var o = { a: [] }; t.objectStore('recs').index('u').getAll(u).onsuccess = function (e) { o.a = e.target.result || []; }; return o; })
      .then(function (o) { return o.a.sort(function (a, b) { return b.at - a.at; }); }); },
    get: function (id) { return tx(['recs'], 'readonly', function (t) { var o = {}; t.objectStore('recs').get(id).onsuccess = function (e) { o.r = e.target.result; }; return o; }).then(function (o) { return o.r && o.r.u === uid() ? o.r : null; }); },
    put: function (r) { return tx(['recs'], 'readwrite', function (t) { t.objectStore('recs').put(r); }); },
    del: function (id) { return tx(['recs', 'pcm'], 'readwrite', function (t) { t.objectStore('recs').delete(id); t.objectStore('pcm').delete(IDBKeyRange.bound([id, 0], [id, Infinity])); }); },
    dropAudio: function (id) { return tx(['pcm'], 'readwrite', function (t) { t.objectStore('pcm').delete(IDBKeyRange.bound([id, 0], [id, Infinity])); }); },
    piece: function (r, q, pcm, e) { return tx(['pcm'], 'readwrite', function (t) { t.objectStore('pcm').put({ r: r, q: q, d: pcm.buffer, e: e }); }); },
    /* pieces q0..q1-1, in order */
    pieces: function (r, q0, q1) { return tx(['pcm'], 'readonly', function (t) { var o = { a: [] }; t.objectStore('pcm').getAll(IDBKeyRange.bound([r, q0], [r, q1 == null ? Infinity : q1 - 1])).onsuccess = function (e) { o.a = e.target.result || []; }; return o; }).then(function (o) { return o.a; }); }
  };

  /* ---------- the recording now ---------- */
  var LIVE = 'shprec_live';   /* { id, u }: a recording that is going or was stopped by iOS / a page change, waiting for Continue or Stop */
  var L = null;   /* { rec, stream, ctx, src, node, buf, n, q, lv, ok } */
  var lvls = [];   /* last levels, for the waves */
  function liveKey() { try { var o = JSON.parse(localStorage.getItem(LIVE) || 'null'); return o && o.u === uid() ? o : null; } catch (e) { return null; } }
  function setLive(id) { try { if (id) localStorage.setItem(LIVE, JSON.stringify({ id: id, u: uid() })); else localStorage.removeItem(LIVE); } catch (e) {} }
  var state = 'idle';   /* idle | rec | paused */
  var cur = null;   /* the live or paused recording */
  /* the microphone at the device's rate, made 16 kHz mono in an AudioWorklet (an older ScriptProcessor where there is none) */
  var WORKLET = 'class P extends AudioWorkletProcessor{constructor(){super();this.r=sampleRate/16000;this.a=0;this.s=0;this.c=0;this.o=new Float32Array(1600);this.n=0}' +
    'process(i){var x=i[0]&&i[0][0];if(!x)return true;for(var k=0;k<x.length;k++){this.s+=x[k];this.c++;this.a+=1;if(this.a>=this.r){this.a-=this.r;this.o[this.n++]=this.s/this.c;this.s=0;this.c=0;' +
    'if(this.n===1600){this.port.postMessage(this.o.slice(0));this.n=0}}}return true}}registerProcessor("shp-rec",P);';
  function takeFrames(f) {
    if (!L) return; var b = L.buf, sum = 0;
    for (var i = 0; i < f.length; i++) { var v = Math.max(-1, Math.min(1, f[i])); sum += v * v; b[L.n++] = v < 0 ? v * 32768 : v * 32767;
      if (L.n === PIECE) { flush(); b = L.buf; } }
    var lv = Math.min(1, Math.sqrt(sum / f.length) * 4); lvls.push(lv); if (lvls.length > 64) lvls.shift(); L.lv = lv;
  }
  function flush(part) {
    if (!L || !L.n) return Promise.resolve(); var n = L.n, d = L.buf.slice(0, n), e = 0, k0 = Math.max(0, n - 3200);
    for (var i = k0; i < n; i++) e += Math.abs(d[i]); e = e / Math.max(1, n - k0);   /* (how loud the end of this piece is: transcripts split where it is quiet) */
    var q = cur.q++; cur.dur = (cur.dur || 0) + n / SR; L.n = 0; if (!part) L.buf = new Int16Array(PIECE);
    var p = Store.piece(cur.id, q, d, e); if (Date.now() - (cur._put || 0) > 3000 || part) { cur._put = Date.now(); p = p.then(function () { return Store.put(clean(cur)); }); }
    return p.catch(function () { if (!flush.warned) { flush.warned = 1; toast('This ' + DEV + ' is out of space. Recording stopped.'); stop(); } });
  }
  function clean(r) { var o = {}; Object.keys(r).forEach(function (k) { if (k.charAt(0) !== '_') o[k] = r[k]; }); return o; }
  function mic() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error('nomic'));
    return navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  }
  function begin(rec) {
    /* (called from a tap: iOS only lets sound start and the microphone open from one) */
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return Promise.reject(new Error('nomic'));
    var ctx = new AC(); try { ctx.resume(); } catch (e) {}
    return mic().then(function (stream) {
      L = { stream: stream, ctx: ctx, buf: new Int16Array(PIECE), n: 0, lv: 0 };
      var src = ctx.createMediaStreamSource(stream); L.src = src;
      var go = function (node) { L.node = node; src.connect(node); if (node.connect) { var g = ctx.createGain(); g.gain.value = 0; node.connect(g); g.connect(ctx.destination); } };
      var useSP = function () { var sp = ctx.createScriptProcessor(4096, 1, 1), r = ctx.sampleRate / SR, a = 0, s = 0, c = 0, o = [];
        sp.onaudioprocess = function (ev) { var x = ev.inputBuffer.getChannelData(0); for (var k = 0; k < x.length; k++) { s += x[k]; c++; a += 1; if (a >= r) { a -= r; o.push(s / c); s = 0; c = 0; } }
          if (o.length >= 1600) { takeFrames(new Float32Array(o)); o = []; } }; go(sp); };
      var t = stream.getAudioTracks()[0]; if (t) { t.addEventListener('ended', interrupted); t.addEventListener('mute', function () { setTimeout(function () { if (t.muted && state === 'rec') interrupted(); }, 1500); }); }
      ctx.onstatechange = function () { if (state === 'rec' && (ctx.state === 'interrupted' || ctx.state === 'suspended') && document.hidden) interrupted(); };
      cur = rec; state = 'rec'; setLive(rec.id); paintAll();
      if (ctx.audioWorklet && window.AudioWorkletNode) {
        var u = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
        return ctx.audioWorklet.addModule(u).then(function () { var w = new AudioWorkletNode(ctx, 'shp-rec'); w.port.onmessage = function (e) { takeFrames(e.data); }; go(w); }, useSP);
      }
      useSP();
    }, function (err) { try { ctx.close(); } catch (e) {} throw err; });
  }
  function release() { if (!L) return; try { L.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} try { L.src.disconnect(); L.node.disconnect(); } catch (e) {} try { L.ctx.close(); } catch (e) {} L = null; lvls = []; }
  /* iOS took the microphone (screen locked, app switched): keep what we have, wait for Continue */
  function interrupted() { if (state !== 'rec') return; var p = flush(true); release(); state = 'paused'; paintAll(); return p; }
  function start() {
    if (state !== 'idle') { open(); return; }
    var now = new Date(), rec = { id: 'r' + now.getTime().toString(36) + Math.random().toString(36).slice(2, 6), u: uid(), at: now.getTime(), dur: 0, q: 0, parts: 1, auto: 1, city: '', title: '', tx: [], txq: 0, txs: 'none' };
    rec.title = autoTitle(rec);
    return begin(rec).then(function () { Store.put(clean(rec)); city(rec); vib(12); if (window.SHPTrack && SHPTrack.tap) try { SHPTrack.tap('rec:start'); } catch (e) {} },
      function (e) { cur = null; state = 'idle'; setLive(null); paintAll(); micErr(e); });
  }
  function resume() {
    if (state !== 'paused' || !cur) return; var rec = cur; rec.parts = (rec.parts || 1) + 1;
    return begin(rec).then(function () { Store.put(clean(rec)); vib(10); }, function (e) { state = 'paused'; paintAll(); micErr(e); });
  }
  function stop() {
    if (state === 'idle' || !cur) return Promise.resolve(); var rec = cur, p = state === 'rec' ? flush(true) : Promise.resolve();
    release(); state = 'idle'; cur = null; setLive(null); rec.done = 1;
    return p.then(function () { return Store.put(clean(rec)); }).then(function () { vib(14); paintAll(); view = { k: 'one', id: rec.id }; paint(); asrKick(); });
  }
  function micErr(e) {
    var n = e && (e.name || e.message) || '';
    if (/NotAllowed|Security|Permission/i.test(n)) toast(IOS ? 'Microphone is off for this app. Turn it on in Settings > Safari > Microphone.' : 'Microphone is blocked. Allow it in your browser settings.');
    else if (/nomic|NotFound|Overconstrained/i.test(n)) toast('No microphone found on this ' + DEV + '.');
    else toast('Couldn’t start the microphone. Try again.');
  }
  /* leaving the page (another app, the Dashboard): save the last piece; the next page shows the paused pill */
  addEventListener('pagehide', function () { if (state === 'rec') { flush(true); } });
  document.addEventListener('visibilitychange', function () { if (document.hidden && state === 'rec') flush(true); });

  /* ---------- titles: city (only if location was already allowed), date, time ---------- */
  function fmtD(t) { var d = new Date(t); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }
  function fmtT(t) { return new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }
  function autoTitle(r) { return (r.city ? r.city + ' · ' : '') + fmtD(r.at) + ', ' + fmtT(r.at); }
  function city(rec) {
    if (!navigator.permissions || !navigator.permissions.query || !navigator.geolocation) return;
    navigator.permissions.query({ name: 'geolocation' }).then(function (p) {
      if (p.state !== 'granted') return;   /* never ask: only when the rep already allowed it (Contacts, Bird's-eye view) */
      navigator.geolocation.getCurrentPosition(function (pos) {
        var la = pos.coords.latitude.toFixed(3), lo = pos.coords.longitude.toFixed(3);
        fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=en&lat=' + la + '&lon=' + lo).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
          var a = j && j.address, c = a && (a.city || a.town || a.village || a.hamlet || a.suburb || a.county); if (!c) return;
          var upd = function (r) { if (!r) return; r.city = c; if (r.auto) r.title = autoTitle(r); return Store.put(clean(r)); };
          if (cur && cur.id === rec.id) { cur.city = c; if (cur.auto) cur.title = autoTitle(cur); paintAll(); }
          Store.get(rec.id).then(upd).then(paintAll);
        }, function () {});
      }, function () {}, { maximumAge: 600000, timeout: 10000 });
    }, function () {});
  }

  /* ---------- transcripts (on this device: connect/rec-asr.js, Whisper tiny.en) ---------- */
  var ASR_OK = 'shprec_asr';   /* '1' once the rep agreed to the one-time download (per device) */
  var W = null, wReady = false, wLoad = 0, asrBusy = null, wJobs = {}, wSeq = 0;
  function asrAllowed() { try { return localStorage.getItem(ASR_OK) === '1'; } catch (e) { return false; } }
  function worker() {
    if (W) return W;
    try { W = new Worker(BASE + 'rec-asr.js?v=1', { type: 'module' }); } catch (e) { W = null; return null; }
    W.onmessage = function (e) { var m = e.data || {};
      if (m.type === 'load') { wLoad = m.p; paintAll(); return; }
      if (m.type === 'ready') { wReady = true; return; }
      var j = wJobs[m.id]; if (!j) return; delete wJobs[m.id]; if (m.type === 'done') j.res(m.out); else j.rej(new Error(m.msg || 'asr')); };
    W.onerror = function () { Object.keys(wJobs).forEach(function (k) { wJobs[k].rej(new Error('worker')); }); wJobs = {}; W = null; };
    return W;
  }
  function asr(f32) { var w = worker(); if (!w) return Promise.reject(new Error('worker')); var id = ++wSeq;
    return new Promise(function (res, rej) { wJobs[id] = { res: res, rej: rej }; w.postMessage({ id: id, pcm: f32 }, [f32.buffer]); }); }
  var JUNK = /^\s*[\[(].*[\])]\s*$|^\s*(thank you\.?|thanks for watching!?|you)\s*$/i;
  /* one recording at a time, 30 s at a time, split where it is quiet; the next piece is saved in txq, so it resumes */
  function asrRun(id) {
    if (asrBusy) return asrBusy;
    asrBusy = Store.get(id).then(function step(r) {
      if (!r || r.txs === 'done') return;
      if (r.noAudio) { r.txs = 'done'; return Store.put(r); }
      if (r.txq >= r.q) { r.txs = 'done'; return Store.put(r).then(paintAll); }
      if (r.txs !== 'run') { r.txs = 'run'; Store.put(r); paintAll(); }
      return Store.pieces(r.id, r.txq, r.txq + 60).then(function (ps) {
        if (!ps.length) { r.txs = 'done'; return Store.put(r).then(paintAll); }
        if (cur && cur.id === r.id) return;   /* (still recording: it is written once it is stopped) */
        var take = ps.length;
        if (ps.length === 60) {   /* a full 30 s: end at the quietest piece end between 20 and 30 s */
          var best = 59, be = Infinity; for (var i = 39; i < 60; i++) if (ps[i].e < be) { be = ps[i].e; best = i; } take = best + 1;
        }
        var n = 0; for (var k = 0; k < take; k++) n += ps[k].d.byteLength / 2;
        var f = new Float32Array(n), o = 0, loud = 0;
        for (k = 0; k < take; k++) { var a = new Int16Array(ps[k].d); for (var j = 0; j < a.length; j++) { var v = a[j] / 32768; f[o++] = v; loud += v < 0 ? -v : v; } }
        var t0 = r.txq * 0.5, q1 = r.txq + take;
        var after = function (segs) { return Store.get(r.id).then(function (r2) { if (!r2) return;
          (segs || []).forEach(function (s) { r2.tx.push(s); }); r2.txq = q1; if (r2.txq >= r2.q && r2.done) r2.txs = 'done';
          return Store.put(r2).then(function () { paintAll(); if (r2.txs !== 'done') return step(r2); }); }); };
        if (loud / n < 0.002) return after([]);   /* (silence: Whisper makes words up on silence) */
        return asr(f).then(function (out) {
          var ch = (out && out.chunks) || [], segs = [];
          if (!ch.length && out && out.text) ch = [{ timestamp: [0, n / SR], text: out.text }];
          ch.forEach(function (c) { var s = String(c.text || '').trim(); if (!s || JUNK.test(s)) return; segs.push({ t: Math.round((t0 + ((c.timestamp && c.timestamp[0]) || 0)) * 10) / 10, s: s }); });
          return after(segs);
        });
      });
    }).then(function () { asrBusy = null; }, function (e) {
      asrBusy = null; return Store.get(id).then(function (r) { if (r) { r.txs = 'err'; r.txe = String(e && e.message || e).slice(0, 120); return Store.put(r); } }).then(paintAll);
    });
    return asrBusy;
  }
  /* the next recording that still needs its transcript (only once the rep agreed to the download, and only here in the top window) */
  function asrKick() {
    if (!HOST || !asrAllowed() || asrBusy) return;
    Store.list().then(function (a) { var r = a.filter(function (x) { return x.done && x.txs !== 'done' && x.txs !== 'err'; }).pop(); if (r) asrRun(r.id).then(function () { setTimeout(asrKick, 300); }); }, function () {});
  }

  /* ---------- playback ---------- */
  var au = null, auId = null, auUrl = null;
  function wav(ps) {
    var n = 0; ps.forEach(function (p) { n += p.d.byteLength; });
    var b = new ArrayBuffer(44 + n), v = new DataView(b), w = function (o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, SR, true); v.setUint32(28, SR * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n, true);
    var u8 = new Uint8Array(b), o = 44; ps.forEach(function (p) { u8.set(new Uint8Array(p.d), o); o += p.d.byteLength; });
    return new Blob([b], { type: 'audio/wav' });
  }
  function audio(id) {
    if (au && auId === id) return Promise.resolve(au);
    unload();
    return Store.pieces(id, 0).then(function (ps) { if (!ps.length) return null;
      auId = id; auUrl = URL.createObjectURL(wav(ps)); au = new Audio(); au.preload = 'auto'; au.src = auUrl;
      au.addEventListener('timeupdate', tick); au.addEventListener('play', tick); au.addEventListener('pause', tick); au.addEventListener('ended', tick); return au; });
  }
  function unload() { if (au) { try { au.pause(); } catch (e) {} au.removeAttribute('src'); try { au.load(); } catch (e) {} } if (auUrl) URL.revokeObjectURL(auUrl); au = null; auId = null; auUrl = null; }

  /* Save to Files (Ethan, Dec 12 2026): the audio as a .wav and the transcript as a .txt, downloaded into the Files app (Downloads on
     iPhone and iPad). A download, not the share sheet, so the Recorder itself offers no way to post them. */
  function fileName(r, ext) { return (String(r.title || 'Recording').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Recording') + ext; }
  function dl(blob, name) { var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; a.rel = 'noopener'; a.style.display = 'none';
    document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); URL.revokeObjectURL(u); }, 60000); }
  function saveFiles(id) {
    Store.get(id).then(function (r) { if (!r) return;
      var txt = (r.tx || []).length ? r.title + '\n' + new Date(r.at).toLocaleString('en-US') + ' · ' + clock(r.dur) + '\n\n' + r.tx.map(function (x) { return '[' + clock(x.t) + '] ' + x.s; }).join('\n') + '\n' : '';
      var next = function () { if (txt) setTimeout(function () { dl(new Blob([txt], { type: 'text/plain' }), fileName(r, '.txt')); }, 900); };
      if (r.noAudio) { next(); return; }
      return Store.pieces(id, 0).then(function (ps) { if (ps.length) dl(wav(ps), fileName(r, '.wav')); next(); if (window.SHPTrack && SHPTrack.tap) try { SHPTrack.tap('rec:save'); } catch (e) {} });
    }).catch(function () { toast('Couldn’t save it. Try again.'); });
  }

  /* ---------- the card ---------- */
  var ov = null, view = { k: 'list' }, editing = false, rafT = 0;
  function build() {
    if (ov || !HOST) return;
    ov = document.createElement('div'); ov.className = 'rc-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Recorder');
    ov.innerHTML = '<div class="rc-scrim"></div><div class="rc-card"><button type="button" class="rc-x" aria-label="Close">' + sv('x') + '</button><div class="rc-body"></div></div>';
    document.body.appendChild(ov);
    $('.rc-scrim', ov).addEventListener('click', function () { close(); });
    $('.rc-x', ov).addEventListener('click', function () { close(); });
    ov.addEventListener('click', onTap);
    ov.addEventListener('input', function (e) { if (e.target.classList.contains('rc-seek') && au && au.duration) { au.currentTime = (+e.target.value / 1000) * au.duration; tick(); } });
    ov.addEventListener('keydown', function (e) { if (e.target.classList.contains('rc-name')) { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } else if (e.key === 'Escape') { editing = false; paint(); } } });
    ov.addEventListener('focusout', function (e) { if (e.target.classList.contains('rc-name')) rename(e.target.value); });
  }
  function isOpen() { return !!(ov && ov.classList.contains('on')); }
  function open(id) {
    if (off()) { toast('Recorder is off for you. Ask your manager.'); return; }
    if (!HOST) { try { parent.postMessage({ shp: 'rec-open', id: id || '' }, location.origin); } catch (e) {} return; }
    build(); view = id ? { k: 'one', id: id } : { k: state === 'idle' ? 'list' : 'live' }; editing = false; paint();
    ov.classList.add('on'); document.documentElement.classList.add('shpn-recon'); pill();
    try { if (window.SHPNav && SHPNav.sheet) SHPNav.sheet(true); } catch (e) {}
    setTimeout(function () { var x = $('.rc-x', ov); if (x) x.focus({ preventScroll: true }); }, 60);
    if (window.SHPTrack && SHPTrack.tap) try { SHPTrack.tap('rec:open'); } catch (e) {}
  }
  function close() {
    if (!isOpen()) return; ov.classList.remove('on'); document.documentElement.classList.remove('shpn-recon'); editing = false;
    if (au) au.pause(); try { if (window.SHPNav && SHPNav.sheet) SHPNav.sheet(false); } catch (e) {}
    setTimeout(function () { if (!isOpen()) { unload(); view = { k: 'list' }; } }, 400); pill();
  }
  function toggle() { if (isOpen()) close(); else open(); }
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOpen() && !$('.rc-cf.on')) close(); });
  addEventListener('message', function (e) { if (e.origin === location.origin && e.data && e.data.shp === 'rec-open' && HOST) open(e.data.id || ''); });

  function clock(s) { s = Math.max(0, Math.floor(s || 0)); var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + ('0' + m).slice(-2) : m) + ':' + ('0' + x).slice(-2); }
  function liveSecs() { return cur ? (cur.dur || 0) + (L ? L.n / SR : 0) : 0; }
  function txLine(r) {
    if (r.noAudio && !(r.tx || []).length) return '<em>Audio removed</em>';
    if ((r.tx || []).length) return '<em>' + esc(r.tx.map(function (s) { return s.s; }).join(' ').slice(0, 140)) + '</em>';
    if (r.txs === 'run') return '<em class="st">Writing transcript…</em>';
    if (r.txs === 'done') return '<em>No words heard</em>';
    if (r.txs === 'err') return '<em>Transcript didn’t finish</em>';
    if (!r.done) return '<em class="st">Paused</em>';
    return '<em>No transcript yet</em>';
  }
  var cache = [];
  function paint() {
    if (!ov) return; var b = $('.rc-body', ov);
    if (view.k === 'live' && state === 'idle') view = { k: 'list' };
    if (view.k === 'live') { b.innerHTML = liveV(); loop(); return; }
    if (view.k === 'one') { Store.get(view.id).then(function (r) { if (!r) { view = { k: 'list' }; paint(); return; } if (view.k === 'one' && view.id === r.id) { b.innerHTML = oneV(r); tick(); } }); return; }
    Store.list().then(function (a) { cache = a; if (view.k === 'list') b.innerHTML = listV(a); }, function () { b.innerHTML = listV([]); });
  }
  function listV(a) {
    var used = a.reduce(function (s, r) { return s + (r.noAudio ? 0 : (r.dur || 0)); }, 0) * SR * 2 / 1048576;
    var recB = state === 'idle' ? '<button type="button" class="rc-rec" data-rc="rec"><span class="rc-dot">' + sv('mic') + '</span><span><b>Record</b><small>A pitch or a recruiting call</small></span></button>'
      : '<button type="button" class="rc-rec" data-rc="live"><span class="rc-dot">' + sv('wave') + '</span><span><b>' + (state === 'rec' ? 'Recording · ' : 'Paused · ') + clock(liveSecs()) + '</b><small>Tap to see it</small></span></button>';
    var rows = a.filter(function (r) { return !(cur && cur.id === r.id); }).map(function (r) {
      return '<button type="button" class="rc-row" data-rc="one:' + r.id + '"><span class="rc-ri">' + sv('wave') + '</span><span class="rc-rt"><b>' + esc(r.title) + '</b><small>' + (r.auto && !r.city ? '' : fmtD(r.at) + ' · ' + fmtT(r.at) + ' · ') + clock(r.dur) + '</small>' + txLine(r) + '</span><svg class="rc-chev" viewBox="0 0 24 24" aria-hidden="true">' + IX.fwd + '</svg></button>';
    }).join('');
    return '<div class="rc-hd"><h2>Recorder</h2></div><div class="rc-sub">' + sv('lock') + 'Only you can see these. They stay on this ' + DEV + '.</div>' +
      '<div class="rc-scr">' + recB + (rows ? '<div class="rc-lh">Your recordings</div>' + rows : '<div class="rc-empty"><i>' + sv('wave') + '</i>Record a pitch or a call, then listen back<br>and read the transcript to coach yourself.</div>') + '</div>' +
      (a.length ? '<div class="rc-foot">' + a.length + ' recording' + (a.length === 1 ? '' : 's') + ' · ' + (used < 1 ? '<1' : Math.round(used)) + ' MB on this ' + DEV + '</div>' : '');
  }
  function liveV() {
    var pz = state === 'paused';
    return '<div class="rc-hd"><h2>Recorder</h2></div><div class="rc-scr"><div class="rc-live' + (pz ? ' pz' : '') + '">' +
      '<div class="rc-lt"><i></i>' + (pz ? 'Paused' : 'Recording') + '</div><div class="rc-tm" data-rc-tm>' + clock(liveSecs()) + '</div>' +
      '<div class="rc-ln">' + esc(cur ? cur.title : '') + '</div>' + (pz ? '' : '<canvas class="rc-wave" width="840" height="140"></canvas>') +
      (pz ? '<button type="button" class="rc-go" data-rc="resume">Continue recording</button><div class="rc-hint">The microphone stopped when the ' + DEV + ' locked or the app changed. Everything so far is saved.</div>' : '') +
      '<button type="button" class="rc-stop" data-rc="stop" aria-label="Stop and save"><i></i></button>' +
      (pz ? '' : '<div class="rc-hint">Close this and keep using the app: it keeps recording. Locking the ' + DEV + ' or leaving the app pauses it.</div>') + '</div></div>';
  }
  function oneV(r) {
    var head = editing ? '<input class="rc-name" maxlength="60" value="' + esc(r.title) + '" aria-label="Recording name" autocomplete="off">'
      : '<button type="button" class="rc-tt" data-rc="name" aria-label="Rename"><h2>' + esc(r.title) + '</h2>' + sv('pen') + '</button>';
    var segs = r.tx || [], body;
    if (segs.length) body = '<div class="rc-tx">' + segs.map(function (s, i) { return '<button type="button" class="rc-seg" data-rc="seek:' + s.t + '" data-i="' + i + '"><i>' + clock(s.t) + '</i><span>' + esc(s.s) + '</span></button>'; }).join('') + '</div>' +
      (r.txs === 'run' ? '<div class="rc-note">' + bar(r) + '</div>' : '');
    else if (r.noAudio) body = '<div class="rc-note">The audio was removed.</div>';
    else if (r.txs === 'run') body = '<div class="rc-note"><b>Writing the transcript</b>' + bar(r) + 'Right here on this ' + DEV + '. Keep the app open.</div>';
    else if (r.txs === 'done') body = '<div class="rc-note">No words were heard in this one.</div>';
    else if (r.txs === 'err') body = '<div class="rc-note"><b>The transcript didn’t finish</b>Check the connection the first time (it downloads the speech model), then try again.<button type="button" class="rc-mk" data-rc="mk:' + r.id + '">Try again</button></div>';
    else if (asrAllowed()) body = '<div class="rc-note"><b>Transcript coming</b>' + bar(r) + '<button type="button" class="rc-mk" data-rc="mk:' + r.id + '">Make it now</button></div>';
    else body = '<div class="rc-note"><b>Get a transcript</b>It’s written right here on this ' + DEV + ' and the audio never leaves it. The first time downloads the speech model (about 40 MB, best on Wi-Fi).<button type="button" class="rc-mk" data-rc="mk:' + r.id + '">Make transcript</button></div>';
    return '<div class="rc-hd"><button type="button" class="rc-bk" data-rc="list" aria-label="All recordings">' + sv('back') + '</button>' + head + '</div>' +
      '<div class="rc-meta">' + (r.auto ? '' : fmtD(r.at) + ' · ' + fmtT(r.at) + ' · ') + clock(r.dur) + '</div>' +
      (r.noAudio ? '' : '<div class="rc-pl"><button type="button" class="rc-pb" data-rc="play" aria-label="Play">' + PLAY + '</button><div class="rc-sk"><input class="rc-seek" type="range" min="0" max="1000" value="0" aria-label="Position"><span><b data-rc-at>0:00</b><b>' + clock(r.dur) + '</b></span></div></div>') +
      '<div class="rc-scr">' + body + '</div>' +
      '<div class="rc-acts">' + (r.noAudio && !(r.tx || []).length ? '' : '<button type="button" class="rc-act" data-rc="save:' + r.id + '">' + sv('save') + 'Save to Files</button>') +
      ((r.tx || []).length && !r.noAudio ? '<button type="button" class="rc-act" data-rc="drop:' + r.id + '">Remove audio, keep text</button>' : '') + '<button type="button" class="rc-act del" data-rc="del:' + r.id + '">Delete</button></div>';
  }
  function bar(r) { var p = r.q ? Math.round(100 * (r.txq || 0) / r.q) : 0; if (r.txs === 'run' && wLoad && !wReady && wLoad < 100) return '<div class="rc-bar" style="--p:' + wLoad + '%"><i></i></div><small>Downloading the speech model · ' + wLoad + '%</small>';
    return '<div class="rc-bar" style="--p:' + p + '%"><i></i></div>'; }
  function tick() {
    if (!ov || view.k !== 'one') return; var pb = $('.rc-pb', ov), sk = $('.rc-seek', ov), at = $('[data-rc-at]', ov); if (!pb) return;
    var playing = au && !au.paused, t = au ? au.currentTime : 0, d = au && isFinite(au.duration) ? au.duration : 0;
    pb.innerHTML = playing ? PAUSE : PLAY; pb.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    if (sk && d && document.activeElement !== sk) sk.value = Math.round(1000 * t / d); if (sk) sk.style.setProperty('--p', (d ? 100 * t / d : 0) + '%'); if (at) at.textContent = clock(t);
    var segs = $$('.rc-seg', ov), on = -1; segs.forEach(function (s, i) { if (+s.dataset.rc.split(':')[1] <= t + 0.05) on = i; });
    segs.forEach(function (s, i) { var y = i === on && (playing || t > 0); if (s.classList.contains('on') !== y) { s.classList.toggle('on', y); if (y && playing) s.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } });
  }
  /* the live view's clock and waves, and the pill's, while recording */
  function loop() {
    cancelAnimationFrame(rafT);
    var n = 0, fr = function () {
      if (state === 'idle') { barMark(); return; } var tm = clock(liveSecs());
      if (ov && view.k === 'live' && isOpen()) { var t = $('[data-rc-tm]', ov); if (t && t.textContent !== tm) t.textContent = tm; draw($('.rc-wave', ov), 48); }
      if (pl && pl.classList.contains('in')) { var pt = $('.rc-pt', pl); if (pt && pt.textContent !== tm) pt.textContent = tm; draw($('canvas', pl), 6); }
      if (++n % 15 === 0) pill();   /* (the bar shown or hidden, the time on its button) */
      rafT = requestAnimationFrame(fr);
    };
    rafT = requestAnimationFrame(fr);
  }
  function draw(c, nBars) {
    if (!c || state !== 'rec') return; var g = c.getContext('2d'), W2 = c.width, H2 = c.height, bw = W2 / nBars; g.clearRect(0, 0, W2, H2);
    g.fillStyle = nBars > 10 ? 'rgb(5,229,175)' : '#fff';
    for (var i = 0; i < nBars; i++) { var v = lvls[lvls.length - nBars + i] || 0, h = Math.max(H2 * 0.08, v * H2); var x = i * bw + bw * 0.2, w = bw * 0.6, y = (H2 - h) / 2;
      g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, w / 2); else g.rect(x, y, w, h); g.fill(); }
  }
  function rename(v) {
    if (!editing || view.k !== 'one') return; editing = false; v = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 60); var id = view.id;
    Store.get(id).then(function (r) { if (!r) return; if (v && v !== r.title) { r.title = v; r.auto = 0; } else if (!v) { r.auto = 1; r.title = autoTitle(r); } return Store.put(r); }).then(function () { paint(); paintW(); });
  }
  function onTap(e) {
    var b = e.target.closest('[data-rc]'); if (!b || !ov.contains(b)) return; var v = b.dataset.rc.split(':'), a = v[0], id = v.slice(1).join(':');
    switch (a) {
      case 'rec': confirmRec(); break;
      case 'live': view = { k: 'live' }; paint(); break;
      case 'stop': stop(); break;
      case 'resume': resume(); break;
      case 'list': editing = false; unload(); view = { k: 'list' }; paint(); break;
      case 'one': view = { k: 'one', id: id }; editing = false; paint(); break;
      case 'name': editing = true; paint(); setTimeout(function () { var i = $('.rc-name', ov); if (i) { i.focus(); i.select(); } }, 30); break;
      case 'play': audio(view.id).then(function (x) { if (!x) return; if (x.paused) x.play().catch(function () {}); else x.pause(); }); break;
      case 'seek': var t = +id; audio(view.id).then(function (x) { if (!x) return; var go = function () { x.currentTime = t; x.play().catch(function () {}); tick(); };
        if (x.readyState >= 1) go(); else x.addEventListener('loadedmetadata', go, { once: true }); }); break;
      case 'mk': try { localStorage.setItem(ASR_OK, '1'); } catch (x) {} Store.get(id).then(function (r) { if (!r) return; if (r.txs === 'err') { r.txs = 'none'; } return Store.put(r); }).then(function () { asrRun(id).then(function () { setTimeout(asrKick, 300); }); paint(); }); break;
      case 'save': ask('Save to Files?', 'The audio' + ' and transcript go to the Files app on this ' + DEV + ' (Downloads). Once there, keep them private: never post or share them.', 'Save', function () { saveFiles(id); }); break;
      case 'drop': ask('Remove the audio?', 'The transcript stays. The audio can’t be brought back.', 'Remove audio', function () {
        unload(); Store.dropAudio(id).then(function () { return Store.get(id); }).then(function (r) { if (!r) return; r.noAudio = 1; return Store.put(r); }).then(function () { paint(); paintW(); }); }); break;
      case 'del': ask('Delete this recording?', 'The audio and transcript are removed from this ' + DEV + '. This can’t be undone.', 'Delete', function () {
        unload(); Store.del(id).then(function () { view = { k: 'list' }; paint(); paintW(); toast('Recording deleted'); }); }); break;
    }
  }

  /* ---------- the consent pop-up (every time; also used for delete) ---------- */
  var cf = null;
  function cfBuild() {
    if (cf) return cf; cf = document.createElement('div'); cf.className = 'rc-cf'; cf.setAttribute('role', 'alertdialog'); cf.setAttribute('aria-modal', 'true');
    cf.innerHTML = '<div class="rc-scrim"></div><div class="rc-cp"></div>'; document.body.appendChild(cf);
    $('.rc-scrim', cf).addEventListener('click', cfClose); return cf;
  }
  function cfClose() { if (cf) cf.classList.remove('on'); }
  function confirmRec() {
    if (off()) { toast('Recorder is off for you. Ask your manager.'); return; }
    if (state !== 'idle') { open(); return; }
    if (!HOST) { open(); return; }
    var c = cfBuild(), p = $('.rc-cp', c);
    p.innerHTML = '<i>' + sv('mic') + '</i><h3>Record for training?</h3><ul>' +
      '<li>' + sv('people') + '<span><b>Ask first.</b> “Mind if I record this to coach myself?” Many states require everyone’s OK.</span></li>' +
      '<li>' + sv('noshare') + '<span><b>For your training only.</b> Never post or share it. It protects the homeowner’s and recruit’s privacy.</span></li>' +
      '<li>' + sv('lock') + '<span>It stays on this ' + DEV + '. Only you can see it.</span></li></ul>' +
      '<button type="button" class="rc-ok">They said OK · Record</button><button type="button" class="rc-no">Cancel</button>';
    c.setAttribute('aria-label', 'Record for training?');
    $('.rc-ok', p).onclick = function () { cfClose(); if (!isOpen()) open(); view = { k: 'live' }; var s = start(); paint(); if (s && s.then) s.then(function () { if (state !== 'idle') { view = { k: 'live' }; paint(); } }); };
    $('.rc-no', p).onclick = cfClose;
    c.classList.add('on'); setTimeout(function () { var o = $('.rc-no', p); if (o) o.focus({ preventScroll: true }); }, 60);
  }
  function ask(t, s, okL, fn) {
    var c = cfBuild(), p = $('.rc-cp', c);
    p.innerHTML = '<h3>' + esc(t) + '</h3><ul><li style="justify-content:center;text-align:center">' + esc(s) + '</li></ul><button type="button" class="rc-ok">' + esc(okL) + '</button><button type="button" class="rc-no">Cancel</button>';
    c.setAttribute('aria-label', t); $('.rc-ok', p).onclick = function () { cfClose(); fn(); }; $('.rc-no', p).onclick = cfClose; c.classList.add('on');
  }

  /* ---------- the pill: recording (or paused) while the card is closed, over every app ---------- */
  /* on an iPad with the side bar open, the bar's Recorder button shows it instead (red with the time, or Paused): nothing floats over
     the app. Elsewhere (phones, bar hidden, Recorder under More) a small pill does, and it can be dragged out of the way. */
  var pl = null, PPOS = 'shprec_pill';
  function onBar() { var h = document.documentElement, b = h.classList.contains('shpn-railon') && document.querySelector('.shpn-rail .shpn-rrec'); if (!b) return false;
    var r = b.getBoundingClientRect(), sc = b.closest('.shpn-rscr'), c = sc ? sc.getBoundingClientRect() : { top: 0, bottom: innerHeight };   /* (scrolled out of sight in a short bar's list: the pill shows instead) */
    return r.height > 0 && r.top + r.height / 2 >= c.top && r.top + r.height / 2 <= c.bottom; }
  function barMark() { var h = document.documentElement, r = state === 'rec', z = state === 'paused';
    if (h.classList.contains('shpn-recrec') !== r) h.classList.toggle('shpn-recrec', r); if (h.classList.contains('shpn-recpz') !== z) h.classList.toggle('shpn-recpz', z);
    var t = r ? '"' + clock(liveSecs()) + '"' : ''; if (h.style.getPropertyValue('--shpn-rect') !== t) { if (t) h.style.setProperty('--shpn-rect', t); else h.style.removeProperty('--shpn-rect'); } }
  function pillAt() { if (!pl) return; var o = null; try { o = JSON.parse(localStorage.getItem(PPOS) || 'null'); } catch (e) {}
    if (!o) { pl.style.left = ''; pl.style.top = ''; return; }
    var w = pl.offsetWidth || 160, hh = pl.offsetHeight || 44; pl.style.left = Math.max(w / 2 + 6, Math.min(innerWidth - w / 2 - 6, o.x * innerWidth)) + 'px'; pl.style.top = Math.max(6, Math.min(innerHeight - hh - 6, o.y * innerHeight)) + 'px'; }
  function pillDrag(p) {
    var d = null;
    p.addEventListener('pointerdown', function (e) { if (e.target.closest('.rc-ps, .rc-pc')) return; var r = p.getBoundingClientRect(); d = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: r.left + r.width / 2, ty: r.top, on: false }; });
    p.addEventListener('pointermove', function (e) { if (!d || e.pointerId !== d.id) return; var dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.on && Math.abs(dx) + Math.abs(dy) < 8) return; if (!d.on) { d.on = true; try { p.setPointerCapture(d.id); } catch (x) {} p.classList.add('drag'); }
      var w = p.offsetWidth, hh = p.offsetHeight; p.style.left = Math.max(w / 2 + 6, Math.min(innerWidth - w / 2 - 6, d.cx + dx)) + 'px'; p.style.top = Math.max(6, Math.min(innerHeight - hh - 6, d.ty + dy)) + 'px'; e.preventDefault(); });
    var end = function (e) { if (!d || e.pointerId !== d.id) return; var was = d.on; d = null; p.classList.remove('drag'); if (!was) return; p.__moved = Date.now();
      try { localStorage.setItem(PPOS, JSON.stringify({ x: parseFloat(p.style.left) / innerWidth, y: parseFloat(p.style.top) / innerHeight })); } catch (x) {} };
    p.addEventListener('pointerup', end); p.addEventListener('pointercancel', end);
    addEventListener('resize', pillAt);
  }
  function pill() {
    if (!HOST) return; barMark(); var want = state !== 'idle' && !isOpen() && !onBar();
    if (want && !pl) {
      pl = document.createElement('div'); pl.className = 'rc-pill'; pl.setAttribute('role', 'status');
      pl.innerHTML = '<button type="button" class="rc-pm" aria-label="Open the Recorder"><i></i><span class="rc-pt">0:00</span><canvas width="68" height="40"></canvas></button><button type="button" class="rc-pc">Continue</button><button type="button" class="rc-ps" aria-label="Stop and save"><i></i></button>';
      document.body.appendChild(pl); pillDrag(pl); pillAt();
      $('.rc-pm', pl).addEventListener('click', function () { if (Date.now() - (pl.__moved || 0) > 300) open(); });
      $('.rc-pc', pl).addEventListener('click', function () { resume(); });
      $('.rc-ps', pl).addEventListener('click', function () { stop().then(function () { toast('Saved to Recorder'); }); });
    }
    if (!pl) return; pl.classList.toggle('pz', state === 'paused'); $('.rc-pt', pl).textContent = clock(liveSecs());
    if (want !== pl.classList.contains('in')) { void pl.offsetWidth; pl.classList.toggle('in', want); }
    if (want) loop();
  }

  /* ---------- the Dashboard widget (#secRec): Record, and the latest recordings ---------- */
  var el = document.getElementById('secRec');
  function face(sz) {
    var a = cache.filter(function (r) { return !(cur && cur.id === r.id); }), n = sz === 'l' ? 5 : 2;
    var rb = state === 'idle' ? '<button type="button" class="rc-wr" data-rcw="rec" aria-label="Record"><span class="rc-dot">' + sv('mic') + '</span><b>Record</b></button>'
      : '<button type="button" class="rc-wr live" data-rcw="open" aria-label="Open the recording"><span class="rc-dot">' + sv('wave') + '</span><b>' + (state === 'rec' ? 'Recording' : 'Paused') + '</b></button>';
    var list = a.slice(0, n).map(function (r) { return '<button type="button" class="rc-wi" data-rcw="one:' + r.id + '"><i>' + sv('wave') + '</i><span><b>' + esc(r.title) + '</b><small>' + clock(r.dur) + ((r.tx || []).length ? ' · transcript' : '') + '</small></span></button>'; }).join('');
    return '<div class="rc-wf" data-sz="' + sz + '"><div class="wt rc-wh"><svg viewBox="0 0 24 24">' + IX.mic + '</svg><span>Recorder</span></div><div class="rc-wb">' + rb +
      (list ? '<div class="rc-wl">' + list + '</div>' : '<div class="rc-we">Record a pitch or a call to study it later. Only you can see your recordings.</div>') + '</div></div>';
  }
  function paintW() { if (!el || !window.SHPW) return; Store.list().then(function (a) { cache = a; SHPW.render(el); if (window.shpcFit) shpcFit(); }, function () { SHPW.render(el); }); }
  if (el && window.SHPW) {
    SHPW.faces.rec = face;
    el.addEventListener('click', function (e) {
      if (document.body.classList.contains('wedit')) return;
      var b = e.target.closest('[data-rcw]'); if (!b) { if (e.target.closest('.wf')) { e.preventDefault(); e.stopPropagation(); open(); } return; }
      e.preventDefault(); e.stopPropagation(); var v = b.dataset.rcw.split(':');
      if (v[0] === 'rec') confirmRec(); else if (v[0] === 'one') open(v.slice(1).join(':')); else open();
    }, true);
    paintW();
  }
  function paintAll() { if (isOpen()) { if (view.k === 'live' || view.k === 'list') paint(); else if (view.k === 'one') paint(); } pill(); if (el) paintW(); }

  /* ---------- a recording that a page change or iOS stopped: show it paused ---------- */
  if (HOST) {
    var lk = liveKey();
    if (lk) Store.get(lk.id).then(function (r) {
      if (!r || r.done) { setLive(null); return; }
      if (Date.now() - r.at > 6 * 3600e3) { r.done = 1; setLive(null); return Store.put(r).then(asrKick); }   /* (left paused for hours: keep it as it is) */
      cur = r; state = 'paused'; pill(); paintAll();
    }, function () {});
    setTimeout(asrKick, 4000);
  }
  addEventListener('storage', function (e) { if (e.key === 'shpd_sb') { unload(); cache = []; paintAll(); } });

  window.SHPRec = { open: open, close: close, toggle: toggle, isOpen: isOpen, record: confirmRec, state: function () { return state; } };
})();
