/* Smart Home Pros: shared navigation, one look in all three apps (see nav/shpnav.css).
   Included by index.html (the SHP page), pitch/index.html, and recruit/index.html (injected by tools/build.py).
   - App selector at the top of every menu: Home (the SHP page) | Fast Pitch | Fast Recruit | Pulse | Conveyour (both open outside).
     The current app is highlighted. Switching apps records shpc_last (the SHP page's "open on launch" uses it).
   - SHP page and Fast Recruit: the Vivint logo + hamburger in the bottom-left corner (Fast Pitch has its own footer).
   - SHP page: its own menu card (selector + the page's sections + Settings).
   - Fast Pitch: the selector goes under its menu header. Fast Recruit: into its menu (created on each open), revealed from the corner.
   window.SHPNav: { app, selector(), open(), close(), toast(msg) }. */
/* Mouse wheel (Ethan, Dec 17 2026: "on desktop my mouse scroll wheel doesn't scroll a lot of the time unless I have the mouse
   along the edge. I want the scroll wheel to always work"; Dec 28 2026: "on the iPad ... the scroll wheel on my mouse doesn't work if
   the mouse pointer is on top of a clickable object").
   Why it stopped: every page says overscroll-behavior: none on every element (no rubber band). A box that clips its insides (a card,
   a photo panel, a widget, Fast Pitch's page panels, Fast Recruit's History wheel) counts as a scroll area of its own to the browser,
   and that rule then stops the wheel from passing on to the page around it, so only the gaps between boxes (like the edge) scrolled.
   1. Under the mouse, every such box that cannot really scroll up and down itself is marked .shpwh, which lets the wheel pass
      through it (overscroll-behavior-y: auto). Real lists keep stopping dead at their ends, and the page itself never bounces.
   2. Over something that sits on top of the page but outside it (the side bar, the Dashboard's header, Fast Pitch's and Fast
      Recruit's section menus and corner buttons), the wheel scrolls the page beneath. Only a pop-up that covers the page (a card
      with its dim edge, a full-screen sheet) keeps the page behind it still.
   It goes by the mouse itself, never by what the device says it is: an iPad with a mouse or trackpad reports a touch screen, and so
   does every iPad, iPhone and Duo size in the Design Hub's demo (Dec 28: this block used to switch itself off there, which is what
   Ethan saw). A finger never sends wheel events, and the marks are only made under a real mouse and are taken off again at the first
   touch, so finger scrolling and its no-rubber-band feel are exactly as before. */
(function () {
  try {
    if (window.__shpWheel) return; window.__shpWheel = 1;
    var st = document.createElement('style'); st.textContent = 'html .shpwh{overscroll-behavior-y:auto!important}';
    (document.head || document.documentElement).appendChild(st);
    var R = document.documentElement;
    function clips(c) { var o = c.overflowY; return o !== 'visible' && o !== 'clip'; }
    function real(n, c) { var o = c.overflowY; return (o === 'auto' || o === 'scroll') && n.scrollHeight - n.clientHeight > 1; }
    function el(t) { return t && t.nodeType === 1 ? t : t && t.parentElement; }
    /* 1: before the wheel turns (the pointer is already there), so the browser's own smooth scrolling and snapping do the rest */
    function mark(t) {
      for (var n = el(t); n && n !== R && n !== document.body; n = n.parentElement) {
        var c = getComputedStyle(n);
        if (!clips(c)) continue;
        if (real(n, c)) { if (n.classList.contains('shpwh')) n.classList.remove('shpwh'); }
        else if (!n.classList.contains('shpwh') && c.overscrollBehaviorY !== 'auto') n.classList.add('shpwh');
      }
    }
    /* a real mouse only: a tap also sends mouseover, and a finger must find every box as it always was */
    var mouse = !(navigator.maxTouchPoints > 0), marked = false;
    function unmark() { if (!marked) return; marked = false; var a = document.querySelectorAll('.shpwh'); for (var i = 0; i < a.length; i++) a[i].classList.remove('shpwh'); }
    function kind(e) { if (e.pointerType === 'mouse') mouse = true; else if (e.pointerType) { mouse = false; unmark(); } }
    addEventListener('pointerover', kind, { capture: true, passive: true });
    addEventListener('pointerdown', kind, { capture: true, passive: true });
    addEventListener('touchstart', function () { mouse = false; unmark(); }, { capture: true, passive: true });
    addEventListener('mouseover', function (e) { if (mouse) { marked = true; mark(e.target); } }, { capture: true, passive: true });
    /* 2 */
    function fixedOf(n) { for (; n && n !== R; n = n.parentElement) if (getComputedStyle(n).position === 'fixed') return n; return null; }
    function canGo(n, dy) { return dy > 0 ? n.scrollTop + n.clientHeight < n.scrollHeight - 1 : n.scrollTop > 0; }
    function covers(n) { var r = n.getBoundingClientRect(); return Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) >= innerWidth * innerHeight * 0.5; }
    /* The glide goes by the clock, not by how many frames the screen manages, and its first step is taken at once: a page that
       settles itself (Fast Recruit springs back to the section's start unless the wheel has carried it far enough, 110 ms after the
       last movement) must have really moved by then, also while the screen draws slowly (Dec 28 2026: over the side bar the page
       crept 60 px in three notches, sprang back, and the next notch was lost) */
    var anim = null, lastS = null, lastT = 0;
    function move(a, now) {
      var k = 1 - Math.exp(-Math.max(16, now - a.t) / 47), d = Math.abs(a.left) < 1.5 ? a.left : a.left * k;
      a.t = now; a.n.scrollTop += d; a.left -= d;
    }
    function glide(n, dy) {
      var now = performance.now(); lastS = n; lastT = now;
      try { n.dispatchEvent(new WheelEvent('wheel', { deltaY: dy })); } catch (e) {}   // (tells the page's own section snapping that a wheel moved it, and ends a spring it is in; a made-up event never scrolls)
      if (getComputedStyle(n).scrollSnapType.indexOf('none') < 0) { n.scrollBy({ top: dy, behavior: 'smooth' }); return; }
      if (anim && anim.n === n) { anim.left += dy; move(anim, now); return; }
      anim = { n: n, left: dy, t: now - 16 }; move(anim, now);
      (function step() {
        var a = anim; if (!a) return;
        if (Math.abs(a.left) < 0.5) { anim = null; return; }
        requestAnimationFrame(function () { if (anim === a) { move(a, performance.now()); step(); } });
      })();
    }
    /* a page springing to a section holds itself still (overflow hidden, set by its own script) until it lands: the wheel that was
       just moving it goes on moving it, as it does with the pointer on the page itself */
    function held(s) { return s === lastS && performance.now() - lastT < 1500 && s.style.overflowY === 'hidden' && s.scrollHeight - s.clientHeight > 1; }
    /* a pop-up that covers the page keeps it still: no layer like that may lie in front of the page (the pointer's own, or a dim edge).
       What is inside the page itself is never one (a background a page pins while its words scroll over it) */
    function blocked(list, n, s) { var fs = fixedOf(s); for (var j = 0; j < n; j++) { if (s.contains(list[j])) continue; var f = fixedOf(list[j]); if (f && f !== fs && !f.contains(s) && covers(f)) return true; } return false; }
    /* the first box in the pile at a point that can still scroll that way: null = none there, 0 = one, but a pop-up covers it */
    function find(all, t, F, dy) {
      for (var i = 0; i < all.length; i++) {
        var s = all[i]; if (s === R || s === document.body) continue;
        if (t && s.contains(t) && !(F && s !== F && s.contains(F))) continue;
        var cs = getComputedStyle(s); if (!clips(cs) || !(real(s, cs) || held(s)) || !canGo(s, dy)) continue;
        return blocked(all, i, s) ? 0 : s;
      }
      return null;
    }
    addEventListener('wheel', function (e) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey) return;
      var dy = e.deltaY; if (!dy || Math.abs(e.deltaX) > Math.abs(dy)) return;
      if (e.deltaMode === 1) dy *= 16; else if (e.deltaMode === 2) dy *= innerHeight;
      var t = el(e.target); if (!t) return;
      mouse = true; marked = true; mark(t);
      /* the browser scrolls a real list around the pointer itself (or the list stops at its end). Something pinned to the screen (the
         Dashboard's header sits inside its page) is not scrolled by the page it was written in: the browser stops looking there (F) */
      var F = null;
      for (var n = t; n && n !== R; n = n.parentElement) { var c = getComputedStyle(n); if (clips(c) && real(n, c)) return; if (c.position === 'fixed') { F = n; break; } }
      var all = document.elementsFromPoint(e.clientX, e.clientY), s = find(all, t, F, dy);
      if (s === null) {   // nothing to scroll under the pointer (the side bar stands beside the page): the page in the middle of the screen
        s = find(document.elementsFromPoint(innerWidth / 2, innerHeight / 2), null, null, dy);
        if (s && blocked(all, all.length, s)) s = 0;
      }
      if (!s) return;
      e.preventDefault(); glide(s, dy);
    }, { passive: false });
  } catch (e) {}
})();

(function () {
  'use strict';
  if (window.SHPNav) return;
  var S = document.currentScript, ROOT = '';
  try { ROOT = new URL('../', S.src).href; } catch (e) { ROOT = location.href.replace(/[^/]*$/, '') + '../'; }
  var H = document.documentElement;
  /* iPhone Duo (foldable). Measured on the simulator, Dec 4 2026: screen.* always reports the outer screen (466x678), even open;
     the Home Screen app doesn't match (display-mode: standalone); the system keeps an 84pt column down the right edge (camera,
     clock) that pages can't draw in but that takes its colour from the page's right edge. So: html.shp-duo, plus shp-duo-in
     (open: the iPad layout, nav ~15% bigger) or shp-duo-out (closed: iPhone upright, nav 10% bigger); html.shp-sa = Home
     Screen app. That column is left to take the page's own colours (owner, Dec 4 2026: full screen, never a black column). */
  /* (any iPhone decides phone / iPad by its window: a real Duo may report other screen.* numbers than the simulator) */
  var IPH = /iPhone/.test(navigator.userAgent), SR = Math.max(screen.width, screen.height) / Math.max(1, Math.min(screen.width, screen.height));
  var DUO = IPH && (SR < 1.7 || Math.min(innerWidth, innerHeight) >= 600);   /* (every other iPhone screen is about 2.2 : 1) */
  /* Duo, Home Screen app: iOS lays the window out one status column (82pt) short and only gives the whole screen to a document
     at least that tall, so every page starts short and grows a moment later. duoSeen = the tallest window this device has shown
     at each width (shp_duoh); duoH() answers with that height from the first frame, so the layout never starts as a phone's. */
  var DUOSA = DUO && window.top === window && !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches));
  var duoSeen = {};
  if (DUOSA) try { duoSeen = JSON.parse(localStorage.getItem('shp_duoh') || '{}') || {}; localStorage.removeItem('shp_duolog'); } catch (e) { duoSeen = {}; }
  function duoH() { return DUOSA ? Math.max(innerHeight, duoSeen[innerWidth] || 0) : innerHeight; }
  /* what iOS keeps for itself, read from the page and never guessed from the model or the iOS version (Ethan's Duo reports 84 on the right when it is
     closed; another way of opening the app gives a narrower page and no margin): right = the column with the clock, top = the band whose taps never arrive */
  function insets() { var q = document.createElement('i'); q.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;left:0;top:0;width:env(safe-area-inset-right,0px);height:env(safe-area-inset-top,0px)'; H.appendChild(q); var r = q.getBoundingClientRect(), o = { r: r.width, t: r.height }; q.remove(); return o; }
  var DUOHR = 16; window.SHP_DUOHT = 12;
  function duoIn() { return IPH && Math.min(innerWidth, duoH()) >= 600; }
  /* Duo, Home Screen app: when you leave, iOS resizes the hidden page to its other shapes (closed, upright) for the app
     switcher, and coming back passes through one more before the real size returns. Pages re-fit on every one of those, so
     the return showed the wrong layout for a beat. Size changes are kept from the page while it is hidden and for a moment
     after it returns; then, only if the size really is different from the one it last fit to, it hears a single resize. */
  /* iPads, Home Screen app (Ethan, 2026-12-11: "the page always stutters" coming back from another app): iPadOS resizes the hidden
     page too (its app switcher snapshots), so every app re-fit to the snapshot shape while away and again on the way back, on
     screen. The same gate holds those sizes back. window.__shpBack is true while it waits after a return: the apps' own size
     checks (Fast Pitch's burst, the re-fit below) wait for it instead of fitting to a size that is about to change. */
  var IPADT = /iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  var IPADSA = IPADT && window.top === window && !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches));
  window.__shpBack = false;
  if (DUOSA || IPADSA) (function () {
    var lw = innerWidth, lh = innerHeight, back = 0, tm = 0;
    /* (Dec 12: coming back after iPadOS's snapshot turn the window is a 1032x1032 square for ~60 ms; CSS laid every full-screen layer
       out for it. html.shpn-hold + --shpn-vw/--shpn-vh keep them, and the side bar's footer line, at the size they had when you left) */
    var R = document.documentElement;
    /* (Dec 13, Ethan: "how can we get this fixed permanently?" Safari's own screen units (100vh / 100dvh / 100svh) can still hold an
       old size for a moment after a return or a snapshot turn. On an iPad Home Screen app the side bar and the Dashboard size from
       --shpn-ww / --shpn-wh instead: the window's size as this gate last let it through, so only a size the gate passes (a real
       rotation or resize) moves anything.) */
    function sz() { if (!IPADSA || !lw || !lh) return; R.style.setProperty('--shpn-ww', lw + 'px'); R.style.setProperty('--shpn-wh', lh + 'px'); }
    sz();
    /* (Dec 12, Ethan's screen recording: for ~0.25 s after coming back iPadOS shows its own picture of the page, taken while it had
       the window turned upright as you left, stretched to the sideways screen: everything a third too big, then the live page
       snapped in. While such a turn is held (turn), the page keeps its sideways layout shrunk to the upright window's width
       (html.shpn-turn, --shpn-ts), so that picture, stretched back, is the page as it really is.) */
    function hold(on, turn) {
      if (!IPADSA) return;
      if (on && lw && lh && (innerWidth !== lw || innerHeight !== lh)) {
        R.style.setProperty('--shpn-vw', lw + 'px'); R.style.setProperty('--shpn-vh', lh + 'px');
        if (turn || R.classList.contains('shpn-turn')) { R.style.setProperty('--shpn-ts', String(innerWidth / lw)); R.classList.add('shpn-turn'); }
        else R.classList.add('shpn-hold');
      } else if (R.classList.contains('shpn-hold') || R.classList.contains('shpn-turn')) { R.classList.remove('shpn-hold', 'shpn-turn'); ['--shpn-vw', '--shpn-vh', '--shpn-ts'].forEach(function (k) { R.style.removeProperty(k); }); }
    }
    function settle() {
      hold(false); back = 0; window.__shpBack = false; if (document.hidden) return;
      var turned = (innerWidth > innerHeight) !== (lw > lh), same = innerWidth === lw && innerHeight === lh;
      lw = innerWidth; lh = innerHeight; sz(); if (same) return;
      try { if (turned) dispatchEvent(new Event('orientationchange')); dispatchEvent(new Event('resize')); } catch (e) {}
    }
    /* iPads: as you leave for another app, iPadOS turns the page upright and back (its app switcher snapshot) a moment BEFORE it
       says the page is going away, and Fast Pitch re-fit to that upright shape; coming back showed the upright layout for ~0.15 s
       before it snapped to landscape (Ethan's iPad Pro 13", return check reports, Dec 11 2026). So a turn while on screen is held
       for a moment too: one that turns straight back is never seen by the apps; a real turn reaches them 260 ms after it settles. */
    function gate(e) {
      if (!e.isTrusted) return;   /* the app's own re-fit calls pass */
      if (window.__shpGateLog) try { window.__shpGateLog((e.target === window ? '' : 'vv-') + e.type + ' @gate back' + back); } catch (x) {}   /* (temporary return check, below) */
      if (document.hidden || back) { e.stopImmediatePropagation(); if (back) hold(true, back === 2); if (back) { clearTimeout(tm); tm = setTimeout(settle, back === 2 ? 260 : 140); } return; }
      /* (Dec 12, return check reports 46-48: iPadOS sends the snapshot turn's orientationchange BEFORE the window changes size, so
         it got past the check below; Fast Pitch then re-fit 250 ms later, often while away, and came back with the upright body height:
         a quick blink of the side bar. On an iPad Home Screen app every orientationchange is held like a turn; settle passes on a real one.) */
      if (IPADSA && e.type === 'orientationchange') { e.stopImmediatePropagation(); back = 2; window.__shpBack = true; clearTimeout(tm); tm = setTimeout(settle, 260); return; }
      if (IPADSA && lw && lh && (innerWidth > innerHeight) !== (lw > lh)) { e.stopImmediatePropagation(); back = 2; window.__shpBack = true; hold(true, true); clearTimeout(tm); tm = setTimeout(settle, 260); return; }
      if (innerWidth !== lw || innerHeight !== lh) { lw = innerWidth; lh = innerHeight; sz(); }
    }
    addEventListener('resize', gate, true); addEventListener('orientationchange', gate, true);
    if (window.visualViewport) visualViewport.addEventListener('resize', gate, true);   /* (Fast Pitch fits on these too; the settle's window resize covers them) */
    document.addEventListener('visibilitychange', function () { clearTimeout(tm); if (document.hidden) { back = 0; window.__shpBack = false; hold(false); return; } back = 1; window.__shpBack = true; hold(true); tm = setTimeout(settle, 450); }, true);
  })();
  /* the screen's short side, for phone / iPad decisions (on iPhones: the window's, since a Duo's screen.* doesn't follow the fold) */
  function scrMin() { return IPH ? Math.min(innerWidth, duoH()) : Math.min(screen.width || 9999, screen.height || 9999); }
  if (navigator.standalone) H.classList.add('shp-sa');
  if (DUO) {
    H.classList.add('shp-duo');
    /* Ethan 2026-12-30: no side bar on the Duo (it comes out with the menu, like the iPhone's). html.shp-strip = iOS gives the page the
       column down the right edge with its clock, battery and camera (closed, or open and held sideways): the pills stand in it, under the clock.
       Without that column (html.shp-duo-side when open and sideways) the pill is along the bottom.
       html.shp-duo-up = open and upright: a pill along the bottom, and the header's row just below the top margin: iOS keeps every tap above it. */
    var duoTag = function () {
      var i = duoIn(), up = duoH() > innerWidth; H.classList.toggle('shp-duo-in', i); H.classList.toggle('shp-duo-out', !i);
      var q = insets(), st = q.r >= 40 && !(i && up);
      H.classList.toggle('shp-strip', st); H.classList.toggle('shp-noname', st && !i);   /* (Ethan 2026-12-30: closed = icons only; open and sideways = small names) */
      H.classList.toggle('shp-duo-side', i && !up && !st); H.classList.toggle('shp-duo-up', i && up);
      window.SHP_DUOHT = q.t ? Math.round(q.t) + 2 : 12; H.style.setProperty('--duo-ht', window.SHP_DUOHT + 'px');
    };
    H.style.setProperty('--duo-hr', DUOHR + 'px');
    duoTag(); addEventListener('resize', duoTag); addEventListener('orientationchange', function () { setTimeout(duoTag, 250); });
    [300, 1200, 3000].forEach(function (t) { setTimeout(duoTag, t); }); addEventListener('pageshow', duoTag); document.addEventListener('visibilitychange', function () { if (!document.hidden) { duoTag(); setTimeout(duoTag, 400); } });   /* (iOS can report its margins a moment late) */
    if (!document.body) document.addEventListener('DOMContentLoaded', duoTag);
    /* the menu in the strip steps back after 2 s without a scroll or a touch on it, as the section menu does on an iPad (Ethan 2026-12-30: html.shp-midle, shpnav.css) */
    var MSEL = '#duoStrip, #duoTool, #duoMore, #pfoot, .hfoot', mt = 0, mdown = false;
    var menuWake = window.SHPMenuWake = function () { if (!mdown) H.classList.remove('shp-midle'); clearTimeout(mt); mt = setTimeout(function () { if (mdown) menuWake(); else H.classList.add('shp-midle'); }, 2000); };
    document.addEventListener('scroll', function (e) { if (H.classList.contains('shp-strip')) menuWake(); }, { capture: true, passive: true });
    document.addEventListener('pointerdown', function (e) { if (e.target.closest && e.target.closest(MSEL)) { mdown = true; menuWake(); } }, { capture: true, passive: true });
    ['pointerup', 'pointercancel'].forEach(function (n) { document.addEventListener(n, function () { if (mdown) setTimeout(function () { mdown = false; menuWake(); }, 60); }, { capture: true, passive: true }); });   /* (a tap on the small menu first lands, then the menu grows back: grown under the finger, the next button would take it) */
    document.addEventListener('focusin', function (e) { if (e.target.closest && e.target.closest(MSEL)) menuWake(); }); menuWake();
  }
  /* Home Screen app (iOS standalone): after the keyboard closes (sign-in, forms, search) iOS can leave the window short of the
     screen for the rest of the session, a dead black band along the bottom. Remember the tallest window seen for each
     orientation; when it comes back shorter, hide and re-show the page for one reflow (no visible flash), which makes WebKit
     re-measure the full screen, then tell the page to re-fit. Standalone only, never inside a frame.
     iPhone Duo (measured on the device, open and sideways: window 867x669, but 100svh and the root's own height are 587, and
     screen.* is 457x678 whatever the fold): the window is only 669 while the document is at least that tall (WebKit 301108),
     so the root is always held at this width's full height (duoSeen). Without that, leaving the app and coming back left
     the window 82pt short, a black band along the bottom and the phone layout. After the first return 100svh and the
     root's own height stay 587 for good (at launch they are 669) and no reflow brings them back: on the Duo, size things
     with lvh or the window, never svh or a % of the root (the Dashboard's .hero does). */
  (function () {
    var sa = navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches);
    if (!sa || window.top !== window) return;
    var best = {}, seen = duoSeen, t = 0, left = 0, preW = 0, preH = 0;
    /* windows that stayed short after every try (iOS 26+ Home Screen apps on iPads are sized one status bar short for good,
       WebKit 301108; Fast Pitch lays out to the full screen itself): healing them again only hid and re-showed the whole page
       and re-fit every app on each return, the jump Ethan still saw coming back to Fast Pitch (Dec 11 2026). Kept per device. */
    var stuck = {}; try { stuck = JSON.parse(localStorage.getItem('shp_shorth') || '{}') || {}; } catch (e) {}
    function sk() { return innerWidth + 'x' + innerHeight; }
    function k() { return innerWidth > innerHeight ? 'L' : 'P'; }
    function hold() { if (!DUO) return; var w = seen[innerWidth] || 0; if (w) H.style.setProperty('min-height', w + 'px', 'important'); else H.style.removeProperty('min-height'); }
    function note() {
      var o = k(); if (!best[o] || innerHeight > best[o] && Math.abs(innerWidth - best[o + 'w']) < 4) { best[o] = innerHeight; best[o + 'w'] = innerWidth; }
      if (DUO && innerWidth > 0 && !document.hidden && !(seen[innerWidth] >= innerHeight)) {
        if (Object.keys(seen).length > 12) { for (var q in seen) delete seen[q]; }
        seen[innerWidth] = innerHeight; try { localStorage.setItem('shp_duoh', JSON.stringify(seen)); } catch (e) {}
      }
      hold();
    }
    /* how tall this window should be; 0 = can't say (a split / Stage Manager window) */
    function full() {
      if (DUO) return seen[innerWidth] || 0;
      var o = k();
      if (Math.abs(innerWidth - (o === 'P' ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height))) > 4) return 0;
      return Math.max(best[o] || 0, o === 'P' ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height));
    }
    function heal() {
      if (document.hidden) return;
      var a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;   /* keyboard still up */
      var want = full();
      if (want - innerHeight <= 4) return;   /* full */
      if (!DUO) { try { stuck = JSON.parse(localStorage.getItem('shp_shorth') || '{}') || {}; } catch (e) {} if (stuck[sk()]) return; }   /* this size never grows: nothing to heal (learned in any app) */
      var b = document.body; if (!b) return; var sx = scrollX, sy = scrollY;
      hold();
      b.style.display = 'none'; void b.offsetHeight; b.style.display = ''; scrollTo(sx, sy);
      setTimeout(function () {
        note(); try { dispatchEvent(new Event('resize')); } catch (e) {}
        if (full() - innerHeight > 4 && left-- > 0) { clearTimeout(t); t = setTimeout(heal, 500); }   /* still short: iOS may not have settled yet */
        else if (!DUO && full() - innerHeight > 4) { stuck[sk()] = 1; try { localStorage.setItem('shp_shorth', JSON.stringify(stuck)); } catch (e) {} }
      }, 60);
    }
    function soon(ms) { left = 3; clearTimeout(t); t = setTimeout(heal, ms); }
    note(); addEventListener('resize', note);
    addEventListener('focusout', function (e) { if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) soon(160); }, true);
    addEventListener('orientationchange', function () { soon(450); });
    addEventListener('pageshow', function () { soon(IPADSA ? 650 : 300); });
    /* coming back: only a window that came back smaller than it left needs healing (iPad: after the size gate above lets go) */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { preW = innerWidth; preH = innerHeight; return; }
      if (DUO) { left = 0; heal(); soon(300); return; }
      setTimeout(function () { if (document.hidden) return; if (Math.abs(innerWidth - preW) > 4 || innerHeight < preH - 4) soon(10); }, IPADSA ? 650 : 300);
    });
    if (document.readyState === 'complete') soon(300); else addEventListener('load', function () { soon(300); });
  })();
  try { if (localStorage.getItem('shpc_dwpv') === '0') H.classList.add('shpn-nopv'); } catch (e) {}   /* Fast Recruit menu: screen previews hidden */
  /* SHPPrefs: small per-person settings saved to your account (Supabase user_prefs), e.g. Fast Recruit's Custom flow, so they follow
     you to every device. Uses the SHP page's sign-in (shpd_sb / shpd_cfg in local storage); signed out or offline it does nothing. */
  window.SHPPrefs = (function () {
    function ls(k) { try { return JSON.parse(localStorage.getItem('shpd_' + k) || 'null'); } catch (e) { return null; } }
    function tok() {
      var c = ls('cfg'), s = ls('sb'); if (!c || !s || !s.at) return Promise.resolve(null);
      if (s.exp - Date.now() > 60e3) return Promise.resolve({ c: c, t: s.at, u: s.uid });
      return fetch(c.url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: c.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: s.rt }) })
        /* the server says this sign-in is over (supabase/session-rules.sql: not used for 3 days, or 30 days old; never lost signal, a busy
           server, or another page having renewed it first): signed out here too, so the next page load goes to the sign-in screen */
        .then(function (r) { if (!r.ok && r.status >= 400 && r.status < 500 && r.status !== 429) { var n0 = ls('sb'); if (n0 && n0.rt === s.rt) try { localStorage.removeItem('shpd_sb'); localStorage.removeItem('shp_gate'); localStorage.removeItem('shpd_cc'); localStorage.removeItem('shpd_sync_cc'); if (window.SHPPrivate) SHPPrivate.clear(); } catch (e) {} }
          return r.ok ? r.json() : null; }).then(function (j) { if (!j || !j.access_token) return null;
          var n = { at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, uid: (j.user && j.user.id) || s.uid };
          try { localStorage.setItem('shpd_sb', JSON.stringify(n)); } catch (e) {} return { c: c, t: n.at, u: n.uid }; }, function () { return null; });
    }
    function req(a, path, opt) { opt = opt || {}; var h = { apikey: a.c.key, Authorization: 'Bearer ' + a.t, 'Content-Type': 'application/json' }; if (opt.prefer) h.Prefer = opt.prefer;
      return fetch(a.c.url + '/rest/v1/' + path, { method: opt.method || 'GET', headers: h, body: opt.body ? JSON.stringify(opt.body) : undefined, keepalive: !!opt.keepalive }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.status === 204 ? null : r.json(); }); }
    return {
      _tok: tok, _req: req, _cfg: function () { return ls('cfg'); },
      get: function (k) { if (viewU()) return Promise.resolve(null); if (window.SHPBackend) return SHPBackend.prefGet(k).catch(function () { return null; }); return tok().then(function (a) { if (!a) return null; return req(a, 'user_prefs?select=v&k=eq.' + encodeURIComponent(k)).then(function (r) { return r && r[0] ? r[0].v : null; }); }); },
      set: function (k, v) { if (viewU()) return Promise.resolve(null); if (window.SHPBackend) return SHPBackend.prefSet(k, v).catch(function () { return null; }); return tok().then(function (a) { if (!a) return null; return req(a, 'user_prefs?on_conflict=user_id,k', { method: 'POST', body: { user_id: a.u, k: k, v: v, updated_at: new Date().toISOString() }, prefer: 'resolution=merge-duplicates' }); }).catch(function () { return null; }); }
    };
  })();
  /* SHPPrivate: files only signed-in people may have (Fast Recruit's pay scale pages). They are not among the app's own files: they
     sit in the account's private store (Supabase storage bucket "private", supabase/private-files.sql; Pulse: SHPBackend.privateFile)
     and are handed over only with this person's sign-in. get(path) gives the file (a Blob) or null. A file comes down once per device
     and is kept (Cache Storage 'shp-private-1'), so it also opens offline; signing out removes the copies (clear()).
     Without a server (local testing, the private claude.ai copy): the folder private/ beside the app, when it is there. */
  window.SHPPrivate = (function () {
    var CN = 'shp-private-1', ROOT = (function () { try { return new URL('../', document.currentScript.src).href; } catch (e) { return ''; } })();
    function ls(k) { try { return JSON.parse(localStorage.getItem('shpd_' + k) || 'null'); } catch (e) { return null; } }
    function store() { try { return window.caches && caches.open ? caches.open(CN).then(null, function () { return null; }) : Promise.resolve(null); } catch (e) { return Promise.resolve(null); } }
    function clear() { try { if (window.caches && caches.delete) caches.delete(CN).catch(function () {}); } catch (e) {} }
    function far(path) {
      if (window.SHPBackend) return SHPBackend.privateFile ? Promise.resolve(SHPBackend.privateFile(path)).then(function (b) { return b || null; }) : Promise.resolve(null);
      if (!ls('cfg')) return fetch(ROOT + 'private/' + path).then(function (r) { return r.ok ? r.blob() : null; });
      return SHPPrefs._tok().then(function (a) { if (!a) return null;
        return fetch(a.c.url + '/storage/v1/object/authenticated/private/' + path.split('/').map(encodeURIComponent).join('/'), { headers: { apikey: a.c.key, Authorization: 'Bearer ' + a.t } })
          .then(function (r) { return r.ok ? r.blob() : null; }); });
    }
    function get(path) {
      if (!window.SHPBackend && ls('cfg') && !ls('sb')) { clear(); return Promise.resolve(null); }   /* signed out: nothing, and no copies left behind */
      var key = ROOT + '__private/' + path;
      return store().then(function (c) { return (c ? c.match(key).then(null, function () { return null; }) : Promise.resolve(null)).then(function (hit) { if (hit) return hit.blob();
        return far(path).then(function (b) { if (!b || !c) return b || null; var keep = function () { return b; };
          return c.put(key, new Response(b, { headers: { 'Content-Type': b.type || 'application/octet-stream' } })).then(keep, keep); }); }); })
        .then(null, function () { return null; });
    }
    return { get: get, clear: clear };
  })();
  /* SHPWhere: a rep's general location (nearest city + state) for managers and admins on Admin > People (Ethan, 2026-12-12).
     - Only when this app already has the Location permission (the one Bird's-eye view and Contacts' location pin ask for): it never
       asks by itself. With the Permissions API it checks quietly every couple of hours; the map features also hand over each spot they
       get (saw(lat, lng)). No permission, no update; Location turned off (denied) removes the stored city.
     - The spot never leaves the device: it is matched to the nearest US city of 15,000+ people on the device (connect/cities.json,
       from GeoNames cities15000, CC BY 4.0) and only city, state and the time go up (Supabase rep_locations; SHPBackend.whereSet).
     - Settings > Share my city (shpc_locoff '1' = off, follows the account) stops it and removes the stored city.
     - Who sees it: managers their division's reps, admins and owners everyone (rep_locations RLS in supabase.sql). */
  window.SHPWhere = (function () {
    function lsg(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
    function lss(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
    function off() { try { return localStorage.getItem('shpc_locoff') === '1'; } catch (e) { return false; } }
    function who() { var s = lsg('shpd_sb'); if (s && s.uid) return s.uid; var g = lsg('shp_gate'); return g && g.u || null; }
    var cities = null;
    function near(la, lo) {
      if (!cities) cities = fetch(ROOT + 'connect/cities.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).catch(function (e) { cities = null; throw e; });
      return cities.then(function (l) { var k = Math.cos(la * Math.PI / 180), b = null, bd = 1e9;
        for (var i = 0; i < l.length; i++) { var dy = l[i][0] - la, dx = (l[i][1] - lo) * k, d = dy * dy + dx * dx; if (d < bd) { bd = d; b = l[i]; } }
        return b && bd < 4 ? { city: b[2], state: b[3] } : null; });   /* (about 200 km: farther than that is outside the US) */
    }
    /* send it up: row = { city, state } or null to remove */
    function put(row) {
      var u = who(); if (!u || viewU()) return Promise.resolve(false);
      if (window.SHPBackend) return SHPBackend.whereSet ? Promise.resolve(SHPBackend.whereSet(row)).then(function () { return true; }, function () { return false; }) : Promise.resolve(false);
      var cfg = window.SHPPrefs && SHPPrefs._cfg();
      if (!cfg) { var m = lsg('shpd_where') || {}; if (row) m[u] = { city: row.city, state: row.state, at: new Date().toISOString() }; else delete m[u]; lss('shpd_where', m); return Promise.resolve(true); }   /* (no server: this device keeps it, preview only) */
      return SHPPrefs._tok().then(function (a) { if (!a) return false;
        return (row ? SHPPrefs._req(a, 'rep_locations?on_conflict=user_id', { method: 'POST', body: { user_id: a.u, city: row.city, state: row.state, at: new Date().toISOString() }, prefer: 'resolution=merge-duplicates,return=minimal' })
          : SHPPrefs._req(a, 'rep_locations?user_id=eq.' + a.u, { method: 'DELETE', prefer: 'return=minimal' })).then(function () { return true; }); }).catch(function () { return false; });
    }
    /* remove the stored city (sharing turned off, or Location turned off) */
    function clear(force) { var u = who(); if (!u || (!force && lsg('shpw_gone') === u)) return Promise.resolve();
      return put(null).then(function (ok) { if (ok) { lss('shpw_last', null); lss('shpw_gone', u); } }); }
    /* a spot from a map feature (or the quiet check) */
    var busy = 0;
    function saw(la, lo) {
      if (window.top !== window) { try { if (top.SHPWhere) return top.SHPWhere.saw(la, lo); } catch (e) {} }
      if (off() || !who() || busy || !isFinite(la) || !isFinite(lo)) return false;
      busy = 1; near(la, lo).then(function (c) { if (!c) return;
        var l = lsg('shpw_last') || {}, u = who();
        if (l.u === u && l.city === c.city && l.state === c.state && Date.now() - (l.t || 0) < 6 * 3600e3) return;
        return put(c).then(function (ok) { if (ok) { lss('shpw_last', { u: u, city: c.city, state: c.state, t: Date.now() }); lss('shpw_gone', null); } }); })
        .catch(function () {}).then(function () { busy = 0; });
      return true;
    }
    /* the quiet check: only with the permission already given (never shows a prompt) */
    var chkAt = 0;
    function check() {
      if (window.top !== window || !who()) return;
      if (off()) { clear(); return; }
      if (Date.now() - chkAt < 20 * 60e3 || Date.now() - (lsg('shpw_chk') || 0) < 2 * 3600e3) return; chkAt = Date.now();
      if (!navigator.permissions || !navigator.permissions.query || !navigator.geolocation) return;
      navigator.permissions.query({ name: 'geolocation' }).then(function (p) {
        if (!p.__shpw) { p.__shpw = 1; try { p.addEventListener('change', function () { if (p.state === 'denied') clear(); }); } catch (e) {} }
        if (p.state === 'denied') { clear(); return; }
        if (p.state !== 'granted') return;
        lss('shpw_chk', Date.now());
        navigator.geolocation.getCurrentPosition(function (q) { saw(q.coords.latitude, q.coords.longitude); }, function () {}, { enableHighAccuracy: false, timeout: 20000, maximumAge: 3600e3 });
      }).catch(function () {});
    }
    if (window.top === window && !/[?&](peek|embed)\b/.test(location.search)) {
      setTimeout(check, 8000);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(check, 3000); });
      addEventListener('storage', function (e) { if (e.key === 'shpc_locoff' && off()) clear(); });
    }
    return { saw: saw, clear: clear, check: check, on: function () { return !off(); },
      set: function (on) { try { localStorage.setItem('shpc_locoff', on ? '0' : '1'); } catch (e) {} if (!on) return clear(true); lss('shpw_chk', null); chkAt = 0; check(); return Promise.resolve(); } };
  })();
  /* SHPSync: your settings follow you to every device and every sign-in (one user_prefs row, key 'settings':
     { v: { key: value }, kt: { key: changed at }, t: last change }).
     Synced: Dashboard look (shpc_theme), open on launch, tile and widget order and sizes, the side bar's order and the pages taken
     off it (shpc_order), hidden widgets, the side bar shown or hidden, Fast Recruit's menu previews, calendar view and hidden events,
     Admin sorting and filters, the Beta welcome seen (shpc_betaok), the 7 AM What's new push (shpc_wnpush), the owners' feedback push (shpc_fbpush). NOT synced: automatic downloads (shpc_autodl, per device on purpose) and what a device remembers for
     itself (last app, photo cache, pop-ups seen).
     Each setting keeps its own time and the newer one wins, setting by setting (Dec 7 2026: before, the whole copy of whichever device
     changed anything last won, so opening Notifications on one iPad could undo the side bar order set on another). A write that
     doesn't change the value is not a change. Changes go up a moment later (merged with the account's copy first); on sign-in,
     when the app comes back and every 2 minutes on screen, the account's copy is read and the newer settings applied, then the
     page is told (storage events) so it repaints. */
  /* View as a person (Admin > People > View as this rep, Ethan 2026-12-15): an admin or owner sees the app as someone else. The
     Dashboard (connect/poc/shp-data.js) checks they may and writes that person into shp_gate (vu = their name); shpd_viewuser keeps
     the choice. While it is on nothing is saved: settings, Custom flows, the Door counter and Contacts stay off the account, usage is
     not counted, and the city is not shared. viewU() = that person's name, or ''. */
  function viewU() { try { var g = JSON.parse(localStorage.getItem('shp_gate') || 'null'); return g && g.vu && localStorage.getItem('shpd_viewuser') ? String(g.vu) : ''; } catch (e) { return ''; } }
  /* the owner's role or division preview (Account settings > View the app as): the same banner, Ethan 2026-12-15. vp = 'Rep · Puma' */
  function viewP() { try { var g = JSON.parse(localStorage.getItem('shp_gate') || 'null'); return g && g.vp && !g.vu && (localStorage.getItem('shpd_viewas') || localStorage.getItem('shpd_viewdiv')) ? String(g.vp) : ''; } catch (e) { return ''; } }
  window.SHPSync = (function () {
    var KEYS = /^shpc_(theme|launch|order|wsz|whide2(_.*)?|rail|dwpv|calv|calhide|asort|atab|iapp|iby|irng|fbf|fmn|fmseen|locoff|betaok|wnpush|fbpush)$/, P = Storage.prototype, oSet = P.setItem, oDel = P.removeItem, oGet = P.getItem, busy = 0, t = 0, pullAt = 0, going = 0, again = 0;
    var ST = function () { try { return window.localStorage; } catch (e) { return null; } }(), noop = { pull: function () {}, push: function () {} };
    if (!ST || /[?&]peek\b/.test(location.search)) return noop;
    function uid() { try { var s = JSON.parse(oGet.call(ST, 'shpd_sb') || 'null'); return s && s.uid; } catch (e) { return null; } }
    function stampK() { return 'shps_t_' + (uid() || ''); }   /* (the time this device last synced the whole copy: settings older than the per-setting times) */
    function ktK() { return 'shps_kt_' + (uid() || ''); }
    function ktGet() { try { return JSON.parse(oGet.call(ST, ktK()) || '{}') || {}; } catch (e) { return {}; } }
    function snap() { var o = {}; for (var i = 0; i < ST.length; i++) { var k = ST.key(i); if (KEYS.test(k)) o[k] = oGet.call(ST, k); } return o; }
    function push(now) { clearTimeout(t); t = 0; if (now) return sync(true); t = setTimeout(function () { t = 0; sync(true); }, 1200); }
    function changed(k) { if (busy || !KEYS.test(k) || !uid()) return; var kt = ktGet(); kt[k] = Date.now(); try { oSet.call(ST, ktK(), JSON.stringify(kt)); } catch (e) {} push(); }
    P.setItem = function (k, v) { var same = this === ST && KEYS.test(k) && oGet.call(this, k) === String(v), r = oSet.apply(this, arguments);
      if (this === ST) { if (KEYS.test(k)) { if (!same) changed(k); } else if (k === 'shpd_sb' && !pullAt) setTimeout(pull, 400); } return r; };
    P.removeItem = function (k) { var had = this === ST && oGet.call(this, k) !== null, r = oDel.apply(this, arguments); if (had) changed(k); return r; };
    /* put the account's newer settings on this device (null: taken away) and tell the page */
    function apply(m) { var hit = [], k; busy = 1;
      try { for (k in m) { if (!KEYS.test(k)) continue; var cur = oGet.call(ST, k);
        if (m[k] === null) { if (cur !== null) { oDel.call(ST, k); hit.push(k); } } else if (typeof m[k] === 'string' && cur !== m[k]) { oSet.call(ST, k, m[k]); hit.push(k); } } } catch (e) {}
      busy = 0;
      hit.forEach(function (k) { try { dispatchEvent(new StorageEvent('storage', { key: k, newValue: oGet.call(ST, k) })); } catch (e) {} });
      if (hit.length) try { dispatchEvent(new CustomEvent('shp-sync', { detail: hit })); } catch (e) {} }
    /* read the account's copy, keep the newer of each setting on both sides, and send the result back if this device had anything newer */
    function sync(up) {
      if (!uid() || !window.SHPPrefs || viewU()) return; if (going) { again = again || (up ? 2 : 1); return; } going = 1;
      var done = function () { going = 0; var a = again; again = 0; if (a) sync(a === 2); };
      SHPPrefs.get('settings').then(function (r) {
        var mine = snap(), kt = ktGet(), base = +oGet.call(ST, stampK()) || 0, fresh = !base && !Object.keys(kt).length;
        var rv = r && r.v && typeof r.v === 'object' ? r.v : null, rkt = r && r.kt && typeof r.kt === 'object' ? r.kt : {}, rt = +(r && r.t) || 0;
        var lt = function (k) { return +kt[k] || base; }, rtk = function (k) { return rv ? (+rkt[k] || rt) : -1; };
        var out = { v: {}, kt: {}, t: 0 }, take = {}, send = !rv || !r.kt, all = {}, k;   /* (an older copy without per-setting times: send it back with them) */
        for (k in mine) all[k] = 1; for (k in kt) if (KEYS.test(k)) all[k] = 1; if (rv) { for (k in rv) all[k] = 1; for (k in rkt) all[k] = 1; }
        for (k in all) { if (!KEYS.test(k)) continue;
          var L = k in mine ? mine[k] : null, Rv = rv && k in rv ? rv[k] : null, a = lt(k), b = rtk(k);
          /* a device that never synced with this account takes the account's copy as it is (a new sign-in on a shared iPad) */
          var remote = rv && (fresh || b > a);
          var val = remote ? Rv : L, at = remote ? b : Math.max(a, 0);
          if (remote) { if (Rv !== L) take[k] = Rv; } else if (L !== Rv) send = true;
          if (val !== null) out.v[k] = val; out.kt[k] = at; if (at > out.t) out.t = at; }
        if (Object.keys(take).length) apply(take);
        var nk = {}; for (k in out.kt) nk[k] = out.kt[k]; try { oSet.call(ST, ktK(), JSON.stringify(nk)); oSet.call(ST, stampK(), String(Math.max(out.t, base, 1))); } catch (e) {}
        if (send) return SHPPrefs.set('settings', out);
      }).then(done, done);
    }
    function pull() { if (window.top !== window || !uid() || !window.SHPPrefs || Date.now() - pullAt < 30e3) return; pullAt = Date.now(); sync(false); }
    pull();
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') pull(); else if (t) push(true); });   /* (hidden: send what's waiting now) */
    setInterval(function () { if (!document.hidden) { pullAt = 0; pull(); } }, 120e3);
    return { pull: pull, push: push, keys: KEYS };
  })();
  /* the screen stays on while the app is open: a presentation can sit on one screen for minutes with nobody touching it, and the
     iPad / iPhone must not dim or lock. Screen Wake Lock (iOS 16.4+, in the Home Screen app from iOS 18.4), taken again whenever
     the app comes back to the front or is touched (iOS lets it go when the app is hidden or the screen turns off). */
  (function () {
    if (window.top !== window || !navigator.wakeLock || /[?&](embed|peek)\b/.test(location.search)) return;
    var lk = null, asking = 0;
    function keep() { if (lk || asking || document.visibilityState !== 'visible') return; asking = 1;
      navigator.wakeLock.request('screen').then(function (l) { asking = 0; lk = l; l.addEventListener('release', function () { lk = null; }); }, function () { asking = 0; }); }
    keep(); document.addEventListener('visibilitychange', keep); addEventListener('pageshow', keep); addEventListener('focus', keep);
    addEventListener('pointerdown', keep, { capture: true, passive: true }); addEventListener('touchend', keep, { capture: true, passive: true });
  })();
  var APP = (window.SHPC && window.SHPC.app) || (S && S.getAttribute('data-app')) || 'home';
  H.classList.add('shpn-' + APP);
  var EMBED = /[?&]embed=/.test(location.search);   /* the SHP page inside an app, only to show Account / Settings (see embOpen) */

  /* SHPTrack: how the apps are used, for the Admin page's Insights (connect/poc/shp-poc.js). Per person and day it counts active
     time in each app (screen on and touched in the last 3 minutes, or a video playing with sound), each section's views and time,
     Custom flow adds, sessions and the device, the hour of day, Dashboard taps and script errors. Totals wait on the device
     (shpt_q) and go up once a minute and when the app is hidden, through rpc shp_track (connect/poc/supabase.sql); offline they
     keep waiting. With no server (the artifact, local tests) they land in local storage (shpd_ev) for the Admin page.
     Top window only: the Dashboard inside an app (?embed, ?peek) hands its taps to the app around it. */
  window.SHPTrack = (function () {
    var noop = function () {};
    if (window.top !== window || /[?&](embed|peek)\b/.test(location.search)) {
      return { at: noop, flow: noop, where: noop, flush: noop, crash: noop, scr: function () { return ''; }, ver: function () { return ''; }, hit: function (k) { try { if (window.top.SHPTrack) window.top.SHPTrack.hit(k); } catch (e) {} },
        door: function (k, by) { try { if (window.top.SHPTrack) window.top.SHPTrack.door(k, by); } catch (e) {} } };
    }
    var TICK = 5000, IDLE = 600e3, SESS = 30 * 60e3, Q = {}, dirty = 0, last = Date.now(), cur = '', src = null, errs = 0, sending = false, hidAt = 0;
    try { Q = JSON.parse(localStorage.getItem('shpt_q') || '{}') || {}; } catch (e) { Q = {}; }
    /* sends not yet confirmed by the server, each with its batch id; they are resent until confirmed and the server counts each id once
       (before, a send cut off by the app closing or switching apps was lost) */
    var FLY = []; try { FLY = JSON.parse(localStorage.getItem('shpt_fly') || '[]') || []; } catch (e) { FLY = []; }
    function flySave() { try { localStorage.setItem('shpt_fly', JSON.stringify(FLY)); } catch (e) {} }
    function rid() { var a = ''; for (var i = 0; i < 4; i++) a += Math.random().toString(36).slice(2, 8); return Date.now().toString(36) + a.slice(0, 16); }
    var DF = null; try { DF = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit' }); } catch (e) {}
    function day() { var d = new Date(); try { if (DF) return DF.format(d); } catch (e) {} return d.toISOString().slice(0, 10); }
    function add(kind, k, ms, n, app) {
      if (viewU()) return;   /* (viewing as someone: neither their usage nor the admin's) */
      var key = day() + '\u0001' + (app || APP) + '\u0001' + kind + '\u0001' + String(k || '').replace(/\s+/g, ' ').trim().slice(0, 80), o = Q[key] || (Q[key] = [0, 0]);
      o[0] += ms || 0; o[1] += n || 0; dirty = 1;
    }
    function save() { if (!dirty) return; dirty = 0; try { localStorage.setItem('shpt_q', JSON.stringify(Q)); } catch (e) {} }
    /* the screen as a size class and orientation ("iPad 820x1180 P"), so Insights can compare crashes per hour on each size */
    function scrK() {
      var u = navigator.userAgent || '', s = window.screen || {}, a = Math.min(s.width || 0, s.height || 0), b = Math.max(s.width || 0, s.height || 0);
      var d = /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone|iPod/.test(u) ? 'iPhone' : /Android/.test(u) ? 'Android' : 'Computer';
      /* the iPhone Duo: its screen.* always reports the outer screen, so its window says open (short side 600+) or closed
         ("Duo 669x867 L"; before Dec 17 2026 it was counted as "iPhone 466x678") */
      if (DUO) { d = 'Duo'; a = Math.round(Math.min(innerWidth, duoH())); b = Math.round(Math.max(innerWidth, duoH())); }
      else if (d === 'iPad' && b > 1.8 * a) d = 'iPhone';   /* (an iPhone asking for the desktop site says it's a Mac with touch) */
      return d + ' ' + a + 'x' + b + ' ' + (innerWidth > innerHeight ? 'L' : 'P');
    }
    /* this app's version: Fast Pitch's FPV, else the app's offline cache name (Fast Recruit 'fast-recruit-<hash>', Dashboard 'shpc-<n>') */
    var VER = APP === 'pitch' && window.FPV ? String(window.FPV) : '';
    function navV() { try { return 'nav ' + ((S && S.src && (S.src.match(/[?&]v=(\w+)/) || [])[1]) || '?'); } catch (e) { return 'nav ?'; } }
    (function () {
      var done = function (v) { if (VER) return; VER = String(v || navV()).slice(0, 60); add('ver', VER, 0, 1); };
      if (VER) { add('ver', VER, 0, 1); return; }
      setTimeout(function () { if (APP === 'pitch' && window.FPV) done(window.FPV); }, 1500);
      try { if (window.caches && caches.keys) caches.keys().then(function (ks) { var re = APP === 'recruit' ? /^fast-recruit-/ : APP === 'home' ? /^shpc-/ : /^fp-/;
        var m = ks.filter(function (k) { return re.test(k); }).pop(); setTimeout(function () { done(APP === 'pitch' && window.FPV ? window.FPV : m ? m.replace(/^fast-recruit-/, '').slice(0, 24) : ''); }, APP === 'pitch' ? 1600 : 0); }, function () { done(''); }); else setTimeout(function () { done(''); }, 1600); } catch (e) { setTimeout(function () { done(''); }, 1600); }
    })();
    function dev() {
      var u = navigator.userAgent, d = /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone|iPod/.test(u) ? 'iPhone' : /Android/.test(u) ? 'Android' : 'Computer';
      var sa = navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
      return d + ' · ' + (sa ? 'Home Screen' : 'Browser');
    }
    /* a session starts after 30 minutes away (moving between the apps stays one session) */
    function session() { var t = 0; try { t = +localStorage.getItem('shpt_ls') || 0; } catch (e) {} if (Date.now() - t > SESS) { add('sess', dev(), 0, 1); add('scr', scrK(), 0, 1); } stamp(); }
    function stamp() { try { localStorage.setItem('shpt_ls', String(Date.now())); } catch (e) {} }
    function poke() { last = Date.now(); }
    function playing() { var v = document.getElementsByTagName('video'); for (var i = 0; i < v.length; i++) if (!v[i].paused && !v[i].muted && !v[i].ended) return true; return false; }
    /* taps inside the app's own frames (the 3D Home) count as activity too */
    function frames() { var f = document.getElementsByTagName('iframe'); for (var i = 0; i < f.length; i++) { try { var w = f[i].contentWindow; if (w && !w.__shptk) { w.__shptk = 1; ['pointerdown', 'keydown', 'wheel'].forEach(function (t) { w.addEventListener(t, poke, { capture: true, passive: true }); }); } } catch (e) {} } }
    var WHERE = {
      home: function () { var d = [].slice.call(document.querySelectorAll('[role="dialog"].on[aria-label]')).pop(); return d ? d.getAttribute('aria-label') : 'Home'; },
      pitch: function () { return window.__fpWhere ? window.__fpWhere() : ''; },
      recruit: function () { if (!window.FR || !FR.snapshot) return ''; var s = FR.snapshot(); return s.page ? s.page + (s.section && s.section !== s.page ? ' › ' + s.section : '') : 'Home'; }
    };
    src = WHERE[APP] || null;
    /* a Tool open over an app (the Dashboard's see-through frame) counts as that Tool on the Dashboard, as it did when it was a page */
    var TOOLN = { cal: 'Calendar', calls: 'Contacts', forum: 'Forum', doors: 'Door counter' }, curT = '';
    function tool() { var h = document.documentElement; return APP !== 'home' && h.classList.contains('shpn-embon') ? TOOLN[h.getAttribute('data-shpn-emb')] || '' : ''; }
    function look() { var w = cur; try { w = src ? String(src() || '') : cur; } catch (e) {} if (w !== cur) { cur = w; if (w && !curT) add('sec', w, 0, 1); }
      var t = tool(); if (t !== curT) { curT = t; if (t) add('sec', t, 0, 1, 'home'); } }
    var lt = 0; function later() { clearTimeout(lt); lt = setTimeout(look, 450); }
    function tick() {
      if (document.hidden) return; frames(); look();
      if (Date.now() - last > IDLE && !playing()) return;
      add('time', '', TICK, 0); if (curT) add('sec', curT, TICK, 0, 'home'); else if (cur) add('sec', cur, TICK, 0); add('hour', String(new Date().getHours()), TICK, 0); add('scr', scrK(), TICK, 0); if (VER) add('ver', VER, TICK, 0); stamp(); save();
    }
    function flush(bye) {
      save(); if (sending) return;
      var keys = Object.keys(Q);
      if (keys.length) {
        FLY.push({ id: rid(), rows: keys.map(function (key) { var p = key.split('\u0001'), o = Q[key]; return { day: p[0], app: p[1], kind: p[2], k: p[3], ms: Math.round(o[0]), n: o[1] }; }) });
        Q = {}; dirty = 1; save();
      }
      /* the server keeps the last two weeks only */
      var old = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
      FLY = FLY.filter(function (f) { f.rows = (f.rows || []).filter(function (r) { return r.day >= old; }); return f.rows.length; }).slice(-200); flySave();
      if (!FLY.length) return;
      var cfg = window.SHPBackend || (window.SHPPrefs && SHPPrefs._cfg());
      if (!cfg) { FLY.forEach(function (f) { local(f.rows); }); FLY = []; flySave(); return; }
      var go = FLY.slice(0, bye ? 2 : 6), ids = go.map(function (f) { return f.id; });
      sending = true;
      (window.SHPBackend ? Promise.all(go.map(function (f) { return SHPBackend.track(f.rows, f.id); })) :
      SHPPrefs._tok().then(function (a) { if (!a) throw new Error('signed out');
        return Promise.all(go.map(function (f) { return SHPPrefs._req(a, 'rpc/shp_track', { method: 'POST', body: { rows: f.rows, batch: f.id }, keepalive: !!bye }); })); }))
        .then(function () { sending = false; FLY = FLY.filter(function (f) { return ids.indexOf(f.id) < 0; }); flySave(); },
          function () { sending = false; /* not sent (offline): they wait in shpt_fly and go next time */ });
    }
    function local(rows) {
      var u = null; try { u = (JSON.parse(localStorage.getItem('shp_gate') || 'null') || {}).u; } catch (e) {} if (!u) return;
      var ev = []; try { ev = JSON.parse(localStorage.getItem('shpd_ev') || '[]') || []; } catch (e) {}
      var ix = {}; ev.forEach(function (e, i) { ix[[e.u, e.day, e.app, e.kind, e.k].join('\u0001')] = i; });
      rows.forEach(function (r) { var key = [u, r.day, r.app, r.kind, r.k].join('\u0001'), i = ix[key];
        if (i == null) { r.u = u; ix[key] = ev.length; ev.push(r); } else { ev[i].ms += r.ms; ev[i].n += r.n; } });
      if (ev.length > 6000) ev = ev.slice(-6000);
      try { localStorage.setItem('shpd_ev', JSON.stringify(ev)); } catch (e) {}
    }
    /* real input only: a 'scroll' event also fires when the app scrolls itself (story rows, carousels), which kept the clock running */
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (t) { addEventListener(t, poke, { capture: true, passive: true }); });
    addEventListener('pointerup', later, { capture: true, passive: true }); addEventListener('hashchange', later); addEventListener('popstate', later);
    /* (not counted: noise with nothing to fix - "Script error." from scripts the browser hides, ResizeObserver notes, wallet / extension
       scripts that in-app browsers inject - and errors from files that aren't the app's own) */
    var ENOISE = /^Script error\.?$|ResizeObserver loop|ethereum|web3|chrome-extension|safari-extension|webkit-masked-url|__firefox__|ServiceWorker/i;
    addEventListener('error', function (e) { if (errs >= 5 || !e || !e.message || ENOISE.test(e.message)) return; var fn = String(e.filename || ''); if (fn && fn.indexOf(location.origin) !== 0 && !/^blob:|^about:/.test(fn)) return; errs++; add('err', e.message + ' · ' + String(e.filename || '').split('/').pop().split('?')[0] + ':' + (e.lineno || 0), 0, 1); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { hidAt = Date.now(); flush(true); }
      else { if (hidAt && Date.now() - hidAt > SESS) session(); hidAt = 0; poke(); later(); }
    });
    addEventListener('pagehide', function () { flush(true); });
    session(); add('open', '', 0, 1); setTimeout(look, 1500);
    setInterval(tick, TICK); setInterval(function () { flush(false); }, 60e3);
    return {
      /* the place the app is showing now ("Doorbell Camera Pro › Compare"), when the app knows better than WHERE */
      where: function (fn) { src = fn; later(); },
      at: function (k) { src = null; if (k !== cur) { cur = k || ''; if (cur) add('sec', cur, 0, 1); } },
      flow: function (k) { if (k) add('flow', k, 0, 1); },
      /* a crash (SHPFeedback): counted by section, screen and version, so Insights can rank them against time spent there */
      crash: function (place, app) { add('crash', place || cur || 'Unknown', 0, 1, app); add('cscr', scrK(), 0, 1, app); add('cver', VER || navV(), 0, 1, app); save(); setTimeout(function () { flush(true); }, 50); },
      scr: scrK, ver: function () { return VER || navV(); },
      hit: function (k) { if (k) add('tap', k, 0, 1, 'home'); },
      /* the Door counter, for Insights: each change to today's doors knocked, installs, upgrades or a tracked counter ('row'),
         by how much ('dc:doors+' 3, 'dc:doors-' 1, so the net counts), minimizing it to the pill ('pill') and changes made from
         the pill ('viapill'). Opening it counts as the Dashboard place 'Door counter' (look / WHERE). */
      door: function (k, by) { by = Math.round(+by || 0); if (!by || !/^(doors|inst|upg|row|pill|viapill)$/.test(k)) return; add('tap', 'dc:' + k + (by < 0 ? '-' : '+'), 0, Math.abs(by), 'home'); },
      flush: function () { flush(false); }
    };
  })();

  /* SHPFeedback: the Feedback form (Settings > Feedback for admins and owners, connect/poc/shp-poc.js) and crash reports that send
     themselves. Every report carries where you were, the device model, screen size and orientation, the app version and the app's
     state; crashes also carry the error and the last places you went. They go up through rpc shp_feedback (connect/poc/supabase.sql);
     offline they wait on the device (shpf_q). With no server (the artifact, local tests) they stay in local storage (shpf_local).
     Inside a frame (the Dashboard over an app, the 3D Home) it hands everything to the app around it. */
  window.SHPFeedback = (function () {
    try { if (window.top !== window && window.top.SHPFeedback) return window.top.SHPFeedback; } catch (e) {}
    var IPH = { '375x667': 'iPhone SE / 8', '375x812': 'iPhone X / XS / 11 Pro / 12–13 mini', '390x844': 'iPhone 12 / 13 / 14 / 16e', '393x852': 'iPhone 14 Pro / 15 / 15 Pro / 16',
      '402x874': 'iPhone 16 Pro / 17 / 17 Pro', '414x896': 'iPhone XR / 11 / 11 Pro Max', '420x912': 'iPhone Air', '428x926': 'iPhone 12–13 Pro Max / 14 Plus',
      '430x932': 'iPhone 14 Pro Max / 15 Plus / 15 Pro Max / 16 Plus', '440x956': 'iPhone 16 Pro Max / 17 Pro Max' };
    var IPAD = { '744x1133': 'iPad mini (6th gen or newer)', '768x1024': 'iPad 9.7" / iPad mini 5', '810x1080': 'iPad 10.2" (7th–9th gen)', '820x1180': 'iPad 10th / 11th gen / iPad Air 10.9"',
      '834x1112': 'iPad Air 3 / iPad Pro 10.5"', '834x1194': 'iPad Pro 11" / iPad Air 11"', '834x1210': 'iPad Pro 11" (M4)', '1024x1366': 'iPad Pro 12.9" / iPad Air 13"', '1032x1376': 'iPad Pro 13" (M4)' };
    var WHERE = {
      home: function () { var d = [].slice.call(document.querySelectorAll('[role="dialog"].on[aria-label]')).pop(); return d ? d.getAttribute('aria-label') : 'Dashboard'; },
      pitch: function () { return window.__fpWhere ? window.__fpWhere() : ''; },
      recruit: function () { if (!window.FR || !FR.snapshot) return ''; var s = FR.snapshot(); return s.page ? s.page + (s.section && s.section !== s.page ? ' › ' + s.section : '') : 'Home'; }
    };
    var NAMES = { home: 'Dashboard', pitch: 'Fast Pitch', recruit: 'Fast Recruit' };
    function lsg(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
    function lss(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
    function model() {
      var ua = navigator.userAgent || '', s = window.screen || {}, a = Math.min(s.width || 0, s.height || 0), b = Math.max(s.width || 0, s.height || 0), k = a + 'x' + b;
      if (DUO) return 'iPhone Duo';
      if (/iPhone|iPod/.test(ua)) return IPH[k] || 'iPhone (' + k + ')';
      if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return IPAD[k] || 'iPad (' + k + ')';
      if (/Android/.test(ua)) return ((ua.match(/Android [\d.]+; ([^;)]+)/) || [])[1] || 'Android').replace(/ Build.*/, '');
      return /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : 'Computer';
    }
    function device() {
      var ua = navigator.userAgent || '', os = (ua.match(/OS (\d+)[_.](\d+)/) || []).slice(1).join('.'), av = (ua.match(/Android ([\d.]+)/) || [])[1];
      var br = /CriOS|Chrome/.test(ua) ? 'Chrome' : /FxiOS|Firefox/.test(ua) ? 'Firefox' : /EdgiOS|Edg\//.test(ua) ? 'Edge' : /Safari/.test(ua) ? 'Safari' : 'Browser';
      var sa = navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches);
      return model() + (os && /iPhone|iPad|Macintosh/.test(ua) ? ' · iOS ' + os : av ? ' · Android ' + av : '') + ' · ' + (sa ? 'Home Screen app' : br);
    }
    function orient() { return innerWidth > innerHeight ? 'Landscape' : 'Portrait'; }
    function scr() { var s = window.screen || {}; return innerWidth + '×' + innerHeight + ' (screen ' + (s.width || 0) + '×' + (s.height || 0) + ' @' + (window.devicePixelRatio || 1) + 'x)'; }
    function place() { try { var f = WHERE[APP]; return (f && f()) || NAMES[APP] || APP; } catch (e) { return NAMES[APP] || APP; } }
    function version() { var v = []; if (window.FPV) v.push('Fast Pitch ' + window.FPV); try { var n = S && S.src && (S.src.match(/[?&]v=(\w+)/) || [])[1]; if (n) v.push('nav ' + n); } catch (e) {} return v.join(' · ') || 'nav'; }
    function cut(v, n) { var t; try { t = typeof v === 'string' ? v : JSON.stringify(v); } catch (e) { t = String(v); } return t && t.length > n ? t.slice(0, n) + '…' : t; }
    function count(sel) { try { return document.querySelectorAll(sel).length; } catch (e) { return 0; } }
    /* everything a person (or the scheduled fixer) needs to reproduce a report; no tokens or stored data, bounded in size */
    function state() {
      var o = {}, T = window.SHPTrack || {};
      try { if (APP === 'recruit' && window.FR && FR.snapshot) { var sn = FR.snapshot(); o.app = cut(sn, 1500).length >= 1500 ? cut(sn, 1500) : sn; } } catch (e) {}
      try { if (APP === 'pitch') o.app = { where: window.__fpWhere ? window.__fpWhere() : '', hash: location.hash.slice(0, 120) }; } catch (e) {}
      try { o.url = location.pathname.split('/').slice(-2).join('/') + location.search.replace(/[?&](access_token|token|code)=[^&]*/g, '') + location.hash; } catch (e) {}
      o.mode = [].filter.call(H.classList, function (c) { return /^(lite|safe|pland|pph|phone|stack|fill|port|lt|shpn-railon|shpn-hasrail)$/.test(c); }).join(' ');
      o.online = navigator.onLine; o.ua = navigator.userAgent; o.lang = navigator.language;
      try { o.tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) {}
      var s = window.screen || {}, vv = window.visualViewport;
      o.dev = { screen: (s.width || 0) + 'x' + (s.height || 0), viewport: innerWidth + 'x' + innerHeight, dpr: window.devicePixelRatio || 1, zoom: vv ? Math.round(vv.scale * 100) / 100 : 1,
        orient: orient(), standalone: !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches)),
        touch: navigator.maxTouchPoints || 0, cores: navigator.hardwareConcurrency || 0, memGB: navigator.deviceMemory || null,
        net: navigator.connection ? (navigator.connection.effectiveType || '') + (navigator.connection.saveData ? ' save-data' : '') : '' };
      try { if (performance && performance.memory) { o.heapMB = Math.round(performance.memory.usedJSHeapSize / 1048576); o.heapLimitMB = Math.round(performance.memory.jsHeapSizeLimit / 1048576); } } catch (e) {}
      o.media = { video: count('video'), playing: [].filter.call(document.getElementsByTagName('video'), function (v) { return !v.paused && !v.ended; }).length, canvas: count('canvas'), iframe: count('iframe'), img: count('img'), nodes: count('*') };
      try { o.upSec = Math.round(performance.now() / 1000); } catch (e) {}
      try { var ls0 = +localStorage.getItem('shpt_ls') || 0; if (ls0) o.lastActiveSecAgo = Math.round((Date.now() - ls0) / 1000); } catch (e) {}
      try { o.rail = localStorage.getItem('shpc_rail'); } catch (e) {}
      try { o.scr = T.scr ? T.scr() : ''; o.ver = T.ver ? T.ver() : ''; } catch (e) {}
      o.versions = vers();
      var now = Date.now(); o.trail = trail.slice(-20).map(function (t) { return [t[0], t[1], Math.round((now - t[1]) / 1000) + 's ago']; });
      o.console = logs.slice(-15);
      return o;
    }
    /* every version we can see: Fast Pitch FPV, nav, the Dashboard scripts, and the offline caches (Fast Recruit's sw version, sw CACHE) */
    var CK = [];
    try { if (window.caches && caches.keys) caches.keys().then(function (k) { CK = k.slice(0, 8); }, function () {}); } catch (e) {}
    function vers() {
      var v = {}; if (window.FPV) v.fpv = String(window.FPV);
      try { [].forEach.call(document.querySelectorAll('script[src*="?v="]'), function (x) { var m = x.src.match(/([\w-]+)\.js\?v=(\w+)/); if (m && Object.keys(v).length < 12) v[m[1]] = m[2]; }); } catch (e) {}
      if (CK.length) v.caches = CK.join(' ');
      return v;
    }
    /* the last console errors and warnings (the apps' own and the browser's), for crash reports */
    var logs = [];
    function keepLog(lv, a) { try { var t = [].map.call(a, function (x) { return x && x.stack ? String(x.message || x) + ' @ ' + String(x.stack).split('\n').slice(0, 3).join(' | ') : typeof x === 'object' ? cut(x, 200) : String(x); }).join(' ');
      logs.push([lv, new Date().toISOString().slice(11, 19), t.slice(0, 300)]); if (logs.length > 20) logs.shift(); } catch (e) {} }
    /* the last places you went, with how long ago (seconds), for crash reports */
    var trail = lsg('shpf_trail') || [], lastP = '';
    function step() { var p = place(); if (p && p !== lastP) { lastP = p; trail.push([p, Date.now()]); if (trail.length > 24) trail = trail.slice(-24); lss('shpf_trail', trail); } }
    function ctx() { step(); return { app: APP, appName: NAMES[APP] || APP, place: place(), model: model(), device: device(), screen: scr(), orientation: orient(), version: version(), info: state() }; }
    function me() { var g = lsg('shp_gate'); return g && g.u; }
    /* who sent it: the server stamps the signed-in account (shp_feedback); this copy helps on the device and offline */
    function who() { var m = lsg('shpc_me') || {}, g = lsg('shp_gate') || {}; return { id: g.u || m.id || null, name: m.n || '', role: g.role || '' }; }
    /* send one report; true once it is up (or safely kept to send later) */
    function post(row) {
      if (window.SHPBackend) return SHPBackend.feedback(row).then(function () { return true; }, function () { var q = lsg('shpf_q') || []; row._t = Date.now(); q.push(row); lss('shpf_q', q.slice(-20)); return false; });
      var cfg = window.SHPPrefs && SHPPrefs._cfg();
      if (!cfg) { var l = lsg('shpf_local') || []; row.id = Date.now(); row.created_at = new Date().toISOString(); row.status = 'new'; row.n = 1; row.author = me();
        if (row.kind === 'crash') { var d = l.filter(function (x) { return x.kind === 'crash' && x.sig === row.sig && x.status === 'new'; })[0]; if (d) { d.n++; lss('shpf_local', l); return Promise.resolve(true); } }
        l.unshift(row); lss('shpf_local', l.slice(0, 200)); return Promise.resolve(true); }
      return SHPPrefs._tok().then(function (a) { if (!a) throw new Error('signed out'); return SHPPrefs._req(a, 'rpc/shp_feedback', { method: 'POST', body: { f: row }, keepalive: true }); })
        .then(function () { return true; }, function () { var q = lsg('shpf_q') || []; row._t = Date.now(); q.push(row); lss('shpf_q', q.slice(-20)); return false; });
    }
    var flushing = false;
    function flush() {
      var q = lsg('shpf_q'); if (!q || !q.length || flushing || !navigator.onLine) return; flushing = true; lss('shpf_q', null);
      var left = q.filter(function (r) { return Date.now() - (r._t || 0) < 14 * 864e5; }), i = 0;
      (function next() { if (i >= left.length) { flushing = false; return; } var r = left[i++]; delete r._t; post(r).then(next, next); })();
    }
    function send(kind, body, extra) {
      var c = (extra && extra.ctx) || ctx(), row = { kind: kind, body: String(body || '').slice(0, 4000), app: c.app, place: c.place, model: c.model, device: c.device, screen: c.screen, orientation: c.orientation, version: c.version, info: c.info };
      row.info.user = who(); if (!row.name && row.info.user.name) row.name = row.info.user.name;
      if (extra) Object.keys(extra).forEach(function (k) { if (k === 'ctx') return; if (k === 'info') Object.keys(extra.info || {}).forEach(function (j) { row.info[j] = extra.info[j]; }); else row[k] = extra[k]; });
      return post(row);
    }
    /* crashes: script errors in the app (and its own frames), and the app closing by itself (iOS reloads a page that ran out of
       memory). At most 3 a page load, the same one once in 6 hours from this device. */
    var sent = 0, seen = lsg('shpf_seen') || {}, counted = {}, nCounted = 0;
    function sigOf(msg, at) { return (APP + '|' + String(msg || '').replace(/\d+/g, '#').slice(0, 160) + '|' + String(at || '')).slice(0, 300); }
    function crash(msg, at, more) {
      if (!me() || sent >= 3) return; var sig = sigOf(msg, at), now = Date.now();
      Object.keys(seen).forEach(function (k) { if (now - seen[k] > 6 * 36e5) delete seen[k]; });
      var pl = (more && more.place) || place();
      /* every distinct crash counts once a page load for Insights (by section, screen and version), even when the report itself is held back */
      if (!counted[sig] && nCounted < 10) { counted[sig] = 1; nCounted++; try { if (window.SHPTrack && SHPTrack.crash) SHPTrack.crash(pl, more && more.app); } catch (e) {} }
      if (seen[sig] && !(more && more.hit)) return; seen[sig] = now; lss('shpf_seen', seen); sent++;   /* (the app closing by itself: every time, each is a hit the server keeps) */
      var info = { error: String(msg || '').slice(0, 500), at: at || '' }, m2 = /^(.*?):(\d+):(\d+)$/.exec(at || ''); if (m2) { info.file = m2[1]; info.line = +m2[2]; info.col = +m2[3]; }
      if (more) Object.keys(more).forEach(function (k) { if (k !== 'app') info[k] = more[k]; });
      if (info.trail && info.trail.length) info.trailBefore = info.trail, delete info.trail;
      send('crash', String(msg || 'Crash').slice(0, 300), { sig: sig, info: info, place: pl });
    }
    var NOISE = /ResizeObserver loop|^Script error\.?$|window\.ethereum|ethereum\.|web3|chrome-extension|safari-extension|webkit-masked-url|AbortError|The operation was aborted|NotAllowedError|play\(\) request was interrupted|Load failed|Failed to fetch|NetworkError|__firefox__|__gCrWeb|__edgeTrackingPrevention|(?:update|register) a ServiceWorker|Skipping view transition/i;   /* (the last four: scripts the Firefox / Chrome / Edge iPhone browsers add to every page, and an offline update check - reports #18-#29; Skipping view transition: Safari dropping its own app-switch blend when the iPad turns mid-switch, nothing breaks - report #140) */
    var EXT = /(?:chrome|safari|moz|webkit)-extension:|webkit-masked-url:|MetaMask/i;
    function onErr(e) {
      var m = e && (e.message || (e.error && e.error.message)); if (!m || NOISE.test(m)) return;
      var f = String(e.filename || ''); if (f && f.indexOf(location.origin) !== 0 && !/^blob:|^about:/.test(f)) return;
      if (EXT.test(String((e.error && e.error.stack) || ''))) return;
      crash(m, f.split('/').slice(-2).join('/').split('?')[0] + ':' + (e.lineno || 0) + ':' + (e.colno || 0), { stack: String((e.error && e.error.stack) || '').slice(0, 4000), name: (e.error && e.error.name) || '', src: f.split('?')[0].slice(-160) });
    }
    function onRej(e) {
      var r = e && e.reason, m = r && (r.message || (typeof r === 'string' ? r : '')); if (!m || NOISE.test(m) || (r && r.name === 'AbortError')) return;
      var st = String((r && r.stack) || ''); if (EXT.test(st + ' ' + m)) return;   /* a browser extension's own failure, not the app's (webkit-masked-url: Safari hides an extension's address - report #30) */
      var at = (st.match(/[\w.-]+\.(?:js|html)(?:\?[^:]*)?:\d+:\d+/) || [''])[0].replace(/\?[^:]*/, '');
      crash('Unhandled: ' + m, at, { stack: st.slice(0, 4000), name: (r && r.name) || '' });
    }
    function hook(w) { try { if (!w || w.__shpfh) return; w.__shpfh = 1; w.addEventListener('error', onErr); w.addEventListener('unhandledrejection', onRej); w.addEventListener('webglcontextlost', function () { lostN++; lostT = Date.now(); }, true);
      var c = w.console; if (c && !c.__shpf) { c.__shpf = 1; ['error', 'warn'].forEach(function (lv) { var o = c[lv]; if (typeof o !== 'function') return; c[lv] = function () { keepLog(lv, arguments); return o.apply(this, arguments); }; }); } } catch (e) {} }
    var EMB = /[?&](embed|peek)\b/.test(location.search);
    var lostN = 0, lostT = 0, bye = function () {};   /* (graphics iOS took away, seen in this page or its frames; bye: the app reloading itself on purpose is not a crash) */
    if (!EMB) {
      hook(window);
      setInterval(function () { var f = document.getElementsByTagName('iframe'); for (var i = 0; i < f.length; i++) { try { if (f[i].contentWindow && f[i].contentWindow.location.origin === location.origin) hook(f[i].contentWindow); } catch (e) {} } }, 4000);
      /* the app closed while it was on screen: the next open reports it (Fast Recruit has its own report for this, FR.crash).
         Dec 29 2026 (report #37 kept coming back after four memory fixes, and the report held too little to say why): every
         one is now kept as a small "hit" (the server keeps the last 40, supabase/crash-hits.sql) that says how the page came back
         (gap: ms from its last sign of life to the new page; nav: 'reload' or 'navigate'; same: the same app session, so iOS
         reloaded it in place, not a person opening it again), how long the page, the place and this time on screen had lasted,
         and what the live 3D held in its last seconds (gl: big canvases, their pixels, the frames, the 3D Home's own counts;
         lag: the longest the page stood still; lost: graphics dropped by iOS). Each one is sent, not one per 6 hours. */
      var A = 'shpf_alive', prev = lsg(A), T0 = Date.now();
      var SA = !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches));
      var same = false; try { same = !!sessionStorage.getItem('shpf_s'); sessionStorage.setItem('shpf_s', String(T0)); } catch (e) {}
      /* a second window of the same app (a computer, two tabs) shares this note: the first one, still open, looked like a page that
         died to the second (Dec 29 2026). Each page answers a new one that asks, and one that gets an answer reports nothing. */
      var twin = false, bc = null; try { bc = new BroadcastChannel('shpf_alive'); bc.onmessage = function (e) { var d = e.data || {}; if (d.q === APP && d.id !== T0) bc.postMessage({ a: APP, to: d.id }); else if (d.a === APP && d.to === T0) twin = true; }; } catch (e) { bc = null; }
      if (APP !== 'recruit' && prev && prev.ok === false && prev.app === APP && Date.now() - prev.t < 25e3 && (prev.sa == null || prev.sa === SA) && (prev.s == null || prev.t - prev.s >= 3000))   /* (open under 3 s: a reload or redirect as the page opened, not a crash - report #9; iOS reloads a page that ran out of memory at once, so one that comes back later than 25 s was closed in the background or by hand - reports #17, #31) */
        (function () {
          var nav = '', t0 = T0; try { nav = (performance.getEntriesByType('navigation')[0] || {}).type || ''; if (performance.timeOrigin) t0 = performance.timeOrigin; } catch (e) {}
          var hit = { t: prev.t, gap: Math.round(t0 - prev.t), nav: nav, same: same, up: Math.round((prev.t - (prev.s || prev.t)) / 1000), p: prev.p, ps: prev.ps == null ? null : Math.round((prev.t - prev.ps) / 1000), vs: prev.vs == null ? null : Math.round((prev.t - prev.vs) / 1000),
            gl: prev.g || null, lag: prev.lag || 0, lost: prev.lost || null, m: prev.m || null, d: model(), scr: innerWidth + 'x' + innerHeight + '@' + (window.devicePixelRatio || 1), sa: SA, u: me() };
          try { hit.v = version(); hit.emu = localStorage.getItem('fpEmuDied'); hit.lite = localStorage.getItem('fpTourLite'); } catch (e) {}
          try { if (bc) bc.postMessage({ q: APP, id: T0 }); } catch (e) {}
          setTimeout(function () { if (twin) return; crash('The app closed by itself and reopened (likely out of memory)', prev.app + ':reload', { place: prev.p, closedAt: new Date(prev.t).toISOString(), trail: prev.tr, mediaBefore: prev.m || null, hit: hit }); }, 3000);
        })();
      var held = function () { var g = function (t) { return document.getElementsByTagName(t).length; }, v = document.getElementsByTagName('video'), pl = 0, ld = 0;
        for (var i = 0; i < v.length; i++) { if (!v[i].paused) pl++; if (v[i].readyState > 0) ld++; } return { video: v.length, loaded: ld, playing: pl, img: g('img'), iframe: g('iframe'), canvas: g('canvas') }; };
      /* the live 3D on screen: canvases over 300x300 in this page and its own frames (never asks a canvas for a context: that would make one) */
      var gl3d = function () {
        var o = { n: 0, mp: 0, f: [] }, px = 0;
        var scan = function (w, name) {
          var d = null; try { d = w.document; } catch (e) {} if (!d) return;
          var c = d.getElementsByTagName('canvas'), big = 0; for (var i = 0; i < c.length; i++) { var a = c[i].width * c[i].height; if (a >= 9e4) { big++; px += a; } }
          o.n += big; if (name && (big || /tour|emu|cover/.test(name))) o.f.push(name + (big ? '' : '-'));
          try { var r = w.__tour && w.__tour.renderer, q = r && r.info; if (q) o.t = [q.memory.textures, q.memory.geometries, (q.programs || []).length, q.render.calls, q.render.triangles]; } catch (e) {}
          try { if (w.__ld) o.ld = w.__warm ? 0 : Math.max(1, Math.round(w.performance.now() / 1000)); } catch (e) {}   /* (the 3D Home: still loading, and for how many seconds; 0 = it had finished. Ethan 2026-12-29: a load that sticks gets swiped shut, which reads as a crash) */
          if (name) return; var f = d.getElementsByTagName('iframe');
          for (var j = 0; j < f.length && j < 8; j++) { var src = f[j].getAttribute('src') || ''; if (!src || src === 'about:blank') continue; try { scan(f[j].contentWindow, (src.split('?')[0].split('/').slice(-2, -1)[0] || 'frame') + (/[?&]flat/.test(src) ? '.flat' : '')); } catch (e) {} }
        };
        scan(window, ''); o.mp = Math.round(px / 1e5) / 10; return o.n || o.f.length ? o : null; };
      /* the longest the page stood still (a 1 s timer running late), kept over the last two notes */
      var lagNow = 0, lagPrev = 0, lagT = Date.now(); setInterval(function () { var n = Date.now(), l = n - lagT - 1000; lagT = n; if (!document.hidden && l > lagNow && l < 6e4) lagNow = Math.round(l); }, 1000);
      var visT = T0, gone = false;
      var alive = function (ok) { if (gone && !ok) return; var m = null, g = null; try { m = held(); } catch (e) {} try { g = gl3d(); } catch (e) {}
        var lg = Math.max(lagNow, lagPrev); lagPrev = lagNow; lagNow = 0;
        lss(A, { app: APP, t: Date.now(), s: T0, ok: ok, sa: SA, p: place(), ps: trail.length ? trail[trail.length - 1][1] : T0, vs: visT, tr: trail.slice(-6), m: m, g: g, lag: lg, lost: lostN ? [lostN, lostT] : null }); };
      bye = function () { gone = true; alive(true); };
      addEventListener('pageshow', function (e) { if (e.persisted) { gone = false; visT = Date.now(); alive(document.hidden); } });
      alive(false); setInterval(function () { if (!document.hidden) { step(); alive(false); } }, 5000);
      var stT = 0; addEventListener('pointerup', function () { clearTimeout(stT); stT = setTimeout(step, 700); }, { capture: true, passive: true });
      document.addEventListener('visibilitychange', function () { if (!document.hidden) { visT = Date.now(); lagT = Date.now(); } alive(document.hidden); });
      addEventListener('pagehide', function () { alive(true); }); document.addEventListener('freeze', function () { alive(true); });
      addEventListener('online', flush); setTimeout(flush, 5000);
    }
    /* 'iPad 820x1180 P' (SHPTrack's screen key) -> 'iPad 10th / 11th gen / iPad Air 10.9"' */
    function sizeName(k) { var m = /^(\w+) (\d+)x(\d+)/.exec(k || ''); if (!m) return ''; var d = m[2] + 'x' + m[3];
      if (m[1] === 'Duo') return +m[2] >= 600 ? 'iPhone Duo open' : 'iPhone Duo closed';
      if (m[1] === 'iPhone' && +m[3] < 1.7 * +m[2]) return 'iPhone Duo';   /* (older rows: the Duo's outer screen, open or closed) */
      return m[1] === 'iPad' ? IPAD[d] || 'iPad' : m[1] === 'iPhone' ? IPH[d] || 'iPhone' : m[1]; }
    return { ctx: ctx, send: send, crash: crash, place: place, model: model, device: device, flush: flush, bye: function () { bye(); }, sizeName: sizeName,
      local: function () { return lsg('shpf_local') || []; }, setLocal: function (l) { lss('shpf_local', l); } };
  })();
  /* return check (owner's iPads only, temporary, Dec 11 2026): Ethan still saw Fast Pitch jump and resize coming back from another app,
     which no simulation reproduces. For the first 4 s after each return this notes every size event and every change to the page's
     size or Fast Pitch's stage, then sends it once as a feedback row ("Return check"), at most 12 a day from a device (shp_rtck3). */
  (function () {
    var g = null; try { g = JSON.parse(localStorage.getItem('shp_gate') || 'null'); } catch (e) {}
    var va = null; try { va = JSON.parse(localStorage.getItem('shpd_viewas') || 'null'); } catch (e) {}   /* (the owner viewing the app as a rep / manager / admin: shp_gate carries that role) */
    if (!g || (g.role !== 'owner' && !va) || !IPADT || window.top !== window || EMBED || !window.SHPFeedback) return;
    var rec = null, t0 = 0, last = '', day = new Date().toISOString().slice(0, 10), cnt = {}; try { cnt = JSON.parse(localStorage.getItem('shp_rtck3') || '{}') || {}; } catch (e) {}
    /* (Dec 13: v12.13.1 reports showed no size change on return, yet Ethan still saw it stutter: now also the frames that came late
       (jank: [ms after return, frame length]), how much of the page changed every 250 ms (mut), and videos that started) */
    var jank = [], lastF = 0, mut = [], mo = null;
    function track() { jank = []; mut = []; lastF = performance.now(); if (mo) mo.disconnect();
      try { mo = new MutationObserver(function (l) { var b = Math.floor((performance.now() - t0) / 250); mut[b] = (mut[b] || 0) + l.length; }); mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true }); } catch (e) { mo = null; } }
    document.addEventListener('playing', function (e) { var v = e.target; log('video ' + String(v.currentSrc || v.src || '').split('/').pop().slice(0, 40)); }, true);
    function sz() { var v = window.visualViewport, st = document.getElementById('stage'), b = document.body;
      var rl = document.querySelector('.shpn-rail'), rr = rl && rl.getBoundingClientRect();
      var so = screen.orientation && screen.orientation.type, wo = window.orientation;
      return innerWidth + 'x' + innerHeight + ' o' + (so || '-') + '/' + (wo == null ? '-' : wo) + ' ch' + document.documentElement.clientHeight + (rr ? ' bar' + Math.round(rr.top) + '/' + Math.round(rr.height) : '') + (v ? ' vv' + Math.round(v.width) + 'x' + Math.round(v.height) : '') + (st ? ' st' + st.style.width + '/' + st.style.height + ' ' + (st.style.getPropertyValue('--sc') || '') + ' ' + st.style.left + ',' + st.style.top : '') + (b && b.style.display ? ' body:' + b.style.display : '') + (b && b.style.height ? ' bh' + b.style.height : ''); }
    var pre = [];   /* (Dec 12: the last 3 s on screen before leaving, to see iPadOS's leaving turn) */
    function log(what) { if (!rec) { if (!document.hidden) { var n = performance.now(); pre.push([Math.round(n), what, sz()]); while (pre.length && n - pre[0][0] > 3000) pre.shift(); if (pre.length > 40) pre.shift(); } return; } var s = sz(); rec.push([Math.round(performance.now() - t0), what, s === last ? '=' : s]); last = s; if (rec.length > 120) rec.shift(); }
    ['resize', 'orientationchange', 'focus', 'blur', 'pageshow'].forEach(function (ev) { addEventListener(ev, function (e) { log(ev + (e.isTrusted ? '' : '*')); }, true); });
    if (window.visualViewport) visualViewport.addEventListener('resize', function () { log('vv'); }, true);
    window.__shpGateLog = log;   /* (sees the size events the gate holds back, which never reach the listeners here) */
    function watch() { if (!rec) return; var n = performance.now(); if (lastF && n - lastF > 34) jank.push([Math.round(lastF - t0), Math.round(n - lastF)]); lastF = n;
      var s = sz(); if (s !== last) log('frame'); if (n - t0 < 4000) requestAnimationFrame(watch); else done(); }
    function done() { var r = rec; rec = null; if (mo) { mo.disconnect(); mo = null; } if (!r || (cnt[day] || 0) >= 12) return; var c = {}; c[day] = (cnt[day] || 0) + 1; cnt = c;
      try { localStorage.setItem('shp_rtck3', JSON.stringify(cnt)); } catch (e) {}
      SHPFeedback.send('other', 'Return check (automatic): what moved in the 4 s after coming back to ' + ({ home: 'the Dashboard', pitch: 'Fast Pitch', recruit: 'Fast Recruit' }[APP] || APP), { info: { returnCheck: r, jank: jank, mut: mut.map(function (x) { return x || 0; }), vt: document.documentElement.classList.contains('shpn-vt'), leave: leave, before: rec0, stuck: localStorage.getItem('shp_shorth'), screen0: screen.width + 'x' + screen.height } }); }
    var rec0 = '', leave = [];
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { rec0 = sz(); var n = performance.now(); leave = pre.map(function (x) { return [x[0] - Math.round(n), x[1], x[2]]; }); pre = []; return; }
      rec = []; t0 = performance.now(); last = ''; track(); log('visible'); requestAnimationFrame(watch);
      setTimeout(function () { try { SHPFeedback.flush(); } catch (e) {} }, 6000);   /* (Dec 12: none arrived from v12.12.7; a report kept for later went out only when the app opened fresh) */
    }, true);
    /* (Dec 12: also a page opened by a reload, e.g. the auto-update reloading on return, labelled with what reloaded it) */
    try { var nv = performance.getEntriesByType('navigation')[0]; if (nv && nv.type === 'reload') { rec = []; t0 = 0; last = ''; track(); log('reload' + (sessionStorage.getItem('shpn_upd') ? ' (auto-update ' + sessionStorage.getItem('shpn_upd') + ')' : '')); requestAnimationFrame(watch); } } catch (e) {}
    /* (iPadOS windowing can switch apps without hiding the page: then only blur / focus tell, so a focus after a blur starts one too) */
    var blurAt = 0; addEventListener('blur', function () { blurAt = performance.now(); if (!rec) rec0 = sz(); }, true);
    addEventListener('focus', function () { if (rec || !blurAt || document.hidden) return; rec = []; t0 = performance.now(); last = ''; track(); log('focus-start ' + Math.round(t0 - blurAt) + 'ms away'); requestAnimationFrame(watch); }, true);
  })();

  var LOGO = '<svg class="lg" viewBox="20 4 1620 380" aria-hidden="true"><path d="M1343.07 303.45c-21.88 0-39.58 17.52-39.58 39.15 0 21.62 17.69 39.15 39.58 39.15 21.82 0 39.58-17.53 39.58-39.15 0-21.63-17.76-39.15-39.58-39.15z"/><path d="M1462.07 45l-155.72 141.25v52.92c57.67-20.1 120.93 9.9 141.22 67 4.19 11.7 6.32 24.03 6.32 36.43 0 12.74-2.26 24.93-6.32 36.34h134.03c20.02 0 36.25-16.04 36.25-35.84v-156.85L1462.07 45z"/><path d="M353.81 5.85c-21.85 0-39.56 17.52-39.56 39.15 0 21.62 17.71 39.15 39.56 39.15 21.85 0 39.57-17.53 39.57-39.15 0-21.63-17.72-39.15-39.57-39.15z"/><path d="M353.81 113.32c-18.19 0-32.93 14.59-32.93 32.58v232.13h65.85V145.91c0-17.99-14.74-32.59-32.92-32.59z"/><path d="M741.61 5.85c-21.88 0-39.58 17.52-39.58 39.15 0 21.62 17.69 39.15 39.58 39.15 21.82 0 39.58-17.53 39.58-39.15 0-21.63-17.76-39.15-39.58-39.15z"/><path d="M741.61 113.32c-18.23 0-32.93 14.59-32.93 32.58v232.13h65.85V145.9c0-17.98-14.77-32.58-32.92-32.58z"/><path d="M1158.75 73.24c0-17.99-14.7-32.58-32.93-32.58-18.16 0-32.93 14.59-32.93 32.58v217.03c0 56.68 33.46 87.78 88.74 87.78h50.62v-56.97h-36.98c-25.34 0-36.45-14.02-36.45-36.09V174.4h73.44v-56.93h-73.37V73.24z"/><path d="M960.19 113.57c-38.65 0-63.86 20.48-74.7 39.99h-6.79v-7.66c0-17.99-14.77-32.58-32.93-32.58-18.23 0-32.93 14.59-32.93 32.58v232.13h67.52V231.71c0-33.08 26.27-58.16 58.74-58.16s53.21 21.58 53.21 53.67v150.82h65.85V212.75c0-56.13-37.12-99.18-97.91-99.18z"/><path d="M548.88 305.76h-4.14l-64.91-188.29h-70.64l86.31 228.93c10.8 28.23 42.67 42.46 71.19 31.78 14.78-5.54 26.46-17.07 32.07-31.68l86.77-229.03h-72.25z"/><path d="M225.45 117.47h72.24l-86.76 228.97c-10.77 28.21-42.61 42.44-71.11 31.78-14.85-5.55-26.57-17.17-32.15-31.88L21.41 117.47h70.65l64.86 188.29h4.19z"/></svg>';
  var SHPW = '<span class="shpn-word"><svg viewBox="1296 36 312 352" aria-hidden="true"><path d="M1343.07 303.45c-21.88 0-39.58 17.52-39.58 39.15 0 21.62 17.69 39.15 39.58 39.15 21.82 0 39.58-17.53 39.58-39.15 0-21.63-17.76-39.15-39.58-39.15z"/><path d="M1462.07 45l-155.72 141.25v52.92c57.67-20.1 120.93 9.9 141.22 67 4.19 11.7 6.32 24.03 6.32 36.43 0 12.74-2.26 24.93-6.32 36.34h134.03c20.02 0 36.25-16.04 36.25-35.84v-156.85L1462.07 45z"/></svg>SHP</span>';
  var IC = {
    home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.2 12 4.5l8 6.7V20h-5.4v-5.4H9.4V20H4z"/></svg>',
    pitch: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.2 2.8 5.2 13.4h6.1l-1 7.8 8-10.6h-6.1z"/></svg>',
    recruit: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.2" r="3.3"/><path d="M2.8 20c.4-3.5 3-6 6.2-6s5.8 2.5 6.2 6"/><circle cx="17.2" cy="9.4" r="2.5"/><path d="M16.6 14.3c2.6.2 4.4 2.4 4.7 5.2"/></svg>',
    pulse: '<svg viewBox="-12 -10 194 207" aria-hidden="true"><path class="f" d="M9 0H101Q107 0 111 4L166 59Q170 63 170 69V76Q170 90 156 90H90L4 4Q0 0 9 0Z"/><path class="f" d="M90 95V172Q90 187 75 187H15Q0 187 0 172V110Q0 95 15 95Z"/></svg>',
    book: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.8" y="5" width="18.4" height="14" rx="3.5"/><path class="f" d="M10 9.2v5.6l4.8-2.8z"/></svg>',   /* Conveyour: training videos */
    ext: '<svg class="shpn-ext" viewBox="0 0 12 12" aria-hidden="true"><path d="M3.5 8.5 8.5 3.5M4.5 3.5h4v4"/></svg>',
    burger: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5h16M4 12h16M4 17.5h16"/></svg>',
    x: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg>'
  };
  var PICK = (window.SHPC && window.SHPC.picker) || (ROOT + 'index.html?pick');
  /* sign-in gate: the SHP page (connect/poc/shp-data.js) keeps shp_gate up to date. Signed out, access removed, or this app
     turned off for the person: back to the SHP page, which shows sign-in or says the app is off. */
  if (APP === 'pitch' || APP === 'recruit') {
    try { var G = JSON.parse(localStorage.getItem('shp_gate') || 'null');
      if (!G || !G.u || G.off || G.bad || G.nm || (G.apps && G.apps[APP] === false)) { location.replace(PICK); return; } } catch (e) {}
  }
  /* the Dashboard turned off for this person (Admin > People > Apps): no way to it from the apps; their app's own home instead */
  var NODASH = false; try { var G1 = JSON.parse(localStorage.getItem('shp_gate') || 'null'); NODASH = !!(G1 && G1.u && G1.apps && G1.apps.home === false && APP !== 'home'); } catch (e) {}
  if (NODASH) document.documentElement.classList.add('shpn-nodash');
  var APPS = [
    { k: 'home', n: 'Dashboard', url: APP === 'home' ? null : PICK },
    { k: 'pitch', n: 'Fast Pitch', url: ROOT + 'pitch/index.html' },
    { k: 'recruit', n: 'Fast Recruit', url: ROOT + 'recruit/index.html' },
    { k: 'pulse', n: 'Pulse', url: 'https://pulse.vivint.com', ext: 1 },
    { k: 'book', n: 'Conveyour', url: 'https://dthvivinttraining.conveyour.com/ui/portal/', ext: 1 }
  ];
  if (NODASH) APPS.shift();

  /* ---------- small helpers ---------- */
  function toTop() { var el = document.querySelector('.app'); try { (el && el.scrollHeight > el.clientHeight ? el : window).scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { if (el) el.scrollTop = 0; scrollTo(0, 0); } }
  var toastEl = null;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'shpn-toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(toastEl._t); toastEl._t = setTimeout(function () { toastEl.classList.remove('on'); }, 2200);
  }
  /* instant pressed state on touch (iOS only shows :active with a touch listener; this works everywhere) */
  function press(el) {
    var off = function () { setTimeout(function () { el.classList.remove('pressed'); }, 90); };
    el.addEventListener('pointerdown', function () { el.classList.add('pressed'); }, { passive: true });
    el.addEventListener('pointerup', off, { passive: true }); el.addEventListener('pointercancel', off, { passive: true }); el.addEventListener('pointerleave', off, { passive: true });
  }
  var leaving = false;
  /* does the page at this address come up light? Only some pages of an app have a light look: each page notes what it showed (shpc_ltp), so the
     fade to it has its colour. Never visited in light: the Dashboard and Fast Pitch's home are light, the rest dark */
  function ltKey(app, hash) { return app + ':' + ((/^#(?:go=)?([\w-]+)/.exec(hash || '') || [])[1] || 'home'); }
  function ltWant() { var v = 'dark'; try { v = localStorage.getItem('shpc_theme') || 'dark'; } catch (e) {} return v === 'light' || (v === 'auto' && !!(window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches)); }
  function ltMap() { try { return JSON.parse(localStorage.getItem('shpc_ltp') || '{}') || {}; } catch (e) { return {}; } }
  function goLt(url) { if (!ltWant()) return false; var m = /(?:^|\/)(pitch|recruit)\/(?:index\.html)?(?:\?[^#]*)?(#.*)?$/.exec(url); if (!m) return !/^https?:/.test(url) || url.indexOf(location.origin) === 0;
    var k = ltKey(m[1], m[2]), v = ltMap()[k]; return v === undefined ? k === 'pitch:home' : !!v; }
  function ltNote() { if (EMBED || APP === 'home' || window.top !== window || !ltWant()) return; var h = ''; try { h = APP === 'pitch' ? (window.fpHere ? String(fpHere() || '') : '') : location.hash; } catch (e) {} if (h && h.charAt(0) !== '#') h = '#go=' + h.replace(/^go=/, '');
    var k = ltKey(APP, h), v = H.classList.contains('lt') ? 1 : 0, m = ltMap(); if (m[k] !== v) { m[k] = v; try { localStorage.setItem('shpc_ltp', JSON.stringify(m)); } catch (e) {} } }
  /* cross-document view transitions (Safari 18.2+, the shpvt head snippet in every page): app switches blend from the old screen */
  var VTX = window.top === window && 'CSSViewTransitionRule' in window && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function leave(url, el) {
    if (leaving) return; try { noteHere(); ltNote(); } catch (e) {} leaving = true; H.classList.add('shpn-going');
    if (url.indexOf(PICK) === 0) try { sessionStorage.setItem('shp_arrive', 'leave:' + Date.now()); } catch (e) {}   /* the Dashboard's arrival (index.html head) */
    if (el) el.classList.add('busy');
    try { if (pill) pillCache(); } catch (e) {}   /* (now, not at pagehide: the next page's head can read before this one hides) */
    if (VTX) { if (Date.now() < dcKeepT) dcLeave(); location.href = url; return; }   /* the browser holds this screen until the next is drawn, then blends: no fade to black */
    var f = document.createElement('div'); f.className = 'shpn-leave'; if (goLt(url)) f.classList.add('lt'); document.body.appendChild(f);
    requestAnimationFrame(function () { requestAnimationFrame(function () { f.classList.add('on'); }); });
    setTimeout(function () { location.href = url; }, 190);
  }
  /* coming back to the app (iPad app switcher, Home Screen, another tab): iPadOS resizes the page for its snapshots and can hand it back
     with a stale size, so the app's own fit (Fast Recruit's canvas, Fast Pitch's safe area) ran once with the wrong screen and was left
     shrunk in a corner. Ask it to fit again a few times while the size settles. */
  if (APP !== 'home') (function () {
    var tt = [], last = '', syn = false;
    function dims() { var v = window.visualViewport; return [innerWidth, innerHeight, v ? Math.round(v.width) : 0, v ? Math.round(v.height) : 0].join('x'); }
    addEventListener('resize', function () { if (!syn) last = dims(); });   /* the size the apps last fit to */
    function check() { if (document.hidden || window.__shpBack || dims() === last) return; last = dims(); syn = true; try { dispatchEvent(new Event('resize')); } finally { syn = false; } }
    function refit() { tt.forEach(clearTimeout); tt = [60, 250, 600, 1200, 2000].map(function (ms) { return setTimeout(check, ms); }); }   /* (60 / 250 wait out an iPad's size gate) */
    last = dims();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) refit(); });
    addEventListener('pageshow', refit); addEventListener('focus', refit);
  })();
  addEventListener('pageshow', function (e) {   /* back from another app (back-forward cache): undo the fade */
    if (!e.persisted) return; leaving = false; H.classList.remove('shpn-going');
    [].forEach.call(document.querySelectorAll('.shpn-leave'), function (f) { f.remove(); });
    [].forEach.call(document.querySelectorAll('.shpn-app.busy'), function (b) { b.classList.remove('busy'); });
  });

  /* ---------- the app selector ---------- */
  function selector() {
    var w = document.createElement('div'); w.className = 'shpn-apps'; w.setAttribute('role', 'navigation'); w.setAttribute('aria-label', 'Tools');
    APPS.forEach(function (a) {
      var on = a.k === APP, el;
      if (a.ext) { el = document.createElement('a'); el.href = a.url; el.target = '_blank'; el.rel = 'noopener'; }
      else { el = document.createElement('button'); el.type = 'button'; }
      el.className = 'shpn-app' + (on ? ' on' : '') + (a.soon ? ' soon' : ''); el.dataset.shpnApp = a.k;
      el.setAttribute('aria-label', (a.k === 'home' ? 'Dashboard' : a.n) + (on ? ' (open now)' : a.soon ? ' (coming soon)' : a.ext ? ' (opens in Safari)' : ''));
      if (on) el.setAttribute('aria-current', 'page');
      el.innerHTML = IC[a.k] + '<span>' + a.n + '</span>' + (a.ext ? IC.ext : '') + (a.soon ? '<b class="shpn-soon">Soon</b>' : '');
      press(el);
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        if (a.ext) { setTimeout(close, 250); return; }   /* the link opens Pulse outside the app */
        e.preventDefault();
        if (on) { close(); if (APP === 'home') toTop(); return; }
        if (a.soon) { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); toast(a.soon + ' is coming soon'); return; }
        if (a.k === 'pitch' || a.k === 'recruit') try { localStorage.setItem('shpc_last', a.k); } catch (x) {}
        leave(landing(a), el);
      });
      w.appendChild(el);
    });
    return w;
  }

  /* ---------- HOOK for full-screen sheets / modals: the corner hides while one is up ----------
     document.documentElement.classList.toggle('shp-sheet', open), or SHPNav.sheet(open) (counts nested sheets). */
  var sheets = 0;
  function sheet(open) { sheets = Math.max(0, sheets + (open ? 1 : -1)); var on = sheets > 0; if (H.classList.contains('shp-sheet') !== on) H.classList.toggle('shp-sheet', on); }

  /* ---------- close whichever menu is open ---------- */
  function close() {
    if (dw && dw.classList.contains('on')) return shpClose();
    if (APP === 'pitch') { if (typeof window.closeMenu === 'function') window.closeMenu(); return; }
    var x = document.querySelector('.dw .dw-x'); if (x) x.click();
  }

  /* ---------- the corner: hamburger + Vivint logo (SHP page, Fast Recruit) ---------- */
  var corner = null;
  function makeCorner(onMenu, onLogo, logoLabel, mark) {
    corner = document.createElement('div'); corner.className = 'shpn-corner';
    corner.innerHTML = '<button type="button" class="shpn-burger" aria-label="Menu" aria-expanded="false">' + IC.burger + '</button>'
      + '<button type="button" class="shpn-logo" aria-label="' + logoLabel + '">' + (mark || LOGO) + '</button>';
    var b = corner.querySelector('.shpn-burger'), l = corner.querySelector('.shpn-logo');
    press(b); press(l);
    b.addEventListener('click', function (e) { e.stopPropagation(); onMenu(); });
    l.addEventListener('click', function (e) { e.stopPropagation(); onLogo(); });
    document.body.appendChild(corner);
    return corner;
  }
  /* clip-path start: the card opens out of the hamburger */
  function fromBurger(card) {
    var bb = H.classList.contains('shpn-hasrail') ? document.querySelector(DUO ? 'body > .shpn-rtm' : 'body > .shpn-rmn')
      : APP === 'home' ? document.querySelector('.brand .hbm') : corner && corner.querySelector('.shpn-burger'); if (!bb) return;
    var b = bb.getBoundingClientRect(), r = card.getBoundingClientRect();
    if (!r.width) return;
    card.style.setProperty('--ct', Math.max(0, b.top - r.top) + 'px'); card.style.setProperty('--cl', Math.max(0, b.left - r.left) + 'px');
    card.style.setProperty('--cr', Math.max(0, r.right - b.right) + 'px'); card.style.setProperty('--cb', Math.max(0, r.bottom - b.bottom) + 'px');
  }

  /* ---------- SHP page: its own menu ---------- */
  var dw = null, lastFocus = null;
  var SEC_IC = {
    doors: '<svg viewBox="0 0 24 24"><path d="M4.5 20.5h15M6.5 20.5V5a1.5 1.5 0 0 1 1.5-1.5h8A1.5 1.5 0 0 1 17.5 5v15.5"/><path d="M14 12.3v.4"/></svg>',
    calls: '<svg viewBox="0 0 24 24"><path d="M5 4h3.5l1.8 4.6-2.3 1.4a11 11 0 0 0 6 6l1.4-2.3L20 15.5V19a1.5 1.5 0 0 1-1.6 1.5A16 16 0 0 1 3.5 5.6 1.5 1.5 0 0 1 5 4z"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
    forum: '<svg viewBox="0 0 24 24"><path d="M20.5 11.2a7.4 7.4 0 0 1-10.7 6.6L4.2 19.2l1.5-4.6a7.4 7.4 0 1 1 14.8-3.4z"/><path d="M9 10h7M9 13.2h4.4"/></svg>',
    fb: '<svg viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5A8 8 0 1 1 21 12z"/></svg>',
    set: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.1-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.56-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.56-1.1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.56 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.56 1z"/></svg>',   /* (the Dashboard header's gear) */
    soc: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r=".9"/></svg>',
    ann: '<svg viewBox="0 0 24 24"><path d="M6 9.5a6 6 0 0 1 12 0c0 4.6 1.8 6.3 2.6 7H3.4c.8-.7 2.6-2.4 2.6-7z"/><path d="M10 19.5a2.2 2.2 0 0 0 4 0"/></svg>',
    vid: '<svg viewBox="0 0 24 24"><rect x="2.8" y="5" width="18.4" height="14" rx="3.5"/><path d="M10 9.2v5.6l4.8-2.8z"/></svg>',
    srch: '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>',
    res: '<svg viewBox="0 0 24 24"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H10l2 2.5h5.5A2.5 2.5 0 0 1 20 9v8.5a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5z"/><path d="M8.5 13.5h7"/></svg>',
    top: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg>'
  };
  /* the app version (nav/ver.js, written by tools/navstamp.py on every build), small and quiet at the bottom of every menu, so you can
     tell which build this device is running. It comes with the page (each app's offline helper fetches it like the page), never live. */
  function verEl() {
    var v = window.SHP_VER; if (!v) return null;
    var e = document.createElement('div'); e.className = 'shpn-ver'; e.setAttribute('aria-label', 'Version ' + v); e.textContent = 'v' + v; return e;
  }
  function verAdd(after) { if (!after || !after.parentNode || after.parentNode.querySelector(':scope > .shpn-ver')) return; var e = verEl(); if (e) after.after(e); }
  /* The Dashboard menu (Ethan 2026-12-18): every button looks like what it does. Search is a search field at the top; the four apps
     (Tools too since 2026-12-29) are app icons, the Tools that open as a card are tiles with an icon chip, all under Tools; the other places are plain rows; Settings sits at the very bottom,
     beside the version, with no title. Wherever the side bar shows with the menu (iPads, the upright iPhone), the menu lists only the
     apps and Tools that are NOT on the bar (shpc_order.railoff): the bar already has the rest. Phones held sideways have no bar, so
     there it lists them all. Filled fresh on every open, so a change to the bar shows at once. */
  var APC = { pitch: '5, 229, 175', recruit: '223, 255, 26', pulse: '255, 102, 204', book: '255, 135, 54' };   /* (the Dashboard tiles' colours) */
  var MTOOLS = [{ rk: 'cal', k: 'cal', n: 'Calendar' }, { rk: 'con', k: 'calls', n: 'Contacts' }, { rk: 'forum', k: 'forum', n: 'Forum' }, { rk: 'doors', k: 'doors', n: 'Door counter' }];
  function menuBar() { return H.classList.contains('shpn-hasrail') || !!(window.matchMedia && matchMedia('(max-aspect-ratio: 999/1000) and (max-width: 599px)').matches); }
  function shpGo(p) { return function () { if (window.shpcGo) window.shpcGo('shp:' + p); }; }
  function shpBuild() {
    dw = document.createElement('div'); dw.className = 'shpn-dw'; dw.setAttribute('role', 'dialog'); dw.setAttribute('aria-modal', 'true'); dw.setAttribute('aria-label', 'Menu');
    dw.innerHTML = '<div class="shpn-scrim"></div><nav class="shpn-card"><div class="shpn-h">' + SHPW + '<span class="sub">Smart Home Pros</span>'
      + '<button type="button" class="shpn-x" aria-label="Close menu">' + IC.x + '</button></div><div class="shpn-mbody"></div></nav>';
    var card = dw.querySelector('.shpn-card'); card.tabIndex = -1;
    dw.querySelector('.shpn-scrim').addEventListener('click', shpClose);
    var x = dw.querySelector('.shpn-x'); press(x); x.addEventListener('click', shpClose);
    document.body.appendChild(dw);
  }
  function shpFill() {
    var body = dw.querySelector('.shpn-mbody'); body.innerHTML = '';
    var bar = menuBar(), off = railOff();
    var onBar = function (rk) { return bar && off.indexOf(rk) < 0; };
    var add = function (el, cls, html) { var e = document.createElement(el); if (cls) e.className = cls; if (html != null) e.innerHTML = html; body.appendChild(e); return e; };
    var label = function (t) { add('div', 'shpn-lb', null).textContent = t; };
    var btn = function (parent, cls, html, fn) { var b = document.createElement('button'); b.type = 'button'; b.className = cls; b.innerHTML = html; press(b);
      b.addEventListener('click', fn); parent.appendChild(b); return b; };
    var later = function (fn) { return function () { shpClose(); setTimeout(fn, 220); }; };
    /* search: a field, not a button to a page. The search opens inside the tap, so iOS raises the keyboard at once */
    if (window.shpcSearch) btn(body, 'shpn-sb', SEC_IC.srch + '<span>Search or ask</span>', function () { lastFocus = null; try { shpcSearch.open(); } catch (e) {} shpClose(); }).setAttribute('aria-label', 'Search or ask');
    /* apps not on the bar: app icons in their own colour */
    var apps = appOrder().filter(function (a) { return !onBar(a.k) && !toolOff(a.k); });
    if (apps.length) {
      label('Tools'); var ag = add('div', 'shpn-ag', null);
      apps.forEach(function (a) {
        var el = a.ext ? document.createElement('a') : document.createElement('button');
        if (a.ext) { el.href = a.url; el.target = '_blank'; el.rel = 'noopener'; } else el.type = 'button';
        var nm = (APPS.filter(function (x) { return x.k === a.k; })[0] || a).n;   /* (the full name: the bar's labels are short) */
        el.className = 'shpn-ap'; el.style.setProperty('--ac', APC[a.k] || '5, 229, 175'); el.setAttribute('aria-label', nm + (a.ext ? ' (opens in Safari)' : ''));
        el.innerHTML = '<i>' + (IC[a.k] || '') + '</i><span>' + nm + '</span>' + (a.ext ? IC.ext : ''); press(el);
        el.addEventListener('click', function (e) { e.stopPropagation(); if (a.ext) { setTimeout(shpClose, 250); return; } e.preventDefault();
          if (a.k === 'pitch' || a.k === 'recruit') try { localStorage.setItem('shpc_last', a.k); } catch (x) {}
          leave(landing(a), el); });
        ag.appendChild(el);
      });
    }
    /* Tools not on the bar: tiles with an icon chip (they open as a card over the page) */
    var tools = MTOOLS.filter(function (t) { return !onBar(t.rk) && !toolOff(t.rk); });
    if (tools.length) { if (!apps.length) label('Tools'); var tg = add('div', 'shpn-g', null);
      tools.forEach(function (t) { btn(tg, 'shpn-t', SEC_IC[t.k] + '<span>' + t.n + '</span>', later(shpGo(t.k))); }); }
    /* the other places: plain rows */
    var more = [
      { k: 'ann', n: 'Notifications', go: function () { var b = document.querySelector('.brand .annb'); if (b) b.click(); } },
      { k: 'res', n: 'Resources', go: shpGo('res') },
      { k: 'vid', n: 'Video library', go: shpGo('videos') },
      { k: 'soc', n: 'Shareable content', go: function () { if (window.shpcSocial) window.shpcSocial('recruit'); } }
    ].filter(function (it) { return !toolOff(it.k); });
    if (more.length) { label('More'); var sg = add('div', 'shpn-sg', null);
      more.forEach(function (it) { btn(sg, 'shpn-s', SEC_IC[it.k] + '<span>' + it.n + '</span>', later(it.go)); }); }
    /* the bottom line: Settings (no title over it) and the version */
    var ft = add('div', 'shpn-ft', null);
    btn(ft, 'shpn-set', SEC_IC.set + '<span>Settings</span>', later(function () { if (window.shpcSettings) window.shpcSettings(); else { var gb = document.querySelector('.gear'); if (gb) gb.click(); } }));
    var ve = verEl(); if (ve) ft.appendChild(ve);
  }
  function shpOpen() {
    if (!dw) shpBuild();
    if (dw.classList.contains('on')) return shpClose();
    shpFill();
    lastFocus = document.activeElement;
    var card = dw.querySelector('.shpn-card');
    dw.style.visibility = 'visible'; fromBurger(card); dw.style.visibility = '';
    void card.offsetWidth;
    dw.classList.add('on'); H.classList.add('shpn-open'); if (corner) corner.querySelector('.shpn-burger').setAttribute('aria-expanded', 'true');
    setTimeout(function () { try { card.focus({ preventScroll: true }); } catch (e) {} }, 60);   /* (the card itself: no ring on a touch screen; Tab goes on from there) */
  }
  function shpClose() {
    if (!dw || !dw.classList.contains('on')) return;
    fromBurger(dw.querySelector('.shpn-card'));
    dw.classList.remove('on'); H.classList.remove('shpn-open'); if (corner) corner.querySelector('.shpn-burger').setAttribute('aria-expanded', 'false');
    try { if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); } catch (e) {}
  }

  /* ---------- Fast Pitch: the selector under its menu header (its drawer is built once, by the page's own script) ---------- */
  /* Fast Pitch nav reserve: a solid band behind the footer, and a spacer at the end of every scrolling page (shpnav.css) */
  function pitchReserve() {
    var st = document.getElementById('stage'); if (!st) return;
    if (!document.getElementById('shpnFoot')) { var f = document.createElement('div'); f.id = 'shpnFoot'; f.setAttribute('aria-hidden', 'true'); st.appendChild(f); }
    var H2 = document.documentElement;
    var spacer = function (el) {   /* a spacer the footer's height after the scroller's last content (absolute when its content is absolute) */
      if (el.__shpnPad) return; el.__shpnPad = 1;
      var sp = document.createElement('div'); sp.className = 'shpn-endpad'; sp.setAttribute('aria-hidden', 'true');
      var last = el.lastElementChild, flow = last && /^(static|relative|sticky)$/.test(getComputedStyle(last).position);
      if (!flow) { if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; sp.style.position = 'absolute'; sp.style.left = '0'; sp.style.top = el.scrollHeight + 'px'; }
      el.appendChild(sp);
    };
    var pad = function (pg) {
      var found = false;
      [pg].concat([].slice.call(pg.querySelectorAll('*'))).forEach(function (el) {
        if (el.classList.contains('shpn-endpad') || el.clientHeight < 200) return;
        var cs = getComputedStyle(el); if (!/(auto|scroll)/.test(cs.overflowY) || el.scrollHeight <= el.clientHeight + 4) return;
        found = true; if (el.classList.contains('lpage')) return;   /* product pages: full-screen sections that page one by one; the last one is the end (no blank space past it) */
        spacer(el);
      });
      /* upright layouts: a page whose content runs a little past the footer, with nothing that scrolls, may scroll now */
      if (!found && !pg.__shpnPad && pg.id !== 'p-home') {
        var st = document.getElementById('stage'), z = st.getBoundingClientRect().height / st.offsetHeight || 1, pr = pg.getBoundingClientRect();
        var nf = parseFloat(getComputedStyle(st).getPropertyValue('--navFoot')) || 84, bottom = 0;
        [].forEach.call(pg.querySelectorAll('img, video, canvas, h1, h2, h3, p, li, span, b, a, button, small'), function (e) {
          var r = e.getBoundingClientRect(); if (!r.width || !r.height || r.height > pr.height * .6) return; var cs = getComputedStyle(e); if (cs.visibility === 'hidden' || +cs.opacity === 0) return;
          bottom = Math.max(bottom, (r.bottom - pr.top) / z); });
        var over = bottom - (pg.clientHeight - nf);
        if (over > 2 && over < 420) { pg.style.overflowY = 'auto'; pg.style.overscrollBehavior = 'contain'; pg.__shpnPad = 1;
          var sp = document.createElement('div'); sp.className = 'shpn-endpad'; sp.setAttribute('aria-hidden', 'true'); sp.style.position = 'absolute'; sp.style.left = '0'; sp.style.top = Math.ceil(bottom) + 'px'; pg.appendChild(sp); }
      }
    };
    var pages = document.querySelectorAll('#stage .page');
    var mo = new MutationObserver(function (recs) { recs.forEach(function (r) { var pg = r.target; if (pg.classList.contains('on') && !pg.__shpnSeen) { pg.__shpnSeen = 1; setTimeout(function () { pad(pg); pg.__shpnSeen = 0; }, 700); } }); });
    [].forEach.call(pages, function (pg) { mo.observe(pg, { attributes: true, attributeFilter: ['class'] }); if (pg.classList.contains('on')) setTimeout(function () { pad(pg); }, 900); });
  }
  function mountPitch() {
    var d = document.getElementById('drawer'); if (!d || d.querySelector('.shpn-apps')) return !!d;
    var h = d.querySelector('.m2-h'); if (!h) return false;
    h.after(selector());
    /* the shared menu design (shpnav.css "the menus"): a "Pages" label over the tiles, as on the Dashboard */
    var g = d.querySelector('.m2-g'); if (g && !d.querySelector('.shpn-plb')) { var lb = document.createElement('div'); lb.className = 'm2-l shpn-plb'; lb.textContent = 'Pages'; g.before(lb); }
    /* sizes in CSS px: --mu = one CSS px in stage px (the stage is scaled to the screen) */
    var st = document.getElementById('stage');
    var mu = function () { var k = st ? st.getBoundingClientRect().width / (st.offsetWidth || 1) : 1; if (k > 0) d.style.setProperty('--mu', (1 / k).toFixed(4) + 'px'); };
    mu(); addEventListener('resize', function () { setTimeout(mu, 60); });
    /* on open: re-measure, and mark the page you're on */
    var mark = function () {
      if (!document.body.classList.contains('menu')) return; mu();
      var pg = document.querySelector('#stage .page.on'), cur = pg && pg.id ? pg.id.replace(/^p-/, '') : '';
      [].forEach.call(d.querySelectorAll('.m2-t[data-go], .m2-s[data-go]'), function (b) { var on = b.dataset.go === cur;
        if (b.classList.contains('on') !== on) b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    };
    new MutationObserver(mark).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    verAdd(d.querySelector('.m2-f'));
    return true;
  }

  /* ---------- Fast Recruit: corner + selector in its menu (rebuilt on every open) ---------- */
  var viaCorner = false;
  function frMenu() {
    var open = document.querySelector('.dw');
    if (open) { var x = open.querySelector('.dw-x'); if (x) x.click(); return; }
    viaCorner = true;
    var m = document.querySelector('#phdr .ph-menu');
    if (m) m.click();
    else { var ls = document.querySelectorAll('#frame .layer'), L = ls[ls.length - 1], b = L && L.querySelector('.board [data-x="Menu button"]'); if (b) b.click(); }
    setTimeout(function () { viaCorner = false; }, 0);
  }
  function frHome() {
    var open = document.querySelector('.dw'); if (open) { var x = open.querySelector('.dw-x'); if (x) x.click(); }
    var l = document.querySelector('#phdr .ph-logo');
    if (l && l.getAttribute('src')) { l.click(); return; }
    var ls = document.querySelectorAll('#frame .layer'), L = ls[ls.length - 1], im = L && L.querySelector('.board img[data-name="Vivint Logo"]'); if (im) im.click();
  }
  function frDecorate(m) {
    if (!m || !m.classList || !m.classList.contains('dw') || m.classList.contains('shpn')) return;
    m.classList.add('shpn', 'shpn-dwc');
    var inn = m.querySelector('.dw-in'), pn = m.querySelector('.dw-panel'), dock = H.classList.contains('shpn-hasrail');
    /* iPads: the menu opens beside the side bar; the app selector shows whenever the bar (which has the apps) is hidden */
    if (dock) m.classList.add('shpn-dock');
    if (inn && !inn.querySelector('.shpn-apps')) inn.insertBefore(selector(), inn.firstChild);
    /* the same layout as Fast Pitch's menu: logo + app name with What's new at the top, home / Custom flow as two tiles,
       then the sections; Video Library, Social media, Feedback as quiet links along the bottom */
    if (pn && inn && !pn.querySelector('.shpn-dwb')) {
      var bh = document.createElement('div'); bh.className = 'shpn-dwb'; bh.innerHTML = LOGO + '<span>Fast Recruit</span>';
      /* screen previews under the list: on by default, this hides them (remembered on this device) */
      if (!H.classList.contains('phone')) {
        var pvt = document.createElement('button'); pvt.type = 'button'; pvt.className = 'shpn-pvt';
        var pvSet = function () { var off = H.classList.contains('shpn-nopv'); pvt.setAttribute('aria-pressed', String(!off)); pvt.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3 16 5-5 4 4 3-3 6 6"/>' + (off ? '<path d="M4 3l16 18"/>' : '') + '</svg><span>' + (off ? 'Show previews' : 'Hide previews') + '</span>'; };
        pvSet(); pvt.addEventListener('click', function (e) { e.stopPropagation(); var off = !H.classList.contains('shpn-nopv'); H.classList.toggle('shpn-nopv', off); try { localStorage.setItem('shpc_dwpv', off ? '0' : '1'); } catch (x) {} pvSet(); });
        bh.appendChild(pvt);
      }
      var wn = m.querySelector('.dw-wn'); if (wn) wn.parentNode.removeChild(wn);   /* What's new is in Settings now */
      pn.insertBefore(bh, pn.firstChild);
      var hd = m.querySelector('.dw-head'); if (hd) inn.insertBefore(hd, inn.querySelector('.shpn-apps') ? inn.querySelector('.shpn-apps').nextSibling : inn.firstChild);
    }
    verAdd(m.querySelector('.dw-foot'));
    if (pn && corner) {   /* open out of the corner hamburger (it stays put; the menu card sits above it) */
      m.classList.add('shpn-rv');
      requestAnimationFrame(function () { fromBurger(pn); });
    }
    /* Fast Recruit lays the menu out before this runs (one frame as its own menu): start the card and its contents from their
       closed look at once, not with a fade down to it, so the unroll that follows is the only motion */
    if (!m.classList.contains('on')) { var snap = [pn, inn, m.querySelector('.dw-head')].filter(Boolean);
      snap.forEach(function (x) { x.style.setProperty('transition', 'none', 'important'); }); void m.offsetWidth; snap.forEach(function (x) { x.style.removeProperty('transition'); }); }
    H.classList.add('shpn-open'); corner && corner.querySelector('.shpn-burger').setAttribute('aria-expanded', 'true');
  }
  /* Recruit's Shareable content link: the shared library, Recruiting first */
  document.addEventListener('click', function (e) { var t = e.target && e.target.closest && e.target.closest('.dw .dw-social, #drawer [data-shp-social]'); if (!t) return;
    e.preventDefault(); e.stopPropagation(); social(t.getAttribute('data-shp-social') || (APP === 'pitch' ? 'sell' : 'recruit')); }, true);
  function frWatch() {
    /* the menu is added straight to <body> on open and removed on close: watch <body>'s children only (no subtree) */
    var mo = new MutationObserver(function (recs) {
      for (var i = 0; i < recs.length; i++) {
        var a = recs[i].addedNodes; for (var j = 0; j < a.length; j++) if (a[j].nodeType === 1 && a[j].classList.contains('dw')) frDecorate(a[j]);
        var r = recs[i].removedNodes; for (var k = 0; k < r.length; k++) if (r[k].nodeType === 1 && r[k].classList.contains('dw') && !document.querySelector('.dw')) {
          if (H.classList.contains('shpn-open')) H.classList.remove('shpn-open');
          corner && corner.querySelector('.shpn-burger').setAttribute('aria-expanded', 'false');
        }
      }
    });
    mo.observe(document.body, { childList: true });
    /* the menu closing: its class 'on' goes first (the card animates back into the corner), then it is removed */
    document.addEventListener('click', function (e) { var t = e.target; if (t && t.closest && t.closest('.dw-x, .dw-scrim') && H.classList.contains('shpn-open')) {
      var m = document.querySelector('.dw.shpn-rv .dw-panel'); if (m) fromBurger(m); H.classList.remove('shpn-open'); } }, true);
  }

  /* iPhone held upright: the corner (logo + hamburger) goes to the TOP left, clear of the status bar / Dynamic Island, and the
     menu opens downward from it. iPads and phones held sideways keep it bottom left. html.shpn-top marks the upright phone. */
  function topMode() {
    var ph = scrMin() < 500 || Math.min(innerWidth, innerHeight) < 500;
    var on = ph && innerHeight > innerWidth;
    if (H.classList.contains('shpn-top') !== on) H.classList.toggle('shpn-top', on);
  }
  topMode(); addEventListener('resize', topMode); addEventListener('orientationchange', function () { setTimeout(topMode, 200); });

  /* Fast Recruit: the corner (logo + hamburger) at exactly Fast Pitch's size and place. Pitch draws its corner in stage px on a canvas
     scaled to the screen (pitch/index.html fit()): iPad landscape = stage 1032 tall, 1376-1600 wide; iPad upright (ipp) = 1032 wide;
     iPhone upright (pp) = 600 wide. The same scale is worked out here (--shpn-k, plus where that stage sits: --shpn-x0 / -y0 / -b0) and
     nav/shpnav.css sizes Recruit's corner in Pitch's stage px. iPhone held sideways: Pitch shows its 4:3 stage letterboxed (its corner
     is ~13px there), so Recruit keeps its own corner size (no html.shpn-pk). */
  var pkProbe = null;
  function pitchFit() {
    if (!pkProbe) { pkProbe = document.createElement('div');
      pkProbe.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;height:100dvh;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);box-sizing:border-box;visibility:hidden;pointer-events:none;z-index:-1';
      H.appendChild(pkProbe); }
    var cs = getComputedStyle(pkProbe), t = parseFloat(cs.paddingTop) || 0, l = parseFloat(cs.paddingLeft) || 0, r = parseFloat(cs.paddingRight) || 0;
    var hh = Math.max(innerHeight, pkProbe.getBoundingClientRect().height || 0, (window.visualViewport && visualViewport.height) || 0);
    var vw = innerWidth - l - r, vh = hh - t, mn = Math.min(vw, vh);
    var pp = vh > vw * 1.15 && mn < 500, ipp = !pp && vh > vw * 1.05 && mn >= 500, tab = vw > vh && mn >= 500;
    var on = pp || ipp || tab;
    if (on) {
      var W = pp ? 600 : ipp ? 1032 : Math.round(Math.min(1600, Math.max(1376, 1032 * vw / vh))), SH = pp ? Math.round(600 * vh / vw) : ipp ? Math.round(1032 * vh / vw) : 1032;
      var k = Math.min(vw / W, vh / SH), top = t + vh / 2 - SH * k / 2;
      H.style.setProperty('--shpn-k', k.toFixed(5));
      H.style.setProperty('--shpn-x0', (l + vw / 2 - W * k / 2).toFixed(2) + 'px');
      H.style.setProperty('--shpn-y0', top.toFixed(2) + 'px');
      H.style.setProperty('--shpn-b0', (innerHeight - (top + SH * k)).toFixed(2) + 'px');
      H.style.setProperty('--shpn-pb', ipp ? '28px' : '8px');   /* Pitch lifts its iPad-upright footer clear of the home indicator */
    }
    if (H.classList.contains('shpn-pk') !== on) H.classList.toggle('shpn-pk', on);
  }
  if (APP === 'recruit') {
    pitchFit(); addEventListener('resize', pitchFit); addEventListener('orientationchange', function () { setTimeout(pitchFit, 250); });
    addEventListener('pageshow', pitchFit); if (window.visualViewport) visualViewport.addEventListener('resize', pitchFit);
  }

  /* ---------- iPad: the master navigation bar down the left edge (html.shpn-hasrail; open = html.shpn-railon) ----------
     Top to bottom: hamburger (this page's menu), Vivint house (the Dashboard), back | the four apps, always there (Ethan 2026-12-29;
     shpc_order.rail holds the bar's own order, apart from the Dashboard's tiles) | your photo (Settings, with Account settings inside). The hide/show button is a
     glass bubble just outside the bar's top right; hidden, it and back float at the top left. Phones keep the corner instead.
     The apps make room for it: --shpn-rx is the bar's width while it's open (0 when hidden), and each app fits its screen
     to the right of it (Fast Pitch: its safe-area probe; Fast Recruit: fit() subtracts SHPNav.railW(); SHP page: shpnav.css). */
  var RW = 76, rail = null, railTg = null;
  var RI = {
    more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle class="f" cx="5.5" cy="12" r="1.9"/><circle class="f" cx="12" cy="12" r="1.9"/><circle class="f" cx="18.5" cy="12" r="1.9"/></svg>',
    side: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="3.5"/><path d="M14.5 4.5v15"/><path class="rf" d="M14.5 4.5h2.5a3.5 3.5 0 0 1 3.5 3.5v8a3.5 3.5 0 0 1-3.5 3.5h-2.5z"/></svg>',
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5 7.5 12l7 7"/></svg>',
    cm: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 4.5h13a2 2 0 0 1 2 2v8.6a2 2 0 0 1-2 2h-6.2L8 20.3v-3.2H5.5a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2z"/><path d="M8 9.3h8M8 12.6h5"/></svg>',
    gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>',
    dash: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="7.5" height="9" rx="2"/><rect x="13" y="3.5" width="7.5" height="5" rx="2"/><rect x="3.5" y="14.5" width="7.5" height="6" rx="2"/><rect x="13" y="10.5" width="7.5" height="10" rx="2"/></svg>',
    cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8.5 3v4M15.5 3v4"/></svg>',
    dl: '<svg class="shpn-rda" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v11M7.5 11.5L12 16l4.5-4.5M7 19.5h10"/></svg>',
    ann: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5a6 6 0 0 1 12 0c0 4.6 1.8 6.3 2.6 7H3.4c.8-.7 2.6-2.4 2.6-7z"/><path d="M10 19.5a2.2 2.2 0 0 0 4 0"/></svg>',
    con: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.8h3.2l1.6 4.1-2.1 1.3a10 10 0 0 0 5.6 5.6l1.3-2.1 4.1 1.6v3.2a2 2 0 0 1-2 2A15.6 15.6 0 0 1 4.5 5.8a2 2 0 0 1 2-2z"/></svg>',
    forum: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.2a7.4 7.4 0 0 1-10.7 6.6L4.2 19.2l1.5-4.6a7.4 7.4 0 1 1 14.8-3.4z"/><path d="M9 10h7M9 13.2h4.4"/></svg>',
    doors: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.6 12h6.2M15.2 12h6.2M18.3 8.9v6.2M13.4 6.6l-2.8 10.8"/></svg>',
    house: '<svg class="shpn-rh" viewBox="1296 36 312 352" aria-hidden="true"><path d="M1343.07 303.45c-21.88 0-39.58 17.52-39.58 39.15 0 21.62 17.69 39.15 39.58 39.15 21.82 0 39.58-17.53 39.58-39.15 0-21.63-17.76-39.15-39.58-39.15z"/><path d="M1462.07 45l-155.72 141.25v52.92c57.67-20.1 120.93 9.9 141.22 67 4.19 11.7 6.32 24.03 6.32 36.43 0 12.74-2.26 24.93-6.32 36.34h134.03c20.02 0 36.25-16.04 36.25-35.84v-156.85L1462.07 45z"/></svg>'
  };
  var RAPPS = [
    { k: 'pitch', n: 'Pitch', full: 'Fast Pitch', ic: IC.pitch, url: ROOT + 'pitch/index.html' },
    { k: 'recruit', n: 'Recruit', full: 'Fast Recruit', ic: IC.recruit, url: ROOT + 'recruit/index.html' },
    { k: 'pulse', n: 'Pulse', full: 'Pulse', ic: IC.pulse, url: 'https://pulse.vivint.com', ext: 1 },
    { k: 'book', n: 'Conveyour', full: 'Conveyour', ic: IC.book, url: 'https://dthvivinttraining.conveyour.com/ui/portal/', ext: 1 }
  ];
  /* the four apps in the bar's order (shpc_order.apps) */
  function appOrder() { var o = null; try { o = JSON.parse(localStorage.getItem('shpc_order') || 'null'); } catch (e) {}
    var w = o && Array.isArray(o.apps) ? o.apps : [], r = [];
    w.forEach(function (k) { RAPPS.forEach(function (a) { if (a.k === k && r.indexOf(a) < 0) r.push(a); }); });
    RAPPS.forEach(function (a) { if (r.indexOf(a) < 0) r.push(a); }); return r; }
  /* the bar's middle group (apps, Contacts, Calendar) in one order: shpc_order.rail; the apps keep the bar's own order
     (shpc_order.apps) among the app spots; moving a tile on the Dashboard never moves the bar (Ethan 2026-12-29) */
  var RFIX = ['con', 'cal', 'forum', 'doors'];   /* (doors: the Door counter, last on the bar for everyone until they move it) */
  function railKeys() { var o = null; try { o = JSON.parse(localStorage.getItem('shpc_order') || 'null'); } catch (e) {}
    var all = RAPPS.map(function (a) { return a.k; }).concat(RFIX), r = [];
    (o && Array.isArray(o.rail) ? o.rail : []).forEach(function (k) { if (all.indexOf(k) >= 0 && r.indexOf(k) < 0) r.push(k); });
    all.forEach(function (k) { if (r.indexOf(k) < 0) r.push(k); });
    var ap = appOrder().map(function (a) { return a.k; }), i = 0;
    return r.map(function (k) { return RFIX.indexOf(k) >= 0 ? k : ap[i++]; }); }
  function saveOrder(keys) { var o = null; try { o = JSON.parse(localStorage.getItem('shpc_order') || 'null'); } catch (e) {}
    o = o && typeof o === 'object' ? o : {}; if (!Array.isArray(o.railoff)) o.railoff = railOff();   /* (the first edit keeps what was off) */
    if (!Array.isArray(o.tiles)) o.tiles = appOrder().map(function (a) { return a.k; });   /* (the Dashboard's tiles keep their own order) */
    o.rail = keys; o.apps = keys.filter(function (k) { return RFIX.indexOf(k) < 0; });
    try { localStorage.setItem('shpc_order', JSON.stringify(o)); } catch (e) {}
  }
  /* pages taken off the bar (shpc_order.railoff, follows the account): they wait under More, keeping their spot for when they come back */
  /* never edited (no shpc_order.rail or .railoff yet): only the four apps and the Counter on the bar, the rest under More */
  /* the four apps are locked on the bar (Ethan 2026-12-29): no - on them, never under More, whatever an older saved list says */
  var ROFF0 = ['con', 'cal', 'forum'];
  function railOff() { var o = null; try { o = JSON.parse(localStorage.getItem('shpc_order') || 'null'); } catch (e) {} var all = RFIX;
    return (o && Array.isArray(o.railoff) ? o.railoff : o && Array.isArray(o.rail) ? [] : ROFF0).filter(function (k, i, l) { return all.indexOf(k) >= 0 && l.indexOf(k) === i; }); }
  function setOff(list) { var o = null; try { o = JSON.parse(localStorage.getItem('shpc_order') || 'null'); } catch (e) {} o = o && typeof o === 'object' ? o : {}; o.railoff = list;
    try { localStorage.setItem('shpc_order', JSON.stringify(o)); } catch (e) {} }
  /* a Tool an owner turned off for this person (Admin > People > Tools, kept in shp_gate.apps like the apps): it leaves the bar, More
     and the menu, and nothing opens it. Bar key 'con' is the Contacts Tool ('calls') */
  /* (and an app turned off is not on the bar, in More or in the menus at all: Ethan 2026-12-12, as if it didn't exist; 'soc' =
     Shareable content, gone when both its libraries are off) */
  function gOff(t) { var G = null; try { G = JSON.parse(localStorage.getItem('shp_gate') || 'null'); } catch (e) {} return !!(G && G.u && G.apps && G.apps[t] === false); }
  function toolOff(k) { var t = k === 'con' ? 'calls' : k; if (t === 'soc') return gOff('fpsoc') && gOff('frsoc');
    if (!/^(cal|calls|forum|doors|rec|res|pitch|recruit|pulse|book)$/.test(t)) return false; return gOff(t); }
  /* each app's own Shareable content link goes with its library's switch (fpsoc: Fast Pitch's Selling, frsoc: Fast Recruit's Recruiting) */
  try { H.classList.toggle('shpn-nofpsoc', gOff('fpsoc')); H.classList.toggle('shpn-nofrsoc', gOff('frsoc')); } catch (e) {}
  function railVis() { var off = railOff(); return railKeys().filter(function (k) { return off.indexOf(k) < 0 && !toolOff(k); }); }
  function saveVis(vis) { var off = railOff(), i = 0; saveOrder(railKeys().map(function (k) { return off.indexOf(k) >= 0 || toolOff(k) ? k : vis[i++]; })); }
  var RDK = { con: 'calls', cal: 'cal', forum: 'forum' };
  function rInfo(k) { if (k === 'con') return { n: 'Contacts', full: 'Who to call', ic: RI.con }; if (k === 'cal') return { n: 'Calendar', full: 'Calendar', ic: RI.cal };
    if (k === 'forum') return { n: 'Forum', full: 'Forum', ic: RI.forum }; if (k === 'doors') return { n: 'Counter', full: 'Counter', ic: RI.doors }; return RAPPS.filter(function (a) { return a.k === k; })[0]; }
  /* iPads; on the Dashboard only once signed in (signed out, the public site and the sign-in form cover it) */
  function railWanted() { return Math.min(innerWidth, innerHeight) >= 600 && scrMin() >= 600 &&(APP !== 'home' || !!(document.body && document.body.classList.contains('pz-in-ok')) || homeSoon()); }
  /* the Dashboard: while the sign-in is still being checked, someone signed in on this device keeps the bar (no blink off and on
     arriving from an app); after 6 s without the sign-in confirmed it goes */
  var T0 = Date.now();
  function homeSoon() { if (Date.now() - T0 > 6000) return false; try { var g = JSON.parse(localStorage.getItem('shp_gate') || 'null'); return !!(g && g.u && !g.off); } catch (e) { return false; } }
  if (APP === 'home' && !EMBED) setTimeout(function () { try { if (railSync()) dispatchEvent(new Event('resize')); } catch (e) {} }, 6100);
  /* Desktop (Ethan, Dec 28 2026: "better optimized for desktop"): with a mouse, no touch screen and a window 1000 or wider, the bar is a
     wide one with words (connect/desk/desk.js draws it over this one, which stays laid out, unseen, as its working parts). iPads, the Duo and
     iPhones never match: they all report touch points. deskW: its width, 72 when closed to icons (shpc_deskmin) */
  var deskBad = false;
  function deskOn() { return !deskBad && TOPWIN && !IPH && !navigator.maxTouchPoints && innerWidth >= 1000 && !!window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches; }
  /* the Dashboard's Tools on a computer (Contacts as a list, right-click menus, large monitors), also inside the frame that shows a Tool over an app */
  if (APP === 'home' && !IPH && !navigator.maxTouchPoints && innerWidth >= 900 && !/[?&]peek\b/.test(location.search) && window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches) (function () {
    var l = document.createElement('link'), t = document.createElement('script'); l.rel = 'stylesheet'; l.href = ROOT + 'connect/desk/tools.css' + cmVer(); t.src = ROOT + 'connect/desk/tools.js' + cmVer(); t.async = true;
    l.onload = function () { document.head.appendChild(t); }; document.head.appendChild(l); })();
  function deskMin() { try { return localStorage.getItem('shpc_deskmin') === '1'; } catch (e) { return false; } }
  function deskW() { return deskMin() ? 72 : innerWidth >= 1680 ? 264 : 232; }
  function deskSync(on) {
    if (H.classList.contains('shpn-desk') !== on) H.classList.toggle('shpn-desk', on);
    var mn = on && deskMin(); if (H.classList.contains('shpn-deskmin') !== mn) H.classList.toggle('shpn-deskmin', mn);
    var w = on ? RW + 'px' : ''; if (H.style.getPropertyValue('--shpn-rw') !== w) { if (w) H.style.setProperty('--shpn-rw', w); else H.style.removeProperty('--shpn-rw'); }
    if (on && !deskSync.did) { deskSync.did = 1; var e = document.createElement('script'); e.src = ROOT + 'connect/desk/desk.js' + cmVer(); e.async = true;
      e.onerror = function () { deskBad = true; railKick(); }; document.head.appendChild(e); }   /* (its file missing: the icon bar, as before) */
    try { if (window.SHPDesk) SHPDesk.sync(on); } catch (e) {}
  }
  function railOpen() { if (railTmp || deskOn()) return true; if (duoIn()) return false; try { return localStorage.getItem('shpc_rail') !== 'off'; } catch (e) { return true; } }
  function railMe() {
    if (!rail) return;
    var m = null; try { m = JSON.parse(localStorage.getItem('shpc_me') || 'null'); } catch (e) {}
    var b = rail.querySelector('.shpn-rme'), ph = m && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(m.av || '');
    var ini = m && m.n ? m.n.trim().split(/\s+/).map(function (w) { return w[0]; }).slice(0, 2).join('').toUpperCase() : '';
    b.innerHTML = ph ? '<img src="' + m.av + '" alt="" draggable="false" decoding="sync">' : ini ? '<span>' + ini.replace(/[<>&"]/g, '') + '</span>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5c.6-4 3.8-6.5 7.5-6.5s6.9 2.5 7.5 6.5"/></svg>';
    b.classList.toggle('shpn-rph', !!ph);
    b.setAttribute('aria-label', 'Settings' + (m && m.n ? ' for ' + m.n : ''));
    railCache();
  }
  /* a copy of the bar for the next app page to draw before its first frame (the shprail script in each app page) */
  function railCache() {
    if (!rail || !railTg) return; var k = document.querySelector('body > .shpn-rbk'), l = document.querySelector('body > .shpn-rlg'), mn = document.querySelector('body > .shpn-rmn'), dl = rail.querySelector('.shpn-rdl');
    if (dl) { var don = dlMem() ? '1' : '';
      if (dl.getAttribute('data-on') !== don) dl.setAttribute('data-on', don); }
    var c = (rail.outerHTML + railTg.outerHTML + (k ? k.outerHTML : '') + (l ? l.outerHTML : '') + (mn ? mn.outerHTML : '')).replace(/ pressed\b| shpn-rlit\b| shpn-rmlit\b| shpn-rdlon\b| shpn-rdlbusy\b/g, '');
    if (APP === 'home') c = c.replace(/ shpn-rhome shpn-ron/, ' shpn-rhome');
    c = c.replace(/(<i class="shpn-rcmn"[^>]*>)[^<]+/, '$1');   /* (the Feedback count is this app's to fill in) */   /* (the next app lights its own button) */
    try { if (localStorage.getItem('shpc_railc') !== c) localStorage.setItem('shpc_railc', c); } catch (e) {}
  }
  /* the bar's buttons keep their full size (the opened iPhone Duo makes them up to 15% bigger, and its floating show / Back / Vivint row
     too: --shpn-dz). The page buttons (Dashboard to More) are centred; when the microapp buttons between them do not all fit between the
     top and bottom buttons, they scroll in a list (html.shpn-rlist) that shows as many as fit, never fewer than 2, fading at its ends.
     Only a screen too short for even 2 shrinks the buttons (--shpn-rz, down to 70%) */
  function duoZoom() {
    var di = duoIn();
    if (!rail) { H.style.removeProperty('--shpn-dz'); H.style.removeProperty('--shpn-rz'); return; }
    /* always measured at full size (the zoom lifted for the measuring, inside this one task, so nothing paints): measuring the
       zoomed bar and dividing gave 0.890 in one app and 0.891 in another after turning the iPad, a 1px shift (railcheck) */
    var z0 = H.style.getPropertyValue('--shpn-rz'); if (z0) H.style.removeProperty('--shpn-rz');
    var ap = rail.querySelector('.shpn-rapps'), tp = rail.querySelector('.shpn-rtop'), bt = rail.querySelector('.shpn-rbot'), sc = rail.querySelector('.shpn-rscr');
    if (!ap || !tp || !bt) { if (z0) H.style.setProperty('--shpn-rz', z0); return; }
    var vis = function (e) { return e && e.getBoundingClientRect().height > 0; };
    /* how far the buttons may grow (>1) or must shrink (<1) for the page buttons, as laid out now, to fit */
    var g = 14, off = function (box) { var e = [].slice.call(box.children).filter(function (x) { return vis(x) && !x.classList.contains('shpn-rdl'); }), k = box === bt ? e[0] : e[e.length - 1], sv = k && k.querySelector('svg'); if (!sv) return 0; var r = k.getBoundingClientRect(), q = sv.getBoundingClientRect(), u = r.height ? k.offsetHeight / r.height : 1;   /* (unscaled: the Dashboard shrinks its unused Back away) */
      return box === bt ? (q.top - r.top) * u : (r.bottom - q.bottom) * u; };
    /* the download button floats under the top group (nav/shpnav.css): its spot (48 + the 10 gap, its ring 4 in) is always counted,
       shown or not, so the bar is the same size in every app and never re-fits when an app has something to download */
    var tr = tp.getBoundingClientRect(), br = bt.getBoundingClientRect(), H2 = innerHeight / 2, DL = tp.querySelector('.shpn-rdl') ? 58 : 0,
      gT = Math.max(0, g - (DL ? 4 : off(tp))), gB = Math.max(0, g - off(bt));
    /* the page buttons are always centred on the bar, the bottom group at least as far below the last one as each icon sits below the
       name above it (and the back button as far above Dashboard): how far the buttons may grow (>1) or must shrink (<1) for that */
    var fit = function () { var n = ap.getBoundingClientRect().height; return n ? Math.min((H2 - (innerHeight - br.bottom)) / (n / 2 + gB + br.height), (H2 - tr.top) / (n / 2 + gT + tr.height + DL)) : 0; };
    var cnt = sc ? [].slice.call(sc.children).filter(function (e) { return e.classList.contains('shpn-ra') && getComputedStyle(e).display !== 'none'; }).length : 0;
    duoList(0); var f = fit(), k = 0;
    /* too many to show at once: the list shows as many as fit at full size; with no room for even 2, 2 and every button shrinks */
    if (f < 1 && cnt > 2) { for (k = cnt - 1; k >= 2; k--) { duoList(k); f = fit(); if (f >= 1) { f = 1; break; } } if (k < 2) { duoList(2); f = fit(); } }
    f = Math.max(.7, Math.min(di ? 1.15 : 1, f || 1)); var z = f.toFixed(3);
    if (z === '1.000') { if (H.style.getPropertyValue('--shpn-rz')) H.style.removeProperty('--shpn-rz'); } else if (H.style.getPropertyValue('--shpn-rz') !== z) H.style.setProperty('--shpn-rz', z);
    var d = di ? Math.max(1, f).toFixed(3) : '';
    if (!d) { if (H.style.getPropertyValue('--shpn-dz')) H.style.removeProperty('--shpn-dz'); } else if (H.style.getPropertyValue('--shpn-dz') !== d) H.style.setProperty('--shpn-dz', d);
  }
  /* the microapp buttons in a scrolling list under the Dashboard, k at a time (k 0: one column, every button showing), fading at whichever
     end has more to scroll to; it opens with this app's own button in view. With no k: the upright iPhone's menu bar, 3 at a time */
  function listMode() { return !railWanted() && matchMedia('(orientation: portrait) and (max-width: 599px)').matches; }
  function rEnds(sc) { var t = sc.scrollTop > 1, b = sc.scrollTop < sc.scrollHeight - sc.clientHeight - 1;
    if (sc.classList.contains('shpn-rsu') !== t) sc.classList.toggle('shpn-rsu', t); if (sc.classList.contains('shpn-rsd') !== b) sc.classList.toggle('shpn-rsd', b); }
  function duoList(k) {
    var sc = rail && rail.querySelector('.shpn-rscr'); if (!sc) return;
    if (k === undefined) k = listMode() ? 3 : 0;
    if (!sc.__ends) { sc.__ends = 1; sc.addEventListener('scroll', function () { rEnds(sc); }, { passive: true }); }
    var it = [].slice.call(sc.children).filter(function (e) { return e.classList.contains('shpn-ra') && getComputedStyle(e).display !== 'none'; });
    var lm = k > 0 && it.length > k; if (H.classList.contains('shpn-rlist') !== lm) H.classList.toggle('shpn-rlist', lm);
    if (sc.style.height) sc.style.height = '';
    if (!lm) { if (H.style.getPropertyValue('--shpn-rsh')) H.style.removeProperty('--shpn-rsh'); sc.__dl = 0; return; }
    /* (the height is the page's, --shpn-rsh, so a bar built a moment later, or the next page's first-frame copy, has it from the start) */
    var g = parseFloat(getComputedStyle(sc).rowGap) || 0, pd = parseFloat(getComputedStyle(sc).paddingTop) || 0;
    /* k whole buttons and half of the next one peeking out of the fade (Ethan 2026-12-18: a hint that there is more to scroll to;
       showing exactly k left the next button hidden in the padding, so the fade had nothing to fade). The half button's spot is
       counted in the fit, so the bar still fits */
    var ih = it[0].offsetHeight, pk = Math.round(ih / 2), hh = ih * k + g * k + pk + pd + 'px';
    if (H.style.getPropertyValue('--shpn-rsh') !== hh) H.style.setProperty('--shpn-rsh', hh);
    var pv = pk + 'px'; if (H.style.getPropertyValue('--shpn-rpk') !== pv) H.style.setProperty('--shpn-rpk', pv);
    if (!sc.__dl) { sc.__dl = 1; var on = sc.querySelector('.shpn-ron, .shpn-rlit'); if (on) sc.scrollTop = Math.max(0, on.offsetTop - (sc.clientHeight - on.offsetHeight) / 2); }
    rEnds(sc);
  }
  /* the live bar's layout at this width, for the apps' first-frame copy (the inline shprail script): list or column, the list's
     height and the button size. Without it the copy showed every button for a moment before the Duo's list took over */
  function railGeo() {
    if (APP === 'home' || !TOPWIN || !rail) return;
    var sc = rail.querySelector('.shpn-rscr'), g = { l: H.classList.contains('shpn-rlist') ? 1 : 0, rz: H.style.getPropertyValue('--shpn-rz'), dz: H.style.getPropertyValue('--shpn-dz'), sh: H.style.getPropertyValue('--shpn-rsh') };
    try { var m = JSON.parse(localStorage.getItem('shpc_railz') || '{}') || {}; if (JSON.stringify(m[innerWidth]) === JSON.stringify(g)) return;
      m[innerWidth] = g; var k = Object.keys(m); if (k.length > 8) delete m[k[0]]; localStorage.setItem('shpc_railz', JSON.stringify(m)); } catch (e) {}
  }
  /* the window's settled height at this width, for the bar's first frames in the next page (--shpn-rh, nav/shpnav.css): kept once the
     page has settled, never from its first moments (iPadOS reports a short viewport then). A window that really got shorter drops it */
  var RH0 = Date.now();
  function railH() {
    if (!TOPWIN || EMBED) return;
    var ok = Date.now() - RH0 > 1500, cur = parseFloat(H.style.getPropertyValue('--shpn-rh')) || 0;
    if (cur && ok && innerHeight < cur - 1) H.style.removeProperty('--shpn-rh');
    if (!ok || Math.min(innerWidth, innerHeight) < 600) return;
    try { var m = JSON.parse(localStorage.getItem('shpc_railh') || '{}') || {}; if (m[innerWidth] === innerHeight) return;
      m[innerWidth] = innerHeight; var k = Object.keys(m); if (k.length > 8) delete m[k[0]]; localStorage.setItem('shpc_railh', JSON.stringify(m)); } catch (e) {}
  }
  function railSync() {
    var want = railWanted(), on = want && railOpen(), dk = want && deskOn();
    RW = dk ? deskW() : duoIn() ? 84 : 76; railH(); deskSync(dk);
    if (on) duoZoom(); else duoList();
    railGeo();
    H.classList.toggle('shpn-hasrail', want); H.classList.toggle('shpn-railon', on);
    var rx = on ? RW + 'px' : '0px';
    if (H.style.getPropertyValue('--shpn-rx') !== rx) { H.style.setProperty('--shpn-rx', rx); return true; }
    return false;
  }
  /* Account settings and the gear menu open right over the app: the SHP page in a see-through frame (index.html?embed),
     kept loaded after the first use so it opens at once. The frame says when it's done (embed-close). */
  var emb = null, embReady = false, embQ = null, embK = '';
  function embOn() { return !!(emb && emb.classList.contains('on')); }
  function embGy() { var g = (H.classList.contains('shpn-desk') && document.querySelector('.shpd-me')) || rail && rail.querySelector('.shpn-rme'); return g ? Math.round(g.getBoundingClientRect().bottom) : innerHeight - 20; }
  /* the frame looks like the page under it (html.lt), also when that changes while the frame is kept or open. Its own color-scheme must be the
     same as the page's inside: when they differ, the browser paints an opaque sheet behind the frame and the app is gone */
  function embLt() { return H.classList.contains('lt'); }
  function embLook() { if (!emb) return; emb.style.colorScheme = embLt() ? 'light only' : 'dark only'; if (embReady) emb.contentWindow.postMessage({ shp: 'embed-look', lt: embLt() }, location.origin); }
  if (window.MutationObserver) (function () { var was = embLt(); new MutationObserver(function () { if (was !== embLt()) { was = embLt(); embLook(); } }).observe(H, { attributes: true, attributeFilter: ['class'] }); })();
  function embMake(k, gy, t) {
    emb = document.createElement('iframe'); emb.className = 'shpn-emb'; emb.setAttribute('title', 'Smart Home Pros'); emb.setAttribute('aria-hidden', 'true');
    emb.src = ROOT + 'index.html?pick&embed=' + k + '&gy=' + gy + (t ? '&t=' + t : '') + (embLt() ? '&lt=1' : '') + (/[?&]art\b/.test(location.search) ? '&art' : ''); embLook();
    /* (it stays unseen until the Dashboard inside has loaded: until then iPadOS paints a loading frame solid white, and the first
       Door counter, Calendar or Contacts opened over an app blinked the whole screen white, Ethan, Dec 12 2026) */
    var f = emb; f.classList.add('shpn-embld'); f.addEventListener('load', function () { embShow(f); }); document.body.appendChild(f);
  }
  function embShow(f) { f = f || emb; if (f && f.classList.contains('shpn-embld')) requestAnimationFrame(function () { f.classList.remove('shpn-embld'); }); }
  function embOpen(k, t) {
    if (toolOff(k)) return;   /* (a Tool turned off for this person) */
    if (embOn()) { var same = embK === k; embClose(); if (same ? k !== 'social' : !(k === 'social' || k === 'cal' || k === 'calls' || k === 'forum' || k === 'ann' || k === 'doors')) return; }
    embK = k;
    var msg = { shp: 'embed-open', k: k, gy: embGy(), t: t, lt: embLt() };
    if (!emb) { embMake(k, msg.gy, t); embQ = null; }
    else if (embReady) emb.contentWindow.postMessage(msg, location.origin); else embQ = msg;
    emb.classList.add('on'); emb.removeAttribute('aria-hidden'); H.classList.add('shpn-embon'); H.setAttribute('data-shpn-emb', k); backSync();
  }
  /* the app has a 3D scene loaded (html.shp-heavy, Fast Pitch): a closed frame is let go of, and made again on the next open
     (crash report #33: this hidden copy of the Dashboard sat under the 3D Home and the Smart Hub's 3D on iPads) */
  function embLight() {
    if (!emb || embOn() || !H.classList.contains('shp-heavy')) return;
    try { emb.src = 'about:blank'; } catch (e) {} emb.remove(); emb = null; embReady = false; embQ = null;
  }
  function embClose(quiet) {
    if (!embOn() || (Date.now() < dcKeepT && embK === 'doors')) return;   /* (switching apps with the Door counter open: it stays, dcMark) */ emb.classList.remove('on'); emb.setAttribute('aria-hidden', 'true'); H.classList.remove('shpn-embon');
    if (!quiet && embReady) emb.contentWindow.postMessage({ shp: 'embed-hide' }, location.origin);
    backSync();
  }
  addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data || !emb || e.source !== emb.contentWindow) return;
    if (e.data.shp === 'embed-ready') { embReady = true; embLook(); embShow(); if (embQ) { emb.contentWindow.postMessage(embQ, location.origin); embQ = null; } }
    else if (e.data.shp === 'embed-close') { if (!(pillDrag && pillDrag.ext)) embClose(true); }
    else if (e.data.shp === 'embed-go' && typeof e.data.u === 'string' && /^(pitch|recruit)\/index\.html#[\w=\/-]*$|^index\.html\?pick#shp=\w+$/.test(e.data.u)) embGo(e.data.u, e.data.app);
  });
  /* What's New (in Settings) took you somewhere: in this app, just go there; elsewhere, open that app */
  function embGo(u, app) {
    embClose(true); close();
    var hash = u.slice(u.indexOf('#'));
    if (app === APP) { if (location.hash === hash) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = hash; return; }
    try { if (app === 'pitch' || app === 'recruit') { localStorage.setItem('shpc_last', app); sessionStorage.setItem('shp_asm', String(Date.now())); } } catch (x) {}
    leave(ROOT + u);
  }
  /* Social media library (every menu): the SHP page's library, over the app; lib 'recruit' | 'sell' */
  function social(lib) {
    lib = lib || (APP === 'pitch' ? 'sell' : 'recruit');
    if (APP === 'home' && !EMBED) { shpClose(); setTimeout(function () { if (window.shpcSocial) window.shpcSocial(lib); }, 200); return; }
    close(); setTimeout(function () { embOpen('social', lib); }, 120);
  }
  /* Feedback (every menu): the SHP page's Feedback form, over the app; it sends where you were and the device with it */
  function feedback(plain) {
    try { if (window.SHPFeedback) SHPFeedback.ctx(); } catch (e) {}
    /* (Dec 15 2026) every menu's Feedback starts comments: tap the spot you mean; the bar at the top has General feedback for the form */
    if (fbSync() === 0) return;   /* (General feedback and Page comments both off for this person: there is no Feedback) */
    if (!plain && !EMBED && cmOk() && cmOk().cm) { if (APP === 'home') shpClose(); close(); setTimeout(function () { cmLoad(function () { SHPEdit.set(true); }); }, 200); return; }
    if (APP === 'home' && !EMBED) { shpClose(); setTimeout(function () { if (window.shpcFeedback) window.shpcFeedback(); }, 200); return; }
    close(); setTimeout(function () { embOpen('feedback'); }, 120);
  }
  /* a dot on the gear while there's something new in What's New (the SHP page keeps shpc_wnnew) */
  function wnDot() { var on = false; try { on = localStorage.getItem('shpc_wnnew') === '1'; } catch (e) {} H.classList.toggle('shp-wnnew', on); }
  if (APP !== 'home') { wnDot(); addEventListener('storage', function (e) { if (e.key === 'shpc_wnnew') wnDot(); }); }
  /* Back takes you to exactly where you just were: first the steps inside this app (Fast Pitch's pages, tabs, close-ups and cards:
     fpCanBack / fpBack; Fast Recruit's pages, sections and overlays: FRNAV), then across apps. Every app notes its exact place
     (shpn_last) as you leave it; arriving somewhere new adds that to a trail (this tab's session), and Back with nothing left
     inside the app returns to the last place on the trail. It shows only when there is somewhere to go back to. */
  var PGK = APP === 'home' ? ((location.search.match(/[?&]pg=(calls|cal|forum)\b/) || [])[1] || '') : '';
  var TOPWIN = (function () { try { return window.top === window; } catch (e) { return false; } })() && !EMBED && !/[?&]peek\b/.test(location.search);
  function ssGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) {} }
  function trail() { try { var t = JSON.parse(ssGet('shpn_trail') || '[]'); return Array.isArray(t) ? t : []; } catch (e) { return []; } }
  function trailSet(t) { ssSet('shpn_trail', JSON.stringify(t.slice(-25))); }
  function here() {
    var p = location.pathname, q = location.search.replace(/([?&])(embed|peek)(=[^&]*)?&?/g, '$1').replace(/[?&]$/, '');
    if (APP === 'pitch') { var w = ''; try { w = window.fpHere ? window.fpHere() : ''; } catch (e) {} return p + q + (w && w !== 'home' ? '#go=' + w : ''); }
    if (APP === 'recruit') return p + q + location.hash;
    return PICK;   /* (the Tools are cards over a place, not places of their own) */
  }
  function noteHere() { if (TOPWIN) ssSet('shpn_last', JSON.stringify({ a: APP, u: here(), t: Date.now() })); }
  if (TOPWIN) {
    (function () {   /* arriving: the place you came from (another app or the Dashboard) joins the trail, unless Back brought you here */
      var via = ssGet('shpn_viaback'); ssSet('shpn_viaback', null);
      var L = null; try { L = JSON.parse(ssGet('shpn_last') || 'null'); } catch (e) {}
      if (!via && L && L.u && L.a !== APP && Date.now() - (L.t || 0) < 120000) { var t = trail(); if (t[t.length - 1] !== L.u) t.push(L.u); trailSet(t); }
    })();
    addEventListener('pagehide', noteHere);
    document.addEventListener('visibilitychange', function () { if (document.hidden) noteHere(); });
  }
  /* Always the newest version (Ethan, Dec 12 2026; Dec 16 2026). An app left open on the Home Screen keeps running the version it
     opened with until it is swiped closed. So it asks the network for nav/ver.js (the menu's version number; every offline helper
     fetches it fresh) and, when a newer version is live, reloads by itself right where you were (here(): Fast Pitch's #go= place,
     Fast Recruit's section, the Dashboard):
     - coming back to the app (from another app or the lock screen): at once, wherever you are;
     - while it stays open on screen (Dec 16: Ethan still had to force-quit): every few minutes and when the network comes back; a
       newer version then waits for a quiet moment on a home screen (the Dashboard, Fast Pitch's or Fast Recruit's landing page, no
       menu or card open, nothing touched for 45 s, no sound playing), so it never reloads in the middle of a pitch.
     Never offline (the ask fails and nothing happens), and never while something typed has not been sent (it waits). "Typed" is
     only what a person typed into a box that is still showing: boxes the app filled in itself, or forms closed and left behind in
     a hidden frame, used to count as unsent text forever, which stopped every update (Dec 16 2026). A reload that still came back
     on the old version (a slow network answering from the saved copy) may try again a minute later, at most 3 times per version. */
  document.addEventListener('input', function (e) { if (e.isTrusted && e.target) try { e.target.__shpTy = 1; } catch (x) {} }, true);
  document.__shpTyW = 1;   /* (this page notes what a person types; other pages in frames fall back to "changed from the page's own value") */
  var SHPFresh = (function () {
    if (!TOPWIN) return null;
    var asking = false, pend = '', touched = Date.now(), EDIT = 'textarea, input:not([type]), input[type=text], input[type=search], input[type=email], input[type=tel], input[type=number], input[type=url], [contenteditable=""], [contenteditable=true]';
    function shown(el, w) {
      try {
        if (el.checkVisibility) { if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false; }
        else if (!el.getClientRects().length || w.getComputedStyle(el).visibility === 'hidden') return false;
      } catch (e) {}
      return true;
    }
    function typed() {
      var docs = [[document, window]]; try { for (var i = 0; i < frames.length; i++) { try { var f = frames[i], fe = f.frameElement; if (f.document && (!fe || shown(fe, window))) docs.push([f.document, f]); } catch (e) {} } } catch (e) {}
      return docs.some(function (dw) {
        var d = dw[0], own = !!d.__shpTyW;
        return [].some.call(d.querySelectorAll(EDIT), function (el) {
          var v = el.isContentEditable && el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA' ? (el.textContent || '') : (el.value || '');
          if (!v.trim() || el.readOnly || el.disabled) return false;
          if (own ? !el.__shpTy : v === (el.defaultValue || '')) return false;
          return shown(el, dw[1]);
        });
      });
    }
    function busy() { return typed(); }
    function sounding() { return [].some.call(document.querySelectorAll('video, audio'), function (m) { return !m.paused && !m.muted && m.volume > 0; }); }
    function quiet() {   /* a calm moment on a home screen: an update loads without anyone noticing it */
      if (document.hidden || Date.now() - touched < 45000 || busy() || sounding() || embOn() || menuOn()) return false;
      if (APP === 'home') return !homeNow() && !document.querySelector('.sheet.on, .pz-sh.on, .gmenu.on, .wov.on, .annx.on');
      if (APP === 'pitch') return document.body.classList.contains('ishome') && !document.querySelector('.modal.on');
      if (APP === 'recruit') return atAppHome() && !document.querySelector('.dw');
      return false;
    }
    function tries(v) { var r = ssGet('shpn_upd'), o = null; if (r === v) return { v: v, n: 1, t: 0 }; try { o = JSON.parse(r || 'null'); } catch (e) {} return o && o.v === v ? o : { v: v, n: 0, t: 0 }; }   /* (a plain version: the one-try record before Dec 16) */
    function go(v) {
      var o = tries(v); ssSet('shpn_upd', JSON.stringify({ v: v, n: o.n + 1, t: Date.now() })); try { noteHere(); } catch (e) {}
      var u = APP === 'home' && /[?&]pick\b/.test(location.search) ? location.pathname + location.search.replace(/([?&])(embed|peek)(=[^&]*)?&?/g, '$1').replace(/[?&]$/, '') : here();
      if (APP === 'home' && /[?&]art\b/.test(location.search) && !/[?&]art\b/.test(u)) u += (u.indexOf('?') < 0 ? '?' : '&') + 'art';   /* (the Dashboard: as it is, but always ?pick so the launch setting can't send it elsewhere) */
      try { var a = new URL(u, location.href).href; if (a !== location.href) history.replaceState(history.state, '', a); } catch (e) {}
      leaving = true; try { SHPFeedback.bye(); } catch (e) {} location.reload();   /* (bye: this reload is ours, never an "app closed by itself" report) */
    }
    function check(idle) {
      var run = window.SHP_VER; if (asking || leaving || !run || document.hidden || navigator.onLine === false || !window.fetch) return;
      asking = true;
      fetch(ROOT + 'nav/ver.js', { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
        var m = /SHP_VER\s*=\s*'([^']+)'/.exec(t || ''), v = m && m[1];
        if (!v || v === run) { pend = ''; return; }
        var o = tries(v); if (o.n >= 3 || (o.n && Date.now() - o.t < 60000)) return;   /* (already reloaded for it: a stale copy somewhere must not reload it over and over) */
        if (document.hidden) return;
        if (idle) { pend = v; if (quiet()) go(v); return; }
        if (busy()) { pend = v; return; }
        go(v);
      }).catch(function () {}).then(function () { asking = false; });
    }
    var away = 0;
    document.addEventListener('visibilitychange', function () { if (document.hidden) away = Date.now(); else if (away) setTimeout(check, 250); });
    addEventListener('pageshow', function (e) { if (e.persisted) setTimeout(check, 250); });
    addEventListener('online', function () { setTimeout(function () { check(true); }, 2000); });
    ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(function (k) { addEventListener(k, function () { touched = Date.now(); }, { capture: true, passive: true }); });
    setInterval(function () { if (!document.hidden) check(true); }, 180000);   /* (open on screen: ask every 3 minutes) */
    setInterval(function () { if (pend && !leaving && quiet()) go(pend); }, 15000);   /* (a newer version found: load it at the next calm moment on a home screen) */
    return { check: check, quiet: quiet, busy: busy, calm: function () { touched = 0; } };   /* (calm: for the checks in tools/guards.py) */
  })();
  function appCan() {
    if (APP === 'pitch') { if (document.body.classList.contains('menu')) return true; try { if (window.fpCanBack) return !!window.fpCanBack(); } catch (e) {} var b = document.body.classList; return !b.contains('ishome') || !!document.querySelector('.modal.on'); }
    if (APP === 'recruit') { if (document.querySelector('.dw')) return true; try { if (window.FRNAV) return !!window.FRNAV.can(); } catch (e) {} return false; }
    return !!((dw && dw.classList.contains('on')) || document.querySelector('.pz-sh.on, .sheet.on') || homeNow());
  }
  function canBack() { return embOn() || appCan() || (APP !== 'home' && TOPWIN && trail().length > 0); }
  if (APP === 'home' && TOPWIN && !PGK) ssSet('shpn_trail', null);   /* the Dashboard starts fresh: no Back to where you were (but one of its pages, ?pg=, is a place like any app) */
  function trailBack() {
    var t = trail(), u = t.pop();
    if (!u) { if (APP !== 'home' && !NODASH) leave(PICK); return; }
    trailSet(t); ssSet('shpn_viaback', '1');
    var same = false; try { same = new URL(u, location.href).pathname === location.pathname; } catch (e) {}
    if (same) { leaving = true; try { SHPFeedback.bye(); } catch (e) {} location.href = u; setTimeout(function () { location.reload(); }, 60); return; }   /* (same page, other place: a hash alone would not reload it) */
    leave(u);
  }
  function backSync() { if (rail && !leaving) H.classList.toggle('shpn-noback', !canBack()); }
  function railBack() {
    if (embOn()) { embClose(); return; }
    if (APP === 'pitch') {
      if (document.body.classList.contains('menu')) { close(); return; }
      if (window.fpBack && window.fpCanBack && window.fpCanBack()) { window.fpBack(); return; }
      if (!window.fpBack && (!document.body.classList.contains('ishome') || document.querySelector('.modal.on'))) { if (typeof window.back === 'function') window.back(); return; }
      trailBack(); return;
    }
    if (APP === 'recruit') {
      if (document.querySelector('.dw')) { close(); return; }
      if (window.FRNAV && window.FRNAV.can()) { window.FRNAV.back(); return; }
      trailBack(); return;
    }
    if (dw && dw.classList.contains('on')) { shpClose(); return; }
    var open = document.querySelector('.pz-sh.on .x, .sheet.on [data-close], .sheet.on .x'); if (open) { open.click(); return; }
    if (homeNow()) { homePg(homeNow()); return; }   /* (tapping the open page's own button closes it) */
  }
  function appHome() { if (APP === 'home') { shpClose(); if (window.shpcRes) shpcRes.close(); return; }   /* (the Dashboard button on the Dashboard: leaves Resources, connect/resources.js) */ if (APP === 'pitch') { close(); var l = document.getElementById('barlogo'); if (l) l.click(); } else if (APP === 'recruit') frHome(); }
  /* another app always opens on its landing page (Fast Recruit would otherwise pick up where you left it) */
  function landing(a) { return a.url + (a.k === 'recruit' ? '#recruiting-home' : ''); }
  function atAppHome() {
    if (APP === 'pitch') return document.body.classList.contains('ishome');
    if (APP === 'recruit') { var h = location.hash.replace('#', ''); return !h || h === 'recruiting-home'; }
    return true;
  }
  function railHome() {
    /* the Vivint logo: inside an app, that app's home page first; on its home page, the Dashboard (none for people without one) */
    if (APP === 'home') { if (homeNow()) homePg(homeNow()); else { shpClose(); if (window.shpcRes) shpcRes.close(); toTop(); } return; }   /* (on one of its pages: the Dashboard itself) */
    embClose(true); close();
    if (!atAppHome()) { appHome(); return; }
    if (NODASH) return;
    noteHere(); leave(PICK);
  }
  /* the side bar's Dashboard button (Ethan, Dec 17 2026): always straight to the Dashboard, from any page of any app (an app's own
     button on the bar already takes you to that app's home page). The Vivint logo with the bar hidden keeps railHome above. */
  function railDash() {
    if (APP === 'home') { railHome(); return; }
    embClose(true); close();
    if (NODASH) return;
    noteHere(); leave(PICK);
  }
  function railGear() {
    if (APP === 'home') { shpClose(); if (window.shpcGear) window.shpcGear(); else { var g = document.querySelector('.gear'); if (g) g.click(); } return; }
    close(); embOpen('settings');
  }
  /* opening the menu with the bar hidden brings the bar out with it, for as long as the menu is open (shpc_rail stays as it was) */
  var railTmp = false, tmpT = 0;
  function menuOn() { return H.classList.contains('shpn-open') || document.body.classList.contains('menu') || !!document.querySelector('.dw.shpn-dwc.on'); }
  /* Settings opened from the bar that came out with the menu: the bar stays out beside it until it closes, so Settings stays next to
     the photo you tapped instead of jumping to the top right corner (Dec 11 2026) */
  function setOn() { return APP === 'home' ? !!document.querySelector('.gmenu.on, .sheet.on, .pz-sh.on.acct') : embOn() && (embK === 'settings' || embK === 'appset'); }
  function railTmpOn() {
    if (railTmp || !railWanted() || railOpen()) return; railTmp = true; railKick();
    clearInterval(tmpT); var seen = false, n = 0;   /* (back out once the menu has closed; if it never opened, after 3 s) */
    tmpT = setInterval(function () { if (menuOn() || setOn()) { seen = true; return; } if (seen || ++n > 25) { clearInterval(tmpT); railTmp = false; railKick(); } }, 120);
  }
  function railKick() { if (railSync()) { try { dispatchEvent(new Event('resize')); } catch (e) {} setTimeout(function () { try { dispatchEvent(new Event('resize')); } catch (e) {} }, 380); } }
  function railMenu() {
    if (!menuOn()) railTmpOn();
    if (APP === 'home') { shpOpen(); return; }
    if (APP === 'recruit') { frMenu(); return; }
    if (document.body.classList.contains('menu')) { if (typeof window.closeMenu === 'function') window.closeMenu(); }
    else if (typeof window.openMenu === 'function') window.openMenu();
  }
  /* desktop: words or icons only (the bar never goes away there) */
  function deskToggle() { try { localStorage.setItem('shpc_deskmin', deskMin() ? '0' : '1'); } catch (e) {} close(); railKick(); }
  function railToggle() {
    if (railTmp) { railTmp = false; clearInterval(tmpT); }
    var on = !railOpen(); try { localStorage.setItem('shpc_rail', on ? 'on' : 'off'); } catch (e) {}
    railTg.setAttribute('aria-expanded', String(on)); railTg.setAttribute('aria-label', on ? 'Hide the side bar' : 'Show the side bar');
    if (railSync()) { try { dispatchEvent(new Event('resize')); } catch (e) {} setTimeout(function () { try { dispatchEvent(new Event('resize')); } catch (e) {} }, 380); }
  }
  function railGate() { var G = null; try { G = JSON.parse(localStorage.getItem('shp_gate') || 'null'); } catch (e) {} return G; }
  /* the Dashboard, Contacts and Calendar: the same look as the apps, fixed in place (only the four apps reorder) */
  var RDEL = '<i class="shpn-rdel" aria-hidden="true"></i>';   /* (edit mode: the - in the corner takes it off the bar) */
  function fixBtn(cls, n, label, ic, ra) { return '<button type="button" class="shpn-ra shpn-rfix ' + cls + '"' + (ra ? ' data-ra="' + ra + '"' : '') + ' aria-label="' + label + '"><span class="shpn-ri">' + ic + '</span><span class="shpn-rn">' + n + '</span>' + (ra ? RDEL : '') + '</button>'; }
  function railItem(k, G) {
    if (k === 'con') return fixBtn('shpn-rcon', 'Contacts', 'Who to call', RI.con, k);
    if (k === 'cal') return fixBtn('shpn-rcal', 'Calendar', 'Calendar', RI.cal, k);
    if (k === 'forum') return fixBtn('shpn-rfm', 'Forum', 'Forum', RI.forum, k);
    if (k === 'doors') return fixBtn('shpn-rdoor', 'Counter', 'Counter', RI.doors, k);
    var a = RAPPS.filter(function (x) { return x.k === k; })[0], on = a.k === APP, off = G && G.apps && G.apps[a.k] === false;
    return (a.ext ? '<a class="shpn-ra" href="' + a.url + '" target="_blank" rel="noopener"' : '<button type="button" class="shpn-ra' + (on ? ' shpn-ron' : '') + (off ? ' shpn-roff' : '') + '"' + (on ? ' aria-current="page"' : ''))
      + ' data-ra="' + a.k + '" aria-label="' + a.full + (a.ext ? ' (opens in Safari)' : on ? ' (open now)' : '') + '"><span class="shpn-ri">' + a.ic + '</span><span class="shpn-rn">' + a.n + '</span>' + (a.ext ? '</a>' : '</button>');
  }
  /* the list again (a page taken off or put back, or the order changed elsewhere) */
  function railFill() { var sc = rail && rail.querySelector('.shpn-rscr'); if (!sc) return; var G = railGate();
    sc.innerHTML = railVis().map(function (k) { return railItem(k, G); }).join(''); [].forEach.call(sc.children, press);
    sc.__dl = 0; if (H.classList.contains('shpn-railon')) duoZoom(); else duoList(); railCache(); homeLit(); moreLit(); }
  /* ... with the buttons that stay sliding to their new places, and a new one popping in */
  function flipFill() {
    var key = function (x) { return x.dataset.ra || (x.classList.contains('shpn-rmore') ? 'more' : x.classList.contains('shpn-rhome') ? 'home' : ''); };
    var all = function () { return [].slice.call(rail.querySelectorAll('.shpn-rapps .shpn-ra')); }, r0 = {};
    all().forEach(function (x) { r0[key(x)] = x.getBoundingClientRect().top; }); railFill();
    all().forEach(function (x) { var k = key(x); if (!(k in r0)) { x.classList.add('shpn-rnew'); setTimeout(function () { x.classList.remove('shpn-rnew'); }, 420); return; }
      var dy = r0[k] - x.getBoundingClientRect().top; if (!dy) return; x.style.transition = 'none'; x.style.transform = 'translateY(' + dy + 'px)';
      x.getBoundingClientRect(); x.style.transition = 'transform .28s cubic-bezier(.2,.8,.2,1)'; x.style.transform = ''; setTimeout(function () { x.style.transition = ''; }, 320); }); }
  function railHide(k, el) { if (!k) return; var off = railOff(); if (off.indexOf(k) < 0) off.push(k);
    el.classList.add('shpn-rgone'); setTimeout(function () { setOff(off); flipFill(); }, 170); }
  function railShow(k) { setOff(railOff().filter(function (x) { return x !== k; })); flipFill(); }
  /* edit mode (hold an icon 2 s): the icons wiggle, each with a - to take it off the bar, and move with a drag; a tap anywhere
     else ends it */
  function railEdit(on) { if (!rail || H.classList.contains('shpn-redit') === on) return; H.classList.toggle('shpn-redit', on);
    if (on) { moreClose(); try { navigator.vibrate && navigator.vibrate(10); } catch (x) {} } }
  /* More (always last, never moves): the pages taken off the bar; a tap opens one, + puts it back */
  var more = null;
  function moreClose() { if (!more) return; var m = more; more = null; m.classList.remove('on'); setTimeout(function () { m.remove(); }, 240);
    var b = rail && rail.querySelector('.shpn-rmore'); if (b) b.classList.remove('shpn-rlit'); }
  function moreOpen(b) {
    if (more) return moreClose();
    var off = railOff().filter(function (k) { return !toolOff(k); }), plus = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>';
    var row = function (k) { var a = rInfo(k);
      return '<div class="shpn-mr">' + (a.ext ? '<a class="shpn-mi" href="' + a.url + '" target="_blank" rel="noopener"' : '<button type="button" class="shpn-mi"') + ' data-k="' + k + '"><span class="shpn-ri">' + a.ic + '</span><span>' + a.n + '</span>' + (a.ext ? '</a>' : '</button>')
        + '<button type="button" class="shpn-madd" data-k="' + k + '" aria-label="Put ' + a.n + ' back on the bar">' + plus + '</button></div>'; };
    var none = '<p class="shpn-mnone">Hold an icon to take it off the bar</p>';
    /* (only Tools that open as a card: the four apps never leave the bar) */
    var sect = function (t, l) { return l.length ? '<div class="shpn-mlb">' + t + '</div>' + l.map(row).join('') : ''; };
    more = document.createElement('div'); more.className = 'shpn-rmp'; more.setAttribute('role', 'dialog'); more.setAttribute('aria-label', 'More');
    more.innerHTML = '<div class="shpn-ml">' + (off.length ? sect('Tools', off) : none) + '</div><button type="button" class="shpn-medit">Edit bar</button>';
    document.body.appendChild(more); [].forEach.call(more.querySelectorAll('button, a'), press);
    var r = b.getBoundingClientRect(), rr = rail.getBoundingClientRect(), h = more.offsetHeight;
    more.style.left = rr.right + 10 + 'px'; more.style.top = Math.max(12, Math.min(innerHeight - h - 12, r.top + r.height / 2 - h / 2)) + 'px';
    b.classList.add('shpn-rlit'); moreLit(); var m = more; requestAnimationFrame(function () { requestAnimationFrame(function () { m.classList.add('on'); }); });
    more.addEventListener('click', function (e) { var t = e.target.closest('button, a'); if (!t) return; e.stopPropagation();
      if (t.classList.contains('shpn-medit')) { moreClose(); railEdit(true); return; }
      var k = t.dataset.k; if (!k) return;
      if (t.classList.contains('shpn-madd')) { var rw = t.parentNode, l = rw.parentNode, lb = rw.previousElementSibling, nx = rw.nextElementSibling; rw.remove();
        if (lb && lb.classList.contains('shpn-mlb') && (!nx || nx.classList.contains('shpn-mlb'))) lb.remove();   /* (a label left with nothing under it goes too) */
        if (!l.querySelector('.shpn-mr')) l.innerHTML = none; railShow(k); return; }
      if (t.tagName === 'A') { moreClose(); return; }   /* (the link opens it outside the app) */
      e.preventDefault(); moreClose(); railGo(k, null);
    });
  }
  /* More in the footer pill (Ethan 2026-12-30): the tools of the whole app, whichever menu the app itself has. Beside the pill when it
     stands down the right edge (the Duo), above it when it lies along the bottom */
  function toolsOpen(b) {
    if (more) return moreClose();
    var L = MTOOLS.map(function (t) { return { k: t.k, rk: t.rk, n: t.n, go: shpGo(t.k) }; }).concat([
      { k: 'res', n: 'Resources', go: shpGo('res') }, { k: 'vid', n: 'Video library', go: shpGo('videos') },
      { k: 'soc', n: 'Shareable content', go: function () { if (window.shpcSocial) window.shpcSocial('recruit'); } }]).filter(function (t) { return !toolOff(t.rk || t.k); });
    more = document.createElement('div'); more.className = 'shpn-rmp shpn-ftm'; more.setAttribute('role', 'menu'); more.setAttribute('aria-label', 'Tools');
    more.innerHTML = '<div class="shpn-mlb">Tools</div>' + L.map(function (t, i) { return '<button type="button" role="menuitem" class="shpn-mi" data-i="' + i + '"><span class="shpn-ri">' + SEC_IC[t.k] + '</span><span>' + t.n + '</span></button>'; }).join('');
    document.body.appendChild(more); [].forEach.call(more.querySelectorAll('button'), press);
    var r = b.getBoundingClientRect(), n = b.closest('nav').getBoundingClientRect(), h = more.offsetHeight, side = n.height > n.width;
    more.style.left = 'auto'; more.style.right = (side ? innerWidth - n.left + 10 : Math.max(12, innerWidth - n.right)) + 'px';
    more.style.top = Math.max(12, side ? Math.min(innerHeight - h - 12, r.bottom - h) : n.top - h - 10) + 'px';
    var m = more; requestAnimationFrame(function () { requestAnimationFrame(function () { m.classList.add('on'); }); });
    m.addEventListener('click', function (e) { var t = e.target.closest('[data-i]'); if (!t) return; e.stopPropagation(); moreClose(); L[+t.dataset.i].go(); });
  }
  /* open a page from the bar or from More */
  /* the Door counter: a card over whatever is open (in the apps through the Dashboard's see-through frame); tap it again, or
     anywhere outside the card, to close it */
  function doorsGo() {
    if (pill) pillOff(true);
    if (APP === 'home' && !EMBED) { shpClose(); if (document.querySelector('.wov.on[data-k="doors"]')) { if (window.shpcWidget) shpcWidget.close(); return; }
      var now = homeNow(); if (now) homePg(now); setTimeout(function () { if (window.shpcPage) shpcPage.open('doors'); }, now ? 380 : 0); return; }
    close(); embOpen('doors');
  }
  /* The Door counter, minimized (Ethan, Dec 11 2026): a small tile floating over every app (Dec 12: a tile, not the long pill),
     today's rings and counters, a tap to add one. Grab the handle at its top to move it anywhere (never over the side bar or the top and bottom rows); let it go past the
     left or right edge and it tucks away, leaving a tab there: tap or drag the tab to bring it back. Expand opens the full
     counter again; X puts the pill away. Where it sits and whether it is out: shpc_dpill, per device (not synced). */
  var pill = null, pillT = 0, pillDrag = null;
  function pillGet() { try { var o = JSON.parse(localStorage.getItem('shpc_dpill') || 'null'); if (o && typeof o === 'object') return o; } catch (e) {} return { on: 0 }; }
  function pillSet(o) { try { localStorage.setItem('shpc_dpill', JSON.stringify(o)); } catch (e) {} }
  function pillUid() { try { var s = JSON.parse(localStorage.getItem('shpd_sb') || 'null'); if (s && s.uid) return s.uid; } catch (e) {}
    try { var g = JSON.parse(localStorage.getItem('shp_gate') || 'null'); if (g && g.u) return String(g.u); } catch (e) {} return 'me'; }
  function pillDay() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function pillData() { try { var o = JSON.parse(localStorage.getItem('shpc_dt_' + pillUid()) || 'null'); if (o && o.v === 1) return o; } catch (e) {} return null; }
  function pillDoors() { var D = pillData(), d = D && D.days && D.days[pillDay()], n = 0; if (!d) return 0;
    Object.keys(d.s || {}).forEach(function (k) { if (k !== 'nosolicit' && k !== 'vacant') n += +d.s[k] || 0; }); return n; }
  function pillGoal(k) { var D = pillData(), d = D && D.days && D.days[pillDay()], df = { doors: 60, inst: 4, upg: 2 }; k = k || 'doors'; return (d && d.g && d.g[k]) || (D && D.goals && D.goals[k]) || df[k]; }
  var PILL_ROWS0 = [{ id: 'ans', l: 'Doors answered' }, { id: 'pitch', l: 'Full pitch' }, { id: 'inhome', l: 'In home' }];
  var PILL_SHORT = { ans: 'Answered', pitch: 'Pitched', inhome: 'In home', laugh: 'Laughs', pkg: 'Packages', dm: 'DM talks', credit: 'Credit' };
  function pillRows() { var D = pillData(); return (D && D.rows) || PILL_ROWS0; }
  function pillShort(r) { if (PILL_SHORT[r.id]) return PILL_SHORT[r.id]; var l = String(r.l || '').split(' ')[0]; return l.length > 10 ? l.slice(0, 10) : l; }
  /* the same changes as the counter's own buttons (connect/doors.js knock() / count()): today's s.knocked, installs, or a tracked
     counter, saved here and to the account */
  var pillPushT = 0;
  function pillAdd(k, by) {
    var D = pillData() || { v: 1, t: 0, goals: { doors: 60, inst: 4, upg: 2 }, rows: PILL_ROWS0.slice(), flags: {}, days: {} };
    var day = pillDay(), d = D.days[day] || (D.days[day] = { t: 0, n: {}, s: {}, inst: 0 }); d.s = d.s || {}; d.n = d.n || {};
    if (k === 'knock') { var n = (d.s.knocked || 0) + by; if (n < 0) return false; if (n) d.s.knocked = n; else delete d.s.knocked; }
    else if (k === 'inst' || k === 'upg') { var m = (d[k] || 0) + by; if (m < 0) return false; d[k] = m; }
    else { var c = (d.n[k] || 0) + by; if (c < 0) return false; if (c) d.n[k] = c; else delete d.n[k]; }
    d.t = Date.now(); d.g = { doors: D.goals.doors, inst: D.goals.inst, upg: D.goals.upg };
    try { localStorage.setItem('shpc_dt_' + pillUid(), JSON.stringify(D)); } catch (e) {}
    clearTimeout(pillPushT); pillPushT = setTimeout(function () { var o = pillData(); if (o && window.SHPPrefs) SHPPrefs.set('doors', o); }, 1500);
    if (window.shpcDoors && shpcDoors.reload) shpcDoors.reload();   /* (the Dashboard's own widget, in this window) */
    try { if (window.SHPTrack && SHPTrack.door) { SHPTrack.door(k === 'knock' ? 'doors' : k === 'inst' || k === 'upg' ? k : 'row', by); SHPTrack.door('viapill', 1); } } catch (e) {}
    return true;
  }
  function pillKnock(by) { return pillAdd('knock', by); }
  /* the open part of the screen: right of the side bar, below the top row, above the footer row */
  var pillSA = null;
  function pillSafe() {   /* the status bar and home indicator: the pill keeps clear of them */
    if (!pillSA) { pillSA = document.createElement('div'); pillSA.setAttribute('aria-hidden', 'true');
      pillSA.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)'; document.body.appendChild(pillSA); }
    var cs = getComputedStyle(pillSA); return { t: parseFloat(cs.paddingTop) || 0, b: parseFloat(cs.paddingBottom) || 0 };
  }
  /* the open part of the screen: right of the side bar, clear of the status bar and the home indicator (Ethan: closer to the top and bottom) */
  /* phones, the iPhone Duo and upright iPads have footers: the Dashboard's pill, Fast Pitch's section menu with the row of buttons over it, Fast
     Recruit's page bar. The tile's lowest spot is above the tallest of them, the same in every app, so it never moves on an app switch
     (measured: 122 px upright, 101 on a phone held sideways, 86 on the open Duo sideways). tab: the bottom tab, on the edge of the footer itself */
  function footRoom(tab) {
    var w = innerWidth, h = innerHeight; if (w > h && h >= 600 && w >= 1000) return 0;
    if (w > h) return h < 600 ? (tab ? 58 : 109) : (tab ? 0 : 94);
    return tab ? (w < 600 ? 68 : 76) : 130;
  }
  function pillBox() {
    var cs = getComputedStyle(H), num = function (v) { var p = parseFloat(v); return isFinite(p) ? p : 0; }, sa = pillSafe();
    var l = Math.max(num(cs.getPropertyValue('--shpn-rx')), (window.SHPNav && SHPNav.railW()) || 0);
    var t = Math.max(10, sa.t + 6), b = innerHeight - Math.max(10, sa.b + 6, footRoom());
    if (H.classList.contains('shp-duo') && innerWidth > innerHeight) t = Math.max(t, 190);   /* (opened Duo sideways: iOS's clock / battery column sits down the top right) */
    return { l: l + 10, r: innerWidth - 10, t: t, b: b };
  }
  /* tucked away: past the left or right edge (l / r) it leaves a tab down that side; past the top or bottom (t / b) it narrows to a
     tab along that edge (Ethan, Dec 11 2026). 26 px of it stays on screen. */
  var PILL_TAB = 26;
  function pillPlace(anim) {
    if (!pill) return; var o = pillGet(), d = o.dock || ''; if (d === 't') d = '';   /* (no tabs along the top: the iOS status bar is there, Ethan, Dec 12 2026) */
    pill.classList.toggle('dk', !!d); ['l', 'r', 't', 'b'].forEach(function (k) { pill.classList.toggle('dk' + k, d === k); });
    var bx = pillBox(), w = pill.offsetWidth, h = pill.offsetHeight;
    var fx = typeof o.fx === 'number' ? o.fx : 1, fy = typeof o.fy === 'number' ? o.fy : 1;   /* (first time: the bottom right corner, out of the way like a video call's tile) */
    var y = bx.t + Math.max(0, bx.b - bx.t - h) * Math.min(1, Math.max(0, fy)), x = bx.l + Math.max(0, bx.r - bx.l - w) * Math.min(1, Math.max(0, fx));
    if (d === 'l') x = bx.l - 10 - w + PILL_TAB; else if (d === 'r') x = innerWidth - PILL_TAB;
    else if (d === 'b') { y = innerHeight - footRoom(true) - PILL_TAB;   /* (right on the footer's edge: clear of the names at the foot of the tiles) */ x = pillOffHome(x, w); }
    pill.style.transition = anim ? 'transform .38s cubic-bezier(.2,.9,.3,1.1), opacity .2s' : 'opacity .2s';
    pill.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
  }
  /* the middle of the bottom edge is iOS's home bar (swipe up to leave the app): a bottom tab steps to whichever side of it is nearer */
  function pillOffHome(x, w) { var m = innerWidth / 2, k = Math.min(innerWidth, innerHeight) < 600 ? 85 : 175;   /* (half the home bar and a margin: about 134 pt wide on an iPhone, longer on an iPad) */
    if (x + w <= m - k || x >= m + k) return x;
    var bx = pillBox(); return x + w / 2 < m ? Math.max(bx.l, m - k - w) : Math.min(bx.r - w, m + k); }
  function pillRing(v, g) { var c = 2 * Math.PI * 10, p = Math.min(1, g ? v / g : 0);
    return '<svg class="rg" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="10"/><circle class="pr" cx="13" cy="13" r="10" stroke-dasharray="' + (c * p).toFixed(1) + ' ' + c.toFixed(1) + '"/></svg>'; }
  function pillPaint() {
    if (!pill) return; var D = pillData(), d = (D && D.days && D.days[pillDay()]) || { n: {}, s: {} }, n = pillDoors(), g = pillGoal(), ni = d.inst || 0, gi = pillGoal('inst');
    var kb = pill.querySelector('.shpn-dpk'), ib = pill.querySelector('.shpn-dpi');
    kb.querySelector('.r').innerHTML = pillRing(n, g); kb.querySelector('.n').textContent = n; kb.classList.toggle('hit', n >= g);
    kb.setAttribute('aria-label', 'Doors knocked ' + n + ' of ' + g + '. Tap to log a knock, hold to take one off');
    ib.querySelector('.r').innerHTML = pillRing(ni, gi); ib.querySelector('.n').textContent = ni; ib.querySelector('.w').textContent = ni === 1 ? 'install' : 'installs'; ib.classList.toggle('hit', ni >= gi);
    ib.setAttribute('aria-label', 'Installs ' + ni + ' of ' + gi + '. Tap to add one, hold to take one off');
    var ub = pill.querySelector('.shpn-dpu'), nu = d.upg || 0, gu = pillGoal('upg');   /* upgrades, the third ring (Ethan, Dec 11 2026) */
    ub.querySelector('.r').innerHTML = pillRing(nu, gu); ub.querySelector('.n').textContent = nu; ub.querySelector('.w').textContent = nu === 1 ? 'upgrade' : 'upgrades'; ub.classList.toggle('hit', nu >= gu);
    ub.setAttribute('aria-label', 'Upgrades ' + nu + ' of ' + gu + '. Tap to add one, hold to take one off');
    var rs = pillRows(), cw = pill.querySelector('.shpn-dpcs'), key = rs.map(function (r) { return r.id + '|' + r.l; }).join(',');
    if (cw.dataset.k !== key) { cw.dataset.k = key; cw.innerHTML = rs.map(function (r) { return '<button type="button" class="shpn-dpc" data-k="' + r.id + '"><b></b><small></small><em></em></button>'; }).join(''); }
    rs.forEach(function (r) { var b = cw.querySelector('[data-k="' + r.id + '"]'); if (!b) return; var v = (d.n && d.n[r.id]) || 0;
      b.querySelector('b').textContent = v; b.querySelector('small').textContent = pillShort(r); b.setAttribute('aria-label', r.l + ', ' + v + '. Tap to add one, hold to take one off'); });
    if (!pillDrag) pillPlace(false);   /* (its width may have changed) */
  }
  function pillHidden() {   /* a menu, a sheet or a card over the app covers it: the pill steps aside until it closes */
    if (toolOff('doors')) return true;   /* (gone while the Door counter is turned off for this person) */
    if ((pillDrag && pillDrag.ext) || Date.now() < pillArrive) return false;   /* (lifted off the open counter, or landing from it: it shows over it) */
    if (menuOn() || embOn()) return true;
    return !!document.querySelector('.shpn-rmp, .wov.on, .sheet.on, .annx.on, .gmenu.on, .pz-sh.on, .story.on, .evp.on, #drawer.open, .dw.on');
  }
  /* the side bar's Counter button stays lit while the small tile is out and showing (Ethan, Dec 17 2026), as it does for the full counter */
  function pillLit() { var on = !!pill && !pill.classList.contains('off'); if (H.classList.contains('shpn-dpon') !== on) H.classList.toggle('shpn-dpon', on); }
  function pillTick() { if (!pill) return; var hd = pillHidden(); if (pill.classList.contains('off') !== hd) pill.classList.toggle('off', hd); pillLit();
    var t = pillDay(); if (pill.dataset.d !== t) { pill.dataset.d = t; pillPaint(); } }
  function pillMake(at) {
    if (pill || EMBED || toolOff('doors')) return;
    pill = document.createElement('div'); pill.className = 'shpn-dpill'; pill.setAttribute('role', 'group'); pill.setAttribute('aria-label', 'Door counter');
    pill.innerHTML = '<button type="button" class="shpn-dpg" aria-label="Move the counter"><svg viewBox="0 0 20 12" aria-hidden="true"><circle cx="3" cy="3" r="1.7"/><circle cx="10" cy="3" r="1.7"/><circle cx="17" cy="3" r="1.7"/><circle cx="3" cy="9" r="1.7"/><circle cx="10" cy="9" r="1.7"/><circle cx="17" cy="9" r="1.7"/></svg></button>' +
      '<button type="button" class="shpn-dpk shpn-dpr"><span class="r"></span><b class="n">0</b><small>knocked</small><em></em></button>' +
      '<button type="button" class="shpn-dpi shpn-dpr"><span class="r"></span><b class="n">0</b><small class="w">installs</small><em></em></button>' +
      '<button type="button" class="shpn-dpu shpn-dpr"><span class="r"></span><b class="n">0</b><small class="w">upgrades</small><em></em></button>' +
      '<span class="shpn-dpcs"></span>' +
      '<button type="button" class="shpn-dpe" aria-label="Open the full counter"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-6.5 6.5M10 20H4v-6M4 20l6.5-6.5"/></svg></button>' +
      '<button type="button" class="shpn-dpm" aria-label="Tuck the counter into the right edge"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg></button>' +
      '<button type="button" class="shpn-dpx" aria-label="Close the counter"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button>' +
      '<button type="button" class="shpn-dpt" aria-label="Bring the counter back"><i></i></button>' +
      '<span class="shpn-dpz" aria-hidden="true"><svg viewBox="0 0 22 22"><path d="M20 4.5A15.5 15.5 0 0 1 4.5 20"/></svg></span>';
    pillZoom(); document.body.appendChild(pill); pillPaint();
    var pre = document.querySelectorAll('.shpn-dpre');   /* (the copy the page's head drew from the first frame, shpdp: the live tile takes its place, no fade) */
    if (pre.length) { at = { place: 1 }; [].forEach.call(pre, function (x) { x.remove(); }); }
    if (at && at.place) { pillPlace(false); pill.classList.add('in'); }
    else if (at) { pill.classList.add('in', 'drag', 'grab'); pillAt(at.x, at.y); }
    else { pillPlace(false); requestAnimationFrame(function () { if (pill) pill.classList.add('in'); }); }
    /* tap +1, hold 430 ms for -1 (as in the counter): doors knocked, installs and each tracked counter */
    var held = 0, hT = 0, hB = null, vib = function (n) { try { navigator.vibrate && navigator.vibrate(n); } catch (e) {} };
    var bump = function (b, neg) { var em = b.querySelector('em'); if (!em) return; em.textContent = neg ? '\u22121' : '+1'; em.classList.toggle('neg', !!neg); em.classList.remove('go'); void em.offsetWidth; em.classList.add('go'); };
    var keyOf = function (b) { return b.classList.contains('shpn-dpk') ? 'knock' : b.classList.contains('shpn-dpi') ? 'inst' : b.classList.contains('shpn-dpu') ? 'upg' : b.dataset.k; };
    var tapB = function (e) { return e.target.closest && e.target.closest('.shpn-dpr, .shpn-dpc'); };
    pill.addEventListener('pointerdown', function (e) { var b = tapB(e); if (!b) return; held = 0; hB = b; hB.x0 = e.clientX; hB.y0 = e.clientY; clearTimeout(hT);
      hT = setTimeout(function () { held = 1; if (pillAdd(keyOf(b), -1)) { pillPaint(); bump(b, 1); vib(12); } }, 430); });
    ['pointerup', 'pointercancel'].forEach(function (ev) { pill.addEventListener(ev, function () { clearTimeout(hT); }); });
    pill.addEventListener('pointerout', function (e) { if (hB && e.target === hB && !hB.contains(e.relatedTarget)) clearTimeout(hT); });
    pill.addEventListener('pointermove', function (e) { if (hB && Math.hypot(e.clientX - hB.x0, e.clientY - hB.y0) > 10) { clearTimeout(hT); hB = null; } });   /* (a swipe, not a hold) */
    pill.addEventListener('click', function (e) { var b = tapB(e); if (!b) return; if (held) { held = 0; return; } if (Date.now() < pillNoTap) return; if (pillAdd(keyOf(b), 1)) { pillPaint(); bump(b, 0); vib(6); } });
    /* a double tap on the tile's free space opens the full counter (Ethan, Dec 12 2026) */
    var bgTap = 0, act = 0, multi = 0;   /* (two fingers down at once is a pinch, not a double tap) */
    pill.addEventListener('pointerdown', function () { if (++act > 1) multi = 1; });
    pill.addEventListener('pointercancel', function () { act = Math.max(0, act - 1); if (!act) multi = 0; });
    pill.addEventListener('pointerup', function (e) { act = Math.max(0, act - 1); var mu = multi; if (!act) multi = 0; if (mu) { bgTap = 0; return; }
      if (!pill || pill.classList.contains('dk') || e.target.closest('button, .shpn-dpz') || Date.now() < pillNoTap) return; var n = Date.now();   /* (!pill: a tap on the corner arc has just opened the full counter, crash 53/54) */ if (n - bgTap < 320) { bgTap = 0; pillExpand(); } else bgTap = n; });
    pillTouch();
    pill.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    pill.querySelector('.shpn-dpe').addEventListener('click', function () { pillExpand(); });
    pill.querySelector('.shpn-dpx').addEventListener('click', function () { pillOff(true); });
    pill.querySelector('.shpn-dpm').addEventListener('click', function () { pillDock('r'); });   /* (−: straight into a tab on the right edge, Ethan, Dec 12 2026) */
    /* the corner arc switches between the two sizes (Ethan, Dec 12 2026: only the full counter and this tile, no sizes in between):
       a tap, or a drag outwards, opens the full counter; a drag back in lets go */
    var Z = null, zp = pill.querySelector('.shpn-dpz');
    zp.addEventListener('pointerdown', function (e) { if (e.button > 0) return; e.preventDefault(); e.stopPropagation();
      Z = { id: e.pointerId, x0: e.clientX, y0: e.clientY, d: 0, m: 0 }; pill.classList.add('rsz'); try { zp.setPointerCapture(e.pointerId); } catch (x) {} });
    zp.addEventListener('pointermove', function (e) { if (!Z || e.pointerId !== Z.id) return;
      Z.d = Math.max(e.clientX - Z.x0, e.clientY - Z.y0); Z.m = Math.max(Z.m, Math.hypot(e.clientX - Z.x0, e.clientY - Z.y0)); });
    var zEnd = function (e) { if (!Z || e.pointerId !== Z.id) return; var z = Z; Z = null; if (pill) pill.classList.remove('rsz'); pillNoTap = Date.now() + 300;
      if (e.type === 'pointerup' && (z.m < 10 || z.d > 24)) pillExpand(); };
    zp.addEventListener('pointerup', zEnd); zp.addEventListener('pointercancel', zEnd);
    /* drag: the handle (and the tab while it is tucked away); a tap on the tab brings it straight back */
    var start = function (e, tab) {
      if (e.button > 0) return; e.preventDefault(); var r = pill.getBoundingClientRect();
      pillDrag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY, tab: tab, side: pillGet().dock, moved: false };
      try { e.target.setPointerCapture(e.pointerId); } catch (x) {}
    };
    pill.querySelector('.shpn-dpg').addEventListener('pointerdown', function (e) { start(e, false); });
    pill.querySelector('.shpn-dpt').addEventListener('pointerdown', function (e) { start(e, true); });
    pill.addEventListener('pointermove', function (e) { var p = pillDrag; if (p && !p.ext && e.pointerId === p.id) pillMove(e.clientX, e.clientY); });
    var end = function (e) { var p = pillDrag; if (p && !p.ext && e.pointerId === p.id) pillEnd(); };
    pill.addEventListener('pointerup', end); pill.addEventListener('pointercancel', end);
    if (!pillMake.on) { pillMake.on = 1;
      addEventListener('resize', function () { pillPlace(false); });
      addEventListener('storage', function (e) { if (!pill) return; if (e.key === 'shpc_dpill') { if (!pillGet().on) pillOff(false); else pillPlace(true); } else if (e.key && e.key.indexOf('shpc_dt_') === 0) pillPaint(); }); }
    pillT = setInterval(pillTick, 300); pillTick();
  }
  /* moving the pill: its handle, its tab, or a hold on the open counter (pillGrab) */
  function pillMove(cx, cy) {
    var p = pillDrag; if (!p || !pill) return;
    if (!p.moved && Math.hypot(cx - p.x0, cy - p.y0) < (p.ext ? 10 : 6)) { if (p.ext) pillAt(cx, cy); return; }
    if (!p.moved) { p.moved = true; pill.classList.add('drag'); if (p.tab) { var o = pillGet(); o.dock = ''; o.full = 0; pillSet(o); pill.classList.remove('dk', 'dkl', 'dkr', 'dkt', 'dkb');
      var pw = pill.offsetWidth, ph = pill.offsetHeight;
      p.dx = p.side === 'l' ? pw - 20 : p.side === 'r' ? 20 : pw / 2; p.dy = p.side === 't' ? ph - 18 : p.side === 'b' ? 18 : ph / 2; } }
    var bx = pillBox(), w = pill.offsetWidth, h = pill.offsetHeight;
    var x = cx - p.dx, y = cy - p.dy;
    if (p.ext) { x = Math.max(bx.l, Math.min(bx.r - w, x)); y = Math.max(bx.t, Math.min(bx.b - h, y)); }   /* (lifted off the open counter: the tile, held by its middle, stays whole on the open screen; its handle tucks it away) */
    else { x = Math.max(bx.l - w * .7, Math.min(bx.r - w * .3, x));   /* (it can hang off an edge to tuck away, never over the side bar) */
      y = Math.max(bx.t, Math.min(bx.b - h * .3, y)); }   /* (never off the top: no tabs there) */
    pill.style.transition = 'none'; pill.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)'; p.x = x; p.y = y;
  }
  function pillAt(cx, cy) {   /* the handle (the tile's top middle) under the finger */
    var p = pillDrag, bx = pillBox(), w = pill.offsetWidth, h = pill.offsetHeight;
    var x = Math.max(bx.l, Math.min(bx.r - w, cx - w / 2)), y = Math.min(bx.b - h, Math.max(bx.t, cy - 18));
    pill.style.transition = 'none'; pill.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)'; if (p) { p.x = x; p.y = y; }
  }
  function pillEnd() {
    var p = pillDrag; if (!p || !pill) { pillDrag = null; return; } pillDrag = null; pill.classList.remove('drag', 'grab');
    var o = pillGet();
    if (!p.moved) {
      if (p.tab) { if (o.full) { pillExpand(); return; } o.dock = ''; pillSet(o); pillPlace(true); return; }   /* (tucked from full size: the full counter comes back) */
      if (p.ext) { pillSet(o); pillPlace(true); return; }
      var now = Date.now(); if (now - pillHTap < 320) { pillHTap = 0; pillExpand(); return; } pillHTap = now;   /* (double tap the handle: the full counter, Ethan, Dec 12 2026) */
      setTimeout(function () { if (pillHTap !== now || !pill) return; pillHTap = 0; pillDock('r'); }, 320);   /* (a plain tap on the handle tucks it into a pull tab on the right edge: Ethan) */
      return; }
    var bx = pillBox(), w = pill.offsetWidth, h = pill.offsetHeight;
    var cl = function (v) { return Math.min(1, Math.max(0, v)); };
    o.fy = cl((p.y - bx.t) / Math.max(1, bx.b - bx.t - h)); o.fx = cl((p.x - bx.l) / Math.max(1, bx.r - bx.l - w));
    var ol = (bx.l - p.x) / w, or = (p.x + w - bx.r) / w, ob = (p.y + h - bx.b) / h;   /* (how far past each edge, as a share of the pill; never the top) */
    var m = Math.max(ol, or, ob);
    if (m < .3) o.dock = '';
    else if (m === ol) { o.dock = 'l'; o.fx = 0; } else if (m === or) { o.dock = 'r'; o.fx = 1; }
    else { o.dock = 'b'; o.fy = 1; }
    o.full = 0;
    pillSet(o); pillPlace(true); try { navigator.vibrate && navigator.vibrate(8); } catch (x) {}
  }
  /* Gestures on the tile (Ethan, Dec 12 2026): double tap (free space or the handle) or spread two fingers: the full counter;
     pinch in: it tucks into the nearest edge; a quick swipe anywhere on it (not the handle, which moves it): it tucks into the edge
     it was swiped towards. pillExpand grows the full counter out of the tile (connect/doors.js reads doorsGrow). */
  var pillNoTap = 0, pillHTap = 0, pillGrowR = null;
  function pillZoom() { if (pill) pill.style.removeProperty('--dz'); var o = pillGet(); if (o.z) { delete o.z; pillSet(o); } }   /* (one tile size: an older saved size is dropped) */
  function pillDock(side) {
    if (!pill) return; var o = pillGet(), bx = pillBox(), r = pill.getBoundingClientRect(), cl = function (v) { return Math.min(1, Math.max(0, v)); };
    o.fx = cl((r.left - bx.l) / Math.max(1, bx.r - bx.l - r.width)); o.fy = cl((r.top - bx.t) / Math.max(1, bx.b - bx.t - r.height));
    if (side === 't') { o.dock = ''; o.fy = 0; } else { o.dock = side; if (side === 'l') o.fx = 0; else if (side === 'r') o.fx = 1; else o.fy = 1; }   /* (a swipe up: to the top, as the tile) */
    o.full = 0; pillSet(o); pill.style.scale = ''; pillPlace(true); try { navigator.vibrate && navigator.vibrate(8); } catch (x) {}
  }
  function pillNear() {   /* the edge nearest the tile */
    var bx = pillBox(), r = pill.getBoundingClientRect(), d = { l: r.left - bx.l, r: bx.r - r.right, t: r.top - bx.t, b: bx.b - r.bottom }, s = 'r';
    ['l', 'b'].forEach(function (k) { if (d[k] < d[s]) s = k; }); return s;
  }
  function pillExpand() {
    if (!pill) { doorsGo(); return; } var r = pill.getBoundingClientRect();
    if (pill.classList.contains('dk')) r = { left: Math.max(0, Math.min(innerWidth - r.width, r.left)), top: Math.max(0, Math.min(innerHeight - r.height, r.top)), width: r.width, height: r.height };   /* (from the tab: as if the tile were there) */
    pillGrowR = { left: r.left, top: r.top, width: r.width, height: r.height, t: Date.now() };
    var o = pillGet(); o.full = 0; pillSet(o); pillOff(true); doorsGo();
  }
  function doorsGrow() { var g = pillGrowR; pillGrowR = null; return g && Date.now() - g.t < 2500 ? g : null; }
  function pillTouch() {
    /* (crash report #139: a finger landing on the tile while it fades away after X, or after it grew into the full counter, found
       pill already let go: every handler first checks the tile it belongs to is still the live one) */
    var T = null, P = pill, dist = function (t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY); };
    pill.addEventListener('touchstart', function (e) {
      if (pill !== P || pill.classList.contains('dk')) { T = null; return; }
      if (e.touches.length === 2) { T = { n: 2, d0: dist(e.touches), s: 1 }; clearTimeout(pillDrag && pillDrag.t); if (pillDrag && !pillDrag.ext) { pillDrag = null; pill.classList.remove('drag'); } return; }
      if (e.touches.length === 1 && !e.target.closest('.shpn-dpg, .shpn-dpt, .shpn-dpz')) { var t = e.touches[0], cs = e.target.closest('.shpn-dpcs'); T = { n: 1, x: t.clientX, y: t.clientY, t: Date.now(), cs: cs, st: cs ? cs.scrollTop : 0 }; }
      else T = null;
    }, { passive: true });
    pill.addEventListener('touchmove', function (e) {
      if (!T || pill !== P) { T = null; return; } if (T.n === 2 && e.touches.length === 2) { e.preventDefault(); T.s = Math.max(.6, Math.min(1.5, dist(e.touches) / T.d0)); pill.style.scale = T.s; return; }
      if (e.touches.length > 1) T = null;
    }, { passive: false });
    pill.addEventListener('touchend', function (e) {
      var s = T; if (!s || pill !== P) { T = null; return; }
      if (s.n === 2) { if (e.touches.length) return; T = null; pillNoTap = Date.now() + 400;
        if (s.s > 1.22) { pillExpand(); return; } if (s.s < .82) { pillDock(pillNear()); return; }
        pill.style.transition = 'scale .25s cubic-bezier(.32,.72,0,1), opacity .2s'; pill.style.scale = ''; return; }
      T = null; var t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y, dt = Math.max(1, Date.now() - s.t), ax = Math.abs(dx), ay = Math.abs(dy), d = Math.max(ax, ay);
      if (d < 50 || d / dt < .45 || dt > 450) return;   /* (a quick flick only) */
      if (s.cs && ay > ax && (s.cs.scrollTop !== s.st || s.cs.scrollHeight > s.cs.clientHeight + 1)) return;   /* (the counters list scrolls up and down) */
      pillNoTap = Date.now() + 400; pillDock(ax > ay ? (dx > 0 ? 'r' : 'l') : (dy > 0 ? 'b' : 't'));
    });
    pill.addEventListener('touchcancel', function () { if (T && T.n === 2 && pill === P) pill.style.scale = ''; T = null; });
  }
  /* the full counter tucked into an edge (its grabber, a swipe: connect/doors.js): the tile, tucked into that side; a tap on the
     tab brings the full counter back (o.full) */
  function doorsDock(side, from) {
    if (EMBED) { try { var fe = window.frameElement, fr = fe ? fe.getBoundingClientRect() : { left: 0, top: 0 }, P = parent.SHPNav;
      if (P && P.doorsDock) P.doorsDock(side, from && { left: from.left + fr.left, top: from.top + fr.top, width: from.width, height: from.height }); } catch (e) {} return; }
    var o = pillGet(), bx = pillBox(), cl = function (v) { return Math.min(1, Math.max(0, v)); };
    if (from) { o.fy = cl((from.top + from.height / 2 - bx.t - 80) / Math.max(1, bx.b - bx.t - 160)); o.fx = cl((from.left + from.width / 2 - bx.l - 96) / Math.max(1, bx.r - bx.l - 192)); }
    if (side === 't') side = 'r'; o.on = 1; o.dock = side; o.full = 1; if (side === 'l') o.fx = 0; else if (side === 'r') o.fx = 1; else o.fy = 1;
    pillSet(o); pillArrive = Date.now() + 1400;
    if (pill) pillPlace(true); else pillMake({ place: 1 });
    if (embOn() && embK === 'doors') setTimeout(function () { if (embOn() && embK === 'doors') embClose(true); }, 400);   /* (the card has slid away and closed by then) */
  }
  /* Hold the open counter (Ethan, Dec 11 2026): it shrinks into the pill under the finger, which follows it; let go without
     moving and it bounces back to the full counter (connect/doors.js lift). In an app the counter's frame passes the finger on. */
  var pillWas = null;
  function pillGrab(x, y) {
    pillWas = pillGet(); if (pill) { var old = pill; pill = null; clearInterval(pillT); old.remove(); pillLit(); }
    var o = pillGet(); o.on = 1; o.dock = ''; pillSet(o);
    pillDrag = { ext: 1, dx: 18, dy: 28, x0: x, y0: y, moved: false }; pillMake({ x: x, y: y });
    if (pill) { pillDrag.dx = pill.offsetWidth / 2; pillDrag.dy = 18; }
    try { navigator.vibrate && navigator.vibrate(12); } catch (e) {}
  }
  function pillDrop() {
    var p = pillDrag; if (!p || !p.ext) return;
    if (!p.moved) { pillDrag = null; var was = pillWas; pillOff(false); pillSet(was && was.on ? was : { on: 0, fx: was && was.fx, fy: was && was.fy }); return 'back'; }
    if (embOn()) embClose(true);
    try { if (window.SHPTrack && SHPTrack.door) SHPTrack.door('pill', 1); } catch (e) {}
    pillEnd(); return 'pill';
  }
  function doorsHold(ph, x, y) {
    if (EMBED) { try { parent.postMessage({ shp: 'doors-hold', ph: ph, x: x, y: y }, location.origin); } catch (e) {} return; }
    if (ph === 'grab') pillGrab(x, y); else if (ph === 'move') { if (pillDrag && pillDrag.ext) pillMove(x, y); } else if (ph === 'drop') pillDrop();
  }
  addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data || e.data.shp !== 'doors-hold' || EMBED || !emb || e.source !== emb.contentWindow) return;
    var r = emb.getBoundingClientRect(), x = r.left + (+e.data.x || 0), y = r.top + (+e.data.y || 0);
    if (e.data.ph === 'grab') pillGrab(x, y); else if (e.data.ph === 'move') { if (pillDrag && pillDrag.ext) pillMove(x, y); } else if (e.data.ph === 'drop') pillDrop();
  });
  /* switching apps (Ethan, Dec 17 2026: the tile faded away and came back with every app switch): leaving, the page notes the tile as
     it is (place, tucked or not, numbers); the next page's head draws that copy from its first frame (the shpdp script), and the blend
     between the pages (view-transition-name shpn-dp, shpnav.css) keeps it in place, so it never moves or blinks */
  function pillCache() {
    try { if (!pill || pill.classList.contains('off') || !pill.classList.contains('in') || pillDrag) { sessionStorage.removeItem('shpc_dpillc'); return; }
      var c = pill.className.split(' ').filter(function (k) { return k && k !== 'drag' && k !== 'grab' && k !== 'mo' && k !== 'rsz'; }).join(' ');
      sessionStorage.setItem('shpc_dpillc', JSON.stringify({ w: innerWidth, h: innerHeight, t: Date.now(), c: c, s: 'transform:' + pill.style.transform + ';transition:none', x: pill.innerHTML })); } catch (e) {}
  }
  addEventListener('pagehide', function () { if (!EMBED && pill) pillCache(); });   /* (no tile yet: a page let go of while loading keeps the note for the next) */
  function pillOff(save) {
    if (save) { var o = pillGet(); o.on = 0; o.dock = ''; pillSet(o); }
    clearInterval(pillT); if (!pill) return; var p = pill; pill = null; pillLit(); p.classList.remove('in'); setTimeout(function () { p.remove(); }, 260);
  }
  function pillOn(quiet) { var o = pillGet(); o.on = 1; o.dock = ''; o.full = 0; pillSet(o); pillMake(quiet ? { place: 1 } : null); }
  /* the counter's minimize button (connect/doors.js): in an app the counter sits in the Dashboard's frame, which asks this window */
  /* minimize (Ethan, Dec 11 2026): the card shrinks into the pill's spot (connect/doors.js animates the card to the rect this
     returns, in the caller's own coordinates). First time: bottom right; after that wherever the pill was last left. In an app the
     counter sits in the Dashboard's frame, which calls the top window's copy directly (same site). */
  var pillArrive = 0;
  function doorsMin(from) {
    if (EMBED) {
      try { var fe = window.frameElement, fr = fe ? fe.getBoundingClientRect() : { left: 0, top: 0 }, P = parent.SHPNav;
        if (P && P.doorsMin) { var r = P.doorsMin(from && { left: from.left + fr.left, top: from.top + fr.top, width: from.width, height: from.height });
          return r && { left: r.left - fr.left, top: r.top - fr.top, width: r.width, height: r.height }; } } catch (e) {}
      try { parent.postMessage({ shp: 'doors-min' }, location.origin); } catch (e) {} return null;
    }
    var o = pillGet(); if (typeof o.fx !== 'number') { o.fx = 1; o.fy = 1; pillSet(o); }
    pillArrive = Date.now() + 1400; pillOn(true);
    try { if (window.SHPTrack && SHPTrack.door) SHPTrack.door('pill', 1); } catch (e) {}
    if (embOn() && embK === 'doors') setTimeout(function () { if (embOn() && embK === 'doors' && !(pillDrag && pillDrag.ext)) embClose(true); }, 480);   /* (the frame's card has shrunk away and closed by then) */
    if (!pill) return null;
    pill.getAnimations().forEach(function (a) { a.cancel(); }); pill.classList.add('in'); pillPlace(false); pill.style.transition = 'none';
    var b = pill.getBoundingClientRect();   /* (its spot, at full size) */
    try {
      var end = getComputedStyle(pill).transform, k = from ? from.width / b.width : 1.35, x0 = from ? from.left : b.left - b.width * .175, y0 = from ? from.top + (from.height - b.height * k) / 2 : b.top - b.height * .175;
      /* (Dec 12 2026, Ethan: it stuttered) transform and opacity only: the tile starts at the card's size over it and shrinks into its spot */
      pill.style.transformOrigin = '0 0'; pill.style.willChange = 'transform, opacity'; pill.classList.add('mo');   /* (no frosted blur while it moves: iOS redraws a blur every frame) */
      var an = pill.animate([{ transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(' + k + ')' }, { transform: end }], { duration: 440, easing: 'cubic-bezier(.32,.72,0,1)' });
      pill.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 30, easing: 'linear', fill: 'backwards' });   /* (an even fade in while the card fades out) */
      an.onfinish = an.oncancel = function () { if (pill) { pill.style.transformOrigin = ''; pill.style.willChange = ''; pill.style.transition = ''; pill.classList.remove('mo'); } }; } catch (e) {}
    return { left: b.left, top: b.top, width: b.width, height: b.height };
  }
  addEventListener('message', function (e) { if (e.origin === location.origin && e.data && e.data.shp === 'doors-min' && !EMBED) { embClose(true); doorsMin(); } });
  /* Switching apps with the full Door counter open (Ethan, Dec 17 2026: it should stay on the screen, unchanged). A tap on the side
     bar that goes to another app (dcMark) keeps the counter open; leaving, the page names the card (or the frame that holds it)
     shpn-dc for the blend between the pages and swaps the card's dim backdrop for the same one drawn by this page (.shpn-dcdim), so
     only the card is in that picture. The next page draws the dim from its first frame (the shpdp head script), opens the counter
     under the picture (shpnav.css holds the picture up to 2.4 s) and lets go of it once its own card has settled (dcArrive). */
  var dcKeepT = 0;
  function dcOpenNow() {
    if (EMBED || window.top !== window) return null;
    if (APP === 'home') return document.querySelector('.wov.on[data-k="doors"] .wp');
    if (!emb || !embOn() || embK !== 'doors' || emb.classList.contains('shpn-embld')) return null;
    try { return emb.contentDocument.querySelector('.wov.on[data-k="doors"]') ? emb : null; } catch (e) { return null; }
  }
  function dcMark(k) {
    if (!VTX || !k || k === APP || !(k === 'home' || k === 'pitch' || k === 'recruit')) return;
    if (k === 'home' && (NODASH || !atAppHome())) return;   /* (the Dashboard button inside an app goes to the app's home first) */
    var G = railGate(); if (k !== 'home' && G && G.apps && G.apps[k] === false) return;
    if (dcOpenNow()) dcKeepT = Date.now() + 1500;
  }
  function dcDim() { var d = document.querySelector('.shpn-dcdim'); if (!d) { d = document.createElement('div'); d.className = 'shpn-dcdim'; H.appendChild(d); } return d; }
  function dcLeave() {
    var el = dcOpenNow(); if (!el) return;
    try { sessionStorage.setItem('shpn_dcopen', String(Date.now())); } catch (e) {}
    el.style.viewTransitionName = 'shpn-dc';
    if (el === emb) { dcDim(); try { var sc = emb.contentDocument.querySelector('.wov .scrim'); if (sc) { sc.style.transition = 'none'; sc.style.opacity = '0'; } } catch (e) {} }
  }
  function dcRelease() {
    [].forEach.call(document.querySelectorAll('.shpn-dcdim'), function (d) { d.remove(); });
    try { document.getAnimations().forEach(function (a) { var pe = a.effect && a.effect.pseudoElement; if (pe && pe.indexOf('shpn-dc') >= 0) a.finish(); }); } catch (e) {}
  }
  function dcArrive() {
    var t = 0; try { t = +sessionStorage.getItem('shpn_dcopen') || 0; sessionStorage.removeItem('shpn_dcopen'); } catch (e) {}
    if (!t || Date.now() - t > 6000 || toolOff('doors')) { dcRelease(); return; }
    var t0 = Date.now(), doc = function () { if (APP === 'home') return document; return emb && !emb.classList.contains('shpn-embld') ? emb.contentDocument : null; };
    var tick = function () {
      var d = null; try { d = doc(); } catch (e) {}
      var w = d && d.querySelector('.wov.on[data-k="doors"]'), busy = true;
      if (w) try { busy = w.getAnimations({ subtree: true }).some(function (a) { return a.playState === 'running' && isFinite(a.effect.getComputedTiming().endTime); }); } catch (e) { busy = false; }
      if (!busy || Date.now() - t0 > 2300) { requestAnimationFrame(function () { requestAnimationFrame(dcRelease); }); return; }
      setTimeout(tick, 40);
    };
    if (APP === 'home') { var n = 0, op = function () { if (window.shpcPage && window.shpcDoors) { shpcPage.open('doors'); tick(); } else if (++n < 60) setTimeout(op, 50); else dcRelease(); }; op(); }
    else { embOpen('doors'); tick(); }
  }
  /* the Recorder Tool was taken out at Legal's request (Dec 13 2026). Its recordings and transcripts only ever lived on the device,
     so each device wipes what is left once: the 'shp-rec' IndexedDB, its shprec_* keys and the downloaded transcript model. */
  if (!EMBED) setTimeout(function () {
    try { if (localStorage.getItem('shp_recgone') === '1') return;
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf('shprec_') === 0) localStorage.removeItem(k); });
      if (window.indexedDB) indexedDB.deleteDatabase('shp-rec');
      if (window.caches) caches.delete('transformers-cache').catch(function () {});
      localStorage.setItem('shp_recgone', '1'); } catch (e) {}
  }, 1500);
  function railGo(k, t) {
    if (toolOff(k)) { toast(rInfo(k).full + ' is off for you. Ask your manager.'); return; }
    /* a tap on the lit Counter while the small tile is out puts it away, as a tap does for the full counter (Ethan, Dec 17 2026) */
    if (k === 'doors') { if (pill && !pill.classList.contains('off')) { pillOff(true); return; } doorsGo(); return; }
    /* Contacts / Calendar / Forum: Tools, a card over whatever is open (in the apps through the Dashboard's see-through frame, like the
       Door counter); tap the button again, the card's X or anywhere outside it to close it */
    if (RDK[k]) { if (APP === 'home') { homePg(RDK[k]); return; } close(); embOpen(RDK[k]); return; }
    var a = rInfo(k); if (!a) return; embClose();
    if (k === APP) { appHome(); return; }   /* the app you are in: back to its own home */
    var G = railGate(); if (G && G.apps && G.apps[k] === false) { toast(a.full + ' is off for you. Ask your manager.'); return; }
    try { localStorage.setItem('shpc_last', k); sessionStorage.setItem('shp_asm', String(Date.now())); } catch (x) {}
    /* the bar already looks like the next app's (its icon lit, no back), so nothing changes when it opens */
    [].forEach.call(rail.querySelectorAll('.shpn-ron'), function (x) { x.classList.remove('shpn-ron'); }); if (t) t.classList.add('shpn-ron'); H.classList.add('shpn-noback'); embClose(true);
    leave(landing(a), t);
  }
  /* Desktop keys (Ethan, Dec 16 2026): from anywhere in the app, Control+P opens Fast Pitch, Control+D the Dashboard, Control+R Fast
     Recruit (Control, not Command: Command+P / D / R print, bookmark and reload in the browser). The Dashboard's app tiles show the key
     in their top left corner on desktop. The keys live in SHPKEYS only, so they are easy to change. A text field keeps its own keys
     (Control+D deletes forward on a Mac); a Tool's card (its own frame) hands the key to the page around it. */
  /* Control+B (Ethan, Dec 18 2026) hides or shows the side bar, like its hide/show button: an open menu closes first, so a menu is never
     left open without the bar beside it. Only where the bar is (iPad-sized screens and up). */
  var SHPKEYS = { p: 'pitch', d: 'home', r: 'recruit', b: 'bar' };
  window.__shpKeyGo = function (k) {
    if (k === 'bar' && H.classList.contains('shpn-desk')) { deskToggle(); return; }
    if (k === 'bar') { if (!DUO && rail && railTg && railWanted() && !H.classList.contains('shpn-redit')) { close(); railToggle(); } return; }
    if (k === 'home') { if (NODASH) return; if (APP === 'home') { embClose(true); railHome(); return; } embClose(true); close(); noteHere(); leave(PICK); return; }
    if (rail) { railGo(k, rail.querySelector('[data-ra="' + k + '"]')); return; }
    var a = rInfo(k); if (!a) return; if (k === APP) { appHome(); return; }
    var G = railGate(); if (G && G.apps && G.apps[k] === false) return; noteHere(); leave(landing(a));
  };
  /* the side bar's Dashboard / Fast Pitch / Fast Recruit buttons name their key when the mouse rests on them (a pill right of the bar, mouse only) */
  (function () {
    var tip = null, KN = {}; for (var c in SHPKEYS) KN[SHPKEYS[c]] = c.toUpperCase();
    var fine = matchMedia('(hover: hover) and (pointer: fine)');
    function hide() { if (tip) tip.style.opacity = '0'; }
    addEventListener('pointerover', function (e) {
      if (e.pointerType !== 'mouse' || !fine.matches) return;
      var b = e.target && e.target.closest ? e.target.closest('.shpn-rail .shpn-ra, .shpn-rtg:not(.shpn-rbk), .shpd [data-a="tg"]') : null, k = b && (b.classList.contains('shpn-rtg') || b.dataset.a ? 'bar' : b.dataset.ra || (b.classList.contains('shpn-rhome') ? 'home' : ''));
      if (!k || !KN[k]) { hide(); return; }
      if (!tip) { tip = document.createElement('div'); tip.className = 'shpn-ktip'; tip.setAttribute('aria-hidden', 'true');
        tip.style.cssText = 'position:fixed;z-index:2147483000;pointer-events:none;height:30px;padding:0 11px;border-radius:9px;display:flex;align-items:center;gap:8px;font:600 13px/1 inherit;font-family:inherit;color:#fff;background:rgba(40,40,40,.96);box-shadow:0 8px 24px -8px rgba(0,0,0,.8);opacity:0;transition:opacity .15s;white-space:nowrap';
        document.body.appendChild(tip); }
      var n = k === 'home' ? 'Dashboard' : k === 'bar' ? b.dataset.a ? (deskMin() ? 'Open side bar' : 'Close side bar') : (railOpen() ? 'Hide side bar' : 'Show side bar') : (rInfo(k) || {}).full || '';
      tip.innerHTML = '<span>' + n + '</span><b style="font-weight:700;color:rgba(255,255,255,.6);letter-spacing:.04em">\u2303' + KN[k] + '</b>';
      var r = b.getBoundingClientRect(), rr = rail && (k !== 'bar' || railOpen()) ? rail.getBoundingClientRect() : r;   /* (bar hidden: beside the show button) */
      tip.style.left = Math.round(Math.max(r.right, rr.right) + 10) + 'px'; tip.style.top = Math.round(r.top + r.height / 2 - 15) + 'px'; tip.style.opacity = '1';
    }, { capture: true, passive: true });
    addEventListener('pointerdown', hide, true); document.addEventListener('mouseleave', hide); addEventListener('blur', hide);
  })();
  addEventListener('keydown', function (e) {
    if (!e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat) return;
    var k = SHPKEYS[(e.key || '').toLowerCase()]; if (!k) return;
    var t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    e.preventDefault();
    try { if (window.top !== window && window.top.__shpKeyGo) { window.top.__shpKeyGo(k); return; } } catch (x) {}
    window.__shpKeyGo(k);
  }, true);
  /* Delete (Backspace) is a second Escape (Ethan, Dec 18 2026): in full screen, Safari and Chrome on a Mac take Escape for themselves
     (they leave full screen and the page never hears the key), so Delete does everything Escape does in every page and pop-up.
     A text field keeps its Delete. Each Escape handler reads e.key, so the key is passed on as an Escape on the same spot. */
  addEventListener('keydown', function (e) {
    if (e.key !== 'Backspace' || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.defaultPrevented) return;
    var t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
    (t && t.dispatchEvent ? t : document).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true, composed: true }));
  }, true);
  /* Escape on a keyboard (Ethan, Dec 17 2026): what a pinch in does on the iPad. First it closes what is open (the menu, a Tool's card,
     then the app's own pop-ups: each app's window.__shpEsc closes them, or shrinks a page back to the app's home screen, and says
     true); on the app's home screen it shrinks the app into the Dashboard (__shpEscHome, the pinch's own animation). A text field
     keeps its Escape. */
  addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && APP === 'home' && !e.defaultPrevented && H.classList.contains('shpn-open')) { close(); return; }   /* (the Dashboard's menu; its pop-ups close themselves) */
    if (e.key !== 'Escape' || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.repeat || APP === 'home' || EMBED || leaving) return;
    var t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (H.classList.contains('shpn-redit') || more) return;   /* (the side bar's edit mode / More list: their own Escape closes them) */
    if (H.classList.contains('shpn-open')) { close(); return; }
    if (embOn()) { embClose(); return; }
    try { if (window.__shpEsc && window.__shpEsc()) return; } catch (x) {}
    if (!NODASH && window.__shpEscHome) window.__shpEscHome();
  });
  function makeRail() {
    /* upright iPhone: dragging Fast Recruit's menu shut (or open from the edge) moves the bar with it, so the two stay one sheet */
    if (APP === 'recruit' && !window.__shpnTx) { window.__shpnTx = 1; var txQ = 0; var txSync = function () { txQ = 0; if (!rail) return;
        var pn = document.querySelector('.dw.shpn-dwc.drag .dw-panel'), v = pn ? pn.style.getPropertyValue('--tx') : '';
        if (v) rail.style.setProperty('--shpn-tx', v.trim()); else rail.style.removeProperty('--shpn-tx'); };
      var txKick = function () { if (!txQ) txQ = requestAnimationFrame(txSync); };
      ['pointermove', 'touchmove', 'pointerup', 'touchend', 'pointercancel', 'touchcancel'].forEach(function (t) { addEventListener(t, txKick, { capture: true, passive: true }); }); }
    rail = document.createElement('nav'); rail.className = 'shpn-rail'; rail.setAttribute('aria-label', 'Smart Home Pros');
    var btn = function (cls, label, inner) { return '<button type="button" class="shpn-rb ' + cls + '" aria-label="' + label + '">' + inner + '</button>'; };
    var G = railGate();
    /* the menu button: three lines that turn into an X while a menu is open (tap it to close; nav/shpnav.css .shpn-mb) */
    var MN = '<svg class="shpn-mb" viewBox="0 0 24 24" aria-hidden="true"><path class="l1" d="M4 6.5h16"/><path class="l2" d="M4 12h16"/><path class="l3" d="M4 17.5h16"/></svg>';
    /* iPads (Dec 9 2026): the hide / show button takes the top spot (.shpn-rsp, the button itself sits over it, fixed) and the menu
       button sits at the bottom, under Settings (.shpn-rmb); the upright iPhone's menu bar keeps its menu (X) at the top (.shpn-rmt) */
    rail.innerHTML = '<div class="shpn-rtop"><i class="shpn-rsp" aria-hidden="true"></i>' + btn('shpn-rmenu shpn-rmt', 'Menu', MN)
      + btn('shpn-rback', 'Back', RI.back) + (APP === 'pitch' || APP === 'recruit' || APP === 'home' ? btn('shpn-rdl', 'Download for offline use', '<svg class="shpn-rdr" viewBox="0 0 48 48" aria-hidden="true"><circle class="shpn-rdt" cx="24" cy="24" r="20"/><circle class="shpn-rdp" cx="24" cy="24" r="20"/></svg>' + RI.dl) : '') + '</div>'
      + '<div class="shpn-rapps' + (NODASH ? ' shpn-rnohm' : '') + '">' + (NODASH ? '' : fixBtn('shpn-rhome' + (APP === 'home' ? ' shpn-ron' : ''), 'Dashboard', 'Dashboard', RI.dash)) + '<div class="shpn-rscr">' + railVis().map(function (k) { return railItem(k, G); }).join('') + '</div>'
        + fixBtn('shpn-rmore', 'More', 'More', RI.more) + '</div>'
      + '<div class="shpn-rbot">' + '<button type="button" class="shpn-rb shpn-rcm" aria-label="Feedback"' + (cmOk() && cmOk().cm ? '' : ' hidden') + '>' + RI.cm + '<i class="shpn-rcmn" aria-hidden="true"></i></button>' + '<button type="button" class="shpn-rme" aria-label="Settings"></button>' + '<i class="shpn-rmsp" aria-hidden="true"></i></div>';   /* (Notifications live on the Dashboard only: its header's bell) */   /* one button: your photo opens Settings (your name at its top opens Account settings) */
    document.body.appendChild(rail);
    /* the hide/show button lives outside the bar so it stays put when the bar slides away */
    railTg = document.createElement('button'); railTg.type = 'button'; railTg.className = 'shpn-rtg';
    railTg.setAttribute('aria-expanded', String(railOpen())); railTg.setAttribute('aria-label', railOpen() ? 'Hide the side bar' : 'Show the side bar'); railTg.innerHTML = RI.side;
    if (DUO) { railTg.classList.add('shpn-rtm'); railTg.innerHTML = MN; railTg.removeAttribute('aria-expanded'); railTg.setAttribute('aria-label', 'Menu'); }   /* (the Duo: the menu button stands there) */
    document.body.appendChild(railTg);
    /* with the bar hidden, back stays on the page right under the show button */
    var rbk = document.createElement('button'); rbk.type = 'button'; rbk.className = 'shpn-rtg shpn-rbk'; rbk.innerHTML = RI.back + '<span>Back</span>';
    document.body.appendChild(rbk); press(rbk); rbk.addEventListener('click', function (e) { e.stopPropagation(); railBack(); });
    /* and right of it the Vivint wordmark: this app's home page (already there: the Dashboard) */
    var rlg = document.createElement('button'); rlg.type = 'button'; rlg.className = 'shpn-rlg'; rlg.setAttribute('aria-label', 'Dashboard'); rlg.innerHTML = (DUO && APP !== 'recruit' ? LOGO.replace('viewBox="20 4 1620 380"', 'viewBox="1296 38 352 350"') : LOGO).replace('class="lg"', 'class="shpn-wm"');   /* (iPhone Duo: just the Vivint house icon) */   /* (not .lg: Fast Pitch paints a dark tile behind .lg) */
    document.body.appendChild(rlg); press(rlg); rlg.addEventListener('click', function (e) { e.stopPropagation(); close(); railHome(); });
    /* bar hidden: the menu button in the bottom left corner, left of (and level with) the Vivint wordmark (Dec 9 2026) */
    var rmn = document.createElement('button'); rmn.type = 'button'; rmn.className = 'shpn-rmenu shpn-rmn'; rmn.setAttribute('aria-label', 'Menu'); rmn.innerHTML = MN;
    document.body.appendChild(rmn); press(rmn); rmn.addEventListener('click', function (e) { e.stopPropagation(); railMenu(); });
    [].forEach.call(rail.querySelectorAll('button, a'), press); press(railTg);
    railTg.addEventListener('click', function (e) { e.stopPropagation(); if (DUO) { railMenu(); return; } close(); railToggle(); });
    rail.addEventListener('click', function (e) {
      var t = e.target.closest('button, a'); if (!t) return; e.stopPropagation();
      if (e.target.closest('.shpn-rdel')) { e.preventDefault(); railHide(t.dataset.ra, t); return; }
      if (H.classList.contains('shpn-redit')) { e.preventDefault(); return; }   /* (editing: the icons don't open) */
      dcMark(t.classList.contains('shpn-rhome') ? 'home' : t.dataset.ra);   /* (to another app: the open Door counter comes along) */
      if (t.classList.contains('shpn-rmore')) { e.preventDefault(); moreOpen(t); return; }
      if (!t.classList.contains('shpn-rmenu')) close();   /* a tap anywhere outside the menu folds it away */
      var k = t.dataset.ra;
      if (k && (RDK[k] || k === 'doors')) { e.preventDefault(); railGo(k, t); return; }
      if (t.classList.contains('shpn-rcm')) { e.preventDefault(); embClose(); cmGo(); return; }   /* comments (nav/editmode.js): tap a spot, leave a comment */
      if (t.classList.contains('shpn-rann')) { e.preventDefault(); if (APP === 'home') homePg('ann'); else embOpen('ann'); return; }   /* Notifications opens over the app; tap again to close */
      if (!t.classList.contains('shpn-rme') && !t.classList.contains('shpn-rback')) embClose();
      if (t.classList.contains('shpn-rme')) return railGear();
      if (t.classList.contains('shpn-rback')) return railBack();
      if (t.classList.contains('shpn-rhome')) return railDash();
      if (t.classList.contains('shpn-rmenu')) return railMenu();
      if (!k) return;
      if (rInfo(k).ext) { close(); return; }   /* the link opens it outside the app */
      e.preventDefault(); railGo(k, t);
    });
    railDrag();
    railMe();
    annBadge();
    railDl();
    addEventListener('storage', function (e) { if (e.key === 'shpc_me') railMe(); if (e.key === 'shpc_order' || e.key === 'shp_gate') railReorder(); if (e.key === 'shpc_annn') annBadge(); });
  }
  /* offline download, the whole app at once (SHPDl): one status for both apps' offline copies (Fast Pitch: pitch/sw.js, Fast Recruit:
     recruit/sw.js), the one the side bar's ring and Settings > Offline downloads both show, in the Dashboard and in every app. Every page
     asks both apps' helpers (any page of the site can reach both), each answers with how much of its copy is saved (or its running
     download's progress), and the share is files saved of all files. The last status is kept (shpc_dls), so the next page opens on it
     instead of on nothing. A download runs one app after the other and carries on whichever page is open; with automatic downloads on
     (shpc_autodl) the top page starts it by itself. Home Screen app only (the only saved copy). */
  var dlMsg = null, DLC = null;
  function dlMem() { try { return localStorage.getItem('shpc_rdl') === '1'; } catch (e) { return false; } }
  function dlSave(on) { try { if (dlMem() !== on) { localStorage.setItem('shpc_rdl', on ? '1' : '0'); railCache(); } } catch (e) {} }
  function dlCore() {
    if (DLC) return DLC;
    var SA = navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches), T = !!window.__shpnDlTest;
    var OK = T || !!window.__shpnDlReal || !!(SA && 'serviceWorker' in navigator && location.protocol === 'https:' && /github\.io$/.test(location.hostname));
    var TOP = window.top === window && !H.classList.contains('shp-embed') && !H.classList.contains('shp-peek');
    var P = { st: '', n: 0, N: 0, have: null }, R = { st: '', done: 0, total: 0 }, latest = null, subs = [], autoT = 0, queue = false, started = false, REG = {}, fin = 0, wasBusy = false;
    var last = null; try { last = JSON.parse(localStorage.getItem('shpc_dls') || 'null'); } catch (e) {}
    var going = !!(last && last.st === 'busy');   /* (a download that was running when the last page closed carries straight on here) */
    function need(x) { return x.st === 'idle' || x.st === 'update' || x.st === 'error'; }
    function state() {
      var known = !!(P.st && R.st);
      if (!OK) return { ok: false, known: false, st: '', f: 0, on: false };
      if (!known) { var l = last || { st: '', f: 0 }; return { ok: true, known: false, st: l.st, f: l.f || 0, on: l.st ? l.st !== 'ready' : dlMem() }; }
      var busy = P.st === 'busy' || R.st === 'busy', N = (P.N || 0) + (R.total || 0);
      var n = (P.st === 'ready' ? P.N : P.n) + (R.st === 'ready' ? R.total : R.done), f = N ? Math.min(1, n / N) : (busy ? 0 : 1);
      var cont = (queue || going || started) && navigator.onLine && (need(P) || need(R)) && P.st !== 'error' && R.st !== 'error';
      var st = busy || cont ? 'busy' : P.st === 'error' || R.st === 'error' ? 'error' : P.st === 'ready' && R.st === 'ready' ? 'ready' : (P.have || R.done > 0) ? 'update' : 'idle';
      if (st === 'ready') f = 1;
      return { ok: true, known: true, st: st, f: f, fin: fin > 0, on: st !== 'ready' || fin > 0 };
    }
    function emit() {
      var x = state();
      if (x.known) {
        if (wasBusy && x.st === 'ready' && !fin) { fin = 1; setTimeout(function () { fin = 0; emit(); }, 1100); x = state(); }
        wasBusy = x.st === 'busy';
        var k = { st: x.st, f: +x.f.toFixed(4) }; last = k;
        try { var j = JSON.stringify(k); if (localStorage.getItem('shpc_dls') !== j) localStorage.setItem('shpc_dls', j); } catch (e) {}
        if (!T) dlSave(x.st !== 'ready');
      }
      subs.forEach(function (fn) { try { fn(x); } catch (e) {} });
      go();
    }
    function autoOn() { var on = true; try { on = localStorage.getItem('shpc_autodl') !== '0'; } catch (e) {} return on && TOP; }
    function reg(k) {   /* the same helper each app registers for itself (same file, same scope), from whichever page is open */
      if (!REG[k]) REG[k] = navigator.serviceWorker.getRegistration(ROOT + k + '/').then(function (r) {
        return r && r.scope === ROOT + k + '/' ? r : navigator.serviceWorker.register(ROOT + k + '/sw.js', { scope: ROOT + k + '/', updateViaCache: 'none' }); })
        .then(function (r) { if (r.active) return r.active; var w = r.waiting || r.installing;
          /* (crash report #36) a registration can briefly have no worker at all (one failed to install, or iOS dropped it):
             wait for the next one to show up, else give up cleanly so a later try registers again */
          return new Promise(function (res, rej) {
            var t = setTimeout(function () { rej(new Error('no service worker')); }, 30000);
            var on = function (x) { if (!x) return false;
              if (x.state === 'activated') { clearTimeout(t); res(x); return true; }
              x.addEventListener('statechange', function () { if (x.state === 'activated') { clearTimeout(t); res(x); } else if (x.state === 'redundant' && !r.active && !r.waiting && !r.installing) { clearTimeout(t); rej(new Error('service worker failed')); } });
              return true; };
            if (!on(w)) r.addEventListener('updatefound', function () { on(r.installing); });
            if (!w) r.update().catch(function () { clearTimeout(t); rej(new Error('no service worker')); });
          }); })
        .catch(function (e) { delete REG[k]; throw e; });
      return REG[k];
    }
    function ask(k, m) { return reg(k).then(function (w) { w.postMessage(m); }); }
    function startOne(k) {
      var x = k === 'pitch' ? P : R; x.st = 'busy'; started = true; emit();
      try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
      if (!T) ask(k, k === 'pitch' ? { type: 'download' } : { t: 'dl' }).catch(function () { x.st = 'error'; emit(); });
    }
    function go() {   /* one app at a time: Fast Recruit, then Fast Pitch */
      if (!OK || !P.st || !R.st || P.st === 'busy' || R.st === 'busy' || !(need(P) || need(R))) { if (P.st && R.st && !need(P) && !need(R)) queue = going = false; return; }
      if (!queue && !going && !autoOn()) return;
      clearTimeout(autoT); autoT = setTimeout(function () {
        if (P.st === 'busy' || R.st === 'busy' || !navigator.onLine) return;
        if (need(R)) startOne('recruit'); else if (need(P)) startOne('pitch');
      }, queue || going || started ? 300 : 4000);
    }
    function pSt() { if (P.st === 'busy') return; P.st = P.have ? (latest != null && String(latest) !== P.have ? 'update' : 'ready') : (P.st === 'error' ? 'error' : 'idle'); }
    dlMsg = function (d) { d = d || {};
      if (d.t === 'dlp') { R.done = d.done || 0; R.total = d.total || R.total; R.st = d.busy ? 'busy' : d.ready ? 'ready' : R.st === 'busy' ? 'error' : 'idle'; }
      else if (d.type === 'status') { P.have = d.done || null; if (d.v != null) latest = d.v;   /* (the helper's own fresh read of the list wins) */
        if (d.N) { P.n = d.n || 0; P.N = d.N; } if (P.st === 'busy') P.st = ''; pSt(); }
      else if (d.type === 'progress') { P.st = 'busy'; P.n = d.n || 0; P.N = d.N || P.N; }
      else if (d.type === 'done') { P.have = String(d.v); latest = d.v;   /* (it just read the list fresh: what it saved is current) */ P.n = P.N; P.st = ''; pSt(); }
      else if (d.type === 'error') { P.st = 'error'; }
      else return;
      emit();
    };
    function refresh() {
      if (!OK || T) return;
      fetch(ROOT + 'pitch/offline.json?t=' + Date.now(), { cache: 'no-store' }).then(function (x) { return x.json(); }).then(function (j) { if (latest == null) latest = j.v; if (!P.N) P.N = j.files.length + 1; if (P.st) { pSt(); emit(); } }).catch(function () {});
      ['pitch', 'recruit'].forEach(function (k) {   /* ask each app's saved copy; an app never opened here has none yet */
        navigator.serviceWorker.getRegistration(ROOT + k + '/').then(function (r) {
          if (r && r.scope === ROOT + k + '/') ask(k, k === 'pitch' ? { type: 'status' } : { t: 'dlq' }).catch(function () { var x = k === 'pitch' ? P : R; if (x.st !== 'busy') { x.st = 'idle'; emit(); } });
          else { (k === 'pitch' ? P : R).st = 'idle'; emit(); } }).catch(function () {});
      });
    }
    DLC = {
      ok: OK, state: state, refresh: refresh,
      on: function (fn) { subs.push(fn); fn(state()); },
      /* a tap: save what is missing now, whatever the automatic setting */
      start: function () { if (!OK) return false; if (!navigator.onLine) return false; queue = true; go(); return true; },
      busy: function () { return P.st === 'busy' || R.st === 'busy'; }
    };
    window.SHPDl = DLC;
    if (T && typeof window.__shpnDlTest === 'object') window.__shpnDlTest.msg = function (d) { dlMsg(d); };   /* (tests feed it the helpers' messages) */
    if (OK && !T) {
      navigator.serviceWorker.addEventListener('message', function (e) { dlMsg(e.data); });
      navigator.serviceWorker.startMessages && navigator.serviceWorker.startMessages();
      refresh();
      addEventListener('online', go);
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') refresh(); });
    }
    try { dispatchEvent(new CustomEvent('shpdl-ready')); } catch (e) {}
    return DLC;
  }
  setTimeout(function () { dlCore(); }, 0);   /* (every page has it, with or without the bar: Settings shows it too) */
  /* the side bar's ring: the whole app's download (SHPDl) */
  function railDl() {
    var b = rail && rail.querySelector('.shpn-rdl'); if (!b) return;
    var C = 2 * Math.PI * 20, ring = b.querySelector('.shpn-rdp'); ring.style.strokeDasharray = C.toFixed(2);
    var M = dlCore();
    M.on(function (x) {
      var busy = x.st === 'busy', f = x.fin ? 1 : Math.max(busy ? .04 : 0, x.f || 0);
      ring.style.strokeDashoffset = (C * (1 - f)).toFixed(2);
      b.classList.toggle('shpn-rdlbusy', busy || !!x.fin); b.classList.toggle('shpn-rdlon', !!(x.ok && x.on));
      b.setAttribute('aria-label', busy ? 'Downloading for offline use, ' + Math.round(f * 100) + '%' : 'Download for offline use');
    });
    b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation();
      if (M.busy()) { if (APP === 'home' && window.shpcSettings) window.shpcSettings(); else { close(); embOpen('appset'); } return; }   /* while downloading: Settings (Offline downloads) */
      if (!M.start()) { b.classList.remove('shpn-rdlno'); void b.offsetWidth; b.classList.add('shpn-rdlno'); } });
  }
  function railReorder() { if (!rail || H.classList.contains('shpn-rdrag')) return; var sc = rail.querySelector('.shpn-rscr'); if (!sc) return;
    var now = [].map.call(sc.querySelectorAll('[data-ra]'), function (x) { return x.dataset.ra; }).join(), want = railVis().join();
    if (now !== want) railFill(); }
  /* the Dashboard itself: Contacts, Calendar and Announcements open its own pages right here (tap again to close) */
  function homeNow() { return document.querySelector('.annx.on') ? 'ann' : document.querySelector('.fm.on') ? 'forum' : document.querySelector('.mc.on') ? 'calls' : document.querySelector('.wov.on[data-k="cal"]') ? 'cal' : ''; }
  function homePg(k) {
    var now = homeNow(); shpClose();
    if (now === 'ann') { var x = document.querySelector('.annx.on .x'); if (x) x.click(); }
    else if (now === 'calls') { if (window.shpcContacts) shpcContacts.close(); }
    else if (now === 'forum') { if (window.shpcForum) shpcForum.close(); }
    else if (now === 'cal') { if (window.shpcWidget) shpcWidget.close(); }
    if (now === k) return;
    setTimeout(function () { if (k === 'ann') { if (window.shpcAnn) shpcAnn(); } else if (window.shpcPage) shpcPage.open(k); }, now ? 380 : 0);
  }
  /* the Dashboard stays lit under a Tool, and the Tool's own button lights too (as over an app) */
  function homeLit() { if (!rail || APP !== 'home') return; var k = homeNow();
    var hm = rail.querySelector('.shpn-rhome'); if (hm && !hm.classList.contains('shpn-ron')) hm.classList.add('shpn-ron');
    [['cal', '.shpn-rcal'], ['calls', '.shpn-rcon'], ['forum', '.shpn-rfm']].forEach(function (p) { var b = rail.querySelector(p[1]); if (b && b.classList.contains('shpn-rlit') !== (k === p[0])) { b.classList.toggle('shpn-rlit', k === p[0]); if (k === p[0]) litInView(b); } });
    var db = rail.querySelector('.shpn-rdoor'), dOn = !!document.querySelector('.wov.on[data-k="doors"]'); if (db && db.classList.contains('shpn-rlit') !== dOn) db.classList.toggle('shpn-rlit', dOn); }
  /* the page that is open, as a bar key (an app, or Contacts / Calendar / Forum / the Counter over it) */
  function curKey() { var e = H.classList.contains('shpn-embon') ? H.getAttribute('data-shpn-emb') : '', m = { calls: 'con', cal: 'cal', forum: 'forum', doors: 'doors' };
    if (m[e]) return m[e];
    if (APP === 'home') { if (document.querySelector('.wov.on[data-k="doors"]')) return 'doors'; return m[homeNow()] || ''; }
    return APP === 'pitch' || APP === 'recruit' ? APP : ''; }
  /* when the open page waits under More, More lights green like a chosen button, and so does that page inside the More menu
     (Ethan, 2026-12-11) */
  function moreLit() { if (!rail) return; var k = curKey(), on = !!k && railOff().indexOf(k) >= 0, b = rail.querySelector('.shpn-rmore');
    if (b && b.classList.contains('shpn-rmlit') !== on) b.classList.toggle('shpn-rmlit', on);
    if (more) [].forEach.call(more.querySelectorAll('.shpn-mi'), function (x) { var y = x.dataset.k === k; if (x.classList.contains('shpn-mion') !== y) x.classList.toggle('shpn-mion', y); }); }
  /* a scrolling list keeps the lit button in view */
  function litInView(b) { var sc = rail && rail.querySelector('.shpn-rscr'); if (!sc || !H.classList.contains('shpn-rlist') || !sc.contains(b)) return;
    var t = b.offsetTop, pd = 14; if (t < sc.scrollTop + pd || t + b.offsetHeight > sc.scrollTop + sc.clientHeight - pd) sc.scrollTo({ top: Math.max(0, t - (sc.clientHeight - b.offsetHeight) / 2), behavior: 'smooth' }); }
  /* new announcements: a count on the bell (the Dashboard keeps shpc_annn) */
  function annBadge() { if (!rail) return; var n = 0; try { n = +localStorage.getItem('shpc_annn') || 0; } catch (e) {}
    var b = rail.querySelector('.shpn-rann'), i = b && b.querySelector('.shpn-rbdg'); if (!i) return; var t = n ? (n > 9 ? '9+' : String(n)) : '';
    if (i.textContent !== t) { i.textContent = t; b.setAttribute('aria-label', 'Notifications' + (n ? ', ' + n + ' new' : '')); railCache(); } }
  /* drag an app up or down the bar to reorder it (a tap still opens it); the Dashboard's tiles follow the same order */
  function railDrag() {
    var box = rail.querySelector('.shpn-rscr') || rail.querySelector('.shpn-rapps'), d = null, ate = 0, as = 0;
    /* the opened iPhone Duo scrolls this list (3 at a time): a swipe scrolls it, only a hold picks one up */
    function scrolls() { return box.scrollHeight > box.clientHeight + 2; }
    box.addEventListener('touchmove', function (e) { if (d && d.on) e.preventDefault(); }, { passive: false });
    function sibs() { return [].slice.call(box.querySelectorAll('.shpn-ra[data-ra]')); }
    function flip(fn) { var b = sibs().filter(function (x) { return x !== d.el; }), r0 = b.map(function (x) { return x.getBoundingClientRect().top; }); fn();
      b.forEach(function (x, i) { var dy = r0[i] - x.getBoundingClientRect().top; if (!dy) return; x.style.transition = 'none'; x.style.transform = 'translateY(' + dy + 'px)';
        x.getBoundingClientRect(); x.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1)'; x.style.transform = ''; }); }
    function place() { var r = d.el.getBoundingClientRect(); d.el.style.transform = ''; var base = d.el.getBoundingClientRect().top; d.el.style.transform = 'translateY(' + (d.y - d.oy - base) + 'px) scale(1.08)'; void r; }
    box.addEventListener('pointerdown', function (e) {
      var el = e.target.closest('.shpn-ra[data-ra]'); if (!el || (e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('.shpn-rdel')) return;
      /* a 2 s hold starts editing and picks the icon up (a quick hold or a slide moved apps by accident); while editing, a drag
         moves one at once (in the Duo's scrolling list, a short hold first, so a swipe still scrolls it) */
      var ed = H.classList.contains('shpn-redit'), r = el.getBoundingClientRect();
      d = { el: el, id: e.pointerId, y0: e.clientY, y: e.clientY, oy: e.clientY - r.top, on: false, ed: ed,
        t: ed && !scrolls() ? 0 : setTimeout(function () { if (d && !d.on) { railEdit(true); start(); } }, ed ? 260 : 2000) };
    });
    /* a tap anywhere but an icon ends editing (and does nothing else); a tap outside More folds it away */
    var eat = 0;
    document.addEventListener('pointerdown', function (e) { var tg = e.target && e.target.closest ? e.target : null;
      if (more && !(tg && (more.contains(tg) || tg.closest('.shpn-rmore, .hfoot [data-f="more"]')))) moreClose();
      if (!H.classList.contains('shpn-redit') || (tg && tg.closest('.shpn-rscr .shpn-ra'))) return;
      railEdit(false); eat = Date.now(); }, true);
    document.addEventListener('click', function (e) { if (Date.now() - eat < 600) { eat = 0; e.preventDefault(); e.stopPropagation(); } }, true);
    addEventListener('keydown', function (e) { if (e.key === 'Escape') { railEdit(false); moreClose(); } });
    document.addEventListener('visibilitychange', function () { if (document.hidden) { railEdit(false); moreClose(); } });
    function start() { d.on = true; clearTimeout(d.t); H.classList.add('shpn-rdrag'); d.el.classList.add('shpn-rlift'); try { navigator.vibrate && navigator.vibrate(8); } catch (x) {}
      try { box.setPointerCapture(d.id); } catch (x) {} place(); }
    box.addEventListener('pointermove', function (e) {
      if (!d || e.pointerId !== d.id) return; d.y = e.clientY;
      if (!d.on) { if (Math.abs(d.y - d.y0) <= (d.ed ? 6 : 10)) return; if (!d.ed || scrolls()) { clearTimeout(d.t); d = null; return; } start(); }   /* moved before the hold: not a pick-up */
      e.preventDefault();
      /* near the list's top or bottom edge, it scrolls along under the lifted app */
      if (scrolls()) { var br = box.getBoundingClientRect(), ed = 30, v = d.y < br.top + ed ? -1 : d.y > br.bottom - ed ? 1 : 0; cancelAnimationFrame(as);
        if (v) { var tick = function () { if (!d || !d.on) return; box.scrollTop += v * 4; place(); as = requestAnimationFrame(tick); }; as = requestAnimationFrame(tick); } }
      var list = sibs(), i = list.indexOf(d.el), mid = d.y - d.oy + d.el.offsetHeight / 2;
      var prev = list[i - 1], next = list[i + 1];
      if (prev) { var pr = prev.getBoundingClientRect(); if (mid < pr.top + pr.height / 2) flip(function () { box.insertBefore(d.el, prev); }); }
      if (next) { var nr = next.getBoundingClientRect(); if (mid > nr.top + nr.height / 2) flip(function () { box.insertBefore(d.el, next.nextSibling); }); }
      place();
    });
    function end(e) {
      if (!d || (e && e.pointerId !== d.id)) return; clearTimeout(d.t); cancelAnimationFrame(as); var was = d.on, el = d.el; d = null;
      if (!was) return;
      ate = Date.now(); H.classList.remove('shpn-rdrag'); el.classList.remove('shpn-rlift');
      el.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1)'; el.style.transform = ''; setTimeout(function () { el.style.transition = ''; }, 260);
      saveVis(sibs().map(function (x) { return x.dataset.ra; })); railCache();
    }
    box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
    /* the tap that ends a drag doesn't open the app */
    box.addEventListener('click', function (e) { if (Date.now() - ate < 400) { e.preventDefault(); e.stopPropagation(); } }, true);
    box.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  /* an older link to one of the Tools as a page of its own (?pg=calls|cal|forum: saved trails, What's New, bookmarks): the Dashboard
     with that Tool open over it. The address loses its ?pg= so a reload or Back doesn't open it again */
  function pgArrive() {
    if (!PGK || !TOPWIN) return; var t0 = Date.now();
    try { var u = new URL(location.href); u.searchParams.delete('pg'); history.replaceState(history.state, '', u.pathname + u.search.replace(/=(&|$)/g, '$1') + u.hash); } catch (e) {}
    var tick = function () {
      if (homeNow() === PGK || Date.now() - t0 > 8000) return;
      var ready = window.shpcPage && (PGK !== 'calls' || window.shpcContacts) && (PGK !== 'forum' || window.shpcForum) && document.body.classList.contains('pz-in-ok');
      if (ready && !homeNow()) try { if (PGK === 'forum') shpcForum.open(); else shpcPage.open(PGK); } catch (e) {}
      setTimeout(tick, 120);
    };
    tick();
  }
  function railInit() {
    makeRail(); railSync(); backSync();
    /* swap the early copy for the live bar only once the live one's photo has decoded, so the bar never flickers (nav/shpnav.css
       keeps the live bar hidden under the copy until then) */
    var swapped = false, swap = function () { if (swapped) return; swapped = true;
      [].forEach.call(document.querySelectorAll('.shpn-pre'), function (e) { e.remove(); }); H.classList.add('shpn-rbuilt'); H.classList.remove('shpn-rpre'); requestAnimationFrame(refit); };
    /* (the bar's fit is measured again once its live buttons show and the font has loaded: at first they may not be laid out yet) */
    var refit = function () { if (H.classList.contains('shpn-railon')) { duoZoom(); railGeo(); } };
    setTimeout(refit, 700); setTimeout(railH, 1600); try { document.fonts.ready.then(refit); } catch (e) {}
    var im = rail.querySelector('.shpn-rme img');
    if (H.classList.contains('shpn-rpre') && im && im.decode) { var go = function () { requestAnimationFrame(swap); }; im.decode().then(go, go); setTimeout(swap, 400); }
    else swap();
    railCache();
    setInterval(function () { if (!document.hidden) { backSync(); homeLit(); moreLit(); } embLight(); }, 250);   /* (cheap class checks; apps change pages many ways) */
    pgArrive();
    addEventListener('hashchange', backSync); addEventListener('popstate', backSync);
    /* the back button comes and goes with the page change itself, not up to a poll later (Fast Pitch: the page classes on <body>;
       Fast Recruit calls SHPNav.backSync when it sets the page's address) */
    if (APP === 'pitch' && document.body) try { new MutationObserver(backSync).observe(document.body, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
    /* get Account / Settings ready in the background once the app has settled, so they open at once */
    if (APP !== 'home') setTimeout(function () { if (!emb && railWanted() && !H.classList.contains('shp-heavy')) { embMake('idle', embGy()); } }, 5000);
    var re = function () { if (railSync()) try { dispatchEvent(new Event('resize')); } catch (e) {} };
    addEventListener('resize', re); addEventListener('orientationchange', function () { setTimeout(re, 250); });
    if (APP === 'home') new MutationObserver(re).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  /* a real tap on an app's own Vivint logo (Fast Pitch's footer, Fast Recruit's header): off the app's home page the app takes you
     home itself; on its home page it goes to the Dashboard. The apps' own
     "home" calls (appHome / frHome click them in script) still work. A long press (Fast Pitch's logo readout) is left alone. */
  if (APP !== 'home') (function () {
    var LG = APP === 'pitch' ? '#barlogo' : '.board img[data-name="Vivint Logo"], #phdr .ph-logo', t0 = 0, tap = 0;
    addEventListener('pointerdown', function (e) { t0 = e.target.closest && e.target.closest(LG) ? Date.now() : 0; }, true);
    /* (Fast Pitch turns a footer tap into a scripted click on pointer-up: a real tap is a quick press that ends on the logo) */
    addEventListener('pointerup', function (e) { if (t0 && Date.now() - t0 < 800 && e.target.closest && e.target.closest(LG)) tap = Date.now(); }, true);
    addEventListener('click', function (e) { if (!e.target.closest || !e.target.closest(LG) || !(e.isTrusted || Date.now() - tap < 400)) return; if (t0 && Date.now() - t0 > 800) return;
      if (!atAppHome()) return;   /* (the app's own logo takes you to its home page) */
      if (NODASH) { if (APP === 'pitch') { e.preventDefault(); e.stopImmediatePropagation(); } return; }   /* (no Dashboard: the app's own logo stays in the app) */
      tap = 0; e.preventDefault(); e.stopImmediatePropagation(); close(); noteHere(); leave(PICK); }, true);
  })();
  function init() {
    if (APP === 'pitch') {
      if (!mountPitch()) { var n = 0, iv = setInterval(function () { if (mountPitch() || ++n > 40) clearInterval(iv); }, 250); }
      pitchReserve();
    } else if (APP === 'recruit') {
      /* (the logo drawn in the same frame as Fast Pitch's logo image, pitch/assets/logo.svg, so the two match exactly) */
      makeCorner(frMenu, railHome, 'Home', LOGO.replace('viewBox="20 4 1620 380"', 'viewBox="0 0 1639.26 387.61" preserveAspectRatio="none"')); frWatch();
      /* iPad / sideways: the bottom corner steps aside while a page scrolls down, back on the way up or at either end */
      var fq = 0, fe = null, fscr = function () { fq = 0; var el = fe; if (!el || H.classList.contains('shpn-top')) return;
        var y = el.scrollTop, ly = el.__shpnY || 0, max = el.scrollHeight - el.clientHeight, away = H.classList.contains('shpn-away');
        if (y - ly > 6 && y > 40 && y < max - 4) away = true; else if (ly - y > 6 || y <= 40 || y >= max - 4) away = false;
        if (Math.abs(y - ly) > 6 || y <= 40 || y >= max - 4) el.__shpnY = y;
        if (H.classList.contains('shpn-away') !== away) H.classList.toggle('shpn-away', away); };
      var fidle = 0;   /* at rest (no scrolling for a moment, e.g. after a section snaps into place) the corner always comes back */
      document.addEventListener('scroll', function (e) { var t = e.target; if (!t || t.nodeType !== 1 || t.clientHeight < 200) return; fe = t; if (!fq) fq = requestAnimationFrame(fscr);
        clearTimeout(fidle); fidle = setTimeout(function () { if (H.classList.contains('shpn-away')) H.classList.remove('shpn-away'); }, 500); }, { capture: true, passive: true });
      var d0 = document.querySelector('.dw'); if (d0) frDecorate(d0);
    } else {
      /* SHP page (owner): no corner and no menu here. The page's own header (SHP title, announcements bell, settings gear) floats
         at the top instead: pinned while scrolling, frosted once the page moves, clear of the Dynamic Island (nav/shpnav.css).
         A spacer keeps the header's place in the hero so nothing below moves. */
      var brand = document.querySelector('.hero .brand');
      if (brand) {
        var sp = brand.previousElementSibling; if (!sp || !sp.classList.contains('shpn-hdrsp')) { sp = document.createElement('div'); sp.className = 'shpn-hdrsp'; sp.setAttribute('aria-hidden', 'true'); brand.parentNode.insertBefore(sp, brand); }   /* (index.html makes it, and pins the header, in its first frame) */
        var fitH = function () { var h = brand.offsetHeight + 'px'; if (sp.style.height !== h) { sp.style.height = h; H.style.setProperty('--shpn-hh', h); } };
        H.classList.add('shpn-float', 'shpn-notr'); fitH();
        requestAnimationFrame(function () { requestAnimationFrame(function () { H.classList.remove('shpn-notr'); }); });   /* pinned in place at once, no slide in */ if (window.ResizeObserver) new ResizeObserver(fitH).observe(brand); addEventListener('resize', fitH);
        /* the hero scene (connect/hero/hero.js) measures the header to place its coin counter, and re-measures when the hero resizes:
           nudge the hero by half a pixel for one frame (twice: now and after the header's entrance animation) so it re-measures */
        var hero = brand.parentNode, nudge = function () { hero.style.minHeight = (hero.offsetHeight + .5) + 'px'; requestAnimationFrame(function () { requestAnimationFrame(function () { hero.style.minHeight = ''; }); }); };
        requestAnimationFrame(nudge); setTimeout(nudge, 900);
      }
      var app = document.querySelector('.app'), sq = 0, scr = function () { sq = 0;
        var on = Math.max(window.scrollY || 0, app ? app.scrollTop : 0) > 8;
        if (H.classList.contains('shpn-scrolled') !== on) H.classList.toggle('shpn-scrolled', on); };
      var onS = function () { if (!sq) sq = requestAnimationFrame(scr); };
      addEventListener('scroll', onS, { passive: true }); if (app) app.addEventListener('scroll', onS, { passive: true }); scr();
      /* the SHP page's Settings sheet: hide the corner while it is up (attribute writes only when the state differs) */
      /* (also the story viewer, the announcements grid and the event panel: all toggle .on) */
      [].forEach.call(document.querySelectorAll('.sheet, .story, .annx, .drawer, .evp'), function (st) {
        var sync = function () { var on = st.classList.contains('on'); if (!!st.__shpn !== on) { st.__shpn = on; sheet(on); } };
        new MutationObserver(sync).observe(st, { attributes: true, attributeFilter: ['class'] }); sync(); });
    }
  }
  function start() {   /* the side bar never depends on the app's own hookup working */
    if (EMBED) return;
    try { init(); } catch (e) { try { console.error(e); } catch (x) {} }
    railInit();
    try { dcArrive(); } catch (e) { dcRelease(); }
    try { var G = railGate(); if (window.top === window && pillGet().on && G && G.u) { if (document.querySelector('.shpn-dpre')) pillMake({ place: 1 }); else setTimeout(pillMake, 300); } } catch (e) {}   /* (the minimized Door counter stays out across apps) */
    [].forEach.call(document.querySelectorAll('.shpn-dpre'), function (x) { x.remove(); });   /* (a copy left over: the counter is off or not for this person) */
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  /* Opened from an app card on the SHP page: the app's first screen assembles itself. Each visible piece (tile, heading,
     button, bar) flies in from just outside its spot and snaps into place, top-left first, in well under a second.
     The SHP page leaves a timestamp in sessionStorage (shp_asm) when a card is tapped. */
  (function assemble() {
    var t = 0; try { t = +sessionStorage.getItem('shp_asm') || 0; sessionStorage.removeItem('shp_asm'); } catch (e) {}
    var off0 = function () { H.classList.remove('shpn-asm0'); };   // the page's own first-frame cover (the shpasm script in <head>)
    if (APP === 'home' || EMBED || !t || Date.now() - t > 6000 || !Element.prototype.animate) return off0();
    if (H.classList.contains('shpn-vt') && APP === 'home') return off0();   /* the Dashboard through a blend: the blend was the entrance. (The apps build their
       first screen after loading, so they keep the black-until-ready and one-piece rise: blending straight into a half-built Fast Recruit
       stuttered, Ethan Dec 13.) */
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return off0();
    var cov = document.createElement('div'); cov.className = 'shpn-asmc'; (document.body || H).appendChild(cov); off0();
    var go = function () { if (go.done) return; go.done = 1;
      /* the app's own entrance animations (Fast Pitch's tile fade-ups, Recruit's first layer fade) end now: nothing animates twice,
         and every piece is measured where it rests */
      try { document.getAnimations().forEach(function (a) { var ct = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
        if (ct && isFinite(ct.endTime) && a.playState === 'running') a.finish(); }); } catch (e) {}
      /* the whole app arrives as one piece, the same motion as a page change inside the apps: it rises a few pixels and grows
         from just under full size while it fades up out of the black (transform + opacity only, on the app's outer box, whose
         own fit uses `transform`, so this uses `translate` / `scale`); the iPad side bar does not move */
      cov.classList.add('out'); setTimeout(function () { cov.remove(); }, 220);
      var box = document.getElementById('stage') || document.body, mine = [], D = 420, EZ = 'cubic-bezier(.22,1,.36,1)';
      try { box.style.willChange = 'transform,opacity';
        mine.push(box.animate([{ opacity: 0, translate: '0 18px', scale: '.965' }, { opacity: 1, translate: '0 0', scale: '1' }], { duration: D, easing: EZ, fill: 'backwards' })); } catch (e) {}
      /* the iPad side bar stays put (it is the same bar in every app): only the phone corner buttons fade in */
      [].forEach.call(document.querySelectorAll('.shpn-corner'), function (x) { try { x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 80, easing: 'ease-out', fill: 'backwards' }); } catch (e) {} });
      /* the apps place things from measured boxes (on timers, too): while it moves, every box reads where it lands, so nothing is
         placed from a mid-flight spot and nothing jumps once it stops */
      if (!mine.length) return;
      var EP = Element.prototype, RP = window.Range && Range.prototype, keep = [], wrap = function (o, k) {
        var f = o && o[k]; if (!f) return; keep.push([o, k, f]);
        o[k] = function () { var ts = mine.map(function (a) { var c = a.currentTime; try { if (a.playState === 'running') a.currentTime = D - .5; } catch (e) {} return c; });
          try { return f.apply(this, arguments); } finally { mine.forEach(function (a, i) { try { if (a.playState === 'running') a.currentTime = ts[i]; } catch (e) {} }); } };
      };
      wrap(EP, 'getBoundingClientRect'); wrap(EP, 'getClientRects'); wrap(RP, 'getBoundingClientRect'); wrap(RP, 'getClientRects');
      setTimeout(function () { keep.forEach(function (x) { x[0][x[1]] = x[2]; }); box.style.willChange = ''; }, D + 60);
    };
    /* Fast Recruit builds its first screen after the page has loaded (it fetches its content, then lays out): assemble once it
       says it is ready (<html data-fr-boot="ready">), with its own loading screen dropped at once, so nothing settles under the
       fly-in and its fade does not run over it. The black cover stays until then. */
    /* Fast Pitch hides its stage while its layout settles (<html class="booting">, then "booted"): the same wait */
    var appReady = function (cb) {
      if (APP !== 'recruit' && APP !== 'pitch') { cb(); return; }
      var t0 = Date.now();
      (function chk() {
        if (go.done) return;
        var ok = APP === 'recruit' ? H.getAttribute('data-fr-boot') === 'ready' : H.classList.contains('booted') && !H.classList.contains('booting');
        if (ok || Date.now() - t0 > 6000) {
          var l = document.getElementById('loading'); if (l) { l.style.transition = 'none'; l.classList.add('done'); }
          cb(); return; }
        setTimeout(chk, 25);
      })();
    };
    var ready = function () { appReady(function () { requestAnimationFrame(function () { requestAnimationFrame(go); }); setTimeout(go, 400); }); };   // (the timer: the cover never waits on paused frames)
    /* (the apps say when their first screen is ready, so they don't wait for every picture of every page to load) */
    if (document.readyState === 'complete' || ((APP === 'pitch' || APP === 'recruit') && document.readyState !== 'loading')) ready();
    else if (APP === 'pitch' || APP === 'recruit') addEventListener('DOMContentLoaded', ready);
    else { addEventListener('load', ready); setTimeout(ready, 1400); }
  })();

  /* Pinch in on Fast Pitch's or Fast Recruit's home screen: the app shrinks into a card under your fingers with the real Dashboard
     behind it (index.html?peek, loaded quietly while you're on the home screen); letting go once it is small enough (or after a quick
     pinch) opens the Dashboard, otherwise it springs back. The app's own outer box (#stage) moves with `scale` + `translate`,
     so its own fit (`transform`) is untouched. */
  (function pinchHome() {
    if ((APP !== 'pitch' && APP !== 'recruit') || EMBED || NODASH) return;
    var box = function () { return document.getElementById('stage'); };   /* both apps: the whole screen box (Recruit's #viewport inside it paints its black) */
    var atHome = function () {
      if (leaving || H.classList.contains('shpn-open') || H.classList.contains('shpn-embon')) return false;
      if (APP === 'pitch') { var h = document.getElementById('p-home'), b = document.body;
        return !!(h && h.classList.contains('on') && !h.classList.contains('d3') && !b.classList.contains('menu') && !b.classList.contains('ly-on') && !document.querySelector('.modal.on')); }
      var F = window.FR, st = F && F.snapshot ? F.snapshot() : null;
      return !!(st && st.boot === 'ready' && st.nav === 'idle' && st.ui === 'none' && st.page === 'Home' && !(st.zoom > 1.001));
    };
    var g = null, ptr = {}, dim = null, pf = null, since = 0;
    /* the Dashboard behind: made after a moment on the home screen, dropped as soon as you leave it (it costs memory) */
    var peekMake = function () {
      pf = document.createElement('iframe'); pf.className = 'shpn-peek'; pf.setAttribute('aria-hidden', 'true'); pf.setAttribute('tabindex', '-1'); pf.setAttribute('title', 'Dashboard');
      pf.addEventListener('load', function () { if (!pf) return; pf.classList.add('ok');
        if (g && dim && !g.live) { g.live = true; dim.className = 'shpn-pdim'; dim.innerHTML = ''; dim.style.scale = ''; put(g.c, false); } });   /* landed mid-pinch: the real Dashboard takes over from the sign */
      pf.src = ROOT + 'index.html?pick&peek' + (/[?&]art\b/.test(location.search) ? '&art' : ''); document.body.insertBefore(pf, document.body.firstChild);
    };
    var peekDrop = function () { if (pf) { pf.src = 'about:blank'; pf.remove(); pf = null; } };
    /* Escape on a keyboard, on the home screen (desktop): the same shrink into the Dashboard as a quick pinch, no fingers.
       The app shrinks toward the lower middle of the screen; the Dashboard (or its sign, when not loaded yet) comes forward. */
    window.__shpEscHome = function () {
      if (g || !atHome()) return false; var el = box(); if (!el) return false;
      var cs = getComputedStyle(el), o = cs.transformOrigin.split(' '), pr = el.parentElement.getBoundingClientRect(), live = !!(pf && pf.classList.contains('ok'));
      g = { el: el, t0: Date.now(), c: 1, P: [innerWidth / 2, innerHeight * .74], live: live, key: true,
        O: [pr.left + el.offsetLeft + parseFloat(o[0] || 0), pr.top + el.offsetTop + parseFloat(o[1] || 0)], ids: [] };
      if (!dim) { dim = document.createElement('div'); dim.setAttribute('aria-hidden', 'true');
        if (live) dim.className = 'shpn-pdim'; else { dim.className = 'shpn-pdash'; dim.innerHTML = RI.house + '<span>Dashboard</span>'; }
        if (pf) pf.after(dim); else document.body.insertBefore(dim, document.body.firstChild); }
      el.style.zIndex = '1'; noBoot(el); H.classList.add('shpn-pinch'); put(1, false);
      var gg = g; void el.offsetWidth;
      requestAnimationFrame(function () { put(.72, true);
        setTimeout(function () { put(.5, true, 1); gg.el.style.opacity = '0'; leaving = true; H.classList.add('shpn-going'); lightHome();
          try { sessionStorage.setItem('shp_arrive', (gg.live ? 'pinch:' : 'leave:') + Date.now()); } catch (x) {}
          noteHere(); goHome(gg.el); g = null; }, 200); });
      return true;
    };
    /* no touch screen (a Mac's Safari, Firefox): no pinch, no Dashboard frame behind, but Escape / Delete above still shrinks the app
       with put() below (Dec 18 2026: an early return here left put undefined, so on a Mac the key did nothing on the home screen) */
    var touch = !!window.TouchEvent;
    if (touch) setInterval(function () {
      if (g) return; if (document.hidden) { since = 0; peekDrop(); return; }
      if (atHome()) { since = since || Date.now(); if (!pf && Date.now() - since > 250 && document.readyState === 'complete') peekMake(); }   /* (after the app's own load: a frame made before it holds the app's load back) */   /* (Dec 13: was 1.5 s, so a quick pinch found only the green sign) */
      else if (!leaving) { since = 0; peekDrop(); }   /* gone the moment you leave home: the app's other pages get all the memory */   /* (not while leaving for the Dashboard: it is what shows behind the shrinking app until the real one takes over. Dec 17: it was dropped here a moment after letting go, so the screen blinked black) */
    }, 300);
    if (touch) addEventListener('pointerdown', function (e) { if (e.pointerType === 'touch') ptr[e.pointerId] = e.target; }, true);
    var forget = function (e) { if (g && g.ids.indexOf(e.pointerId) >= 0) { e.stopImmediatePropagation(); if (e.type !== 'pointermove') g.ids.splice(g.ids.indexOf(e.pointerId), 1); } if (e.type !== 'pointermove') delete ptr[e.pointerId]; };
    if (touch) ['pointermove', 'pointerup', 'pointercancel'].forEach(function (t) { addEventListener(t, forget, true); });
    var mid = function (t) { return [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2]; };
    var gap = function (t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1; };
    /* iPads: the side bar is the same bar in every app, so it stays exactly where it is, solid, all through the pinch (Ethan, Dec 17 2026:
       "two master nav bars and it makes it blink": it used to fade away over the Dashboard copy's own bar). Phones: the corner goes, the Dashboard has none. */
    var chrome = function () { return H.classList.contains('shpn-hasrail') ? [] : [].slice.call(document.querySelectorAll('.shpn-rail, .shpn-rtg, .shpn-corner')); };
    /* Fast Pitch's start-up fade (bootIn, kept at its end forever) outranks an opacity set here, so its card never dimmed under the
       fingers and sat on the Dashboard at full strength after letting go, then vanished at once (Dec 17 2026). Long finished: let it go. */
    function noBoot(el) { try { if (getComputedStyle(el).animationName === 'bootIn') el.style.animation = 'none'; } catch (x) {} }
    /* off to the Dashboard once the card has faded out all the way (its opacity transition has ended), not on a fixed 240 ms timer: a
       browser stops painting the old page the moment the move starts, so on a busy iPad a fade that began a few frames late was caught
       just short of gone and the last trace of the card vanished at once (Dec 18 2026). 420 ms at the latest. */
    function goHome(el) { var done = false, f = function (e) { if (done || (e && (e.target !== el || e.propertyName !== 'opacity'))) return; done = true; location.href = PICK; };
      try { el.addEventListener('transitionend', f); } catch (x) {} setTimeout(f, 420); }
    function lightHome() { try { var r = document.querySelector('.shpn-rail'), hm = r && r.querySelector('.shpn-rhome'); if (!hm) return;   /* on the way to the Dashboard: its button lights now, as after a tap on it */
      [].forEach.call(r.querySelectorAll('.shpn-ron'), function (x) { x.classList.remove('shpn-ron'); }); hm.classList.add('shpn-ron'); H.classList.add('shpn-noback'); } catch (x) {} }
    var put = function (c, anim, v) {
      var el = g.el, ms = anim ? 240 : 0, ez = ms + 'ms cubic-bezier(.22,1,.36,1)';
      var k = g.k || (g.k = el.getBoundingClientRect().width / (el.offsetWidth || 1) / (g.c || 1));   /* the app's own fit scale: measured once, never mid-pinch */
      el.style.transition = anim ? 'scale ' + ez + ', translate ' + ez + ', opacity ' + ms + 'ms ease, clip-path ' + ms + 'ms ease' : 'none';
      el.style.scale = c === 1 ? '' : String(c);
      el.style.translate = c === 1 ? '' : ((g.P[0] - g.O[0]) * (1 - c)).toFixed(1) + 'px ' + ((g.P[1] - g.O[1]) * (1 - c)).toFixed(1) + 'px';
      var r = Math.min(1, (1 - c) * 5) * 34 / (k * Math.max(c, .2));
      el.style.clipPath = el.style.webkitClipPath = c >= 1 ? '' : 'inset(0 round ' + r.toFixed(1) + 'px)';
      el.style.opacity = c >= 1 ? '' : String(Math.min(1, .3 + c));
      if (v == null) v = Math.max(0, Math.min(1, (1 - c) / .42));   /* how far along: the Dashboard comes forward, the side bar goes */
      var tr = anim ? 'opacity ' + ms + 'ms ease, scale ' + ez : 'none';
      if (pf) { pf.style.transition = tr; pf.style.scale = String(.94 + .06 * v); }
      if (dim) { dim.style.transition = tr; dim.style.opacity = String(g.live ? .62 * (1 - v) : Math.min(1, v * 1.6)); if (!g.live) dim.style.scale = String(.86 + .14 * v); }
      chrome().forEach(function (x) { x.style.transition = tr; x.style.opacity = v ? String(1 - v) : ''; });
      g.c = c;
    };
    var clear = function () { var el = box(); if (el) { el.style.transition = el.style.scale = el.style.translate = el.style.clipPath = el.style.webkitClipPath = el.style.opacity = el.style.zIndex = ''; }
      if (dim) { dim.remove(); dim = null; } if (pf) { pf.style.transition = pf.style.scale = ''; }
      chrome().forEach(function (x) { x.style.transition = x.style.opacity = ''; }); H.classList.remove('shpn-pinch'); };
    if (!touch) return;   /* (the rest is the pinch itself) */
    addEventListener('touchstart', function (e) {
      if (g || e.touches.length !== 2 || !atHome()) return;
      var el = box(); if (!el) return;
      if (!pf) peekMake();   /* not made yet: start it now, it often lands before you let go */
      e.preventDefault(); e.stopImmediatePropagation();
      var cs = getComputedStyle(el), o = cs.transformOrigin.split(' '), pr = el.parentElement.getBoundingClientRect(), m0 = mid(e.touches), live = !!(pf && pf.classList.contains('ok'));
      /* shrinks toward the fingers, from low on the screen, so more of the Dashboard shows above it */
      g = { el: el, d0: gap(e.touches), t0: Date.now(), c: 1, P: [m0[0], Math.max(m0[1], innerHeight * .74)], live: live,
        O: [pr.left + el.offsetLeft + parseFloat(o[0] || 0), pr.top + el.offsetTop + parseFloat(o[1] || 0)], ids: [] };
      /* the first finger may have started a swipe: the app lets it go */
      Object.keys(ptr).forEach(function (id) { var t = ptr[id]; g.ids.push(+id);
        try { (t && t.isConnected ? t : document.body).dispatchEvent(new PointerEvent('pointercancel', { pointerId: +id, pointerType: 'touch', bubbles: true })); } catch (x) {} });
      if (!dim) { dim = document.createElement('div'); dim.setAttribute('aria-hidden', 'true');
        if (live) dim.className = 'shpn-pdim'; else { dim.className = 'shpn-pdash'; dim.innerHTML = RI.house + '<span>Dashboard</span>'; }   /* not loaded yet: the Dashboard sign */
        if (pf) pf.after(dim); else document.body.insertBefore(dim, document.body.firstChild); }
      el.style.zIndex = '1'; noBoot(el); H.classList.add('shpn-pinch'); put(1, false);
    }, { capture: true, passive: false });
    addEventListener('touchmove', function (e) {
      if (!g) return; e.preventDefault(); e.stopImmediatePropagation();
      if (e.touches.length < 2) return;
      var q = gap(e.touches) / g.d0, c = q < 1 ? Math.max(.42, 1 - (1 - q) * 1.15) : 1 + Math.min(.025, (q - 1) * .06);
      put(c, false);
    }, { capture: true, passive: false });
    var end = function (e) {
      if (!g || e.touches.length >= 2) return; e.stopImmediatePropagation();
      var gg = g, quick = Date.now() - gg.t0 < 300 && gg.c < .93;
      if (gg.c < .8 || quick) {   /* open the Dashboard: the app keeps shrinking away into it */
        put(Math.min(gg.c, .5), true, 1); gg.el.style.opacity = '0'; leaving = true; H.classList.add('shpn-going'); lightHome();
        try { sessionStorage.setItem('shp_arrive', (gg.live ? 'pinch:' : 'leave:') + Date.now()); } catch (x) {}   /* the Dashboard was showing behind: it is just there */
        goHome(gg.el);
        g = null; return; }
      put(1, true, 0); setTimeout(function () { if (!g) clear(); }, 260); g = null;
    };
    addEventListener('touchend', end, true); addEventListener('touchcancel', end, true);
    addEventListener('pageshow', function (e) { if (e.persisted) { g = null; leaving = false; H.classList.remove('shpn-going'); clear(); } });
  })();

  /* Pinch in on the Dashboard's Contacts, Calendar or Forum page: the page shrinks under your fingers with the Dashboard behind it;
     letting go once it is small enough (or after a quick pinch) closes it onto the Dashboard, otherwise it springs back */
  (function pagePinch() {
    if (APP !== 'home' || EMBED || /[?&]peek\b/.test(location.search) || !window.TouchEvent) return;
    var pg = function () { var k = homeNow(); if (k !== 'calls' && k !== 'cal' && k !== 'forum') return null;
      return document.querySelector(k === 'calls' ? '.mc.on' : k === 'forum' ? '.fm.on' : '.wov.on[data-k="cal"]'); };
    var g = null, mid = function (t) { return [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2]; },
      gap = function (t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1; };
    var put = function (c, anim) {
      var el = g.el, ms = anim ? 260 : 0, ez = ms + 'ms cubic-bezier(.22,1,.36,1)';
      el.style.transition = anim ? 'scale ' + ez + ', translate ' + ez + ', opacity ' + ms + 'ms ease, clip-path ' + ms + 'ms ease' : 'none';
      el.style.transformOrigin = g.P[0] + 'px ' + g.P[1] + 'px';
      el.style.scale = c === 1 ? '' : String(c);
      el.style.clipPath = el.style.webkitClipPath = c >= 1 ? '' : 'inset(0 round ' + (Math.min(1, (1 - c) * 5) * 34 / Math.max(c, .2)).toFixed(1) + 'px)';
      el.style.opacity = c >= 1 ? '' : String(Math.min(1, .3 + c));
      g.c = c;
    };
    var clear = function (el) { el.style.transition = el.style.scale = el.style.clipPath = el.style.webkitClipPath = el.style.opacity = el.style.transformOrigin = ''; };
    addEventListener('touchstart', function (e) {
      if (g || e.touches.length !== 2) return; var el = pg(); if (!el) return;
      e.preventDefault(); e.stopImmediatePropagation();
      var m = mid(e.touches); g = { el: el, d0: gap(e.touches), t0: Date.now(), c: 1, P: [m[0], Math.max(m[1], innerHeight * .6)] }; put(1, false);
    }, { capture: true, passive: false });
    addEventListener('touchmove', function (e) {
      if (!g) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.touches.length < 2) return;
      var q = gap(e.touches) / g.d0; put(q < 1 ? Math.max(.42, 1 - (1 - q) * 1.15) : 1 + Math.min(.025, (q - 1) * .06), false);
    }, { capture: true, passive: false });
    var end = function (e) {
      if (!g || e.touches.length >= 2) return; e.stopImmediatePropagation();
      var el = g.el;
      if (g.c < .8 || (Date.now() - g.t0 < 300 && g.c < .93)) {   /* close it: it keeps shrinking away into the Dashboard */
        put(Math.min(g.c, .5), true); el.style.opacity = '0'; g = null;
        setTimeout(function () { homePg(homeNow()); setTimeout(function () { clear(el); }, 450); }, 240);
        return; }
      put(1, true); g = null; setTimeout(function () { clear(el); }, 280);
    };
    addEventListener('touchend', end, true); addEventListener('touchcancel', end, true);
  })();

  /* Dashboard zoom: double-tap the page to zoom in 2x there (pinch works too), one finger then pans; double-tap again or tap
     Zoom out to go back. Only the page content zooms: the pinned header, the side bar and its buttons stay where they are. Every
     content box gets the same transform about the scroll box's top left corner (its origin is that corner in its own coordinates),
     so the page zooms as one while the header (position: fixed inside the hero) is left alone. */
  (function dashZoom() {
    if (APP !== 'home' || EMBED || /[?&]peek\b/.test(location.search)) return;
    var app = document.querySelector('main.app'); if (!app) return;
    var Z = { z: 1, x: 0, y: 0 }, els = [], maxS = 0, pill = null, tp = null, pan = null, pin = null;
    var TAPX = 'button, a, input, select, textarea, label, video, iframe, canvas, [role="button"], [onclick], [contenteditable="true"], .brand';
    var tappable = function (t) { return !!(t.closest && t.closest(TAPX)); };   /* (buttons keep fast repeat taps: next month, next, next...) */
    var zoomed = function () { return Z.z > 1.001; };
    var maxZ = 3;
    var targets = function () { var out = []; [].forEach.call(app.children, function (c) {
      if (c.tagName === 'SCRIPT') return;
      if (c.classList.contains('hero')) [].forEach.call(c.children, function (k) { if (k.tagName !== 'SCRIPT' && !k.classList.contains('brand')) out.push(k); });
      else out.push(c); }); return out; };
    var measure = function () {   /* content positions at normal size (taken once, before zooming) */
      var ar = app.getBoundingClientRect(), st = app.scrollTop; maxS = Math.max(0, app.scrollHeight - app.clientHeight);
      els = targets().map(function (el) { var r = el.getBoundingClientRect(); return { el: el, x: r.left - ar.left, y: r.top - ar.top + st }; });
    };
    var local = function (cx, cy) { var ar = app.getBoundingClientRect(); return [cx - ar.left, cy - ar.top]; };
    var clamp = function () { var w = app.clientWidth, h = app.clientHeight; Z.x = Math.min(0, Math.max(w - Z.z * w, Z.x)); Z.y = Math.min(0, Math.max(h - Z.z * h, Z.y)); };
    var zPill = function () {
      if (!pill) {
        pill = document.createElement('button'); pill.type = 'button'; pill.className = 'shpn-zout'; pill.setAttribute('aria-label', 'Zoom out');
        pill.innerHTML = '<svg viewBox="0 0 20 20" fill="none" stroke-width="2" stroke-linecap="round"><circle cx="8.5" cy="8.5" r="6"/><path d="M13 13l4.5 4.5M5.8 8.5h5.4"/></svg>Zoom out';
        ['pointerdown', 'touchstart'].forEach(function (ev) { pill.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); });
        pill.addEventListener('click', function (e) { e.stopPropagation(); zoomTo(1); });
        document.body.appendChild(pill);
      }
      pill.classList.toggle('on', zoomed()); H.classList.toggle('shpn-zoomed', zoomed());
    };
    var apply = function (anim) {
      var ez = ' .32s cubic-bezier(.2,.9,.1,1)', tr = anim ? 'translate' + ez + ', scale' + ez : 'none', st = app.scrollTop;   /* (translate + scale: .more's entrance animation holds its transform) */
      if (!zoomed()) {
        Z = { z: 1, x: 0, y: 0 };
        els.forEach(function (o) { o.el.style.transition = anim ? tr : ''; o.el.style.translate = o.el.style.scale = ''; });
        var done = els; setTimeout(function () { if (!zoomed()) done.forEach(function (o) { o.el.style.transition = o.el.style.transformOrigin = ''; }); }, anim ? 360 : 0);
        zPill(); return;
      }
      clamp();
      els.forEach(function (o) { var s = o.el.style; s.transition = tr; s.transformOrigin = (-o.x).toFixed(1) + 'px ' + (-(o.y - st)).toFixed(1) + 'px';
        s.translate = Z.x.toFixed(1) + 'px ' + Z.y.toFixed(1) + 'px'; s.scale = Z.z.toFixed(4); });
      zPill();
    };
    var zoomTo = function (z, m) {
      z = Math.max(1, Math.min(maxZ, z)); m = m || [app.clientWidth / 2, app.clientHeight / 2];
      if (!zoomed() && z > 1.001) measure();
      var px = (m[0] - Z.x) / Z.z, py = (m[1] - Z.y) / Z.z;
      Z = z <= 1.001 ? { z: 1, x: 0, y: 0 } : { z: z, x: m[0] - z * px, y: m[1] - z * py };
      apply(true);
    };
    var blocked = function (t) { return !t || !app.contains(t) || document.body.classList.contains('wedit') || H.classList.contains('shpn-open') || H.classList.contains('shpn-embon'); };
    var dbl = function (cx, cy, t) { if (blocked(t) || (!zoomed() && tappable(t))) return false; if (zoomed()) zoomTo(1); else zoomTo(2, local(cx, cy)); return true; };
    /* double-tap */
    addEventListener('touchstart', function (e) { if (e.touches.length !== 1) { tp = null; return; } var t = e.touches[0];
      tp = tp && tp.t ? Object.assign(tp, { sx: t.clientX, sy: t.clientY, mv: false }) : { sx: t.clientX, sy: t.clientY, mv: false }; }, { capture: true, passive: true });
    addEventListener('touchmove', function (e) { var t = e.touches[0]; if (tp && (!t || e.touches.length > 1 || Math.hypot(t.clientX - tp.sx, t.clientY - tp.sy) > 12)) tp.mv = true; }, { capture: true, passive: true });
    addEventListener('touchend', function (e) { if (!tp || tp.mv || e.touches.length) { tp = null; return; } var now = performance.now(), x = tp.sx, y = tp.sy;
      if (tp.t && now - tp.t < 320 && Math.hypot(x - tp.x, y - tp.y) < 40) { tp = null; if (dbl(x, y, e.target)) e.preventDefault(); return; }
      tp = { t: now, x: x, y: y }; }, { capture: true, passive: false });
    addEventListener('dblclick', function (e) { if (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) return; if (dbl(e.clientX, e.clientY, e.target)) e.preventDefault(); }, true);
    /* zoomed in: one finger pans (what the view can't take scrolls the page), two fingers pinch */
    var mid = function (t) { return local((t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2); };
    var gap = function (t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1; };
    addEventListener('touchstart', function (e) {
      if (blocked(e.target)) return;
      if (e.touches.length === 2) { if (!zoomed()) measure(); var m = mid(e.touches); pin = { d: gap(e.touches), m: m, z: Z.z, x: Z.x, y: Z.y }; pan = null; e.preventDefault(); }
      else if (e.touches.length === 1 && zoomed()) pan = { x: e.touches[0].clientX, y: e.touches[0].clientY, mv: false };
    }, { capture: true, passive: false });
    addEventListener('touchmove', function (e) {
      if (pin && e.touches.length >= 2) { e.preventDefault(); e.stopPropagation();
        var m = mid(e.touches), z = Math.max(1, Math.min(maxZ, pin.z * gap(e.touches) / pin.d)), px = (pin.m[0] - pin.x) / pin.z, py = (pin.m[1] - pin.y) / pin.z;
        Z = { z: z, x: m[0] - z * px, y: m[1] - z * py }; if (z > 1.001) apply(false); return; }
      if (pan && e.touches.length === 1 && zoomed()) { e.preventDefault(); e.stopPropagation();
        var t = e.touches[0], dx = t.clientX - pan.x, dy = t.clientY - pan.y; if (Math.abs(dx) + Math.abs(dy) > 4) pan.mv = true; pan.x = t.clientX; pan.y = t.clientY;
        var y0 = Z.y; Z.x += dx; Z.y += dy; clamp(); var rest = dy - (Z.y - y0);
        if (rest) app.scrollTop = Math.max(0, Math.min(maxS, app.scrollTop - rest / Z.z));
        apply(false); }
    }, { capture: true, passive: false });
    var end = function (e) {
      if (pin && e.touches.length < 2) { pin = null; if (Z.z < 1.08) zoomTo(1); else if (e.touches.length === 1) pan = { x: e.touches[0].clientX, y: e.touches[0].clientY, mv: true }; }
      if (!e.touches.length) { if (pan && pan.mv) { var stop = function (c) { c.stopPropagation(); c.preventDefault(); removeEventListener('click', stop, true); }; addEventListener('click', stop, true); setTimeout(function () { removeEventListener('click', stop, true); }, 400); } pan = null; }
    };
    addEventListener('touchend', end, true); addEventListener('touchcancel', end, true);
    /* trackpad pinch / ctrl + wheel */
    addEventListener('wheel', function (e) { if (!e.ctrlKey || blocked(e.target)) return; e.preventDefault(); if (!zoomed()) measure();
      var m = local(e.clientX, e.clientY), z = Math.max(1, Math.min(maxZ, Z.z * Math.exp(-e.deltaY * .01))), px = (m[0] - Z.x) / Z.z, py = (m[1] - Z.y) / Z.z;
      Z = z <= 1.001 ? { z: 1, x: 0, y: 0 } : { z: z, x: m[0] - z * px, y: m[1] - z * py }; apply(false); }, { passive: false, capture: true });
    /* anything that takes over the screen, a resize or a turn of the iPad: back to normal size */
    addEventListener('resize', function () { if (zoomed()) zoomTo(1); });
    new MutationObserver(function () { if (zoomed() && (document.body.classList.contains('wedit') || H.classList.contains('shpn-open') || H.classList.contains('shpn-embon'))) zoomTo(1); })
      .observe(H, { attributes: true, attributeFilter: ['class'] });
    window.SHPZoom = { out: function () { if (zoomed()) zoomTo(1); }, get z() { return Z.z; } };
  })();

  /* View as a person: a thin green banner across the top edge of every app, "Revert to admin view" (Ethan 2026-12-15). A tap drops the view
     and goes back to the Dashboard, where Admin > People opens again on that person (shp_vuback). Top window only. */
  (function () {
    if (window.top !== window || /[?&](embed|peek)\b/.test(location.search)) return;
    var who = viewU(), pv = !who && viewP(); if (pv) who = pv; if (!who) return;
    H.classList.add('shpn-viewing'); if (IPH) H.classList.add('shpn-vuph');   /* (iPhones and the Duo: text under the status band, where taps reach the page) */
    function make() {
      if (document.querySelector('.shpn-vu')) return;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'shpn-vu'; b.setAttribute('data-topmid', '');   /* (data-topmid: other top-middle pieces, e.g. the Edit mode pill, sit under it) */
      b.setAttribute('aria-label', 'Viewing as ' + who + '. Revert to admin view');
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 010 11H11"/></svg><span><i></i> · Revert to admin view</span>';
      b.querySelector('i').textContent = 'Viewing as ' + who;
      press(b);
      b.addEventListener('click', function () {
        var id = null; try { id = pv ? null : (JSON.parse(localStorage.getItem('shpd_viewuser') || 'null') || {}).p.id; } catch (e) {}
        try { if (pv) { localStorage.removeItem('shpd_viewas'); localStorage.removeItem('shpd_viewdiv'); } else localStorage.removeItem('shpd_viewuser'); if (id) sessionStorage.setItem('shp_vuback', id); } catch (e) {}
        b.classList.add('going'); var to = ROOT + 'index.html?pick' + (/[?&]art\b/.test(location.search) ? '&art' : '');
        if (APP === 'home') location.replace(to); else leave(to, b);
      });
      document.body.appendChild(b); requestAnimationFrame(function () { requestAnimationFrame(function () { b.classList.add('on'); }); });
    }
    if (document.body) make(); else document.addEventListener('DOMContentLoaded', make);
  })();

  window.SHPNav = { keepPill: function () { try { if (pill) pillCache(); } catch (e) {} },   /* (the Dashboard's app tiles, on a tap: the minimized Door counter's note for the next page, as leave() does) */
    fresh: SHPFresh, comment: function () { cmLoad(function () { SHPEdit.set(true); }); }, app: APP, root: ROOT, selector: selector, viewing: viewU, close: close, toast: toast, sheet: sheet, me: railMe, social: social, feedback: feedback,
    /* the signed-in person's division key ('evolution', 'puma', ...; the owner's division preview counts), for division-only features in any app */
    div: function () { try { return (JSON.parse(localStorage.getItem('shp_gate') || 'null') || {}).div || ''; } catch (e) { return ''; } },
    railW: function () { return H.classList.contains('shpn-railon') ? RW : 0; }, doorsMin: doorsMin,
    /* what the desktop side bar (connect/desk/desk.js) works with: this bar's own actions, so both always do the same */
    desk: { home: ROOT, app: APP, nodash: NODASH, ic: RI, sec: SEC_IC, info: rInfo, order: function () { return appOrder().map(function (a) { return a.k; }); }, off: toolOff, can: function (k) { return !gOff(k); }, gate: railGate,
      go: function (k) { dcMark(k); close(); if (k === 'home') { railDash(); return; } var a = rInfo(k); if (a && a.ext) { open(a.url, '_blank', 'noopener'); return; } railGo(k, null); },
      link: embGo, emb: embOpen, embClose: embClose, embKey: function () { return embOn() ? embK : ''; }, back: railBack, canBack: canBack, settings: railGear, menu: railMenu, menuOn: menuOn, close: close, toggle: deskToggle, min: deskMin,
      homeNow: homeNow, homePg: homePg, cur: curKey, feedback: feedback, fb: fbSync, social: social, press: press, live: function () { return !leaving; } }, doorsHold: doorsHold, doorsDock: doorsDock, doorsGrow: doorsGrow, doors: function () { doorsGo(); }, backSync: function () { backSync(); }, reorder: function () { railReorder(); }, ann: function () { annBadge(); }, dlMsg: function (d) { if (dlMsg) dlMsg(d); },
    tools: toolsOpen,
    open: function () { if (!menuOn()) railTmpOn(); if (APP === 'home') shpOpen(); else if (APP === 'recruit') frMenu(); else if (typeof window.openMenu === 'function') window.openMenu(); } };
  /* Feedback on any spot (nav/editmode.js, Dec 15 2026): managers and up, plus reps an owner switches Feedback on for (FEATS 'comments'),
     signed in to the real server (not the artifact, ?art or the Pulse backend: comments have nowhere to go there). cm: may comment; adm: an admin or
     owner (as seen now: viewing as a rep hides the admin parts); ai: may send to Claude (Edit mode switch; shp_gate.ed keeps it while
     viewing as someone else). Admins load it (and nav/comments.js: badges, Notifications > Feedback) at start; everyone else on a tap. */
  function cmOk() {
    var g = null, c = null; try { g = JSON.parse(localStorage.getItem('shp_gate') || 'null'); c = JSON.parse(localStorage.getItem('shpd_cfg') || 'null'); } catch (e) {}
    if (!g || !g.u || g.off || !c || !c.url || window.SHPBackend) return null;
    if (/[?&]art\b/.test(location.search) || /(^|\.)claudeusercontent\.com$/.test(location.hostname)) return null;
    var adm = g.role === 'admin' || g.role === 'owner';
    /* (cm: admins follow the Page comments switch too, Dec 17 2026; gen: the General button on its bar goes with General feedback) */
    return { cm: (adm && !(g.apps && g.apps.comments === false)) || !!g.ed || !!(g.apps && g.apps.comments === true), gen: !(g.apps && g.apps.fb === false), adm: adm, ai: !!g.ed || (adm && !(g.apps && g.apps.editmode === false)) };
  }
  window.__shpeOk = cmOk;
  function cmVer() { return ((S && S.src.match(/\?v=\w+/)) || [''])[0]; }
  var cmQ = [];
  function cmLoad(f) {
    if (window.SHPEdit) { if (f) f(); return; } if (f) cmQ.push(f); if (cmLoad.on) return; cmLoad.on = 1;
    var e = document.createElement('script'); e.src = ROOT + 'nav/editmode.js' + cmVer(); e.async = true;
    e.onload = function () { var q = cmQ; cmQ = []; q.forEach(function (fn) { try { fn(); } catch (x) {} }); };
    e.onerror = function () { cmLoad.on = 0; }; document.head.appendChild(e);
  }
  function cmGo() { var o = cmOk(); if (!o || !o.cm) return; cmLoad(function () { SHPEdit.set(!SHPEdit.on()); }); }
  /* (the button's own hidden attribute, so the first-frame copy of the bar in the next app has the same buttons: railcheck) */
  function cmBar() { var o = cmOk(), off = !(o && o.cm), b = rail && rail.querySelector('.shpn-rcm'); if (b && b.hidden !== off) { b.hidden = off; railCache(); } fbSync(); }
  /* General feedback (FEATS 'fb', Dec 17 2026): its own switch. Off: the form does not open and the comment bar loses General
     (html.shp-nofbg); off and no Page comments either: every Feedback link is gone (html.shp-nofb, shpnav.css). 0 = no Feedback at all */
  function fbSync() { var g = null; try { g = JSON.parse(localStorage.getItem('shp_gate') || 'null'); } catch (e) {}
    var form = !(g && g.apps && g.apps.fb === false), o = cmOk(), cm = !!(o && o.cm);
    try { H.classList.toggle('shp-nofbg', !form); H.classList.toggle('shp-nofb', !form && !cm); } catch (e) {}
    return form ? 2 : cm ? 1 : 0; }
  cmBar(); addEventListener('storage', function (e) { if (e.key === 'shp_gate') cmBar(); }); setInterval(cmBar, 6000);
  /* admins: the comment code and the badges / Notifications > Feedback load at start (the Dashboard's Notifications frame too) */
  if (!/[?&]peek\b/.test(location.search) && (window.top === window || /[?&]embed=ann\b/.test(location.search))) (function () {
    var done = 0;
    function load() { var o = cmOk(); if (done || !o || !o.adm) return; done = 1;
      var e = document.createElement('script'); e.src = ROOT + 'nav/comments.js' + cmVer(); e.async = true; document.head.appendChild(e);
      if (window.top === window && !EMBED) cmLoad(); }
    setTimeout(load, 1500); setInterval(load, 6000);
  })();
})();

/* Desktop hover (Ethan, Dec 16 2026: "on desktop, hover animations wherever possible: some enlarge, others add a drop shadow and raise
   slightly, others show screen previews; subtle but refined"). Mouse only: (hover: hover) and (pointer: fine) and a mouse pointer, so
   iPads, iPhones and the Duo never see it. What can be clicked gets one of three looks, picked from its shape:
   - lift: big tiles and cards (an app tile, a product tile, a card): rise 4px with a deeper soft shadow and catch a little more light; nothing grows over its neighbours
   - shade: rows and items of lists, menus, pill menus and FAQ blades (anything with a name in a list or a group): only a lighter grey
     fill, nothing moves or grows (Ethan 2026-12-17). A coloured or white (selected) one stays as it is.
   - row: (no longer picked on its own; data-hover="row" still slides a row 3px right)
   - grow: everything smaller (icon buttons, pills, tabs, the side bar's buttons, arrows, X): grows by the same few pixels on anything
     (a small icon up to 8%, a wider pill less)
   Screen previews are their own pieces (Fast Recruit's page and section menus). 180-220 ms in, a little faster out. It uses the separate
   `scale` / `translate` properties and adds to the element's own shadow with the Web Animations API, so it never touches an element's
   transform, transition or layout. An element already scaled or moved by its own code keeps that and the hover adds to it. Skipped: text fields, whole-page tap areas, reduced
   motion. data-nohover on an element (or a parent) leaves it out; data-hover="lift|row|grow|dot|tile" (or CSS --shp-hover) picks the look; title = only the row's name grows (Fast Recruit's dotted menus); dot = grow around the row's own dot; tile = the whole tile grows a little as one piece and its .lg turns lighter. */
(function () {
  try {
    if (window.__shpHover) return; window.__shpHover = 1;
    var mq = matchMedia('(hover: hover) and (pointer: fine)'), rm = matchMedia('(prefers-reduced-motion: reduce)');
    var SEL = 'button, a[href], [role="button"], [role="tab"], [role="menuitem"], [role="menuitemradio"], [role="option"], [role="switch"], [data-go], [onclick], [tabindex="0"], .board .hot, summary, select, label[for], input[type="checkbox"], input[type="radio"], input[type="button"], input[type="submit"]';
    var on = [];   // what is hovered now, innermost first
    var IN = 'cubic-bezier(.2,.8,.2,1)';
    function stacked(el, r) { var p = el.previousElementSibling, n = el.nextElementSibling;
      return [p, n].some(function (x) { if (!x || x.tagName !== el.tagName) return false; var q = x.getBoundingClientRect(); return Math.abs(q.left - r.left) < 2 && Math.abs(q.width - r.width) < 40 && Math.abs(q.top - r.top) >= r.height * 0.8; }); }
    function paint(x) { var c = getComputedStyle(x), m = (c.backgroundColor || '').match(/[\d.]+/g);
      return /^(IMG|VIDEO|CANVAS|PICTURE|svg)$/i.test(x.tagName) || (c.backgroundImage && c.backgroundImage !== 'none') || (m && (m.length < 4 || +m[3] > 0)) || parseFloat(c.borderTopWidth) > 0 || c.boxShadow !== 'none'; }
    function surface(el, r) {   // (it draws a card or a picture of its own, or a child does across most of it)
      if (paint(el)) return true;
      var q = el.querySelectorAll('*'); for (var i = 0; i < q.length && i < 40; i++) { var b = q[i].getBoundingClientRect(); if (b.width * b.height >= r.width * r.height * 0.6 && paint(q[i])) return true; }
      return false; }
    // shade: rows and items of lists, menus, pills and FAQ blades only turn a lighter grey: nothing moves or grows, the names stay put
    // (Ethan 2026-12-17: "I dont want the names to adjust, I just want the tiles to change to a lighter gray when I hover, with no other changes")
    function rgba(c) { var m = (c || '').match(/[\d.]+/g); return m ? [+m[0], +m[1], +m[2], m.length > 3 ? +m[3] : 1] : [0, 0, 0, 0]; }
    function cls(x) { return x.tagName + '.' + ((typeof x.className === 'string' ? x.className : '').trim().split(/\s+/)[0] || ''); }
    function sib(x) { var p = x.parentElement; return !!p && [].some.call(p.children, function (y) { return y !== x && y.tagName === x.tagName && y.getBoundingClientRect().width > 0; }); }   // (one of a group: a list, a menu, a pill of tabs)
    function media(x) { return /^(IMG|VIDEO|CANVAS|PICTURE)$/.test(x.tagName) || getComputedStyle(x).backgroundImage.indexOf('url(') >= 0; }
    function tileOf(el, r) {   // what turns grey: the row itself, or the card it is the tap area of (an FAQ blade, an Admin person)
      if (rgba(getComputedStyle(el).backgroundColor)[3] > 0.02) return el;
      for (var x = el.parentElement, n = 0; x && n < 2; x = x.parentElement, n++) { var q = x.getBoundingClientRect(); if (Math.abs(q.width - r.width) > 30 || [].filter.call(x.querySelectorAll('*'), function (y) { return cls(y) === cls(el); }).length > 1) break; if (rgba(getComputedStyle(x).backgroundColor)[3] > 0.02) return x; }
      return el; }
    function shadeable(el, r) {
      if (Math.min(r.width, r.height) >= 110 || r.width < 40) return false;
      if ((el.textContent || '').replace(/\s+/g, '').length < 2) return false;   // (an icon on its own still grows)
      var a = r.width * r.height, q = el.querySelectorAll('img,video,canvas,picture');
      for (var i = 0; i < q.length; i++) { var b = q[i].getBoundingClientRect(); if (b.width * b.height >= a * 0.4) return false; }   // (a photo button, a story circle: it keeps its own look)
      var t = tileOf(el, r);
      if (rgba(getComputedStyle(t).backgroundColor)[3] <= 0.02) {   // (words over a photo (Fast Recruit's header titles) get no grey box behind them)
        var u = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        for (var j = 0; j < u.length && j < 14; j++) if (!el.contains(u[j]) && media(u[j])) return false;
        for (var x = t.parentElement, n = 0; x; x = x.parentElement, n++) { if (n > 7 || x === document.body) return false; if (media(x)) return false; if (rgba(getComputedStyle(x).backgroundColor)[3] > 0.5) { var z = x.getBoundingClientRect(); if (z.width * z.height > innerWidth * innerHeight * 0.6) return false; break; } } }   // (a whole screen behind it is a page, not a panel: often a photo)   // (and it sits on a panel, a menu or a pill)
      var row = r.width >= 200 && r.width >= 4 * r.height && r.height <= 96;
      return row || sib(el) || (t !== el && sib(t)); }
    function mix(b, to, k) { return 'rgb(' + [0, 1, 2].map(function (i) { return Math.round(b[i] + (to - b[i]) * k); }).join(',') + ')'; }
    function outlined(t) {   // (it, or a piece across most of it, draws only an outline)
      var r = t.getBoundingClientRect(), q = [t].concat([].slice.call(t.querySelectorAll('*'), 0, 30));
      return q.some(function (x) { var c = getComputedStyle(x), b = x.getBoundingClientRect(); return b.width * b.height >= r.width * r.height * 0.6 && (parseFloat(c.borderTopWidth) > 0 || /inset|0px 0px 0px [1-9]/.test(c.boxShadow)); }); }
    function painted(t) { return rgba(getComputedStyle(t).backgroundColor)[3] > 0.02; }
    function shadeOf(t) {   // the tile's hover colour: a lighter grey; a coloured tile a lighter shade of its colour, a white one a touch darker
      var b = rgba(getComputedStyle(t).backgroundColor), hi = Math.max(b[0], b[1], b[2]), lo = Math.min(b[0], b[1], b[2]);
      if (b[3] > 0.5 && hi - lo > 24) return mix(b, 255, 0.14);
      if (b[3] > 0.1 && hi - lo > 24) return 'rgba(' + b[0] + ',' + b[1] + ',' + b[2] + ',' + Math.min(1, b[3] + 0.1).toFixed(3) + ')';
      if (b[3] > 0.5 && (b[0] + b[1] + b[2]) / 3 > 150) return mix(b, 0, 0.08);
      if (b[3] >= 0.9) { var m = function (v) { return Math.round(v + (255 - v) * 0.1); }; return 'rgb(' + m(b[0]) + ',' + m(b[1]) + ',' + m(b[2]) + ')'; }
      if (b[3] > 0.02 && hi > 127) return 'rgba(255,255,255,' + Math.min(0.24, b[3] + 0.07).toFixed(3) + ')';
      return 'rgba(255,255,255,.08)'; }
    var st = document.createElement('style'); st.id = 'shpShade';
    // (a class, not an animation: some pills set their grey with !important, which an animation cannot change; :not(#_) outranks their id rules)
    st.textContent = 'html .shp-sht:not(#_):not(#_){transition:background-color .2s ease,color .2s ease!important}html .shp-sh:not(#_):not(#_){background-color:var(--shp-shc,rgba(255,255,255,.08))!important}html .shp-tn:not(#_):not(#_){color:var(--shp-tc)!important}';
    function tintOf(el) {   // words with no tile behind them: dim text turns white, white text takes a light mint (the header titles' tint)
      var c = rgba(getComputedStyle(el).color), a = c[3], l = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255 * a;
      return l < 0.8 ? '#ffffff' : mix([5, 229, 175], 255, 0.55); }
    (document.head || document.documentElement).appendChild(st);
    function shadeOn(el, tint) { var t = el.__shps; if (t) { clearTimeout(t.__to); t.classList.add('shp-sht', t.__cls); return; }
      t = tint ? el : tileOf(el, el.getBoundingClientRect()); el.__shps = t; t.__to = 0; t.__cls = tint ? 'shp-tn' : 'shp-sh';
      if (tint) t.style.setProperty('--shp-tc', tintOf(t)); else { var c = shadeOf(t); if (!c) return; t.style.setProperty('--shp-shc', c); }
      t.classList.add('shp-sht'); void t.offsetWidth; t.classList.add(t.__cls); }
    function shadeOff(el) { var t = el.__shps; if (!t) return; t.classList.remove('shp-sh', 'shp-tn'); clearTimeout(t.__to);
      t.__to = setTimeout(function () { if (!t.classList.contains('shp-sh') && !t.classList.contains('shp-tn')) { t.classList.remove('shp-sht'); t.style.removeProperty('--shp-shc'); t.style.removeProperty('--shp-tc'); if (el.__shps === t) el.__shps = null; } }, 260); }
    function dotW(x) { var w = 0; x.querySelectorAll('*').forEach(function (y) { var q = y.getBoundingClientRect(); if (q.width >= 5 && q.width <= 34 && Math.abs(q.width - q.height) <= 3 && (!w || q.width < w)) w = q.width; }); return w; }   // (the dot itself: the smallest round piece, not the tap ring around it)
    function here(el) {   // (on a dotted menu the page or section you are on has the big dot)
      for (var n = 0; n < 4 && el.parentElement && getComputedStyle(el.parentElement).getPropertyValue('--shp-hover').trim() === 'title'; n++) el = el.parentElement;   // (the row that asks for it, not a piece inside it)
      var w = dotW(el), p = el.parentElement; if (!w || !p) return false;
      var o = [].filter.call(p.children, function (y) { return y !== el && y.tagName === el.tagName && y.getBoundingClientRect().width > 0; }).map(dotW).filter(Boolean);
      return o.length > 0 && w > Math.min.apply(null, o) * 1.25; }
    function kind(el, r) {
      var k = el.getAttribute('data-hover') || getComputedStyle(el).getPropertyValue('--shp-hover').trim();
      if (k === 'title' && here(el)) return 'none';   // (the section you are already on: no hover at all; Ethan 2026-12-17)
      if (k === 'row' || k === 'grow' || k === 'dot') k = '';   // (older looks that moved or resized words: they follow the rule below now)
      // (`piece`: a big tile that grows a little as one piece (the Dashboard's app tiles; Fast Pitch's product tiles are `tile`). Ethan kept
      // these two on Dec 17 2026; everything else follows the recolour rule. Falls through to the plain grow in frames())
      if (k) return k;
      // (Ethan 2026-12-17: "I dont want hover animations to resize text anywhere other than fast recruit home menu, and fast recruit section
      // nav bar. I want the primary hover animation to be recoloring of the text or tile behind the text if there is one.")
      if (shadeable(el, r)) return 'shade';   // (a row or item of a list or menu: its tile, or a grey one, behind it)
      var t = tileOf(el, r), q = el.querySelectorAll('img,video,canvas,picture'), pic = getComputedStyle(el).backgroundImage.indexOf('url(') >= 0;
      for (var i = 0; i < q.length && !pic; i++) { var qb = q[i].getBoundingClientRect(); if (qb.width * qb.height >= r.width * r.height * 0.4) pic = true; }
      if (pic) return 'lift';   // (a photo or video card: it catches a little more light, nothing moves or grows)
      if (painted(t)) return 'shade';   // (a button or card with a tile of its own: the tile turns lighter)
      if (Math.min(r.width, r.height) >= 110 && surface(el, r)) return 'lift';   // (a picture card: it catches a little more light, nothing moves)
      return 'tint';   // (words or an icon with nothing behind them: their colour changes)
    }
    function ok(el) {
      if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[data-nohover]')) return false;
      if (el.__shph || el.__shps) return true;
      var r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return false;
      if (r.width > innerWidth * 0.7 || r.width * r.height > innerWidth * innerHeight * 0.35) return false;   // (a whole-page tap area or a backdrop)
      var cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || +cs.opacity === 0) return false;
      try { if (el.getAnimations().some(function (a) { return a.playState === 'running'; })) return false; } catch (e) {}   // (already moving on its own: a pulse, a slide)
      return true;
    }
    // (an element already sized or moved by its own code (Fast Recruit's Guide button is scaled to fit) keeps that and the hover adds to it)
    function baseS(cs) { var v = (cs.scale || 'none').split(' '); return v[0] === 'none' ? [1, 1] : [parseFloat(v[0]) || 1, parseFloat(v[1] || v[0]) || 1]; }
    function baseT(cs) { var v = (cs.translate || 'none').split(' '); return v[0] === 'none' ? ['0px', '0px'] : [v[0], v[1] || '0px']; }
    function frames(el) {
      var r = el.getBoundingClientRect(), k = kind(el, r), C = getComputedStyle(el), S = baseS(C), T = baseT(C);
      var tr = function (dx, dy) { return 'calc(' + T[0] + ' + ' + dx + 'px) calc(' + T[1] + ' + ' + dy + 'px)'; };
      if (k === 'lift') {   // (on these dark screens a shadow alone hardly shows: the tile also catches a little more light, as a raised surface does)
        var cs = getComputedStyle(el), sh = cs.boxShadow, add = '0 22px 40px -14px rgba(0,0,0,.9), 0 6px 14px rgba(0,0,0,.45)', z = '0 0 0 0 rgba(0,0,0,0), 0 0 0 0 rgba(0,0,0,0)';
        var a0 = { boxShadow: sh === 'none' ? z : sh + ', ' + z }, a1 = { boxShadow: sh === 'none' ? add : sh + ', ' + add };   // (it no longer rises: nothing moves on a hover, Ethan 2026-12-17)
        if (cs.filter === 'none') { a0.filter = 'brightness(1)'; a1.filter = 'brightness(1.09)'; }
        return { d: 220, f: [a0, a1] }; }
      if (k === 'tile') {   // (Fast Pitch's product tiles, Ethan 2026-12-16: the tile and its product grow as one piece, and the tile turns a lighter grey)
        var sub = [], bg = el.querySelector('.lg');
        // (the tile's grey is set with !important, which an animation cannot change: brightness lifts it from #1c1c1c to about #3d3d3d)
        if (bg && getComputedStyle(bg).filter === 'none') sub.push([bg, [{ filter: 'brightness(1)' }, { filter: 'brightness(2.2)' }]]);
        // (Ethan 2026-12-17 kept this one: the whole tile grows a little as one piece; nothing inside it grows on its own)
        return { d: 220, sub: sub, f: [{ scale: S[0] + ' ' + S[1] }, { scale: (S[0] * 1.03).toFixed(4) + ' ' + (S[1] * 1.03).toFixed(4) }] }; }
      if (k === 'row') return { d: 180, f: [{ translate: tr(0, 0) }, { translate: tr(3, 0) }] };
      if (k === 'title') {   // (a page on a dotted line (Fast Recruit's menus): only its name grows a little, from its left end; the dot, the line and the other
        // names stay exactly where they are; Ethan 2026-12-17: "the only thing I want changing when I hover is the page title that im hovering on")
        var tx = null; el.querySelectorAll('*').forEach(function (x) { if (!x.children.length && (x.textContent || '').trim().length > 1 && (!tx || x.getBoundingClientRect().width > tx.getBoundingClientRect().width)) tx = x; });
        if (!tx) return { d: 180, f: [{ outlineOffset: C.outlineOffset }, { outlineOffset: C.outlineOffset }] };
        // (its font size grows, not a scale: in Safari on a Mac a scaled name got a layer of its own, which moved the whole list by a pixel
        // and cut off its last letter (Ethan's recording, Dec 17 2026). The name sits on its own (absolute or a flex row), so a bigger
        // font moves nothing else; nothing here makes a layer, so nothing else is redrawn)
        var fs0 = parseFloat(getComputedStyle(tx).fontSize) || 16, st2 = Math.min(1.06, Math.max(1.03, 1 + 6 / Math.max(10, tx.getBoundingClientRect().height))), OC = C.outlineOffset;
        return { d: 180, f: [{ outlineOffset: OC }, { outlineOffset: OC }], sub: [[tx, [{ fontSize: fs0 + 'px' }, { fontSize: (fs0 * st2).toFixed(2) + 'px' }]]] }; }
      if (k === 'dot') {   // (a row on a progress line (Fast Recruit's menus): it grows around its own dot, so the dot stays on the line; Ethan 2026-12-16)
        var dot = null; el.querySelectorAll('*').forEach(function (x) { var q = x.getBoundingClientRect(); if (q.width >= 5 && q.width <= 34 && Math.abs(q.width - q.height) <= 3 && (!dot || q.left < dot.left - 1)) dot = q; });
        var kx = el.offsetWidth / (r.width || 1) || 1, ox = dot ? (dot.left + dot.width / 2 - r.left) * kx : 0, oy = dot ? (dot.top + dot.height / 2 - r.top) * kx : el.offsetHeight / 2;
        var sd = Math.min(1.08, Math.max(1.04, 1 + 5 / r.height));
        // (it grows from its own centre and a matching shift keeps the dot still. Not transform-origin: Fast Recruit redraws its menu rows'
        // style attribute while the pointer moves, which wiped an inline origin mid-hover and the dot slid off the line; Ethan 2026-12-17)
        var O = (C.transformOrigin || '').split(' '), cx = parseFloat(O[0]), cy = parseFloat(O[1]); if (isNaN(cx)) cx = el.offsetWidth / 2; if (isNaN(cy)) cy = el.offsetHeight / 2;
        var dx = S[0] * (1 - sd) * (ox - cx), dy = S[1] * (1 - sd) * (oy - cy);
        return { d: 180, f: [{ scale: S[0] + ' ' + S[1], translate: tr(0, 0) }, { scale: (S[0] * sd).toFixed(4) + ' ' + (S[1] * sd).toFixed(4), translate: tr(dx.toFixed(2), dy.toFixed(2)) }] }; }
      var s = Math.min(1.08, Math.max(1.025, 1 + 7 / Math.max(r.width, r.height)));
      return { d: 180, f: [{ scale: S[0] + ' ' + S[1] }, { scale: (S[0] * s).toFixed(4) + ' ' + (S[1] * s).toFixed(4) }] };
    }
    function grow(el) {
      var kk = el.__shps ? '' : el.__shph ? 'x' : kind(el, el.getBoundingClientRect());
      if (kk === 'shade') { var tt = tileOf(el, el.getBoundingClientRect()); if (outlined(tt)) kk = 'tint'; }   // (an outline-only button never gets a fill: no fill and border together)
      if (el.__shps || kk === 'shade' || kk === 'tint') { shadeOn(el, kk === 'tint' || (el.__shps && el.__shps.__cls === 'shp-tn')); return; }
      var a = el.__shph; if (a && a.__up) return;
      if (a) { a.__up = true; [a].concat(a.__sub || []).forEach(function (x) { x.updatePlaybackRate(1); x.reverse(); }); return; }   // (it was settling back: turn round from where it is)
      var F = frames(el);
      try { a = el.animate(F.f, { duration: F.d, easing: IN, fill: 'forwards' }); } catch (e) { return; }
      a.__up = true; el.__shph = a;
      a.__sub = (F.sub || []).map(function (p) { try { return p[0].animate(p[1], { duration: F.d, easing: IN, fill: 'forwards' }); } catch (e) { return null; } }).filter(Boolean);
      a.oncancel = function () { a.__sub.forEach(function (x) { x.cancel(); }); };
      a.onfinish = function () { if (!a.__up && el.__shph === a) { a.cancel(); el.__shph = null; } };
    }
    function settle(el) { if (el.__shps) { shadeOff(el); return; } var a = el.__shph; if (!a || !a.__up) return; a.__up = false; [a].concat(a.__sub || []).forEach(function (x) { x.updatePlaybackRate(1.25); x.reverse(); }); }   // (out a little faster than in)
    function chain(t) {   // the clickable thing under the pointer, and the one it sits in (a button inside a tile: both stay up)
      var out = [], el = t && t.closest ? t.closest(SEL) : null;
      // (tiles that are tapped through their parent's listener carry no button markup (Fast Pitch's product tiles, Dec 16 2026: only
      // 4 of them lifted): the outermost of a run of pointer-cursor boxes under the mouse, closer than any button, counts too)
      // (only a run that ends below a box without the pointer counts: the pointer is inherited, so the text inside a button or a card
      // shows it too, and that text must not grow on its own; Ethan 2026-12-16)
      var pc = null, brk = false; for (var x = t, n = 0; x && x.nodeType === 1 && x !== el && n < 8; x = x.parentElement, n++) { if (getComputedStyle(x).cursor === 'pointer') pc = x; else if (pc) { brk = true; break; } }
      if (pc && brk && pc !== el && (!el || el.contains(pc))) { if (ok(pc)) out.push(pc); }
      while (el && out.length < 2) { if (ok(el)) out.push(el); el = el.parentElement && el.parentElement.closest(SEL); }
      // (a card that asks for its own look with --shp-hover (Contacts' cards, Ethan 2026-12-16: "the tile as a whole gets slightly bigger,
      // its parts keep their proportions; then the same for each button in it") rises as one piece, with the button under the mouse)
      if (out.length < 2) for (var y = t, m = 0; y && y.nodeType === 1 && m < 10; y = y.parentElement, m++) { var hk = y.getAttribute('data-hover') || getComputedStyle(y).getPropertyValue('--shp-hover').trim(), hp = y.parentElement ? getComputedStyle(y.parentElement).getPropertyValue('--shp-hover').trim() : ''; if (hk && hk !== 'none' && (y.hasAttribute('data-hover') || hk !== hp) && out.indexOf(y) < 0 && out.every(function (o) { return y.contains(o); })) { if (ok(y)) out.push(y); break; } }
      return out.filter(function (o) { return kind(o, o.getBoundingClientRect()) !== 'none'; });
    }
    function set(list) { on.forEach(function (el) { if (list.indexOf(el) < 0) settle(el); }); list.forEach(grow); on = list; }
    addEventListener('pointerover', function (e) { if (e.pointerType !== 'mouse' || !mq.matches || rm.matches) { if (on.length) set([]); return; } set(chain(e.target)); }, { capture: true, passive: true });
    addEventListener('pointerout', function (e) { if (e.pointerType === 'mouse' && !e.relatedTarget) set([]); }, { capture: true, passive: true });
    document.addEventListener('mouseleave', function () { set([]); });
    addEventListener('blur', function () { set([]); });
    addEventListener('pagehide', function () { on.forEach(function (el) { if (el.__shph) { el.__shph.cancel(); el.__shph = null; } if (el.__shps) { el.__shps.classList.remove('shp-sh', 'shp-sht'); el.__shps.style.removeProperty('--shp-shc'); el.__shps = null; } }); on = []; });
  } catch (e) {}
})();

/* Clear button (Ethan 2026-12-18: "a little x on the right end of every text box to clear the written text; where there is placeholder
   text, clearing goes back to it"). One small round x for the whole page, iOS style: it sits inside the right end of the text box you are
   typing in, only while it has text. A tap empties it (the box's placeholder shows again), keeps the keyboard up and tells the page with an
   input event, so searches and counters update as if the text was deleted by hand. Text, search, email, phone and web-address boxes and
   text areas; never number, date, time or code-only boxes. Left out: read-only boxes, boxes narrower than 70px, data-noclear on the box
   or a parent, and boxes that already have their own Clear button next to them (Search, Contacts search, Bird's-eye address). */
(function () {
  try {
    if (window.__shpClr) return; window.__shpClr = 1;
    var TYPES = /^(text|search|email|tel|url)$/, cur = null, pad = null, b = null, raf = 0;
    function ok(el) {
      if (!el || el.disabled || el.readOnly) return false;
      if (el.tagName === 'INPUT') { if (!TYPES.test((el.getAttribute('type') || 'text').toLowerCase())) return false; }
      else if (el.tagName !== 'TEXTAREA') return false;
      if (el.closest('[data-noclear]') || el.offsetWidth < 70) return false;
      var p = el.parentElement; if (p && p.querySelector(':scope > button[aria-label^="Clear"]')) return false;
      return true;
    }
    function btn() {
      if (b) return b;
      var st = document.createElement('style');
      st.textContent = 'input[type="search"]::-webkit-search-cancel-button{-webkit-appearance:none;appearance:none;display:none}' +
        '.shpx{position:fixed;z-index:2147483646;width:36px;height:36px;margin:-18px 0 0 -18px;padding:0;border:0;outline:0;background:none;display:none;place-items:center;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}' +
        '.shpx.on{display:grid}' +
        '.shpx i{width:20px;height:20px;border-radius:50%;background:rgba(142,142,147,.62);display:grid;place-items:center;transition:background .15s}' +
        '.shpx svg{width:9px;height:9px;display:block}' +
        '@media (hover:hover) and (pointer:fine){.shpx:hover i{background:rgba(174,174,178,.8)}}' +
        '.shpx:active i{background:rgba(174,174,178,.85)}';
      (document.head || document.documentElement).appendChild(st);
      b = document.createElement('button'); b.type = 'button'; b.className = 'shpx'; b.tabIndex = -1; b.setAttribute('aria-label', 'Clear text'); b.setAttribute('data-nohover', '');
      b.innerHTML = '<i><svg viewBox="0 0 10 10" fill="none" stroke="#111" stroke-width="1.9" stroke-linecap="round"><path d="M2 2l6 6M8 2L2 8"/></svg></i>';
      // keep the box focused (and the keyboard up) through the tap
      ['pointerdown', 'mousedown', 'touchstart'].forEach(function (t) { b.addEventListener(t, function (e) { e.preventDefault(); e.stopPropagation(); if (t === 'touchstart') clear(); }, { passive: false }); });
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); clear(); });
      document.body.appendChild(b);
      return b;
    }
    var last = 0;
    function clear() {
      var el = cur, now = Date.now(); if (!el || now - last < 350) return; last = now;
      var set = Object.getOwnPropertyDescriptor(el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value').set;
      set.call(el, '');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      if (el.type === 'search') el.dispatchEvent(new Event('search', { bubbles: true }));
      try { el.focus({ preventScroll: true }); } catch (e) {}
      place();
    }
    function unpad() { if (pad) { pad.el.style.paddingRight = pad.v; pad = null; } }
    function hide() { if (b) b.classList.remove('on'); unpad(); }
    function away() { if (b) b.classList.remove('on'); }   /* scrolled out of sight: the box keeps its padding, or Safari jumps back to the box */
    function place() {
      raf = 0;
      var el = cur;
      if (!el || document.activeElement !== el || !el.value || !ok(el)) return hide();
      var r = el.getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
      if (!r.width || r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) return away();
      var cs = getComputedStyle(el);
      if (!pad || pad.el !== el) { unpad(); if (cs.boxSizing === 'border-box' && parseFloat(cs.paddingRight) < 30) { pad = { el: el, v: el.style.paddingRight }; el.style.setProperty('padding-right', (parseFloat(cs.paddingRight) + 26) + 'px', 'important'); } }
      var x = r.right - parseFloat(cs.borderRightWidth) - 18, y = el.tagName === 'TEXTAREA' ? r.top + Math.min(r.height / 2, 20) : r.top + r.height / 2;
      for (var q = el.parentElement; q && q !== document.body; q = q.parentElement) {   /* scrolled out of its list or form: the x goes with it, never over the title above */
        if (!/auto|scroll|hidden|clip/.test(getComputedStyle(q).overflowY)) continue;
        var c = q.getBoundingClientRect(); if (c.height && (y - 10 < c.top || y + 10 > c.bottom)) return away();
      }
      var k = btn(); k.style.left = x + 'px'; k.style.top = y + 'px'; k.classList.add('on');
    }
    function soon() { if (!raf) raf = requestAnimationFrame(place); }
    document.addEventListener('focusin', function (e) { if (cur !== e.target) unpad(); cur = ok(e.target) ? e.target : null; soon(); }, true);
    document.addEventListener('focusout', function () { setTimeout(function () { if (document.activeElement !== cur) { cur = null; hide(); } }, 0); }, true);
    document.addEventListener('input', function (e) { if (e.target === cur) soon(); }, true);
    addEventListener('scroll', function () { if (cur) soon(); }, { capture: true, passive: true });
    addEventListener('resize', function () { if (cur) soon(); });
    ['transitionend', 'animationend'].forEach(function (t) { document.addEventListener(t, function () { if (cur) soon(); }, true); });
    if (window.visualViewport) visualViewport.addEventListener('resize', function () { if (cur) soon(); });
    addEventListener('pagehide', function () { cur = null; hide(); });
  } catch (e) {}
})();

/* Light look: the product tiles' shadow lies on the floor under the product, not behind it (Ethan 2026-12-29). Fast Pitch's home tiles and Fast
   Recruit's Products call SHPFloor(tiles); it measures the picture as drawn (object-fit) and puts one <i class="shp-fl"> under it, in shares of the
   tile, so copies of a tile keep it. Shown only in the Light look (nav/shpnav.css). A product cut by the tile's edge stands on nothing: no shadow. */
(function () {
  var C = { shp2_lt: [.065, .935, .952], smarthub: [.065, .935, .952], ocspot: [.2, .83, .868], smokeco: [.16, .84, 1], garage: [.08, .92, 1] }, ro = null;   /* (left, right, foot of the product inside its picture) */
  function key(t, im) { var k = t.getAttribute('data-k') || t.getAttribute('data-pk'); return k === 'shp2' && !im.classList.contains('cp') ? 'shp2_lt' : k === 'ocspot' && im.classList.contains('cp') ? 'x' : k; }
  function one(t) {
    if (!t.isConnected || !t.offsetWidth) return;
    var im = [].filter.call(t.children, function (e) { return e.tagName === 'IMG' && e.offsetWidth; })[0], f = t.querySelector(':scope>.shp-fl'), k = t.getAttribute('data-k') || t.getAttribute('data-pk');
    if (!im || !im.naturalWidth || k === 'ocp') { if (f) f.style.display = 'none'; return; }
    var T = t.getBoundingClientRect(), R = im.getBoundingClientRect(); if (!T.width || !R.width) return;
    var cs = getComputedStyle(im), s = Math.min(R.width / im.naturalWidth, R.height / im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s, oy = parseFloat((cs.objectPosition || '50% 50%').split(' ')[1]); if (isNaN(oy)) oy = 50;
    var c = C[key(t, im)] || [0, 1, 1], x = R.left - T.left + (R.width - w) / 2, y = R.top - T.top + (R.height - h) * oy / 100 + h * c[2], a = x + w * c[0], b = x + w * c[1];
    if (!f) { f = document.createElement('i'); f.className = 'shp-fl'; f.setAttribute('aria-hidden', 'true'); }
    if (f.nextSibling !== im) t.insertBefore(f, im);
    if (y > T.height - 3) { f.style.display = 'none'; return; }
    var W = (b - a) * 1.16, H = Math.min(Math.max(7, Math.min(20, W * .13)), (T.height - y) / .48), P = function (v, m) { return (v / m * 100).toFixed(2) + '%'; };
    f.style.cssText = 'left:' + P((a + b) / 2 - W / 2, T.width) + ';top:' + P(y - H * .52, T.height) + ';width:' + P(W, T.width) + ';height:' + P(H, T.height);
  }
  window.SHPFloor = function (list) {
    if (!window.ResizeObserver) return;
    if (!ro) ro = new ResizeObserver(function (es) { es.forEach(function (e) { one(e.target.tagName === 'IMG' ? e.target.parentNode : e.target); }); });
    [].forEach.call(list, function (t) { if (!t.__fl) { t.__fl = 1; ro.observe(t); } [].forEach.call(t.children, function (im) { if (im.tagName === 'IMG' && !im.__fl) { im.__fl = 1; ro.observe(im); im.addEventListener('load', function () { one(t); }); } }); one(t); });
  };
})();
