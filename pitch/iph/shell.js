/* Fast Pitch on iPhone (html.iph, nav/iph.js): the shell, at real pixels, outside #stage.
   Portrait: a top row (Back, the Vivint wordmark = Home then Dashboard, one page action) and a 5-item bottom bar
   (Home, Products, 3D Home, Pricing, Menu). Landscape: the same bar as a rail down the left edge with Back at its top.
   Product page tabs: a labelled chip row under the top row (portrait) or a labelled list beside the rail (landscape).
   Everything here drives the page's own controls (the hidden #bar, #drawer and #psheet items are clicked), so no logic is
   duplicated: places, deep links (#go=), fpHere / fpBack and the cross-app Back all keep working. */
(function () {
  if (!window.IPH) return;
  const H = document.documentElement, D = document, $ = (s, r = D) => r.querySelector(s), $$ = (s, r = D) => [...r.querySelectorAll(s)];
  const RM = () => !!(window.IPH_RM && IPH_RM());
  const L = () => H.classList.contains('iph-l');
  const PRODP = ['prod', 'ocp', 'dbcp', 'hub', 'therm'];
  const PRICEP = ['packages', 'pricing', 'protection', 'playback', 'monitoring', 'comparisons'];
  const page = () => { try { return cur; } catch (e) { return 'home'; } };
  const is3d = () => D.body.classList.contains('hd3') && page() === 'home';
  const sv = (d, vb) => `<svg viewBox="${vb || '0 0 24 24'}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
    home: sv('<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>'),
    prod: sv('<rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.8"/>'),
    d3: sv('<path d="M12 2.8 20 7.3v9.4L12 21.2 4 16.7V7.3z"/><path d="M4 7.3l8 4.5 8-4.5M12 11.8v9.4"/>'),
    price: sv('<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.4 1.4 0 0 1 0 2l-6.7 6.7a1.4 1.4 0 0 1-2 0z"/><circle cx="8" cy="8" r="1.6"/>'),
    menu: sv('<path d="M4 6.5h16M4 12h16M4 17.5h16"/>'),
    back: sv('<path d="M14.5 5 7.5 12l7 7"/>'),
    chev: sv('<path d="M9.5 5l7 7-7 7"/>'),
    soc: sv('<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r=".6" fill="currentColor"/>'),
    fb: sv('<path d="M4.5 5.5h15v10h-8l-4.5 3.5v-3.5H4.5z"/>'),
    lock: sv('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>')
  };
  const LOGO = '<img src="assets/logo.svg?v=95" alt="" draggable="false">';

  /* ---------- hidden originals (proxies click these) ---------- */
  const clickGo = g => { const b = $(`#drawer [data-go="${g}"]`); if (b) b.click(); else if (typeof go === 'function') go(g); };
  const goHome = () => { if (is3d()) { if (window.HOMEVIEW) HOMEVIEW('grid'); return; } if (page() !== 'home') { const l = $('#barlogo'); if (l) l.click(); } };
  const go3d = () => { if (page() !== 'home') { const l = $('#barlogo'); if (l) l.click(); } setTimeout(() => window.HOMEVIEW && HOMEVIEW('3d'), page() === 'home' ? 0 : 60); };
  const toDash = () => { try { const it = SHPNav.iphItems().find(x => x.key === 'dash'); if (it) it.run(); } catch (e) { location.href = '../index.html?pick'; } };

  /* ---------- top row (portrait) ---------- */
  const top = D.createElement('header'); top.className = 'iph-top fp-top';
  top.innerHTML = `<button type="button" class="fp-back iph-press" aria-label="Back">${IC.back}</button>
    <button type="button" class="fp-wm iph-press" aria-label="Fast Pitch home">${LOGO}</button><div class="fp-act"></div>`;
  D.body.appendChild(top);
  /* landscape: Back at the top of the rail, the wordmark at the content's top left */
  const rback = D.createElement('button'); rback.type = 'button'; rback.className = 'fp-rback iph-press'; rback.setAttribute('aria-label', 'Back'); rback.innerHTML = IC.back + '<span>Back</span>';
  D.body.appendChild(rback);
  const back = () => { closeSheet(); try { SHPNav.back(); } catch (e) { if (window.fpBack) fpBack(); } };
  top.querySelector('.fp-back').addEventListener('click', back); rback.addEventListener('click', back);
  const wmTap = () => { closeSheet(); if (page() === 'home' && !is3d()) toDash(); else goHome(); };
  top.querySelector('.fp-wm').addEventListener('click', wmTap);
  const lwm = D.createElement('button'); lwm.type = 'button'; lwm.className = 'fp-lwm iph-press'; lwm.setAttribute('aria-label', 'Fast Pitch home'); lwm.innerHTML = LOGO;
  lwm.addEventListener('click', wmTap); D.body.appendChild(lwm);

  /* ---------- the bar / rail ---------- */
  const bar = D.createElement('nav'); bar.className = 'iph-bar fp-bar'; bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', 'Fast Pitch');
  const SLOTS = [['home', 'Home', IC.home], ['prod', 'Products', IC.prod], ['d3', '3D Home', IC.d3], ['price', 'Pricing', IC.price], ['menu', 'Menu', IC.menu]];
  bar.innerHTML = SLOTS.map(([k, l, i]) => `<button type="button" role="tab" class="iph-press" data-k="${k}" aria-selected="false">${i}<span>${l}</span></button>`).join('');
  D.body.appendChild(bar);
  bar.addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (!b) return; const k = b.dataset.k;
    if (k === 'home') { closeSheet(); goHome(); }
    else if (k === 'd3') { closeSheet(); if (!is3d()) go3d(); }
    else if (k === 'prod') toggleSheet('prod', productsSheet);
    else if (k === 'price') toggleSheet('price', pricingSheet);
    else if (k === 'menu') toggleSheet('menu', menuSheet);
    sync(); });

  /* ---------- sheets ---------- */
  let sheetK = '', sheetApi = null;
  function closeSheet() { if (sheetApi) { const a = sheetApi; sheetApi = null; sheetK = ''; a.close(); } }
  function toggleSheet(k, build) { if (sheetK === k) { closeSheet(); return; } closeSheet(); const o = build(); sheetK = k;
    o.onClose = () => { if (sheetK === k) { sheetK = ''; sheetApi = null; } bgInert(false); sync(); };
    sheetApi = IPHSheet.open(o); bgInert(true); sync(); }
  window.fpIphSheet = { close: closeSheet, open: k => ({ prod: () => toggleSheet('prod', productsSheet), price: () => toggleSheet('price', pricingSheet), menu: () => toggleSheet('menu', menuSheet) }[k] || (() => {}))() };
  /* the page behind a sheet is out of reach for VoiceOver and the keyboard */
  function bgInert(on) { [$('#stage'), top, rback, lwm, tabs, $('.fp-native')].forEach(e => { if (!e) return; if (on) e.setAttribute('inert', ''); else e.removeAttribute('inert'); }); }
  const el = (tag, cls, html) => { const e = D.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* Products: the All Products list (#psheet items), a category chip row on top */
  const PCAT = { shp2: 'smart', app: 'smart', ocp: 'cams', ocspot: 'cams', dbcp: 'cams', icp: 'cams', lock: 'smart', garage: 'smart', therm: 'smart', plug: 'smart' };
  let pcat = 'all';
  function curKey() { const c = page(); try { return c === 'ocp' ? (OC.spot ? 'ocspot' : 'ocp') : c === 'hub' ? 'shp2' : c === 'prod' ? PR.id : c; } catch (e) { return c; } }
  function productsSheet() {
    const body = el('div', 'fp-ps');
    const chips = el('div', 'iph-chips fp-pchips', [['all', 'All'], ['sensors', 'Sensors'], ['smart', 'Smart Home'], ['cams', 'Cameras']]
      .map(([k, l]) => `<button type="button" class="iph-chip iph-press" role="tab" data-c="${k}" aria-selected="${k === pcat}">${l}</button>`).join(''));
    chips.setAttribute('role', 'tablist'); chips.setAttribute('aria-label', 'Category');
    const grid = el('div', 'fp-pgrid'), ck = curKey();
    $$('#psheet .pi[data-pk]').forEach(pi => { const k = pi.dataset.pk, im = pi.querySelector('img');
      const b = el('button', 'fp-pcard iph-press', `<span class="im"><img src="${esc(im ? im.getAttribute('src') : '')}" alt="" loading="lazy" decoding="async"></span><span class="nm">${esc(pi.textContent.trim())}</span>`);
      b.type = 'button'; b.dataset.pk = k; b.dataset.c = PCAT[k] || 'sensors'; if (k === ck) { b.classList.add('cur'); b.setAttribute('aria-current', 'page'); }
      b.addEventListener('click', () => { closeSheet(); setTimeout(() => pi.click(), RM() ? 0 : 120); }); grid.appendChild(b); });
    const filt = () => { $$('.fp-pcard', grid).forEach(b => { b.hidden = pcat !== 'all' && b.dataset.c !== pcat; }); $$('button', chips).forEach(b => b.setAttribute('aria-selected', String(b.dataset.c === pcat))); };
    chips.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; pcat = b.dataset.c; filt(); chipCentre(chips); });
    filt(); body.append(chips, grid); requestAnimationFrame(() => chipCentre(chips, true));
    return { title: 'Products', body, detent: 'medium' };
  }
  /* Pricing: the offer pages */
  function pageRows(keys, cls) { const box = el('div', cls); keys.forEach(g => { const o = $(`#drawer .m2-t[data-go="${g}"], #drawer .m2-s[data-go="${g}"]`); if (!o) return;
      const ic = o.querySelector('svg'), lb = o.querySelector('span'), b = el('button', 'fp-row iph-press', (ic ? ic.outerHTML : '') + `<span>${esc(lb ? lb.textContent : g)}</span>`);
      b.type = 'button'; b.dataset.go = g; if (g === page()) { b.classList.add('cur'); b.setAttribute('aria-current', 'page'); }
      b.addEventListener('click', () => { closeSheet(); setTimeout(() => o.click(), RM() ? 0 : 120); }); box.appendChild(b); }); return box; }
  function pricingSheet() { const body = el('div', 'fp-ms'); body.appendChild(pageRows(PRICEP, 'fp-grid2 fp-offer')); return { title: 'Pricing', body, detent: 'medium' }; }
  /* Menu: Go to (the iPad side bar, same order and icons), this app's Pages and More, then the footer rows */
  function menuSheet() {
    const body = el('div', 'fp-ms');
    body.appendChild(el('h3', 'fp-lb', 'Go to')); body.appendChild(goTo());
    body.appendChild(el('h3', 'fp-lb', 'Pages')); body.appendChild(pageRows($$('#drawer .m2-t[data-go]').map(b => b.dataset.go), 'fp-grid2'));
    body.appendChild(el('h3', 'fp-lb', 'More')); body.appendChild(pageRows($$('#drawer .m2-s[data-go]').map(b => b.dataset.go), 'fp-list'));
    const foot = el('div', 'fp-list fp-foot');
    const fr = (ic, l, fn) => { const b = el('button', 'fp-row iph-press', ic + `<span>${l}</span>`); b.type = 'button'; b.addEventListener('click', () => { closeSheet(); setTimeout(fn, RM() ? 0 : 200); }); foot.appendChild(b); };
    fr(IC.soc, 'Social media', () => { try { SHPNav.social('sell'); } catch (e) { const s = $('#drawer [data-shp-social]'); if (s) s.click(); } });
    fr(IC.fb, 'Feedback', () => { try { SHPNav.feedback(); } catch (e) { const f = $('#drawer [data-fb]'); if (f) f.click(); } });
    const dl = $('#dlBtn'); if (dl && getComputedStyle(dl).display !== 'none') fr(sv('<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>'), 'Save offline', () => dl.click());
    fr(IC.lock, 'Privacy Policy', () => { const p = $('#drawer [data-toast="Privacy Policy"]'); if (p) p.click(); });
    body.appendChild(el('h3', 'fp-lb', 'Smart Home Pros')); body.appendChild(foot);
    return { title: 'Menu', body, detent: 'large' };
  }
  /* Go to: 4 columns of 72px tiles; hold one and drag to reorder (apps, Contacts, Calendar), saved like the side bar's drag */
  function goTo() {
    const g = el('div', 'fp-goto'); let items = [];
    try { items = SHPNav.iphItems(); } catch (e) { items = []; }
    const MOV = ['pitch', 'recruit', 'pulse', 'conveyour', 'calls', 'cal'];
    items.forEach(it => {
      const short = { dash: 'Dashboard', pitch: 'Fast Pitch', recruit: 'Fast Recruit', pulse: 'Pulse', conveyour: 'Conveyour', calls: 'Contacts', cal: 'Calendar', ann: 'News', me: 'Settings' }[it.key] || it.label;
      const ic = it.key === 'me' && it.photo ? `<img src="${it.photo}" alt="">` : it.key === 'me' && it.initials ? `<b class="ini">${esc(it.initials)}</b>` : it.icon;
      const b = el('button', 'fp-gt iph-press' + (it.active ? ' on' : '') + (it.off ? ' off' : ''), `<span class="gi">${ic}${it.badge ? `<i class="bdg">${it.badge > 9 ? '9+' : it.badge}</i>` : ''}</span><span class="gl">${esc(short)}</span>`);
      b.type = 'button'; b.dataset.k = it.key; b.setAttribute('aria-label', it.label + (it.badge ? ', ' + it.badge + ' new' : '') + (it.ext ? ' (opens in Safari)' : ''));
      if (it.active) b.setAttribute('aria-current', 'page');
      if (MOV.includes(it.key)) b.dataset.mv = '1';
      b.addEventListener('click', e => { if (b.__drag) { e.preventDefault(); return; } closeSheet(); setTimeout(() => it.run(), RM() ? 0 : 160); });
      g.appendChild(b); });
    /* hold and drag */
    let d = null;
    g.addEventListener('pointerdown', e => { const b = e.target.closest('.fp-gt[data-mv]'); if (!b) return;
      const t = setTimeout(() => { d = { b, id: e.pointerId }; b.__drag = true; b.classList.add('lift'); try { b.setPointerCapture(e.pointerId); } catch (x) {} try { navigator.vibrate && navigator.vibrate(8); } catch (x) {} }, 420);
      const cancel = () => { clearTimeout(t); g.removeEventListener('pointerup', cancel); g.removeEventListener('pointercancel', cancel); };
      g.addEventListener('pointerup', cancel); g.addEventListener('pointercancel', cancel);
      b.__t = t; b.__x = e.clientX; b.__y = e.clientY; });
    g.addEventListener('pointermove', e => { const b = e.target.closest && e.target.closest('.fp-gt'); if (!d) { if (b && b.__t && Math.hypot(e.clientX - b.__x, e.clientY - b.__y) > 8) clearTimeout(b.__t); return; }
      const over = D.elementFromPoint(e.clientX, e.clientY), o = over && over.closest && over.closest('.fp-gt[data-mv]');
      if (o && o !== d.b && o.parentNode === g) { const all = [...g.children], a = all.indexOf(d.b), z = all.indexOf(o); if (a < z) o.after(d.b); else o.before(d.b); } });
    const drop = () => { if (!d) return; const b = d.b; d = null; b.classList.remove('lift'); setTimeout(() => { b.__drag = false; }, 50);
      try { SHPNav.iphReorder($$('.fp-gt[data-mv]', g).map(x => x.dataset.k)); } catch (e) {} };
    g.addEventListener('pointerup', drop); g.addEventListener('pointercancel', drop);
    return g;
  }

  /* ---------- product page tabs: labelled chips (portrait) / a labelled list (landscape) ---------- */
  const tabs = D.createElement('div'); tabs.className = 'iph-chips fp-tabs'; tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Sections');
  D.body.appendChild(tabs);
  const tabKey = b => { const d = b.dataset; return d.octab || d.prtab || d.dbtab || d.hbtab || d.thtab || (d.mon !== undefined ? 'mon' + d.mon : '') || (d.sign !== undefined ? 'sign' + d.sign : '') || (b.id === 'amtBtn' ? 'amt' : ''); };
  function tabLabel(b) { const s = b.querySelector('span'); if (s && s.textContent.trim()) return s.textContent.trim(); const k = tabKey(b); try { return (NLAB && NLAB[k]) || k; } catch (e) { return k; } }
  let tabSig = '';
  function buildTabs() {
    const r = $('#barRight'), home = page() === 'home';
    const items = r && !home ? [...r.children].filter(b => b.matches('.bbtn') && tabKey(b)) : [];
    const sig = items.map(b => tabKey(b) + (b.classList.contains('on') ? '*' : '')).join(',') + '|' + page() + (L() ? 'L' : 'P');
    if (sig === tabSig) return; const had = tabSig.split('|')[0].replace(/\*/g, ''), now = sig.split('|')[0].replace(/\*/g, ''); tabSig = sig;
    const show = items.length > 1;
    if (had !== now || !show) {
      tabs.innerHTML = show ? items.map(b => `<button type="button" role="tab" class="iph-chip iph-press" data-tk="${esc(tabKey(b))}" aria-selected="${b.classList.contains('on')}">${esc(tabLabel(b))}</button>`).join('') : '';
    } else $$('[data-tk]', tabs).forEach((c, i) => c.setAttribute('aria-selected', String(!!(items[i] && items[i].classList.contains('on')))));
    if (H.classList.contains('fp-hastabs') !== show) { H.classList.toggle('fp-hastabs', show); layout(); }
    H.dataset.fptab = (items.find(b => b.classList.contains('on')) && tabKey(items.find(b => b.classList.contains('on')))) || '';
    requestAnimationFrame(() => chipCentre(tabs));
  }
  tabs.addEventListener('click', e => { const c = e.target.closest('[data-tk]'); if (!c) return; const b = [...$$('#barRight .bbtn')].find(x => tabKey(x) === c.dataset.tk); if (b) b.click(); });
  /* the active chip glides to the middle; the edge fades show while more chips are off-screen */
  function chipCentre(row, now) {
    const on = row.querySelector('[aria-selected="true"]'), vert = L() && row === tabs;
    if (on) { if (vert) { const want = on.offsetTop + on.offsetHeight / 2 - row.clientHeight / 2; row.scrollTo({ top: Math.max(0, want), behavior: now || RM() ? 'auto' : 'smooth' }); }
      else { const want = on.offsetLeft + on.offsetWidth / 2 - row.clientWidth / 2; row.scrollTo({ left: Math.max(0, want), behavior: now || RM() ? 'auto' : 'smooth' }); } }
    setTimeout(() => fades(row), now || RM() ? 0 : 320);
  }
  function fades(row) { const vert = L() && row === tabs, p = vert ? row.scrollTop : row.scrollLeft, max = vert ? row.scrollHeight - row.clientHeight : row.scrollWidth - row.clientWidth;
    row.classList.toggle('fl', p > 2); row.classList.toggle('fr', p < max - 2); }
  tabs.addEventListener('scroll', () => fades(tabs), { passive: true });
  D.addEventListener('scroll', e => { const t = e.target; if (t && t.classList && t.classList.contains('iph-chips') && t !== tabs) fades(t); }, { capture: true, passive: true });

  /* ---------- the stage between the bars: insets fed to safeBox() (window.__iphX), then fit() ---------- */
  const probe = D.createElement('div'); probe.style.cssText = 'position:fixed;left:0;top:0;width:var(--rail-w);height:0;visibility:hidden;pointer-events:none;z-index:-1'; D.body.appendChild(probe);
  function layout() {
    const land = L(), hasTabs = H.classList.contains('fp-hastabs'), rw = probe.getBoundingClientRect().width || 64;
    const X = { t: land ? 40 : hasTabs ? 52 : 0, l: land ? Math.round(rw + (hasTabs ? 132 : 0)) : 0 };
    const o = window.__iphX || {}; if (o.t === X.t && o.l === X.l) return; window.__iphX = X;
    H.style.setProperty('--fp-tl', (land && hasTabs ? 132 : 0) + 'px');
    try { fit(); } catch (e) {} dispatchEvent(new Event('resize'));
  }
  window.__iphX = {};
  addEventListener('iph:layout', () => { tabSig = ''; buildTabs(); layout(); });   /* (layout() refits only when the room changed: no resize loop) */

  /* ---------- state: which slot is lit, Back, data-page ---------- */
  function sync() {
    const p = page(), d3 = is3d(), k = sheetK === 'prod' ? 'prod' : sheetK === 'price' ? 'price' : sheetK === 'menu' ? 'menu' : d3 ? 'd3' : p === 'home' ? 'home' : PRODP.includes(p) ? 'prod' : PRICEP.includes(p) ? 'price' : '';
    $$('button[data-k]', bar).forEach(b => { const on = b.dataset.k === k; if ((b.getAttribute('aria-selected') === 'true') !== on) b.setAttribute('aria-selected', String(on)); });
    if (H.dataset.page !== p) H.dataset.page = p;
    H.classList.toggle('fp-d3', d3);
    /* full-screen media (a 3D Home close-up, the video player, a proof card): the bar steps away */
    let full = !!$('#vlp.on, #m-video.on');
    if (d3) { try { const f = $('#tour3d iframe'), b = f && f.contentWindow && f.contentWindow.document.getElementById('back'); full = full || !!(b && !b.hidden); } catch (e) {} }
    if (H.classList.contains('fp-full') !== full) H.classList.toggle('fp-full', full);
    let can = false; try { can = SHPNav.canBack(); } catch (e) { try { can = !!(window.fpCanBack && fpCanBack()); } catch (x) {} }
    if (H.classList.contains('fp-noback') === can) H.classList.toggle('fp-noback', !can);
  }
  const _show = window.show;
  if (typeof _show === 'function') window.show = show = function (p) { const r = _show.apply(this, arguments); closeSheet(); sync(); tabSig = ''; buildTabs(); requestAnimationFrame(() => { sync(); buildTabs(); }); return r; };
  const rr = $('#barRight'); if (rr) new MutationObserver(() => requestAnimationFrame(buildTabs)).observe(rr, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  new MutationObserver(sync).observe(D.body, { attributes: true, attributeFilter: ['class'] });
  setInterval(() => { if (!D.hidden) sync(); }, 400);

  /* ---------- edge swipe from the left 20px: Back (portrait; the rail owns the left edge in landscape) ---------- */
  let es = null;
  D.addEventListener('touchstart', e => { if (L() || e.touches.length !== 1 || sheetApi) { es = null; return; } const t = e.touches[0]; es = t.clientX < 20 ? { x: t.clientX, y: t.clientY, t: Date.now() } : null; }, { passive: true, capture: true });
  D.addEventListener('touchend', e => { if (!es) return; const t = e.changedTouches[0], dx = t.clientX - es.x, dy = Math.abs(t.clientY - es.y); const ok = dx > 60 && dy < 50 && Date.now() - es.t < 700; es = null;
    if (ok && !H.classList.contains('fp-noback')) back(); }, { passive: true, capture: true });

  /* ---------- videos (section 5): no preloading, never on a TV, released once off screen ---------- */
  function vprep(v) { if (v.__iph) return; v.__iph = 1; v.preload = 'none'; v.setAttribute('preload', 'none'); v.setAttribute('playsinline', ''); v.playsInline = true; try { v.disableRemotePlayback = true; } catch (e) {} v.setAttribute('disableremoteplayback', ''); vio && vio.observe(v);
    v.addEventListener('play', () => { if (!v.getAttribute('src') && v.dataset.lsrc && v.__rls) { v.__rls = 0; v.src = v.dataset.lsrc; delete v.dataset.lsrc; v.play().catch(() => {}); } }); }
  const vio = window.IntersectionObserver ? new IntersectionObserver(es => es.forEach(en => { const v = en.target;
    clearTimeout(v.__rel);
    if (en.isIntersecting && !H.classList.contains('fp-nat')) { if (!v.getAttribute('src') && v.dataset.lsrc && v.closest('.page.on')) { v.src = v.dataset.lsrc; delete v.dataset.lsrc; if (v.loop && v.muted && v.__wasPlaying) v.play().catch(() => {}); } return; }
    v.__rel = setTimeout(() => vrel(v), en.isIntersecting ? 0 : 1500); }), { rootMargin: '0px' }) : null;
  /* off screen (or under a native page): pause, let go of the src (FPV v443's release, extended to every video) */
  function vrel(v) { if (!v.isConnected || !v.getAttribute('src')) return; v.__wasPlaying = !v.paused; v.__rls = 1; v.pause(); v.dataset.lsrc = v.getAttribute('src'); v.removeAttribute('src'); try { v.load(); } catch (e) {} }
  /* the budget (2 decoders at most): a paused clip that is not really showing (a faded slide, a closed card) lets go too, and past 2 the
     paused ones with a poster go first. A released clip that is asked to play takes its source back. */
  const shown = v => { const r = v.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false;
    for (let e = v; e && e !== D.body; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false; } return true; };
  function vbudget() { if (D.hidden) return; let live = $$('#stage video').filter(v => v.getAttribute('src') && v.__iph);
    live.forEach(v => { if (v.paused && !shown(v)) vrel(v); });
    live = live.filter(v => v.getAttribute('src')); if (live.length > 2) live.filter(v => v.paused && v.poster).slice(0, live.length - 2).forEach(vrel); }
  setInterval(vbudget, 1500);
  window.fpVidRelease = () => $$('#stage video').forEach(v => { clearTimeout(v.__rel); vrel(v); });
  window.fpVidRecheck = () => { if (!vio) return; $$('video').forEach(v => { if (v.__iph) { vio.unobserve(v); vio.observe(v); } }); };
  $$('video').forEach(vprep);
  new MutationObserver(rs => rs.forEach(r => r.addedNodes.forEach(n => { if (n.nodeType !== 1) return; if (n.tagName === 'VIDEO') vprep(n); else if (n.querySelectorAll) n.querySelectorAll('video').forEach(vprep); }))).observe(D.body, { childList: true, subtree: true });

  /* ---------- 3D Home: leaving it lets the WebGL go (one context at most); coming back builds it again ---------- */
  if (window.HOMEVIEW) { const hv = window.HOMEVIEW; window.HOMEVIEW = function (m) { const r = hv.apply(this, arguments); if (m !== '3d') setTimeout(tourDrop, 450); sync(); return r; }; }
  function tourDrop() { if (is3d()) return; const box = $('#tour3d'), f = box && box.querySelector('iframe'); if (!f) return;
    try { const w = f.contentWindow; if (w && w.__tourDispose) w.__tourDispose(); } catch (e) {}
    try { f.src = 'about:blank'; } catch (e) {} f.remove(); }
  const _show2 = window.show; window.show = show = function (p) { const was3 = D.body.classList.contains('hd3'); const r = _show2.apply(this, arguments);
    if (p !== 'home' && was3) setTimeout(tourDrop, 450);
    if (p === 'home' && D.body.classList.contains('hd3')) { const box = $('#tour3d'); if (box && !box.querySelector('iframe') && window.HOMEVIEW) HOMEVIEW('3d'); }
    return r; };

  /* pages whose upright layout needs the full 600px canvas (they overflow a narrower one): the rest run at about 0.8 scale (PPW 520) */
  ['pricing', 'playback', 'comparisons', 'compat', 'buyouts', 'psa', 'nrg', 'whatsnew', 'patents', 'packages', 'ocp', 'dbcp'].forEach(k => { const p = $('#p-' + k); if (p) p.dataset.ppw = '600'; });

  /* ---------- will-change: only while something animates (section 5.6) ---------- */
  sync(); buildTabs(); layout();
  setTimeout(() => { sync(); buildTabs(); }, 800);
  H.classList.add('fp-iph');
})();
