/* Fast Pitch pages rebuilt from live pieces (Ethan, 2026-12-27): AI Technologies + its pop-ups, Vivint Gives Back, Military, Social,
   Smart Lock (Highlights, Colors), myQ Garage (Garage, App) and Vivint App Highlights. They used to be full-page pictures of the old
   Fast Pitch with tap spots on top. Loaded just before the page's main script: everything here runs when that script calls it.
   Pictures: assets/rb/. Look: the Packages page's gray tiles (rb.css). */
window.RB = (() => {
  const A = 'assets/rb/', V = '?v=1';
  const q = (s, r = document) => r.querySelector(s), qa = (s, r = document) => [...r.querySelectorAll(s)];
  const svg = (p, sw = 1.75) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const IPH = '<i class="iph-b b1"></i><i class="iph-b b2"></i><i class="iph-b b3"></i><i class="iph-b b4"></i><i class="iph-b b5"></i><i class="iph-f"></i><i class="iph-di"></i>';

  /* ---------- AI Technologies: twelve tiles in the old wheel's groups ---------- */
  const AIG = [['Personal Detection', '#a9f5dc', ['person', 'faces', 'spotlight', 'deter', 'vprotect']], ['Cameras', '#05e5af', ['homehighlights', 'holiday', 'aivideo']],
    ['Object Detection', '#ff8736', ['vehicle', 'package']], ['Sound Detection', '#ff66cc', ['sound']], ['Thermostat', '#ff4d5e', ['comfort']]];
  const AIN = { person: 'Person Detection', faces: 'Familiar Faces', spotlight: 'Spotlight Tracking', deter: 'Smart Deter', vprotect: 'Vehicle Protect', homehighlights: 'Home Highlights',
    holiday: 'Holiday Approach Chimes', aivideo: 'AI Video Search', vehicle: 'Vehicle Detection', package: 'Package Detection', sound: 'Smoke/CO Sound Detection', comfort: 'Smart Comfort' };
  const AIY = { person: '66%', faces: '24%', spotlight: '16%', deter: '50%', vprotect: '46%', homehighlights: '40%', holiday: '20%', aivideo: '52%', vehicle: '88%', package: '52%', sound: '74%', comfort: '28%' };
  const aiImg = k => `assets/ai_${k}.webp?v=${k === 'vehicle' ? 177 : 176}`;
  function aiPage() { let i = 0;
    q('#aiTiles').innerHTML = '<h2>Vivint AI Technologies</h2>' + AIG.map(([g, c, ks]) => ks.map(k => `<button class="aitl" data-ai="${k}" style="--i:${i++};--c:${c}"><span class="aitl-im"><img src="${aiImg(k)}" alt="" style="object-position:50% ${AIY[k]}"></span><b>${AIN[k]}</b><small>${g}</small></button>`).join('')).join(''); }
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
  function militaryPage() { const pg = q('#p-military'), m = pg && q('.ml', pg), b = pg && q('.mlh-dn', pg); if (!m || !b) return;
    m.addEventListener('scroll', () => pg.classList.toggle('dn', m.scrollTop > 30), { passive: true });
    b.addEventListener('click', () => { const r = q('.mlh', m).offsetHeight; m.scrollTo({ top: r - 60, behavior: still() ? 'auto' : 'smooth' }); });
    new MutationObserver(() => { if (!pg.classList.contains('on') && m.scrollTop) m.scrollTop = 0; }).observe(pg, { attributes: true, attributeFilter: ['class'] }); }

  /* ---------- Social: one tile a network, the numbers and posts from the old picture's phones ---------- */
  const NET = { fb: '<path fill="currentColor" d="M24 12a12 12 0 1 0-13.900 11.900v-8.400H7.100V12h3V9.400c0-3 1.800-4.700 4.500-4.700 1.300 0 2.700.2 2.700.2v3h-1.500c-1.500 0-2 .9-2 1.900V12h3.400l-.5 3.500h-2.900v8.400A12 12 0 0 0 24 12z"/>',
    ig: '<g fill="none" stroke="currentColor" stroke-width="2.200"><rect x="2" y="2" width="20" height="20" rx="6"/><circle cx="12" cy="12" r="4.800"/></g><circle cx="17.700" cy="6.300" r="1.400" fill="currentColor"/>',
    tt: '<path fill="currentColor" d="M16.600 1h-4v15.200a3.300 3.300 0 1 1-3.300-3.300c.3 0 .7.1 1 .2V9a7.400 7.400 0 1 0 6.300 7.300V8.500A9.300 9.300 0 0 0 22 10.300v-4A5.400 5.400 0 0 1 16.600 1z"/>',
    yt: '<path fill="currentColor" fill-rule="evenodd" d="M23.500 6.500a3 3 0 0 0-2.100-2.100C19.500 3.900 12 3.900 12 3.900s-7.500 0-9.400.5A3 3 0 0 0 .5 6.500 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.500 3 3 0 0 0 2.100 2.100c1.900.5 9.400.5 9.400.5s7.500 0 9.400-.5a3 3 0 0 0 2.100-2.100A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.500zM9.600 15.500v-7l6.200 3.500z"/>' };
  const im = n => `<img src="${A}s_${n}.webp${V}" alt="" loading="lazy">`;
  const SOC = [['fb', 'Facebook', 'Vivint', '507K', 'followers', '519K likes', `<div class="so-c">${im('yt0')}</div><p>Not even Usain Bolt can outrun our prank chimes.</p><div class="so-w">${im('tt5')}</div>`],
    ['ig', 'Instagram', 'vivint', '307K', 'followers', '643 posts', `<div class="so-g">${[0, 1, 2, 3, 4, 5].map(i => im('ig' + i)).join('')}</div>`],
    ['tt', 'TikTok', '@vivint', '231.9K', 'followers', '18M likes', `<div class="so-g">${[0, 1, 2, 3, 4, 5].map(i => `<span>${im('tt' + i)}${['12.9M', '19.9M', '20.6M'][i] ? `<b>${['12.9M', '19.9M', '20.6M'][i]}</b>` : ''}</span>`).join('')}</div>`],
    ['yt', 'YouTube', '@vivint', '71.7K', 'subscribers', '543 videos', `<div class="so-v">${[['Introducing the Vivint Indoor Camera Pro', '1:36'], ['Introducing the Vivint Spotlight Pro', '0:55'], ['Introducing the All-New Vivint Doorbell Camera Pro (Gen 2)', '']].map((x, i) => `<div><span>${im('yt' + (i + 1))}</span><p>${x[0]}</p></div>`).join('')}</div>`]];
  function socialPage() { const pg = q('#p-social'); if (!pg) return;
    pg.innerHTML = `<div class="rbp soc"><h2>Connect with us.</h2><div class="soc-g">${SOC.map(([k, n, h, b, u, s, m], i) => `<button class="sot" data-toast="${n}" style="--i:${i}"><span class="so-n"><svg viewBox="0 0 24 24" aria-hidden="true">${NET[k]}</svg><span><b>${n}</b><small>${h}</small></span></span><strong>${b}</strong><em>${u} · ${s}</em><div class="so-m">${m}</div></button>`).join('')}</div></div>`; }

  /* ---------- product sections ---------- */
  const plain = t => t.replace(/<br>/g, ' ');   /* (tile names and icons: LV in index.html) */
  const NOTE = { 0: 'Requires Playback & Premium Video', 1: 'Requires Playback & Premium Video', 2: 'Requires Playback & Premium Video', 5: 'Coming Soon' };
  const list = set => `<div class="rb-list">${set.map(([ic, t], i) => `<button data-prsub="${i}">${LSV(ic, 28)}<span>${plain(t)}</span></button>`).join('')}</div>`;
  const frame = (cls, set, media) => `<div class="rb-col"><h2 class="rb-h"></h2>${list(set)}</div><div class="rb-m ${cls}">${media}</div>`;
  const LKI = { home: '<path d="M3 11.500L12 4l9 7.500V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" fill="currentColor" stroke="none"/>', clock: GI.clock, bolt: '<path d="M13 3L5 13.500h6L10 21l8-10.500h-6z"/>', bag: '<path d="M5 8h14v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1zM9 8V6a3 3 0 0 1 6 0v2"/>',
    open: '<rect x="5" y="11" width="14" height="9.500" rx="2" fill="currentColor"/><path d="M8 11V7.500a4 4 0 0 1 7.600-1.700"/>', shut: '<rect x="5" y="11" width="14" height="9.500" rx="2" fill="currentColor"/><path d="M8 11V7.500a4 4 0 0 1 8 0V11"/>',
    gar: '<path d="M4 20V9.500L12 4l8 5.500V20M8 20v-7h8v7M8 16.500h8"/>' };
  const door = n => `<div class="lkr"><span><b>${n}</b><small><i class="u">Unlocked</i><i class="l">Locked</i></small></span><em><i class="u">${svg(LKI.open)}</i><i class="l">${svg(LKI.shut)}</i><i class="sp"></i></em></div>`;
  const LKPH = `<div class="lkd-ph iph"><div class="dch lkp"><div class="lkp-s"><b>9:41</b><i></i></div><img src="${A}k_cam.webp${V}" alt=""><div class="lkp-e"><span>2m ago</span><b>Events</b></div>
    <h4>Locks</h4><div class="lkp-r">${door('Front door')}${door('Back door')}</div><h4>Garage</h4><div class="lkp-r"><div class="lkr g"><span><b>Garage</b><small>Closed</small></span><em>${svg(LKI.gar)}</em></div></div>
    <div class="lkp-t">${[['home', 'My Home'], ['clock', 'Activity'], ['bolt', 'Energy'], ['bag', 'Shop']].map(([i, t], n) => `<span${n ? '' : ' class="on"'}>${svg(LKI[i])}${t}</span>`).join('')}</div><u class="lkdot"></u></div>${IPH}</div>`;
  const LKD = `<div class="lkd"><div class="lkd-k"><img src="${A}k_off.webp${V}" alt=""><img class="lit" src="${A}k_on.webp${V}" alt=""><u class="lkdot"></u></div>
    <div class="lkd-i"><img src="${A}k_in.webp${V}" alt=""><img class="red" src="${A}k_red.webp${V}" alt=""><span><img src="${A}k_lever.webp${V}" alt=""></span></div>${LKPH}</div>
    <div class="lka iph"><div class="dch"><video muted playsinline loop preload="none"></video></div>${IPH}</div>`;
  const COL = [['bronze', 'Bronze'], ['nickel', 'Nickel'], ['brass', 'Brass'], ['black', 'Matte Black']];
  const SEC = {
    'app:phone': () => frame('one', LV.app, `<div class="rb-ph iph">${APPF.map((n, i) => `<img class="iph-st" data-i="${i}" ${i ? 'data-src' : 'src'}="${A}app_${i}.webp${V}" alt="">`).join('')}${IPH}</div>`),
    'garage:gphone': () => frame('one', LV.gph, `<div class="rb-ph iph">${[0, 1, 2].map(i => `<img class="iph-st" data-i="${i}" src="assets/p/g${i}s.webp?v=1" alt="">`).join('')}<video muted playsinline loop preload="none"></video>${IPH}</div>`),
    'lock:lock': () => frame('lk', LV.lock, LKD),
    'lock:colors': () => `<div class="rb-f"><h2 class="rb-t">Colors</h2><div class="cot-g">${COL.map(([k, n], i) => `<div class="cot" style="--i:${i}"><img src="${A}c_${k}.webp${V}" alt=""><b>${n}</b></div>`).join('')}</div></div>`,
    'garage:garage': () => `<div class="rb-f gaw"><h2 class="rb-t">Worry Free Garage Control</h2><div class="gaw-p"><img src="${A}q_hub.webp${V}" alt=""><img src="${A}q_sensor.webp${V}" alt=""></div><p>${svg(LKI.gar)}<span>Works with all major brands of garage door openers manufactured after 1993 that have standard safety sensors</span></p></div>` };
  const has = (id, t) => !!SEC[id + ':' + t];
  const html = (id, t) => `<div class="psec rb rb-${id}-${t}" data-t="${t}" data-vis="0">${SEC[id + ':' + t]()}</div>`;
  const names = { 'app:phone': i => [APPF[i], NOTE[i]], 'garage:gphone': i => [LV.gph[i][1]], 'lock:lock': i => [plain(LV.lock[i][1])] };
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
    d.dataset.m = m; const start = m === 1, set = (l, b) => { d.classList.toggle('lkd-l', l); d.classList.toggle('lkd-b', !!b); };
    const kd = q('.lkd-k .lkdot', d), pd = q('.lkp .lkdot', d), hide = () => { kd.classList.remove('on', 'tap'); pd.classList.remove('on', 'tap'); };
    hide(); set(start); d.classList.toggle('lkd-k1', m === 0); if (m > 2 || !live(sec)) return; if (still()) { set(!start); return; }
    const at = (el, x, y) => { el.style.left = x + '%'; el.style.top = y + '%'; el.classList.add('on'); }, tap = el => { el.classList.remove('tap'); void el.offsetWidth; el.classList.add('tap'); };
    const S = []; const step = (ms, f) => S.push([ms, f]);
    step(900, () => { hide(); });
    if (m === 0) { step(700, () => at(kd, 50, 12.500)); step(320, () => tap(kd)); }
    if (m === 1) { step(100, () => d.classList.add('lkd-k1')); [[20.500, 25.200], [35.300, 25.200], [50, 25.200], [64.800, 25.200]].forEach(([x, y]) => { step(480, () => at(kd, x, y)); step(170, () => tap(kd)); }); }
    if (m === 2) { step(700, () => at(pd, 42.500, 60.500)); step(320, () => tap(pd)); }
    step(420, () => set(start, 1)); step(260, () => { hide(); d.classList.add('lkd-turn'); set(!start, 1); }); step(950, () => set(!start)); step(2700, () => { d.classList.remove('lkd-turn'); set(start); if (m === 1) d.classList.remove('lkd-k1'); });
    let i = 0; const me = LK; const go = () => { if (LK !== me || !d.isConnected) return; const [ms, f] = S[i]; LT = setTimeout(() => { if (LK !== me) return; f(); i = (i + 1) % S.length; go(); }, ms); }; go(); }
  function render(sec, id, t, st) { const k = id + ':' + t, i = (st && st.sub) | 0;
    if (!sec.__rb) { sec.__rb = 1; new MutationObserver(() => render(sec, id, t, PR.st[t])).observe(sec, { attributes: true, attributeFilter: ['data-vis'] }); }
    if (!names[k]) return; const [h, n] = names[k](i), H = q('.rb-h', sec);
    if (H.dataset.i !== String(i)) { const put = () => { H.innerHTML = `${h}${n ? `<small>${n.replace('&', '&amp;')}</small>` : ''}`; H.classList.remove('swap'); }; if (H.dataset.i && !still()) { H.classList.add('swap'); clearTimeout(H.__t); H.__t = setTimeout(put, 140); } else put(); H.dataset.i = i; }
    qa('.rb-list button', sec).forEach((b, j) => { b.classList.toggle('on', j === i); b.setAttribute('aria-pressed', j === i); });
    const v = live(sec); qa('.rb-ph>.iph-st', sec).forEach(x => { if (x.dataset.src && (v || +x.dataset.i === i)) { x.src = x.dataset.src; delete x.dataset.src; } x.classList.toggle('on', +x.dataset.i === i); });
    if (k === 'garage:gphone') clip(q('.rb-ph>video', sec), i === 1 ? 'assets/p/gp1.mp4?v=176' : '', sec, 3.3);   /* (the recording moves on to the next screen after 3.4 s) */
    if (k === 'lock:lock') { sec.classList.toggle('sa', i === 3); lockRun(sec, i); clip(q('.lka video', sec), i === 3 ? 'assets/p/lk3b.mp4?v=176' : '', sec, 26); } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopLock(); else { const s = q('#prScroll .rb-lock-lock'); if (s && typeof PR !== 'undefined' && PR.id === 'lock') render(s, 'lock', 'lock', PR.st.lock); } });
  return { aiPage, aiCard, givesPage, militaryPage, socialPage, has, html, render, AIN };
})();
