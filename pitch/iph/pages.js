/* Fast Pitch on iPhone (html.iph): native pages at real pixels, over the stage.
   - Home (P4): a 2-column (portrait) / 4-column (landscape) grid of product cards with a category control.
   - Product pages, upright (P3): Overview, Highlights-as-benefits, Specs and the Smart Hub's Modes as a readable chapter.
     The other tabs (Compare, History, Actions, Works With, FAQs...) keep the canvas page.
   Text, pictures and controls are read from the page's own DOM and every control clicks the original, so the canvas page stays
   the one source of truth (places, Back, deep links, tracking). */
(function () {
  if (!window.IPH) return;
  const H = document.documentElement, D = document, $ = (s, r = D) => r.querySelector(s), $$ = (s, r = D) => [...r.querySelectorAll(s)];
  const RM = () => !!(window.IPH_RM && IPH_RM());
  const P = () => H.classList.contains('iph-p');
  const page = () => { try { return cur; } catch (e) { return 'home'; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /* an element's words, with a space where its lines break (<br> or one span per line) */
  const txt = e => { if (!e) return ''; const w = D.createTreeWalker(e, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let t = '', n, lp = null;
    while ((n = w.nextNode())) { if (n.nodeType === 1) { if (n.tagName === 'BR') t += ' '; continue; } const par = n.parentElement;
      if (lp && par !== lp && !/^(SUP|SUB|B|I|EM|STRONG|A)$/.test(par.tagName) && !/^(SUP|SUB)$/.test(lp.tagName)) t += ' '; t += n.textContent; lp = par; }
    return t.replace(/\s+/g, ' ').replace(/\s+([.,!?])/g, '$1').trim(); };
  const mk = (tag, cls, html) => { const e = D.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  /* one segmented control: a filled track, a sliding filled thumb (no outlines) */
  function seg(opts, onPick, label) {
    const s = mk('div', 'iph-seg'); s.setAttribute('role', 'radiogroup'); if (label) s.setAttribute('aria-label', label);
    s.innerHTML = '<i class="th" aria-hidden="true"></i>' + opts.map((o, i) => `<button type="button" role="radio" aria-checked="${!!o.on}" data-i="${i}">${esc(o.label)}</button>`).join('');
    const place = () => { const on = s.querySelector('[aria-checked="true"]'), th = s.querySelector('.th'); if (!on) { th.style.opacity = 0; return; }
      th.style.opacity = 1; th.style.width = on.offsetWidth + 'px'; th.style.transform = `translateX(${on.offsetLeft}px)`; };
    s.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (!b) return; $$('button', s).forEach(x => x.setAttribute('aria-checked', String(x === b))); place(); onPick(+b.dataset.i, opts[+b.dataset.i]); });
    requestAnimationFrame(() => { s.classList.add('nt'); place(); requestAnimationFrame(() => s.classList.remove('nt')); });
    s.__place = place; return s;
  }

  /* ================= Home ================= */
  const home = mk('main', 'fp-native fp-home'); home.setAttribute('aria-label', 'Fast Pitch products');
  D.body.appendChild(home);
  let hcatN = 'all';
  function homeBuild() {
    const pis = $$('#psheet .pi[data-pk]'); if (!pis.length) return false;
    let cats = {}; try { Object.keys(HCAT).forEach(c => HCAT[c].flat().forEach(k => (cats[k] = cats[k] || []).push(c))); } catch (e) {}
    const name = k => { const t = $(`#allTiles .ht[data-k="${k}"] .cl`); const n = txt(t); const pi = pis.find(x => x.dataset.pk === k); return n || txt(pi); };
    const head = mk('header', 'fp-hh', '<p class="fp-eb">Vivint Smart Home</p><h1 class="fp-disp">Fast Pitch</h1>');
    const sg = seg([['all', 'All'], ['sensors', 'Sensors'], ['smart', 'Smart Home'], ['cams', 'Cameras']].map(([k, l]) => ({ k, label: l, on: k === hcatN })),
      (i, o) => { hcatN = o.k; filt(); const b = $(`#barRight [data-hcat="${o.k}"]`); if (b) b.click(); }, 'Category');
    const segw = mk('div', 'fp-segw'); segw.appendChild(sg);
    const grid = mk('div', 'fp-hgrid');
    /* the iPad home's order: the big cameras and the Hub first, then the rest */
    const ORD = ['ocp', 'ocspot', 'dbcp', 'icp', 'shp2', 'app', 'keypad', 'lock', 'garage', 'therm', 'plug', 'motion', 'glass', 'window', 'water', 'smokeco', 'fire', 'pendant', 'fob', 'chime'];
    const ks = pis.map(p => p.dataset.pk).sort((a, b) => (ORD.indexOf(a) + 99) % 99 - (ORD.indexOf(b) + 99) % 99);
    ks.forEach((k, i) => { const pi = pis.find(x => x.dataset.pk === k), im = pi.querySelector('img');
      const b = mk('button', 'fp-hcard iph-press', `<span class="im"><img src="${esc(im.getAttribute('src'))}" alt="" ${i < 6 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></span><span class="nm">${esc(name(k))}</span>`);
      b.type = 'button'; b.dataset.k = k; b.dataset.c = (cats[k] || []).join(' ');
      b.addEventListener('click', () => { const t = $(`#allTiles .ht[data-k="${k}"]`); (pi || t).click(); });
      grid.appendChild(b); });
    function filt() { $$('.fp-hcard', grid).forEach(b => { b.hidden = hcatN !== 'all' && !b.dataset.c.split(' ').includes(hcatN); }); }
    filt(); home.replaceChildren(head, segw, grid); home.__seg = sg; return true;
  }
  if (!homeBuild()) setTimeout(homeBuild, 600);
  addEventListener('iph:layout', () => home.__seg && home.__seg.__place());

  /* ================= Product pages (upright) ================= */
  const prod = mk('main', 'fp-native fp-prod'); prod.setAttribute('aria-label', 'Product');
  D.body.appendChild(prod);
  const NATTAB = { hero: 1, specs: 1, modes: 1, feat: 0 };
  const PNAME = { ocp: 'Outdoor Camera Pro 3', dbcp: 'Doorbell Camera Pro 2', hub: 'Smart Hub Pro 2', therm: 'Smart Thermostat' };
  const tabBtns = () => $$('#barRight .bbtn').filter(b => { const d = b.dataset; return d.octab || d.prtab || d.dbtab || d.hbtab || d.thtab; });
  const tabOf = b => { const d = b.dataset; return d.octab || d.prtab || d.dbtab || d.hbtab || d.thtab; };
  const onTab = () => { const b = tabBtns().find(x => x.classList.contains('on')); return b ? tabOf(b) : (page() === 'therm' ? 'hero' : ''); };
  const pname = () => { const p = page(); if (p === 'prod') { try { return String(PTITLE[PR.id] || PR.id).replace(/^Vivint /, ''); } catch (e) { return ''; } }
    if (p === 'ocp') { try { if (OC.spot) return 'Outdoor Camera Pro 3 with Spotlight'; } catch (e) {} } return PNAME[p] || ''; };
  const pgEl = () => $('#p-' + page());
  const secOf = t => { const pg = pgEl(); if (!pg) return null; return pg.querySelector(`[data-t="${t}"]`) || (t === 'hero' ? pg.querySelector('.lpage > *, .psec') : null); };

  /* the picture: one still (videos show their poster: no second decoder) */
  function heroMedia(sec) {
    const p = page();
    if (p === 'ocp') { const i = $('#p-ocp .och-prod img.on') || $('#p-ocp .och-prod img'); if (i) return i.getAttribute('src'); }
    const v = sec && sec.querySelector('video[poster]'); if (v) return v.getAttribute('poster');
    const ims = sec ? $$('img', sec).filter(i => !i.closest('.hgl,.aiorb,figure')) : [];
    const big = ims.sort((a, b) => (b.naturalWidth * b.naturalHeight) - (a.naturalWidth * a.naturalHeight))[0];
    if (big) return big.currentSrc || big.getAttribute('src');
    let k = p; try { k = p === 'hub' ? 'shp2' : p === 'prod' ? PR.id : p; } catch (e) {}
    return 'assets/cat/' + k + '.webp?v=176';
  }
  /* the page's own two-way switches (Deter, Spotlight, Wall / Tabletop, Surface / Recessed...) as segmented controls */
  function toggles(sec, after) {
    const out = [];
    $$('.fsp, .dwseg', sec).forEach(g => { const bs = $$('button', g).filter(b => txt(b) || b.getAttribute('aria-label')); if (bs.length < 2 || bs.length > 4) return;
      const lab = b => txt(b) || b.getAttribute('aria-label') || (b.dataset.hero || '').replace(/(\D+)(\d)/, (m, a, n) => (a === 'deter' ? 'Deter ' : a === 'spot' ? '' : a) + (a === 'deter' ? (n === '1' ? 'On' : 'Off') : a === 'spot' ? (n === '1' ? 'w/ Spotlight' : 'w/o Spotlight') : n));
      out.push(seg(bs.map(b => ({ label: lab(b), on: b.classList.contains('on'), b })), (i, o) => { o.b.click(); setTimeout(after, 380); }, 'Options')); });
    return out;
  }
  function benefits() {
    const pg = pgEl(); if (!pg) return [];
    const fo = pg.querySelector('[data-t="featold"]');
    let L = [];
    if (fo) L = $$('.dbf-row, span', fo).map(txt).filter(t => t && t.length > 2 && t.length < 48);
    if (!L.length) { const sp = secOf('specs') || secOf('feat'); if (sp) L = $$('b', sp).map(txt).filter(t => t && t.length < 48 && !/^(Image Sensor|Max Video|Field of View|Connectivity|Zoom)/.test(t)).slice(0, 8); }
    return [...new Set(L)];
  }
  const CHK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M7.8 12.3l2.8 2.8 5.6-6"/></svg>';
  const CHV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 5l7 7-7 7"/></svg>';
  function nextRow(t) { const bs = tabBtns(), i = bs.findIndex(b => tabOf(b) === t), n = bs[i + 1]; if (!n) return null;
    const lbl = txt(n.querySelector('span')) || t; const r = mk('button', 'fp-next iph-press', `<span><small>Next</small>${esc(lbl)}</span>${CHV}`); r.type = 'button';
    r.addEventListener('click', () => { n.click(); prod.scrollTo({ top: 0 }); }); return r; }

  function heroChapter() {
    const sec = secOf('hero'), box = mk('div', 'fp-ch');
    const eb = sec && sec.querySelector('.eb'), h1 = sec && sec.querySelector('h1, h2'), sub = sec && (sec.querySelector('.och-sub') || sec.querySelector('p'));
    const fig = mk('figure', 'fp-hero', `<img alt="" decoding="async" src="${esc(heroMedia(sec))}">`);
    const ai = sec && sec.querySelector('[data-go="ai"]');
    if (ai) { const b = mk('button', 'fp-ai iph-press', '<span>AI</span>'); b.type = 'button'; b.setAttribute('aria-label', 'AI detection'); b.addEventListener('click', () => ai.click()); fig.appendChild(b); }
    box.appendChild(fig);
    const tx = mk('div', 'fp-tx', `${eb ? `<p class="fp-eb">${esc(txt(eb))}</p>` : ''}<h1 class="fp-t2">${esc(pname() || txt(h1))}</h1>${h1 && pname() ? `<p class="fp-lead">${esc(txt(h1))}</p>` : ''}${sub ? `<p class="fp-sub">${esc(txt(sub))}</p>` : ''}`);
    box.appendChild(tx);
    const tg = sec ? toggles(sec, () => { const im = fig.querySelector('img'); im.src = heroMedia(sec); }) : [];
    if (tg.length) { const w = mk('div', 'fp-tgs'); tg.forEach(s => w.appendChild(s)); box.appendChild(w); }
    const L = benefits();
    if (L.length) {
      const ul = mk('ul', 'fp-bens'); L.slice(0, 4).forEach(t => ul.appendChild(mk('li', '', CHK + `<span>${esc(t)}</span>`))); box.appendChild(ul);
      if (L.length > 4) { const m = mk('button', 'fp-more iph-press', `<span>More</span><small>${L.length - 4}</small>${CHV}`); m.type = 'button';
        m.addEventListener('click', () => { const ul2 = mk('ul', 'fp-bens'); L.forEach(t => ul2.appendChild(mk('li', '', CHK + `<span>${esc(t)}</span>`))); IPHSheet.open({ title: pname() || 'Highlights', body: ul2, detent: 'medium' }); });
        box.appendChild(m); }
    }
    return box;
  }
  function specsChapter() {
    const sec = secOf('specs') || secOf('feat'), box = mk('div', 'fp-ch fp-specs');
    box.appendChild(mk('h1', 'fp-t2 fp-pad', esc(pname())));
    box.appendChild(mk('p', 'fp-caps fp-pad', 'Specifications'));
    const rows = mk('dl', 'fp-rows'), seen = new Set();
    let start = sec ? (sec.querySelector('.fst-h') || null) : null;
    $$('b', sec || D.createElement('div')).forEach(b => {
      if (start && !(start.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)) return;
      const lab = txt(b); if (!lab || seen.has(lab)) return;
      let v = '', n = b.nextElementSibling; while (n && n.tagName !== 'B') { v += ' ' + txt(n); n = n.nextElementSibling; }
      if (!v.trim()) v = txt(b.parentElement).replace(lab, ''); v = v.replace(/\s+/g, ' ').trim(); if (!v || v.length > 160) return;
      seen.add(lab); rows.insertAdjacentHTML('beforeend', `<div><dt>${esc(lab)}</dt><dd>${esc(v)}</dd></div>`); });
    if (!rows.children.length) return null;
    box.appendChild(rows); return box;
  }
  function modesChapter() {
    const box = mk('div', 'fp-ch'), ms = $$('#hbModes .hbm');
    if (!ms.length) return null;
    const fig = mk('figure', 'fp-hero', `<img alt="" decoding="async" src="${esc(($('#hbPoster') || {}).getAttribute ? $('#hbPoster').getAttribute('src') : '')}">`);
    box.appendChild(fig); box.appendChild(mk('div', 'fp-tx', `<h1 class="fp-t2">${esc(pname())}</h1><p class="fp-sub">Every mode, one tap.</p>`));
    const row = mk('div', 'iph-chips fp-modes'); row.setAttribute('role', 'tablist'); row.setAttribute('aria-label', 'Modes');
    ms.forEach(m => { const b = mk('button', 'iph-chip iph-press', esc(txt(m))); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(m.classList.contains('on')));
      b.addEventListener('click', () => { m.click(); $$('button', row).forEach(x => x.setAttribute('aria-selected', String(x === b)));
        setTimeout(() => { const p = $('#hbPoster'); if (p) fig.querySelector('img').src = p.getAttribute('src'); }, 350); });
      row.appendChild(b); });
    box.appendChild(row); return box;
  }

  let sig = '';
  function natOn() { const p = page(), t = onTab(); return P() && ['ocp', 'dbcp', 'hub', 'therm', 'prod'].includes(p) && !!NATTAB[t] && !H.classList.contains('fp-d3'); }
  function prodSync(force) {
    const on = natOn(), p = page(), t = onTab();
    let k = p; try { k += ':' + (p === 'prod' ? PR.id : p === 'ocp' ? (OC.spot ? 's' : '') : ''); } catch (e) {}
    const s = on ? k + '|' + t : '';
    if (H.classList.contains('fp-nat') !== on) {
      H.classList.toggle('fp-nat', on);
      /* the canvas underneath stops moving: its videos pause while the native page is up */
      if (on) { if (window.fpVidRelease) fpVidRelease(); } else if (window.fpVidRecheck) setTimeout(fpVidRecheck, 50);
      /* WebKit drops a smooth scroll when the stage is hidden or shown under it (its first frame back is a long one):
         the canvas was out of sight, so land on the chosen tab at once */
      { const pg = pgEl(); if (pg) $$('[id$="Scroll"]', pg).forEach(bx => { const x = bx.__jt && [...bx.children].find(c => c.dataset.t === bx.__jt && !c.hidden);
        if (x) bx.scrollTo({ top: x.offsetTop - (parseFloat(getComputedStyle(x).scrollMarginTop) || 0), behavior: 'instant' }); }); }
    }
    if (!on || (s === sig && !force)) { if (!on) sig = ''; return; }
    sig = s;
    const ch = t === 'specs' ? specsChapter() : t === 'modes' ? modesChapter() : heroChapter();
    if (!ch) { H.classList.remove('fp-nat'); sig = ''; NATTAB[t] = 0; return; }
    const nx = nextRow(t); if (nx) ch.appendChild(nx);
    prod.replaceChildren(ch); prod.scrollTop = 0;
    if (!RM()) prod.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.23,1,.32,1)' });
  }
  /* page / tab / orientation changes */
  const rr = $('#barRight'); if (rr) new MutationObserver(() => requestAnimationFrame(() => prodSync())).observe(rr, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  new MutationObserver(() => requestAnimationFrame(() => prodSync())).observe(H, { attributes: true, attributeFilter: ['data-page', 'class'] });
  addEventListener('iph:layout', () => prodSync(true));
  setTimeout(() => prodSync(true), 700);

  /* pinch to the Dashboard (nav/shpnav.js pinchHome moves #stage): the native Home moves with it */
  const st = $('#stage');
  if (st) new MutationObserver(() => { const s = st.style; home.style.scale = s.scale; home.style.translate = s.translate; home.style.opacity = s.opacity; home.style.transition = s.transition; home.style.clipPath = s.clipPath; })
    .observe(st, { attributes: true, attributeFilter: ['style'] });
})();
