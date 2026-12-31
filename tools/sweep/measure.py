#!/usr/bin/env python3
"""Hard numbers for every screen on every device size: tap targets, text sizes, contrast, cut-off text, controls under the system's clock.
Same tour as shots.py, plus the menus and the Dashboard's Tools, Settings, Notifications, Resources, Account settings and Search
(the Dashboard in both looks). Everything is in on-screen CSS pixels, after every transform and zoom.

  PLAYWRIGHT_BROWSERS_PATH=$HOME/.pw-webkit ~/.shp-sweep/bin/python tools/sweep/measure.py           everything (long: see --sizes)
  ... --only dash|pitch|recruit   --match why   --sizes 390x844,820x1180   --root <checkout>   --out /tmp/measure-after
  ... --shots       also keep a marked-up picture of every view (red = under 28, orange = under 44, blue = text under 11, pink = contrast)
  ... --report      only rebuild the summary from the JSON already in --out
  ... --before /tmp/measure-before    puts "before > after" in the scoreboard

How it measures
 - Tap targets: links, buttons, form controls, ARIA widgets, anything with a click listener or a pointer cursor. From a point where a tap
   really lands on it (elementFromPoint), it walks out 1px at a time each way until a tap would land elsewhere, so invisible ::before /
   ::after extensions count for it and anything lying on top counts against it. A part scrolled out of view keeps its own box size.
 - Text: one run per element with its own text; its size is worked out from the drawn line height, so canvas scales and zooms are in it.
   A run only counts when hiding the text changes pixels in the screenshot, so covered or closed pages never count.
 - Contrast: two screenshots, with and without the text. Background = the second one's pixels behind the letters, letter colour = the
   solid core of the letters in the first one.
 - Safe areas are real: env(safe-area-inset-*) is replaced by each device's own numbers (SIZES) while the files are served.
 - Text and controls inside the drawn devices (the Hub / Vivint App emulators) are counted apart ("emu"), not in the totals.
 - Scrolling pages are measured a screenful at a time (at most VIEWS of them), each element once.
"""
import argparse, collections, io, json, re, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import sweep
import numpy as np
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

# size: (phone, safe area top right bottom left, screen the system reports)
SIZES = {'390x844': (True, (47, 0, 34, 0), None), '844x390': (True, (0, 47, 21, 47), None), '820x1180': (False, (24, 0, 20, 0), None),
         '604x859': (True, (62, 0, 34, 0), (466, 678)), '859x604': (True, (0, 84, 20, 0), (466, 678)), '466x678': (True, (0, 84, 34, 0), (466, 678)),
         '1180x820': (False, (24, 0, 20, 0), None)}
ZONES = {'466x678': ('clock column', (390, 20, 446, 168)), '604x859': ('status bar', (0, 0, 604, 62))}   # x0 y0 x1 y1
VIEWS = {'dash': 3, 'pitch': 5, 'recruit': 3}   # (a Fast Pitch page with tabs: 2 for each tab, Fast Recruit's sections are each opened on their own; the Dashboard's long lists repeat)
INSET = (0, 0, 0, 0)
ENV = re.compile(r'env\(\s*safe-area-inset-(top|right|bottom|left)\s*(,[^()]*(\([^()]*\))?)?\)')


class Safe(sweep.Quiet):
    """Serves the app with this device's safe areas in place of env() (WebKit on a computer always answers 0)."""
    def do_GET(self):
        p = Path(self.translate_path(self.path))
        if p.is_dir(): p = p / 'index.html'
        if p.suffix not in ('.html', '.css', '.js') or not p.is_file(): return super().do_GET()
        v = dict(zip(('top', 'right', 'bottom', 'left'), INSET))
        b = ENV.sub(lambda m: f'{v[m[1]]}px', p.read_text(errors='surrogateescape')).encode(errors='surrogateescape')
        self.send_response(200); self.send_header('Content-Type', self.guess_type(str(p))); self.send_header('Content-Length', str(len(b)))
        self.send_header('Cache-Control', 'no-store'); self.end_headers()
        try: self.wfile.write(b)
        except OSError: pass


INIT = """(() => { try { Object.defineProperty(navigator, 'standalone', { get: () => true }); } catch (e) {}
  const W = window.__clk = new WeakSet(), A = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (t, f, o) { if (t === 'click' && f && this && this.nodeType === 1) W.add(this); return A.call(this, t, f, o); };
  let s = 7; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const css = '*,*::before,*::after{animation-duration:1ms!important;animation-delay:-1ms!important;animation-iteration-count:1!important;'
    + 'transition-duration:1ms!important;transition-delay:0s!important;caret-color:transparent!important;scroll-behavior:auto!important}'
    + 'html.__mt *,html.__mt *::before,html.__mt *::after{-webkit-text-fill-color:transparent!important;-webkit-text-stroke-color:transparent!important;text-shadow:none!important;text-decoration-color:transparent!important}'
    + 'html.__mt *::placeholder{-webkit-text-fill-color:transparent!important;color:transparent!important}'
    + 'html.__mt svg text,html.__mt svg tspan{fill:transparent!important;stroke:transparent!important}html.__mt [data-mclip]{background-image:none!important;background-color:transparent!important}';
  const add = () => { if (document.getElementById('__mst')) return; const st = document.createElement('style'); st.id = '__mst'; st.textContent = css; (document.head || document.documentElement).appendChild(st); };
  A.call(document, 'DOMContentLoaded', add); add(); })();"""

