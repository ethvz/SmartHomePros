/* iPad portrait (html.ipp) behaviour: brand group. Only act when document.documentElement.classList.contains("ipp"). */
(() => {
  const D = document, H = D.documentElement, $ = (s, r = D) => r.querySelector(s), $$ = (s, r = D) => [...r.querySelectorAll(s)];
  const ipp = () => H.classList.contains('ipp');
  /* keep the yard-sign scroller on the right slide after the height changes (rotation) */
  const signFix = () => { const sc = $('#p-sign .sgn-sc'); if (sc && typeof signHouse !== 'undefined') { const y = signHouse ? sc.clientHeight : 0; if (Math.abs(sc.scrollTop - y) > 2) sc.scrollTop = y; } };

  const lay = () => { if (!ipp()) return; signFix(); };
  addEventListener('resize', () => setTimeout(lay, 90));
  addEventListener('orientationchange', () => setTimeout(lay, 260));
  lay(); setTimeout(lay, 500);
})();
