/* shp-backend.js — Pulse's server for the Smart Home Pros Dashboard.
   =====================================================================================================================
   THIS IS THE ONLY JAVASCRIPT FILE YOU WRITE. Copy this template to app/shp-backend.js (beside index.html) and fill in
   each method so it talks to Snowflake. Do not edit any other file under app/.

   index.html loads this file before connect/poc/shp-data.js. When window.SHPBackend exists, the Dashboard uses it for
   every read and write and never calls Supabase. When this file is missing, the Dashboard runs in demo mode (accounts
   and data kept in the browser): that is how Phase 1 proves the page renders before any server work.

   Rules for every method:
   - Return a Promise. Resolve with exactly the shape written below (field names are case-sensitive, lower case).
   - Reject with an Error whose .message is a short sentence a sales rep can read ("Not allowed", "That post is gone").
     The Dashboard shows .message as-is. Never reject with a raw SQL error.
   - Who is asking = the Snowflake session's current user. Never trust a user id sent from the page for access checks;
     enforce every rule in DATA_CONTRACT.md on the server (stored procedure, secure view or row access policy).
   - Timestamps: ISO 8601 strings in UTC ("2026-12-10T17:04:00.000Z"). Dates: "YYYY-MM-DD". Ids: as in the schema.
   - JSON columns (apps, watch, files, divs, hide, ord, v, info) go in and come out as real JSON (arrays/objects), not strings.
   - "row" below = a row of the table of that name in schema.snowflake.sql, all columns.

   How to reach Snowflake from here depends on how Pulse serves pages (Phase 0 in COCO_PROMPT.md decides):
   - a container service (SPCS) or any web server: fetch() to your own small API routes on the same origin;
   - Streamlit in Snowflake: see COCO_PROMPT.md, "If Pulse is Streamlit".
   Put that transport in ONE helper (call() below) so every method stays a thin mapping.
   ===================================================================================================================== */
