/* Smart Home Pros on a computer: the Dashboard's Tools and tiles (loaded by nav/shpnav.js with a mouse only, also inside the frame that
   shows a Tool over an app; phones, iPads and the Duo never load it).
   Contacts becomes a list with the open team beside it: rows whose Call / Text / Email buttons show under the mouse, up / down arrows
   to move through it, an edge to drag the list wider (kept on this device, shpc_deskcw). Right-click menus on teams and app tiles. */
(function () {
  'use strict';
  var H = document.documentElement, W = window; if (W.SHPDeskTools || navigator.maxTouchPoints) return; W.SHPDeskTools = {};
  H.classList.add('dkt');
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function toast(m) { var t = document.querySelector('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('on'); }, 1800); }
  function copy(v) { try { navigator.clipboard.writeText(v).then(function () { toast('Copied'); }, function () { toast('Could not copy'); }); } catch (e) { toast('Could not copy'); } }
  /* the menu is the side bar's own (connect/desk/desk.js), drawn in the page around a Tool's frame */
  function menu(e, list) { var D = null; try { D = W.top.SHPDesk; } catch (x) {} D = D || W.SHPDesk; if (!D || !D.menu || !list.length) return; e.preventDefault(); e.stopPropagation();
    var x = e.clientX, y = e.clientY; try { if (W.frameElement) { var r = W.frameElement.getBoundingClientRect(); x += r.left; y += r.top; } } catch (q) {} D.menu(x, y, list); }

  /* ---------- the Dashboard's app tiles ---------- */
  document.addEventListener('contextmenu', function (e) {
    var a = e.target.closest && e.target.closest('.cards .card'), u = a && (a.href || { pitch: 'pitch/index.html', recruit: 'recruit/index.html' }[a.dataset.k]); if (!u) return;
    menu(e, [['Open', function () { a.click(); }], ['Open in a new window', function () { W.open(u, '_blank', 'noopener'); }]]);
  });

  /* ---------- Contacts ---------- */
  function contacts() {
    var mc = document.querySelector('.mc'), pn = mc && mc.querySelector('.mc-pn'), ls = mc && mc.querySelector('.mc-ls'), gr = mc && mc.querySelector('.mc-gr'); if (!gr || pn.querySelector('.dk-d')) return;
    var d = document.createElement('section'), h = document.createElement('div'), inp = mc.querySelector('.mc-q input'), now = '';
    d.className = 'dk-d'; d.setAttribute('aria-live', 'polite'); h.className = 'dk-h'; h.setAttribute('role', 'separator'); h.setAttribute('aria-orientation', 'vertical'); h.setAttribute('aria-label', 'Drag to make the list wider'); h.tabIndex = 0;
    pn.appendChild(h); pn.appendChild(d);
    var off = function () { return mc.classList.contains('pc') || mc.classList.contains('cce'); };
    var rows = function () { return [].filter.call(gr.querySelectorAll('.mc-c'), function (c) { return !c.hidden; }); };
    var cur = function () { return gr.querySelector('.mc-c.open:not([hidden])'); };
    function show() {
      if (off()) return; var c = cur(); if (!c) { var f = rows()[0]; if (f) f.querySelector('.mc-h').click(); else { d.innerHTML = ''; now = ''; } return; }
      var n = c.querySelector('.mc-h h3 span').textContent, about = c.querySelector('.mc-d'), s = c.querySelector('.mc-sv'), k = c.outerHTML; if (k === now) return; now = k;
      d.innerHTML = '<h3>' + esc(n) + '</h3>' + (about ? about.outerHTML : '') + '<div class="mc-as">' + c.querySelector('.mc-as').innerHTML + '</div>'; if (s) d.appendChild(s.cloneNode(true));
      [].forEach.call(d.querySelectorAll('a'), function (a) { a.tabIndex = 0; });
    }
    var q = 0; new MutationObserver(function () { if (!q) q = requestAnimationFrame(function () { q = 0; show(); }); }).observe(mc, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    /* a click on the open row keeps it open (there is nothing to fold here) */
    gr.addEventListener('click', function (e) { if (off()) return; var c = e.target.closest('.mc-c'), b = e.target.closest('a, button:not(.mc-h)'); if (c && c.classList.contains('open') && (!b || b.dataset.x)) { e.stopPropagation(); e.preventDefault(); } }, true);
    function step(n) { var l = rows(), i = l.indexOf(cur()), c = l[Math.max(0, Math.min(l.length - 1, i + n))]; if (!c || c === cur()) return; c.querySelector('.mc-h').click(); c.scrollIntoView({ block: 'nearest' }); }
    mc.addEventListener('keydown', function (e) { if (off() || e.metaKey || e.ctrlKey || e.altKey || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || e.target.closest('.dk-h, .pc-lay')) return; e.preventDefault(); e.stopPropagation(); step(e.key === 'ArrowDown' ? 1 : -1); });
    gr.addEventListener('contextmenu', function (e) {
      var c = e.target.closest('.mc-c, .pc-c'); if (!c || mc.classList.contains('cce')) return; var l = [], as = c.querySelectorAll('.mc-as a, .pc-c .mc-bs a[href]');
      if (c.classList.contains('pc-c')) l.push(['Open', function () { c.querySelector('.pc-h').click(); }]);
      [].slice.call(as, 0, 5).forEach(function (a) { var m = /^(tel|sms|mailto):(.+)$/.exec(a.getAttribute('href') || ''); if (!m) return; var v = (a.querySelector('b') || {}).textContent || decodeURIComponent(m[2].split('?')[0]);
        l.push([{ tel: 'Call ', sms: 'Text ', mailto: 'Email ' }[m[1]] + v, function () { a.click(); }]); l.push(['Copy ' + v, function () { copy(v); }]); });
      var f = c.querySelector('.mc-fav'); if (f) l.push([f.getAttribute('aria-pressed') === 'true' ? 'Remove from favorites' : 'Add to favorites', function () { f.click(); }]);
      menu(e, l); });
    /* the list's edge: drag it, or left / right arrows on it; a double click puts it back */
    var w = 0; try { w = +localStorage.getItem('shpc_deskcw') || 0; } catch (e) {}
    function wide(n, keep) { w = n ? Math.round(Math.max(300, Math.min(n, pn.clientWidth - 340))) : 0; if (w) pn.style.setProperty('--dkw', w + 'px'); else pn.style.removeProperty('--dkw'); if (keep) try { localStorage.setItem('shpc_deskcw', w); } catch (e) {} }
    if (w) pn.style.setProperty('--dkw', 'min(' + w + 'px, calc(100% - 340px))');
    h.addEventListener('pointerdown', function (e) { if (e.button) return; e.preventDefault(); h.setPointerCapture(e.pointerId); H.classList.add('dk-drag');
      var mv = function (v) { wide(v.clientX - pn.getBoundingClientRect().left); }, up = function () { h.removeEventListener('pointermove', mv); H.classList.remove('dk-drag'); wide(w, true); };
      h.addEventListener('pointermove', mv); h.addEventListener('lostpointercapture', up, { once: true }); });
    h.addEventListener('dblclick', function () { wide(0, true); });
    h.addEventListener('keydown', function (e) { var n = e.key === 'ArrowRight' ? 24 : e.key === 'ArrowLeft' ? -24 : 0; if (!n) return; e.preventDefault(); e.stopPropagation(); wide(ls.offsetWidth + n, true); });
    show();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', contacts); else contacts();
})();
