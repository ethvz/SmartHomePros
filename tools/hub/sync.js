/* Side by side in step: what you do in one copy of the app happens in the others too. Taps, drags, typing and menus are repeated on
   the same button, found by its id, its data or its words. Scrolling is matched by section, not by distance, so the same content lines
   up when the copies differ in length. Something a copy does not have is left alone, never guessed.
   The copies are frames of this page (same address), so their events can be read and repeated directly.
     HubSync.start({ frames: () => [{ el }], lead: f => {} })   frames in use now; told which one is being used
     HubSync.tick()        look for new pages and frames inside the copies
     HubSync.snap(f)       where everything is scrolled to, HubSync.put(f, snap) scrolls a copy to the same content */
window.HubSync = (() => {
  let O = { frames: () => [], lead() {} }, lead = null; const seen = new WeakSet(), down = new Map();
  const ACT = 'a,button,input,select,textarea,label,summary,[role=button],[role=tab],[role=menuitem],[role=checkbox],[role=switch],[role=option],[role=radio],[onclick],[data-go]';
  const quiet = fn => { try { return fn(); } catch (e) { return null; } };
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
  const cls = e => typeof e.className === 'string' ? e.className.split(/\s+/)[0] || '' : '';
  const words = e => { const t = norm(e.getAttribute('aria-label') || e.innerText || e.textContent || e.getAttribute('title') || e.getAttribute('placeholder')); return t.length > 90 ? '' : t.toLowerCase(); };
  const data = e => [...e.attributes].filter(a => /^data-|^href$|^name$/.test(a.name)).map(a => a.name + '=' + a.value.replace(/\.(next|given)(?=\.)/g, '')).sort().join('|');
  const shown = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (!e.checkVisibility || e.checkVisibility({ visibilityProperty: true, opacityProperty: false })); };
  const docOf = f => quiet(() => f.el.contentWindow.document);

  /* the frame inside another copy that matches this one (menus such as Settings open in a frame of their own) */
  const sig = fr => (fr.id || '') + '.' + cls(fr);
  function twin(f, path) { let d = docOf(f); for (const [s, i] of path) { if (!d) return null; const fr = [...d.querySelectorAll('iframe')].filter(x => sig(x) === s)[i]; d = fr && quiet(() => fr.contentWindow.document); } return d || null; }

  /* the same thing in another copy, or null */
  function pickSame(a, d, sel, same) {
    const mine = [...a.ownerDocument.querySelectorAll(sel)].filter(e => (e === a || same(e)) && shown(e)), his = [...d.querySelectorAll(sel)].filter(e => same(e) && shown(e));
    if (his.length < 2) return his[0] || null; const i = mine.indexOf(a); return his.length === mine.length || i < his.length ? his[i] || null : null;
  }
  function match(el, d) {
    if (el === el.ownerDocument.documentElement || el === el.ownerDocument.body) return el.tagName === 'BODY' ? d.body : d.documentElement;
    const a = el.closest(ACT);
    if (a) {
      if (a.id) { const x = d.getElementById(a.id); if (x && shown(x)) return x; }
      const w = words(a), t = data(a), tag = a.tagName.toLowerCase(), c = cls(a);
      if (t || w) { const x = pickSame(a, d, tag, e => data(e) === t && words(e) === w && cls(e) === c); if (x) return x; }
      if (w) { const x = pickSame(a, d, ACT, e => words(e) === w); if (x) return x; }
      if (t) { const x = pickSame(a, d, tag, e => data(e) === t); if (x) return x; }
      if (!w && !t && c) { const x = pickSame(a, d, tag, e => cls(e) === c && !words(e) && !data(e)); if (x) return x; }
      return null;
    }
    for (let e = el; e && e !== e.ownerDocument.body; e = e.parentElement) {
      if (e.id) { const x = d.getElementById(e.id); if (x && shown(x)) return x; if (!x) return null; continue; }
      const c = cls(e), w = words(e), t = e.tagName.toLowerCase(); if (!c) continue; const x = pickSame(e, d, t, o => cls(o) === c && words(o) === w); if (x) return x;
    }
    return d.body;
  }
  /* the same spot inside the matched thing */
  function spot(src, dst, x, y) { const a = src.getBoundingClientRect(), b = dst.getBoundingClientRect(); return [b.left + (a.width ? (x - a.left) / a.width : .5) * b.width, b.top + (a.height ? (y - a.top) / a.height : .5) * b.height]; }
  function find(ev, d) {
    const el = ev.target.nodeType === 1 ? ev.target : ev.target.parentElement; if (!el) return null; const dst = match(el, d); if (!dst) return null;
    let src = el.closest(ACT) || el; if (!el.closest(ACT)) { if (dst === d.body) src = el.ownerDocument.body; else while (src.parentElement && !(dst.id ? src.id === dst.id : cls(src) === cls(dst) && src.tagName === dst.tagName)) src = src.parentElement; }
    let to = dst; if (ev.clientX != null) { const [x, y] = spot(src, dst, ev.clientX, ev.clientY), h = d.elementFromPoint(x, y); if (h && dst.contains(h) && (dst.matches(ACT) || !h.closest(ACT) || h.closest(ACT).contains(dst))) to = h; }
    return { src, dst, to };
  }

  const base = e => ({ bubbles: true, cancelable: true, composed: true, detail: e.detail, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey });
  const point = (e, m, w) => { const [x, y] = spot(m.src, m.dst, e.clientX, e.clientY); return { ...base(e), view: w, clientX: x, clientY: y, screenX: x, screenY: y, button: e.button, buttons: e.buttons }; };
  const away = a => a && (a.target === '_blank' || a.hasAttribute('download') || /^(tel|mailto|sms|webcal|blob):/i.test(a.getAttribute('href') || ''));

  function each(f, path, fn) { for (const o of O.frames()) if (o !== f && o.el) quiet(() => { const d = twin(o, path); if (d && d.body) fn(o, d, d.defaultView); }); }
  const several = () => O.frames().filter(f => f.el).length > 1;

  /* the side bar, open or hidden, belongs to each device (Ethan 2026-12-30): the app keeps it in one saved setting that all copies share, so a repeated tap turned it twice.
     Two versions of one device still go together (O.same) */
  const RAIL = 'shpc_rail', BAR = '.shpn-rtg';
  function own(f, w) {
    const P = w.Storage.prototype, get = P.getItem, set = P.setItem;
    P.getItem = function (k) { return k === RAIL && f.rail && several() ? f.rail : get.call(this, k); };
    P.setItem = function (k, v) { if (k === RAIL && several()) { const was = get.call(this, k) || 'on'; for (const o of O.frames()) if (o !== f && !o.rail) o.rail = was; f.rail = String(v); if (O.same && O.same()) setTimeout(() => { for (const o of O.frames()) if (o !== f) { o.rail = f.rail; level(o); } }, 0); } return set.call(this, k, v); };
  }
  /* a copy whose bar is not as it was left (a new page starts from the shared setting) */
  function level(f) { quiet(() => { const d = docOf(f), b = d.querySelector(BAR), on = f.rail !== 'off'; if (!f.rail || !b || !several() || !d.documentElement.classList.contains('shpn-hasrail') || d.documentElement.classList.contains('shp-duo') || f.lv === d.URL + f.rail || (b.getAttribute('aria-expanded') === 'true') === on) return; f.rail = on ? 'off' : 'on'; b.click(); f.lv = d.URL + f.rail; }); }

  function hook(f, w, path) {
    const d = w.document; if (!d || seen.has(d) || !d.documentElement || d.URL === 'about:blank') return; seen.add(d); if (!path.length) quiet(() => own(f, w));
    const on = (n, fn) => w.addEventListener(n, e => { if (!e.isTrusted) return; if (n !== 'scroll' && n !== 'play') use(f); if (n === 'pointerdown' && O.tap) O.tap(f); if (several()) fn(e); }, { capture: true, passive: true });
    /* a repeated touch has no real finger behind it, and only the copy in use may take the keyboard */
    for (const n of ['setPointerCapture', 'releasePointerCapture']) { const was = w.Element.prototype[n]; w.Element.prototype[n] = function (id) { try { return was.call(this, id); } catch (e) {} }; }
    { const was = w.HTMLElement.prototype.focus; w.HTMLElement.prototype.focus = function (o) { if (lead && lead !== f && several()) return; return was.call(this, o); }; }

    const mouse = e => each(f, path, (o, D, W) => {
      const k = o, ptr = e.type.startsWith('pointer'), id = ptr ? e.pointerId : 'm'; let S = down.get(k); if (!S) down.set(k, S = {});
      if (/down$/.test(e.type)) { S[id] = ptr ? find(e, D) : S.last || find(e, D); if (ptr) S.last = S[id]; } const m = S[id]; if (!m || !m.to.isConnected) return;
      const C = ptr ? W.PointerEvent : W.MouseEvent, i = point(e, m, W); if (ptr) Object.assign(i, { pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary, pressure: e.pressure, width: e.width, height: e.height });
      m.to.dispatchEvent(new C(e.type, i)); if (/up$|cancel$/.test(e.type)) delete S[id];
    });
    for (const n of ['pointerdown', 'pointerup', 'pointercancel', 'mousedown', 'mouseup']) on(n, mouse);
    for (const n of ['pointermove', 'mousemove']) w.addEventListener(n, e => { if (e.isTrusted && e.buttons && lead === f && several()) mouse(e); }, { capture: true, passive: true });
    for (const n of ['click', 'dblclick', 'contextmenu']) on(n, e => { const a = e.target.closest && e.target.closest('a,input'); if (away(a) || a && a.type === 'file' || e.target.closest && e.target.closest(BAR)) return;
      each(f, path, (o, D, W) => { const S = down.get(o) || {}, l = S.last, m = l && l.to.isConnected && e.detail && l.src.contains(e.target) ? l : find(e, D); if (m) m.to.dispatchEvent(new W.MouseEvent(n, point(e, m, W))); }); });
    const touch = e => each(f, path, (o, D, W) => {
      if (!W.Touch) return; let S = down.get(o); if (!S) down.set(o, S = {}); const T = S.touch || (S.touch = {});
      for (const t of e.changedTouches) if (e.type === 'touchstart') T[t.identifier] = find(t, D);
      const mk = l => [...l].map(t => { const m = T[t.identifier]; if (!m) return null; const [x, y] = spot(m.src, m.dst, t.clientX, t.clientY); return new W.Touch({ identifier: t.identifier, target: m.to, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y }); }).filter(Boolean);
      const c = mk(e.changedTouches); if (c.length && c[0].target.isConnected) c[0].target.dispatchEvent(new W.TouchEvent(e.type, { ...base(e), touches: mk(e.touches), targetTouches: mk(e.targetTouches), changedTouches: c }));
      if (/end$|cancel$/.test(e.type)) for (const t of e.changedTouches) delete T[t.identifier];
    });
    for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) on(n, touch);
    /* a wheel over something that scrolls is followed by its scrolling; elsewhere (3D zoom, page flips) the wheel itself is repeated */
    on('wheel', e => { for (let p = e.target; p && p.nodeType === 1; p = p.parentElement) { const s = w.getComputedStyle(p); if (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? p.scrollHeight > p.clientHeight + 2 && /auto|scroll/.test(s.overflowY) : p.scrollWidth > p.clientWidth + 2 && /auto|scroll/.test(s.overflowX)) return; }
      each(f, path, (o, D, W) => { const m = find(e, D); if (m) m.to.dispatchEvent(new W.WheelEvent('wheel', { ...point(e, m, W), deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode })); }); });
    for (const n of ['keydown', 'keyup']) on(n, e => { if (e.metaKey || e.ctrlKey) return; each(f, path, (o, D, W) => { const t = e.target.nodeType === 1 && match(e.target, D) || D.body; t.dispatchEvent(new W.KeyboardEvent(n, { ...base(e), key: e.key, code: e.code, repeat: e.repeat })); }); });
    for (const n of ['input', 'change']) on(n, e => { const s = e.target; if (s.type === 'file' || s.type === 'password' || n === 'change' && s.type !== 'select-one' && s.type !== 'range') return;
      each(f, path, (o, D, W) => { const t = match(s, D); if (!t || t.tagName !== s.tagName) return; if (s.type === 'checkbox' || s.type === 'radio') return; if (s.isContentEditable) t.textContent = s.textContent; else t.value = s.value; t.dispatchEvent(new W.Event(n, { bubbles: true })); }); });
    on('scroll', e => { if (lead === f) follow(f, path, e.target); });
    on('play', e => { if (lead && lead !== f) mute(e.target); });
  }

  /* only the copy in use makes sound */
  const hushed = new Set();
  function mute(m) { if (!m.muted) { m.muted = true; hushed.add(m); } }
  function use(f) {
    if (lead === f) return; lead = f; O.lead(f); if (!several()) return;
    for (const m of hushed) if (!m.isConnected || quiet(() => f.el.contentWindow.document === m.ownerDocument)) { if (m.isConnected) m.muted = false; hushed.delete(m); }
    for (const o of O.frames()) if (o !== f && o.el) quiet(() => docOf(o).querySelectorAll('video,audio').forEach(m => { if (!m.paused) mute(m); }));
  }

  /* ---- scrolling by section ---- */
  const box = t => t.nodeType === 9 ? t.scrollingElement || t.documentElement : t;
  const isDoc = s => s === (s.ownerDocument.scrollingElement || s.ownerDocument.documentElement);
  const inst = s => ({ st: s.scrollTop, max: s.scrollHeight - s.clientHeight, sl: s.scrollLeft, maxl: s.scrollWidth - s.clientWidth, sh: s.scrollHeight });
  const marks = new WeakMap();
  function anchors(s) {
    const c = marks.get(s); if (c && Date.now() - c.t < 500 && c.h === s.scrollHeight) return c.a; const r = s.getBoundingClientRect(), k = !isDoc(s) && s.offsetHeight ? r.height / s.offsetHeight || 1 : 1, top = isDoc(s) ? -s.scrollTop : r.top, off = isDoc(s) ? 0 : s.scrollTop, M = new Map(), twice = new Set();
    const add = (key, e) => { if (!key) return; const b = e.getBoundingClientRect(); if (!b.height) return; if (M.has(key)) return twice.add(key); M.set(key, (b.top - top) / k + off); };
    const go = (sel, key) => { let n = 0; for (const e of s.querySelectorAll(sel)) { if (++n > 600) break; add(key(e), e); } }, say = e => { const t = norm(e.textContent).toLowerCase().replace(/\d+/g, ''); return t.length > 2 && t.length < 90 ? 't:' + t : ''; };
    go('[id]', e => '#' + e.id); go('h1,h2,h3,h4,[role=heading]', say); go('[data-sec],[data-section],[data-k]', e => 'd:' + (e.dataset.sec || e.dataset.section || e.dataset.k)); if (M.size - twice.size < 4) go('p,li,button,b,span', say);
    twice.forEach(x => M.delete(x)); const a = [...M].sort((x, y) => x[1] - y[1]); marks.set(s, { t: Date.now(), h: s.scrollHeight, a }); return a;
  }
  const tag = s => isDoc(s) ? { doc: 1 } : { id: s.id, tag: s.tagName.toLowerCase(), c: cls(s), i: [...s.ownerDocument.querySelectorAll(s.tagName)].filter(e => cls(e) === cls(s) && shown(e)).indexOf(s) };
  const can = (s, x) => s && (x ? s.scrollWidth > s.clientWidth + 2 : s.scrollHeight > s.clientHeight + 2);
  function scroller(d, g, A, x) {
    if (g.doc) { const s = d.scrollingElement; if (can(s, x)) return s; } else {
      if (g.id) { const s = d.getElementById(g.id); if (s && shown(s) && can(s, x)) return s; }
      if (g.c) { const l = [...d.querySelectorAll(g.tag)].filter(e => cls(e) === g.c && shown(e)), s = l[g.i] || (l.length === 1 ? l[0] : null); if (can(s, x)) return s; } }
    if (x) return null;
    for (const [k] of A) if (k[0] === '#') { let e = d.getElementById(k.slice(1)); if (!e || !shown(e)) continue; for (e = e.parentElement; e; e = e.parentElement) if (can(e) && (isDoc(e) || /auto|scroll/.test(d.defaultView.getComputedStyle(e).overflowY))) return e; }
    return null;
  }
  function apply(d, h) {   /* h = { g, A, st, max, sl, maxl, sh } of the copy in use */
    if (h.max > 2) { const s = scroller(d, h.g, h.A); if (s) { const p = inst(s); if (p.max > 0) {
      const y = h.st / h.max * h.sh, B = new Map(anchors(s)), J = [[0, 0]]; let last = null, next = null;
      for (const [k, v] of h.A) { if (B.has(k) && v > J[J.length - 1][0] && B.get(k) > J[J.length - 1][1] && v < h.sh && B.get(k) < p.sh) J.push([v, B.get(k)]); if (v <= y) last = k; else if (!next && B.has(k)) next = v; }
      const seenAt = last && h.A.find(a => a[0] === last)[1], gap = last && !B.has(last) && (next || h.sh) - seenAt > h.sh - h.max >> 1;   /* a section this copy does not have: stay */
      if (!(gap && h.st < h.max - 2 && h.st > 2)) { J.push([h.sh, p.sh]); let i = 1; while (i < J.length - 1 && J[i][0] < y) i++; const [a, b] = [J[i - 1], J[i]], z = a[1] + (y - a[0]) / Math.max(1, b[0] - a[0]) * (b[1] - a[1]), to = z / p.sh * p.max; if (Math.abs(to - p.st) > 1) s.scrollTo({ top: to, left: s.scrollLeft, behavior: 'instant' }); }
    } } }
    if (h.maxl > 2) { const s = scroller(d, h.g, h.A, 1); if (s) { const p = inst(s), to = h.sl / h.maxl * p.maxl; if (Math.abs(to - p.sl) > 1) s.scrollTo({ left: to, top: s.scrollTop, behavior: 'instant' }); } }
  }
  const read = s => ({ g: tag(s), A: anchors(s), ...inst(s) }), wait = new Map();
  function follow(f, path, t) {
    const s = box(t); if (!s || !s.isConnected) return; const go = () => quiet(() => { if (lead !== f || !s.isConnected) return; const h = read(s); each(f, path, (o, d) => apply(d, h)); });
    let w = wait.get(s); if (!w) wait.set(s, w = {}); if (!w.r) w.r = requestAnimationFrame(() => { w.r = 0; go(); }); clearTimeout(w.a); w.a = setTimeout(() => { go(); w.a = setTimeout(() => { go(); wait.delete(s); }, 450); }, 160);   /* and once more when it has settled */
  }

  function deep(f, w, path) {
    hook(f, w, path); const n = {}; for (const fr of w.document.querySelectorAll('iframe')) { const s = sig(fr), i = n[s] = (n[s] ?? -1) + 1; quiet(() => { if (fr.contentWindow.document) deep(f, fr.contentWindow, [...path, [s, i]]); }); }
  }
  return {
    start(o) { O = o; }, reset() { lead = null; down.clear(); hushed.clear(); },
    tick() { for (const f of O.frames()) if (f.el) { quiet(() => deep(f, f.el.contentWindow, [])); level(f); } },
    snap(f) { return quiet(() => { const d = docOf(f); return [d.scrollingElement, ...d.querySelectorAll('*')].filter(e => e && (e.scrollTop > 2 || e.scrollLeft > 2) && (isDoc(e) || shown(e))).slice(0, 8).map(read); }) || []; },
    put(f, l) { quiet(() => { const d = docOf(f); l.forEach(h => apply(d, h)); }); }
  };
})();
