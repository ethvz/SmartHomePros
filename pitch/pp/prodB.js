/* iPhone portrait (html.pp) behaviour: prodB group. Only act when document.documentElement.classList.contains("pp"). */
(() => {
  const D = document, Q = s => D.querySelector(s);
  const isPP = () => D.documentElement.classList.contains('pp');
  const avail = () => { const st = Q('#stage'), f = st ? parseFloat(getComputedStyle(st).getPropertyValue('--ppFoot')) : NaN; return (window.SH || 1230) - (isFinite(f) ? f : 76); };          /* stage px between the top safe edge and the footer */


  /* ---------- OCP / DBCP Highlights: media band between the title and the 2-column list ---------- */
  function featLayout() {
    [['#ocScroll', '#ocmPhone', '#ocmList', 920, 454], ['#dbScroll', '#dbmPhone', '#dbmList', 372, 748]].forEach(([bq, pq, lq, pw, phh0]) => {
      const box = Q(bq), ph = Q(pq), L = Q(lq); if (!box || !ph || !L) return;
      const sec = L.closest('.otab'), H = window.SH || 1230, st = Q('#stage'), pf = parseFloat(getComputedStyle(st).getPropertyValue('--ppFoot')) || 76;
      const bh = H >= 1200 ? 66 : 60, listH = (L.offsetHeight || Math.ceil(L.children.length / 3) * 96) + (parseFloat(getComputedStyle(L).marginBottom) || 0);   /* the tiles set their own height */
      const head = H < 1100 ? 242 : 260;   /* the headline now starts below the top corner band (74 px lower) */
      /* 24/7 tab: the storage caption gets its own strip under the subtitle, and the media band starts below it */
      const cap = sec.querySelector('.dbm-cap'), hd = sec.querySelector('.dbm-h'); let mt = head, capT = 0;
      if (cap && hd && cap.classList.contains('on')) { capT = hd.offsetTop + hd.offsetHeight + 14; mt = Math.max(head, capT + cap.offsetHeight + 18); }
      const mh = Math.max(170, H - pf - 14 - listH - 18 - mt);   /* short phones: a smaller picture rather than one over the tiles */
      let phs, phh;
      if (pw === 920) { const port = ph.classList.contains('port'); phs = port ? mh / 732 : Math.min(560 / 920, (mh - 6) / 454);   /* short phones: the phone shrinks to stay under the caption */ phh = port ? mh : 454 * phs; }
      else { phs = Math.min(mh / 748, 330 / 372); phh = 748 * phs; }
      const v = { '--capT': capT + 'px', '--lbh': bh + 'px', '--mt': mt + 'px', '--mh': mh + 'px', '--phs': phs.toFixed(4), '--phh': phh.toFixed(1) + 'px' };
      if (pw === 372) { const pl = 16; v['--cl'] = (pl + 372 * phs + 6).toFixed(1) + 'px';
        if (ph.style.getPropertyValue('left') !== pl + 'px') ph.style.setProperty('left', pl + 'px', 'important');
        const c = Q('#dbmCap'); if (c && c.style.getPropertyValue('transform') !== 'none') c.style.setProperty('transform', 'none', 'important'); }
      Object.entries(v).forEach(([k, x]) => sec.style.setProperty(k, x));
    });
  }
  /* the page's own balance() re-places these with inline !important styles: put ours back whenever it does */
  function featWatch() {
    ['#dbmPhone', '#dbmCap', '#ocmPhone', '#ocmCap'].forEach(q => { const el = Q(q); if (!el || el.__ppw) return; el.__ppw = 1;
      new MutationObserver(() => { if (isPP()) featLayout(); }).observe(el, { attributes: true, attributeFilter: ['style', 'class'] }); });
  }
  function featClear() {
    D.querySelectorAll('#ocScroll>.dbm,#dbScroll>.dbm').forEach(s => ['--capT', '--lbh', '--mt', '--mh', '--phs', '--phh', '--cl'].forEach(k => s.style.removeProperty(k)));
    const ph = Q('#dbmPhone'); if (ph && ph.style.getPropertyValue('left') === '16px') ph.style.removeProperty('left');
  }


  /* ---------- Specs strips: panes are 600 wide here, so the strip steps by its pane width (.wide) and drags 1:1 with the finger ---------- */
  function stripMode() {
    D.querySelectorAll('#ocScroll>[data-t=specs] .strip,#dbScroll>[data-t=specs] .strip').forEach(st => {
      const on = isPP(); if (st.classList.contains('wide') === on && st.__ppw === on) return;
      st.classList.toggle('wide', on); st.__ppw = on;
      /* keep the pane the pill shows */ const sec = st.closest('[data-t]'), pill = sec && sec.querySelector('.spill'), i = pill && pill.querySelectorAll('button')[1] && pill.querySelectorAll('button')[1].classList.contains('on') ? 1 : 0;
      st.style.transition = 'none'; st.style.transform = `translate3d(${-(on ? 600 : 1376) * i}px,0,0)`;
    });
  }
  function stripDrag(box) {
    if (!box || box.__ppd) return; box.__ppd = 1; let d = null;
    box.addEventListener('pointerdown', e => { if (!isPP()) return; const sec = e.target.closest('[data-t]'), st = sec && sec.querySelector(':scope>.strip'); if (!st) { d = null; return; }
      const m = new DOMMatrix(getComputedStyle(st).transform); d = { sec, st, x: e.clientX, y: e.clientY, p0: -m.m41 / 600, k: sec.getBoundingClientRect().width / 600, ax: null }; }, { passive: true });
    /* runs after the page's own handler (registered earlier on the same box) and re-places the strip at finger speed */
    box.addEventListener('pointermove', e => { if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.ax) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; d.ax = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; }
      if (d.ax !== 'x') return; let p = d.p0 - dx / d.k / 600; if (p < 0) p *= .3; if (p > 1) p = 1 + (p - 1) * .3;
      d.st.style.transition = 'none'; d.st.style.transform = `translate3d(${-600 * p}px,0,0)`; }, { passive: true });
    const end = () => { d = null; }; box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  }


  /* ---------- History: if the grid is taller than the screen (small phones), scale it to fit ---------- */
  function histFit() { ['#ocHist', '#dbHist', '#icHist'].forEach(histFit1); }
  function histFit1(sel) {
    const hx = Q(sel); if (!hx) return;
    if (!isPP()) { hx.style.removeProperty('transform'); return; }
    if (sel === '#ocHist') return;   /* (its section grows with the table and scrolls: sz/sec.css) */
    hx.style.transform = ''; const H = avail() - 10;
    /* Features and Footage are two panes side by side (.hxs): each pane shrinks on its own under a headline and switch that never move
       or change size (the whole box used to shrink by a different amount for each, so tapping the switch resized the switch itself).
       The Outdoor Camera's table ends short of the round map button at its right */
    const pn = hx.querySelectorAll('.hxs > .hxp');
    if (pn.length) { const y0 = hx.querySelector('.hxs').offsetTop;
      pn.forEach(p => { const ky = [H, y0, p.offsetWidth, document.fonts ? document.fonts.status : ''].join(); if (p.__fk === ky && Math.abs(p.offsetHeight - p.__fh) < 2) return; p.__fk = ky;   /* (only when something changed: a new layout under way stops a jump to the section) */
        p.style.transform = ''; const r = p.getBoundingClientRect(), z = r.width / (p.offsetWidth || 1); if (!(z > 0)) return;
        let h = p.offsetHeight; const fn = p.querySelector('.fnote'); if (fn && fn.offsetParent) h = Math.max(h, (fn.getBoundingClientRect().bottom - r.top) / z);   /* (the footage notes hang below their grid) */
        let k = (H - y0) / (h + 8); const tb = sel === '#ocHist' && p.querySelector('.hgrid'); if (tb) { tb.style.transition = 'none'; tb.style.width = ''; h = p.offsetHeight; k = (H - y0) / (h + 8); }
        p.__fh = h; if (!(k > 0 && k < 1)) return;
        if (tb) for (let n = 0; n < 4; n++) { tb.style.width = Math.round((p.offsetWidth - 62) / k) + 'px'; k = Math.min(1, (H - y0) / (p.offsetHeight + 8)); }   /* laid out wider as it shrinks, so it still fills the row up to the button */
        p.style.transformOrigin = (tb ? '0' : '50%') + ' 0'; p.style.transform = `scale(${k.toFixed(4)})`; p.__fh = p.offsetHeight; });
      return; }
    const last = hx.lastElementChild, h = last ? last.offsetTop + last.offsetHeight + 8 : 0;
    if (h > H && h > 0) { const k = H / h; hx.style.transformOrigin = '50% 0'; hx.style.transform = `scale(${k.toFixed(4)})`; }
  }
  function histWatch() { ['#ocHist', '#dbHist', '#icHist'].forEach(sel => { const hx = Q(sel); if (!hx || hx.__ppw) return; hx.__ppw = 1; new MutationObserver(() => requestAnimationFrame(histFit)).observe(hx, { childList: true });
      /* a picture or font that arrives late makes a table taller: fit it again, or its last line ends up under the tab bar */
      if (window.ResizeObserver) { const ro = new ResizeObserver(() => requestAnimationFrame(histFit)), look = () => hx.querySelectorAll('.hxs > .hxp').forEach(p => { if (!p.__ro) { p.__ro = 1; ro.observe(p); } }); look(); new MutationObserver(look).observe(hx, { childList: true, subtree: true }); } }); }


  /* ---------- OCP vs Arlo: a second, synced copy of the split clip so each half gets its own full-width row ---------- */
  function arloTwin() {
    const v = Q('#ocArloVid'); if (!v) return; let t = Q('#ocArloVid2');
    if (!isPP()) { if (t) t.pause(); return; }
    if (!t) { t = v.cloneNode(false); t.id = 'ocArloVid2'; t.removeAttribute('style'); t.muted = true; t.classList.add('rdy'); v.after(t);
      const sync = () => { if (!isPP()) return; if (Math.abs(t.currentTime - v.currentTime) > .12) { try { t.currentTime = v.currentTime; } catch (e) {} }
        if (v.paused !== t.paused) v.paused ? t.pause() : t.play().catch(() => {}); };
      ['play', 'pause', 'seeked', 'timeupdate'].forEach(ev => v.addEventListener(ev, sync)); }
    if (v.currentSrc && t.src !== v.currentSrc) t.src = v.currentSrc;
  }

  /* ---------- focal points: every hero gallery photo (and the DBCP hero video) is cropped so the product sits in the
     horizontal centre of the upright screen. FOC = the product x centre as a fraction of each source picture (for close-ups wider
     than the screen, the camera head, so the face is whole and the mount runs off the edge) ---------- */
  const FOC = { ocp: [.59, .75, .33, .70, .29, .66, .335], dbcp: [.585, .67, .60, .69, .60, .41, .71] };
  function focusOne(el, f, nw, nh, fh) {
    if (!isPP()) { if (el.style.objectPosition) el.style.removeProperty('object-position'); return; }
    const Fw = 600, Fh = fh || window.SH || 1230; if (!nw || !nh || f == null) return;
    const k = Math.max(Fw / nw, Fh / nh), Wi = nw * k; if (Wi - Fw < 1) return;
    const v = (Math.max(0, Math.min(1, (f * Wi - Fw / 2) / (Wi - Fw))) * 100).toFixed(1) + '% 50%';
    if (el.style.objectPosition !== v) el.style.objectPosition = v;
  }
  function galFocus() {
    [['#ocScroll', 'ocp'], ['#dbScroll', 'dbcp']].forEach(([q, k]) => { const box = Q(q); if (!box) return;
      box.querySelectorAll('.hgl figure img').forEach((im, i) => {
        if (!im.__ppf) { im.__ppf = 1; im.addEventListener('load', () => focusOne(im, FOC[k][i], im.naturalWidth, im.naturalHeight)); }
        focusOne(im, FOC[k][i], im.naturalWidth, im.naturalHeight); }); });
    const v = Q('#dbHv'); if (v) { if (!v.__ppf) { v.__ppf = 1; v.addEventListener('loadedmetadata', galFocus); } focusOne(v, .6, v.videoWidth || 1376, v.videoHeight || 1032, avail() - 330); }
  }

  /* ---------- Compare: rival products drawn at one visual size (equal area) rather than each squeezed to its well ---------- */
  function wellFit() {
    D.querySelectorAll('#ocScroll .dbwell img,#dbScroll .dbwell img').forEach(im => {
      if (!im.__ppw) { im.__ppw = 1; im.addEventListener('load', wellFit); }
      const props = ['width', 'height', 'left', 'top'];
      if (!isPP()) { props.forEach(p => im.style.getPropertyValue(p) && im.style.removeProperty(p)); return; }
      const w = im.parentNode, W = w.offsetWidth, H = w.offsetHeight, a = im.naturalWidth / im.naturalHeight; if (!W || !H || !a) return;
      const C = Math.min(W, H) * (W < H ? 1.08 : .92);        /* sqrt(area) every product gets, then shrunk to fit the well if needed */
      let pw = C * Math.sqrt(a), ph = C / Math.sqrt(a); const f = Math.min(1, W * 1.08 / pw, H / ph); pw *= f; ph *= f;
      const v = { width: pw.toFixed(1) + 'px', height: ph.toFixed(1) + 'px', left: ((W - pw) / 2).toFixed(1) + 'px', top: ((H - ph) / 2).toFixed(1) + 'px' };
      props.forEach(p => { if (im.style.getPropertyValue(p) !== v[p]) im.style.setProperty(p, v[p], 'important'); });
    });
  }

  /* ---------- Smart Actions: an oversized product render peeks in from the right edge beside the headline ---------- */
  function actBleed() {
    [['#ocScroll', 'assets/och/c0.webp?v=87', 'oc'], ['#dbScroll', 'assets/db/dbcp_a1.webp?v=55', 'db']].forEach(([q, src, k]) => {
      const sec = Q(q + '>[data-t=act]'); if (!sec || sec.querySelector('.ppBleed')) return;
      const im = D.createElement('img'); im.className = 'ppBleed ' + k; im.alt = ''; im.decoding = 'async'; im.src = src; im.draggable = false;
      sec.insertBefore(im, sec.firstChild); });
  }

  function spinFit() { const v = (avail() / 1032).toFixed(4); ['#ocScroll', '#dbScroll'].forEach(q => { const b = Q(q); if (b && b.style.getPropertyValue('--spk') !== v) b.style.setProperty('--spk', v); }); }

  function layout() { stripMode(); histWatch(); if (!isPP()) { featClear(); histFit(); arloTwin(); galFocus(); wellFit(); return; } featLayout(); spinFit(); histFit(); arloTwin(); galFocus(); wellFit(); }
  /* the gallery photos are lazy: once their product page is open, fetch them all so a dot-jump never shows a black slide */
  function galEager(sec) { sec.querySelectorAll('.hgl img[loading=lazy]').forEach(im => { im.loading = 'eager'; }); }
  function secWatch() { ['#p-ocp', '#p-dbcp'].forEach(q => { const el = Q(q); if (!el || el.__ppo) return; el.__ppo = 1;
    /* the wells only have a size once their page is shown: re-fit then (writes only to the images, never to the observed page) */
    new MutationObserver(() => { if (isPP() && el.classList.contains('on')) { requestAnimationFrame(() => { wellFit(); featLayout(); }); galEager(el); } }).observe(el, { attributes: true, attributeFilter: ['class'] }); }); }
  function boot() { actBleed(); secWatch(); if (isPP()) D.querySelectorAll('#p-ocp.on,#p-dbcp.on').forEach(galEager); featWatch(); histWatch(); stripDrag(Q('#ocScroll')); stripDrag(Q('#dbScroll')); layout(); }
  let raf = 0; const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => requestAnimationFrame(layout)); };
  addEventListener('resize', later); addEventListener('orientationchange', () => setTimeout(later, 300));
  if (window.visualViewport) visualViewport.addEventListener('resize', later);
  new MutationObserver(later).observe(D.documentElement, { attributes: true, attributeFilter: ['class'] });
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot); else boot();
  addEventListener('load', () => { boot(); later(); });
})();
