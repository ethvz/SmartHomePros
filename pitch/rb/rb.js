/* Fast Pitch pages rebuilt from live pieces (Ethan, 2026-12-27): AI Technologies + its pop-ups, Vivint Gives Back, Military, Social,
   Smart Lock (Highlights, Colors), myQ Garage (Highlights) and Vivint App Highlights. They used to be full-page pictures of the old
   Fast Pitch with tap spots on top. Loaded just before the page's main script: everything here runs when that script calls it.
   Pictures: assets/rb/. Look: the Packages page's gray tiles (rb.css). */
window.RB = (() => {
  const A = 'assets/rb/', V = '?v=1';
  const q = (s, r = document) => r.querySelector(s), qa = (s, r = document) => [...r.querySelectorAll(s)];
  const svg = (p, sw = 1.75) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const IPH = '<i class="iph-b b1"></i><i class="iph-b b2"></i><i class="iph-b b3"></i><i class="iph-b b4"></i><i class="iph-b b5"></i><i class="iph-f"></i><i class="iph-di"></i>';

  /* ---------- AI Technologies: the wheel (Ethan 2026-12-27: "a wheel like it was before, but just rebuilt with a smooth AI looking animation in the middle").
     Twelve photo bubbles on a ring in their groups' colours (order: clockwise from the top), the moving light in the middle. aiLay() places it for every screen ---------- */
  const AIG = { p: ['Personal <br>Detection', '#a9f5dc'], c: ['Cameras', '#05e5af'], o: ['Object <br>Detection', '#ff8736'], s: ['Sound <br>Detection', '#ff66cc'], t: ['Thermostat', '#ff4d5e'] };
  const AIR = [['vprotect', 'p'], ['comfort', 't'], ['sound', 's'], ['package', 'o'], ['vehicle', 'o'], ['aivideo', 'c'], ['holiday', 'c'], ['homehighlights', 'c'], ['person', 'p'], ['faces', 'p'], ['spotlight', 'p'], ['deter', 'p']];
  const AIL = { p: 10.5, c: 7.5, o: 3.5, s: 2, t: 1 };   /* (where on the ring each group's name sits, in bubbles) */
  const AIN = { person: 'Person Detection', faces: 'Familiar Faces', spotlight: 'Spotlight Tracking', deter: 'Smart Deter', vprotect: 'Vehicle Protect', homehighlights: 'Home Highlights',
    holiday: 'Holiday Approach Chimes', aivideo: 'AI Video Search', vehicle: 'Vehicle Detection', package: 'Package Detection', sound: 'Smoke/CO Sound Detection', comfort: 'Smart Comfort' };
  const AIY = { person: '66%', faces: '24%', spotlight: '16%', deter: '50%', vprotect: '46%', homehighlights: '40%', holiday: '20%', aivideo: '52%', vehicle: '88%', package: '52%', sound: '74%', comfort: '28%' };
  const aiImg = k => `assets/ai_${k}.webp?v=${k === 'vehicle' ? 177 : 176}`;
  function aiPage() { const box = q('#aiTiles'), pg = q('#p-ai');
    box.innerHTML = `<svg class="aiw-r" aria-hidden="true"></svg><div class="aiw-c"><canvas aria-hidden="true"></canvas><h2>Vivint AI<br>Technologies</h2></div>`
      + AIR.map(([k, g], i) => `<button class="aitl" data-ai="${k}" style="--i:${i};--c:${AIG[g][1]}"><img src="${aiImg(k)}" alt="" style="object-position:50% ${AIY[k]}"><b>${AIN[k]}</b></button>`).join('')
      + `<div class="aiw-g">${Object.entries(AIG).map(([g, [n, c]]) => `<span data-g="${g}" style="--c:${c}">${n}</span>`).join('')}</div>`;
    const cv = q('canvas', box), cx = cv.getContext('2d'); let R = 0, SY = 1, raf = 0, last = '';
    function lay() { const W = box.offsetWidth, H = box.offsetHeight, r = document.documentElement.classList; if (!W || !H) return;
      const m = r.contains('pp') ? 'pp' : r.contains('ipp') ? 'ipp' : box.closest('#stage.phl') ? 'phl' : 'l', key = [W, H, m].join(); if (key === last) return; last = key;
      const leg = m === 'pp' ? 96 : m === 'ipp' ? 60 : 0, B = { l: 142, ipp: 176, pp: 136, phl: 112 }[m], h = H - leg, X = W / 2, Y = h / 2, ry0 = (h - B) / 2;
      const rx = m === 'l' ? Math.min(ry0, 380) : m === 'phl' ? ry0 * 2 : (W - B) / 2, ry = m === 'l' ? rx : m === 'ipp' ? Math.min(ry0, rx * 1.16) : m === 'pp' ? Math.min(ry0, rx * 2.05) : ry0;
      /* even spacing along the ring, whatever its shape */
      const at = a => [X + rx * Math.cos(a), Y + ry * Math.sin(a)], N = 1440, A0 = -Math.PI / 2 + (m === 'l' || m === 'ipp' ? .08 : 0), L = [0]; for (let i = 1; i <= N; i++) { const p = at(A0 + (i - 1) / N * 2 * Math.PI), z = at(A0 + i / N * 2 * Math.PI); L.push(L[i - 1] + Math.hypot(z[0] - p[0], z[1] - p[1])); }
      const ang = u => { const d = ((u % 12) + 12) % 12 / 12 * L[N]; let i = 0; while (L[i + 1] < d) i++; return A0 + (i + (d - L[i]) / (L[i + 1] - L[i] || 1)) / N * 2 * Math.PI; };
      box.dataset.m = m; box.style.setProperty('--b', B + 'px');
      qa('.aitl', box).forEach((e, i) => { const [x, y] = at(ang(i)); e.style.left = (x - B / 2).toFixed(1) + 'px'; e.style.top = (y - B / 2).toFixed(1) + 'px'; });
      const sv = q('.aiw-r', box); sv.setAttribute('viewBox', `0 0 ${W} ${H}`);
      sv.innerHTML = AIR.map(([k, g], i) => { const n = AIR[(i + 1) % 12]; if (g === 't' || n[1] === 't') return ''; const c = AIG[g === 'o' && n[1] === 'c' ? 'c' : g][1], a = ang(i), z = ang(i + 1), P = []; for (let j = 0; j <= 14; j++) { let d = z - a; while (d < 0) d += 2 * Math.PI; P.push(at(a + d * j / 14).map(v => v.toFixed(1)).join(' ')); } return `<path d="M${P.join('L')}" stroke="${c}"/>`; }).join('');
      const out = m === 'l' || m === 'phl'; qa('.aiw-g span', box).forEach(e => { if (!out) { e.style.cssText = `--c:${AIG[e.dataset.g][1]}`; return; }
        const a = ang(m === 'phl' ? { p: 9, t: 1.35, s: 2.1, o: 3.6, c: 7.5 }[e.dataset.g] : AIL[e.dataset.g]), k = B / 2 + 26, x = X + (rx + k) * Math.cos(a), y = Y + (ry + k) * Math.sin(a), l = Math.cos(a) < 0; Object.assign(e.style, { left: l ? 'auto' : x.toFixed(1) + 'px', right: l ? (W - x).toFixed(1) + 'px' : 'auto', top: y.toFixed(1) + 'px', textAlign: l ? 'right' : 'left' }); });
      const gap = m === 'l' ? 26 : m === 'ipp' ? 30 : 14, c = q('.aiw-c', box); R = Math.min(rx, ry) - B / 2 - gap; SY = m === 'pp' ? 1.32 : 1; if (m === 'phl') R = ry0 - B / 2 - 8;
      Object.assign(c.style, { left: X - R * 1.1 + 'px', top: Y - R * 1.1 * SY + 'px', width: R * 2.2 + 'px', height: R * 2.2 * SY + 'px' }); c.style.setProperty('--r', R + 'px');
      const k = Math.min(2, (devicePixelRatio || 1) * (box.getBoundingClientRect().width / W || 1)); cv.width = Math.round(R * 2.2 * k); cv.height = Math.round(R * 2.2 * SY * k); cv.__k = k; draw(performance.now()); }
    /* the moving light: a bright ring whose threads peel off to the inside and flow around, like silk; about 6,000 short lines a frame */
    const TH = 44, PT = 132, COS = [], SIN = []; for (let j = 0; j <= PT; j++) { COS.push(Math.cos(j / PT * 2 * Math.PI)); SIN.push(Math.sin(j / PT * 2 * Math.PI)); }
    function draw(now) { if (!R) return; const t = now / 1000, k = cv.__k; cx.setTransform(k, 0, 0, k, cv.width / 2, cv.height / 2); cx.clearRect(-R * 1.2, -R * 1.2 * SY, R * 2.4, R * 2.4 * SY); cx.globalCompositeOperation = 'lighter'; cx.lineJoin = 'round';
      const D = [], F = []; for (let j = 0; j <= PT; j++) { const a = j / PT * 2 * Math.PI, u = .5 + .5 * Math.sin(a - t * .26 + .7 * Math.sin(a + t * .19)), v = .5 + .5 * Math.sin(2 * a + t * .31 + 1.3); D.push(.60 * u * u * u + .26 * v * v * (1 - u)); F.push(.5 + .5 * Math.sin(a * 2 - t * .4)); }
      const ga = t * .22, G = o => { const g = cx.createLinearGradient(-R * Math.cos(ga), -R * SY * Math.sin(ga), R * Math.cos(ga), R * SY * Math.sin(ga)); g.addColorStop(0, `rgba(5,229,175,${o})`); g.addColorStop(.5, `rgba(120,244,255,${o})`); g.addColorStop(1, `rgba(40,140,255,${o})`); return g; };
      for (let i = TH; i >= 0; i--) { const s = i / TH; cx.beginPath(); for (let j = 0; j <= PT; j++) { const a = j / PT * 2 * Math.PI, r = R * (1 - s * D[j] + .018 * s * Math.sin(3 * a + t * .7 + s * 6) * F[j]); const x = r * COS[j], y = r * SIN[j] * SY; j ? cx.lineTo(x, y) : cx.moveTo(x, y); }
        cx.closePath(); cx.strokeStyle = G((.42 * Math.pow(1 - s, 1.5) + .07).toFixed(3)); cx.lineWidth = 1.15; cx.stroke(); }
      for (const [w, o] of [[R * .075, .07], [R * .035, .14], [R * .014, .55]]) { cx.beginPath(); cx.ellipse(0, 0, R, R * SY, 0, 0, 2 * Math.PI); cx.strokeStyle = G(o); cx.lineWidth = w; cx.stroke(); }
      const hx = Math.cos(t * .5), hy = Math.sin(t * .5), hg = cx.createRadialGradient(R * hx, R * SY * hy, 0, R * hx, R * SY * hy, R * .95); hg.addColorStop(0, 'rgba(255,255,255,.95)'); hg.addColorStop(1, 'rgba(255,255,255,0)'); cx.beginPath(); cx.ellipse(0, 0, R, R * SY, 0, 0, 2 * Math.PI); cx.strokeStyle = hg; cx.lineWidth = R * .013; cx.stroke(); }
    const loop = n => { draw(n); raf = requestAnimationFrame(loop); };
    const run = () => { const on = pg.classList.contains('on') && !document.hidden; if (on) lay(); if (on && !raf && !still()) raf = requestAnimationFrame(loop); if ((!on || still()) && raf) { cancelAnimationFrame(raf); raf = 0; } };
    new MutationObserver(run).observe(pg, { attributes: true, attributeFilter: ['class'] }); document.addEventListener('visibilitychange', run); new ResizeObserver(lay).observe(box); run(); }
  /* the pop-up: photo and products on one side, the words on the other */
  const PIC = p => /Spotlight/.test(p) ? 'ocspot' : /Outdoor/.test(p) ? 'ocp' : /Doorbell/.test(p) ? 'dbcp' : /Indoor/.test(p) ? 'icp' : 'therm';
  const aiCard = (k, v) => `<div class="aic" role="dialog" aria-label="${v.t}"><div class="aic-s"><div class="aic-l"><img class="aic-im${k === 'faces' ? ' top' : ''}" src="${aiImg(k)}" alt=""><div class="aic-p"><h6>${v.p.length > 1 ? 'Products' : 'Product'}</h6><div>${
      v.p.map(p => `<span><i><img src="assets/cat/${PIC(p)}.webp?v=176" alt=""></i>${p}</span>`).join('')}</div></div></div>
    <div class="aic-r"><h2>${v.t}</h2>${v.tag ? '<em>Patented Technology</em>' : ''}<p class="q">${v.q}</p><h6>What the feature does${v.star ? '*' : ''}</h6><p>${v.d}</p><h6>The AI element</h6><p>${v.a}</p>${v.star ? '<small>*Only available with Premium Video</small>' : ''}</div></div>
    <button class="rb-x" data-close="m-ai" aria-label="Close">${svg('<path d="M6 6l12 12M18 6L6 18"/>', 2)}</button></div>`;

  /* ---------- Vivint Gives Back ---------- */
  const GI = { heart: '<path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21c.8-4 3.8-6.2 7.5-6.2s6.7 2.2 7.5 6.2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l2.5 2.5"/>', cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M14 9.5h-2.6a1.3 1.3 0 0 0 0 2.6h1.2a1.3 1.3 0 0 1 0 2.6H10M12 8.5v1M12 14.7v1"/>' };
  const GS = [['heart', 530310, '', '', 'People Impacted'], ['user', 73223, '', '', 'Volunteers'], ['clock', 331945, '', '', 'Hours'], ['cash', 35, '$', 'M', 'Raised']];
  const num = (s, n) => s[2] + Math.round(n).toLocaleString('en-US') + s[3];
  function givesPage() { const pg = q('#p-gives'); if (!pg) return;
    pg.innerHTML = `<div class="rbp gvb"><div class="gvb-t"><svg class="gvb-h" viewBox="0 0 48 44" aria-hidden="true"><path d="M2 2h15l7 7L9 24.500A13 13 0 0 1 2 13z"/><path d="M12 27.500L33 5.500A11 11 0 0 1 46 16c0 4-1.500 6.500-4 9L24 43z"/></svg><h2>$35M<br>Donated</h2></div>
      <div class="gvb-ph"><img src="${A}gives.webp${V}" alt=""></div>
      <div class="gvb-g"><h3>Vivint Gives Back at a glance</h3><div>${GS.map((s, i) => `<section style="--i:${i}">${svg(GI[s[0]], 1.6)}<b data-g="${i}">${num(s, s[1])}</b><span>${s[4]}</span></section>`).join('')}</div></div></div>`;
    let on = false, raf = 0; const els = qa('[data-g]', pg);
    const end = () => { cancelAnimationFrame(raf); els.forEach((e, i) => e.textContent = num(GS[i], GS[i][1])); };
    new MutationObserver(() => { const o = pg.classList.contains('on'); if (o === on) return; on = o; end(); if (!o || still()) return; const t0 = performance.now();
      const f = t => { const k = Math.min(1, Math.max(0, (t - t0) / 1300)), e = 1 - Math.pow(1 - k, 3); els.forEach((x, i) => x.textContent = num(GS[i], GS[i][1] * e)); if (k < 1) raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); })
      .observe(pg, { attributes: true, attributeFilter: ['class'] }); }

  /* ---------- Military: the arrow leads to the policy and steps aside once the page is scrolled ---------- */
  /* the Military photo runs to every edge of the screen: how far the page sits in from it (side bar hidden, upright iPad), in the page's own units */
  function bleed(pg) { const st = q('#stage'), sc = pg.parentElement, f = () => { const a = st.getBoundingClientRect(), b = sc.getBoundingClientRect(), k = b.width / sc.offsetWidth; if (!k || !pg.offsetWidth || st.classList.contains('phl')) { ['l', 'r', 't'].forEach(e => pg.style.setProperty('--b' + e, '0px')); return; }
      const l = b.left + pg.offsetLeft * k; [['l', l - a.left], ['r', a.right - l - pg.offsetWidth * k], ['t', b.top + pg.offsetTop * k - a.top]].forEach(([e, v]) => pg.style.setProperty('--b' + e, Math.max(0, v / k).toFixed(1) + 'px')); };
    new ResizeObserver(f).observe(st); new MutationObserver(f).observe(pg, { attributes: true, attributeFilter: ['class'] }); new MutationObserver(() => pg.classList.contains('on') && setTimeout(f, 60)).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] }); f(); }
  function militaryPage() { const pg = q('#p-military'), m = pg && q('.ml', pg), b = pg && q('.mlh-dn', pg); if (!m || !b) return;
    bleed(pg);
    m.addEventListener('scroll', () => pg.classList.toggle('dn', m.scrollTop > 30), { passive: true });
    b.addEventListener('click', () => { const r = q('.mlh', m).offsetHeight; m.scrollTo({ top: r - 60, behavior: still() ? 'auto' : 'smooth' }); });
    new MutationObserver(() => { if (!pg.classList.contains('on') && m.scrollTop) m.scrollTop = 0; }).observe(pg, { attributes: true, attributeFilter: ['class'] }); }

  /* ---------- Social: Vivint's four pages, each in a phone; a tap opens the real one ---------- */
  const NET = { fb: '<path fill="currentColor" d="M24 12a12 12 0 1 0-13.900 11.900v-8.400H7.100V12h3V9.400c0-3 1.800-4.700 4.500-4.700 1.300 0 2.700.2 2.700.2v3h-1.500c-1.500 0-2 .9-2 1.900V12h3.400l-.5 3.500h-2.900v8.400A12 12 0 0 0 24 12z"/>',
    ig: '<g fill="none" stroke="currentColor" stroke-width="2.200"><rect x="2" y="2" width="20" height="20" rx="6"/><circle cx="12" cy="12" r="4.800"/></g><circle cx="17.700" cy="6.300" r="1.400" fill="currentColor"/>',
    tt: '<path fill="currentColor" d="M16.600 1h-4v15.200a3.300 3.300 0 1 1-3.300-3.300c.3 0 .7.1 1 .2V9a7.400 7.400 0 1 0 6.300 7.300V8.500A9.300 9.300 0 0 0 22 10.300v-4A5.400 5.400 0 0 1 16.600 1z"/>',
    yt: '<path fill="currentColor" fill-rule="evenodd" d="M23.500 6.500a3 3 0 0 0-2.100-2.100C19.500 3.900 12 3.900 12 3.900s-7.500 0-9.400.5A3 3 0 0 0 .5 6.500 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.500 3 3 0 0 0 2.100 2.100c1.900.5 9.400.5 9.400.5s7.500 0 9.400-.5a3 3 0 0 0 2.100-2.100A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.500zM9.600 15.500v-7l6.200 3.500z"/>' };
  const SOC = [['fb', 'Facebook', 'Vivint', 'https://www.facebook.com/VivintHome/'], ['ig', 'Instagram', '@vivint', 'https://www.instagram.com/vivint/'], ['tt', 'TikTok', '@vivint', 'https://www.tiktok.com/@vivint'], ['yt', 'YouTube', '@vivint', 'https://www.youtube.com/@vivint']];
  function socialPage() { const pg = q('#p-social'); if (!pg) return;   /* (captures of Vivint's public pages, taken 2026-12-27, in the same drawn iPhone as everywhere; the pictures work offline, only the link needs a connection) */
    pg.innerHTML = `<div class="rbp soc"><h2>Connect with us.</h2><div class="soc-g">${SOC.map(([k, n, h, u], i) => `<a class="sot" href="${u}" target="_blank" rel="noopener" draggable="false" aria-label="Open Vivint on ${n}" style="--i:${i}"><span class="so-n"><svg viewBox="0 0 24 24" aria-hidden="true">${NET[k]}</svg><span><b>${n}</b><small>${h}</small></span></span><span class="so-p"><span class="so-ph iph"><span class="dch so-s"><span class="lkp-s"><b>9:41</b><i></i></span><img src="${A}so_${k}.webp${V}" alt="" draggable="false"></span>${IPH}</span></span></a>`).join('')}</div></div>`; }

  /* ---------- product sections ---------- */
  const plain = t => t.replace(/<br>/g, ' ');   /* (tile names and icons: LV in index.html) */
  const NOTE = { 0: 'Requires Playback & Premium Video', 1: 'Requires Playback & Premium Video', 2: 'Requires Playback & Premium Video', 5: 'Coming Soon' };
  const list = set => `<div class="rb-list">${set.map(([ic, t], i) => `<button data-prsub="${i}">${LSV(ic, 28)}<span>${plain(t)}</span></button>`).join('')}</div>`;
  const frame = (cls, set, media) => `<div class="rb-col"><h2 class="rb-h"></h2>${list(set)}</div><div class="rb-m ${cls}">${media}</div>`;
  /* the lock's phone: the real app's screens, out of Fast Pitch's own Vivint App (assets/appemu, built from Ethan's recordings of the app; pictures ka_*), one a step: before, moving, after */
  const LKS = [['open', 'locking', 'armed'], ['armed', 'unlocking', 'open'], ['l0', 'l1', 'l2']];
  const LKPH = `<div class="lkd-ph iph"><div class="dch lkp">${[...new Set(LKS.flat())].map(n => `<img data-s="${n}" src="${A}ka_${n}.webp${V}" alt="">`).join('')}<u class="lkdot"></u></div>${IPH}</div>`;
  const LKD = `<div class="lkd"><div class="lkd-k"><img src="${A}k_off.webp${V}" alt=""><img class="lit" src="${A}k_on.webp${V}" alt=""><u class="lkdot"></u></div>
    <div class="lkd-i"><img src="${A}k_in.webp${V}" alt=""><img class="red" src="${A}k_red.webp${V}" alt=""><span><img src="${A}k_lever.webp${V}" alt=""></span></div>${LKPH}</div>
    <div class="lka iph"><div class="dch"><span class="lkp-s"><b>9:41</b><i></i></span>${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(n => `<img data-n="${n}" src="${A}sa_${n}.webp${V}" alt="">`).join('')}</div>${IPH}</div>`;
  const COL = [['bronze', 'Bronze'], ['nickel', 'Nickel'], ['brass', 'Brass'], ['black', 'Matte Black']];
  const SEC = {
    'app:phone': () => frame('one', LV.app, `<div class="rb-ph iph">${APPF.map((n, i) => `<img class="iph-st" data-i="${i}" ${i ? 'data-src' : 'src'}="${A}app_${i}.webp${V}" alt="">`).join('')}${IPH}</div>`),
    'garage:garage': () => frame('one', LV.gph, `<div class="gaw-p"><img src="${A}q_hub.webp${V}" alt=""><img src="${A}q_sensor.webp${V}" alt=""></div><div class="rb-ph iph">${[1, 2, 3].map(i => `<img class="iph-st" data-i="${i}" src="assets/p/g${i - 1}s.webp?v=1" alt="">`).join('')}<video muted playsinline loop preload="none"></video>${IPH}</div>`),
    'lock:lock': () => frame('lk', LV.lock, LKD),
    'lock:colors': () => `<div class="rb-f"><h2 class="rb-t">Colors</h2><div class="cot-g">${COL.map(([k, n], i) => `<div class="cot" style="--i:${i}"><img src="${A}c_${k}.webp${V}" alt=""><b>${n}</b></div>`).join('')}</div></div>` };
  const has = (id, t) => !!SEC[id + ':' + t];
  const html = (id, t) => `<div class="psec rb rb-${id}-${t}" data-t="${t}" data-vis="0">${SEC[id + ':' + t]()}</div>`;
  const names = { 'app:phone': i => [APPF[i], NOTE[i]], 'garage:garage': i => i ? [plain(LV.gph[i][1])] : ['Worry Free Garage Control', 'Works with all major brands of garage door openers manufactured after 1993 that have standard safety sensors'], 'lock:lock': i => [plain(LV.lock[i][1])] };
  const live = sec => sec.isConnected && sec.dataset.vis === '1' && !!sec.closest('.page.on');
  function clip(v, src, sec, end) { if (!v) return;
    if (!src) { v.pause(); v.classList.remove('rdy'); if (v.__s) { v.removeAttribute('src'); v.load(); v.__s = ''; } return; }
    if (!live(sec)) { v.pause(); return; }   /* (nothing loads until the section is on the screen) */
    if (v.__s !== src) { v.__s = src; v.classList.remove('rdy'); v.src = src; v.onplaying = () => v.classList.add('rdy'); v.ontimeupdate = end ? () => { if (v.currentTime > end) v.currentTime = 0; } : null; }
    v.play().catch(() => {}); }
  /* the lock's demo: a tap, the bolt turns, the light and the app follow; loops while it is on the screen */
  let LT = 0, LK = null;
  const stopLock = () => { clearTimeout(LT); LT = 0; LK = null; };
  function lockRun(sec, m) { const d = q('.lkd', sec); if (!d) return; const key = m + ':' + (live(sec) ? 1 : 0); if (LK && LK.d === d && LK.key === key) return; stopLock(); LK = { d, key };
    d.dataset.m = m; const start = m === 1, set = (l, b) => { d.classList.toggle('lkd-l', l); d.classList.toggle('lkd-b', !!b); const n = (LKS[m] || LKS[0])[b ? 1 : l === start ? 0 : 2]; qa('.lkp>img', d).forEach(e => e.classList.toggle('on', e.dataset.s === n)); };
    const kd = q('.lkd-k .lkdot', d), pd = q('.lkp .lkdot', d), hide = () => { kd.classList.remove('on', 'tap'); pd.classList.remove('on', 'tap'); };
    const sa = n => qa('.lka img', sec).forEach(e => e.classList.toggle('on', +e.dataset.n === n)); sa(m === 3 && still() ? 8 : 0);
    hide(); set(start); d.classList.toggle('lkd-k1', m === 0); if (!live(sec)) return; if (still()) { set(!start); return; }
    const at = (el, x, y) => { el.style.left = x + '%'; el.style.top = y + '%'; el.classList.add('on'); }, tap = el => { el.classList.remove('tap'); void el.offsetWidth; el.classList.add('tap'); };
    const S = []; const step = (ms, f) => S.push([ms, f]);
    if (m === 3) { for (let n = 1; n < 9; n++) step(1500, () => sa(n)); step(3200, () => sa(0)); }   /* Smart Actions: making one in the real app, step by step (screens from the app's own recording) */
    else { step(900, () => { hide(); });
    if (m === 0) { step(700, () => at(kd, 50, 12.500)); step(320, () => tap(kd)); }
    if (m === 1) { step(100, () => d.classList.add('lkd-k1')); [[20.500, 25.200], [35.300, 25.200], [50, 25.200], [64.800, 25.200]].forEach(([x, y]) => { step(480, () => at(kd, x, y)); step(170, () => tap(kd)); }); }
    if (m === 2) { step(700, () => at(pd, 41, 73.400)); step(320, () => tap(pd)); }
    step(420, () => set(start, 1)); step(260, () => { hide(); d.classList.add('lkd-turn'); set(!start, 1); }); step(950, () => set(!start)); step(2700, () => { d.classList.remove('lkd-turn'); set(start); if (m === 1) d.classList.remove('lkd-k1'); }); }
    let i = 0; const me = LK; const go = () => { if (LK !== me || !d.isConnected) return; const [ms, f] = S[i]; LT = setTimeout(() => { if (LK !== me) return; f(); i = (i + 1) % S.length; go(); }, ms); }; go(); }
  function render(sec, id, t, st) { const k = id + ':' + t, i = (st && st.sub) | 0;
    if (!sec.__rb) { sec.__rb = 1; new MutationObserver(() => render(sec, id, t, PR.st[t])).observe(sec, { attributes: true, attributeFilter: ['data-vis'] }); }
    if (!names[k]) return; const [h, n] = names[k](i), H = q('.rb-h', sec);
    if (H.dataset.i !== String(i)) { const put = () => { H.innerHTML = `${h}${n ? `<small>${n.replace('&', '&amp;')}</small>` : ''}`; H.classList.remove('swap'); }; if (H.dataset.i && !still()) { H.classList.add('swap'); clearTimeout(H.__t); H.__t = setTimeout(put, 140); } else put(); H.dataset.i = i; }
    qa('.rb-list button', sec).forEach((b, j) => { b.classList.toggle('on', j === i); b.setAttribute('aria-pressed', j === i); });
    const v = live(sec); qa('.rb-ph>.iph-st', sec).forEach(x => { if (x.dataset.src && (v || +x.dataset.i === i)) { x.src = x.dataset.src; delete x.dataset.src; } x.classList.toggle('on', +x.dataset.i === i); });
    if (k === 'garage:garage') sec.classList.toggle('dev', !i), clip(q('.rb-ph>video', sec), i === 2 ? 'assets/p/gp1.mp4?v=176' : '', sec, 3.3);   /* (the recording moves on to the next screen after 3.4 s) */
    if (k === 'lock:lock') { sec.classList.toggle('sa', i === 3); lockRun(sec, i); } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopLock(); else { const s = q('#prScroll .rb-lock-lock'); if (s && typeof PR !== 'undefined' && PR.id === 'lock') render(s, 'lock', 'lock', PR.st.lock); } });
  return { aiPage, aiCard, givesPage, militaryPage, socialPage, has, html, render, AIN };
})();