COLLECT = r"""() => {
  const W = innerWidth, H = innerHeight, T = [], X = [], ids = window.__mids || (window.__mids = { m: new WeakMap(), n: 0 });
  const idOf = e => { let i = ids.m.get(e); if (!i) ids.m.set(e, i = ++ids.n); return i; };
  // every same-origin document on screen, with how its pixels map onto the screen
  const docs = []; const addDoc = (d, ox, oy, s, fe, emu) => { docs.push({ d, w: d.defaultView, ox, oy, s, fe, emu });
    for (const f of d.querySelectorAll('iframe')) { let c; try { c = f.contentDocument; } catch (e) {} if (!c || !c.body) continue; const q = f.getBoundingClientRect(); if (q.width < 20 || q.height < 20) continue;
      if (f.checkVisibility && !f.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const k = q.width / (f.clientWidth || q.width); addDoc(c, ox + q.left * s, oy + q.top * s, s * k, f, emu || /emu|app_|hub_|panel/i.test((f.id || '') + ' ' + f.className + ' ' + (f.getAttribute('src') || ''))); } };
  addDoc(document, 0, 0, 1, null, false);
  const byDoc = new Map(docs.map(x => [x.d, x]));
  const hit = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return null; let e = document.elementFromPoint(x, y);
    for (let i = 0; e && e.tagName === 'IFRAME' && i < 4; i++) { let c; try { c = e.contentDocument; } catch (_) {} const D = c && byDoc.get(c); if (!D) return e; const n = D.d.elementFromPoint((x - D.ox) / D.s, (y - D.oy) / D.s); if (!n) return e; e = n; } return e; };
  const box = (D, q) => ({ l: D.ox + q.left * D.s, t: D.oy + q.top * D.s, r: D.ox + q.right * D.s, b: D.oy + q.bottom * D.s });
  const sel = e => { const one = x => x.tagName.toLowerCase() + (x.id ? '#' + x.id : '') + [...x.classList].filter(c => !/^(on|sel|active|cur|in|lit)$/.test(c)).slice(0, 2).map(c => '.' + c).join(''); let s = one(e), p = e.parentElement;
    for (let i = 0; p && i < 2 && !/#/.test(s.split(' > ')[0]); i++, p = p.parentElement) { if (p.tagName === 'BODY') break; s = one(p) + ' > ' + s; } return s; };
  const label = e => ((e.getAttribute('aria-label') || e.innerText || e.value || e.placeholder || e.title || (e.querySelector && e.querySelector('img') || {}).alt || '') + '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const shown = e => !e.checkVisibility || e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  // the part of the screen an element may show in: its clipping ancestors (hard = cannot be scrolled there), on each axis
  const clip = (D, e, self) => { const c = { l: 0, t: 0, r: W, b: H, hl: 0, hr: W, ht: -1e6, hb: 1e6, sx: false, sy: false }; let p = self ? e : e.parentElement, fixed = false;
    if (!self && D.w.getComputedStyle(e).position === 'fixed') p = null;
    for (; p && p !== D.d.documentElement; p = p.parentElement) { const cs = D.w.getComputedStyle(p); if (p === D.d.body && D.d.scrollingElement !== p) { if (cs.position === 'fixed') break; continue; }
      const ox = cs.overflowX, oy = cs.overflowY; if (ox !== 'visible' || oy !== 'visible') { const q = box(D, p.getBoundingClientRect());
        if (ox !== 'visible') { c.l = Math.max(c.l, q.l); c.r = Math.min(c.r, q.r); if ((ox === 'auto' || ox === 'scroll' || ox === 'hidden') && p.scrollWidth > p.clientWidth + 2 && ox !== 'hidden') c.sx = true; else if (!c.sx) { c.hl = Math.max(c.hl, q.l); c.hr = Math.min(c.hr, q.r); } }
        if (oy !== 'visible') { c.t = Math.max(c.t, q.t); c.b = Math.min(c.b, q.b); if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight + 2) c.sy = true; else if (!c.sy) { c.ht = Math.max(c.ht, q.t); c.hb = Math.min(c.hb, q.b); } } }
      if (cs.position === 'fixed') { fixed = true; break; } }
    if (!fixed && D.d.scrollingElement && D.d.scrollingElement.scrollHeight > D.w.innerHeight + 2) c.sy = true; return c; };

  // ---- tap targets
  const SEM = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[role=link],[role=switch],[role=checkbox],[role=radio],[role=menuitem],[role=option],[role=slider],[onclick]';
  const isT = new Set(), all = [];
  for (const D of docs) { const clk = D.w.__clk; for (const e of D.d.body.getElementsByTagName('*')) { if (e.tagName === 'IFRAME' || e.tagName === 'LABEL' && e.querySelector('input,button')) { if (e.tagName === 'LABEL') { isT.add(e); all.push([D, e, true]); } continue; }
      const m = e.matches(SEM); let ok = m; if (!ok) { ok = !!(clk && clk.has(e)); if (!ok && !e.closest('svg') ) { const c = D.w.getComputedStyle(e).cursor; if (c === 'pointer') { const p = e.parentElement; ok = !p || D.w.getComputedStyle(p).cursor !== 'pointer'; } } }
      if (ok && !(e.disabled) && !(e.tagName === 'INPUT' && e.closest('label'))) { isT.add(e); all.push([D, e, m]); } } }
  const owner = e => { while (e && !isT.has(e)) e = e.parentElement; return e; };
  for (const [D, e, sem] of all) { const q = e.getBoundingClientRect(); if (q.width < 1 || q.height < 1 && !e.children.length) continue; const b = box(D, q); if (b.r <= 0 || b.b <= 0 || b.l >= W || b.t >= H) continue; if (!shown(e)) continue;
    const c = clip(D, e), vl = Math.max(b.l, c.l), vr = Math.min(b.r, c.r), vt = Math.max(b.t, c.t), vb = Math.min(b.b, c.b); if (vr - vl < 2 || vb - vt < 2) continue;
    if ((vr - vl) * (vb - vt) < .5 * (b.r - b.l) * (b.b - b.t)) continue;   /* mostly scrolled away: measured when it is in view */
    if (!sem && (vr - vl) * (vb - vt) > .4 * W * H) continue;               /* a page that listens for taps is not a button */
    const own = (x, y) => { const h = hit(x, y); return !!h && owner(h) === e; };
    if (!sem && b.r - b.l >= 44 && b.b - b.t >= 44 && [...e.querySelectorAll('*')].some(k => isT.has(k))) continue;   /* a card or bar around its own buttons: only the gaps are left */
    let P = null, L, R, U, B, w = 0, h = 0; for (const [fx, fy] of [[.5, .5], [.3, .5], [.7, .5], [.5, .3], [.5, .7], [.15, .5], [.85, .5], [.2, .2], [.8, .2], [.2, .8], [.8, .8]]) { const x = vl + (vr - vl) * fx, y = vt + (vb - vt) * fy; if (!own(x, y)) continue;
      const go = (dx, dy) => { let n = 0; while (n < 60 && own(x + dx * (n + 1), y + dy * (n + 1))) n++; return n; }, l = go(-1, 0), r = go(1, 0), u = go(0, -1), d = go(0, 1);
      let ww = l + r + 1, hh = u + d + 1; if (l >= 60 || r >= 60) ww = Math.max(ww, Math.round(vr - vl)); if (u >= 60 || d >= 60) hh = Math.max(hh, Math.round(vb - vt));
      if (!P || Math.min(ww, hh) > Math.min(w, h)) { P = [x, y]; L = l; R = r; U = u; B = d; w = ww; h = hh; }
      if (Math.min(w, h) >= 44 || Math.min(b.r - b.l, b.b - b.t) < 44) break; }   /* (a big box partly covered: its best open part counts) */
    if (!P) continue;
    if (b.l < c.l - 1 || b.r > c.r + 1) w = Math.max(w, Math.round(b.r - b.l)); if (b.t < c.t - 1 || b.b > c.b + 1) h = Math.max(h, Math.round(b.b - b.t));
    /* half under a bar that stays put while the page scrolls: a small scroll clears it, so its own height counts */
    if (c.sy) for (const [y, cut] of [[P[1] - U - 1, P[1] - U > b.t + 2], [P[1] + B + 1, P[1] + B < b.b - 3]]) { if (!cut || h >= 44) continue; for (let k = hit(P[0], y); k && !k.contains(e); k = k.parentElement) if (k.ownerDocument.defaultView.getComputedStyle(k).position === 'fixed' || !e.closest('.layer') === !!k.closest('.layer')) { h = Math.max(h, Math.round(b.b - b.t)); break; } }
    T.push({ id: idOf(e), s: sel(e), n: label(e), w, h, bw: Math.round(b.r - b.l), bh: Math.round(b.b - b.t), x: L >= 60 ? vl : P[0] - L, y: U >= 60 ? vt : P[1] - U, x2: R >= 60 ? vr : P[0] + R + 1, y2: B >= 60 ? vb : P[1] + B + 1, emu: D.emu, sem }); }

  // ---- text
  // text showing through behind an open card (a fixed layer it is not part of lies on top) is not on offer: leave it out
  const behind = (e, l, t, r, b) => { let n = 0, k = 0; for (const f of [.2, .5, .8]) { const h = hit(l + (r - l) * f, (t + b) / 2); if (!h) continue; k++; if (h.contains(e) || e.contains(h)) continue;
    for (let p = h; p && p !== p.ownerDocument.body && !p.contains(e); p = p.parentElement) if (p.ownerDocument.defaultView.getComputedStyle(p).position === 'fixed' || p.getAttribute('role') === 'dialog') { n++; break; } } return k > 0 && n * 2 > k; };
  const kOf = new Map(); const K = (D, cs) => { const key = cs.fontFamily + '|' + cs.fontWeight + '|' + cs.fontStyle; let m = kOf.get(D.d); if (!m) kOf.set(D.d, m = new Map()); if (m.has(key)) return m.get(key);
    const p = D.d.createElement('span'); p.style.cssText = 'all:initial;position:fixed;left:0;top:0;visibility:hidden;white-space:nowrap;font-size:100px;line-height:normal'; p.style.fontFamily = cs.fontFamily; p.style.fontWeight = cs.fontWeight; p.style.fontStyle = cs.fontStyle; p.textContent = 'Hxg'; D.d.documentElement.appendChild(p);
    const r = D.d.createRange(); r.selectNodeContents(p); const k = r.getBoundingClientRect().height / 100 || 1.2; p.remove(); m.set(key, k); return k; };
  const turn = (D, e) => { let s = 1, rot = false; for (let p = e; p && p.nodeType === 1; p = p.parentElement) { const cs = D.w.getComputedStyle(p); if (cs.transform && cs.transform !== 'none') { const m = new DOMMatrix(cs.transform); if (Math.abs(m.b) > .02 || Math.abs(m.c) > .02 || Math.abs(m.m13) > .02) rot = true; s *= Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1; }
      if (cs.scale && cs.scale !== 'none') s *= parseFloat(cs.scale) || 1; if (cs.rotate && cs.rotate !== 'none') rot = true; if (cs.zoom && +cs.zoom && +cs.zoom !== 1) s *= +cs.zoom; } return { s, rot }; };
  for (const D of docs) { const g = new Map(), w = D.d.createTreeWalker(D.d.body, 4); let n; while (n = w.nextNode()) { if (!/[\p{L}\p{N}]/u.test(n.data)) continue; const p = n.parentElement; if (p && p.closest('svg') && p.closest('svg').getBoundingClientRect().width < 60) continue; /* (lettering drawn in an icon) */ if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION|TITLE|TEXTAREA)$/.test(p.tagName)) continue; if (!g.has(p)) g.set(p, []); g.get(p).push(n); }
    for (const i of D.d.querySelectorAll('input,textarea')) if (!/^(checkbox|radio|range|hidden|file|color)$/.test(i.type) && (i.value || i.placeholder)) g.set(i, null);
    for (const [e, ns] of g) { if (!shown(e)) continue; const cs = D.w.getComputedStyle(e); if (parseFloat(cs.fontSize) < 1) continue; const rs = [];
      if (ns) { const r = D.d.createRange(); for (const t of ns) { r.selectNodeContents(t); for (const q of r.getClientRects()) if (q.width > .5 && q.height > .5) rs.push(box(D, q)); } } else { const q = box(D, e.getBoundingClientRect()); rs.push(q); }
      if (!rs.length) continue; const c = clip(D, e, true), b = { l: Math.min(...rs.map(q => q.l)), t: Math.min(...rs.map(q => q.t)), r: Math.max(...rs.map(q => q.r)), b: Math.max(...rs.map(q => q.b)) };
      const vl = Math.max(b.l, c.l), vr = Math.min(b.r, c.r), vt = Math.max(b.t, c.t), vb = Math.min(b.b, c.b); if (vr - vl < 2 || vb - vt < 2) continue;
      if (behind(e, vl, vt, vr, vb)) continue; const tu = turn(D, e), k = K(D, cs); let fs = tu.rot || !ns ? parseFloat(cs.fontSize) * tu.s * D.s : Math.min(...rs.map(q => q.b - q.t)) / k;
      const part = (vr - vl) * (vb - vt) / ((b.r - b.l) * (b.b - b.t)), out = {};
      const mx = 2, my = Math.max(3, fs * .3);   /* (a line's box is taller than its letters) */
      if (part > .5) { const o = own => own; if (!c.sx && !tu.rot && b.r - b.l < W /* (longer than the screen: a ticker) */ && (b.l < c.hl - mx || b.r > c.hr + mx)) out.x = Math.round(Math.max(c.hl - b.l, b.r - c.hr)); if (!c.sy && !tu.rot && (b.t < c.ht - my || b.b > c.hb + my)) out.y = Math.round(Math.max(c.ht - b.t, b.b - c.hb));
        const bt = e.closest('button,a,[role=button]'); if (bt && ns && !tu.rot) { const q = box(D, bt.getBoundingClientRect()); if (q.r - q.l > 4 && (b.l < q.l - 2 || b.r > q.r + 2) && D.w.getComputedStyle(bt).backgroundColor !== 'rgba(0, 0, 0, 0)') out.btn = Math.round(Math.max(q.l - b.l, b.r - q.r)); } }
      if (ns && cs.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1) out.dots = e.scrollWidth - e.clientWidth;
      if (!ns && !e.value && e.placeholder) { const cv = document.createElement('canvas').getContext('2d'); cv.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; const n = cv.measureText(e.placeholder).width - (e.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)); if (n > 2) out.dots = Math.round(n); }
      if (cs.backgroundClip === 'text' || cs.webkitBackgroundClip === 'text') e.setAttribute('data-mclip', '');
      // next to the edge of a list that scrolls, letters fade out on purpose: no contrast reading there
      let edge = false; for (let p = e.parentElement; p && !edge && p !== D.d.documentElement; p = p.parentElement) { const o = D.w.getComputedStyle(p), q = box(D, p.getBoundingClientRect()), z = 48;
        if (/auto|scroll/.test(o.overflowX) && p.scrollWidth > p.clientWidth + 2) { const m = p.scrollLeft, n = p.scrollWidth - p.clientWidth - m; edge = m > 2 && b.l < q.l + z || n > 2 && b.r > q.r - z; }
        if (!edge && /auto|scroll/.test(o.overflowY) && p.scrollHeight > p.clientHeight + 2) { const m = p.scrollTop, n = p.scrollHeight - p.clientHeight - m; edge = m > 2 && b.t < q.t + z || n > 2 && b.b > q.b - z; } }
      let op = 1; for (let p = e; p; p = p.parentElement) op *= +D.w.getComputedStyle(p).opacity;
      X.push({ id: idOf(e), s: sel(e), n: ((ns ? ns.map(t => t.data).join(' ') : e.value || e.placeholder) || '').trim().replace(/\s+/g, ' ').slice(0, 60), fs: Math.round(fs * 10) / 10, wt: +cs.fontWeight || 400, col: cs.webkitTextFillColor || cs.color, op: Math.round(op * 100) / 100,
        rs: rs.map(q => [Math.max(q.l, c.l), Math.max(q.t, c.t), Math.min(q.r, c.r), Math.min(q.b, c.b)]).filter(q => q[2] - q[0] > 1 && q[3] - q[1] > 1).slice(0, 12), out, part: Math.round(part * 100) / 100, edge, emu: D.emu }); } }
  return { T, X, W, H, frames: docs.length - 1 }; }"""

