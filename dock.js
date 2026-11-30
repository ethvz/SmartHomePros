/* Smart Home Pros: the editor dock, shared by Fast Pitch and Fast Recruit.
   One frosted-glass pill with Edit layout and Screens. Drag it by the six dots to anywhere on the screen; it stays
   there (in both apps) until it's moved again. It only shows for editors (when the app's own Edit layout button would),
   and hides while editing or while the screen preview is open. The chevron tucks it away to the nearest side edge,
   leaving a small pull tab: tap the tab or pull it in to bring the pill back (the tab also slides up and down the edge).
   It starts tucked away (just the pull tab) until someone brings it out; after that their choice is remembered.
   Script tag options: data-app="connect" names the page for Screens (else window.SHPC.app, else the folder);
   data-free: until it is moved by hand, the tab picks the lowest stretch of the right edge with no control under it. */
(function () {
  if (/[?&]sim=/.test(location.search) || window.__shpcDock) return; window.__shpcDock = 1;
  const ME = document.currentScript, SRC = (ME && ME.src) || '';
  const APP = (window.SHPC && window.SHPC.app) || (ME && ME.dataset.app) || (/\/pitch\//.test(location.pathname) ? 'pitch' : 'recruit');
  const FREE = !!(ME && ME.hasAttribute('data-free'));
  const SCREENS = SRC ? new URL('screens.html', SRC).href : '../screens.html';   // screens.html sits next to dock.js
  const KEY = 'shpc_dock', M = 10;   // M: the closest it may sit to a screen edge (inside the safe area)
  const css = `
#lyBtn,#lySimBtn{display:none!important}
#shpcDock{position:fixed;left:0;top:0;z-index:9000;display:none;align-items:center;height:48px;padding:4px 5px 4px 3px;border-radius:24px;
  background:linear-gradient(180deg,rgba(255,255,255,.16),rgba(255,255,255,.06)),rgba(22,24,26,.38);
  -webkit-backdrop-filter:blur(26px) saturate(1.8);backdrop-filter:blur(26px) saturate(1.8);
  box-shadow:inset 0 0 0 1px rgba(255,255,255,.16),inset 0 1px 0 rgba(255,255,255,.22),0 12px 34px rgba(0,0,0,.38);
  font:500 14px/1 'Vivint Sans',-apple-system,Helvetica,Arial,sans-serif;color:#fff;-webkit-user-select:none;user-select:none;
  opacity:0;transform:translate3d(var(--x,0px),var(--y,0px),0) scale(.94);transition:opacity .28s ease,transform .32s cubic-bezier(.2,.8,.2,1),box-shadow .25s}
#shpcDock.on{display:flex}
#shpcDock.in{opacity:1;transform:translate3d(var(--x,0px),var(--y,0px),0)}
#shpcDock.drag{transition:opacity .28s ease,box-shadow .25s;transform:translate3d(var(--x,0px),var(--y,0px),0) scale(1.04);
  box-shadow:inset 0 0 0 1px rgba(255,255,255,.22),inset 0 1px 0 rgba(255,255,255,.26),0 22px 50px rgba(0,0,0,.5)}
#shpcDock .grip{width:30px;height:40px;display:grid;place-items:center;cursor:grab;touch-action:none;border-radius:20px;color:rgba(255,255,255,.62)}
#shpcDock.drag .grip{cursor:grabbing;color:#fff}
#shpcDock .grip svg{width:12px;height:20px;fill:currentColor}
#shpcDock button{position:relative;height:40px;padding:0 14px 0 11px;border:0;border-radius:20px;background:none;color:#fff;font:inherit;display:flex;align-items:center;gap:8px;cursor:pointer;white-space:nowrap;transition:background .2s,transform .15s}
#shpcDock button svg{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
#shpcDock button::after{content:"";position:absolute;inset:-4px 0}
#shpcDock button:active{transform:scale(.95);background:rgba(255,255,255,.16)}
#shpcDock button:focus-visible{outline:2px solid #fff;outline-offset:-2px}
@media (hover:hover){#shpcDock button:hover{background:rgba(255,255,255,.12)}#shpcDock .grip:hover{color:#fff}}
#shpcDock i.sep{width:1px;height:22px;background:rgba(255,255,255,.2);margin:0 2px}
body.ly-on #shpcDock,body.shpc-scr #shpcDock{opacity:0!important;pointer-events:none}
#shpcDock button.min{width:36px;padding:0;justify-content:center;color:rgba(255,255,255,.7)}
#shpcDock button.min svg{width:16px;height:16px}
#shpcDock.min{opacity:0!important;pointer-events:none;transform:translate3d(var(--mx,0px),var(--y,0px),0) scale(.9)!important}
#shpcTab{position:fixed;top:0;z-index:9000;width:24px;height:64px;display:none;touch-action:none;cursor:pointer;
  background:linear-gradient(180deg,rgba(255,255,255,.18),rgba(255,255,255,.07)),rgba(22,24,26,.5);
  -webkit-backdrop-filter:blur(26px) saturate(1.8);backdrop-filter:blur(26px) saturate(1.8);
  box-shadow:inset 0 0 0 1px rgba(255,255,255,.16),0 8px 24px rgba(0,0,0,.35);
  transition:transform .34s cubic-bezier(.2,.8,.2,1),opacity .25s ease;opacity:0}
#shpcTab::after{content:"";position:absolute;top:20px;bottom:20px;width:4px;border-radius:2px;background:rgba(255,255,255,.75)}
#shpcTab.l{left:env(safe-area-inset-left,0px);border-radius:0 16px 16px 0;transform:translate3d(-30px,var(--ty,0px),0)}
#shpcTab.r{right:env(safe-area-inset-right,0px);border-radius:16px 0 0 16px;transform:translate3d(30px,var(--ty,0px),0)}
#shpcTab.l::after{left:8px} #shpcTab.r::after{right:8px}
#shpcTab:active::after,#shpcTab.drag::after{background:#fff}
#shpcTab::before{content:"";position:absolute;top:0;bottom:0;width:36px}#shpcTab.l::before{left:0}#shpcTab.r::before{right:0}
@media (prefers-reduced-motion:reduce){#shpcDock,#shpcTab{transition-duration:.01s}}
#shpcTab.on{display:block}
@media (max-height:500px){#shpcTab{height:44px}#shpcTab::after{top:12px;bottom:12px}}
#shpcTab.in{opacity:1;transform:translate3d(0,var(--ty,0px),0)}
#shpcTab.drag{transition:opacity .25s ease}
body.ly-on #shpcTab,body.shpc-scr #shpcTab{opacity:0!important;pointer-events:none}
#shpcScr{position:fixed;inset:0;z-index:9600;background:#070908;display:none}
#shpcScr.open{display:block}
#shpcScr iframe{width:100%;height:100%;border:0;display:block}`;
  const GRIP = '<svg viewBox="0 0 12 20"><circle cx="3" cy="3" r="1.7"/><circle cx="9" cy="3" r="1.7"/><circle cx="3" cy="10" r="1.7"/><circle cx="9" cy="10" r="1.7"/><circle cx="3" cy="17" r="1.7"/><circle cx="9" cy="17" r="1.7"/></svg>';
  const EDIT = '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';
  const MIN = '<svg viewBox="0 0 24 24"><path d="M14 6l-6 6 6 6"/></svg>';
  const SCR = '<svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="12" height="15" rx="2"/><rect x="16.5" y="8" width="5" height="9" rx="1.5"/><path d="M7.5 17.5h2"/></svg>';

  function boot() {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const d = document.createElement('div'); d.id = 'shpcDock'; d.setAttribute('role', 'toolbar'); d.setAttribute('aria-label', 'Editor');
    d.innerHTML = '<span class="grip" title="Drag to move" aria-label="Move">' + GRIP + '</span>'
      + '<button type="button" data-a="edit">' + EDIT + 'Edit layout</button><i class="sep"></i>'
      + '<button type="button" data-a="scr">' + SCR + 'Screens</button>'
      + '<button type="button" class="min" data-a="min" aria-label="Tuck away" title="Tuck away">' + MIN + '</button>';
    document.body.appendChild(d);
    const tab = document.createElement('div'); tab.id = 'shpcTab'; tab.setAttribute('role', 'button'); tab.setAttribute('aria-label', 'Show the editor tools'); document.body.appendChild(tab);
    const scr = document.createElement('div'); scr.id = 'shpcScr'; document.body.appendChild(scr);

    /* position: kept as a fraction of the room left around the pill, so it lands in the same spot on every size */
    let fx = 0.5, fy = 0.86, x = 0, y = 0, mini = true, auto = FREE;   // first time: tucked away; the pill comes out bottom centre, clear of the bottom bars
    try { const p = JSON.parse(localStorage.getItem(KEY)); if (p && isFinite(p.x) && isFinite(p.y)) { fx = p.x; fy = p.y; mini = !!p.m; auto = FREE && !!p.a; } } catch (e) {}
    if (auto) fx = 1;
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ x: +fx.toFixed(4), y: +fy.toFixed(4), m: mini ? 1 : 0, a: auto ? 1 : 0 })); } catch (er) {} };
    const TH = () => tab.offsetHeight || (innerHeight <= 500 ? 44 : 64);
    const room = () => { const w = d.offsetWidth || 260, h = d.offsetHeight || 48, vv = window.visualViewport;
      const W = vv ? vv.width : innerWidth, H = vv ? vv.height : innerHeight;
      return { x0: M, y0: M, x1: Math.max(M, W - w - M), y1: Math.max(M, H - h - M) }; };
    const place = () => { const R = room(); x = R.x0 + fx * (R.x1 - R.x0); y = R.y0 + fy * (R.y1 - R.y0);
      d.style.setProperty('--x', Math.round(x) + 'px'); d.style.setProperty('--y', Math.round(y) + 'px'); tuck(); };
    /* tucked away: the pill slides off past the nearer side, a pull tab waits at that edge, level with it */
    const tuck = () => { const W = window.visualViewport ? visualViewport.width : innerWidth, w = d.offsetWidth || 260, left = fx < 0.5;
      d.style.setProperty('--mx', (left ? -w - 24 : W + 24) + 'px'); tab.classList.toggle('l', left); tab.classList.toggle('r', !left);
      tab.style.setProperty('--ty', Math.round(y + (d.offsetHeight || 48) / 2 - TH() / 2) + 'px');
      const sw = d.querySelector('button.min svg'); if (sw) sw.style.transform = left ? '' : 'scaleX(-1)'; };
    /* data-free: the lowest stretch of the right edge (above the bottom margin, below the header) with nothing to tap under the tab */
    const HIT = 'button,a[href],input,select,textarea,[role=button],[role=tab],[role=link],.card,.wg';
    const freeSpot = (air, mb) => { const vv = window.visualViewport, W = vv ? vv.width : innerWidth, H = vv ? vv.height : innerHeight, th = TH();
      const hit = (px, py) => document.elementsFromPoint(px, py).some(n => n !== tab && !d.contains(n) && n.closest && n.closest(HIT) && !n.closest('#shpcDock,#shpcTab'));
      const clear = ty => { const ys = []; for (let py = ty - air; py < ty + th + air; py += 6) ys.push(py); ys.push(ty + th + air);
        for (const py of ys) { if (py < 0 || py >= H) continue; for (const px of [W - 24 - air, W - 14, W - 3]) if (hit(px, py)) return false; } return true; };
      for (let ty = Math.round(H - th - mb); ty >= M + 64; ty -= 4) if (clear(ty)) return ty;
      return null; };
    const autoPlace = () => { if (!auto || !d.classList.contains('on')) return; let ty = freeSpot(8, M); if (ty == null) ty = freeSpot(2, 4); if (ty == null) return;   // 8px of air; on a crowded phone landscape, 2px
      const R = room(), h = d.offsetHeight || 48; fx = 1; fy = R.y1 > R.y0 ? Math.min(1, Math.max(0, (ty + TH() / 2 - h / 2 - R.y0) / (R.y1 - R.y0))) : 0.5; place();
      const want = Math.round(ty) + 'px'; if (mini && Math.abs(parseFloat(tab.style.getPropertyValue('--ty')) - ty) > 1) tab.style.setProperty('--ty', want); };
    let aT = 0; const autoSoon = (ms) => { if (!auto) return; clearTimeout(aT); aT = setTimeout(autoPlace, ms); };
    const settled = () => { try { return Promise.all(document.getAnimations().filter(an => { const t = an.effect && an.effect.getComputedTiming(); return an.playState === 'running' && t && isFinite(t.endTime); }).map(an => an.finished.catch(() => {}))); } catch (e) { return Promise.resolve(); } };
    const autoSettled = () => { if (auto) settled().then(() => autoSoon(60)); };   // again once the page's entrance animations are over
    let shownAt = 0; document.addEventListener('animationend', () => { if (auto && shownAt && performance.now() - shownAt < 10000) autoSoon(120); }, true);   // and as the page's entrance finishes
    const setMini = (m) => { mini = m; tuck(); d.classList.toggle('min', m);
      if (m) { tab.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => tab.classList.add('in'))); }
      else { tab.classList.remove('in'); setTimeout(() => { if (!mini) tab.classList.remove('on'); }, 340); }
      save(); };
    addEventListener('resize', () => { place(); autoSoon(350); setTimeout(autoSettled, 400); }); window.visualViewport && visualViewport.addEventListener('resize', place);

    /* drag by the six dots */
    const grip = d.querySelector('.grip'); let drag = null;
    grip.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); drag = { id: e.pointerId, dx: e.clientX - x, dy: e.clientY - y }; d.classList.add('drag');
      try { grip.setPointerCapture(e.pointerId); } catch (er) {} });
    const move = e => { if (!drag || e.pointerId !== drag.id) return; e.preventDefault(); const R = room();
      x = Math.min(R.x1, Math.max(R.x0, e.clientX - drag.dx)); y = Math.min(R.y1, Math.max(R.y0, e.clientY - drag.dy));
      fx = R.x1 > R.x0 ? (x - R.x0) / (R.x1 - R.x0) : 0.5; fy = R.y1 > R.y0 ? (y - R.y0) / (R.y1 - R.y0) : 0.5;
      d.style.setProperty('--x', Math.round(x) + 'px'); d.style.setProperty('--y', Math.round(y) + 'px'); };
    const up = e => { if (!drag || e.pointerId !== drag.id) return; drag = null; d.classList.remove('drag'); auto = false; tuck(); save(); };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
    ['click', 'touchstart'].forEach(t => grip.addEventListener(t, e => e.stopPropagation(), { passive: false }));

    /* the pull tab: tap it or pull it inward to bring the pill back; slide it along the edge to move it */
    let tg = null;
    tab.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); tg = { id: e.pointerId, x0: e.clientX, y0: e.clientY, y: y, mv: false }; tab.classList.add('drag'); try { tab.setPointerCapture(e.pointerId); } catch (er) {} });
    tab.addEventListener('pointermove', e => { if (!tg || e.pointerId !== tg.id) return; const dx = (tab.classList.contains('l') ? 1 : -1) * (e.clientX - tg.x0), dy = e.clientY - tg.y0;
      if (dx > 28) { tg = null; tab.classList.remove('drag'); setMini(false); return; }
      if (Math.abs(dy) > 6) tg.mv = true; if (!tg.mv) return; const R = room(); y = Math.min(R.y1, Math.max(R.y0, tg.y + dy)); fy = R.y1 > R.y0 ? (y - R.y0) / (R.y1 - R.y0) : 0.5;
      d.style.setProperty('--y', Math.round(y) + 'px'); tuck(); });
    const tup = e => { if (!tg || e.pointerId !== tg.id) return; const t = tg; tg = null; tab.classList.remove('drag'); if (t.mv) auto = false; if (!t.mv && e.type === 'pointerup') setMini(false); else save(); };
    tab.addEventListener('pointerup', tup); tab.addEventListener('pointercancel', tup);
    ['click', 'touchstart'].forEach(t => tab.addEventListener(t, e => e.stopPropagation(), { passive: false }));

    /* the buttons hand off to each app's own editor */
    d.addEventListener('click', e => { const b = e.target.closest('button[data-a]'); if (!b) return; e.stopPropagation();
      if (b.dataset.a === 'min') { setMini(true); return; }
      if (b.dataset.a === 'edit') { const lb = document.getElementById('lyBtn'); lb && lb.click(); }
      else { if (!scr.firstChild) { const f = document.createElement('iframe'); f.src = SCREENS + '?app=' + APP + (location.hash ? '&go=' + encodeURIComponent(location.hash.slice(1)) : ''); f.title = 'Screen preview'; scr.appendChild(f); }
        scr.classList.add('open'); document.body.classList.add('shpc-scr'); } });
    addEventListener('message', e => { if (e.data && (e.data.frSim === 'close' || e.data.shpcScr === 'close')) { scr.classList.remove('open'); scr.innerHTML = ''; document.body.classList.remove('shpc-scr'); } });

    /* show it only for editors: follow the app's own Edit layout button */
    let sT = 0; const sync = () => { const lb = document.getElementById('lyBtn'), on = !!(lb && lb.classList.contains('show'));
      if (on && auto && !d.classList.contains('on') && performance.now() < 2400) { clearTimeout(sT); sT = setTimeout(sync, 2400 - performance.now()); return; }   // let the page's entrance settle before picking the spot
      if (on && !d.classList.contains('on')) { d.classList.add('on'); place(); autoPlace(); d.classList.toggle('min', mini); if (mini) tab.classList.add('on'); shownAt = performance.now(); autoSettled(); requestAnimationFrame(() => requestAnimationFrame(() => { d.classList.add('in'); if (mini) tab.classList.add('in'); })); }
      else if (!on && d.classList.contains('on')) { d.classList.remove('on', 'in'); tab.classList.remove('on', 'in'); } };
    let obs = null; const hook = () => { const lb = document.getElementById('lyBtn'); if (lb && !obs) { obs = new MutationObserver(sync); obs.observe(lb, { attributes: true, attributeFilter: ['class'] }); } sync(); return !!lb; };
    if (!hook()) { const t = setInterval(() => { if (hook()) clearInterval(t); }, 400); setTimeout(() => clearInterval(t), 20000); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
