/* Smart Home Pros: push notifications on this device (Forum answers, replies, upvotes, new posts (opt-in) and, for managers and up,
   reports; and a What's new summary at 7 AM in the device's time zone when there is something new), on the lock screen even with
   the app closed.
   On by default: once permission is given, the device subscribes by itself on every Dashboard visit. iOS only asks for permission
   after a tap, so the Dashboard offers it once (shp-poc.js, "Turn on notifications"); Settings > Forum notifications has the switch.
   iPhone / iPad: iOS 16.4+ and only the Home Screen app (Safari tabs can't get pushes).
   The switch is per device (shpc_push '0' = turned off here; not synced). Which kinds come follows the account (shpc_fmn).
   Sender: supabase/functions/shp-push; the subscription goes through SHPData (shp-data.js), so a host's own backend (and the native
   app later, with APNs) plugs in the same way.
   window.SHPPush = { state(): Promise<'on'|'off'|'ask'|'denied'|'home'|'none'>, on(): Promise<state>, off(), test(), offer(): bool, sync() } */
(function () {
  'use strict';
  function D() { return window.SHPData || null; }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  var SA = navigator.standalone === true || !!(window.matchMedia && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches);
  var IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  var API = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  /* the Dashboard's own offline helper (sw.js) shows the notifications; it is only installed on the live site */
  var HOST = location.protocol === 'https:' && /github\.io$/.test(location.hostname) || !!window.__shpPushDev;
  var REG = null, KEY = ls('shpd_pushkey') || null, busy = null;

  function u8(b64) { var s = b64.replace(/-/g, '+').replace(/_/g, '/'); s += '==='.slice((s.length + 3) % 4); var r = atob(s), a = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) a[i] = r.charCodeAt(i); return a; }
  function b64(buf) { var u = new Uint8Array(buf), s = ''; for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function told(st) { try { dispatchEvent(new CustomEvent('shppush-change', { detail: st })); } catch (e) {} return st; }   /* (Settings repaints its switch) */
  function wanted() { return ls('shpc_push') !== '0'; }
  function perm() { try { return Notification.permission; } catch (e) { return 'default'; } }
  function signedIn() { return !!(D() && D().pushOk && D().pushOk()); }

  function reg() {
    if (REG) return Promise.resolve(REG);
    if (!API || !HOST) return Promise.resolve(null);
    return navigator.serviceWorker.getRegistration('./').then(function (r) { return r || navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); })
      .then(function (r) { REG = r; return r; }, function () { return null; });
  }
  function key() {
    if (KEY) return Promise.resolve(KEY);
    return D().pushKey().then(function (k) { if (k) { KEY = k; ls('shpd_pushkey', k); } return KEY; });
  }
  /* send this device's subscription for whoever is signed in now (also moves it to them after an account switch) */
  function save(sub) { var j = sub.toJSON ? sub.toJSON() : {}, k = j.keys || {};
    if (!k.p256dh && sub.getKey) { k.p256dh = b64(sub.getKey('p256dh')); k.auth = b64(sub.getKey('auth')); }
    return D().pushSave({ endpoint: sub.endpoint, p256dh: k.p256dh, auth: k.auth, ua: navigator.userAgent.slice(0, 300), tz: tz() }).then(function () { return 'on'; }); }
  function tz() { try { return (Intl.DateTimeFormat().resolvedOptions().timeZone || '').slice(0, 64); } catch (e) { return ''; } }   /* (the What's new summary comes at 7 AM here) */
  function subscribe(r) { return key().then(function (k) { return r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8(k) }); }); }
  /* a subscription made with an older key won't work with the current one: start over */
  function fresh(r, sub) {
    if (!sub) return subscribe(r);
    var o = sub.options && sub.options.applicationServerKey;
    if (o && KEY && b64(o) !== KEY) return sub.unsubscribe().then(function () { return subscribe(r); }, function () { return subscribe(r); });
    return Promise.resolve(sub);
  }

  function state() {
    if (!signedIn()) return Promise.resolve('none');
    if (!API) return Promise.resolve(IOS && !SA ? 'home' : 'none');
    if (IOS && !SA) return Promise.resolve('home');
    var p = perm(); if (p === 'denied') return Promise.resolve('denied');
    if (p !== 'granted') return Promise.resolve(wanted() ? 'ask' : 'off');
    if (!wanted()) return Promise.resolve('off');
    return reg().then(function (r) { return r ? r.pushManager.getSubscription().then(function (s) { return s ? 'on' : 'off'; }) : 'none'; });
  }
  /* turn on (from a tap: iOS shows its own Allow / Don't Allow) */
  function on() {
    if (!signedIn() || !API) return state();
    ls('shpc_push', '1');
    var ask = perm() === 'granted' ? Promise.resolve('granted') : Promise.resolve(Notification.requestPermission());   /* (first, while the tap still counts) */
    return ask.then(function (p) { if (p !== 'granted') return state();
      return reg().then(function (r) { if (!r) return 'none';
        return r.pushManager.getSubscription().then(function (s) { return key().then(function () { return fresh(r, s); }); }).then(save); }); })
      .then(function (s) { try { D().track('push:' + s); } catch (e) {} return told(s); }, function () { return state().then(told); });
  }
  function off() {
    ls('shpc_push', '0');
    return reg().then(function (r) { return r && r.pushManager.getSubscription(); }).then(function (s) {
      if (!s) return told('off'); var ep = s.endpoint; return s.unsubscribe().catch(function () {}).then(function () { return D().pushDrop(ep).catch(function () {}); }).then(function () { return told('off'); }); },
      function () { return told('off'); });
  }
  /* each Dashboard visit: permission given and still wanted, so make sure this device is subscribed and saved for this account */
  function sync() {
    if (busy) return busy;
    if (!signedIn() || !API || (IOS && !SA)) return Promise.resolve();
    if (perm() !== 'granted') { var ep = ls('shpd_pushep'); if (ep && perm() === 'denied') { try { D().pushDrop(JSON.parse(ep)); } catch (e) {} } return Promise.resolve(); }
    if (!wanted()) return Promise.resolve();
    busy = reg().then(function (r) { if (!r) return;
      return r.pushManager.getSubscription().then(function (s) { return key().then(function () { return fresh(r, s); }); }).then(save); })
      .then(function () { busy = null; told('on'); }, function () { busy = null; });
    return busy;
  }
  function test() { return D().pushTest(); }
  /* the one-time offer: only in the installed (Home Screen) app, permission not asked yet, not turned off here, never offered on this device */
  function offer() { return signedIn() && API && SA && HOST && perm() === 'default' && wanted() && !ls('shpc_pushask'); }

  /* a tap on a notification while the Dashboard is open (sw.js notificationclick), or arriving with ?fpost=<id> / ?fgo=reports /
     ?wngo=<place> (the morning What's new summary: the one new entry's place, or 'shp:wn' = Notifications > What's new) */
  function go(post, kind, to) {
    var t0 = Date.now(), tick = function () {
      if (Date.now() - t0 > 9000) return;
      var g = kind === 'wn' || kind === 'fb';   /* (fb: new feedback, owners: its go is shp:feedback or shp:cm) */
      if ((g ? !window.shpcGo : !window.shpcForum) || !document.body.classList.contains('pz-in-ok')) return setTimeout(tick, 150);
      try { if (g) shpcGo(/^(pitch|recruit|shp):[\w\/-]*$/.test(to || '') ? to : 'shp:wn'); else if (kind === 'report' && window.shpcGo) shpcGo('shp:reports'); else shpcForum.open(post || undefined); } catch (e) {}
    };
    tick();
  }
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', function (e) { var d = e.data || {}; if (d.shp === 'push') go(+d.post || 0, d.kind || '', d.go || ''); });
  (function arrive() {
    var q = location.search, p = /[?&]fpost=(\d+)/.exec(q), g = /[?&]fgo=reports\b/.test(q), w = /[?&]wngo=([^&#]*)/.exec(q); if (!p && !g && !w) return;
    try { var u = new URL(location.href); u.searchParams.delete('fpost'); u.searchParams.delete('fgo'); u.searchParams.delete('wngo'); history.replaceState(history.state, '', u.pathname + u.search.replace(/=(&|$)/g, '$1') + u.hash); } catch (e) {}
    if (w) { var to = ''; try { to = decodeURIComponent(w[1]); } catch (e) {} return go(0, 'wn', to); }
    go(p ? +p[1] : 0, g ? 'report' : '');
  })();

  window.SHPPush = { state: state, on: on, off: off, sync: sync, test: test, offer: offer, supported: function () { return API && HOST; } };
  try { dispatchEvent(new Event('shppush-ready')); } catch (e) {}
})();