SCROLLER = r"""(step) => { const W = innerWidth, H = innerHeight; let best = null, ba = .3 * W * H;
  let e = document.elementFromPoint(W * .55, H * .5); const seen = [];
  for (; e; e = e.parentElement) seen.push(e);
  for (const s of seen) { const root = s === document.scrollingElement || s === document.documentElement; const o = getComputedStyle(s).overflowY; if (!root && o !== 'auto' && o !== 'scroll') continue; if (s.scrollHeight < s.clientHeight + 24) continue;
    const q = s.getBoundingClientRect(), a = root ? W * H : (Math.min(q.right, W) - Math.max(q.left, 0)) * (Math.min(q.bottom, H) - Math.max(q.top, 0)); if (a > ba) { best = s; break; } }
  if (!best) return false; const t0 = best.scrollTop, h = Math.min(best.clientHeight, H * 3); best.scrollTop = t0 + h * .8; return best.scrollTop > t0 + 8; }"""


def lum(c):
    c = np.asarray(c, float) / 255; c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    return c @ np.array([.2126, .7152, .0722])


def ratio(a, b):
    a, b = float(lum(a)), float(lum(b)); return (max(a, b) + .05) / (min(a, b) + .05)


def contrast(A, B, run, S):
    """(shown, ratio): A = the screenshot, B = the same without text; run's boxes in CSS px, S device px per CSS px."""
    fg, bg, peak = [], [], 0
    for l, t, r, b in run['rs']:
        y0, y1, x0, x1 = max(0, int(t * S)), int(b * S) + 1, max(0, int(l * S)), int(r * S) + 1
        a, z = A[y0:y1, x0:x1].astype(float), B[y0:y1, x0:x1].astype(float)
        if not a.size or a.shape != z.shape: continue
        d = np.abs(a - z).max(axis=2); peak = max(peak, d.max()); fg.append((a.reshape(-1, 3), d.ravel())); bg.append(z.reshape(-1, 3))
    if peak < 10: return False, 0
    px = np.concatenate([f[0] for f in fg]); d = np.concatenate([f[1] for f in fg]); z = np.concatenate(bg)
    if (d > 10).mean() < .01: return False, 0
    m = d >= max(10, np.percentile(d[d > 10], 85)); r = np.median(z[m], axis=0); pix = ratio(np.median(px[m], axis=0), r)
    c = [float(v) for v in re.findall(r'[\d.]+', run['col'])]
    if len(c) >= 3 and run['col'].startswith('rgb'):
        al = (c[3] if len(c) > 3 else 1) * run['op']
        if al > 0:
            css = ratio(np.array(c[:3]) * al + r * (1 - al), r)
            if css > pix >= .7 * css: pix = css   # thin letters never reach their full colour in the picture: use the written colour
    return True, round(pix, 2)


