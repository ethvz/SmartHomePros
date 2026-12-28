/* A picture of one demo screen, for a flag. A page may not photograph itself, so the screen is drawn again: a copy of what is showing
   (styles, pictures, the current video frame, the 3D view, menus that open in a frame of their own) goes into an SVG and onto a canvas.
     HubShot.take(win, w, h) resolves to a canvas of that size. What the browser will not let a page read (map tiles from another site)
     is left grey. It never throws for one missing piece, only when nothing could be drawn. */
window.HubShot = (() => {
  const quiet = fn => { try { return fn(); } catch (e) { return null; } }, NONE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', X = 'http://www.w3.org/1999/xhtml', files = new Map();
  const data = u => { if (!files.has(u)) files.set(u, (async () => { try { const b = await (await fetch(u)).blob(); return await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); }); } catch (e) { return ''; } })()); return files.get(u); };
  /* what an image, video or canvas shows now, no bigger than it is on screen */
  function still(el, r) {
    const nw = el.naturalWidth || el.videoWidth || el.width || 0, nh = el.naturalHeight || el.videoHeight || el.height || 0; if (!nw || !nh || el.tagName === 'VIDEO' && el.readyState < 2) return '';
    const k = Math.min(1, 1.5 * Math.max(r.width / nw, r.height / nh)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(nw * k)); c.height = Math.max(1, Math.round(nh * k));
    return quiet(() => { c.getContext('2d').drawImage(el, 0, 0, c.width, c.height); return c.toDataURL(); }) || '';
  }
  function css(doc, jobs) {
    const live = new Set([...doc.fonts || []].filter(f => f.status === 'loaded').map(f => f.family.replace(/["']/g, '').toLowerCase())), out = [];
    const rules = (list, base) => { for (const r of list) {
      if (r.type === 5) { const fam = (r.style.getPropertyValue('font-family') || '').replace(/["']/g, '').toLowerCase(), m = /url\(["']?([^"')]+)/.exec(r.cssText); if (!live.has(fam) || !m) continue; const i = out.push('') - 1, u = new URL(m[1], base).href;
        jobs.push(data(u).then(d => { if (d) out[i] = r.cssText.replace(/src:[^;}]+/, `src:url("${d}")`); })); }
      else if (r.type === 3) quiet(() => rules(r.styleSheet.cssRules, r.styleSheet.href || base)); else out.push(r.cssText); } };
    for (const s of [...doc.styleSheets, ...doc.adoptedStyleSheets || []]) if (!s.disabled) quiet(() => { const m = s.media && s.media.mediaText; const at = out.length; rules(s.cssRules, s.href || doc.baseURI); if (m && !doc.defaultView.matchMedia(m).matches) out.length = at; });
    return () => out.join('\n').replace(/:root\b/g, 'html');
  }
  function copy(win, W, H, depth, jobs) {
    const doc = win.document, root = doc.documentElement, twin = root.cloneNode(true), A = [root, ...root.querySelectorAll('*')], B = [twin, ...twin.querySelectorAll('*')], drop = [], inview = r => r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < W && r.top < H;
    const moving = new Set(quiet(() => doc.getAnimations().map(a => a.effect && a.effect.pseudoElement ? null : a.effect && a.effect.target).filter(Boolean)) || []), sheet = css(doc, jobs);
    A.forEach((a, i) => {
      const b = B[i]; if (!b || !b.style && !b.setAttribute) return; const t = a.tagName.toUpperCase();
      if (/^(SCRIPT|STYLE|LINK|NOSCRIPT|TEMPLATE|META|TITLE|SOURCE|TRACK|BASE)$/.test(t)) { drop.push(b); return; } if (!b.style || a.ownerSVGElement) return;
      for (const n of [...b.attributes]) if (/^on/i.test(n.name) || !/^(xlink:|xml:)?[A-Za-z_][\w.-]*$/.test(n.name)) b.removeAttribute(n.name);
      const r = a.getBoundingClientRect(), seen = inview(r); let c = null; const cs = () => c || (c = win.getComputedStyle(a));
      if (/^(IMG|VIDEO|CANVAS|IFRAME)$/.test(t)) {
        const im = t === 'IMG' ? b : doc.createElement('img'); if (im !== b) { for (const n of b.attributes) if (!/^(src|name|allow|width|height)$/.test(n.name)) im.setAttribute(n.name, n.value); b.replaceWith(im); }
        for (const n of ['srcset', 'sizes', 'loading', 'crossorigin', 'decoding']) im.removeAttribute(n); im.setAttribute('src', NONE); const s = cs(); if (s.display === 'none') return;
        im.style.setProperty('width', s.width, 'important'); im.style.setProperty('height', s.height, 'important'); if (s.display === 'inline') im.style.display = 'inline-block'; if (t !== 'IMG' && t !== 'VIDEO') im.style.objectFit = 'fill'; if (!seen) return;
        if (t === 'IFRAME') { const iw = quiet(() => a.contentWindow.document.body && a.contentWindow); if (iw && depth < 3 && s.visibility !== 'hidden' && +s.opacity) jobs.push(take(iw, a.clientWidth, a.clientHeight, depth + 1).then(x => im.setAttribute('src', x.toDataURL())).catch(() => {})); return; }
        const u = /\.svg|^data:image\/svg/.test(a.currentSrc || '') ? '' : still(a, r); if (u) im.setAttribute('src', u); else if (t === 'IMG' && a.currentSrc) jobs.push(data(a.currentSrc).then(d => { if (d) im.setAttribute('src', d); })); else if (t === 'VIDEO' && a.poster) jobs.push(data(a.poster).then(d => { if (d) im.setAttribute('src', d); })); return;
      }
      if (t === 'INPUT' && /^(checkbox|radio)$/.test(a.type)) a.checked ? b.setAttribute('checked', '') : b.removeAttribute('checked'); else if (t === 'INPUT' && a.type !== 'password') b.setAttribute('value', a.value); if (t === 'TEXTAREA') b.textContent = a.value; if (t === 'SELECT') [...b.options].forEach((o, n) => n === a.selectedIndex ? o.setAttribute('selected', '') : o.removeAttribute('selected'));
      if (moving.has(a)) { const s = cs(); for (const p of ['opacity', 'transform', 'translate', 'scale', 'rotate', 'filter', 'clip-path', 'visibility']) b.style.setProperty(p, s.getPropertyValue(p), 'important'); }
      if (seen) { const s = cs(); for (const p of ['background-image', 'mask-image', '-webkit-mask-image']) { const v = s.getPropertyValue(p); if (!v || !v.includes('url(') || /url\(["']?data:/.test(v)) continue;
        jobs.push(Promise.all([...v.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(async m => [m[0], await data(new URL(m[1], doc.baseURI).href)])).then(l => { let x = v; for (const [o, d] of l) x = x.replace(o, `url("${d || NONE}")`); b.style.setProperty(p, x, 'important'); })); } }
      const page = a === (doc.scrollingElement || root), sx = a.scrollLeft, sy = a.scrollTop; if (sx || sy) for (const k of page ? doc.body.children : a.children) { const kb = B[A.indexOf(k)], ks = win.getComputedStyle(k); if (!kb || !kb.style || ks.position === 'fixed' || ks.position === 'sticky') continue; const tr = ks.translate && ks.translate !== 'none' ? ks.translate.split(' ') : ['0px', '0px']; kb.style.setProperty('translate', `calc(${tr[0]} - ${sx}px) calc(${tr[1] || '0px'} - ${sy}px)`, 'important'); }
    });
    drop.forEach(e => e.remove()); return { twin, sheet };
  }
  async function take(win, W, H, depth = 0) {
    const jobs = [];
    /* right after the page has drawn its own frame: the only moment a 3D view can be read */
    const { twin, sheet } = await new Promise((ok, no) => setTimeout(() => { let done = false; const go = () => { if (done) return; done = true; try { ok(copy(win, W, H, depth, jobs)); } catch (e) { no(e); } }; win.requestAnimationFrame(go); setTimeout(go, 700); }, 0));
    await Promise.race([Promise.all(jobs), new Promise(r => setTimeout(r, 12000))]);
    const st = document.createElementNS(X, 'style'); st.textContent = sheet() + `\n*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;content-visibility:visible!important}html{width:${W}px!important;height:${H}px!important;overflow:hidden!important;position:relative!important;transform:translate(0)!important;margin:0!important}`;
    twin.setAttribute('xmlns', X); (twin.querySelector('head') || twin).append(st);
    const s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><foreignObject x="0" y="0" width="${W}" height="${H}">${new XMLSerializer().serializeToString(twin).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')}</foreignObject></svg>`;
    return draw(s, W, H, depth ? 1 : 2);
  }
  /* Safari paints the pictures and letters inside a drawing a moment after it says it is ready: draw it, wait, draw it again */
  async function draw(svg, W, H, more = 0) {
    const im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error('could not be drawn')); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }); await im.decode().catch(() => {});
    const k = Math.min(2, 1400 / Math.max(W, H)), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = Math.round(W * k); c.height = Math.round(H * k);
    for (let i = 0; i <= more; i++) { if (i) await new Promise(r => setTimeout(r, 350)); g.clearRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); } g.getImageData(0, 0, 1, 1); return c;
  }
  return { take, draw };
})();