(function () {
  'use strict';

  /* the one transport helper: POST { op, args } to the Pulse server, get JSON back. Replace the body to fit Pulse. */
  function call(op, args) {
    return fetch('api/shp/' + op, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(args || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.message || 'Something went wrong. Try again.'); return j.data; }); },
        function () { throw new Error('No connection. Check your signal and try again.'); });
  }
  function todo(name) { return function () { return Promise.reject(new Error(name + ' is not connected to Pulse yet')); }; }
  function no(msg) { return function () { return Promise.reject(new Error(msg)); }; }

  window.SHPBackend = {
    sso: true,   /* Pulse signs people in (Okta / Snowflake): the Dashboard hides email, password and sign-out controls */

    /* ---------------- 1. identity and people (Phase 2) ---------------- */
    /* restore(): the signed-in person's profiles row. On a first visit, create it (role 'rep', email + name from the
       Snowflake/Okta identity, division from Vivint's own data if Pulse has it, else 'corporate'), then return it.
       Resolve null only if this person must not use the Dashboard at all. A row with disabled=true is shown "removed". */
    restore: function () { return call('restore'); },
    /* rows(): admins and owners get every profiles row (all columns); everyone else gets the people view:
       [{ id, name, division, role, disabled, last_seen, avatar, created_at, reports_to, apps }] ordered by name
       (apps only for people in the caller's organization, else null) */
    rows: function () { return call('rows'); },
    /* update(id, patch): change one profile; resolve the updated row. patch keys can be: name, phone, badge, avatar,
       watch, role, apps, disabled. Server rules (enforce them, silently keeping the old value when not allowed):
       - anyone may change their own name, phone, avatar, watch; badge only while it is still '' (owners always);
       - only an owner changes role, apps, disabled, and never for themself; the founding owner stays owner;
       - role from the page is an override (saved in role_override); otherwise role and division come from Vivint's
         records in Pulse (DATA_CONTRACT.md, "Roles and divisions come from Vivint"); division is never written from here;
       - email, created_at, last_seen are never written from here. Reject 'Not allowed' if the row is not theirs and they are not an owner. */
    update: function (id, patch) { return call('update', { id: id, patch: patch }); },
    /* setApps(id, apps): a leader (for their organization) or an admin turns apps and Tools on or off; resolve the new apps
       object. Rules in DATA_CONTRACT.md ("setApps"); reject 'Not allowed' otherwise */
    setApps: function (id, apps) { return call('setApps', { id: id, apps: apps }); },
    signOut: function () { return Promise.resolve(); },   /* Pulse owns sign-out */

    /* not used inside Pulse (sign-in is Pulse's): keep these exactly as they are */
    signUp: no('Accounts come from Pulse sign-in'), signIn: no('Accounts come from Pulse sign-in'),
    verify: no('Not used in Pulse'), resend: no('Not used in Pulse'), reset: no('Not used in Pulse'), newPassword: no('Not used in Pulse'),
    checkPw: no('Not used in Pulse'), setEmail: no('Your email comes from Pulse sign-in'), setPassword: no('Your password is your Vivint sign-in'),

    /* ---------------- 2. announcements (Phase 3a) ---------------- */
    /* anns(): announcements rows this person may read, newest first, at most 100.
       Read rule: aud='all', or division = their division, or they wrote it, or they are admin/owner. */
    anns: function () { return call('anns'); },
    /* post(a): a = { aud: 'all'|'division', division, title, body, urgent, files? }; insert with author = current user;
       resolve the new row. Rule: admin/owner any; manager only aud='division' and their own division; rep never. */
    post: function (a) { return call('post', { a: a }); },
    /* annEdit(id, patch): any of title, body, urgent, aud, division, files; people with annall only; resolve the updated row */
    annEdit: function (id, patch) { return call('annEdit', { id: id, patch: patch }); },
    /* annDel(id): the author, or admin/owner; resolve anything */
    annDel: function (id) { return call('annDel', { id: id }); },
    /* upload(f): f is a File/Blob, or { blob, name, type } (photos arrive already shrunk) -> resolve a URL the page can show
       (<img src>, <a href>) to everyone allowed to read the post. Manager/admin/owner only.
       Starting point below: the file becomes a data: URL saved inside the post's files JSON (works with no stage, fine
       for photos under ~1 MB). Better later: put the bytes on a Snowflake stage and resolve a URL Pulse serves. */
    upload: function (f) { var b = f.blob || f; return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); };
      r.onerror = function () { rej(new Error('Couldn’t read ' + (f.name || 'that file'))); }; r.readAsDataURL(b); }); },

    /* ---------------- 3. calendar (Phase 3b) ---------------- */
    /* cals(): cal_events rows, oldest created first. Read rule: hides is set, or divs = [], or divs contains their
       division, or admin/owner. */
    cals: function () { return call('cals'); },
    /* calPost(a): a = { title, kind, s, e, st, et, divs, hides, org }; admin/owner anything, a leader only org = themselves; resolve the new row */
    calPost: function (a) { return call('calPost', { a: a }); },
    /* calEdit(id, patch): any of title, kind, s, e, st, et, divs, org, ann; people with calall any row, a leader the org rows they added */
    calEdit: function (id, patch) { return call('calEdit', { id: id, patch: patch }); },
    /* calDel(id): admin/owner any row, a leader the org rows they added */
    calDel: function (id) { return call('calDel', { id: id }); },
    /* calKey(): the person's private calendar feed key, or null (no organization events in the feed) */
    calKey: function () { return Promise.resolve(null); },

    /* ---------------- 9. permissions (Admin > Permissions, DATA_CONTRACT.md section 9) ---------------- */
    /* perms(): perm_rules rows { feature, scope, allowed, updated_at, updated_by }: every role:/div: row, and user:<id> rows only the person's own (admins and owners: all) */
    perms: function () { return call('perms'); },
    /* permSet(feature, scope, on): true/false upserts, null deletes; owners only (server-enforced) */
    permSet: function (f, scope, on) { return call('permSet', { feature: f, scope: scope, on: on }); },

    /* ---------------- 4. social media library (Phase 3c) ---------------- */
    socs: function () { return call('socs'); },                        /* social_posts rows, newest first, max 300; everyone reads */
    socPost: function (a) { return call('socPost', { a: a }); },       /* a = { lib: 'recruit'|'sell', caption, files }; admin/owner; resolve the new row */
    socDel: function (id) { return call('socDel', { id: id }); },      /* the author or an owner */
    socLay: function () { return call('socLay'); },                    /* resolve { recruit: { hide: [], ord: [] }, sell: { hide: [], ord: [] } } (missing libs may be left out) */
    socLaySave: function (lib, o) { return call('socLaySave', { lib: lib, hide: o.hide || [], ord: o.ord || [] }); },   /* admin/owner; upsert by lib */
    socShare: function (a) { return call('socShare', { a: a }).catch(function () {}); },   /* a = { act: 'share'|'save'|'copy', lib, k, th, cap }; never rejects */
    socStats: function (days) { return call('socStats', { days: days || 30 }).catch(function () { return []; }); },   /* see DATA_CONTRACT.md */
    doorStats: function (days) { return call('doorStats', { days: days || 7 }).catch(function () { return null; }); },   /* Door counter totals per person; see DATA_CONTRACT.md */

    /* ---------------- 5. usage, insights, settings, feedback (Phase 3d) ---------------- */
    events: function (list) { return call('events', { list: list }); },        /* list = [{ u, a, t }] Dashboard taps; insert into usage (user = current user, ignore u) */
    usageRows: function () { return call('usageRows'); },                     /* [{ u, d: 'YYYY-MM-DD', a, n }] see DATA_CONTRACT.md */
    insights: function (days) { return call('insights', { days: days }); },  /* the object described in DATA_CONTRACT.md */
    track: function (rows, batch) { return call('track', { rows: rows, batch: batch }); },   /* app time and sections; see DATA_CONTRACT.md */
    prefGet: function (k) { return call('prefGet', { k: k }); },              /* user_prefs v for (current user, k), or null */
    prefSet: function (k, v) { return call('prefSet', { k: k, v: v }); },     /* upsert user_prefs (current user, k) = v */
    feedback: function (row) { return call('feedback', { f: row }); },        /* insert a feedback row; see DATA_CONTRACT.md */

    /* ---------------- 6. forum (Phase 3e) ---------------- */
    fmList: function () { return call('fmList'); },                     /* { posts: forum_posts rows newest first max 300, votes: [{ kind, target, v }] of the current user } */
    fmThread: function (id) { return call('fmThread', { id: id }); },    /* { post: row|null, comments: forum_comments rows of that post oldest first, votes: as above } */
    fmPost: function (row) { return call('fmPost', { row: row }); },     /* row = { topic, title, body }; resolve the new row */
    fmComment: function (row) { return call('fmComment', { row: row }); },   /* row = { post, parent?, body }; resolve the new row */
    fmVote: function (kind, id, v) { return call('fmVote', { kind: kind, id: id, v: v }); },   /* v = 1 | -1 sets, 0 removes the current user's vote */
    fmDel: function (kind, id) { return call('fmDel', { kind: kind, id: id }); },   /* the author, or admin/owner; else reject "You can’t delete that" */
    fmReport: function (o) { return call('fmReport', { o: o }); },       /* o = { kind, target, reason, note } */
    fmReports: function () { return call('fmReports'); },                /* manager/admin/owner: forum_reports rows newest first max 300 */
    fmReportSet: function (id, status) { return call('fmReportSet', { id: id, status: status }); },   /* manager/admin/owner; status 'dismissed' or 'open' (reopen); 'removed' is set only when the post or comment is deleted */

    /* ---------------- 7. personal contacts (Contacts > Customers / Prospects / Recruits) ---------------- */
    pcPull: function (since) { return call('pcPull', { since: since || null }); },   /* the current user's personal_contacts rows with synced_at > since (all when null), oldest first, max 1000 */
    pcPush: function (rows) { return call('pcPush', { rows: rows }); },             /* upsert by id, owner = current user (refuse someone else's id), synced_at = now; see DATA_CONTRACT.md 7 */
    fmVoters: function (kind, id) { return call('fmVoters', { kind: kind, id: id }); },   /* admin/owner: [{ user_id, v, created_at }] newest first; others [] */
    fmActivity: function () { return call('fmActivity'); },              /* see DATA_CONTRACT.md */
    fmUser: function (uid) { return call('fmUser', { uid: uid }); }      /* { posts: their forum_posts newest first max 100, comments: [{ id, score, post }] } */
  };
})();
