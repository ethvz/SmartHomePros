/* Layout check for one screen (tools/sweep/shots.py --dom): returns a list of suspected design problems.
   overlap  : visible text/buttons whose boxes cover each other (not parent/child)
   cut      : text or buttons partly outside the screen (not inside something that scrolls)
   fillring : a filled shape that also has a visible border or outline (CLAUDE.md: never both)
   offbrand : bluish-grey (slate-like) or off-palette green fills and text
   misalign : siblings in one row/column whose edges are 2-12 px off from each other */
() => {
  const W = innerWidth, H = innerHeight, out = [];
  const rgba = s => { const m = /rgba?\(([^)]+)\)/.exec(s || ''); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const name = e => { let s = e.tagName.toLowerCase(); if (e.id) s += '#' + e.id; const c = [...e.classList].slice(0, 3).join('.'); if (c) s += '.' + c; const t = (e.innerText || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 30); return t ? s + ' "' + t + '"' : s; };
  const vis = e => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return null; if (r.right <= 0 || r.bottom <= 0 || r.left >= W || r.top >= H) return null;
    for (let x = e; x && x !== document.documentElement; x = x.parentElement) { const c = getComputedStyle(x); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.05) return null; }
    return r; };
  const scrolls = e => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) { const c = getComputedStyle(x); if (/(auto|scroll)/.test(c.overflowX + c.overflowY) || (c.overflow === 'hidden' && (x.scrollWidth > x.clientWidth + 2 || x.scrollHeight > x.clientHeight + 2))) return true; } return false; };
  const all = [...document.querySelectorAll('body *')].filter(e => !/^(SCRIPT|STYLE|LINK|META|svg|path|g|defs|BR|IFRAME|VIDEO|CANVAS|SOURCE)$/i.test(e.tagName));
  const items = [];
  for (const e of all) {
    const own = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1);
    const btn = e.matches('button,a,[role=button],.pill,.btn');
    if (!own && !btn) continue;
    const r = vis(e); if (!r) continue;
    if (r.width * r.height < W * H * 0.2) items.push({ e, r, btn });   /* (full-screen story / hero buttons are backgrounds, not items) */
    if ((r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) && !scrolls(e) && r.width < W) out.push({ k: 'cut', el: name(e), box: [r.left | 0, r.top | 0, r.width | 0, r.height | 0] });
  }
  /* covering: test the centre point - a different, unrelated element on top means the item is hidden behind it */
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j]; if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
    const x = Math.max(0, Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left)), y = Math.max(0, Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top));
    const ov = x * y, small = Math.min(a.r.width * a.r.height, b.r.width * b.r.height);
    if (ov > 30 && ov > small * 0.15) out.push({ k: 'overlap', el: name(a.e), with: name(b.e), px: ov | 0 });
  }
  const seen = new Set();
  for (const e of all) {
    const r = vis(e); if (!r || r.width * r.height < 60) continue;
    const c = getComputedStyle(e), bg = rgba(c.backgroundColor);
    const bw = ['Top', 'Right', 'Bottom', 'Left'].map(s => parseFloat(c['border' + s + 'Width']) && c['border' + s + 'Style'] !== 'none' ? rgba(c['border' + s + 'Color']) : null).filter(x => x && x.a > 0.12);
    const ow = parseFloat(c.outlineWidth) && c.outlineStyle !== 'none' ? rgba(c.outlineColor) : null;
    const ring = /inset 0px 0px 0px [1-3]px|0px 0px 0px [1-3]px/.exec(c.boxShadow);
    const filled = (bg && bg.a > 0.08) || (c.backgroundImage !== 'none' && /gradient/.test(c.backgroundImage));
    if (filled && (bw.length >= 2 || (ow && ow.a > 0.12) || ring) && !/^(INPUT|TEXTAREA|SELECT|HR|TABLE|TD|TH|TR)$/.test(e.tagName)) {
      const k = 'fillring|' + name(e).split(' "')[0]; if (!seen.has(k)) { seen.add(k); out.push({ k: 'fillring', el: name(e), bg: c.backgroundColor, border: bw.length ? c.borderTopColor + ' ' + c.borderTopWidth : ow ? 'outline ' + c.outlineColor : 'ring ' + c.boxShadow.slice(0, 50) }); }
    }
    for (const [prop, v] of [['bg', bg], ['color', rgba(c.color)]]) {
      if (!v || v.a < 0.3) continue; const { r: R, g: G, b: B } = v, mx = Math.max(R, G, B), mn = Math.min(R, G, B);
      const slate = B - R >= 14 && B >= G && mx - mn < 90 && mx > 20 && mx < 200;
      const green = G > 120 && G - R > 60 && G - B > 20 && !(Math.abs(R - 5) < 30 && Math.abs(G - 229) < 30 && Math.abs(B - 175) < 35) && !(R > 180 && G > 230 && B < 90);
      if ((slate || green) && (prop === 'bg' ? r.width * r.height > 200 : [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))) {
        const k = 'ob|' + prop + '|' + R + ',' + G + ',' + B; if (!seen.has(k)) { seen.add(k); out.push({ k: 'offbrand', el: name(e), prop, val: prop === 'bg' ? c.backgroundColor : c.color, why: slate ? 'bluish grey' : 'off-palette green' }); }
      }
    }
  }
  /* rows / columns of buttons: siblings sharing a parent, nearly lined up but not quite */
  const par = new Map(); for (const it of items) { if (!it.btn) continue; const p = it.e.parentElement; if (!par.has(p)) par.set(p, []); par.get(p).push(it); }
  for (const [p, l] of par) { if (l.length < 2) continue;
    for (const key of ['top', 'bottom', 'left', 'right']) { const v = l.map(x => x.r[key]); const mn = Math.min(...v), mx = Math.max(...v);
      if (mx - mn >= 2 && mx - mn <= 12) { const other = key === 'top' || key === 'bottom' ? 'h' : 'w'; const sz = l.map(x => other === 'h' ? x.r.height : x.r.width);
        if (Math.max(...sz) - Math.min(...sz) < 1.5) { out.push({ k: 'misalign', el: name(p), edge: key, off: +(mx - mn).toFixed(1), n: l.length }); break; } } } }
  return out;
}
