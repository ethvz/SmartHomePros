/* Resources (Dashboard menu > Resources, shp:res, shp:res/<section>): one page with five sections, App Downloads, Documents,
   Compliance, Health & Safety and HR, and a widget at the top with a button for each that jumps straight to it (Ethan 2026-12-12).
   Everything on it is added in the app: whoever has "Add and edit resources" (admins and owners to start; Admin > Permissions >
   Resources) taps Edit, then + in a section. Items live in the resources table (supabase.sql) through SHPData; the last copy is kept
   on the device, so the page opens offline. Each section has its own switch (res_<key>); a section switched off is not there at all.
   Kinds of item: app (an app to download), doc (a document or link), note (the banner at the top of a section), block (a heading with
   words, bullet points, buttons and a QR picture), person (a contact card). */
(function () {
  if (window.shpcRes) return;
  var D = function () { return window.SHPData; };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var svg = function (p, c) { return '<svg viewBox="0 0 24 24"' + (c ? ' class="' + c + '"' : '') + ' aria-hidden="true">' + p + '</svg>'; };
  var IC = {
    apps: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.6"/><path d="M12 7v6.5M9.3 10.9 12 13.5l2.7-2.6M10.5 18.3h3"/>',
    docs: '<path d="M14 3H7.5A2.5 2.5 0 0 0 5 5.5v13A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V8z"/><path d="M14 3v5h5M8.5 13h7M8.5 16.5h5"/>',
    comp: '<path d="M12 2.8 4.5 5.6v5.8c0 4.7 3.2 8.4 7.5 9.8 4.3-1.4 7.5-5.1 7.5-9.8V5.6z"/><path d="m8.6 12 2.4 2.4 4.5-4.6"/>',
    hs: '<path d="M12 20.5s-7.5-4.6-7.5-10.3A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.6c0 5.7-7.5 10.3-7.5 10.3z"/><path d="M12 10.4v5.2M9.4 13h5.2"/>',
    hr: '<circle cx="9" cy="8.2" r="3.3"/><path d="M2.8 20c.4-3.5 3-6 6.2-6s5.8 2.5 6.2 6"/><circle cx="17.2" cy="9.4" r="2.5"/><path d="M16.6 14.3c2.6.2 4.4 2.3 4.7 5.7"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', out: '<path d="M8 16 16 8M9.5 8H16v6.5"/>', dl: '<path d="M12 4.5v10M7.8 10.6 12 14.8l4.2-4.2M6 19h12"/>',
    tel: '<path d="M5 4h3.5l1.8 4.6-2.3 1.4a11 11 0 0 0 6 6l1.4-2.3L20 15.5V19a1.5 1.5 0 0 1-1.6 1.5A16 16 0 0 1 3.5 5.6 1.5 1.5 0 0 1 5 4z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.2"/>',
    pen: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>', up: '<path d="m6 15 6-6 6 6"/>', dn: '<path d="m6 9 6 6 6-6"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l1 13h9l1-13"/>', photo: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m4 17.5 5-4.5 4 3.5 3-2.5 4 3.5"/>'
  };
  /* the five sections, in order: key, name, colour (Vivint green / lime / the app's orange), the kinds of item each one takes */
  var SECS = [
    { k: 'apps', n: 'App Downloads', s: 'Apps', c: '5,229,175', kinds: ['app'], e: 'The apps reps need, one tap to download' },
    { k: 'docs', n: 'Documents', s: 'Docs', c: '223,255,26', kinds: ['doc', 'note'], e: 'Policies, pay scales and agreements' },
    { k: 'comp', n: 'Compliance', s: 'Compliance', c: '5,229,175', kinds: ['note', 'block'], e: 'When and how to report' },
    { k: 'hs', n: 'Health & Safety', s: 'Safety', c: '255,135,54', kinds: ['note', 'block'], e: 'Hurt on the job? Start here' },
    { k: 'hr', n: 'HR', s: 'HR', c: '223,255,26', kinds: ['note', 'block', 'person'], e: 'Who to talk to, and support for you' }
  ];
  var KN = { app: 'App', doc: 'Document', note: 'Banner', block: 'Section', person: 'Contact' };
  var KD = { app: 'An app to download', doc: 'A file or a link', note: 'A highlighted line at the top', block: 'A heading, words, bullets and buttons', person: 'A person to contact' };
  var ORD = { note: 0, app: 1, doc: 1, block: 2, person: 3 };

  var el, L = [], edit = false, opener = null, spy = null;
  var on = function (k) { var d = D(); return !d || !d.can || d.can(k); };
  /* what an empty section says (never "Coming soon", Ethan 2026-12-27): the list is still on its way, could not be reached and was never
     read on this device, or really has nothing in it */
  var tried = false;
  var none = function () { var d = D(); return d && d.resCached && d.resCached() ? 'Nothing here yet' : tried ? 'Connect to the internet to see this' : 'Loading…'; };
  var secs = function () { return on('res') ? SECS.filter(function (s) { return on('res_' + s.k); }) : []; };
  var canEdit = function () { var d = D(); return !!(d && d.resEdit && d.resEdit()); };

  /* a link as typed: a phone number, an email, or a web address */
  function href(v) {
    v = String(v || '').trim(); if (!v) return '';
    if (/^(javascript|vbscript|file):/i.test(v)) return '';
    if (/^[a-z][a-z0-9+.-]*:/i.test(v) && !/^[^:]+:\d/.test(v)) return v;   /* any app link as given (itms-services: installs, msteams:, ms-outlook:…) */
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'mailto:' + v;
    if (/^[\d\s().+-]{7,}$/.test(v)) return 'tel:' + v.replace(/[^\d+]/g, '');
    return 'https://' + v.replace(/^\/+/, '');
  }
  function lkIc(h) { return /^tel:/i.test(h) ? IC.tel : /^mailto:/i.test(h) ? IC.mail : IC.out; }
  function aOpen(h, cls, inner, lbl) {
    if (!h) return '<span class="' + cls + '">' + inner + '</span>';
    var ext = /^https?:|^data:/i.test(h);
    return '<a class="' + cls + '" href="' + esc(h) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + (lbl ? ' aria-label="' + esc(lbl) + '"' : '') + ' draggable="false">' + inner + '</a>';
  }
  function chip(b) { var h = href(b.u); if (!b.l && !h) return ''; return aOpen(h, 'rs-chip' + (h ? '' : ' soon'), '<span>' + esc(b.l || String(b.u).replace(/^(tel:|mailto:|https?:\/\/)/i, '')) + '</span>' + (h ? svg(lkIc(h)) : '')); }   /* (no link yet: a quiet pill, not a button) */
  /* words: a line starting with -, * or • is a bullet; a blank line starts a new paragraph */
  function words(t) {
    var out = '', ul = null, para = [];
    var flushP = function () { if (para.length) { out += '<p>' + para.map(esc).join('<br>') + '</p>'; para = []; } };
    var flushU = function () { if (ul) { out += '<ul>' + ul.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; ul = null; } };
    String(t || '').split(/\r?\n/).forEach(function (ln) {
      var m = /^\s*[-*•]\s+(.*)$/.exec(ln);
      if (m) { flushP(); (ul = ul || []).push(m[1]); return; }
      flushU(); if (!ln.trim()) flushP(); else para.push(ln.trim());
    });
    flushP(); flushU(); return out;
  }
  function fileTag(d) { var u = String(d.f || d.u || '').replace(/[?#].*$/, '').replace(/^[a-z]+:\/\/[^\/]*/i, '').replace(/^[^\/]*\.[a-z]{2,}(?=\/|$)/i, ''), m = /\.([a-z0-9]{2,5})$/i.exec(u), x = m ? m[1].toUpperCase() : d.f ? 'FILE' : d.u ? 'LINK' : 'DOC';
    if (/^(JPE?G|PNG|WEBP|HEIC|GIF)$/.test(x)) x = 'IMG'; return x.slice(0, 4); }

  /* ---------- the page ---------- */
  function build() {
    el = document.createElement('div'); el.className = 'rsx'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Resources');
    el.innerHTML = '<div class="pn"><div class="hd"><h2>Resources</h2><button class="rs-ed" type="button" hidden>' + svg(IC.pen) + '<span>Edit</span></button>' +
      '<button class="x" type="button" aria-label="Close">' + svg(IC.x) + '</button></div>' +
      '<div class="rs-wrap"><nav class="rs-tabs" aria-label="Sections"></nav><div class="rs-sc"><div class="rs-in"></div></div></div></div>';
    document.body.appendChild(el);
    $('.x', el).addEventListener('click', close);
    $('.rs-ed', el).addEventListener('click', function () { edit = !edit; draw(); });
    el.addEventListener('click', function (e) {
      var j = e.target.closest('[data-go]'); if (j) { e.preventDefault(); jump(j.dataset.go); return; }
      var ad = e.target.closest('[data-add]'); if (ad) { editor({ sec: ad.dataset.add, k: ad.dataset.k }); return; }
      var pp = !edit && e.target.closest('[data-pop]'); if (pp) { e.preventDefault(); var px = L.filter(function (y) { return String(y.id) === pp.dataset.pop; })[0]; if (px) pop(px.data.pop, pp); return; }
      var dl = !edit && e.target.closest('[data-dl]'); if (dl) { e.preventDefault(); saveDocs(dl.dataset.dl === '*' ? fileDocs() : fileDocs().filter(function (x) { return String(x.id) === dl.dataset.dl; }), dl); return; }
      if (edit) { var it = e.target.closest('[data-id]'); if (it) { e.preventDefault(); var x = L.filter(function (y) { return String(y.id) === it.dataset.id; })[0]; if (x) editor(x); } }
    });
    $('.rs-sc', el).addEventListener('scroll', onScroll, { passive: true });
    addEventListener('keydown', function (e) { if (e.key !== 'Escape' || !el.classList.contains('on') || document.querySelector('.pz-sh.on')) return; var pv = document.querySelector('.rs-pop.on'); if (pv) pv._x(); else close(); });
  }
  function jumpW(list) {
    var cnt = function (s) { return L.filter(function (x) { return x.sec === s.k && x.kind !== 'note'; }).length; };
    return '<div class="rs-jump" role="list">' + list.map(function (s, i) { var n = cnt(s);
      return '<button type="button" role="listitem" class="rs-j" data-go="' + s.k + '" style="--c:' + s.c + ';--i:' + i + '"><span class="ic">' + svg(IC[s.k]) + '</span>' +
        '<b>' + esc(s.n) + '</b><small>' + (n ? n + (n === 1 ? ' item' : ' items') : none()) + '</small></button>'; }).join('') + '</div>';
  }
  function draw() {
    if (!el) return;
    var list = secs(), ce = canEdit(); if (!ce) edit = false;
    var eb = $('.rs-ed', el); eb.hidden = !ce; eb.classList.toggle('on', edit); $('span', eb).textContent = edit ? 'Done' : 'Edit';
    el.classList.toggle('editing', edit);
    $('.rs-tabs', el).innerHTML = list.map(function (s) { return '<button type="button" data-go="' + s.k + '" style="--c:' + s.c + '">' + esc(s.s) + '</button>'; }).join('');
    $('.rs-in', el).innerHTML = list.length ? jumpW(list) + list.map(section).join('') : '<div class="rs-none">' + svg(IC.docs) + '<b>Nothing here for you yet</b></div>';
    observe(); onScroll();
  }
  function section(s) {
    var it = L.filter(function (x) { return x.sec === s.k; }).sort(function (a, b) { return (ORD[a.kind] - ORD[b.kind]) || (a.ord - b.ord) || (String(a.id) < String(b.id) ? -1 : 1); });
    var notes = it.filter(function (x) { return x.kind === 'note'; }), body = '';
    if (s.k === 'apps') body = grid('rs-apps', it.filter(function (x) { return x.kind === 'app'; }).map(appCard), s);
    else if (s.k === 'docs') body = grid('rs-docs', it.filter(function (x) { return x.kind === 'doc'; }).map(docRow), s);
    else {
      var bl = it.filter(function (x) { return x.kind === 'block'; }), ps = it.filter(function (x) { return x.kind === 'person'; });
      body = (bl.length ? '<div class="rs-blocks">' + bl.map(block).join('') + '</div>' : '') +
        (ps.length ? '<div class="rs-people">' + ps.map(person).join('') + '</div>' : '');
      if (!bl.length && !ps.length) body = empty(s);
      if (edit) body += addRow(s);
    }
    return '<section class="rs-s" id="rs-' + s.k + '" data-s="' + s.k + '" style="--c:' + s.c + '"><header class="rs-sh"><span class="ic">' + svg(IC[s.k]) + '</span><div><h3>' + esc(s.n) + '</h3><p>' + esc(s.e) + '</p></div>' +
      (s.k === 'docs' && !edit && fileDocs().length > 1 ? '<button type="button" class="rs-dla" data-dl="*">' + svg(IC.dl) + '<span>Download all</span></button>' : '') + '</header>' +
      notes.map(note).join('') + body + '</section>';
  }
  function grid(cls, cards, s) {
    if (!cards.length && !edit) return empty(s);
    return '<div class="' + cls + '">' + cards.join('') + (edit ? '<button type="button" class="rs-add" data-add="' + s.k + '">' + svg(IC.plus) + '<span>Add ' + KN[s.kinds[0]].toLowerCase() + '</span></button>' : '') + '</div>' + (edit && s.kinds.length > 1 ? addRow(s, 1) : '');
  }
  function addRow(s, rest) {
    var ks = rest ? s.kinds.slice(1) : s.kinds;
    return '<div class="rs-adds">' + ks.map(function (k) { return '<button type="button" class="rs-add sm" data-add="' + s.k + '" data-k="' + k + '">' + svg(IC.plus) + '<span>Add ' + KN[k].toLowerCase() + '</span></button>'; }).join('') + '</div>';
  }
  /* an empty section: a faint outline of what will go there, never a blank */
  function empty(s) {
    var gh = s.k === 'apps' ? '<div class="g-apps">' + '<i></i><i></i><i></i><i></i></div>' : s.k === 'docs' ? '<div class="g-docs"><i></i><i></i><i></i><i></i></div>' : '<div class="g-blk"><i class="w"></i><i></i><i></i></div>';
    return '<div class="rs-empty"><div class="gh" aria-hidden="true">' + gh + '</div><span>' + (edit ? 'Tap + below to add the first one' : canEdit() ? 'Tap Edit to add the first one' : none()) + '</span></div>';
  }
  function att(x) { return ' data-id="' + esc(x.id) + '"'; }
  function appCard(x) { var d = x.data, h = href(d.u);
    var cov = d.cov ? ' style="background-image:url(\'' + esc(d.cov) + '\')"' : '';
    var ic = d.ic ? '<img src="' + esc(d.ic) + '" alt="" draggable="false">' : svg(IC.apps);
    return '<div class="rs-app"' + att(x) + '>' + aOpen(edit ? '' : h, 'in', '<span class="cv' + (d.cov ? ' ph' : '') + '"' + cov + '>' + (d.cov ? '' : '<span class="big">' + ic + '</span>') + '</span>' +
      '<span class="ft"><span class="ai">' + ic + '</span><b>' + esc(d.n || 'App') + '</b>' + (h ? '<span class="go">' + svg(IC.out) + '</span>' : '') + '</span>', d.n) + '</div>'; }
  function docRow(x) { var d = x.data, h = href(d.f || d.u), sv = !edit && d.f && h;
    var inner = '<span class="ty">' + esc(fileTag(d)) + '</span><span class="tx"><b>' + esc(d.t || 'Document') + '</b>' + (d.s ? '<small>' + esc(d.s) + '</small>' : '') + '</span><span class="go">' + svg(IC.dl) + '</span>';
    if (sv) return '<div class="rs-doc"' + att(x) + '><button type="button" class="in" data-dl="' + esc(x.id) + '" aria-label="Download ' + esc(d.t || 'document') + '">' + inner + '</button></div>';
    return '<div class="rs-doc"' + att(x) + '>' + aOpen(edit ? '' : h, 'in', '<span class="ty">' + esc(fileTag(d)) + '</span><span class="tx"><b>' + esc(d.t || 'Document') + '</b>' + (d.s ? '<small>' + esc(d.s) + '</small>' : '') + '</span>' +
      (h ? '<span class="go">' + svg(IC.out) + '</span>' : ''), d.t) + '</div>'; }
  function note(x) { var d = x.data;
    return '<div class="rs-note"' + att(x) + '>' + svg(IC.info, 'ni') + '<p>' + esc(d.t || '') + '</p>' + (d.pop && d.pop.img && !edit ? '<button type="button" class="rs-chip" data-pop="' + esc(x.id) + '"><span>' + esc(d.bl || d.pop.t || 'Open') + '</span>' + svg(IC.out) + '</button>' : d.bl || d.bu ? chip({ l: d.bl, u: d.bu }) : '') + '</div>'; }
  function block(x) { var d = x.data, bs = (d.b || []).filter(function (b) { return b && (b.l || b.u); });
    return '<article class="rs-blk"' + att(x) + '>' + (d.h ? '<h4>' + esc(d.h) + '</h4>' : '') + '<div class="rs-wd">' + words(d.t) + '</div>' +
      (bs.length ? '<div class="chips">' + bs.map(chip).join('') + '</div>' : '') + (d.qr ? '<img class="qr" src="' + esc(d.qr) + '" alt="QR code" draggable="false">' : '') + '</article>'; }
  function person(x) { var d = x.data, ini = String(d.n || '?').split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase();
    return '<div class="rs-pp"' + att(x) + '><span class="av">' + (d.ph ? '<img src="' + esc(d.ph) + '" alt="" draggable="false">' : '<i>' + esc(ini) + '</i>') + '</span>' +
      '<b>' + esc(d.n || 'Name') + '</b>' + (d.r ? '<small>' + esc(d.r) + '</small>' : '') + (d.qr ? '<img class="qr" src="' + esc(d.qr) + '" alt="QR code" draggable="false">' : '') +
      chip({ l: d.l || 'Contact', u: d.u }) + '</div>'; }

  /* ---------- a picture in a pop-up, over Resources (the Support Coverage Map, Ethan 2026-12-12): never a web page. Its tap spots
     (pop.hs: x, y, w, h in % of the picture, u = phone, email or link, l = what it is) sit over the buttons drawn in the picture,
     so a drawn phone number calls. The picture and the numbers live in the resources table (sign-in only), not in this file. ---------- */
  function pop(p, from) {
    var o = document.createElement('div'); o.className = 'rs-pop'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', p.t || 'Picture');
    var hs = (p.hs || []).map(function (h) { var u = href(h.u); if (!u) return '';
      return '<a class="hs" href="' + esc(u) + '"' + (/^https?:/i.test(u) ? ' target="_blank" rel="noopener"' : '') + ' aria-label="' + esc((h.l ? h.l + ', ' : '') + h.u) + '" draggable="false" style="left:' + (+h.x || 0) + '%;top:' + (+h.y || 0) + '%;width:' + (+h.w || 10) + '%;height:' + (+h.h || 5) + '%"></a>'; }).join('');
    o.innerHTML = '<div class="rs-psc"></div><div class="rs-pcd"><button class="x" type="button" aria-label="Close">' + svg(IC.x) + '</button>' +
      '<figure><img src="' + esc(p.img) + '" alt="' + esc(p.t || '') + '" draggable="false">' + hs + '</figure>' + (hs ? '<p>Tap a number to call</p>' : '') + '</div>';
    document.body.appendChild(o);
    var x = o._x = function () { o.classList.remove('on'); setTimeout(function () { o.remove(); }, 260); if (from && from.focus) try { from.focus({ preventScroll: true }); } catch (e) {} };
    $('.x', o).addEventListener('click', x); $('.rs-psc', o).addEventListener('click', x);
    requestAnimationFrame(function () { requestAnimationFrame(function () { o.classList.add('on'); $('.x', o).focus({ preventScroll: true }); }); });
  }

  /* ---------- documents save to the device (Ethan 2026-12-12): never a web page. iPad / iPhone: the share sheet with the file
     itself (Save to Files, AirDrop, Mail); computers: a normal download. Each file comes down once per visit (kept in FILES).
     iOS only lets a share sheet open soon after a tap: if a big file took too long, the button says Ready and the next tap saves. ---------- */
  var FILES = {}, GETS = {};
  function fileDocs() { return L.filter(function (x) { return x.sec === 'docs' && x.kind === 'doc' && x.data && x.data.f && href(x.data.f); }).sort(function (a, b) { return (a.ord - b.ord) || (String(a.id) < String(b.id) ? -1 : 1); }); }
  function fname(x) { var d = x.data, m = /\.([a-z0-9]{2,5})(?:[?#].*)?$/i.exec(d.f || ''), ext = m ? m[1].toLowerCase() : 'pdf';
    return (String(d.t || 'Document').replace(/[\\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Document') + '.' + ext; }
  function getFile(x) {
    var k = String(x.id); if (FILES[k]) return Promise.resolve(FILES[k]);
    return GETS[k] || (GETS[k] = fetch(href(x.data.f), { mode: 'cors', credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.blob(); })
      .then(function (b) { var t = b.type && b.type !== 'application/octet-stream' ? b.type : /\.pdf$/i.test(fname(x)) ? 'application/pdf' : b.type, f;
        try { f = new File([b], fname(x), { type: t }); } catch (e) { f = b; f.name = fname(x); }
        return (FILES[k] = f); })
      .then(function (f) { delete GETS[k]; return f; }, function (e) { delete GETS[k]; throw e; }));
  }
  function say(t) { try { (window.shpcToast || function () {})(t); } catch (e) {} }
  function touch() { return matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1; }
  function shareOk(fs) { try { return touch() && !!navigator.canShare && navigator.canShare({ files: fs }); } catch (e) { return false; } }
  function busy(b, on, txt) { if (!b) return; b.classList.toggle('ld', !!on); if (on) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
    var sp = b.classList.contains('rs-dla') && $('span', b); if (sp) sp.textContent = txt || 'Download all'; }
  function downloadEach(fs) { fs.forEach(function (f, i) { setTimeout(function () { var a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = f.name || 'Document';
    a.style.display = 'none'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 4000); }, i * 450); }); }
  function hand(fs, b) {
    if (shareOk(fs)) return navigator.share({ files: fs }).then(function () { busy(b, false); }, function (e) {
      if (e && e.name === 'NotAllowedError') { b && b.classList.add('rdy'); busy(b, false, 'Tap to save'); say('Ready. Tap again to save'); } else busy(b, false); });
    downloadEach(fs); busy(b, false); say(fs.length > 1 ? 'Downloading ' + fs.length + ' files' : 'Downloading');
  }
  function saveDocs(xs, b) {
    if (!xs.length || (b && b.getAttribute('aria-busy'))) return;
    if (b) b.classList.remove('rdy');
    var have = xs.every(function (x) { return FILES[String(x.id)]; });
    if (have) return hand(xs.map(function (x) { return FILES[String(x.id)]; }), b);   /* already here: straight from the tap */
    var done = 0, n = xs.length; busy(b, true, n > 1 ? '0 of ' + n : '');
    Promise.all(xs.map(function (x) { return getFile(x).then(function (f) { done++; if (n > 1) busy(b, true, done + ' of ' + n); return f; }); }))
      .then(function (fs) { hand(fs, b); }, function () { busy(b, false); say(navigator.onLine === false ? 'You’re offline. Try again with signal' : 'Couldn’t download it. Try again'); });
  }

  /* ---------- jumping, and the section bar that slides in once the widget scrolls away ---------- */
  function jump(k) {
    var t = $('#rs-' + k, el), sc = $('.rs-sc', el); if (!t) return;
    var y = t.offsetTop - ($('.rs-tabs', el).offsetHeight || 0) - 6;
    try { sc.scrollTo({ top: Math.max(0, y), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } catch (e) { sc.scrollTop = y; }
    setCur(k);
  }
  function setCur(k) { $$('.rs-tabs button', el).forEach(function (b) { var c = b.dataset.go === k; b.setAttribute('aria-current', c ? 'true' : 'false'); if (c && b.scrollIntoView && el.classList.contains('tabs')) { var p = b.parentNode; p.scrollTo({ left: b.offsetLeft - (p.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); } }); }
  function onScroll() {
    var sc = $('.rs-sc', el), j = $('.rs-jump', el); if (!sc) return;
    el.classList.toggle('tabs', !!j && sc.scrollTop > j.offsetTop + j.offsetHeight - 10);
    var top = sc.scrollTop + ($('.rs-tabs', el).offsetHeight || 0) + 40, cur = null;
    $$('.rs-s', el).forEach(function (s) { if (s.offsetTop <= top) cur = s.dataset.s; });
    if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4) { var all = $$('.rs-s', el); if (all.length) cur = all[all.length - 1].dataset.s; }
    if (cur && cur !== el.__cur) { el.__cur = cur; setCur(cur); }
  }
  function observe() { if (spy) return; spy = 1; }

  /* ---------- open / close ---------- */
  function open(k) {
    if (!on('res')) return;
    if (!el) build();
    opener = document.activeElement;
    var d = D(); L = (d && d.resCached && d.resCached()) || L;
    edit = false; tried = false; draw(); $('.rs-sc', el).scrollTop = 0;
    el.classList.add('on'); try { if (window.SHPNav && SHPNav.sheet) SHPNav.sheet(true); } catch (e) {}
    try { if (d && d.track) d.track('res-open'); } catch (e) {}
    if (k) setTimeout(function () { jump(k); }, 380);
    setTimeout(function () { $('.x', el).focus({ preventScroll: true }); }, 60);
    refresh();
  }
  function refresh() { var d = D(); if (!d || !d.resources) return Promise.resolve();
    return d.resources().then(function (l) { tried = true; var sc = $('.rs-sc', el), y = sc ? sc.scrollTop : 0; L = l || []; draw(); if (sc) sc.scrollTop = y; wPaint(); }, function () { tried = true; draw(); wPaint(); }); }
  function close() { if (!el) return; el.classList.remove('on'); edit = false; try { if (window.SHPNav && SHPNav.sheet) SHPNav.sheet(false); } catch (e) {} if (opener && opener.focus) try { opener.focus({ preventScroll: true }); } catch (e) {} }

  /* ---------- adding and editing (Edit, then + or tap an item) ---------- */
  function fl(name, label, val, ph, area) {
    return '<label class="pz-fl"><span>' + esc(label) + '</span>' + (area ? '<textarea name="' + name + '" rows="5" placeholder="' + esc(ph || '') + '">' + esc(val || '') + '</textarea>'
      : '<input name="' + name + '" type="text" autocomplete="off" autocapitalize="sentences" autocorrect="on" spellcheck="true" value="' + esc(val || '') + '" placeholder="' + esc(ph || '') + '">') + '</label>';
  }
  function pic(name, label, val, round) {
    return '<div class="rs-pic' + (round ? ' rd' : '') + '" data-f="' + name + '"><span class="pv"' + (val ? ' style="background-image:url(\'' + esc(val) + '\')"' : '') + '>' + (val ? '' : svg(IC.photo)) + '</span>' +
      '<span class="tx"><b>' + esc(label) + '</b><small>' + (val ? 'Tap to change' : 'Tap to add') + '</small></span>' + (val ? '<button type="button" class="rm" aria-label="Remove ' + esc(label) + '">' + svg(IC.x) + '</button>' : '') +
      '<input type="file" accept="image/*" hidden></div>';
  }
  function fileF(val) {
    return '<div class="rs-pic fl" data-f="f"><span class="pv">' + svg(IC.docs) + '</span><span class="tx"><b>File</b><small>' + (val ? esc(decodeURIComponent(String(val).split('/').pop()).slice(0, 40)) : 'PDF, Word, a picture… or use a link below') + '</small></span>' +
      (val ? '<button type="button" class="rm" aria-label="Remove file">' + svg(IC.x) + '</button>' : '') + '<input type="file" hidden></div>';
  }
  function form(kind, d) {
    d = d || {};
    if (kind === 'app') return fl('n', 'Name', d.n, 'e.g. Street Genie') + fl('u', 'Download link', d.u, 'App Store or download address') + pic('ic', 'Icon', d.ic) + pic('cov', 'Cover picture (optional)', d.cov);
    if (kind === 'doc') return fl('t', 'Title', d.t, 'e.g. 2027 Pay Scale') + fl('s', 'Line under it (optional)', d.s, '') + fileF(d.f) + fl('u', 'Or a link', d.u, 'Web address');
    if (kind === 'note') return fl('t', 'Banner words', d.t, 'One line everyone should see', 1) + fl('bl', 'Button (optional)', d.bl, 'e.g. Support map') + fl('bu', 'Button link', d.bu, 'Web address, phone or email');
    if (kind === 'block') { var b = d.b || [];
      return fl('h', 'Heading', d.h, 'e.g. When to report') + fl('t', 'Words', d.t, 'Start a line with - for a bullet point', 1) +
        [0, 1, 2].map(function (i) { var x = b[i] || {}; return '<div class="rs-two">' + fl('bl' + i, 'Button ' + (i + 1), x.l, 'Label') + fl('bu' + i, 'Link', x.u, 'Web, phone or email') + '</div>'; }).join('') + pic('qr', 'QR code picture (optional)', d.qr); }
    if (kind === 'person') return fl('n', 'Name', d.n, '') + fl('r', 'Job title', d.r, '') + fl('u', 'Contact', d.u, 'Phone, email or link') + fl('l', 'Button label', d.l, 'Contact') + pic('ph', 'Photo', d.ph, 1) + pic('qr', 'QR code picture (optional)', d.qr);
    return '';
  }
  function read(kind, s, files, old) {
    var v = function (n) { var i = $('[name="' + n + '"]', s); return i ? i.value.trim() : ''; }, d = {};
    var keep = function (k) { if (files[k] === null) return; if (old[k]) d[k] = old[k]; };
    if (kind === 'app') { d.n = v('n'); d.u = v('u'); keep('ic'); keep('cov'); }
    if (kind === 'doc') { d.t = v('t'); d.s = v('s'); d.u = v('u'); keep('f'); }
    if (kind === 'note') { d.t = v('t'); d.bl = v('bl'); d.bu = v('bu'); keep('pop'); }   /* (pop: a picture that opens in a pop-up, with tap spots; set in the database) */
    if (kind === 'block') { d.h = v('h'); d.t = v('t'); d.b = [0, 1, 2].map(function (i) { return { l: v('bl' + i), u: v('bu' + i) }; }).filter(function (b) { return b.l || b.u; }); keep('qr'); }
    if (kind === 'person') { d.n = v('n'); d.r = v('r'); d.u = v('u'); d.l = v('l'); keep('ph'); keep('qr'); }
    Object.keys(d).forEach(function (k) { if (d[k] === '' || (Array.isArray(d[k]) && !d[k].length)) delete d[k]; });
    return d;
  }
  function need(kind, d) { return kind === 'app' ? (d.n ? '' : 'Give the app a name') : kind === 'doc' ? (!d.t ? 'Give it a title' : (d.f || d.u || 'f' in d) ? '' : 'Add a file or a link')
    : kind === 'note' ? (d.t ? '' : 'Type the banner words') : kind === 'block' ? (d.h || d.t ? '' : 'Add a heading or some words') : (d.n ? '' : 'Add a name'); }
  function editor(x) {
    if (!canEdit()) return;
    var sec = SECS.filter(function (s) { return s.k === x.sec; })[0]; if (!sec) return;
    var isNew = !x.id, kind = x.kind || (x.k) || sec.kinds[0], old = x.data || {}, files = {};
    var s = document.createElement('div'); s.className = 'pz-sh rs-sh'; s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true');
    s.setAttribute('aria-label', (isNew ? 'Add to ' : 'Edit in ') + sec.n);
    var segs = isNew && sec.kinds.length > 1 ? '<div class="rs-kinds" role="radiogroup" aria-label="Kind">' + sec.kinds.map(function (k) { return '<button type="button" role="radio" data-kind="' + k + '" aria-checked="' + (k === kind) + '"><b>' + KN[k] + '</b><small>' + KD[k] + '</small></button>'; }).join('') + '</div>' : '';
    s.innerHTML = '<div class="scrim"></div><div class="pn"><div class="hd"><h2>' + (isNew ? 'Add to ' : 'Edit · ') + esc(sec.n) + '</h2><button type="button" class="x" aria-label="Close">' + svg(IC.x) + '</button></div>' +
      '<div class="bd">' + segs + '<form class="rs-f" novalidate></form><p class="rs-err" role="alert"></p>' +
      '<div class="rs-act">' + (isNew ? '' : '<button type="button" class="rs-mv" data-mv="-1" aria-label="Move up">' + svg(IC.up) + '</button><button type="button" class="rs-mv" data-mv="1" aria-label="Move down">' + svg(IC.dn) + '</button><button type="button" class="rs-del">' + svg(IC.trash) + '<span>Remove</span></button>') +
      '<button type="button" class="pz-go2 rs-save">' + (isNew ? 'Add' : 'Save') + '</button></div></div></div>';
    document.body.appendChild(s);
    var f = $('.rs-f', s), kept = {}, paint = function () { f.innerHTML = form(kind, old); Object.keys(kept).forEach(function (n) { var i = $('[name="' + n + '"]', f); if (i) i.value = kept[n]; }); };   /* (kept: words typed before the kind was changed) */
    f.addEventListener('input', function (e) { if (e.target.name && e.target.type !== 'file') kept[e.target.name] = e.target.value; });
    var ASK = window.shpcSheetAsk; if (ASK) ASK.typing(s);
    paint(); requestAnimationFrame(function () { s.classList.add('on'); });
    var shut = function () { s.classList.remove('on'); setTimeout(function () { s.remove(); }, 420); };
    var errm = function (t) { $('.rs-err', s).textContent = t || ''; };
    s.addEventListener('click', function (e) {
      if (e.target.closest('.x')) return ASK ? ASK.close(s) : shut();
      if (e.target.classList.contains('scrim')) return ASK && ASK.typed(s) ? 0 : shut();
      var kb = e.target.closest('[data-kind]'); if (kb) { kind = kb.dataset.kind; $$('[data-kind]', s).forEach(function (b) { b.setAttribute('aria-checked', String(b === kb)); }); files = {}; paint(); errm(); return; }
      var rm = e.target.closest('.rs-pic .rm'); if (rm) { var p = rm.closest('.rs-pic'), k = p.dataset.f; files[k] = null; old = Object.assign({}, old); delete old[k];
        p.outerHTML = k === 'f' ? fileF('') : pic(k, $('b', p).textContent, '', p.classList.contains('rd')); return; }
      var pk = e.target.closest('.rs-pic'); if (pk) { $('input', pk).click(); return; }
      var mv = e.target.closest('[data-mv]'); if (mv) return move(x, +mv.dataset.mv, shut);
      if (e.target.closest('.rs-del')) { var b = e.target.closest('.rs-del'); if (!b.classList.contains('sure')) { b.classList.add('sure'); $('span', b).textContent = 'Tap again to remove'; return; }
        b.disabled = true; D().resDel(x.id).then(function () { L = L.filter(function (y) { return y.id !== x.id; }); keepLocal(); shut(); draw(); }, function (er) { b.disabled = false; errm(er.message); }); return; }
      if (e.target.closest('.rs-save')) save();
    });
    s.addEventListener('change', function (e) {
      var inp = e.target; if (inp.type !== 'file' || !inp.files || !inp.files[0]) return;
      var p = inp.closest('.rs-pic'), k = p.dataset.f, file = inp.files[0]; files[k] = file;
      if (k === 'f') { $('small', p).textContent = file.name; return; }
      var u = URL.createObjectURL(file), pv = $('.pv', p); pv.style.backgroundImage = 'url("' + u + '")'; pv.innerHTML = ''; $('small', p).textContent = 'Tap to change';
    });
    function save() {
      var d = read(kind, s, files, old); if (files.f) d.f = 'pending';
      var miss = need(kind, d); if (miss) return errm(miss); errm();
      var btn = $('.rs-save', s); btn.setAttribute('aria-busy', 'true'); btn.disabled = true;
      var ups = Object.keys(files).filter(function (k) { return files[k]; }).map(function (k) {
        return shrink(files[k], k).then(function (fb) { return D().upload(fb); }).then(function (u) { d[k] = u; }); });
      Promise.all(ups).then(function () {
        var ord = isNew ? L.filter(function (y) { return y.sec === sec.k; }).reduce(function (m, y) { return Math.max(m, y.ord); }, 0) + 1 : x.ord;
        return D().resSave({ id: x.id, sec: sec.k, kind: kind, data: d, ord: ord });
      }).then(function (r) {
        if (r) { var o = { id: r.id, sec: r.sec || sec.k, kind: r.kind || kind, data: r.data || d, ord: +r.ord || 0 }; L = L.filter(function (y) { return y.id !== o.id; }).concat([o]); }
        keepLocal(); shut(); draw();
      }, function (er) { btn.removeAttribute('aria-busy'); btn.disabled = false; errm(er && er.message || 'Couldn’t save. Try again.'); });
    }
  }
  function move(x, dir, done) {
    var sib = L.filter(function (y) { return y.sec === x.sec && y.kind === x.kind; }).sort(function (a, b) { return a.ord - b.ord || (String(a.id) < String(b.id) ? -1 : 1); });
    var i = sib.indexOf(x), j = i + dir; if (i < 0 || j < 0 || j >= sib.length) return done();
    var t = sib[j]; sib[j] = x; sib[i] = t; sib.forEach(function (y, n) { y.ord = n + 1; });
    Promise.all([x, t].map(function (y) { return D().resSave({ id: y.id, sec: y.sec, kind: y.kind, data: y.data, ord: y.ord }); })).then(function () { keepLocal(); done(); draw(); }, function () { done(); refresh(); });
  }
  function keepLocal() { try { localStorage.setItem('shpd_res', JSON.stringify(L)); } catch (e) {} }
  /* pictures shrink before they upload (1600 px; icons and photos 512 px), like the rest of the app; other files go as they are */
  function shrink(file, k) {
    if (!/^image\/(jpe?g|png|webp|heic|heif)$/i.test(file.type || '') || k === 'f' && file.size < 1.5e6) return Promise.resolve(file);
    var max = k === 'ic' || k === 'ph' || k === 'qr' ? 512 : 1600;
    return new Promise(function (res) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () { var r = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * r); c.height = Math.round(im.height * r);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        var png = k === 'qr' || k === 'ic'; c.toBlob(function (b) { if (!b) return res(file); b.name = (file.name || 'picture').replace(/\.[^.]+$/, '') + (png ? '.png' : '.jpg'); res(b); }, png ? 'image/png' : 'image/jpeg', .86); };
      im.onerror = function () { URL.revokeObjectURL(u); res(file); }; im.src = u;
    });
  }

  /* ---------- the Dashboard widget (#secRes in index.html, for everyone who has Resources; Ethan 2026-12-12): a button per section
     that opens Resources right at it. Small: icons only; Medium: icons and names in a row; Large: a list with how many items each has. ---------- */
  var wEl = document.getElementById('secRes');
  function wFace(sz) {
    var cnt = function (k) { return L.filter(function (x) { return x.sec === k && x.kind !== 'note'; }).length; };
    return '<div class="rs-wf" data-sz="' + sz + '"><div class="wt"><svg viewBox="0 0 24 24">' + IC.docs + '</svg><span>Resources</span></div><div class="rs-wb">' +
      secs().map(function (s) { var n = cnt(s.k);
        return '<button type="button" class="rs-wj" data-rsw="' + s.k + '" style="--c:' + s.c + '" aria-label="' + esc(s.n) + '"><span class="ic">' + svg(IC[s.k]) + '</span><b>' + esc(sz === 'l' ? s.n : s.s) + '</b>' +
          (sz === 'l' ? '<small>' + (n ? n + (n === 1 ? ' item' : ' items') : none()) + '</small>' + svg(IC.dn, 'cv') : '') + '</button>'; }).join('') + '</div></div>';
  }
  function wPaint() { if (wEl && window.SHPW && SHPW.faces.res) SHPW.render(wEl); }
  if (wEl && window.SHPW) {
    SHPW.faces.res = wFace;
    wEl.addEventListener('click', function (e) {
      if (document.body.classList.contains('wedit')) return;
      if (!e.target.closest('.wf, .wbig')) return;
      e.preventDefault(); e.stopPropagation(); var b = e.target.closest('[data-rsw]'); open(b ? b.dataset.rsw : undefined);
    }, true);
    var d0 = D(); L = (d0 && d0.resCached && d0.resCached()) || L; wPaint();
    setTimeout(function () { var d = D(); if (!d || !d.resources || (el && el.classList.contains('on'))) return; d.resources().then(function (l) { tried = true; if (l) L = l; wPaint(); }, function () { tried = true; wPaint(); }); }, 2500);
  }

  window.shpcRes = { open: open, close: close, SECS: SECS };
})();
