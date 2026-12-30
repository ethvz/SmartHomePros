/* Smart Home Pros: push notifications on this device (a What's new summary at 7 AM in the device's time zone when there is something
   new and, for owners, new feedback), on the lock screen even with the app closed.
   On by default: once permission is given, the device subscribes by itself on every Dashboard visit. iOS only asks for permission
   after a tap, so the Dashboard offers it once (shp-poc.js, "Turn on notifications"); Settings > Notifications has the switch.
   iPhone / iPad: iOS 16.4+ and only the Home Screen app (Safari tabs can't get pushes).
   The switch is per device (shpc_push '0' = turned off here; not synced). The Forum left the live app Dec 29 2026: a push
   about a post (an old one still on the lock screen) just opens the Dashboard.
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

  /* a tap on a notification while the Dashboard is open (sw.js notificationclick), or arriving with ?wngo=<place> (the morning What's
     new summary: the one new entry's place, or 'shp:wn' = Notifications > What's new; new feedback, owners: shp:feedback or shp:cm) */
  function go(to) {
    var t0 = Date.now(), tick = function () {
      if (Date.now() - t0 > 9000) return;
      if (!window.shpcGo || !document.body.classList.contains('pz-in-ok')) return setTimeout(tick, 150);
      try { shpcGo(/^(pitch|recruit|shp):[\w\/-]*$/.test(to || '') ? to : 'shp:wn'); } catch (e) {}
    };
    tick();
  }
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', function (e) { var d = e.data || {}; if (d.shp === 'push' && (d.kind === 'wn' || d.kind === 'fb')) go(d.go || ''); });
  (function arrive() {
    var q = location.search, w = /[?&]wngo=([^&#]*)/.exec(q); if (!w && !/[?&](fpost|fgo)=/.test(q)) return;   /* (fpost, fgo: older Forum notifications) */
    try { var u = new URL(location.href); u.searchParams.delete('fpost'); u.searchParams.delete('fgo'); u.searchParams.delete('wngo'); history.replaceState(history.state, '', u.pathname + u.search.replace(/=(&|$)/g, '$1') + u.hash); } catch (e) {}
    if (w) { var to = ''; try { to = decodeURIComponent(w[1]); } catch (e) {} go(to); }
  })();

  /* Settings > Notifications: the switch for this device, and a test once it is on */
  var PT = { on: 'On this device, even when the app is closed', off: 'Off on this device', ask: 'Tap to allow notifications on this device',
    denied: 'Blocked in Settings > Notifications > Smart Home Pros', home: 'Works in the Home Screen app' };
  function toast(t) { if (window.shpcToast) shpcToast(t); }
  function paint(st) {
    var b = document.querySelector('#stPn [data-push]'); if (!b) return;
    var show = function (s) {
      b.setAttribute('aria-checked', String(s === 'on')); b.setAttribute('aria-disabled', String(s === 'home' || s === 'none')); b.dataset.st = s;
      b.querySelector('.st').textContent = PT[s] || PT.off;
      var t = document.querySelector('#stPn [data-ptest]');
      if (s === 'on' && !t) b.insertAdjacentHTML('afterend', '<button type="button" class="dlrow dlauto fm-sw fm-pt" data-ptest><span class="ot"><b>Send me a test</b><span class="st">See how one looks</span></span></button>'); else if (s !== 'on' && t) t.remove(); };
    if (st) show(st); else state().then(show, function () { show('off'); });
  }
  function flip(b) {
    var s = b.dataset.st; if (b.getAttribute('aria-busy') || s === 'none') return;
    if (s === 'home') return toast('Add Smart Home Pros to your Home Screen, then open it from there');
    if (s === 'denied') return toast('Turn them on in Settings > Notifications > Smart Home Pros');
    b.setAttribute('aria-busy', 'true');
    (s === 'on' ? off() : on()).then(function (r) { b.removeAttribute('aria-busy'); paint(r);
      if (s !== 'on') toast(r === 'on' ? 'Notifications are on' : r === 'denied' ? 'Turn them on in Settings > Notifications > Smart Home Pros' : 'Notifications are off'); },
      function () { b.removeAttribute('aria-busy'); paint(); });
  }
  function settings() {
    var box = document.querySelector('#stPn'), me = D() && D().me && D().me(); if (!box) return;
    var ok = !!me && (API && HOST || IOS); box.parentNode.hidden = !ok; if (!ok) { box.innerHTML = ''; return; }
    if (!box.firstElementChild) box.innerHTML = '<button type="button" class="dlrow dlauto fm-sw fm-push" role="switch" aria-checked="false" data-push><span class="ot"><b>Push notifications</b><span class="st">&nbsp;</span></span><span class="tg" aria-hidden="true"></span></button>';
    if (!box._wired) { box._wired = 1; box.addEventListener('click', function (e) {
      var pb = e.target.closest('[data-push]'); if (pb) return flip(pb);
      var tb = e.target.closest('[data-ptest]'); if (!tb) return; tb.disabled = true;
      test().then(function (r) { tb.disabled = false; toast(r && r.sent ? 'Sent. It shows up in a few seconds' : 'Nothing sent. Turn notifications off and on again'); }, function () { tb.disabled = false; toast('Couldn\u2019t send. Try again.'); }); }); }
    paint();
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) paint(); });
  addEventListener('shppush-change', function () { paint(); });

  window.SHPPush = { state: state, on: on, off: off, sync: sync, test: test, offer: offer, settings: settings, supported: function () { return API && HOST; } };
  try { dispatchEvent(new Event('shppush-ready')); } catch (e) {}
})();