class Meter:
    def __init__(self, page, size, out, shots):
        self.page, self.size, self.out, self.shots, self.screens = page, size, out, shots, []

    def grab(self): return self.page.screenshot(scale='device')

    def settle(self, tries, need):
        if not tries: return self.page.wait_for_timeout(250)
          # (a small quick picture is enough to see whether it still moves)
        small = lambda: self.page.screenshot(scale='css', type='jpeg', quality=40); last = small(); same = 0
        for _ in range(tries):
            self.page.wait_for_timeout(200); cur = small()
            same = same + 1 if cur == last else 0
            if same >= need: break
            last = cur

    def view(self, seen, first, app):
        p = self.page
        for f in p.frames:
            try: f.evaluate("() => document.querySelectorAll('video').forEach(v => v.pause())")
            except Exception: pass
        self.settle(*{'d': (1, 1), 'p': (5 if first else 0, 1), 'r': (12, 2)}[app[0]]); data = p.evaluate(COLLECT); a = self.grab()
        tog = "on => { const go = d => { d.documentElement.classList.toggle('__mt', on); for (const f of d.querySelectorAll('iframe')) { try { if (f.contentDocument) go(f.contentDocument); } catch (e) {} } }; go(document); }"
        p.evaluate(tog, True); p.wait_for_timeout(60); b = self.grab(); p.evaluate(tog, False)
        A, B = (np.asarray(Image.open(io.BytesIO(i)).convert('RGB')) for i in (a, b)); S = A.shape[1] / data['W']
        T = [t for t in data['T'] if ('t', t['id']) not in seen]; X = []
        for x in data['X']:
            if ('x', x['id']) in seen or x['part'] < .5: continue
            ok, r = contrast(A, B, x, S)
            if ok: x['cr'] = 21 if x['edge'] else r; X.append(x)
        seen |= {('t', t['id']) for t in T} | {('x', x['id']) for x in X}
        flat = None
        if first:   # share of the screen with nothing in it: 20px blocks of one flat colour
            g = A.astype(np.int16)[:, :, 1]; n = int(20 * S); h, w = g.shape[0] // n * n, g.shape[1] // n * n
            q = g[:h, :w].reshape(h // n, n, w // n, n); flat = round(float(((q.max(axis=(1, 3)) - q.min(axis=(1, 3))) <= 6).mean()) * 100)
        return T, X, flat, a, S

    def measure(self, name, app, views=None):
        try: self._measure(name, app, views or VIEWS[app.split('-')[0]])
        except Exception as e:
            print(f'  {self.size} {name}: {str(e).splitlines()[0][:160]}', flush=True); self.screens.append({'name': name, 'app': app, 'error': str(e)[:300]})

    def _measure(self, name, app, views):
        seen, T, X, flat, v, more = set(), [], [], None, 0, False
        while True:
            was = set(seen); t, x, f, img, S = self.view(seen, v == 0, app)
            if app[0] != 'd' and sum(i['cr'] < 4.4 for i in x) >= 4:   # many at once: a page still fading in on a busy machine? look again before believing it
                self.page.wait_for_timeout(1800); seen = was; t, x, f, img, S = self.view(seen, v == 0, app)
            T += t; X += x; flat = f if v == 0 else flat
            for i in t + x: i['v'] = v
            if self.shots: self.mark(name, v, img, S, t, x)
            v += 1
            if not self.page.evaluate(SCROLLER, 0): break
            if v >= views: more = True; break
            self.page.wait_for_timeout(250)
        zone = ZONES.get(self.size); r = {'name': name, 'app': app, 'views': v, 'more': more, 'flat': flat, 'targets': sum(not t['emu'] for t in T), 'runs': sum(not x['emu'] for x in X)}
        real = lambda L: [i for i in L if not i['emu']]
        hits = lambda b: zone and min(b[2], zone[1][2]) - max(b[0], zone[1][0]) > 4 and min(b[3], zone[1][3]) - max(b[1], zone[1][1]) > 4
        most = lambda b: (min(b[2], zone[1][2]) - max(b[0], zone[1][0])) * (min(b[3], zone[1][3]) - max(b[1], zone[1][1])) > .25 * (b[2] - b[0]) * (b[3] - b[1])
        tt = lambda t: {'s': t['s'], 'n': t['n'], 'w': t['w'], 'h': t['h'], 'box': f"{t['bw']}x{t['bh']}", 'at': [round(t['x']), round(t['y'])], 'v': t['v']}
        xx = lambda _i, **k: (lambda x: {'s': x['s'], 'n': x['n'], 'fs': x['fs'], 'at': [round(x['rs'][0][0]), round(x['rs'][0][1])] if x['rs'] else None, 'v': x['v'], **k})(_i)
        small = lambda n: sorted((t for t in real(T) if min(t['w'], t['h']) < n - .5), key=lambda t: t['w'] * t['h'])
        r['u44'] = [tt(t) for t in small(44)]; r['u28'] = [tt(t) for t in small(28)]
        tx = sorted(real(X), key=lambda x: x['fs']); r['min_text'] = tx[0]['fs'] if tx else None
        r['t11'] = [xx(x) for x in tx if x['fs'] < 10.95]; r['t13'] = [xx(x) for x in tx if x['fs'] < 12.95]
        need = lambda x: 3 if x['fs'] >= 17.9 or x['wt'] >= 700 else 4.5
        r['contrast'] = [xx(x, cr=x['cr'], need=need(x), wt=x['wt']) for x in sorted(real(X), key=lambda x: x['cr']) if x['cr'] < need(x) - .05]
        r['cut'] = [xx(x, **x['out']) for x in real(X) if x['out']]
        r['zone'] = [tt(t) for t in real(T) if t['v'] == 0 and hits((t['x'], t['y'], t['x2'], t['y2'])) and most((t['x'], t['y'], t['x2'], t['y2']))]
        r['zone_text'] = [xx(x) for x in real(X) if x['v'] == 0 and any(hits(q) for q in x['rs'])]
        r['emu'] = {'u44': sum(t['emu'] and min(t['w'], t['h']) < 43.5 for t in T), 't11': sum(x['emu'] and x['fs'] < 10.95 for x in X)}
        self.screens.append(r); print(f"  {self.size} {name}: {v} views, {len(r['u44'])}/{len(r['u28'])} small, text<11 {len(r['t11'])}, contrast {len(r['contrast'])}, cut {len(r['cut'])}", flush=True)

    def mark(self, name, v, img, S, T, X):
        im = Image.open(io.BytesIO(img)).convert('RGB'); d = ImageDraw.Draw(im)
        for t in T:
            m = min(t['w'], t['h'])
            if m < 43.5: d.rectangle([c * S for c in (t['x'], t['y'], t['x2'], t['y2'])], outline='red' if m < 27.5 else 'orange', width=3)
        for x in X:
            need = 3 if x['fs'] >= 17.9 or x['wt'] >= 700 else 4.5; c = 'magenta' if x['cr'] < need - .05 else 'deepskyblue' if x['fs'] < 10.95 else 'yellow' if x['out'] else None
            if c:
                for q in x['rs']: d.rectangle([k * S for k in q], outline=c, width=2)
        p = self.out / 'shots' / self.size; p.mkdir(parents=True, exist_ok=True); im.save(p / f"{re.sub(r'[^A-Za-z0-9.-]+', '_', name)}-{v}.jpg", quality=80)


MENU = "() => { const b = [...document.querySelectorAll('.shpn-rmn, .shpn-burger, #burger, .hero .brand .hbm')].find(e => { const q = e.getBoundingClientRect(); return q.width > 4 && q.right > 0 && q.left < innerWidth && (!e.checkVisibility || e.checkVisibility({ opacityProperty: true, visibilityProperty: true })); }); if (!b) return false; b.click(); return true; }"
DASH = [('home', None), ('menu', MENU), ('contacts', "() => shpcPage.open('calls')"), ('calendar', "() => shpcPage.open('cal')"), ('forum', "() => shpcPage.open('forum')"),
        ('doors', "() => shpcPage.open('doors')"), ('settings', '() => shpcSettings()'), ('notifications', '() => shpcAnn()'), ('whats-new', "() => shpcNotif('wn')"),
        ('resources', '() => shpcRes.open()'), ('account', '() => shpcAccount()'), ('search', '() => shpcSearch.open()')]


def run_size(pw, size, apps, want, out, shots):
    global INSET
    phone, INSET, scr = SIZES[size]; w, h = map(int, size.split('x')); B = sweep.BASE
    b = pw.webkit.launch(); kw = {'screen': {'width': scr[0], 'height': scr[1]}} if scr else {}
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, device_scale_factor=2, service_workers='block',
                        user_agent=sweep.UA_PHONE if phone else sweep.UA_IPAD, **kw)
    ctx.add_init_script(INIT); page = ctx.new_page(); page.set_default_timeout(45000); M = Meter(page, size, out, shots)
    def go(url, wait):
        nonlocal page
        for i in range(3):
            try: page.goto(B + url, timeout=60000); break
            except Exception:   # (a page that stopped answering: carry on in a new one)
                if i == 2: raise
                try: page.close()
                except Exception: pass
                page = M.page = ctx.new_page(); page.set_default_timeout(45000)
        page.wait_for_timeout(wait)
    sweep.sign_in(page); page.evaluate("() => { localStorage.setItem('shpc_pushask', '1'); }")
    try: tour(size, apps, want, go, M)
    except Exception as e: print(f'  {size}: stopped early: {str(e)[:200]}', flush=True); M.screens.append({'name': 'the rest', 'app': apps[-1] if apps[-1] != 'dash' else 'dash-dark', 'error': str(e)[:300]})
    b.close(); return M.screens


