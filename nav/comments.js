/* Feedback for admins and owners (Ethan, 2026-12-15): the open feedback (supabase/comments.sql, table spot_comments), where nobody else
   sees it.
   - Loaded by nav/shpnav.js only for admins and owners (as seen now: viewing as a rep hides it), in the app and in the Dashboard's
     Notifications frame (index.html?embed=ann). Kept on this device in shpd_cm (no pictures: those come one at a time when opened).
   - Badges: the count each admin hasn't opened yet, on the Feedback button in the side bar, the Dashboard's app tiles, Fast Pitch's menu
     items (#mitems [data-go]) and Fast Recruit's menu pages and sections (.dw-grp[data-fn], .dw-row[data-sid]); opening a comment
     clears it for that admin only (rpc shp_comment_seen).
   - Notifications > Feedback (index.html .annx [data-t="cm"], .cmp): newest first; a tap goes to that exact page and nav/editmode.js
     outlines the spot and shows the comment (Delete / Apply) through localStorage shpe_focus.
   - window.SHPCm: list, refresh, seen, del, apply, shot (nav/editmode.js uses them). */
(function () {
  if (window.SHPCm) return;
  var D = document, H = D.documentElement, APP = (window.SHPNav && SHPNav.app) || 'home', EMBED = /[?&]embed=/.test(location.search);
  var NAMES = { home: 'Dashboard', pitch: 'Fast Pitch', recruit: 'Fast Recruit' };
  var ROLE = { rep: 'Rep', manager: 'Manager', director: 'Area Director', srmanager: 'Sr Manager', regional: 'Regional', srregional: 'Sr Regional', partner: 'Partner', admin: 'Admin', owner: 'Owner' };
  function lsg(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function lss(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function okf() { return (window.__shpeOk && window.__shpeOk()) || null; }
  function me() { return (lsg('shpd_sb') || {}).uid || ''; }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var st = D.createElement('style'); st.id = 'shpcm-css';
  st.textContent = '.shpcm-b{position:absolute;top:6px;right:6px;z-index:5;min-width:20px;height:20px;padding:0 6px;box-sizing:border-box;border-radius:10px;background:#05e5af;color:#04241e;' +
    'font:700 11.5px/20px "Vivint Sans",Helvetica,Arial,sans-serif;font-style:normal;text-align:center;pointer-events:none;box-shadow:0 2px 8px rgba(0,0,0,.35)}' +
    '.shpcm-in{position:static;display:inline-block;vertical-align:middle;margin-left:6px;top:auto;right:auto}';
  D.head.appendChild(st);

  /* ---------- the list ---------- */
  var rows = [];
  function load() { var c = lsg('shpd_cm'); rows = c && c.u === me() && Array.isArray(c.rows) ? c.rows : []; }
  load();
  function unseen(c) { var u = me(); return c.status !== 'deleted' && c.author !== u && !(c.seen && c.seen.indexOf(u) >= 0); }
  function api(path, body) { return SHPPrefs._tok().then(function (a) { if (!a) throw new Error('signed out'); return SHPPrefs._req(a, path, body ? { method: 'POST', body: body } : {}).then(function (r) { return { a: a, r: r }; }); }); }
  var busy = 0, last = 0;
  function refresh() {
    var o = okf(); if (!o || !o.adm || !window.SHPPrefs || busy) return Promise.resolve(rows); busy = 1;
    return api('spot_comments?status=eq.open&order=created_at.desc&limit=200&select=id,created_at,author,name,role,division,body,app,place,go,spot,target,device,seen')
      .then(function (x) { busy = 0; last = Date.now(); rows = Array.isArray(x.r) ? x.r : []; rows.forEach(function (c) { if (c.target) delete c.target.html; });
        lss('shpd_cm', { u: me(), t: last, rows: rows }); paint(); return rows; }, function () { busy = 0; return rows; });
  }
  function seen(id) { var u = me(), c = rows.filter(function (x) { return x.id === id; })[0]; if (!c || !unseen(c)) return;
    c.seen = (c.seen || []).concat(u); lss('shpd_cm', { u: u, t: last, rows: rows }); paint(); api('rpc/shp_comment_seen', { ids: [id] }).catch(function () {}); }
  function drop(id) { rows = rows.filter(function (x) { return x.id !== id; }); lss('shpd_cm', { u: me(), t: last, rows: rows }); paint(); }
  function del(id) { return api('rpc/shp_comment_del', { p_id: id }).then(function (x) { drop(id); return x; }); }
  function apply(id, body) { return api('rpc/shp_comment_apply', { p_id: id, p_body: body }).then(function (x) { if (x.r) drop(id); return x; }); }
  var shots = {};
  function shot(id) { if (shots[id] !== undefined) return Promise.resolve(shots[id]);
    return api('spot_comments?id=eq.' + (+id) + '&select=shot').then(function (x) { var d = x.r && x.r[0] && x.r[0].shot; shots[id] = d || null; return shots[id]; }, function () { return null; }); }

  /* ---------- badges ---------- */
  function counts() {
    var n = { all: 0, app: {}, pg: {}, fn: {}, sid: {} };
    rows.forEach(function (c) { if (!unseen(c)) return; n.all++; n.app[c.app] = (n.app[c.app] || 0) + 1; var s = c.spot || {};
      if (c.app === 'pitch' && s.go) { var p = s.go.split('/')[0]; n.pg[p] = (n.pg[p] || 0) + 1; }
      if (c.app === 'recruit' && s.fn) { n.fn[s.fn] = (n.fn[s.fn] || 0) + 1; if (s.sid) n.sid[s.fn + '|' + s.sid] = (n.sid[s.fn + '|' + s.sid] || 0) + 1; } });
    return n;
  }
  function badge(el, k, inline) { if (!el) return; var b = el.querySelector(':scope > .shpcm-b'), t = k ? (k > 99 ? '99+' : String(k)) : '';
    if (!t) { if (b) b.remove(); return; } if (!b) { b = D.createElement('i'); b.className = 'shpcm-b' + (inline ? ' shpcm-in' : ''); b.setAttribute('aria-hidden', 'true');
      if (!inline && getComputedStyle(el).position === 'static') el.style.position = 'relative'; el.appendChild(b); } if (b.textContent !== t) b.textContent = t; }
  function paint() {
    var o = okf(), on = !!(o && o.adm), n = on ? counts() : { all: 0, app: {}, pg: {}, fn: {}, sid: {} };
    var rb = D.querySelector('.shpn-rail:not(.shpn-pre) .shpn-rcmn'); if (rb) { var t = n.all ? (n.all > 99 ? '99+' : String(n.all)) : ''; if (rb.textContent !== t) rb.textContent = t; }
    [].forEach.call(D.querySelectorAll('.card[data-app]'), function (c) { badge(c, n.app[c.dataset.app] || 0); });
    [].forEach.call(D.querySelectorAll('#mitems .mi[data-go]'), function (m) { badge(m, n.pg[m.dataset.go] || 0); });
    [].forEach.call(D.querySelectorAll('.dw-grp[data-fn]'), function (g) { badge(g.querySelector('.dw-pt'), n.fn[g.dataset.fn] || 0, true);
      [].forEach.call(g.querySelectorAll('.dw-row[data-sid]'), function (r) { badge(r, n.sid[g.dataset.fn + '|' + r.dataset.sid] || 0); }); });
    window.__cmNew = function () { return on ? counts().all : 0; };
    panel(on);
    if (window.SHPEdit && SHPEdit.on()) SHPEdit.pins();
  }

  /* ---------- Notifications > Feedback (the Dashboard, in place or in the frame over an app) ---------- */
  var sig = '';
  function panel(on) {
    var pill = D.querySelector('.annx .seg [data-t="cm"]'), pn = D.querySelector('.annx .cmp'); if (!pill || !pn) return;
    if (pill.hidden === on) { pill.hidden = !on; if (window.__axThumb) __axThumb(); }
    var k = window.__cmNew(); if (k !== panel.k && window.__annUnread) { panel.k = k; try { __annUnread(); } catch (e) {} }
    var s = JSON.stringify(rows.map(function (c) { return [c.id, unseen(c)]; })) + on; if (s === sig) return; sig = s;
    if (!rows.length) { pn.innerHTML = '<div class="cme"><b>No feedback waiting</b><small>Feedback people leave on a spot in the apps shows up here.</small></div>'; return; }
    pn.innerHTML = '<div class="cml">' + rows.map(function (c) {
      var t = c.target || {}, where = placeName(c);
      return '<button type="button" class="cmr' + (unseen(c) ? ' new' : '') + '" data-id="' + (+c.id) + '"><i class="dot" aria-hidden="true"></i><span class="cmx">' +
        '<span class="cmw">' + esc([c.name, ROLE[c.role] || c.role, c.division].filter(Boolean).join(' · ')) + '<time>' + esc(ago(c.created_at)) + '</time></span>' +
        '<span class="cmb">' + esc(c.body) + '</span><span class="cmp2">' + esc(where + ' · ' + (t.label || 'General feedback')) + '</span></span></button>';
    }).join('') + '</div>';
  }
  function placeName(c) { var n = NAMES[c.app] || c.app || '', p = String(c.place || '').replace(n + ' · ', ''); return n + (p && p !== n ? ' › ' + p : ''); }
  function ago(t) { var s = (Date.now() - Date.parse(t)) / 1000; return s < 90 ? 'now' : s < 3600 ? Math.round(s / 60) + 'm' : s < 86400 ? Math.round(s / 3600) + 'h' : Math.round(s / 86400) + 'd'; }
  /* a tap: to that exact page; nav/editmode.js there shows the comment at its spot */
  function open(id) {
    var c = rows.filter(function (x) { return x.id === id; })[0]; if (!c) return; seen(id);
    lss('shpe_focus', { id: id, app: c.app, t: Date.now() });
    var go = c.go || (c.app === 'home' ? 'index.html?pick#shp=home' : c.app + '/index.html');
    if (EMBED) { try { parent.postMessage({ shp: 'embed-go', u: go, app: c.app }, location.origin); } catch (e) {} return; }
    var x = D.querySelector('.annx.on .x'); if (x) x.click();
    if (c.app === 'home') { if (window.SHPEdit) setTimeout(SHPEdit.focus, 300); return; }
    try { sessionStorage.setItem('shp_asm', String(Date.now())); localStorage.setItem('shpc_last', c.app); } catch (e) {}
    location.href = go;
  }
  D.addEventListener('click', function (e) { var r = e.target.closest && e.target.closest('.annx .cmp .cmr'); if (r) { e.preventDefault(); open(+r.dataset.id); } });

  /* keep it fresh: on start, every 3 minutes while open, when the app comes back, and when another window refreshed it */
  paint(); setTimeout(refresh, 400);
  setInterval(function () { if (!D.hidden && Date.now() - last > 180000) refresh(); }, 30000);
  setInterval(paint, 1500);   /* (menus are built when they open: their items get their badges within a moment) */
  D.addEventListener('visibilitychange', function () { if (!D.hidden && Date.now() - last > 60000) refresh(); });
  addEventListener('storage', function (e) { if (e.key === 'shpd_cm') { load(); paint(); } });
  window.SHPCm = { list: function () { return rows; }, refresh: refresh, seen: seen, del: del, apply: apply, shot: shot };
})();
