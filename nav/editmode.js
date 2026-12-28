/* Feedback on any spot (Ethan, 2026-12-15; was the admins' Edit mode pill, same day).
   - Who: managers and up, and any rep an owner switches Feedback on for (FEATS 'comments'; nav/shpnav.js cmOk). Loaded when someone taps
     the Feedback button (side bar, above Settings) or any menu's Feedback link; admins and owners get it at start (they also see others').
   - On: a thin green glow round the screen, a bar at the top (General feedback, Done) and a see-through cover that takes every tap
     (nothing in the app reacts). A tap outlines the part under the finger (inside the Dashboard frame and the 3D Home too); Bigger /
     Smaller step to the part around it or back. The card asks for a specific comment (what is wrong, what it should be).
   - Send: a row in Supabase spot_comments (supabase/comments.sql, rpc shp_comment_add): the words, the part (CSS selector, tag, text,
     label, box, a bit of its HTML, the frame it is in), where (app, place, the address that brings an admin back: go, and the menu item
     it belongs to: spot) and the device (size, orientation, model, app version), plus a picture from Photos if one is added.
     Admins and owners who may send to Claude (FEATS 'editmode') also get Send to Claude: the same, straight to edit_requests
     (rpc shp_edit_request) and the edge function shp-edit, which starts the "Edit mode requests" task at once.
   - Admins and owners: while it is on, a dot marks every open comment on this screen; a dot, or a comment tapped in Notifications >
     Feedback (nav/comments.js, through localStorage shpe_focus), outlines the spot and shows the comment with Delete and Apply. Apply
     writes a prompt they can edit, then Send to Claude (rpc shp_comment_apply).
   - iPad Safari has no way for a page to take its own screenshot: the task recreates the screen at the same size and draws the box. */