def tour(size, apps, want, go, M):
    if 'dash' in apps:
        for look in ('dark', 'light'):
            for nm, js in DASH:
                name = f'dash-{nm}'
                if not want(f'{name}-{look}'): continue
                M.page.evaluate("v => localStorage.setItem('shpc_theme', v)", look); go('index.html?pick&art', 2200)
                if js:
                    try: M.page.evaluate(f'({js})()'); M.page.wait_for_timeout(1300)
                    except Exception as e: print(f'  {size} {name}: did not open: {str(e)[:120]}', flush=True); continue
                M.measure(name, f'dash-{look}')
        M.page.evaluate("() => localStorage.setItem('shpc_theme', 'dark')")
    if 'pitch' in apps:
        go('pitch/index.html?art', 4000)
        if want('pitch-home'): M.measure('pitch-home', 'pitch')
        for p in M.page.evaluate("() => [...document.querySelectorAll('[id^=\"p-\"]')].map(e => e.id.slice(2)).filter(p => p !== 'home')"):
            if not want(f'pitch-{p}'): continue
            try:
                M.page.evaluate("p => { location.hash = '#go=' + p; }", p); M.page.wait_for_timeout(1300)
                tabs = M.page.evaluate("""() => [...document.querySelectorAll('#barRight button')].map(b => { const k = Object.keys(b.dataset).find(k => /tab$/i.test(k)); return k ? b.dataset[k] : null; }).filter(Boolean)""")
                M.measure(f'pitch-{p}', 'pitch', 2 if len(tabs) > 1 else None)
                for t in tabs[1:]:
                    M.page.evaluate("t => { const b = [...document.querySelectorAll('#barRight button')].find(b => Object.values(b.dataset).includes(t)); if (b) b.click(); }", t)
                    M.page.wait_for_timeout(1400); M.measure(f'pitch-{p}-{t}', 'pitch', 2)
            except Exception as e: print(f'  {size} pitch-{p}: {str(e)[:120]}', flush=True)
            M.page.evaluate("() => { location.hash = '#go=home'; }"); M.page.wait_for_timeout(400)
        if want('pitch-menu'): go('pitch/index.html?art', 3500); M.page.evaluate(MENU); M.page.wait_for_timeout(1200); M.measure('pitch-menu', 'pitch')
        if want('pitch-3d'): go('pitch/index.html?art#go=3d', 7000); M.measure('pitch-3d', 'pitch')
    if 'recruit' in apps:
        go('recruit/index.html?art', 5000); been = {}
        proto = json.loads((sweep.ROOT / 'recruit' / 'proto.json').read_text())
        for x in dict.fromkeys(sweep.slug(v['name']) for v in proto['artboards'].values() if v.get('name')):
            if not x or not want(f'recruit-{x}'): continue
            at = lambda: M.page.evaluate("() => { try { const a = FR.snapshot().at; return a.fn + ' ' + a.sid; } catch (e) { return ''; } }")
            for i in range(2):   # (a jump into another page can stop at its cover: ask again; then wait for the long scroll to arrive)
                M.page.evaluate("([a, i]) => { if (i) dispatchEvent(new Event('hashchange')); else location.hash = '#' + a; }", [x, i])
                try: M.page.wait_for_function("() => !window.FR || FR.snapshot().nav === 'idle'", timeout=8000)
                except Exception: pass
                last, same = None, 0
                for _ in range(16):
                    M.page.wait_for_timeout(400); cur = at(); same = same + 1 if cur == last else 0; last = cur
                    if same >= 3: break
            if last and 'undefined' not in last and last in been: print(f'  {size} recruit-{x}: same place as {been[last]} ({last})', flush=True); continue
            been[last] = f'recruit-{x}'; M.measure(f'recruit-{x}', 'recruit')
        if want('recruit-menu'): go('recruit/index.html?art', 4500); M.page.evaluate(MENU); M.page.wait_for_timeout(1200); M.measure('recruit-menu', 'recruit')


