/* Forum (Dashboard > Forum, the side bar's Forum button, the Forum widget): questions and answers for everyone, Reddit style but simpler.
   A feed (Hot / New / Top, by topic), a post with its comments (one level of replies), up and down votes (admins and up tap the score to see who voted), profiles (tap a name),
   Report on every post and comment (the reports are in the Admin dashboard), Delete for the author, and for admins and up on anyone's.
   Data: SHPData.forum* (connect/poc/shp-data.js; tables forum_* in supabase.sql). Styles: connect/forum.css.
   window.shpcForum = { open(postId?), close(), isOpen(), reports(box), openCount(), notif } */
(function () {
  'use strict';
  var D = window.SHPData; if (!D) return;
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function toast(m, a, f) { if (window.shpcToast) window.shpcToast(m, a, f); }
  var I = {
    up: '<path d="M12 4.5l7.5 8.5h-4.3v6.5H8.8V13H4.5z"/>', dn: '<path d="M12 19.5L4.5 11h4.3V4.5h6.4V11h4.3z"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5A8 8 0 1 1 21 12z"/>', flag: '<path d="M5.5 21V4M5.5 4.5H17l-2.2 4 2.2 4H5.5"/>',
    trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', send: '<path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/>', reply: '<path d="M9 7l-5 5 5 5M4 12h10a6 6 0 0 1 6 6v1"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>', bell: '<path d="M6 9.5a6 6 0 0 1 12 0c0 4.6 1.8 6.3 2.6 7H3.4c.8-.7 2.6-2.4 2.6-7z"/><path d="M10 19.5a2.2 2.2 0 0 0 4 0"/>', open: '<path d="M9 5l7 7-7 7"/>'
  };
  function ic(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + I[k] + '</svg>'; }
  function hue(s) { s = String(s || ''); var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function av(p, cls) { var ph = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.av || '');
    return '<span class="pz-av' + (cls ? ' ' + cls : '') + (ph ? ' ph' : '') + '" style="--h:' + hue(p.id) + '">' + (ph ? '<img src="' + p.av + '" alt="" draggable="false">' : esc(String(p.n || '?').split(' ').map(function (w) { return w[0]; }).slice(0, 2).join(''))) + '</span>'; }
  function ago(t) { var m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'now' : m < 60 ? m + 'm' : m < 1440 ? Math.round(m / 60) + 'h' : m < 43200 ? Math.round(m / 1440) + 'd' : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }
  function num(n) { return Math.abs(n) >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n); }
  var TOPN = {}; D.FORUM_TOPICS.forEach(function (t) { TOPN[t[0]] = t[1]; });
  var RSN = {}; D.FORUM_REASONS.forEach(function (r) { RSN[r[0]] = r[1]; });

  var root = null, S = { posts: null, sort: 'hot', topic: '', th: null, pf: null, stack: ['feed'], reply: null, timer: 0, tq: 0, pq: 0, box: 0, drafts: {} };   /* (tq / pq: the newest post / profile asked for; a slower, older answer is ignored) */
  function me() { return D.me(); }

  /* ---------- pieces ---------- */
  function who(p, t, extra) {
    return '<div class="fm-by"><button type="button" class="fm-who"' + (p.gone ? ' disabled' : ' data-u="' + esc(p.id) + '"') + '>' + av(p) + '<b>' + esc(p.n) + '</b></button>' +
      (p.role === 'admin' || p.role === 'owner' ? '<em class="fm-rl fm-adm">Admin</em>' : ({ manager: 'Manager', director: 'Area Director', srmanager: 'Sr Manager', regional: 'Regional', srregional: 'Sr Regional', partner: 'Partner' })[p.role] ? '<em class="fm-rl">' + ({ manager: 'Manager', director: 'Area Director', srmanager: 'Sr Manager', regional: 'Regional', srregional: 'Sr Regional', partner: 'Partner' })[p.role] + '</em>' : '') + '<span>' + (p.teamName ? esc(p.teamName) + ' · ' : '') + ago(t) + '</span>' + (extra || '') + '</div>';
  }
  function votes(kind, x) {
    return '<div class="fm-vt' + (x.my > 0 ? ' u' : x.my < 0 ? ' d' : '') + '" data-kind="' + kind + '" data-id="' + x.id + '" data-my="' + x.my + '"><button type="button" class="up" aria-label="Upvote" aria-pressed="' + (x.my > 0) + '">' + ic('up') + '</button>' + (D.forumSeeVotes() ? '<button type="button" class="fm-sc" aria-label="See who voted"><b>' + num(x.score) + '</b></button>' : '<b>' + num(x.score) + '</b>') + '<button type="button" class="dn" aria-label="Downvote" aria-pressed="' + (x.my < 0) + '">' + ic('dn') + '</button></div>';
  }
  function tools(kind, x) {
    return '<span class="fm-sp"></span><button type="button" class="fm-ib fm-rp" data-kind="' + kind + '" data-id="' + x.id + '" aria-label="Report">' + ic('flag') + '</button>' +
      (x.canDel ? '<button type="button" class="fm-ib fm-dl" data-kind="' + kind + '" data-id="' + x.id + '" aria-label="Delete">' + ic('trash') + '<span>Delete?</span></button>' : '');
  }
  function card(x, full) {
    return '<article class="fm-c' + (full ? ' full' : '') + '" data-id="' + x.id + '"' + (full ? '' : ' tabindex="0" role="button" aria-label="' + esc(x.title) + '"') + '>' + who(x.by, x.t, '<em class="fm-tg">' + esc(TOPN[x.topic] || 'General') + '</em>') +
      '<h3>' + esc(x.title) + '</h3>' + (x.body ? '<p class="fm-bd">' + esc(full ? x.body : x.body.replace(/\s+/g, ' ')) + '</p>' : '') +
      '<div class="fm-ft">' + votes('post', x) + '<button type="button" class="fm-cm" aria-label="' + x.n + ' comments">' + ic('chat') + '<b>' + num(x.n) + '</b></button>' + tools('post', x) + '</div></article>';
  }
  function comment(c, re) {
    return '<div class="fm-k' + (re ? ' re' : '') + '" data-id="' + c.id + '">' + who(c.by, c.t) + '<p class="fm-bd">' + esc(c.body) + '</p><div class="fm-ft">' + votes('comment', c) +
      '<button type="button" class="fm-re" data-id="' + (c.parent || c.id) + '" data-n="' + esc(c.by.n) + '">' + ic('reply') + '<span>Reply</span></button>' + tools('comment', c) + '</div></div>';
  }
  function skel(n) { var h = ''; for (var i = 0; i < n; i++) h += '<div class="fm-c fm-sk"><i style="width:38%"></i><i style="width:82%;height:20px"></i><i style="width:64%"></i><i style="width:30%;height:30px;border-radius:15px"></i></div>'; return h; }
  function failed(t) { return '<div class="fm-no">' + ic('chat') + '<b>' + t + '</b><small>Check your connection.</small><button type="button" class="fm-go fm-again">Try again</button></div>'; }
  function empty(t, sub, btn) { return '<div class="fm-no">' + ic('chat') + '<b>' + t + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + (btn ? '<button type="button" class="fm-go fm-first">' + ic('plus') + btn + '</button>' : '') + '</div>'; }

  /* ---------- build (first open) ---------- */
  function build() {
    root = document.createElement('div'); root.className = 'fm'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Forum'); root.setAttribute('aria-hidden', 'true');
    var X = '<button type="button" class="fm-rb fm-x" aria-label="Close">' + ic('x') + '</button>', BK = '<button type="button" class="fm-rb fm-bk" aria-label="Back">' + ic('back') + '</button>';
    root.innerHTML = '<div class="fm-scrim"></div><div class="fm-pn" tabindex="-1">' +   /* (a Tool: a card over the open app; a tap on the scrim around it closes it) */
      '<section class="fm-v fm-feed on" data-v="feed"><header class="fm-hd"><h2>Forum</h2><button type="button" class="fm-me" aria-label="My profile"></button><button type="button" class="fm-go fm-new">' + ic('plus') + '<span>Ask</span></button>' + X + '</header>' +
        '<div class="fm-bar"><div class="fm-seg" role="tablist" aria-label="Sort"><i class="fm-th"></i>' + [['hot', 'Hot'], ['new', 'New'], ['top', 'Top']].map(function (s) { return '<button type="button" role="tab" data-sort="' + s[0] + '" aria-selected="' + (s[0] === S.sort) + '">' + s[1] + '</button>'; }).join('') + '</div>' +
        '<div class="fm-tp" role="radiogroup" aria-label="Topic"><button type="button" role="radio" data-topic="" aria-checked="true">All</button>' + D.FORUM_TOPICS.map(function (t) { return '<button type="button" role="radio" data-topic="' + t[0] + '" aria-checked="false">' + t[1] + '</button>'; }).join('') + '</div></div>' +
        '<div class="fm-ls"><div class="fm-col"></div></div></section>' +
      '<section class="fm-v fm-thread" data-v="thread"><header class="fm-hd">' + BK + '<h2>Post</h2>' + X + '</header><div class="fm-ls"><div class="fm-col"></div></div>' +
        '<form class="fm-cmp"><div class="fm-col"><div class="fm-rto" hidden><span></span><button type="button" class="fm-rtx" aria-label="Cancel reply">' + ic('x') + '</button></div><div class="fm-cr"><textarea rows="1" maxlength="2000" placeholder="Add a comment" aria-label="Add a comment" autocomplete="off"></textarea><button type="submit" class="fm-snd" aria-label="Send" disabled>' + ic('send') + '</button></div></div></form></section>' +
      '<section class="fm-v fm-prof" data-v="prof"><header class="fm-hd">' + BK + '<h2>Profile</h2>' + X + '</header><div class="fm-ls"><div class="fm-col"></div></div></section>' +
      '<section class="fm-v fm-write" data-v="write"><header class="fm-hd">' + BK + '<h2>New post</h2><button type="button" class="fm-go fm-pub" disabled>Post</button></header><div class="fm-ls"><form class="fm-col fm-wf">' +
        '<input class="fm-in fm-ti" name="title" maxlength="140" placeholder="What’s your question?" aria-label="Title" autocomplete="off">' +
        '<div class="fm-tp fm-wt" role="radiogroup" aria-label="Topic">' + D.FORUM_TOPICS.map(function (t, i) { return '<button type="button" role="radio" data-wtopic="' + t[0] + '" aria-checked="' + (i === 0) + '">' + t[1] + '</button>'; }).join('') + '</div>' +
        '<textarea class="fm-in fm-tx" name="body" rows="7" maxlength="4000" placeholder="Add details (optional)" aria-label="Details"></textarea></form></div></section>' +
      '</div>' +
      '<div class="fm-as" aria-hidden="true"><div class="fm-asc"></div><div class="fm-asp fm-vw" role="dialog" aria-label="Votes"><h3>Votes</h3><div class="fm-vl"></div><div class="fm-asb"><button type="button" class="fm-pl fm-asx">Done</button></div></div>' +
      '<div class="fm-asp fm-rpp" role="dialog" aria-label="Report"><h3>Report</h3><div class="fm-rs" role="radiogroup">' +
        D.FORUM_REASONS.map(function (r) { return '<button type="button" role="radio" aria-checked="false" data-reason="' + r[0] + '"><i></i>' + r[1] + '</button>'; }).join('') +
        '</div><input class="fm-in fm-rn" maxlength="500" placeholder="Add a note (optional)" aria-label="Note" autocomplete="off"><div class="fm-asb"><button type="button" class="fm-pl fm-asx">Cancel</button><button type="button" class="fm-go fm-rsend" disabled>Send report</button></div></div></div>';
    document.body.appendChild(root);
    $$('.fm-tp', root).forEach(function (tp) { var f = function () { tpFade(tp); }; tp.addEventListener('scroll', f, { passive: true }); if (window.ResizeObserver) new ResizeObserver(f).observe(tp); f(); });
    root.addEventListener('click', onClick);
    root.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('fm-c') && !e.target.classList.contains('full')) { e.preventDefault(); thread(+e.target.dataset.id); } });
    var ta = $('.fm-cmp textarea', root), snd = $('.fm-snd', root);
    ta.addEventListener('input', function () { snd.disabled = !ta.value.trim(); ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 132) + 'px'; });
    $('.fm-cmp', root).addEventListener('submit', function (e) { e.preventDefault(); sendComment(); });
    var ti = $('.fm-ti', root), pub = $('.fm-pub', root);
    ti.addEventListener('input', function () { pub.disabled = ti.value.trim().length < 3; });
    ti.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); $('.fm-tx', root).focus(); } });
    $('.fm-wf', root).addEventListener('submit', function (e) { e.preventDefault(); });
    addEventListener('keydown', function (e) { if (e.key !== 'Escape' || !isOpen()) return; if ($('.fm-as.on', root)) asClose(); else if (S.stack.length > 1) back(); else close(); });
    addEventListener('resize', function () { if (isOpen()) thumb(); });
  }
  function tpFade(tp) { var max = tp.scrollWidth - tp.clientWidth, l = tp.scrollLeft > 2 ? '40px' : '0px', r = tp.scrollLeft < max - 2 ? '40px' : '0px';   /* (a soft fade only at an end with more chips) */
    if (tp.style.getPropertyValue('--fmFL') !== l) tp.style.setProperty('--fmFL', l); if (tp.style.getPropertyValue('--fmFR') !== r) tp.style.setProperty('--fmFR', r); }
  function thumb() { var b = $('.fm-seg [aria-selected="true"]', root), th = $('.fm-th', root); if (!b || !b.offsetWidth) return; th.style.width = b.offsetWidth + 'px'; th.style.transform = 'translateX(' + b.offsetLeft + 'px)'; }

  /* ---------- views ---------- */
  function show(v, isBack) {
    $$('.fm-v', root).forEach(function (el) { var on = el.dataset.v === v; el.classList.toggle('on', on); el.classList.toggle('bk', on && !!isBack); el.setAttribute('aria-hidden', String(!on)); });
    if (v === 'feed') requestAnimationFrame(thumb);
  }
  function push(v) { if (S.stack[S.stack.length - 1] !== v) S.stack.push(v); show(v); }
  function back() {
    if (S.stack.length < 2) return close();
    var from = S.stack.pop(), to = S.stack[S.stack.length - 1]; if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (from === 'thread') { S.th = null; setReply(null); }
    show(to, true); if (to === 'feed') load(); else if (to === 'prof' && S.pf) profile(S.pf.p.id, true); else if (to === 'thread' && S.th) thread(S.th.post.id, true);
  }

  /* ---------- feed ---------- */
  function hot(p) { var s = p.score + (p.n || 0) / 2, o = Math.log(1 + Math.abs(s)) / Math.LN10;   /* (answers count too, and one vote already lifts a post) */ return (s > 0 ? o : s < 0 ? -o : 0) + (p.t / 1000 - 17e8) / 45000; }
  function sorted() {
    var l = (S.posts || []).filter(function (p) { return !S.topic || p.topic === S.topic; });
    return l.sort(S.sort === 'new' ? function (a, b) { return b.t - a.t; } : S.sort === 'top' ? function (a, b) { return b.score - a.score || b.t - a.t; } : function (a, b) { return hot(b) - hot(a); });
  }
  function drawFeed() {
    var col = $('.fm-feed .fm-col', root); if (!S.posts) { col.innerHTML = skel(4); return; }
    var l = sorted();
    col.innerHTML = l.length ? l.map(function (p) { return card(p); }).join('') : S.posts.length ? empty('Nothing in ' + esc(TOPN[S.topic] || 'this topic') + ' yet', '', 'Ask a question') : empty('No posts yet', 'Ask the team anything.', 'Ask the first question');
  }
  function load() {
    return D.forum().then(function (l) { S.posts = l; S.err = null; if (window.shpcForumChanged) try { window.shpcForumChanged(l); } catch (e) {} if (root) drawFeed(); return l; },
      function (e) { if (root && !S.posts) $('.fm-feed .fm-col', root).innerHTML = failed('Couldn’t load the forum'); throw e; });
  }

  /* ---------- a post and its comments ---------- */
  function drawThread() {
    var col = $('.fm-thread .fm-col', root), t = S.th; if (!t) { col.innerHTML = skel(1); return; }
    var n = t.wait ? t.post.n : t.comments.length, tops = t.comments.filter(function (c) { return !c.parent; }).sort(function (a, b) { return b.score - a.score || a.t - b.t; });
    col.innerHTML = card(t.post, true) + '<div class="fm-lb">' + (n ? n + (n === 1 ? ' comment' : ' comments') : 'No comments yet') + '</div>' + (t.wait ? skel(1) : '') +   /* (wait: the comments are on their way, the post already knows how many) */
      tops.map(function (c) { return comment(c) + t.comments.filter(function (r) { return r.parent === c.id; }).sort(function (a, b) { return a.t - b.t; }).map(function (r) { return comment(r, true); }).join(''); }).join('');
  }
  /* a comment being typed stays with its own post */
  function draft(id) {
    var ta = $('.fm-cmp textarea', root); if (S.box) S.drafts[S.box] = ta.value; S.box = id; ta.value = S.drafts[id] || '';
    $('.fm-snd', root).disabled = !ta.value.trim(); ta.style.height = ''; if (ta.value) requestAnimationFrame(function () { ta.style.height = Math.min(ta.scrollHeight, 132) + 'px'; });
  }
  function thread(id, keep) {
    if (keep && !(S.th && S.th.post.id === id)) return Promise.resolve(); var q = ++S.tq;
    if (!keep) { var p = (S.posts || []).concat(S.pf ? S.pf.posts : []).filter(function (x) { return x.id === id; })[0]; S.th = p ? { post: p, comments: [], wait: p.n > 0 } : null; setReply(null); draft(id); drawThread(); push('thread'); $('.fm-thread .fm-ls', root).scrollTop = 0; }
    return D.forumThread(id).then(function (t) { if (q !== S.tq || S.stack[S.stack.length - 1] !== 'thread') return; S.th = t; drawThread(); },
      function (e) { if (q !== S.tq) return; toast(D.say(e, 'Couldn’t open that post')); if (S.stack[S.stack.length - 1] === 'thread') back(); });
  }
  function setReply(o) { S.reply = o; if (!root) return; var r = $('.fm-rto', root); r.hidden = !o; if (o) { $('span', r).innerHTML = 'Replying to <b>' + esc(o.n) + '</b>'; $('.fm-cmp textarea', root).focus(); } }
  function sendComment() {
    var ta = $('.fm-cmp textarea', root), snd = $('.fm-snd', root), v = ta.value.trim(); if (!v || !S.th || snd.classList.contains('busy')) return;
    snd.classList.add('busy'); snd.disabled = true; var pid = S.th.post.id;
    D.forumComment(pid, v, S.reply && S.reply.id).then(function (r) {
      snd.classList.remove('busy'); S.drafts[pid] = ''; if (!S.th || S.th.post.id !== pid) { snd.disabled = !ta.value.trim(); return; }   /* (another post is open by now) */
      ta.value = ''; ta.style.height = ''; setReply(null); ta.blur();
      return thread(pid, true).then(function () { var el = r && $('.fm-k[data-id="' + r.id + '"]', root); if (el) { el.classList.add('new'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } });
    }, function (e) { snd.classList.remove('busy'); snd.disabled = false; toast(D.say(e, 'Couldn’t send')); });
  }

  /* ---------- new post ---------- */
  function write() { var ti = $('.fm-ti', root).value.trim(), old = ti || $('.fm-tx', root).value.trim();   /* (a post left half typed is still there) */
    $('.fm-pub', root).disabled = ti.length < 3;
    var tp = S.topic || D.FORUM_TOPICS[0][0]; if (!old) $$('[data-wtopic]', root).forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.wtopic === tp)); });
    push('write'); setTimeout(function () { $('.fm-ti', root).focus(); }, 320); }
  function publish() {
    var pub = $('.fm-pub', root); if (pub.disabled || pub.classList.contains('busy')) return; pub.classList.add('busy');
    var tb = $('[data-wtopic][aria-checked="true"]', root), tp = tb ? tb.dataset.wtopic : 'general';
    D.forumPost({ title: $('.fm-ti', root).value, body: $('.fm-tx', root).value, topic: tp }).then(function () {
      if (S.topic && S.topic !== tp) { S.topic = tp; $$('.fm-feed [data-topic]', root).forEach(function (x) { x.setAttribute('aria-checked', String(x.dataset.topic === tp)); }); }   /* (the list shows the topic just posted in) */
      S.sort = 'new'; $$('[data-sort]', root).forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.sort === 'new')); });
      $('.fm-wf', root).reset(); pub.disabled = true; pub.classList.remove('busy');
      S.stack = ['feed']; show('feed', true); $('.fm-feed .fm-ls', root).scrollTop = 0; toast('Posted'); return load();
    }, function (e) { pub.classList.remove('busy'); toast(D.say(e, 'Couldn’t post')); });
  }

  /* ---------- profiles ---------- */
  function profile(uid, keep) {
    var q = ++S.pq;
    var col = $('.fm-prof .fm-col', root); if (!keep) { S.pf = null; col.innerHTML = '<div class="fm-ph fm-sk"><i style="width:84px;height:84px;border-radius:50%"></i><i style="width:46%;height:24px"></i><i style="width:30%"></i></div>' + skel(2); push('prof'); $('.fm-prof .fm-ls', root).scrollTop = 0; }
    D.forumProfile(uid).then(function (f) { if (q !== S.pq) return; S.pf = f; var p = f.p, self = me() && p.id === me().id;
      col.innerHTML = '<div class="fm-ph">' + av(p, 'big') + '<h3>' + esc(p.n) + (self ? ' <em class="fm-rl">You</em>' : '') + '</h3><small>' + esc([p.roleName, p.teamName].filter(Boolean).join(' · ')) + '</small>' +
        '<div class="fm-st"><span><b>' + num(f.karma) + '</b><small>Karma</small></span><span><b>' + f.nPosts + '</b><small>Posts</small></span><span><b>' + f.nComments + '</b><small>Comments</small></span></div>' +
        (p.created ? '<small class="fm-jn">Joined ' + new Date(p.created).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) + '</small>' : '') + '</div>' +
        '<div class="fm-lb">Posts</div>' + (f.posts.length ? f.posts.map(function (x) { return card(x); }).join('') : empty(self ? 'You haven’t posted yet' : 'No posts yet', '', self ? 'Ask a question' : ''));
    }, function () { if (q !== S.pq || S.pf) return; col.innerHTML = failed('Couldn’t load this profile'); $('.fm-again', col).dataset.u = uid; });
  }

  /* ---------- votes, delete, report ---------- */
  function each(kind, id, fn) { var l = kind === 'post' ? (S.posts || []).concat(S.th ? [S.th.post] : [], S.pf ? S.pf.posts : []) : (S.th ? S.th.comments : []); l.forEach(function (x) { if (x.id === id) fn(x); }); }
  function setVote(kind, id, my, score) {
    var seen = []; each(kind, id, function (x) { if (seen.indexOf(x) >= 0) return; seen.push(x); x.my = my; x.score = score; });
    $$('.fm-vt[data-kind="' + kind + '"][data-id="' + id + '"]', root).forEach(function (w) { w.dataset.my = my; w.classList.toggle('u', my > 0); w.classList.toggle('d', my < 0);
      $('b', w).textContent = num(score); $('.up', w).setAttribute('aria-pressed', String(my > 0)); $('.dn', w).setAttribute('aria-pressed', String(my < 0)); });
  }
  function vote(b) {
    var w = b.closest('.fm-vt'), kind = w.dataset.kind, id = +w.dataset.id, dir = b.classList.contains('up') ? 1 : -1, was = +w.dataset.my || 0, nv = was === dir ? 0 : dir, sc = null;
    each(kind, id, function (x) { if (sc == null) sc = x.score; }); if (sc == null) return;
    setVote(kind, id, nv, sc + nv - was); w.classList.remove('bump'); void w.offsetWidth; w.classList.add('bump');
    D.forumVote(kind, id, nv).then(null, function (e) { setVote(kind, id, was, sc); toast(D.say(e, 'Couldn’t save your vote')); });
  }
  function del(b) {
    if (!b.classList.contains('sure')) { b.classList.add('sure'); setTimeout(function () { b.classList.remove('sure'); }, 3200); return; }
    var kind = b.dataset.kind, id = +b.dataset.id; b.disabled = true;
    D.forumRemove(kind, id).then(function () {
      toast(kind === 'post' ? 'Post deleted' : 'Comment deleted');
      if (kind === 'post') { S.posts = (S.posts || []).filter(function (p) { return p.id !== id; }); if (S.th && S.th.post.id === id) { S.th = null; if (S.stack[S.stack.length - 1] === 'thread') { back(); return; } } load().then(null, function () {}); drawFeed(); if (S.stack[S.stack.length - 1] === 'prof' && S.pf) profile(S.pf.p.id, true); }
      else if (S.th) thread(S.th.post.id, true);
    }, function (e) { b.disabled = false; b.classList.remove('sure'); toast(D.say(e, 'Couldn’t delete')); });
  }
  /* who voted (admins and up): tap a score. Up and down lists, newest first; a name opens that profile */
  function vRow(p) { return '<button type="button" class="fm-vr"' + (p.gone ? ' disabled' : ' data-u="' + esc(p.id) + '"') + '>' + av(p) + '<span><b>' + esc(p.n) + '</b>' + (p.teamName || (p.roleName && p.role !== 'rep') ? '<small>' + esc([p.role !== 'rep' ? p.roleName : '', p.teamName].filter(Boolean).join(' · ')) + '</small>' : '') + '</span></button>'; }
  function vGroup(k, name, l) { return l.length ? '<div class="fm-vh ' + k + '">' + ic(k) + '<b>' + name + '</b><span>' + l.length + '</span></div>' + l.map(vRow).join('') : ''; }
  function voters(b) {
    var w = b.closest('.fm-vt'), kind = w.dataset.kind, id = +w.dataset.id, as = $('.fm-as', root), box = $('.fm-vl', as), tag = kind + ':' + id;
    RP = null; as.dataset.vw = tag; box.innerHTML = '<div class="fm-vr fm-sk"><i style="width:36px;height:36px;border-radius:50%"></i><i style="width:44%"></i></div>'.repeat(2); box.scrollTop = 0;
    as.classList.add('v', 'on'); as.setAttribute('aria-hidden', 'false');
    D.forumVoters(kind, id).then(function (o) { if (as.dataset.vw !== tag) return;
      box.innerHTML = o.up.length + o.dn.length ? vGroup('up', 'Upvoted', o.up) + vGroup('dn', 'Downvoted', o.dn) : '<div class="fm-ve">' + ic('up') + '<b>No votes yet</b></div>';
    }, function (e) { if (as.dataset.vw === tag) box.innerHTML = '<div class="fm-ve"><b>Couldn’t load votes</b><small>' + esc(navigator.onLine === false ? 'No signal' : 'Try again') + '</small></div>'; });
  }
  var RP = null;
  function report(b) { RP = { kind: b.dataset.kind, id: +b.dataset.id }; var as = $('.fm-as', root); as.classList.remove('v'); delete as.dataset.vw; $$('[data-reason]', as).forEach(function (x) { x.setAttribute('aria-checked', 'false'); }); $('.fm-rn', as).value = ''; $('.fm-rsend', as).disabled = true; $('.fm-rsend', as).classList.remove('busy');
    $('h3', as).textContent = 'Report this ' + RP.kind; as.classList.add('on'); as.setAttribute('aria-hidden', 'false'); }
  function asClose() { var as = $('.fm-as', root); as.classList.remove('on'); as.setAttribute('aria-hidden', 'true'); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); RP = null; }
  function sendReport() {
    var as = $('.fm-as', root), r = $('[data-reason][aria-checked="true"]', as), go = $('.fm-rsend', as); if (!r || !RP || go.classList.contains('busy')) return; go.classList.add('busy');
    D.forumReport(RP.kind, RP.id, r.dataset.reason, $('.fm-rn', as).value).then(function () { asClose(); toast('Reported. A manager will take a look.'); },
      function (e) { go.classList.remove('busy'); toast(D.say(e, 'Couldn’t report')); });
  }

  function onClick(e) {
    var t = e.target, b;
    if (t.closest('.fm-as')) {
      if (t.closest('.fm-asc, .fm-asx')) return asClose();
      if ((b = t.closest('.fm-vr'))) { var u = b.dataset.u; if (u) { asClose(); if (!(S.pf && S.stack[S.stack.length - 1] === 'prof' && S.pf.p.id === u)) profile(u); } return; }
      if ((b = t.closest('[data-reason]'))) { $$('[data-reason]', root).forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); }); $('.fm-rsend', root).disabled = false; return; }
      if (t.closest('.fm-rsend')) return sendReport();
      return;
    }
    if (t.closest('.fm-x, .fm-scrim')) return close();
    if (t.closest('.fm-bk')) return back();
    if ((b = t.closest('[data-sort]'))) { S.sort = b.dataset.sort; $$('[data-sort]', root).forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); }); thumb(); drawFeed(); $('.fm-feed .fm-ls', root).scrollTop = 0; return; }
    if ((b = t.closest('.fm-feed [data-topic]'))) { S.topic = b.dataset.topic; $$('.fm-feed [data-topic]', root).forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); }); drawFeed(); $('.fm-feed .fm-ls', root).scrollTop = 0; return; }
    if ((b = t.closest('[data-wtopic]'))) { $$('[data-wtopic]', root).forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); }); return; }
    if ((b = t.closest('.fm-again'))) { if (b.dataset.u) profile(b.dataset.u); else { $('.fm-feed .fm-col', root).innerHTML = skel(4); load().then(null, function () {}); } return; }
    if (t.closest('.fm-pub')) return publish();
    if (t.closest('.fm-new, .fm-first')) return write();
    if (t.closest('.fm-me')) { if (me()) profile(me().id); return; }
    if ((b = t.closest('.fm-who'))) { if (b.dataset.u && !(S.pf && S.stack[S.stack.length - 1] === 'prof' && S.pf.p.id === b.dataset.u)) profile(b.dataset.u); return; }
    if ((b = t.closest('.fm-sc'))) return voters(b);
    if ((b = t.closest('.fm-vt button'))) return vote(b);
    if ((b = t.closest('.fm-rp'))) return report(b);
    if ((b = t.closest('.fm-dl'))) return del(b);
    if ((b = t.closest('.fm-re'))) return setReply({ id: +b.dataset.id, n: b.dataset.n });
    if (t.closest('.fm-rtx')) return setReply(null);
    if (t.closest('.fm-thread .fm-cm')) { $('.fm-cmp textarea', root).focus(); return; }
    if ((b = t.closest('.fm-c')) && !b.classList.contains('full') && !b.classList.contains('fm-sk')) thread(+b.dataset.id);
  }

  /* ---------- open / close ---------- */
  function isOpen() { return !!root && root.classList.contains('on'); }
  function sheet(on) { if (window.SHPNav && SHPNav.sheet) SHPNav.sheet(on); else document.documentElement.classList.toggle('shp-sheet', on); }
  function open(postId) {
    if (!me()) return; if (window.shpcToolOff && shpcToolOff('forum')) return; if (!root) build();
    root.classList.toggle('fm-nopost', !!(D.forumCanPost && !D.forumCanPost()));   /* (Permissions > Forum > Post and comment off: no way to write, nothing hints at it) */
    $('.fm-me', root).innerHTML = av(me());
    if (!isOpen()) {
      S.from = document.activeElement; root.classList.add('on'); root.setAttribute('aria-hidden', 'false'); $('.fm-pn', root).focus({ preventScroll: true }); sheet(true); S.stack = ['feed']; S.th = S.pf = null; show('feed'); drawFeed(); D.track('forum');
      clearInterval(S.timer); S.timer = setInterval(function () { if (!document.hidden && isOpen() && S.stack.length === 1 && !$('.fm-dl.sure', root)) load().then(null, function () {}); }, 45e3);
    }
    load().then(null, function () {});
    if (postId) thread(+postId);
  }
  function close() {
    if (!isOpen()) return; if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    asClose(); root.classList.remove('on'); root.setAttribute('aria-hidden', 'true'); sheet(false); clearInterval(S.timer); S.timer = 0; if (S.from && S.from.isConnected && S.from !== document.body) S.from.focus({ preventScroll: true }); S.from = null;
  }

  /* ---------- Admin dashboard > Reports (managers and up): what people flagged. Open the post, delete it, or dismiss the report ---------- */
  function reports(box) {
    var st = { l: null, tab: 'open' };
    box.innerHTML = '<div class="fm-rh"><div class="pz-seg" role="radiogroup" aria-label="Reports"><button type="button" role="radio" data-rtab="open" aria-checked="true">Open</button><button type="button" role="radio" data-rtab="done" aria-checked="false">Settled</button></div></div><div class="fm-rl2"><div class="pz-load"></div></div>';
    var list = $('.fm-rl2', box);
    function draw() {
      var l = (st.l || []).filter(function (r) { return (r.status === 'open') === (st.tab === 'open'); });
      list.innerHTML = l.length ? l.map(function (r) {
        return '<div class="fm-r" data-id="' + r.id + '"><div class="fm-r1"><em class="fm-rz r-' + r.reason + '">' + esc(RSN[r.reason] || r.reason) + '</em><span>' + (r.kind === 'post' ? 'Post' : 'Comment') + ' by <b>' + esc(r.about.n) + '</b></span><small>' + ago(r.t) + '</small></div>' +
          '<blockquote>' + esc(r.snap) + '</blockquote>' + (r.note ? '<p class="fm-rnote">“' + esc(r.note) + '”</p>' : '') +
          '<div class="fm-r2"><span>' + av(r.by) + 'Reported by ' + esc(r.by.n) + '</span>' + (r.status === 'open' ?
            '<button type="button" class="fm-pl" data-ract="open">Open</button><button type="button" class="fm-pl" data-ract="dismiss">Dismiss</button>' + (D.forumDel() ? '<button type="button" class="fm-pl red" data-ract="delete">Delete ' + r.kind + '</button>' : '') :
            '<i class="fm-rs2 s-' + r.status + '">' + (r.status === 'removed' ? 'Deleted' : 'Dismissed') + (r.handler ? ' by ' + esc(r.handler.n) : '') + '</i>') + '</div></div>';
      }).join('') : '<div class="pz-empty big">' + ic('flag') + '<span>' + (st.tab === 'open' ? 'Nothing reported' : 'Nothing settled yet') + '</span></div>';
    }
    function get() { return D.forumReports().then(function (l) { st.l = l; draw(); badge(box, l); }, function (e) { list.innerHTML = '<div class="pz-empty big">' + ic('flag') + '<span>' + esc(D.say(e, 'Couldn’t load reports')) + '</span></div>'; }); }
    box.onclick = function (e) {
      var tb = e.target.closest('[data-rtab]'); if (tb) { st.tab = tb.dataset.rtab; $$('[data-rtab]', box).forEach(function (x) { x.setAttribute('aria-checked', String(x === tb)); }); draw(); return; }
      var b = e.target.closest('[data-ract]'); if (!b) return; var row = b.closest('.fm-r'), r = (st.l || []).filter(function (x) { return String(x.id) === row.dataset.id; })[0]; if (!r) return;
      if (b.dataset.ract === 'open') { open(r.post); return; }
      if (b.dataset.ract === 'delete' && !b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Tap again to delete'; setTimeout(function () { if (b.isConnected) { b.classList.remove('sure'); b.textContent = 'Delete ' + r.kind; } }, 3200); return; }
      b.disabled = true;
      (b.dataset.ract === 'delete' ? D.forumRemove(r.kind, r.target) : D.forumReportSet(r.id, 'dismissed')).then(function () { toast(b.dataset.ract === 'delete' ? 'Deleted' : 'Dismissed'); return get(); },
        function (e) { b.disabled = false; toast(D.say(e, 'Couldn’t do that')); });
    };
    return get();
  }
  function badge(box, l) { var n = l.filter(function (r) { return r.status === 'open'; }).length, sh = box.closest('.pz-sh'), tb = sh && sh.querySelector('[data-atab="rep"]'); if (tb) { if (n) tb.dataset.n = n > 99 ? '99+' : n; else delete tb.dataset.n; } }
  function openCount() { return D.forumReports().then(function (l) { return l.filter(function (r) { return r.status === 'open'; }).length; }, function () { return 0; }); }

  /* ---------- notifications: what others did with your posts and comments. A Forum pill in Notifications (index.html .annx .fmp),
     counted on the bell; Settings > Forum notifications turns each kind on or off (shpc_fmn, follows the account like the other settings).
     New = after the last time the pill was opened (shpc_fmseen). ---------- */
  var N = { list: [], timer: 0, busy: null };
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function nPrefs() { var o = {}; try { o = JSON.parse(lsGet('shpc_fmn') || '{}') || {}; } catch (e) {} return o; }
  var NOPT = { post: 1 };   /* (opt-in kinds, Ethan 2026-12-12: off until turned on, saved as 1; every other kind is on until turned off, saved as 0) */
  function nOn(k) { var v = nPrefs()[k]; return NOPT[k] ? v === 1 : v !== 0; }
  function nTypes() { return D.FORUM_NOTIF.filter(function (t) { return t[0] !== 'report' || D.forumMod(); }); }
  function nSeenAt() { return +lsGet('shpc_fmseen') || 0; }
  /* the Forum turned off for this person (Admin > People > Tools): no Forum pill, no count on the bell, no Settings rows */
  function fOff() { return !!(D.me() && D.toolOn && !D.toolOn('forum')); }
  function nPill() { var b = $('.annx .seg [data-t="fm"]'); if (b && b.hidden !== fOff()) { b.hidden = fOff(); if (window.__axThumb) try { window.__axThumb(); } catch (e) {} } }
  function nShown() { return fOff() ? [] : N.list.filter(function (x) { return nOn(x.kind); }); }
  function nCount() { var s = nSeenAt(); return nShown().filter(function (x) { return x.t > s; }).length; }
  function nTold() { nPill(); if (window.__annUnread) try { window.__annUnread(); } catch (e) {} var p = $('.annx .fmp'); if (p && !p.hidden) nPaint(); }
  function nLoad() {
    if (!D.me() || fOff()) { N.list = []; nTold(); return Promise.resolve([]); }
    if (N.busy) return N.busy;
    if (lsGet('shpc_fmseen') === null) lsSet('shpc_fmseen', String(Date.now()));   /* (a new device starts with nothing new) */
    N.busy = D.forumActivity().then(function (l) { N.busy = null; N.list = l; nTold(); return l; }, function () { N.busy = null; return N.list; });
    return N.busy;
  }
  var NV = { comment: ' commented on your post', reply: ' replied to you', post: ' shared a new post', report: ' reported something' };
  function nRow(x, seen) {
    var who = x.by ? esc(x.by.n) : '', on = x.snip ? 'comment' : 'post', head = x.kind !== 'up' ? '<b>' + who + '</b>' + NV[x.kind] :
      x.by ? '<b>' + who + '</b>' + (x.n > 1 ? ' and ' + (x.n - 1) + (x.n === 2 ? ' other' : ' others') : '') + ' upvoted your ' + on : '<b>' + x.n + (x.n === 1 ? ' upvote' : ' upvotes') + '</b> on your ' + on;
    return '<button type="button" class="fm-n' + (x.t > seen ? ' new' : '') + '" data-post="' + (+x.post || 0) + '" data-kind="' + x.kind + '">' +
      (x.by ? av(x.by, 'fm-nav') : '<span class="fm-nav fm-ni">' + ic(x.kind === 'up' ? 'up' : 'flag') + '</span>') +
      '<span class="fm-nt"><span class="fm-n1">' + head + '</span>' + (x.title ? '<span class="fm-n2">' + esc(x.title) + '</span>' : '') + (x.snip && x.kind !== 'post' ? '<span class="fm-n3">' + esc(x.snip) + '</span>' : '') + '</span>' +
      '<time>' + ago(x.t) + '</time></button>';
  }
  function nPaint() {
    var box = $('.annx .fmp'); if (!box) return; var l = nShown().slice(0, 80), seen = +box.dataset.seen || nSeenAt();
    box.innerHTML = l.length ? '<div class="fm-nl">' + l.map(function (x) { return nRow(x, seen); }).join('') + '</div>' :
      '<div class="fm-ne"><span class="fm-nei">' + ic('chat') + '</span><b>Nothing yet</b><small>Answers, replies and upvotes on your posts show up here.</small><button type="button" class="fm-pl" data-nopen>Open the Forum</button></div>';
  }
  function nSeen() { var box = $('.annx .fmp'); if (box) box.dataset.seen = String(nSeenAt()); lsSet('shpc_fmseen', String(Date.now())); if (window.__annUnread) try { window.__annUnread(); } catch (e) {} }
  function nGo(post, kind) {
    var ax = $('.annx.on .x');
    if (kind === 'report' && window.shpcGo) { if (ax) ax.click(); window.shpcGo('shp:reports'); return; }
    open(post || undefined); if (ax) setTimeout(function () { ax.click(); }, 60);   /* (the Forum first: inside an app the frame closes once nothing is open) */
  }
  /* Settings > Forum notifications: one switch per kind */
  function nSettings(box) {
    if (!box) return; var lab = box.previousElementSibling, me = D.me(); box.parentNode.hidden = !me || fOff(); if (!me || fOff()) return;
    box.innerHTML = pRow() + nTypes().map(function (t) { return '<button type="button" class="dlrow dlauto fm-sw" role="switch" aria-checked="' + nOn(t[0]) + '" data-fmn="' + t[0] + '"><span class="ot"><b>' + esc(t[1]) + '</b><span class="st">' + esc(t[2]) + '</span></span><span class="tg" aria-hidden="true"></span></button>'; }).join('');
    if (lab) lab.hidden = false; pPaint();
  }
  /* the push switch for this device (connect/push.js), above the kinds: they pick what comes, this says whether it reaches the lock screen */
  var PT = { on: 'On this device, even when the app is closed', off: 'Off on this device', ask: 'Tap to allow notifications on this device',
    denied: 'Blocked in Settings > Notifications > Smart Home Pros', home: 'Works in the Home Screen app' };
  function pRow() { var P = window.SHPPush; if (!P || !P.supported() && !/iPad|iPhone|iPod/.test(navigator.userAgent)) return '';
    return '<button type="button" class="dlrow dlauto fm-sw fm-push" role="switch" aria-checked="false" data-push><span class="ot"><b>Push notifications</b><span class="st">&nbsp;</span></span><span class="tg" aria-hidden="true"></span></button>'; }
  function pPaint(st) { var b = $('#stFm [data-push]'); if (!b) return; var go = function (s) {
      b.setAttribute('aria-checked', String(s === 'on')); b.setAttribute('aria-disabled', String(s === 'home' || s === 'none')); b.dataset.st = s;
      b.querySelector('.st').textContent = PT[s] || PT.off;
      var t = $('#stFm [data-ptest]'); if (s === 'on' && !t) b.insertAdjacentHTML('afterend', '<button type="button" class="dlrow dlauto fm-sw fm-pt" data-ptest><span class="ot"><b>Send me a test</b><span class="st">See how one looks</span></span></button>'); else if (s !== 'on' && t) t.remove(); };
    if (st) go(st); else window.SHPPush.state().then(go, function () { go('off'); }); }
  function pTap(b) { var P = window.SHPPush, s = b.dataset.st, tt = window.shpcToast || function () {}; if (!P || b.getAttribute('aria-busy')) return;
    if (s === 'home') return tt('Add Smart Home Pros to your Home Screen, then open it from there');
    if (s === 'denied') return tt('Turn them on in Settings > Notifications > Smart Home Pros');
    if (s === 'none') return;
    b.setAttribute('aria-busy', 'true');
    (s === 'on' ? P.off() : P.on()).then(function (r) { b.removeAttribute('aria-busy'); pPaint(r);
      if (s !== 'on') tt(r === 'on' ? 'Notifications are on' : r === 'denied' ? 'Turn them on in Settings > Notifications > Smart Home Pros' : 'Notifications are off'); },
      function () { b.removeAttribute('aria-busy'); pPaint(); }); }
  function nWire() {
    var ax = $('.annx'), st = $('#stFm');
    if (ax && !ax.dataset.fmn) { ax.dataset.fmn = '1';
      ax.addEventListener('axtab', function (e) { if (e.detail === 'fm') { nPaint(); nSeen(); nLoad(); } });
      ax.addEventListener('click', function (e) { var b = e.target.closest('.fmp .fm-n'); if (b) return nGo(+b.dataset.post, b.dataset.kind); if (e.target.closest('.fmp [data-nopen]')) nGo(0, ''); }); }
    if (st && !st.dataset.fmn) { st.dataset.fmn = '1';
      st.addEventListener('click', function (e) {
        var pb = e.target.closest('[data-push]'); if (pb) return pTap(pb);
        var tb = e.target.closest('[data-ptest]'); if (tb) { var tt = window.shpcToast || function () {}; tb.disabled = true;
          window.SHPPush.test().then(function (r) { tb.disabled = false; tt(r && r.sent ? 'Sent. It shows up in a few seconds' : 'Nothing sent. Turn notifications off and on again'); }, function () { tb.disabled = false; tt('Couldn’t send. Try again.'); }); return; }
        var b = e.target.closest('[data-fmn]'); if (!b) return; var p = nPrefs(), k = b.dataset.fmn, on = !nOn(k);
        if (NOPT[k]) { if (on) p[k] = 1; else delete p[k]; } else if (on) delete p[k]; else p[k] = 0; lsSet('shpc_fmn', JSON.stringify(p)); b.setAttribute('aria-checked', String(on)); nTold(); }); }
    nSettings(st);
  }
  function nStart() { nWire(); nLoad(); clearInterval(N.timer); N.timer = setInterval(function () { if (!document.hidden) nLoad(); }, 120000); }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && D.me() && N.timer) nLoad(); if (!document.hidden) pPaint(); });
  addEventListener('shppush-ready', function () { nSettings($('#stFm')); });
  addEventListener('shppush-change', function () { pPaint(); });
  addEventListener('storage', function (e) { if (e.key === 'shpc_fmn' || e.key === 'shpc_fmseen') { nSettings($('#stFm')); nTold(); } });   /* (another tab, or the account's copy arriving) */

  window.shpcForum = { open: open, close: close, isOpen: isOpen, reports: reports, openCount: openCount,
    notif: { start: nStart, load: nLoad, count: nCount, paint: nPaint, seen: nSeen, settings: nSettings } };
})();
