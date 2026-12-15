/* Edit mode (Ethan, 2026-12-15): admins and owners tap any part of the app and type what should change; a scheduled Claude task
   picks the request up and does the work.
   - Only loaded for admins and owners with Admin > Permissions > Edit mode on (nav/shpnav.js edOk; reps and managers never download
     this file), signed in to the real server (not the artifact or local tests: requests have nowhere to go there).
   - The pill: small, frosted, top middle of the app by default (below the iOS status bar / the Duo's status band, right of the side
     bar, under anything marked [data-topmid] such as the View as banner); drag it anywhere, it stays there on this device (shpe_pos).
   - On: a thin green glow round the screen, and a see-through cover that takes every tap (nothing in the app reacts). A tap outlines
     the part under the finger (inside the Dashboard frame and the 3D Home too); Bigger / Smaller step to the part around it or back.
     A card takes the request: Save (picked up within the hour) or Send now (edge function shp-edit starts the task at once).
   - Each request (supabase/edit-mode.sql, rpc shp_edit_request) carries the words, the part (CSS selector, tag, text, label, box,
     a bit of its HTML, the frame it is in), where (app, page, address with the Fast Pitch #go= place) and the device (SHPFeedback's
     context: size, orientation, model, versions, app state), plus a picture from Photos if one is added. iPad Safari has no way for a
     page to take its own screenshot, so the task recreates the screen at the same size from these and draws the box itself. */