# ---- the summary ---------------------------------------------------------------------------------------------------------------
APPN = {'dash-dark': 'Dashboard (dark)', 'dash-light': 'Dashboard (light)', 'pitch': 'Fast Pitch', 'recruit': 'Fast Recruit'}
KEYS = ('u44', 'u28', 't11', 'contrast')


def key(i): return i['s'], re.sub(r'\d+', '#', i['n'])


def distinct(scr, k):
    """Each problem element once per app (a side bar button on 70 screens is one problem), with the screens it is on."""
    d = {}
    for s in scr:
        for i in s.get(k, []): d.setdefault(key(i), (i, []))[1].append(s['name'])
    return d


def load(out): return {p.stem: json.loads(p.read_text())['screens'] for p in sorted(out.glob('*x*.json'))}


def report(out, to, before=None):
    data = load(out); old = load(before) if before else {}; sizes = [s for s in SIZES if s in data]; L = ['# How every screen measures up', '',
        f"Measured {time.strftime('%Y-%m-%d %H:%M')} by `tools/sweep/measure.py`, in on-screen CSS px (after every zoom). Each cell: **tap targets under 44 / under 28 / text under 11px / contrast fails**. "
        'An element that repeats on many screens (menu button, side bar) counts once per app. Limits: Apple 44x44 default, 28x28 minimum, 11pt smallest text; contrast 4.5:1, or 3:1 for 18px+ or bold.', '', '## Scoreboard', '',
        '| App | ' + ' | '.join(sizes) + ' |', '|---' * (len(sizes) + 1) + '|']
    cell = lambda D, z, a, k: len(distinct([s for s in D.get(z, []) if s['app'] == a], k)) if any(s['app'] == a for s in D.get(z, [])) else None
    for a, n in APPN.items():
        if not any(s['app'] == a for z in sizes for s in data[z]): continue
        row = []
        for z in sizes:
            v = [cell(data, z, a, k) for k in KEYS]; o = [cell(old, z, a, k) for k in KEYS]
            row.append('-' if v[0] is None else ' / '.join(f'{p} > {q}' if p is not None and p != q else str(q) for p, q in zip(o, v)))
        L.append(f'| {n} | ' + ' | '.join(row) + ' |')
    L += ['', 'Also: smallest text px · text under 13 · cut-off text · controls under the system clock / status bar (Duo) · average share of the first screenful that is flat empty colour', '', '| App | ' + ' | '.join(sizes) + ' |', '|---' * (len(sizes) + 1) + '|']
    for a, n in APPN.items():
        row = []
        for z in sizes:
            S = [s for s in data[z] if s['app'] == a and 'error' not in s]
            row.append('-' if not S else f"{min((s['min_text'] for s in S if s['min_text']), default='-')} · {len(distinct(S, 't13'))} · {len(distinct(S, 'cut'))} · {len(distinct(S, 'zone')) if z in ZONES else '-'} · {round(sum(s['flat'] or 0 for s in S) / len(S))}%")
        if any(c != '-' for c in row): L.append(f'| {n} | ' + ' | '.join(row) + ' |')
    score = lambda s: 3 * len(s['u28']) + len(s['u44']) + 2 * len(s['t11']) + 2 * len(s['contrast']) + 3 * len(s['cut']) + 4 * len(s['zone'])
    q = lambda i: f"`{i['s']}`" + (f" \"{i['n'][:34]}\"" if i['n'] else '')
    for z in sizes:
        S = [s for s in data[z] if 'error' not in s]; L += ['', f'## {z}', '']
        for a, n in APPN.items():
            A = [s for s in S if s['app'] == a]
            if not A: continue
            L += [f'### {n}', '', 'Worst screens (all elements on the screen, repeats included):', '', '| Screen | <44 | <28 | smallest text | <11 | <13 | contrast | cut off | under clock | empty |', '|---|---|---|---|---|---|---|---|---|---|']
            for s in sorted(A, key=score, reverse=True)[:8]:
                L.append(f"| {s['name']} | {len(s['u44'])} | {len(s['u28'])} | {s['min_text']} | {len(s['t11'])} | {len(s['t13'])} | {len(s['contrast'])} | {len(s['cut'])} | {len(s['zone'])} | {s['flat']}% |")
            L.append('')
            for k, t, f in (('u28', 'Tap targets under 28', lambda i: f"{i['w']}x{i['h']}"), ('u44', 'Tap targets 28 to 44', lambda i: f"{i['w']}x{i['h']}"), ('t11', 'Text under 11', lambda i: f"{i['fs']}px"),
                            ('contrast', 'Contrast', lambda i: f"{i['cr']}:1 ({i['fs']}px)"), ('cut', 'Cut-off text', lambda i: ', '.join(f"{ {'x': 'past the side by', 'y': 'past top/bottom by', 'btn': 'outside its button by', 'dots': 'ends in ... , hidden'}[j]} {i[j]}px" for j in ('x', 'y', 'btn', 'dots') if j in i)),
                            ('zone', 'Controls under the ' + ZONES.get(z, ('', 0))[0], lambda i: f"at {i['at'][0]},{i['at'][1]}")):
                d = [v for v in distinct(A, k).values() if k != 'u44' or min(v[0]['w'], v[0]['h']) >= 27.5]
                if not d: continue
                worst = {'contrast': lambda v: v[0]['cr'], 't11': lambda v: v[0]['fs'], 'u28': lambda v: v[0]['w'] * v[0]['h'], 'u44': lambda v: -len(v[1])}.get(k, lambda v: -len(v[1]))
                L.append(f'- **{t}: {len(d)}.** ' + '; '.join(f"{q(i)} {f(i)} on {on[0]}{f' +{len(on) - 1}' if len(on) > 1 else ''}" for i, on in sorted(d, key=worst)[:8]))
            L.append('')
    bad = [f"- {z} {s['name']}: {s['error'][:120]}" for z in sizes for s in data[z] if 'error' in s]
    if bad: L += ['', '## Not measured', ''] + bad
    to.parent.mkdir(parents=True, exist_ok=True); to.write_text('\n'.join(L) + '\n'); print('\n'.join(L[:20])); print('wrote', to)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--only', choices=['dash', 'pitch', 'recruit']); ap.add_argument('--match', default=''); ap.add_argument('--sizes', default=','.join(SIZES))
    ap.add_argument('--root'); ap.add_argument('--out', default='/tmp/measure'); ap.add_argument('--md', default=None)
    ap.add_argument('--port', type=int, default=8931); ap.add_argument('--shots', action='store_true'); ap.add_argument('--report', action='store_true'); ap.add_argument('--before')
    a = ap.parse_args(); out = Path(a.out); out.mkdir(parents=True, exist_ok=True); before = Path(a.before) if a.before else None
    if a.report: return report(out, Path(a.md), before)
    if a.root: sweep.ROOT = Path(a.root).resolve()
    sweep.PORT = a.port; sweep.Quiet = Safe; srv = sweep.serve(); apps = [a.only] if a.only else ['dash', 'pitch', 'recruit']
    with sync_playwright() as pw:
        for size in a.sizes.split(','):
          for app in apps:   # (saved after each app; a part measured again keeps the rest of that size's numbers)
            t0 = time.time(); S = run_size(pw, size, [app], lambda s: a.match.lower() in s.lower(), out, a.shots); f = out / f'{size}.json'
            if f.exists():
                new = {(s['app'], s['name']) for s in S}; S = [s for s in json.loads(f.read_text())['screens'] if ((s['app'], s['name']) not in new if a.match else s['app'].split('-')[0] != app)] + S
            f.write_text(json.dumps({'size': size, 'at': time.strftime('%Y-%m-%d %H:%M'), 'root': str(sweep.ROOT), 'screens': S}, indent=1)); print(f'{size}: {len(S)} screens, {round((time.time() - t0) / 60, 1)} min', flush=True)
    srv.shutdown(); report(out, Path(a.md), before)


if __name__ == '__main__':
    main()
