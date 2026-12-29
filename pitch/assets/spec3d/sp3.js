/* Specs in 3D: on a product page's Specs, the product itself (assets/spec3d/index.html, its own small frame) stands where its picture was,
   in front of the Smart Hub's recording booth (a still picture), and a finger turns it. Loaded into pitch/index.html after the main script.
   Memory: the frame is made only when Specs is open and taken away, with everything it held, when Specs closes. Never next to another
   3D scene: the 3D Home and the Smart Hub are let go of first, and starting either lets go of this one.
   ON: live 3D per kind of device. Off (or no 3D, or a file that would not load) = the still picture, as before. iPhones start on the still
   picture until the cause of their 3D crashes is known (Ethan, 2026-12-29). To try it on one device: ?sp3=1 / ?sp3=0 (remembered). */
(function () {
  const ON = { phone: false, tablet: true, computer: true };
  /* y / p: the angle it rests at (as in its picture); ly / lp: how far it turns from the front (ly 0 = all the way round; the rest have plain backs) */
  const M = { ocp0: ['ocp', -34, 10, 0, 75, 'alt'], ocp1: ['ocspot', -36, 8, 0, 75], dbcp: ['dbcp', -30, 4, 0, 75], ic: ['icp', -16, 18, 0, 75], chime: ['chime', -38, 8, 0, 75], water: ['water', -28, 22, 0, 80],
    lock: ['lock', -10, 5, 60, 40], therm: ['therm', 26, 8, 78, 50], plug: ['plug', -26, 14, 78, 50], keypad: ['keypad', -28, 6, 78, 50], motion: ['motion', -26, 10, 78, 50], glass: ['glass', -30, 6, 78, 50],
    window: ['window', -26, 8, 78, 50], smokeco: ['smokeco', -28, 14, 78, 55], fire: ['fire', -28, 8, 78, 50], pendant: ['pendant', -24, 6, 78, 50], fob: ['fob', -24, 6, 78, 50] };
  const PH = /iPhone|iPod/.test(navigator.userAgent) || Math.min(screen.width || 0, screen.height || 0) < 600, KIND = PH ? 'phone' : navigator.maxTouchPoints > 1 ? 'tablet' : 'computer';
  let on = ON[KIND]; try { const q = new URLSearchParams(location.search).get('sp3'); if (q === '1' || q === '0') localStorage.setItem('fp_sp3', q); const s = localStorage.getItem('fp_sp3'); if (s) on = s === '1'; } catch (e) {}
  if (!window.DecompressionStream || !window.createImageBitmap) on = false;
  document.head.insertAdjacentHTML('beforeend', `<style>
.sp3bg{position:absolute;left:-80px;right:-80px;top:0;bottom:0;z-index:0;pointer-events:none;opacity:0;visibility:hidden;background:linear-gradient(rgba(0,0,0,.42),rgba(0,0,0,.42)),url(assets/spec3d/booth_w.webp?v=1) center/cover no-repeat}
html.pp .sp3bg,html.ipp .sp3bg{background:linear-gradient(rgba(0,0,0,.42),rgba(0,0,0,.42)),url(assets/spec3d/booth_t.webp?v=1) center/cover no-repeat}
.sp3bg~.lpage{background:transparent!important}.sp3bg~.lpage>[data-t=specs]{background:transparent!important}
.fsp-pane.sp3on>.fsp-im{transition:opacity .35s}.fsp-pane.sp3live:not(.sp3alt)>.fsp-im,.fsp-pane.sp3wait>.fsp-im{opacity:0}
.sp3{position:absolute;pointer-events:none;z-index:1}
.sp3>iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:transparent;color-scheme:dark;opacity:0;transition:opacity .35s;pointer-events:none}
.sp3live:not(.sp3alt)>.sp3>iframe{opacity:1}
.sp3-t{position:absolute;pointer-events:auto;touch-action:none;cursor:grab}.sp3-t.dn{cursor:grabbing}.sp3alt .sp3-t,.fsp-pane:not(.sp3live) .sp3-t{display:none}
.sp3-r{position:absolute;left:0;right:0;display:flex;justify-content:center;gap:10px;transform-origin:50% 0}
.sp3-r button{pointer-events:auto;height:40px;padding:0 18px;border:0;border-radius:20px;background:rgba(40,40,42,.9);color:#fff;font:500 15px VS,Helvetica,Arial,sans-serif;white-space:nowrap;cursor:pointer;opacity:0;visibility:hidden;transition:opacity .3s,visibility .3s}
.sp3live>.sp3 .sp3-r button.on{opacity:1;visibility:visible}.sp3-r button.hint{pointer-events:none}
.sp3-r .sl{display:grid}.sp3-r .sl>button{grid-area:1/1}.sp3live>.sp3 .sp3-r button.on.dim{opacity:.4;pointer-events:none}.sp3-r button{min-width:118px}
</style>`);
  /* the booth behind the whole Specs section, edge to edge like the Smart Hub's: one still picture per page, in and out with the scroll */
  document.querySelectorAll('.lpage').forEach(box => { if (box.id === 'hbScroll' || !['ocScroll', 'dbScroll', 'thScroll', 'prScroll'].includes(box.id)) return; const bg = document.createElement('div'); bg.className = 'sp3bg'; box.before(bg); let q = 0, was = -1;
    const run = () => { q = 0; const s = box.querySelector(':scope>[data-t=specs]'), H = box.clientHeight || 1, v = s && s.offsetHeight && !s.hidden ? Math.max(0, Math.min(1, 1.25 - Math.abs(s.offsetTop + s.offsetHeight / 2 - box.scrollTop - H / 2) / H * 1.6)) : 0;
      if (Math.abs(v - was) > .004) { was = v; bg.style.opacity = v.toFixed(3); bg.style.visibility = v ? 'visible' : 'hidden'; } }, soon = () => { if (!q) q = requestAnimationFrame(run); };
    box.addEventListener('scroll', soon, { passive: true }); new ResizeObserver(soon).observe(box); new MutationObserver(soon).observe(box, { childList: true }); });
  let F = null, off = 0, seen = 0, failed = {};
  const page = () => document.querySelector('.page.on .lpage>[data-t=specs]:not(.fb)');
  const open = () => { if (!on || document.hidden) return null; const s = page(); if (!s || s.dataset.vis !== '1' || !s.offsetWidth) return null; const st = s.querySelector('.strip'), k = st && st.dataset.fs; if (!M[k] || failed[k]) return null;
    const m = /translate3d\((-?[\d.]+)px/.exec(st.style.transform || ''); if (!m || +m[1] > -600) return null; const pn = st.children[1]; return pn && pn.querySelector('.fst') ? { s, pn, k } : null; };
  /* the frame around the product: its picture's own place, with air to turn in; all in the pane's own px */
  function geo(pn) { const im = pn.querySelector(':scope>.fsp-im'), fst = pn.querySelector('.fst'), sec = pn.closest('[data-t=specs]'); if (!im || !im.naturalWidth) return null; const P = pn.getBoundingClientRect(), k = P.width / (pn.offsetWidth || 1); if (!k || !P.width) return null;
    const r = im.getBoundingClientRect(), q = Math.min(r.width / im.naturalWidth, r.height / im.naturalHeight), cx = (r.left + r.width / 2 - P.left) / k, T = (fst.querySelector('.fst-h') || fst).getBoundingClientRect(), beside = T.left >= r.left + r.width * .6; let w = im.naturalWidth * q / k, h = im.naturalHeight * q / k, cy = (r.top + r.height / 2 - P.top) / k;
    /* room for the button row (bh) between the product and what comes under it: the table, or the switches at the bottom */
    const bh = 40 / Math.max(.55, Math.min(1.2, k)); let lim = beside ? 1e9 : T.top; sec.querySelectorAll('.fsp').forEach(e => { const b = e.getBoundingClientRect(); if (b.width && b.top > r.top + r.height / 2) lim = Math.min(lim, b.top); }); const bar = document.querySelector('#stage.phl #bar'); if (bar) lim = Math.min(lim, bar.getBoundingClientRect().top - 4); lim = (lim - P.top) / k - 12;
    const over = cy + h / 2 + 14 + bh - lim; if (over > 0) { const h1 = Math.max(h * .6, h - over); cy -= (h - h1) / 2; w *= h1 / h; h = h1; }
    const side = Math.max(w, h) * 1.3; let W = Math.max(side, w * 1.5), H = side; if (beside) W = Math.min(W, 2 * ((T.left - P.left) / k - cx) - 8);
    return { k, x: cx - W / 2, y: cy - H / 2, W, H, w, h, bh, lim, f: Math.min(.97, Math.max(h / H, w / W)) }; }
  const css = (e, o) => { for (const n in o) e.style[n] = typeof o[n] === 'number' ? o[n].toFixed(1) + 'px' : o[n]; };
  const FIT = { fire: .87 };   /* (a deep box: its near corners draw past the photo's height) */
  /* the buttons sit just under the product as it is drawn (F.ph: its height), clear of the switches at the bottom of the section */
  const place = () => { const { g } = F, want = (g.H + (F.ph ? F.ph * g.H : g.h)) / 2 + 14, most = g.lim - g.y - g.bh; F.up = F.ph ? Math.max(0, Math.min(want - most, 60)) : 0;   /* (a product drawn taller than its photo moves up a little, so the buttons stay under it) */
    F.box.style.top = (g.y - F.up).toFixed(1) + 'px'; css(F.r, { top: Math.min(want, most + F.up) }); };
  const sizes = g => { const b = Math.min(g.W, g.H * 1.1), rk = 1 / Math.max(.55, Math.min(1.2, g.k)); css(F.box, { left: g.x, top: g.y, width: g.W, height: g.H }); css(F.t, { left: (g.W - Math.max(g.w, b * .5)) / 2, top: (g.H - g.h) / 2, width: Math.max(g.w, b * .5), height: g.h });
    F.g = g; place(); F.r.style.transform = `scale(${rk.toFixed(3)})`; };
  function make(o) { const g = geo(o.pn); if (!g) return; if (window.__tourDrop) __tourDrop(); if (window.__hubDrop) __hubDrop();
    const [m, y, p, ly, lp, alt] = M[o.k], box = document.createElement('div'); box.className = 'sp3'; box.innerHTML = `<iframe title="3D product" tabindex="-1"></iframe><div class="sp3-t"></div><div class="sp3-r"><span class="sl"><button class="hint">Drag to turn</button><button data-a="r">Reset view</button></span>${alt ? '<button data-a="i">See inside</button>' : ''}</div>`;
    F = { o, box, f: box.firstChild, t: box.children[1], r: box.children[2], g }; o.pn.classList.add('sp3on'); if (alt) o.pn.classList.add('sp3wait'); sizes(g);
    /* dots per px: the stage's own zoom counted in, 2 at most (phones 1.5), and never more than 2 million in all */
    let d = g.k * Math.min(devicePixelRatio || 1, PH ? 1.5 : 2); d = Math.min(d, Math.sqrt(2e6 / (g.W * g.H)));
    F.f.src = `assets/spec3d/index.html?k=${m}&t=${PH ? 's' : 'l'}&d=${d.toFixed(3)}&y=${y}&p=${p}&ly=${ly}&lp=${lp}&f=${(g.f * (FIT[o.k] || 1)).toFixed(3)}`; o.pn.appendChild(box); hands(F); if (window.fpHeavy) fpHeavy(); }
  function drop() { if (!F) return; const x = F; F = null; off = 0; clearTimeout(x.ht); x.o.pn.classList.remove('sp3on', 'sp3live', 'sp3wait', 'sp3alt'); if (window.fpFree3d) fpFree3d(x.f); try { x.f.src = 'about:blank'; } catch (e) {} x.box.remove(); if (window.fpHeavy) fpHeavy(); }
  const api = () => { try { return F && F.f.contentWindow.SP3I; } catch (e) { return null; } };
  /* a finger on the product turns it; the page never sees that finger. A second finger gives the touch back to the page (pinch) */
  function hands(x) { const at = e => { const r = x.box.getBoundingClientRect(); return [(e.clientX - r.left) * x.box.offsetWidth / r.width, (e.clientY - r.top) * x.box.offsetHeight / r.height]; }; let id = null;
    const end = e => { if (id === null || (e && e.pointerId !== id)) return; id = null; x.t.classList.remove('dn'); const a = api(); if (a) a.up(); };
    x.t.addEventListener('pointerdown', e => { if (e.button) return; if (id !== null) { end(); return; } const a = api(); if (!a) return; e.stopPropagation(); id = e.pointerId; x.t.classList.add('dn'); try { x.t.setPointerCapture(id); } catch (_) {} a.down(...at(e)); seen = 1; hint(false); });
    x.t.addEventListener('pointermove', e => { if (e.pointerId !== id) return; e.stopPropagation(); const a = api(); if (a) a.move(...at(e)); }); x.t.addEventListener('pointerup', end); x.t.addEventListener('pointercancel', end);
    for (const n of ['touchstart', 'touchmove', 'touchend']) x.t.addEventListener(n, e => { if (e.touches.length < 2) e.stopPropagation(); }, { passive: true });
    x.t.addEventListener('click', e => e.stopPropagation());   /* (letting go is a click too, and the page reads a click in the strip as Hardware) */
    x.r.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); if (b.dataset.a === 'r') { const a = api(); if (a) a.reset(); } if (b.dataset.a === 'i') { const v = x.o.pn.classList.toggle('sp3alt'); b.textContent = v ? 'See it in 3D' : 'See inside'; hint(false); } }); }
  /* the hint and Reset view share one spot, so nothing beside them ever moves; with See inside next to it that spot is never empty (Reset view waits, dimmed) */
  const pills = () => { if (!F) return; const q = n => F.r.querySelector(n), h = q('.hint'), r = q('[data-a=r]'), i = q('[data-a=i]'), alt = F.o.pn.classList.contains('sp3alt'), hot = !!F.mv && !alt; h.classList.toggle('on', !!F.hint); r.classList.toggle('on', !F.hint && (hot || !!i)); r.classList.toggle('dim', !hot); if (i) i.classList.add('on'); };
  const hint = v => { if (F) { F.hint = v; pills(); } };
  addEventListener('message', e => { const d = e.data; if (!d || !d.fpSp3 || !F || e.source !== F.f.contentWindow) return;
    if (d.fpSp3 === 'live') { F.ph = d.h / (FIT[F.o.k] || 1); place(); css(F.t, { left: F.g.W * (1 - d.w) / 2, width: F.g.W * d.w, top: F.g.H * (1 - d.h) / 2, height: F.g.H * d.h }); F.o.pn.classList.remove('sp3wait'); F.o.pn.classList.add('sp3live'); hint(!seen); F.ht = setTimeout(() => hint(false), 3200); }
    if (d.fpSp3 === 'moved') { F.mv = d.on; pills(); }
    if (d.fpSp3 === 'fail') { failed[F.o.k] = 1; drop(); } });
  function sync() { const o = open(); if (F && (!F.box.isConnected || (o && (o.pn !== F.o.pn || o.k !== F.o.k)))) drop();
    if (!o) { if (F) { if (!off) off = Date.now(); else if (Date.now() - off > 450) drop(); } return; } off = 0;
    if (!F) { if (!o.pn.getAnimations || !o.pn.parentElement.getAnimations().length) make(o); return; }
    const g = geo(o.pn); if (g && ['k', 'x', 'y', 'W', 'H'].some(n => Math.abs(g[n] - F.g[n]) > (n === 'k' ? .01 : 1.5))) { if (Math.abs(g.k / F.g.k - 1) > .15) drop(); else sizes(g); } }
  window.SP3 = { drop, sync, on: () => on, live: () => !!F, kind: KIND, state: () => { const a = api(); return a ? a.state() : null; } };
  setInterval(sync, 250); document.addEventListener('visibilitychange', sync);
})();