(function () {
  if (window.SHPEdit || window.top !== window) return;
  var H = document.documentElement, D = document, APP = (window.SHPNav && SHPNav.app) || 'home';
  var NAMES = { home: 'Dashboard', pitch: 'Fast Pitch', recruit: 'Fast Recruit' };
  var ROLE = { rep: 'Rep', manager: 'Manager', director: 'Area Director', srmanager: 'Sr Manager', regional: 'Regional', srregional: 'Sr Regional', partner: 'Partner', admin: 'Admin', owner: 'Owner' };
  function lsg(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function lss(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function okf() { return (window.__shpeOk && window.__shpeOk()) || null; }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var F = '"Vivint Sans",Helvetica,Arial,sans-serif';
  var CSS = '' +
    '.shpe-ov{position:fixed;inset:0;z-index:2147483400;touch-action:none;background:transparent;-webkit-tap-highlight-color:transparent;display:none}' +
    'html.shpe-editing .shpe-ov{display:block}' +
    '.shpe-glow{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 0 2px rgba(5,229,175,.85),inset 0 0 28px rgba(5,229,175,.3)}' +
    '.shpe-hl{position:absolute;pointer-events:none;border-radius:6px;box-shadow:0 0 0 2px #05e5af,0 0 0 4px rgba(0,0,0,.45),0 0 20px rgba(5,229,175,.55);' +
      'background:rgba(5,229,175,.08);display:none;transition:left .15s,top .15s,width .15s,height .15s}' +
    '.shpe-pin{position:absolute;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:13px 13px 13px 3px;background:#05e5af;color:#04241e;display:grid;place-items:center;' +
      'box-shadow:0 4px 12px rgba(0,0,0,.45);font:700 12px/1 ' + F + ';pointer-events:auto;cursor:pointer}' +
    '.shpe-pin.old{background:rgba(30,30,32,.85);color:#fff}' +
    '.shpe-bar{position:fixed;z-index:2147483450;top:0;left:0;display:none;align-items:center;gap:6px;height:40px;padding:0 5px 0 14px;border-radius:20px;' +
      'background:rgba(24,24,26,.82);-webkit-backdrop-filter:blur(22px) saturate(1.6);backdrop-filter:blur(22px) saturate(1.6);color:#fff;' +
      'box-shadow:0 8px 26px rgba(0,0,0,.45);font:600 14px/1 ' + F + ';white-space:nowrap;max-width:calc(100vw - 16px);box-sizing:border-box}' +
    'html.shpe-editing .shpe-bar{display:flex}' +
    '.shpe-bar span{overflow:hidden;text-overflow:ellipsis;min-width:0}' +
    '.shpe-bar button,.shpe-card button{appearance:none;-webkit-appearance:none;border:0;margin:0;font:700 13px/1 ' + F + ';color:#fff;flex:none;' +
      'background:rgba(255,255,255,.1);height:32px;padding:0 12px;border-radius:16px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;' +
      '-webkit-tap-highlight-color:transparent;transition:transform .1s,opacity .2s}' +
    '.shpe-bar button:active,.shpe-card button:active{transform:scale(.96)}' +
    '.shpe-bar .shpe-done,.shpe-card .shpe-go{background:#05e5af;color:#04140f}' +
    '.shpe-card{position:fixed;z-index:2147483600;width:min(440px,calc(100vw - 24px));box-sizing:border-box;padding:14px;border-radius:20px;' +
      'background:rgba(24,24,26,.88);-webkit-backdrop-filter:blur(24px) saturate(1.6);backdrop-filter:blur(24px) saturate(1.6);color:#fff;' +
      'box-shadow:0 18px 50px rgba(0,0,0,.55);font:500 14px/1.3 ' + F + ';display:none;opacity:0;transform:translateY(8px);transition:opacity .2s,transform .2s}' +
    '.shpe-card.on{display:block}.shpe-card.in{opacity:1;transform:none}' +
    '.shpe-what{display:flex;align-items:center;gap:8px;margin:0 0 10px}' +
    '.shpe-what b{flex:1;min-width:0;font-weight:700;font-size:13px;color:rgba(235,235,245,.72);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.shpe-st{display:flex;gap:6px;flex:none}' +
    '.shpe-card button[disabled]{opacity:.35;pointer-events:none}' +
    '.shpe-card textarea{display:block;width:100%;box-sizing:border-box;min-height:92px;max-height:34vh;resize:none;border:0;outline:0;margin:0;padding:10px 12px;' +
      'border-radius:14px;background:rgba(255,255,255,.08);color:#fff;font:500 16px/1.35 ' + F + ';-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}' +
    '.shpe-card textarea::placeholder{color:rgba(235,235,245,.42)}' +
    '.shpe-tipl{margin:8px 2px 0;font-size:12.5px;line-height:1.3;color:rgba(235,235,245,.55)}' +
    '.shpe-tipl.warn{color:#dfff1a}' +
    '.shpe-row{display:flex;align-items:center;gap:8px;margin-top:10px;flex-wrap:wrap}' +
    '.shpe-row .shpe-sp{flex:1}' +
    '.shpe-pic{position:relative;width:32px;height:32px;border-radius:8px;overflow:hidden;flex:none;display:none;background:rgba(255,255,255,.08)}' +
    '.shpe-pic img{width:100%;height:100%;object-fit:cover;display:block}' +
    '.shpe-pic.on{display:block}' +
    '.shpe-who{font-size:12.5px;color:rgba(235,235,245,.6);margin:0 0 6px}' +
    '.shpe-body{font-size:16px;line-height:1.35;white-space:pre-wrap;word-break:break-word;max-height:30vh;overflow:auto}' +
    '.shpe-shot{display:none;margin-top:10px;max-width:100%;max-height:26vh;border-radius:10px}' +
    '.shpe-shot.on{display:block}' +
    '.shpe-card .shpe-del{color:#ff6b6b}' +
    '.shpe-busy{pointer-events:none;opacity:.6}' +
    '.shpe-tip{position:fixed;z-index:2147483650;left:50%;transform:translateX(-50%);padding:9px 15px;border-radius:17px;background:rgba(30,30,32,.88);' +
      '-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);color:#fff;font:600 13px/1.25 ' + F + ';pointer-events:none;opacity:0;transition:opacity .25s;max-width:calc(100vw - 32px);text-align:center}' +
    '.shpe-tip.on{opacity:1}';

  var st = D.createElement('style'); st.id = 'shpe-css'; st.textContent = CSS; D.head.appendChild(st);
  var I = {
    up: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    down: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>',
    cam: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/></svg>'
  };
  var SPEC = 'Be specific: what is wrong here, and what should it be instead?';

  /* ---------- pieces ---------- */
  var ov = D.createElement('div'); ov.className = 'shpe-ov'; ov.innerHTML = '<div class="shpe-glow"></div><div class="shpe-pins"></div><div class="shpe-hl"></div>';
  var hl = ov.querySelector('.shpe-hl'), pinsEl = ov.querySelector('.shpe-pins');
  var bar = D.createElement('div'); bar.className = 'shpe-bar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Feedback');
  bar.innerHTML = '<span>Tap the spot your feedback is about</span><button type="button" data-a="gen">General</button><button type="button" class="shpe-done" data-a="done">Done</button>';
  var tip = D.createElement('div'); tip.className = 'shpe-tip';
  var card = D.createElement('div'); card.className = 'shpe-card'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Feedback');
  var ta, what, picEl, file, tipl;
  function mount() { if (ov.parentNode) return; D.body.appendChild(ov); D.body.appendChild(bar); D.body.appendChild(tip); D.body.appendChild(card); }

  var safeT = 0;
  function measureSafe() { var p = D.createElement('div'); p.style.cssText = 'position:fixed;top:0;left:0;height:0;padding-top:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none';
    D.body.appendChild(p); safeT = p.offsetHeight || 0; p.remove();
    var rt = parseFloat(getComputedStyle(H).getPropertyValue('--shpn-rt')) || 0;   /* (the Duo held upright: its status band, guards.py duo_up fakes it) */
    if (H.classList.contains('shp-duo') && innerHeight > innerWidth) safeT = Math.max(safeT, rt - 8, 62); }
  function railW() { return (window.SHPNav && SHPNav.railW && SHPNav.railW()) || 0; }
  /* the bar: top middle of the app, under the status bar and anything that owns the top middle ([data-topmid]: the View as banner) */
  function placeBar() {
    measureSafe(); var rw = railW(), top = Math.max(safeT, 4) + 6;
    [].forEach.call(D.querySelectorAll('[data-topmid]'), function (t) { var r = t.getBoundingClientRect(); if (r.height && r.bottom > 0 && r.top < 100) top = Math.max(top, r.bottom + 6); });
    var w = bar.offsetWidth || 300; bar.style.transform = 'translate(' + Math.round(Math.max(8, rw + (innerWidth - rw - w) / 2)) + 'px,' + Math.round(top) + 'px)'; bar._b = top + 40;
  }
  addEventListener('resize', function () { setTimeout(function () { if (on) { placeBar(); pins(); } if (pick) showHl(); posCard(); }, 60); });

  /* ---------- on / off ---------- */
  var on = false;
  function setOn(v) {
    var o = okf(); if (v && !(o && o.cm)) v = false;
    mount(); on = !!v; H.classList.toggle('shpe-editing', on);
    if (!on) { closeCard(); hint(''); pinsEl.innerHTML = ''; } else { requestAnimationFrame(placeBar); pins(); if (window.SHPCm) SHPCm.refresh(); }
  }
  /* Escape: the card first (never with words typed in it), then the same as Done; heard before the page's own Escape */
  addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !on) return; e.preventDefault(); e.stopImmediatePropagation();
    if (card.classList.contains('on')) { if (!(mode !== 'view' && ta && ta.value.trim())) closeCard(); } else setOn(false);
  }, true);
  function hint(t, ms) { clearTimeout(tip._t); if (!t) { tip.classList.remove('on'); return; } tip.textContent = t;
    tip.style.top = Math.round((bar._b || (safeT + 50)) + 10) + 'px'; tip.classList.add('on');
    tip._t = setTimeout(function () { tip.classList.remove('on'); }, ms || 2600); }
  bar.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; e.stopPropagation();
    if (b.dataset.a === 'done') setOn(false); else if (b.dataset.a === 'gen') { var og = okf(); if (og && og.gen === false) return; pick = null; showHl(); openCompose(); } });
  ['pointerdown', 'touchstart'].forEach(function (t) { bar.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });

  /* ---------- picking a part of the screen ---------- */
  var pick = null;   /* { el, ox, oy, frame, stack: [smaller parts] } */
  function deep(doc, x, y, ox, oy, frame, n) {
    /* the topmost part under the finger, passing over see-through layers that cover the whole screen (Fast Recruit's effects layer,
       page wrappers): those are still one Bigger away */
    var all = doc.elementsFromPoint ? doc.elementsFromPoint(x, y) : [doc.elementFromPoint(x, y)], el = null, vw = doc.documentElement.clientWidth, vh = doc.documentElement.clientHeight;
    for (var i = 0; i < all.length && !el; i++) { var a = all[i]; if (!a || a === doc.documentElement || a === doc.body) continue; var q = a.getBoundingClientRect();
      if (q.width * q.height < vw * vh * .85 || a.tagName === 'IFRAME' || a.tagName === 'CANVAS' || a.tagName === 'VIDEO') el = a; }
    el = el || all[0]; if (!el) return null;
    if (el.tagName === 'IFRAME' && n < 3) {
      try { var cd = el.contentDocument, r = el.getBoundingClientRect(); if (cd && cd.documentElement) {
        var sx = r.width && el.clientWidth ? r.width / el.clientWidth : 1, sy = r.height && el.clientHeight ? r.height / el.clientHeight : 1;
        var ix = (x - r.left - el.clientLeft) / sx, iy = (y - r.top - el.clientTop) / sy;
        var f = (el.getAttribute('src') || '').split('/').slice(-2).join('/').slice(0, 160) || el.id || 'frame';
        var inner = deep(cd, ix, iy, ox + r.left + el.clientLeft, oy + r.top + el.clientTop, (frame ? frame + ' > ' : '') + f, n + 1);
        if (inner) return inner; } } catch (e) {}
    }
    return { el: el, ox: ox, oy: oy, frame: frame || '' };
  }
  function boxOf(p) { var r = p.el.getBoundingClientRect(); return { x: r.left + p.ox, y: r.top + p.oy, w: r.width, h: r.height }; }
  function showHl() { if (!pick || !pick.el) { hl.style.display = 'none'; return; } var b = boxOf(pick); hl.style.display = 'block';
    hl.style.left = (b.x - 3) + 'px'; hl.style.top = (b.y - 3) + 'px'; hl.style.width = (b.w + 6) + 'px'; hl.style.height = (b.h + 6) + 'px'; }
  var pd = null;
  ov.addEventListener('pointerdown', function (e) { if (e.target.closest('.shpe-pin')) return; e.preventDefault(); e.stopPropagation(); pd = { x: e.clientX, y: e.clientY, id: e.pointerId }; }, true);
  ov.addEventListener('pointerup', function (e) {
    var pin = e.target.closest('.shpe-pin'); if (pin) { e.preventDefault(); e.stopPropagation(); view(+pin.dataset.id); return; }
    e.preventDefault(); e.stopPropagation(); if (!pd || pd.id !== e.pointerId) return; var far = Math.abs(e.clientX - pd.x) + Math.abs(e.clientY - pd.y) > 12; pd = null; if (far) return;
    if (ta && D.activeElement === ta && ta.value.trim()) { ta.blur(); return; }   /* (the first tap after typing only drops the keyboard) */
    var p = null; ov.style.display = 'none'; card.style.pointerEvents = 'none'; bar.style.pointerEvents = 'none';
    try { p = deep(D, e.clientX, e.clientY, 0, 0, '', 0); } catch (x) {}
    ov.style.display = ''; card.style.pointerEvents = ''; bar.style.pointerEvents = '';
    if (!p || p.el === D.documentElement || p.el === D.body || bar.contains(p.el) || card.contains(p.el)) return;
    if (p.el.closest && p.el.closest('.shpn-rcm')) { setOn(false); return; }   /* (the side bar's Feedback button again: done) */
    hint(''); pick = { el: p.el, ox: p.ox, oy: p.oy, frame: p.frame, stack: [] }; showHl(); openCompose();
  }, true);
  ['click', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'contextmenu', 'gesturestart'].forEach(function (t) {
    ov.addEventListener(t, function (e) { if (e.cancelable) e.preventDefault(); e.stopPropagation(); }, { capture: true, passive: false }); });

  function bigger() { if (!pick || !pick.el) return; var el = pick.el, b0 = el.getBoundingClientRect(), p = el.parentElement;
    while (p && p !== p.ownerDocument.body && p !== p.ownerDocument.documentElement) { var b = p.getBoundingClientRect();
      if (Math.abs(b.width - b0.width) > 2 || Math.abs(b.height - b0.height) > 2) break; p = p.parentElement; }
    if (!p || p === p.ownerDocument.documentElement) return; pick.stack.push(pick.el); pick.el = p; showHl(); label(); }
  function smaller() { if (!pick || !pick.stack.length) return; pick.el = pick.stack.pop(); showHl(); label(); }

  /* ---------- describing the part and the place ---------- */
  function txt(el) { return String((el.innerText || el.textContent || '')).replace(/\s+/g, ' ').trim(); }
  function nice(el) {
    var q = el.getBoundingClientRect(), dv = el.ownerDocument.documentElement; if (q.width * q.height >= dv.clientWidth * dv.clientHeight * .85) return 'The whole screen';
    var a = el.getAttribute('aria-label') || el.getAttribute('alt') || el.getAttribute('title') || el.getAttribute('placeholder');
    var t = a || txt(el);
    for (var p = el.parentElement, i = 0; !t && p && i < 3; p = p.parentElement, i++) { var pt = txt(p); if (pt && pt.length <= 60) t = pt; }
    var kind = /^(BUTTON|A)$/.test(el.tagName) || el.getAttribute('role') === 'button' ? 'Button' : el.tagName === 'IMG' ? 'Picture' : el.tagName === 'VIDEO' ? 'Video' : /^H\d$/.test(el.tagName) ? 'Title' : el.tagName === 'CANVAS' ? '3D view' : '';
    t = t.length > 48 ? t.slice(0, 46) + '…' : t;
    return (kind ? kind + (t ? ': ' : '') : '') + (t ? '“' + t + '”' : kind ? '' : 'This area');
  }
  function place2() { try { return (window.SHPFeedback && SHPFeedback.place()) || NAMES[APP]; } catch (e) { return NAMES[APP]; } }
  function label() { if (!what) return; what.textContent = (pick && pick.el ? nice(pick.el) : 'General feedback') + ' · ' + place2();
    var dn = card.querySelector('[data-a=down]'), up = card.querySelector('[data-a=up]'); if (dn) dn.disabled = !(pick && pick.stack.length); if (up) up.disabled = !(pick && pick.el); }
  var STATE = /^(on|off|active|sel|selected|pressed|open|opened|show|shown|hide|hidden|in|out|cur|now|hover|focus|ready|done|vis|idle|anim|go|lit)$|^(is|has)-|^shpe-|\d{3,}/;
  function selector(el) {
    var doc = el.ownerDocument, parts = [], cur = el, esc2 = window.CSS && CSS.escape ? CSS.escape : function (s) { return String(s).replace(/[^\w-]/g, '\\$&'); };
    while (cur && cur.nodeType === 1 && cur !== doc.documentElement && parts.length < 8) {
      if (cur.id && !/^\d/.test(cur.id)) { try { if (doc.querySelectorAll('#' + esc2(cur.id)).length === 1) { parts.unshift('#' + esc2(cur.id)); break; } } catch (e) {} }
      var s = cur.tagName.toLowerCase(), cl = [].filter.call(cur.classList, function (c) { return !STATE.test(c); }).slice(0, 2);
      if (cl.length) s += '.' + cl.map(esc2).join('.');
      ['data-go', 'data-k', 'data-app', 'data-tab', 'data-hm', 'data-id', 'data-ra', 'data-a', 'name', 'role', 'aria-label'].some(function (a) {
        var v = cur.getAttribute(a); if (v && v.length < 40) { s += '[' + a + '="' + v.replace(/"/g, '\\"') + '"]'; return true; } return false; });
      var par = cur.parentElement; if (par) { var same = [].filter.call(par.children, function (c) { return c.tagName === cur.tagName; }); if (same.length > 1) s += ':nth-of-type(' + (same.indexOf(cur) + 1) + ')'; }
      parts.unshift(s); cur = par;
    }
    return parts.join(' > ');
  }
  function target() {
    if (!pick || !pick.el) return { label: 'General feedback', general: true };
    var el = pick.el, b = boxOf(pick), h = '';
    try { h = el.outerHTML.replace(/\s+/g, ' '); if (h.length > 700) h = h.slice(0, 700) + '…'; } catch (e) {}
    var t = { selector: selector(el), tag: el.tagName.toLowerCase(), label: nice(el), text: txt(el).slice(0, 300), html: h,
      box: { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) }, frame: pick.frame || '', tapped: pick.stack.length ? selector(pick.stack[0]) : '' };
    var src = el.currentSrc || el.getAttribute('src'); if (src) t.src = String(src).split('?')[0].slice(-200);
    try { var bg = getComputedStyle(el).backgroundImage; if (bg && bg !== 'none') t.bg = bg.slice(0, 200); } catch (e) {}
    return t;
  }
  function where() {
    var u = ''; try { u = location.pathname.split('/').slice(-2).join('/') + location.search.replace(/[?&](access_token|token|code)=[^&]*/g, '') + location.hash; } catch (e) {}
    try { if (APP === 'pitch' && window.fpHere) { var g = window.fpHere(); if (g && u.indexOf('#') < 0) u += '#go=' + g; } } catch (e) {}
    return u.slice(0, 600);
  }
  /* the address that brings an admin back here, and the menu item it belongs to (badges: nav/comments.js) */
  function clean(s) { return String(s || '').replace(/[^A-Za-z0-9=\/_-]/g, ''); }
  function goNow() {
    if (APP === 'pitch') { var g = ''; try { g = window.fpHere ? fpHere() : ''; } catch (e) {} return 'pitch/index.html#go=' + clean(g); }
    if (APP === 'recruit') return 'recruit/index.html#' + clean(decodeURIComponent(location.hash.slice(1)));
    return 'index.html?pick#shp=home';
  }
  function spotNow() {
    try { if (APP === 'pitch') return { go: clean(window.fpHere ? fpHere() : '') };
      if (APP === 'recruit' && window.FR && FR.snapshot) { var a = FR.snapshot().at; return a && a.fn ? { fn: String(a.fn).slice(0, 80), sid: String(a.sid || '').slice(0, 80) } : {}; } } catch (e) {}
    return {};
  }
  function device() {
    var c = {}; try { c = SHPFeedback.ctx(); } catch (e) {}
    var o = { model: c.model, device: c.device, screen: c.screen, orientation: c.orientation, version: (window.SHP_VER ? 'v' + SHP_VER + ' · ' : '') + (c.version || ''),
      viewport: innerWidth + 'x' + innerHeight, dpr: window.devicePixelRatio || 1, rail: railW() ? 'open' : 'hidden',
      scroll: Math.round(scrollY), viewAs: lsg('shpd_viewas'), viewDiv: lsg('shpd_viewdiv'), state: c.info || {} };
    try { delete o.state.console; } catch (e) {}
    return o;
  }

  /* ---------- the card: writing feedback ---------- */
  var shot = null, mode = '';
  function openCompose() {
    var o = okf() || {}; mode = 'new'; shot = null;
    card.innerHTML = '<div class="shpe-what"><b></b><span class="shpe-st"><button type="button" data-a="up" aria-label="Bigger area">' + I.up + 'Bigger</button>' +
      '<button type="button" data-a="down" aria-label="Smaller area">' + I.down + '</button></span></div>' +
      '<textarea rows="3" placeholder="' + esc(SPEC) + '" maxlength="2000"></textarea>' +
      '<div class="shpe-tipl">Name the words, picture or button, and say what you would like instead.</div>' +
      '<div class="shpe-row"><button type="button" data-a="pic" aria-label="Add a picture">' + I.cam + '</button><span class="shpe-pic"><img alt=""></span>' +
      '<span class="shpe-sp"></span><button type="button" data-a="x">Cancel</button>' +
      (o.ai ? '<button type="button" data-a="ai">Send to Claude</button>' : '') + '<button type="button" class="shpe-go" data-a="send">Send</button></div>' +
      '<input type="file" accept="image/*" hidden>';
    card.setAttribute('aria-label', 'Feedback');
    ta = card.querySelector('textarea'); what = card.querySelector('.shpe-what b'); picEl = card.querySelector('.shpe-pic'); file = card.querySelector('input[type=file]'); tipl = card.querySelector('.shpe-tipl');
    file.addEventListener('change', onPic); ta.addEventListener('input', function () { tipl.classList.remove('warn'); posCard(); });
    label(); showCard(); ta.focus({ preventScroll: true });
  }
  function showCard() { card.classList.add('on'); card.classList.remove('shpe-busy'); requestAnimationFrame(function () { posCard(); card.classList.add('in'); }); }
  function closeCard() { card.classList.remove('in', 'on'); pick = null; showHl(); shot = null; mode = ''; viewing = null; if (ta) ta.blur(); }
  /* the card sits away from the part (above it when the part is low on the screen), and above the keyboard */
  function posCard() {
    if (!card.classList.contains('on')) return;
    var vv = window.visualViewport, vh = vv ? vv.height : innerHeight, vt = vv ? vv.offsetTop : 0, ch = card.offsetHeight, cw = card.offsetWidth;
    var rw = railW(), left = Math.max(8, rw + (innerWidth - rw - cw) / 2);
    var b = pick && pick.el ? boxOf(pick) : { y: innerHeight, h: 0 }, mid = b.y + b.h / 2, topY = vt + Math.max(bar._b || 0, safeT + 8) + 10, botY = vt + vh - ch - 12, y;
    if (vh < innerHeight - 80) y = Math.max(vt + 8, botY);   /* (keyboard up: just above it) */
    else y = mid > innerHeight / 2 ? topY : botY;
    card.style.left = Math.round(left) + 'px'; card.style.top = Math.round(Math.max(vt + 8, y)) + 'px';
  }
  if (window.visualViewport) { visualViewport.addEventListener('resize', posCard); visualViewport.addEventListener('scroll', posCard); }
  ['pointerdown', 'touchstart', 'click'].forEach(function (t) { card.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
  card.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button'); if (!b) return; var a = b.getAttribute('data-a');
    if (a === 'up') bigger(); else if (a === 'down') smaller(); else if (a === 'x') closeCard();
    else if (a === 'pic') file.click(); else if (a === 'send') send(false); else if (a === 'ai') send(true);
    else if (a === 'del') delC(); else if (a === 'apply') applyC(); else if (a === 'back') view(viewing && viewing.id); else if (a === 'go') applySend();
  });
  /* a picture from Photos (e.g. a screenshot marked up first), made small: 1400 px, JPEG */
  function onPic() {
    var f = file.files && file.files[0]; file.value = ''; if (!f) return; var url = URL.createObjectURL(f), im = new Image();
    im.onload = function () { var k = Math.min(1, 1400 / Math.max(im.width, im.height)), c = D.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); var d = c.toDataURL('image/jpeg', .8); if (d.length > 880000) d = c.toDataURL('image/jpeg', .55);
      URL.revokeObjectURL(url); if (d.length > 880000) { hint('That picture is too big', 2200); return; } shot = d; picEl.querySelector('img').src = d; picEl.classList.add('on'); };
    im.onerror = function () { URL.revokeObjectURL(url); hint('Couldn’t read that picture. Try again.', 2200); }; im.src = url;
  }
  function api(path, body) {
    return SHPPrefs._tok().then(function (a) { if (!a) throw new Error('signed out'); return SHPPrefs._req(a, path, body ? { method: 'POST', body: body } : {}).then(function (r) { return { a: a, r: r }; }); });
  }
  function fire(a, id) {
    return fetch(a.c.url + '/functions/v1/shp-edit', { method: 'POST', headers: { apikey: a.c.key, Authorization: 'Bearer ' + a.t, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id }) })
      .then(function (r) { return r.json().catch(function () { return {}; }); }, function () { return {}; })
      .then(function (j) { return j && j.ok ? 'Sent. Claude is starting on it now.' : 'Saved. Claude starts on it within the hour.'; });
  }
  function errMsg(err) { var s = String(err); return /signed out/.test(s) ? 'Sign in again on the Dashboard first' : /42501|403/.test(s) ? 'Feedback is off for your account' : /54000/.test(s) ? 'That is a lot this hour. Try again later.' : navigator.onLine === false ? 'No signal. Try again.' : 'Couldn’t send. Try again.'; }
  function send(ai) {
    var body = ta.value.trim();
    /* (Ethan: tell people to be specific) a few words are not enough to act on */
    if (body.length < 15 || body.split(/\s+/).length < 4) { tipl.textContent = 'Add a little more: ' + SPEC.replace('Be specific: ', ''); tipl.classList.add('warn'); ta.focus(); posCard(); return; }
    if (!window.SHPPrefs || card.classList.contains('shpe-busy')) return;
    var row = { body: body, app: APP, place: place2(), url: where(), go: goNow(), spot: spotNow(), target: target(), device: device() }; if (shot) row.shot = shot;
    card.classList.add('shpe-busy');
    (ai ? api('rpc/shp_edit_request', { r: row }).then(function (x) { if (!x.r) throw new Error('not saved'); return fire(x.a, x.r); })
        : api('rpc/shp_comment_add', { r: row }).then(function (x) { if (!x.r) throw new Error('not saved'); if (window.SHPCm) SHPCm.refresh(); return 'Thanks! Your feedback was sent.'; }))
      .then(function (msg) { closeCard(); hint(msg, 3200); }, function (err) { card.classList.remove('shpe-busy'); hint(errMsg(err), 3200); });
  }

  /* ---------- admins: the open comments on this screen, and one comment shown at its spot ---------- */
  function list() { return (window.SHPCm && SHPCm.list()) || []; }
  function key(go) { return (String(go || '').split('#')[1] || '').split('/')[0]; }
  function here(c) { return !!c && c.app === APP && (APP === 'home' || key(c.go) === key(goNow())); }
  function find(t) {
    if (!t || !t.selector) return null;
    try { if (!t.frame) { var e = D.querySelector(t.selector); return e ? { el: e, ox: 0, oy: 0, frame: '' } : null; }
      var fs = D.querySelectorAll('iframe');
      for (var i = 0; i < fs.length; i++) { var cd = null; try { cd = fs[i].contentDocument; } catch (x) {} if (!cd) continue;
        var src = (fs[i].getAttribute('src') || '').split('/').slice(-2).join('/').slice(0, 160) || fs[i].id || 'frame'; if (t.frame.split(' > ')[0] !== src) continue;
        var el = cd.querySelector(t.selector); if (el) { var r = fs[i].getBoundingClientRect(); return { el: el, ox: r.left + fs[i].clientLeft, oy: r.top + fs[i].clientTop, frame: t.frame }; } } } catch (e) {}
    return null;
  }
  function visible(p) { if (!p) return false; var b = boxOf(p); return b.w > 0 && b.h > 0 && b.x + b.w > 0 && b.y + b.h > 0 && b.x < innerWidth && b.y < innerHeight; }
  function pins() {
    pinsEl.innerHTML = ''; var o = okf(); if (!on || !o || !o.adm) return; var me = (lsg('shpd_sb') || {}).uid, n = 0;
    list().forEach(function (c) { if (!here(c) || n > 40) return; var p = find(c.target); if (!visible(p)) return; var b = boxOf(p);
      var d = D.createElement('div'); d.className = 'shpe-pin' + (me && c.seen && c.seen.indexOf(me) >= 0 ? ' old' : ''); d.dataset.id = c.id; d.textContent = '…';
      d.setAttribute('role', 'button'); d.setAttribute('aria-label', 'Feedback from ' + (ROLE[c.role] || 'someone'));
      d.style.left = Math.round(Math.min(innerWidth - 16, Math.max(16, b.x + b.w - 6))) + 'px'; d.style.top = Math.round(Math.min(innerHeight - 16, Math.max(16, b.y + 6))) + 'px';
      pinsEl.appendChild(d); n++; });
  }
  function placeName(c) { var n = NAMES[c.app] || c.app || '', p = String(c.place || '').replace(n + ' · ', ''); return n + (p && p !== n ? ' › ' + p : ''); }
  function ago(t) { var s = (Date.now() - Date.parse(t)) / 1000; return s < 90 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' d ago'; }
  var viewing = null;
  function view(id) {
    var c = list().filter(function (x) { return x.id === id; })[0]; if (!c) { hint('That feedback was already handled', 2400); return; }
    mount(); if (!on) setOn(true); viewing = c; mode = 'view'; var o = okf() || {};
    var p = find(c.target); pick = visible(p) ? { el: p.el, ox: p.ox, oy: p.oy, frame: p.frame, stack: [] } : null; showHl();
    card.setAttribute('aria-label', 'Feedback');
    card.innerHTML = '<div class="shpe-what"><b></b></div><div class="shpe-who"></div><div class="shpe-body"></div><img class="shpe-shot" alt="">' +
      '<div class="shpe-row"><button type="button" class="shpe-del" data-a="del">Delete</button><span class="shpe-sp"></span><button type="button" data-a="x">Close</button>' +
      (o.ai ? '<button type="button" class="shpe-go" data-a="apply">Apply</button>' : '') + '</div>';
    card.querySelector('.shpe-what b').textContent = (c.target && c.target.label || 'General feedback') + ' · ' + placeName(c) + (pick || (c.target && c.target.general) ? '' : ' (spot not on screen)');
    card.querySelector('.shpe-who').textContent = [c.name, ROLE[c.role] || c.role, c.division].filter(Boolean).join(' · ') + ' · ' + ago(c.created_at);
    card.querySelector('.shpe-body').textContent = c.body;
    showCard(); if (window.SHPCm) SHPCm.seen(c.id);
    if (window.SHPCm) SHPCm.shot(c.id).then(function (d) { if (!d || viewing !== c) return; var im = card.querySelector('.shpe-shot'); if (im) { im.src = d; im.classList.add('on'); c._shot = d; posCard(); } });
  }
  function delC() { var c = viewing; if (!c || !window.SHPCm) return; card.classList.add('shpe-busy');
    SHPCm.del(c.id).then(function () { closeCard(); pins(); hint('Deleted', 1800); }, function (e) { card.classList.remove('shpe-busy'); hint(errMsg(e), 2600); }); }
  /* Apply: a prompt written from the comment, theirs to edit, then Send to Claude */
  function prompt(c) {
    var t = c.target || {}, who = (ROLE[c.role] || 'Someone') + (c.division ? ' in ' + c.division : '');
    return 'Feedback from a ' + who + ' on ' + placeName(c) + ':\n“' + c.body + '”\n\n' +
      (t.general ? '' : 'The spot: ' + (t.label || '') + (t.selector ? ' (' + t.selector + ')' : '') + '\n') +
      'Seen on ' + ((c.device && (c.device.model || c.device.viewport)) || 'a device') + ((c.device && c.device.orientation) ? ', ' + c.device.orientation : '') + '.\n\nWhat to do: ';
  }
  function applyC() { var c = viewing; if (!c) return; mode = 'apply';
    card.innerHTML = '<div class="shpe-what"><b>Apply · edit the prompt, then send it to Claude</b></div><textarea rows="7" maxlength="4000"></textarea>' +
      '<div class="shpe-tipl">The spot, the screen size and any picture go with it. Claude opens this exact screen and takes the picture itself.</div>' +
      '<div class="shpe-row"><span class="shpe-sp"></span><button type="button" data-a="back">Back</button><button type="button" class="shpe-go" data-a="go">Send to Claude</button></div>';
    ta = card.querySelector('textarea'); tipl = card.querySelector('.shpe-tipl'); ta.value = prompt(c); showCard();
    ta.focus({ preventScroll: true }); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) {} posCard(); }
  function applySend() { var c = viewing, body = ta.value.trim(); if (!c || !body) return; card.classList.add('shpe-busy');
    SHPCm.apply(c.id, body).then(function (x) { if (!x.r) throw new Error('not saved'); return fire(x.a, x.r); })
      .then(function (msg) { closeCard(); pins(); hint(msg, 3200); }, function (e) { card.classList.remove('shpe-busy'); hint(errMsg(e), 3000); }); }

  /* a comment tapped in Notifications > Feedback (here, or in another app before it brought you here): show it once the page has settled */
  function focusCheck() {
    var f = lsg('shpe_focus'); if (!f || !f.id || Date.now() - (f.t || 0) > 90000 || f.app !== APP) return; lss('shpe_focus', null);
    var n = 0; (function wait() { var c = list().filter(function (x) { return x.id === f.id; })[0];
      if ((!c || !visible(find(c.target))) && ++n < 16) { setTimeout(wait, 500); return; } if (c) view(c.id); else hint('That feedback was already handled', 2400); })();
  }
  setTimeout(focusCheck, 900); addEventListener('storage', function (e) { if (e.key === 'shpe_focus' && e.newValue) setTimeout(focusCheck, 700); if (e.key === 'shpd_cm' && on) pins(); });
  addEventListener('hashchange', function () { if (on) setTimeout(pins, 900); });

  /* ---------- only while allowed (signing out, or the switch going off, takes it away) ---------- */
  function check() { var o = okf(); if (!(o && o.cm) && on) setOn(false); }
  setInterval(check, 5000); D.addEventListener('visibilitychange', function () { if (!D.hidden) { check(); focusCheck(); } });
  window.SHPEdit = { on: function () { return on; }, set: setOn, view: view, pins: pins, focus: focusCheck, _sel: selector };
})();