(function () {
  if (window.SHPEdit || window.top !== window) return;
  var H = document.documentElement, D = document, APP = (window.SHPNav && SHPNav.app) || 'home';
  var NAMES = { home: 'Dashboard', pitch: 'Fast Pitch', recruit: 'Fast Recruit' };
  function lsg(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function lss(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var ok = window.__shpeOk || function () { return false; };

  var CSS = '' +
    '.shpe-btn{position:fixed;left:0;top:0;z-index:2147483500;display:flex;align-items:center;gap:2px;height:30px;padding:0 11px 0 3px;border-radius:15px;' +
      'background:rgba(30,30,32,.62);-webkit-backdrop-filter:blur(18px) saturate(1.6);backdrop-filter:blur(18px) saturate(1.6);color:#fff;' +
      'box-shadow:0 4px 16px rgba(0,0,0,.35);font:700 13px/1 "Vivint Sans",Helvetica,Arial,sans-serif;letter-spacing:.01em;touch-action:none;' +
      '-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;cursor:grab;transition:background .2s,color .2s,opacity .2s;opacity:0}' +
    '.shpe-btn.shpe-in{opacity:1}' +
    '.shpe-btn.shpe-drag{cursor:grabbing;box-shadow:0 10px 28px rgba(0,0,0,.45)}' +
    '.shpe-btn.shpe-on{background:#05e5af;color:#04140f;-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:0 0 18px rgba(5,229,175,.45)}' +
    '.shpe-btn svg{display:block;flex:none}' +
    '.shpe-grip{width:16px;height:30px;display:flex;align-items:center;justify-content:center;opacity:.55}' +
    '.shpe-on .shpe-grip{opacity:.5}' +
    '.shpe-btn .shpe-lb{display:none}' +
    '.shpe-ov{position:fixed;inset:0;z-index:2147483400;touch-action:none;background:transparent;-webkit-tap-highlight-color:transparent;display:none}' +
    'html.shpe-editing .shpe-ov{display:block}' +
    '.shpe-glow{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 0 2px rgba(5,229,175,.85),inset 0 0 28px rgba(5,229,175,.3)}' +
    '.shpe-hl{position:absolute;pointer-events:none;border-radius:6px;box-shadow:0 0 0 2px #05e5af,0 0 0 4px rgba(0,0,0,.45),0 0 20px rgba(5,229,175,.55);' +
      'background:rgba(5,229,175,.08);display:none;transition:left .15s,top .15s,width .15s,height .15s}' +
    '.shpe-tip{position:fixed;z-index:2147483450;left:50%;transform:translateX(-50%);padding:8px 14px;border-radius:16px;background:rgba(30,30,32,.8);' +
      '-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);color:#fff;font:600 13px/1.25 "Vivint Sans",Helvetica,Arial,sans-serif;pointer-events:none;' +
      'opacity:0;transition:opacity .25s;white-space:nowrap}' +
    '.shpe-tip.on{opacity:1}' +
    '.shpe-card{position:fixed;z-index:2147483600;width:min(440px,calc(100vw - 24px));box-sizing:border-box;padding:14px;border-radius:20px;' +
      'background:rgba(24,24,26,.86);-webkit-backdrop-filter:blur(24px) saturate(1.6);backdrop-filter:blur(24px) saturate(1.6);color:#fff;' +
      'box-shadow:0 18px 50px rgba(0,0,0,.55);font:500 14px/1.3 "Vivint Sans",Helvetica,Arial,sans-serif;display:none;opacity:0;transform:translateY(8px);' +
      'transition:opacity .2s,transform .2s}' +
    '.shpe-card.on{display:block}.shpe-card.in{opacity:1;transform:none}' +
    '.shpe-what{display:flex;align-items:center;gap:8px;margin:0 0 10px}' +
    '.shpe-what b{flex:1;min-width:0;font-weight:700;font-size:13px;color:rgba(235,235,245,.72);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.shpe-st{display:flex;gap:6px;flex:none}' +
    '.shpe-card button{appearance:none;-webkit-appearance:none;border:0;margin:0;font:700 13px/1 "Vivint Sans",Helvetica,Arial,sans-serif;color:#fff;' +
      'background:rgba(255,255,255,.1);height:32px;padding:0 12px;border-radius:16px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;' +
      '-webkit-tap-highlight-color:transparent;transition:transform .1s,opacity .2s}' +
    '.shpe-card button:active{transform:scale(.96)}' +
    '.shpe-card button[disabled]{opacity:.35;pointer-events:none}' +
    '.shpe-card textarea{display:block;width:100%;box-sizing:border-box;min-height:84px;max-height:30vh;resize:none;border:0;outline:0;margin:0;padding:10px 12px;' +
      'border-radius:14px;background:rgba(255,255,255,.08);color:#fff;font:500 16px/1.35 "Vivint Sans",Helvetica,Arial,sans-serif;' +
      '-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}' +
    '.shpe-card textarea::placeholder{color:rgba(235,235,245,.4)}' +
    '.shpe-row{display:flex;align-items:center;gap:8px;margin-top:10px}' +
    '.shpe-row .shpe-sp{flex:1}' +
    '.shpe-card .shpe-go{background:#05e5af;color:#04140f}' +
    '.shpe-pic{position:relative;width:32px;height:32px;border-radius:8px;overflow:hidden;flex:none;display:none;background:rgba(255,255,255,.08)}' +
    '.shpe-pic img{width:100%;height:100%;object-fit:cover;display:block}' +
    '.shpe-pic.on{display:block}' +
    '.shpe-busy{pointer-events:none;opacity:.6}';

  var st = D.createElement('style'); st.id = 'shpe-css'; st.textContent = CSS; D.head.appendChild(st);
  var I = {
    grip: '<svg width="8" height="14" viewBox="0 0 8 14" fill="currentColor"><circle cx="2" cy="2" r="1.4"/><circle cx="6" cy="2" r="1.4"/><circle cx="2" cy="7" r="1.4"/><circle cx="6" cy="7" r="1.4"/><circle cx="2" cy="12" r="1.4"/><circle cx="6" cy="12" r="1.4"/></svg>',
    pen: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>',
    up: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    down: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>',
    cam: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/></svg>'
  };

  /* ---------- the pill ---------- */
  var btn = D.createElement('div'); btn.className = 'shpe-btn'; btn.setAttribute('role', 'button'); btn.setAttribute('aria-label', 'Edit mode');
  btn.innerHTML = '<span class="shpe-grip">' + I.grip + '</span>' + I.pen + '<span class="shpe-lb">Edit</span>';
  var ov = D.createElement('div'); ov.className = 'shpe-ov'; ov.innerHTML = '<div class="shpe-glow"></div><div class="shpe-hl"></div>';
  var hl = ov.querySelector('.shpe-hl');
  var tip = D.createElement('div'); tip.className = 'shpe-tip';
  var card = D.createElement('div'); card.className = 'shpe-card'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Ask for a change');
  card.innerHTML = '<div class="shpe-what"><b></b><span class="shpe-st"><button type="button" data-a="up" aria-label="Bigger area">' + I.up + 'Bigger</button>' +
    '<button type="button" data-a="down" aria-label="Smaller area">' + I.down + '</button></span></div>' +
    '<textarea rows="3" placeholder="What should change here?" maxlength="4000"></textarea>' +
    '<div class="shpe-row"><button type="button" data-a="pic" aria-label="Add a picture">' + I.cam + '</button><span class="shpe-pic"><img alt=""></span>' +
    '<span class="shpe-sp"></span><button type="button" data-a="x">Cancel</button><button type="button" data-a="save">Save</button><button type="button" class="shpe-go" data-a="now">Send now</button></div>' +
    '<input type="file" accept="image/*" hidden>';
  var ta = card.querySelector('textarea'), what = card.querySelector('.shpe-what b'), picEl = card.querySelector('.shpe-pic'), file = card.querySelector('input[type=file]');
  function mount() { if (!btn.parentNode) { D.body.appendChild(ov); D.body.appendChild(tip); D.body.appendChild(card); D.body.appendChild(btn); requestAnimationFrame(function () { place(); btn.classList.add('shpe-in'); }); } }

  /* where the pill sits: saved spot (fractions of the window, so it survives turning the iPad), else top middle of the app */
  var safeT = 0;
  function measureSafe() { var p = D.createElement('div'); p.style.cssText = 'position:fixed;top:0;left:0;height:0;padding-top:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none';
    D.body.appendChild(p); safeT = p.offsetHeight || 0; p.remove();
    var rt = parseFloat(getComputedStyle(H).getPropertyValue('--shpn-rt')) || 0;   /* (the Duo held upright: its status band, guards.py duo_up fakes it) */
    if (H.classList.contains('shp-duo') && innerHeight > innerWidth) safeT = Math.max(safeT, rt - 8, 62); }
  function home() {
    var rw = (window.SHPNav && SHPNav.railW && SHPNav.railW()) || 0, w = btn.offsetWidth || 46, top = Math.max(safeT, 4) + 6;
    /* below anything that owns the top middle: [data-topmid] (the View as banner) and the Dashboard's header row (title, stories, search) */
    [].forEach.call(D.querySelectorAll('[data-topmid], html.shpn-home header.brand'), function (t) { var r = t.getBoundingClientRect();
      if (r.height && r.bottom > 0 && r.top < 140 && getComputedStyle(t).visibility !== 'hidden') top = Math.max(top, r.bottom + 6); });
    return { x: rw + (innerWidth - rw - w) / 2, y: top };
  }
  function clamp(x, y) { var w = btn.offsetWidth || 46, h = btn.offsetHeight || 30; return { x: Math.max(4, Math.min(innerWidth - w - 4, x)), y: Math.max(Math.max(safeT, 0) + 4, Math.min(innerHeight - h - 4, y)) }; }
  function place() {
    measureSafe(); var s = lsg('shpe_pos'), p;
    if (s && typeof s.x === 'number') p = clamp(s.x * innerWidth, s.y * innerHeight); else p = clamp(home().x, home().y);
    btn.style.transform = 'translate(' + Math.round(p.x) + 'px,' + Math.round(p.y) + 'px)'; btn._x = p.x; btn._y = p.y;
  }
  addEventListener('resize', function () { setTimeout(place, 60); if (pick) showHl(); });
  addEventListener('orientationchange', function () { setTimeout(place, 300); });

  /* drag anywhere on the pill (the dots say it moves); a tap turns Edit mode on and off */
  var dn = null;
  btn.addEventListener('pointerdown', function (e) { if (e.button > 0) return; e.preventDefault(); e.stopPropagation(); try { btn.setPointerCapture(e.pointerId); } catch (x) {}
    dn = { id: e.pointerId, sx: e.clientX, sy: e.clientY, bx: btn._x, by: btn._y, moved: false }; });
  btn.addEventListener('pointermove', function (e) { if (!dn || e.pointerId !== dn.id) return; e.preventDefault();
    var dx = e.clientX - dn.sx, dy = e.clientY - dn.sy; if (!dn.moved && Math.abs(dx) + Math.abs(dy) < 8) return;
    dn.moved = true; btn.classList.add('shpe-drag'); var p = clamp(dn.bx + dx, dn.by + dy); btn._x = p.x; btn._y = p.y;
    btn.style.transform = 'translate(' + Math.round(p.x) + 'px,' + Math.round(p.y) + 'px)'; });
  function up(e) { if (!dn || e.pointerId !== dn.id) return; e.preventDefault(); e.stopPropagation(); var m = dn.moved; dn = null; btn.classList.remove('shpe-drag');
    if (m) lss('shpe_pos', { x: btn._x / innerWidth, y: btn._y / innerHeight }); else if (e.type === 'pointerup') toggle(); }
  btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up);
  btn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); });

  /* ---------- on / off ---------- */
  var on = false;
  function toggle() { setOn(!on); }
  function setOn(v) {
    on = !!v; H.classList.toggle('shpe-editing', on); btn.classList.toggle('shpe-on', on); btn.querySelector('.shpe-lb').textContent = on ? 'Done' : 'Edit';
    if (!on) { closeCard(); hint(''); } else hint('Tap anything to ask for a change');
    requestAnimationFrame(function () { var p = clamp(btn._x, btn._y); btn._x = p.x; btn._y = p.y; btn.style.transform = 'translate(' + Math.round(p.x) + 'px,' + Math.round(p.y) + 'px)'; });
  }
  function hint(t, ms) { clearTimeout(tip._t); if (!t) { tip.classList.remove('on'); return; } tip.textContent = t;
    var below = btn._y + 44; tip.style.top = (below + 40 < innerHeight ? below : Math.max(8, btn._y - 44)) + 'px'; tip.classList.add('on');
    tip._t = setTimeout(function () { tip.classList.remove('on'); }, ms || 2600); }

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
  function showHl() { if (!pick) { hl.style.display = 'none'; return; } var b = boxOf(pick); hl.style.display = 'block';
    hl.style.left = (b.x - 3) + 'px'; hl.style.top = (b.y - 3) + 'px'; hl.style.width = (b.w + 6) + 'px'; hl.style.height = (b.h + 6) + 'px'; }
  var pd = null;
  ov.addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); pd = { x: e.clientX, y: e.clientY, id: e.pointerId }; }, true);
  ov.addEventListener('pointerup', function (e) {
    e.preventDefault(); e.stopPropagation(); if (!pd || pd.id !== e.pointerId) return; var far = Math.abs(e.clientX - pd.x) + Math.abs(e.clientY - pd.y) > 12; pd = null; if (far) return;
    if (D.activeElement === ta && ta.value.trim()) { ta.blur(); return; }   /* (the first tap after typing only drops the keyboard) */
    ov.style.pointerEvents = 'none'; btn.style.pointerEvents = 'none'; card.style.pointerEvents = 'none'; tip.style.display = 'none';
    var p = null; try { p = deep(D, e.clientX, e.clientY, 0, 0, '', 0); } catch (x) {}
    ov.style.pointerEvents = ''; btn.style.pointerEvents = ''; card.style.pointerEvents = ''; tip.style.display = '';
    if (!p || p.el === D.documentElement || p.el === D.body) return;
    hint(''); pick = { el: p.el, ox: p.ox, oy: p.oy, frame: p.frame, stack: [] }; showHl(); openCard();
  }, true);
  ['click', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'contextmenu', 'gesturestart'].forEach(function (t) {
    ov.addEventListener(t, function (e) { if (e.cancelable) e.preventDefault(); e.stopPropagation(); }, { capture: true, passive: false }); });

  function bigger() { if (!pick) return; var el = pick.el, b0 = el.getBoundingClientRect(), p = el.parentElement;
    while (p && p !== p.ownerDocument.body && p !== p.ownerDocument.documentElement) { var b = p.getBoundingClientRect();
      if (Math.abs(b.width - b0.width) > 2 || Math.abs(b.height - b0.height) > 2) break; p = p.parentElement; }
    if (!p || p === p.ownerDocument.documentElement) return; pick.stack.push(pick.el); pick.el = p; showHl(); label(); }
  function smaller() { if (!pick || !pick.stack.length) return; pick.el = pick.stack.pop(); showHl(); label(); }

  /* ---------- describing the part, for the task ---------- */
  function txt(el) { return String((el.innerText || el.textContent || '')).replace(/\s+/g, ' ').trim(); }
  function nice(el) {
    var q = el.getBoundingClientRect(), dv = el.ownerDocument.documentElement; if (q.width * q.height >= dv.clientWidth * dv.clientHeight * .85) return 'The whole screen';
    var a = el.getAttribute('aria-label') || el.getAttribute('alt') || el.getAttribute('title') || el.getAttribute('placeholder');
    var t = a || txt(el);
    /* (a picture, video or 3D view has no words of its own: the short name next to it, such as its tile's title) */
    for (var p = el.parentElement, i = 0; !t && p && i < 3; p = p.parentElement, i++) { var pt = txt(p); if (pt && pt.length <= 60) t = pt; }
    var kind = /^(BUTTON|A)$/.test(el.tagName) || el.getAttribute('role') === 'button' ? 'Button' : el.tagName === 'IMG' ? 'Picture' : el.tagName === 'VIDEO' ? 'Video' : /^H\d$/.test(el.tagName) ? 'Title' : el.tagName === 'CANVAS' ? '3D view' : '';
    t = t.length > 48 ? t.slice(0, 46) + '…' : t;
    return (kind ? kind + (t ? ': ' : '') : '') + (t ? '“' + t + '”' : kind ? '' : 'This area');
  }
  function place2() { try { return (window.SHPFeedback && SHPFeedback.place()) || NAMES[APP]; } catch (e) { return NAMES[APP]; } }
  function label() { what.textContent = nice(pick.el) + ' · ' + place2(); card.querySelector('[data-a=down]').disabled = !pick.stack.length; }
  var STATE = /^(on|off|active|sel|selected|pressed|open|opened|show|shown|hide|hidden|in|out|cur|now|hover|focus|ready|done|vis|idle|anim|go|lit)$|^(is|has)-|\d{3,}/;
  function selector(el) {
    var doc = el.ownerDocument, parts = [], cur = el, esc = window.CSS && CSS.escape ? CSS.escape : function (s) { return String(s).replace(/[^\w-]/g, '\\$&'); };
    while (cur && cur.nodeType === 1 && cur !== doc.documentElement && parts.length < 8) {
      if (cur.id && !/^\d/.test(cur.id)) { try { if (doc.querySelectorAll('#' + esc(cur.id)).length === 1) { parts.unshift('#' + esc(cur.id)); break; } } catch (e) {} }
      var s = cur.tagName.toLowerCase(), cl = [].filter.call(cur.classList, function (c) { return !STATE.test(c); }).slice(0, 2);
      if (cl.length) s += '.' + cl.map(esc).join('.');
      ['data-go', 'data-k', 'data-app', 'data-tab', 'data-hm', 'data-id', 'data-ra', 'data-a', 'name', 'role', 'aria-label'].some(function (a) {
        var v = cur.getAttribute(a); if (v && v.length < 40) { s += '[' + a + '="' + v.replace(/"/g, '\\"') + '"]'; return true; } return false; });
      var par = cur.parentElement; if (par) { var same = [].filter.call(par.children, function (c) { return c.tagName === cur.tagName; }); if (same.length > 1) s += ':nth-of-type(' + (same.indexOf(cur) + 1) + ')'; }
      parts.unshift(s); cur = par;
    }
    return parts.join(' > ');
  }
  function target() {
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
  function device() {
    var c = {}; try { c = SHPFeedback.ctx(); } catch (e) {}
    var o = { model: c.model, device: c.device, screen: c.screen, orientation: c.orientation, version: (window.SHP_VER ? 'v' + SHP_VER + ' · ' : '') + (c.version || ''),
      viewport: innerWidth + 'x' + innerHeight, dpr: window.devicePixelRatio || 1, rail: (window.SHPNav && SHPNav.railW && SHPNav.railW()) ? 'open' : 'hidden',
      scroll: Math.round(scrollY), viewAs: lsg('shpd_viewas'), viewDiv: lsg('shpd_viewdiv'), state: c.info || {} };
    try { delete o.state.console; } catch (e) {}
    return o;
  }

  /* ---------- the card ---------- */
  var shot = null;
  function openCard() {
    label(); card.classList.add('on'); ta.focus({ preventScroll: true });
    requestAnimationFrame(function () { posCard(); card.classList.add('in'); });
  }
  function closeCard() { card.classList.remove('in', 'on'); pick = null; showHl(); ta.value = ''; ta.blur(); shot = null; picEl.classList.remove('on'); card.classList.remove('shpe-busy'); }
  /* the card sits away from the part (above it when the part is low on the screen), and above the keyboard */
  function posCard() {
    if (!card.classList.contains('on')) return;
    var vv = window.visualViewport, vh = vv ? vv.height : innerHeight, vt = vv ? vv.offsetTop : 0, ch = card.offsetHeight, cw = card.offsetWidth;
    var rw = (window.SHPNav && SHPNav.railW && SHPNav.railW()) || 0, left = Math.max(8, rw + (innerWidth - rw - cw) / 2);
    var b = pick ? boxOf(pick) : { y: 0, h: 0 }, mid = b.y + b.h / 2, topY = vt + Math.max(safeT, 8) + 46, botY = vt + vh - ch - 12, y;
    if (vh < innerHeight - 80) y = Math.max(vt + 8, botY);   /* (keyboard up: just above it) */
    else y = mid > innerHeight / 2 ? topY : botY;
    card.style.left = Math.round(left) + 'px'; card.style.top = Math.round(Math.max(vt + 8, y)) + 'px';
  }
  if (window.visualViewport) { visualViewport.addEventListener('resize', posCard); visualViewport.addEventListener('scroll', posCard); }
  ['pointerdown', 'touchstart', 'click'].forEach(function (t) { card.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
  card.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button'); if (!b) return; var a = b.getAttribute('data-a');
    if (a === 'up') bigger(); else if (a === 'down') smaller(); else if (a === 'x') closeCard();
    else if (a === 'pic') file.click(); else if (a === 'save') send(false); else if (a === 'now') send(true);
  });
  ta.addEventListener('input', function () { posCard(); });
  /* a picture from Photos (e.g. a screenshot marked up first), made small: 1400 px, JPEG */
  file.addEventListener('change', function () {
    var f = file.files && file.files[0]; file.value = ''; if (!f) return; var url = URL.createObjectURL(f), im = new Image();
    im.onload = function () { var k = Math.min(1, 1400 / Math.max(im.width, im.height)), c = D.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); var d = c.toDataURL('image/jpeg', .8); if (d.length > 880000) d = c.toDataURL('image/jpeg', .55);
      URL.revokeObjectURL(url); if (d.length > 880000) { hint('That picture is too big', 2200); return; } shot = d; picEl.querySelector('img').src = d; picEl.classList.add('on'); };
    im.onerror = function () { URL.revokeObjectURL(url); hint('Could not read that picture', 2200); }; im.src = url;
  });

  /* ---------- sending ---------- */
  function send(now) {
    var body = ta.value.trim(); if (!body) { ta.focus(); hint('Type what should change first', 2000); return; }
    if (!window.SHPPrefs || card.classList.contains('shpe-busy')) return;
    var row = { body: body, app: APP, place: place2(), url: where(), target: target(), device: device() }; if (shot) row.shot = shot;
    card.classList.add('shpe-busy');
    SHPPrefs._tok().then(function (a) {
      if (!a) throw new Error('signed out');
      return SHPPrefs._req(a, 'rpc/shp_edit_request', { method: 'POST', body: { r: row } }).then(function (id) {
        if (!id) throw new Error('not saved');
        if (!now) return 'Saved. Claude picks it up within the hour.';
        return fetch(a.c.url + '/functions/v1/shp-edit', { method: 'POST', headers: { apikey: a.c.key, Authorization: 'Bearer ' + a.t, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id }) })
          .then(function (r) { return r.json().catch(function () { return {}; }); }, function () { return {}; })
          .then(function (j) { return j && j.ok ? 'Sent. Claude is starting on it now.' : 'Saved. Claude starts on it within the hour.'; });
      });
    }).then(function (msg) { closeCard(); hint(msg, 3200); }, function (err) {
      card.classList.remove('shpe-busy');
      hint(/signed out/.test(String(err)) ? 'Sign in again on the Dashboard first' : /42501|403/.test(String(err)) ? 'Edit mode is off for your account' : 'Could not send. Check your connection and try again.', 3200);
    });
  }

  /* ---------- show only while allowed (signing out, or the switch going off, takes it away) ---------- */
  function check() { if (ok()) { mount(); btn.style.display = ''; } else { setOn(false); btn.style.display = 'none'; } }
  check(); setInterval(check, 5000); D.addEventListener('visibilitychange', function () { if (!D.hidden) check(); });
  window.SHPEdit = { on: function () { return on; }, set: setOn, place: place, _sel: selector };
})();
