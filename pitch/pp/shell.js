/* iPhone portrait (html.pp) behaviour: shell group. Only act when document.documentElement.classList.contains("pp"). */
(function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const PP = () => document.documentElement.classList.contains('pp');
  const st = $('#stage'), bar = $('#bar'), rail = $('#barRight');
  if (!st || !bar || !rail) return;

  /* ---- footer geometry: lift the controls clear of the home indicator (stage px) ---- */
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none';
  document.body.appendChild(probe);
  let geo = '';
  function setGeo() {
    if (!PP()) { if (geo) { ['--ppB', '--ppFoot', '--ppHomeFoot'].forEach(k => st.style.removeProperty(k)); geo = ''; } return; }
    const sc = (st.getBoundingClientRect().width / st.offsetWidth) || 1, sab = probe.offsetHeight / sc;
    const B = Math.round(Math.max(8, 4 + sab * 0.42)), S = document.documentElement.classList.contains('shp-strip'), sig = B + (S ? 's' : '');   /* (S: the closed Duo's section menu stands in the strip at the right, so a page's foot is free) */   /* just clear of the home indicator (owner: no black bar below the tabs) */
    if (sig === geo) return; geo = sig;
    st.style.setProperty('--ppB', B + 'px'); st.style.setProperty('--ppFoot', (B + (S ? 12 : 84)) + 'px');   /* the 76px section pill + 8 */  st.style.setProperty('--ppHomeFoot', (B + 76) + 'px');   /* Home footer: one row now, on the Duo too (its categories lie along the bottom, Ethan 2027-01-01) */
    tourInset();
  }

  /* ---- Home: All Products grid re-cut for an upright screen ----
     Outdoor Camera | Spotlight, then Doorbell, Indoor, Smart Hub, then the smart home devices, then the sensors and security devices.
     Ethan 2026-12-29: "a lot of them are too skinny". And (same day): the cameras and the Smart Hub take the most room, smart home devices less, sensors and
     security devices the least: 2, 3, 3, 3, 4, 5 in a row. Each choice of rows is laid out and the one whose tiles have the best shape wins (the closed Duo
     gets its six devices in one row) */
  function ppGrid(Wd, Ht) {
    /* built from rows, so a tile of a page switched off on Admin > Permissions (tileOff, index.html) just isn't in its row: the row's
       other tiles share it, and an empty row goes */
    const off = window.tileOff || (() => false), G = 12, X0 = 16, Y0 = 84,   /* Y0: below the top corner (--ppNavT) */ Y1 = Ht - 10, w = Wd - 2 * X0;
    const sm = ['keypad', 'app', 'lock', 'garage', 'therm', 'plug', 'motion', 'glass', 'window', 'water', 'smokeco', 'fire', 'pendant', 'fob', 'chime'].filter(k => !off(k));
    const DEV = ['keypad', 'app', 'lock', 'garage', 'therm', 'plug'], cut = n => {   /* rows of [[key, columns it spans], ...] with the row's share of the height */
      const R = [[[['ocp', 1], ['ocspot', 1]], n > 3 ? 1.5 : 1.62], [[['dbcp', 1], ['icp', 1], ['shp2', n > 3 ? 2 : 1]], n > 3 ? 1.4 : 1.58]].map(([r, f]) => [r.filter(t => !off(t[0])), f]).filter(r => r[0].length);
      const dv = sm.filter(k => DEV.includes(k)), se = sm.filter(k => !DEV.includes(k)), d = n > 3 ? 6 : 3, f4 = se.length > 5 ? Math.floor(se.length / 2) : se.length;
      for (let i = 0; i < dv.length; i += d) R.push([dv.slice(i, i + d).map(k => [k, 1]), n > 3 ? 1 : 1.02]);
      [se.slice(0, f4), se.slice(f4)].forEach((r, i) => { if (r.length) R.push([r.map(k => [k, 1]), n > 3 ? .94 : i ? .92 : .98]); });
      const u = (Y1 - Y0 - (R.length - 1) * G) / R.reduce((a, r) => a + r[1], 0), P = {}; let y = Y0, worst = 0;
      R.forEach(([r, f]) => { const c = r.reduce((a, t) => a + t[1], 0), cw = (w - (c - 1) * G) / c, h = u * f; let x = X0;
        r.forEach(([k, s]) => { const wd = s * cw + (s - 1) * G; P[k] = [x, y, wd, h]; x += wd + G; if (DEV.includes(k)) worst = Math.max(worst, Math.abs(Math.log(wd / h / 1.15))); }); y += h + G; });
      return [worst + ((P.app || P.lock || [0, 0, 999])[2] < 128 ? .15 : 0), P, n]; };   /* (under about 100 px on the glass the longer names take two lines) */
    const best = [3, 5].map(cut).sort((a, b) => a[0] - b[0])[0]; ppGrid.n = best[2]; return best[1];
  }
  function ppHome() {
    if (!PP()) return;
    const pane = $('#homeAll'), Ht = (pane && pane.offsetHeight) || (window.SH - 160);
    const P = ppGrid(600, Ht);
    st.style.setProperty('--ppTL', ((ppGrid.n > 3 ? 11.5 : 12) / (parseFloat(st.style.getPropertyValue('--sc')) || .65)).toFixed(1) + 'px');   /* the tiles' names: about 12 px on the glass at every size */
    st.style.setProperty('--ppNB', (ppGrid.n > 3 ? 8 : 12) + 'px'); st.style.setProperty('--ppTX', ppGrid.n > 3 ? '1' : '.93'); st.style.setProperty('--ppLS', ppGrid.n > 3 ? '-.35px' : '-.1px');
    $$('#allTiles .ht[data-k]').forEach(el => { const r = P[el.dataset.k]; if (!r) return; const [x, y, w, h] = r;
      Object.assign(el.style, { left: x.toFixed(1) + 'px', top: y.toFixed(1) + 'px', width: w.toFixed(1) + 'px', height: h.toFixed(1) + 'px' }); const se = !/^(oc|dbcp|icp|shp2|keypad|app|lock|garage|therm|plug)/.test(el.dataset.k); if (se) el.style.setProperty('--ppTL', (11.1 / (parseFloat(st.style.getPropertyValue('--sc')) || .65)).toFixed(1) + 'px'); else el.style.removeProperty('--ppTL'); });   /* (sensors: the smallest names) */
    ppNames();
  }
  /* the pictures' box: from the tile's top to its name. Tiles of one kind share one box, so a row's pictures line up */
  function ppNames() {
    if (!PP()) return;
    const T = $$('#allTiles .ht[data-k]').filter(t => t.dataset.k !== 'shp2'), kind = t => /^oc/.test(t.dataset.k) ? 0 : /^(dbcp|icp)$/.test(t.dataset.k) ? 1 : /^(keypad|app|lock|garage|therm|plug)$/.test(t.dataset.k) ? 2 : /^(motion|glass|window|water)$/.test(t.dataset.k) ? 3 : 4, nb = parseFloat(st.style.getPropertyValue('--ppNB')) || 12;
    [0, 1, 2, 3, 4].map(i => T.filter(t => kind(t) === i)).forEach(g => { if (!g.length) return;
      const lb = Math.max(...g.map(t => { const c = [...t.querySelectorAll(':scope>.cl')].find(e => e.offsetHeight); return c ? c.offsetHeight : 0; })); if (!lb) return;
      g.forEach(t => { const room = t.offsetHeight - lb - 1.8 * nb - 4; t.style.setProperty('--ppIH', room + 'px'); t.style.setProperty('--ppIT', (nb + room / 2) + 'px'); }); });
  }
  if (document.fonts) document.fonts.ready.then(() => setTimeout(ppNames, 60)); addEventListener('load', () => setTimeout(ppNames, 60));   /* again with the real font: a name may take a second line */
  const _hl = window.homeLayout;
  if (_hl) window.homeLayout = function () { _hl.apply(this, arguments); setGeo(); ppHome(); };

  /* ---- Home button: every page but Home gets the Vivint house mark beside the burger (data-home = the logo's own action) ---- */
  if (!$('#ppHome')) {
    const burger = $('#burger');
    const hb = document.createElement('button');
    hb.id = 'ppHome'; hb.type = 'button'; hb.dataset.home = '1'; hb.setAttribute('aria-label', 'Home');
    hb.innerHTML = '<svg viewBox="1296 38 350 350" fill="currentColor" aria-hidden="true"><circle cx="1343.07" cy="342.6" r="39.6"/>' +
      '<path d="M1462.07 45l-155.72 141.25v52.92c57.67-20.1 120.93 9.9 141.22 67 4.19 11.7 6.32 24.03 6.32 36.43 0 12.74-2.26 24.93-6.32 36.34h134.03c20.02 0 36.25-16.04 36.25-35.84v-156.85L1462.07 45z"/></svg><span>Home</span>';
    (burger && burger.parentNode === bar) ? burger.after(hb) : bar.prepend(hb);
    /* instant press feedback (the tap itself is handled by the page's own [data-home] delegation) */
    hb.addEventListener('pointerdown', () => { hb.classList.add('pressed'); setTimeout(() => hb.classList.remove('pressed'), 180); }, { passive: true });
  }

  /* ---- top corner shade: content scrolling under the burger + logo (top left) never fights them ---- */
  if (!$('#ppTopShade')) { const sh = document.createElement('div'); sh.id = 'ppTopShade'; sh.setAttribute('aria-hidden', 'true'); st.appendChild(sh); }
  /* once a page's content scrolls under the corner, the band turns into a frosted backdrop (.up, written only when it changes);
     it clears at the top of the scroller and whenever the page changes. Free-scrolling pages only (Awards, Videos, What's New..):
     the snapped product pages lay their own headings into the corner band, so they keep the light fade. */
  const shade = $('#ppTopShade'); let sq = 0, se = null;
  const setSh = on => { if (shade && shade.classList.contains('up') !== on) shade.classList.toggle('up', on); };
  st.addEventListener('scroll', e => { const t = e.target; if (!t || t.nodeType !== 1 || t.clientHeight < 200) return;
    if (t.__ppSnap === undefined) t.__ppSnap = (getComputedStyle(t).scrollSnapType || 'none') !== 'none'; se = t.__ppSnap ? null : t;
    if (!sq) sq = requestAnimationFrame(() => { sq = 0; setSh(PP() && !!se && se.scrollTop > 8 && !!se.closest('.page.on')); }); }, { capture: true, passive: true });
  const _show = window.show; if (typeof _show === 'function') window.show = function () { setSh(false); return _show.apply(this, arguments); };

  /* ---- section nav: along the footer instead of a side rail ---- */
  let busy = false;
  function navMode() {
    if (busy) return; busy = true;
    try {
      const pp = PP(), home = bar.classList.contains('home'), items = [...rail.children].filter(e => e.matches('.bbtn') && e.id !== 'amtBtn');
      const flat = pp && !home && rail.classList.contains('pnav') && !bar.classList.contains('hx-ctr') && items.length > 0;
      if (rail.classList.contains('pph') !== flat) rail.classList.toggle('pph', flat);
      /* up to 5 named tabs; more = icon + name tabs packed close that scroll sideways, the edge one cut in half */
      const ico = flat && items.length > 5;
      if (rail.classList.contains('ico') !== ico) rail.classList.toggle('ico', ico);
      if (bar.classList.contains('ppnav') !== flat) bar.classList.toggle('ppnav', flat);
      if (bar.classList.contains('ppnologo')) bar.classList.remove('ppnologo');
    } finally { busy = false; }
    railView();
  }

  /* scrolling nav: keep the current tab in view (smoothly, only when it changes) and fade the edge(s) where tabs hide.
     Only inline style / scrollLeft are written here (no class or attribute the observers watch). */
  let lastOn = null;
  function railFade() {
    const sc = rail.classList.contains('pph') && rail.classList.contains('ico'), max = rail.scrollWidth - rail.clientWidth;
    const l = sc && rail.scrollLeft > 2 ? '1' : '0', r = sc && rail.scrollLeft < max - 2 ? '1' : '0';
    if (rail.style.getPropertyValue('--ppOL') !== l) rail.style.setProperty('--ppOL', l);
    if (rail.style.getPropertyValue('--ppOR') !== r) rail.style.setProperty('--ppOR', r);
  }
  /* scrolling nav: the same side padding on every tab. When every tab fits, they all show and share the room evenly; otherwise the
     padding is chosen so that (scrolled to the start) the pill's right end cuts a tab in half.
     It is worked out from the names' own widths, never from the tabs' (Ethan 2026-12-28, Compatibility: a short name's tab sits at the
     minimum width, so taking the padding off its width gave another answer on every pass, and the tabs jumped on every scroll). */
  /* One rhythm on every page: PADS[0] on each side of a name (about 14 px between two names). A page scrolls rather than sit tighter,
     except when a slightly smaller step lets every tab show (Compatibility's nine short names). TMIN only holds a very short name (Hue). */
  const PADS = [10, 8], TMIN = 52;
  function railPad() {
    const sc = rail.classList.contains('pph') && rail.classList.contains('ico');
    if (!sc) { ['--ppBP', '--ppBM'].forEach(k => { if (rail.style.getPropertyValue(k)) rail.style.removeProperty(k); }); return; }
    const its = [...rail.children].filter(e => e.matches('.bbtn') && e.offsetWidth); if (its.length < 2) return;
    const gap = parseFloat(getComputedStyle(rail).columnGap) || 0, n = its.length;
    const w = its.map(b => { const s = b.querySelector('span'), i = b.querySelector('.ic'); return Math.max(s ? s.offsetWidth : 0, i ? 28 : 0) + .5; });   /* (offsetWidth is rounded) */
    const tab = (k, p) => Math.max(w[k] + 2 * p, TMIN);
    const solve = (len, W, lo) => { if (len(lo) > W) return 0; let a = lo, b = 60; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (len(m) > W) b = m; else a = m; } return Math.floor(a * 10) / 10; };
    let p = 0; for (const lo of PADS) if ((p = solve(q => its.reduce((t, _, k) => t + tab(k, q), (n - 1) * gap), rail.clientWidth - 10, lo))) break;
    if (!p) { p = 11; const W = rail.clientWidth - 14;   /* (cut a little inside the round end, where the tab still reads) */
      for (let k = 1; k < n; k++) { const q = solve(x => { let t = k * gap + tab(k, x) / 2; for (let i = 0; i < k; i++) t += tab(i, x); return t; }, W, PADS[0]); if (!q) break; if (q <= 16) p = q; } }
    for (const [k, v] of [['--ppBP', p.toFixed(1) + 'px'], ['--ppBM', TMIN + 'px']]) if (rail.style.getPropertyValue(k) !== v) rail.style.setProperty(k, v);
  }
  function railView(force) {
    railPad(); const sc = rail.classList.contains('pph') && rail.classList.contains('ico');
    if (!sc) { if (rail.scrollLeft && !rail.classList.contains('fpsc')) rail.scrollLeft = 0; lastOn = null; railFade(); return; }   /* (.fpsc: the iPhone-on-its-side row scrolls too, pnFade in index.html) */
    const on = rail.querySelector('.bbtn.on');
    if (on && (on !== lastOn || force)) {
      const first = lastOn === null; lastOn = on;
      const want = Math.max(0, Math.min(rail.scrollWidth - rail.clientWidth, on.offsetLeft + on.offsetWidth / 2 - rail.clientWidth / 2));
      if (Math.abs(rail.scrollLeft - want) > 1) {
        const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        rail.scrollTo({ left: want, behavior: first || rm ? 'auto' : 'smooth' });
      }
    }
    railFade();
  }
  rail.addEventListener('scroll', railFade, { passive: true });
  new MutationObserver(() => railView()).observe(rail, { subtree: true, attributes: true, attributeFilter: ['class'] });
  new MutationObserver(navMode).observe(rail, { childList: true, attributes: true, attributeFilter: ['class'] });
  new MutationObserver(navMode).observe(bar, { attributes: true, attributeFilter: ['class'] });

  /* drag along the footer nav to fly through the sections (taps still tap); a scrolling nav scrolls instead */
  let drag = null;
  const itemAt = x => { const its = [...rail.querySelectorAll('.bbtn')]; let best = null, bd = 1e9;
    its.forEach(b => { const r = b.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - x); if (d < bd) { bd = d; best = b; } }); return best; };
  rail.addEventListener('touchstart', e => { if (!rail.classList.contains('pph') || rail.classList.contains('ico') || e.touches.length !== 1) return; drag = { x0: e.touches[0].clientX, on: false, last: null }; }, { passive: true });
  rail.addEventListener('touchmove', e => { if (!drag) return; const x = e.touches[0].clientX;
    if (!drag.on && Math.abs(x - drag.x0) > 8) drag.on = true;
    if (!drag.on) return; e.preventDefault();
    const b = itemAt(x); if (b && b !== drag.last) { drag.last = b; rail.querySelectorAll('.bbtn.near').forEach(n => n.classList.remove('near')); b.classList.add('near'); b.click(); } }, { passive: false });
  const endDrag = () => { if (!drag) return; const was = drag.on; drag = null; rail.querySelectorAll('.bbtn.near').forEach(n => n.classList.remove('near'));
    if (was) { const kill = e => { e.stopPropagation(); e.preventDefault(); }; window.addEventListener('click', kill, true); setTimeout(() => window.removeEventListener('click', kill, true), 350); } };
  rail.addEventListener('touchend', endDrag); rail.addEventListener('touchcancel', endDrag);

  /* ---- 3D Home: the tour keeps its own controls clear of our (taller) footer ---- */
  function tourInset() {
    const f = $('#tour3d iframe'); if (!f) return;
    try { const d = f.contentDocument && f.contentDocument.documentElement; if (!d) return;
      if (PP()) d.style.setProperty('--fb', (parseFloat(getComputedStyle(st).getPropertyValue('--ppHomeFoot')) || 160) + 'px');
      else d.style.setProperty('--fb', '76px');
      /* --ft: the tour's top controls (Back, Done) start below our top corner (burger + logo, --ppNavT) on an upright iPhone */
      const ft = PP() ? ((parseFloat(getComputedStyle(st).getPropertyValue('--ppNavT')) || 84) + 6) + 'px' : '';
      if (d.style.getPropertyValue('--ft') !== ft) { if (ft) d.style.setProperty('--ft', ft); else d.style.removeProperty('--ft'); } } catch (e) {}
  }
  const t3 = $('#tour3d');
  if (t3) new MutationObserver(() => { const f = $('#tour3d iframe'); if (f && !f.__pp) { f.__pp = 1; f.addEventListener('load', tourInset); } tourInset(); }).observe(t3, { childList: true });

  /* big tiles whose names are baked into the artwork (too small upright): the baked line is clipped off in CSS and a live label added */
  /* where the baked name sits in each artwork: cut below (fraction of the picture's height) or above */
  const BAKED = { 'tiles/ocp.webp': ['b', .855], 'tiles/ocspot.webp': ['b', .905], 'tiles/shp2_cam.webp': ['b', .905], 'tiles/keypad.webp': ['t', .09], 'tiles/app.webp': ['t', .09] };
  const BIGN = { ocp: 'Outdoor Camera Pro 3', ocspot: 'Outdoor Camera Pro 3 with Spotlight', keypad: 'Keypad', app: 'Vivint App', shp2: 'Smart Hub Pro 2' };
  const bakedOf = im => { const s = im.getAttribute('src') || ''; for (const k in BAKED) if (s.indexOf(k) >= 0) return BAKED[k]; return null; };
  /* clip the baked line off the picture as drawn (object-fit:contain leaves bands, so work in element px) */
  function clipBaked(im) {
    const b = bakedOf(im); if (!b) return;
    let want = '';
    if (PP() && im.naturalWidth && im.clientWidth) {
      const W = im.clientWidth, H = im.clientHeight, k = Math.min(W / im.naturalWidth, H / im.naturalHeight), h = im.naturalHeight * k, top = (H - h) / 2;
      want = b[0] === 'b' ? `inset(0 0 ${Math.max(0, H - (top + h * b[1])).toFixed(1)}px 0)` : `inset(${(top + h * b[1]).toFixed(1)}px 0 0 0)`;
    }
    if (im.style.clipPath !== want) im.style.clipPath = want;
  }
  const ro = new ResizeObserver(es => es.forEach(e => clipBaked(e.target)));
  function bigLabels() {
    $$('#allTiles .ht[data-k], .hcat .ht[data-k]').forEach(t => { const im = t.querySelector(':scope>img'); if (!im) return; const b = bakedOf(im); if (!b) return;
      if (!im.__ppc) { im.__ppc = 1; ro.observe(im); im.addEventListener('load', () => clipBaked(im)); }
      clipBaked(im);
      if (t.querySelector(':scope>.ppcl')) return;
      const d = document.createElement('div'); d.className = 'cl ppcl' + (b[0] === 't' ? ' top' : ''); d.textContent = BIGN[t.dataset.k] || ''; t.appendChild(d); });
  }

  /* Keypad and Vivint App: their landscape tiles run off the bottom edge (cut off in a small upright tile).
     Add the whole product (the same kind of cut-out the other tiles use) + a live name; CSS shows them only in pp */
  function wholeTiles() {
    $$('#allTiles .ht[data-k], .hcat .ht[data-k]').forEach(t => {
      const k = t.dataset.k;
      if (!WHOLE[k] || t.querySelector(':scope>.ppalt, :scope>.hcp')) return;   /* category tiles already show the whole product (.hcp) */
      t.insertAdjacentHTML('beforeend', '<img class="cp ppalt pp-' + k + '" src="assets/cat/' + k + '.webp?v=176" alt="" draggable="false"><div class="cl ppalt">' + BIGN[k] + '</div>');
    });
    /* short names on the small All-grid tiles (pp only, via CSS attr()) */
    $$('#allTiles .ht[data-k] > .cl:not(.ppalt)').forEach(c => { const n = SHORT[c.parentNode.dataset.k]; if (n && c.dataset.pps !== n) c.dataset.pps = n; });
  }
  /* tiles shown as the whole cut-out product in pp (their landscape artwork bleeds off an edge, or carries a baked name) */
  const WHOLE = { keypad: 1, app: 1, ocp: 1, ocspot: 1 };
  const SHORT = { therm: 'Thermostat', glass: 'Glass Break', window: 'Door/Window' };

  function all() { setGeo(); ppHome(); navMode(); tourInset(); bigLabels(); wholeTiles(); ppNames(); }
  addEventListener('resize', () => { all(); setTimeout(all, 320); });
  addEventListener('orientationchange', () => setTimeout(all, 350));
  new MutationObserver(() => { navMode(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  all(); setTimeout(all, 400); setTimeout(all, 1200);
})();
