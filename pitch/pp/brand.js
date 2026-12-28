/* iPhone portrait (html.pp) behaviour: brand group. Only act when document.documentElement.classList.contains("pp"). */
(() => {
  const D = document, H = D.documentElement, $ = (s, r = D) => r.querySelector(s), $$ = (s, r = D) => [...r.querySelectorAll(s)];
  const pp = () => H.classList.contains('pp');
  const st = $('#stage'), scr = $('#screen');

  /* Brand sections sit at the stage's left edge in pp. #screen is offset by --gx (negative in pp), so measure it
     instead of assuming, in case the shell group moves #screen. */
  const offset = () => { if (!st || !scr) return; st.style.setProperty('--brx', (-scr.offsetLeft) + 'px'); };

  /* Safe area at the top, in stage px (the stage is scaled to the screen) */
  const probe = D.createElement('div'); probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top,0px);pointer-events:none;visibility:hidden';
  D.body.appendChild(probe);
  const safe = () => { if (!st) return; const k = st.getBoundingClientRect().width / (st.offsetWidth || 600) || 1;
    st.style.setProperty('--brsat', Math.round(probe.offsetHeight / k) + 'px'); };

  /* ===== Yard sign: cut-out sign over a soft backdrop (the photo sign is far wider than an upright screen) ===== */
  const s1 = $('#p-sign .sgn-s');
  if (s1 && !$('.sgn-pp', s1)) s1.insertAdjacentHTML('beforeend', '<img class="sgn-pp" src="assets/ph/sign_r.webp?v=229" alt="" draggable="false">');

  /* keep the sign scroller on the right slide after a height change */
  const signFix = () => { const sc = $('#p-sign .sgn-sc'); if (sc && typeof signHouse !== 'undefined') sc.scrollTop = signHouse ? sc.clientHeight : 0; };

  const lay = () => { offset(); safe(); };
  let was = pp();
  addEventListener('resize', () => setTimeout(() => { lay(); if (pp() !== was) { was = pp(); signFix(); } else if (pp()) signFix(); }, 80));
  addEventListener('orientationchange', () => setTimeout(lay, 250));

  /* re-run when a brand page opens */
  const watch = (el, fn) => el && new MutationObserver(() => { if (el.classList.contains('on')) fn(); }).observe(el, { attributes: true, attributeFilter: ['class'] });
  ['#p-about', '#p-gives', '#p-military', '#p-map', '#p-sign', '#p-history', '#p-install', '#p-awards', '#p-videos'].forEach(s => watch($(s), lay));
  lay(); requestAnimationFrame(lay);
})();
