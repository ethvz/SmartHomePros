# Dashboard data contract

Every read and write in the Dashboard goes through one object, `window.SHPBackend`, defined in `app/shp-backend.js`
(start from `shp-backend.template.js`). This file says what each method must return and which rules the **server** must
enforce. The page also hides buttons by role, but that is only for looks: a rule that is not enforced on the server is
broken.

Tables are in `schema.snowflake.sql`. "Current user" means the person signed in to SmartHome Pros, as Snowflake knows them (identity from the SPCS ingress,
e.g. the `Sf-Context-Current-User` header), never an id the page sends.

## Roles and divisions

| role | level | in short |
|---|---|---|
| `rep` | 0 | every new person |
| `manager` | 1 | MGMT Group Leader: leads reps |
| `director` | 1 | Area Director: the MGMT Group Leader who runs the office |
| `srmanager` | 1 | Sr Manager: leads managers and area directors |
| `regional` | 1 | leads managers and sr managers |
| `srregional` | 1 | Sr Regional: leads regionals |
| `partner` | 1 | leads regionals and sr regionals |
| `admin` | 2 | sees and manages everyone |
| `owner` | 3 | admin + changes people's role, apps and access |

Seniority: rep < manager < director < srmanager < regional < srregional < partner < admin < owner (Fast Recruit's path to
progression). The levels above manager are earned, so not every organization has each one: a manager may report
straight to a regional, a regional straight to a partner. "Level" is what the role may do: every rank from manager to
partner is a leader (level 1). A leader looks after their whole **organization**: everyone under them in `reports_to`, at
every level, not just the people who report to them directly. A leader nobody reports to yet keeps the day-one view: their
own division (reps only on the People list and Map). Call this set "who I see" below.

Divisions (`profiles.division`): `evolution`, `puma`, `coalition`, `triumph`, `corporate`.

### Roles and divisions come from Vivint

Vivint's employee data is in Snowflake (the same tables Pulse reads), so people are not sorted by hand.
- **Division** comes from Vivint's records and maps to one of the five ids above. Anyone not in a sales division is
  `corporate`.
- **Role** comes from the person's job at Vivint through a mapping table, `role_map` (see `schema.snowflake.sql`). The
  table matches Vivint job titles (or job codes) to `rep`, `manager`, `director`, `srmanager`, `regional`, `srregional` or `partner`
  (Fast Recruit's path to progression: Sales Rep, Team Lead, MGMT Group Leader, Area Director, Senior Manager, Regional,
  Sr Regional, Partner. Sales Rep and Team Lead → `rep`, MGMT Group Leader → `manager`, Area Director → `director`). Coco drafts it from the titles actually in Vivint's employee data in Snowflake, and Ethan
  confirms it before Phase 2 is signed off. A title that is not in the table counts as `rep`.
- **Reports to** (`profiles.reports_to`, the profile id of the person's direct leader) comes from Vivint's org chart
  (the supervisor field in Vivint's employee data in Snowflake), refreshed on every visit like division and role. It is
  never typed in the app: the beta's Reports to picker in Admin > People is for testing only and is hidden when
  `window.SHPBackend` exists. A leader whose own leader is not in the app gets `null`.
- **Rank** (`profiles.rank`) is always the person's sales rank from Vivint (`rep` to `partner`), even when they also hold an app
  power, so an owner can also be an Area Director with an organization under them (Ethan is both). `role` is the
  effective value the page acts on: the app power if they have one, otherwise the rank. `rows()` and `restore()` return both.
- **Admin and owner are this app's own jobs, not Vivint titles.** They are given in the app by an owner (Admin > people),
  saved in `profiles.role_override`, and they survive the daily refresh. Ethan is the founding owner.
- The role the page sees is `role_override` if it is set, otherwise the Vivint-based role.
- `disabled` stays the app's own switch. Also treat someone who has left Vivint, per Vivint's employee data in Snowflake, as `disabled`.
The founding owner is Ethan. Seed his `profiles` row with `role = 'owner'`, `promoted = false`. That row always stays
owner and is never disabled.

## 1. Identity and people

**`restore()` → profiles row.** Returns the current user's row. SmartHome Pros signs people in with Snowflake / Okta, so:
- `profiles.id` is the person's stable Okta-backed identity from the SPCS ingress (the Snowflake user/login name or Okta
  user id, whichever the ingress reliably gives), never something the page sends.
- `profiles.email` is their Vivint email from Okta, lower case. The current app only allows Vivint emails
  (`@vivint.com`, `@smarthomepros.com`), so existing accounts match Okta people by email.
- On a first visit, create the row. Fill in `name`, `email`, `phone`, `badge`, `division` and `role` from Vivint's own
  employee data in Snowflake (see **Roles and divisions come from Vivint** below). Only if there is no record for the person:
  `role = 'rep'`, `division = 'corporate'`, the rest `''`.
- On **every** visit, refresh `division` and the Vivint-based role from Vivint's records, so a promotion or transfer at
  Vivint shows up the next time the person opens the Dashboard.
- If a row with the same email already exists (carried over from the current app), use that row; do not make a second one.
- Returns `null` only for someone who must never see the Dashboard. A row with `disabled = true` shows the "your access
  was removed" screen.

**`rows()`**
- Admins and owners get every `profiles` row, all columns.
- Everyone else gets only `id, name, division, role, disabled, last_seen, avatar, created_at, reports_to, apps, rank`, with no email or phone.
  `apps` is filled in only for people in the caller's organization (everyone under them in `reports_to`); for anyone else it is `null`.
- Ordered by name.

**`update(id, patch)` → the updated row.** Mirrors the `shp_guard` rules:
- You may change your own `name`, `phone`, `avatar` and `watch`. Your `badge` only while it is still `''`; an owner can
  always change it.
- `role` from the page is an **override**, set by an owner in Admin: save it in `role_override` (or clear it when it
  matches the Vivint role), and return the effective role (see below). `division` is never written from the page.
- Only an owner changes `role`, `apps` or `disabled` here, and never on their own row. Otherwise those keys silently keep
  their old value. (Leaders and admins change `apps` through `setApps` below.)
- If the founding owner's row (`role = 'owner'` and `promoted = false`) is changed, it stays `role = 'owner'` and
  `disabled = false`.
- `promoted` is `true` when an owner makes someone else owner.
- `email`, `created_at` and `last_seen` are never written from the page. `last_seen` is set by the server from real use
  (see `track` and `events`).
- A row that isn't yours, unless you are an owner: reject with `Not allowed`.
- `avatar` is a `data:image/jpeg;base64,…` string under 150 KB. A backend may send `avatar_v` (a short fingerprint of the photo,
  `''` when there is none) in place of `avatar` in lists; the page then asks `people_avatars` (`id, avatar, avatar_v`) only for
  photos it has not kept yet. Rows that carry `avatar` are used as they come.
- `watch` is a JSON array of profile ids.
- `apps` is a JSON object, `{ "pitch": true, "recruit": true, "pulse": true, "book": true }`.
  It also holds the Tools, each on unless set to `false`: `cal` (Calendar), `calls` (Contacts), `forum` (Forum), `doors`
  (Door counter). An owner sets them per person in Admin > People > Apps and Tools (leaders and admins too, through `setApps`); a Tool that is off leaves that person's side bar,
  menus, Dashboard widgets, search and Forum notifications. In Pulse these could come from Vivint role data instead.

**`setApps(id, apps)` → the person's new `apps` object.** Leaders and admins turn apps and Tools on or off:
- Allowed when the caller is an admin and the person is below admin, or the caller is a leader (manager to partner) and the
  person is in their organization (under them in `reports_to`, at any level) and below admin. Never your own row.
  Otherwise reject with `Not allowed`. (Owners use `update`.)
- Only the keys `home pitch recruit pulse book cal calls forum doors rec` with `true`/`false` values change; merge them into
  the saved `apps` and ignore anything else. Nothing else on the row changes. Role, Reports to and Remove access stay owner-only.

**Not used in SmartHome Pros:** `signUp`, `signIn`, `verify` (the beta's sign-in: email + emailed code, no passwords). Older
templates also carry `resend`, `reset`, `newPassword`, `checkPw`, `setEmail`, `setPassword`: the page no longer calls them. Keep them exactly as in the template: they reject with a sentence. `signOut` resolves and does nothing.
`sso: true` hides email, password and sign-out in the page.

## 2. Announcements: table `announcements`

**`anns()`**
- Returns rows the current user may read, newest first, at most 100.
- They may read a row when `aud = 'all'`, or `aud = 'division'` and `division` is their division, or `aud = 'team'` and
  they are in the author's organization (under the author in `reports_to`, at any level), or they are the author, or they
  are admin/owner. (Also gated by the Announcements permission, `ann`.)

**`post(a)` → new row**
- `a = { aud, division, title (1–120), body (1–2000), urgent, files? }`, and `author` = current user.
- Who may post: admin or owner anything; a leader (manager to partner) only `aud = 'team'` with `division = null`
  ("My organization"); a rep never. Posting needs `ann` and `annpost` switched on.
- `aud = 'all'` is a company-wide post: the page shows it from "Smart Home Pros", never the author's name.
- `files` is a JSON array of `{ n: name, u: url, ty: mime type, sz: bytes }`.

**`annEdit(id, patch)` → updated row.** `patch` has any of `title`, `body`, `urgent`, `aud`, `division`, `files` (same rules as
`post`; a field left out stays as it is). Only people with `annall` (Manage all announcements: admins and owners to start). That switch
also lets someone post to everyone or any division, and read, delete and restore every announcement.

**`annDel(id)`.** The author, or an admin or owner.

**`upload(f)` → URL**
- Managers, admins and owners only.
- `f` is a File or Blob, or `{ blob, name, type }`.
- The template's starting point returns a `data:` URL. Moving to a Snowflake stage later is fine, as long as everyone
  who can read the post can load the URL.

## 3. Calendar: table `cal_events`

The season's built-in events live in the page (`connect/cal-base.json`). Rows here add events, or hide a built-in one
(`hides` = that event's key).

**`cals()`**
- Returns rows the current user may read, oldest created first.
- They may read a row when `hides` is set, or they are admin/owner, or `org` is null and (`divs = []` or `divs` contains
  their division), or `org` is set and they are that leader or in that leader's organization.

**`calPost(a)` → new row**
- `a = { title (≤120), kind, s, e (dates), st, et ('HH:MM' or null), divs (array), hides (string or null), org (id or null) }`.
- Admins and owners anything. A leader (manager to partner) with Calendar > Add to calendar (`caladd`) on only
  `org` = themselves, `divs = []`, no `hides` ("My organization").
- Rows carry `author` and `org` back (the page shows "<first name>'s organization" and lets the author edit their own).

**`calEdit(id, patch)` → updated row.** `patch` has any of `title, kind, s, e, st, et, divs, org, ann`. The row keeps its id and author.
People with `calall` (Manage the whole calendar: admins and owners to start) any row; a leader only the `org` rows they added, and
`org` stays themselves. `calall` also gives what this section says admins and owners may do with events.

**`ann`** (a column on `cal_events`, id or null): the announcement this date came with. `calPost` may set it, `cals()` returns it. The page
uses it to change, delete and restore an announcement together with its dates.

**`calDel(id)`.** Admins and owners any row; a leader the `org` rows they added. Reject with a sentence otherwise.

**`calKey()` → string or null.** The person's private calendar feed key (made on first ask). The public feed (`shp-ics`)
takes it as `?k=` and then also lists the `org` events of every leader above that person. SmartHome Pros may return
`null` and keep the feed without organization events until it has its own feed.

## 4. Social media library

**`socs()`.** `social_posts` rows, newest first, at most 300. Everyone reads them.

**`socPost(a)` → new row**
- `a = { lib: 'recruit'|'sell', caption (≤2000), files }`.
- Admins and owners only.

**`socDel(id)`.** The author or an owner.

**`socLay()`.** Returns `{ <lib>: { hide: [], ord: [] } }` built from `social_layout`. Everyone reads it.

**`socLaySave(lib, {hide, ord})`.** Upsert by `lib`, setting `updated_at`. Admins and owners only.

**`socShare(a)`**
- Inserts into `social_shares`: `a = { act: 'share'|'save'|'copy', lib, k, th, cap }`, with `user_id` = current user.
- It never rejects.

**`socStats(days)`**
- Leaders (who they see: their organization, or their division until anyone reports to them), admins and owners (everyone); everyone else gets `[]`.
- Covers the last `days` days and returns one object per `k`:
  - `{ k, lib, th, cap, shares, saves, copies, total, last, who }`
  - `who` is `[{ u, name, sh, n, last }]`.
- Sorted by `shares`, then `total`, both descending.

## 5. Usage, insights, settings, feedback

**`events(list)`**
- `list = [{ u, a, t }]` are Dashboard taps. Insert one `usage` row each: `user_id` = current user (ignore `u`), `a`
  (≤40 chars), `t` (ISO time).
- Also set the current user's `profiles.last_seen = now()`.

**`usageRows()`**
- Covers the last 31 days, grouped by user, day (America/Denver) and `a`.
- Returns `[{ u: user_id, d: 'YYYY-MM-DD', a, n: count }]`.
- Admins and owners see everyone; leaders who they see (their organization, or their division until anyone reports to them); everyone else only themself.

**`track(rows, batch)`**
- Records app time and sections into `usage_daily`, a running total per `(user_id, day, app, kind, k)`.
- `rows = [{ day: 'YYYY-MM-DD', app: 'home'|'pitch'|'recruit', kind, k, ms, n }]`, at most 500 rows.
- `batch` is an id: if this user already sent this batch (kept in `usage_batches` for 30 days), do nothing. Requests get
  retried, so a batch must never count twice.
- Skip a row when:
  - its `day` is more than 14 days ago or more than 1 day ahead, or
  - its `app` is not one of the three above, or
  - its `kind` is not one of: `time sec flow sess open hour tap err scr ver crash cscr cver`.
- Cap `k` at 80 characters, `ms` at 0–21,600,000 and `n` at 0–5000, then add `ms` and `n` to that row's totals.
- If any `time` row with `ms > 0` is for today or yesterday, set `profiles.last_seen = now()`.

**`doorStats(days)` → `[{ u, doors, inst, upg, days, last }]`** (Door counter card in Insights; Supabase rpc `shp_doors_insights`)
- Same visibility as `insights`: admins and owners everyone; managers their division; everyone else only themself.
- Reads each person's saved Door counter (`user_prefs` k = `'doors'`, `v.days['YYYY-MM-DD'] = { s: {knocked: n, ...}, inst, upg }`)
  for the last `days` days (America/Denver today, 1–365). `doors` = the sum of `s` without `nosolicit` / `vacant`.
- `days` = days with anything logged, `last` = the latest such day. Leave out people with nothing logged; sort by `doors` desc.
- With Pulse door data this can come from the real knock / sale records instead. Resolve `null` if unavailable (the card then
  shows team totals from the `dc:` taps below).
- How the counter is used comes from `track`: `kind='tap'`, `app='home'`, `k` = `dc:doors+` / `dc:doors-`, `dc:inst±`, `dc:upg±`,
  `dc:row±` (n = the amount), `dc:pill+` (minimized), `dc:viapill+` (changes from the pill); opening it is `kind='sec'`,
  `k='Door counter'`.

**`insights(days)` → one object**
- Visibility: admins and owners see everyone; leaders their organization (or their division until anyone reports to them); everyone else only themself.
- "Today" is America/Denver; the range is the last `days` days (1–365).
- Every list is a JSON array:
  - `users`: `[{ u, today, week, total, rng, rdays, first, days30, sess30, apps: {app: ms}, last }]`, from `kind='time'`
    rows. `week` starts Monday.
  - `apps`: `[{ a, ms, opens, users }]`
  - `secs`: `[{ a, k, n, ms, users }]`, at most 400
  - `flow`: `[{ k, n, users }]`
  - `taps`: `[{ k, n, users }]`
  - `devs`: `[{ k, n, users }]` (`kind='sess'`)
  - `hours`: `[{ k, ms }]`
  - `daily`: `[{ d, ms, users }]`, last 30 days, ascending
  - `errs`: `[{ a, k, n, users }]`, at most 30; admins and owners only, else `[]`
  - `sess`: a number
  - `scr`, `crash`, `cscr`: `[{ k, ms?, n, users }]`
  - `dmix`: `[{ u, k, ms, n }]`, `kind='scr'` per person and screen with the orientation dropped (`'iPad 820x1180'`,
    `'Duo 669x867'`), at most 5000
  - `ver`, `cver`: `[{ a, k, ms?, n, users }]`
  - `fbc`, `fbs`: crash feedback summaries for admins and owners (may be `[]` at first)
  - `today`: `'YYYY-MM-DD'`

**`prefGet(k)` → `v` or `null`; `prefSet(k, v)`.** Read and upsert `user_prefs` for (current user, `k`). `k` is at most
40 characters; `v` is JSON.
- Key `settings` holds the person's Dashboard settings, so they follow them to every device.
- Key `fr_flows` holds Fast Recruit's custom flows.
- Key `doors` holds the person's Door counter (`connect/doors.js`): `{ v: 1, t, goals: { doors, inst, upg }, rows: [{ id, l }], flags, days: { 'YYYY-MM-DD': { t, n, s, inst, upg, g } } }`,
  the last 400 days. Every number is tapped in by the rep for now; Street Genie / install data can fill it later.
- There is no Recorder: it was removed at Vivint Legal's request (Dec 13 2026) and must not be ported. Any `rec` key left in
  `apps` is ignored.

**`feedback(row)`**
- Inserts into `feedback`. `row` has:
  - `kind`: `idea|bug|content|other|crash`
  - `body`: required unless `kind` is `crash`; at most 4000 characters
  - `app`, `place`, `model`, `device`, `screen`, `orientation`, `version`: short strings
  - `info`: a JSON object, cut to 30 KB
  - `sig`: a crash signature
- Stamp `author`, `name`, `email`, `role` and `division` from the current user's profile, not from `row`.
- At most 30 per person per hour; drop the rest quietly.
- A `crash` with the same `sig` as a `new` or `working` row adds 1 to that row's `n` and updates `last_at` instead of
  inserting.
  It also replaces `info.last` with the new report's `info` and, when that has an object `info.hit` under 2.5 KB (the app
  closing by itself: when, device, page, how the page came back, what the live 3D held), appends it with `at` (server time) to
  `info.hits`, keeping the newest 40 (2026-12-29, `supabase/crash-hits.sql`).

## 6. Forum

(Not in the live app since Dec 29 2026; it lives on the Dev Branch. Nothing calls these methods in the live app, so a port of the live app can skip them.)

Tables: `forum_posts`, `forum_comments`, `forum_votes`, `forum_reports`. Everyone signed in reads, posts, comments, votes
and reports.

**`fmList()`.** Returns `{ posts, votes }`:
- `posts`: newest first, at most 300.
- `votes`: the current user's own `[{ kind, target, v }]`.

**`fmThread(id)`.** Returns `{ post, comments, votes }`:
- `post`: the row, or `null`.
- `comments`: that post's comments, oldest first.
- `votes`: as in `fmList`.

**`fmPost({ topic, title, body })` → new row**
- `topic` is one of `general|sales|recruiting|products|wins`.
- `title` is 3–140 characters after trimming; `body` is at most 4000.
- The server sets `author` = current user, `score = 0`, `comments = 0` and `created_at = now()`.
- Limit: 30 posts per person per day, else reject with `That is a lot of posts for one day. Try again tomorrow.`

**`fmComment({ post, parent?, body })` → new row**
- `body` is 1–2000 characters. Limit: 300 comments per person per day.
- If the post is gone, reject with `That post was removed`. If `parent` is gone or on another post, reject with
  `That comment was removed`.
- One level of replies: if `parent` is itself a reply, store that reply's own parent instead.
- Add 1 to the post's `comments`.

**`fmVote(kind, id, v)`**
- `v = 1` or `-1` upserts the current user's vote; `v = 0` deletes it.
- Move the target's `score` by the difference.
- If the target is gone, reject with `That was removed`.

**`fmDel(kind, id)`**
- Allowed for the author, or an admin or owner. Managers may not delete other people's posts or comments.
- Otherwise reject with `You can’t delete that`.
- Deleting a post also deletes its comments.
- Also delete the votes on what was deleted. Set its open reports (and, for a post, open reports under it) to
  `status = 'removed'` with `handled_by` and `handled_at`.
- Deleting a comment lowers the post's `comments` (never below 0).

**`fmReport({ kind, target, reason, note })`**
- `reason` is one of `profanity|inappropriate|false|other`; `note` is at most 500 characters.
- The server fills in `post` (the post it is on), `about` (its author) and `snap` (its words now, at most 600
  characters).
- One open report per person per thing; at most 50 per person per day.

**`fmReports()`.** Managers, admins and owners: rows newest first, at most 300.

**`fmReportSet(id, status)`**
- Managers, admins and owners. `status` is `dismissed` or `open` (reopen).
- Set `handled_by` and `handled_at` to the current user and now, or to null when reopening.
- `removed` is never set here.

**`fmVoters(kind, id)`.** Admins and owners get `[{ user_id, v, created_at }]`, newest first. Everyone else gets `[]`.
Only admins and up may see who voted.

**`fmActivity()`.** The last 21 days of things others did with the current user's posts and comments.
- Returns at most 150 rows of `{ kind, at, actor, post, title, snip, n }`, newest first.
- `reply`: someone replied to their comment.
- `comment`: someone commented on their post, but not as a reply to the user's own comment.
- `up`: upvotes on their post, and separately on each comment, grouped.
  - `n` = the number of upvotes; `actor` = the latest upvoter for admins and owners, `null` for everyone else.
  - On a comment, `snip` is the comment's first 160 characters.
- `post`: every new post by others.
- `report`: open reports by others, for managers, admins and owners only.
- Rows never include the user's own actions.

**`fmUser(uid)`.** Returns `{ posts, comments }`:
- `posts`: that person's posts, newest first, at most 100.
- `comments`: `[{ id, score, post }]`, at most 2000.

### 6a. Forum push notifications (optional): `pushKey`, `pushSave`, `pushDrop`, `pushTest`

The beta sends notifications to the lock screen (the Forum's, on the Dev Branch, and the morning What's new summary) with Web Push (`connect/push.js`, `sw.js`, Supabase function
`supabase/functions/shp-push`, tables `push_subs` / `push_sent` / `push_keys` in `connect/poc/supabase.sql`). A backend that
leaves these four methods out simply has no push: the Settings switch and the one-time "Turn on notifications" offer stay hidden.

- **`pushKey()`** -> the server's public VAPID key (base64url, 65 raw bytes). Keep one key pair for good: a new one ends every
  device's subscription.
- **`pushSave({ kind, endpoint, p256dh, auth, ua })`.** Store this device's subscription for the current user. `kind` is `web`
  today (`endpoint` is the push service URL). The native app later sends `kind: 'apns'` with the device token in `endpoint`.
  The same endpoint signed in by someone else moves to them. At most 10 devices a person (drop the oldest).
- **`pushDrop(endpoint)`.** Remove it (switch turned off, or sign-out: called with the token in hand, before the session ends).
- **`pushTest()`** -> `{ sent }`. One "Notifications are on" message to the current user's own devices.

Sending (server side, after each row is saved; once per event, only while it is under 10 minutes old):
- New comment: `reply` to the parent comment's author; `comment` to the post's author unless they also wrote the parent.
- New post: `post` to everyone else. Report: `report` to managers and up, not the reporter.
- Upvote (a vote that becomes +1): `up` to the author; one push per voter and target; the voter is named only to admins and up.
- Skip people who are disabled, have the Forum turned off (`apps.forum = false`), or turned that kind off: settings key
  `shpc_fmn` (JSON, `{"up":0}` = upvotes off; new posts are opt-in, `{"post":1}` = on) inside user_prefs `settings`.
- Message: `{ title, body, post, kind, tag }`. The page's service worker shows it and a tap opens
  `index.html?pick&fpost=<post>` (reports: `&fgo=reports`).
- New feedback (2026-12-18, `supabase/feedback-push.sql`): a Feedback form row (idea / bug / content / other, never `crash` or an
  automatic Return check with `info.returnCheck`) or a new page comment: kind `fb` to admins and owners whose `fbpush` permission
  is on (it starts off for every rank and the Admins column: owners only) and who haven't set settings key `shpc_fbpush` to `'0'`;
  never to the person who wrote it. `go` is `shp:feedback` (the form list) or `shp:cm` (Notifications > Feedback); a tap opens
  `index.html?pick&wngo=<go>`.
- **Pulse plan:** keep these four methods on the new host; send with the same rules from a Snowflake task or an SPCS job.
  Web Push needs the page's own domain and service worker (the Dashboard's `sw.js` is registered on github.io only today:
  register it on the new domain too). The native app replaces Web Push with APNs behind the same `pushSave` call.

## 7. Personal contacts (Contacts > Customers / Prospects / Recruits)

Table: `personal_contacts` (`schema.snowflake.sql`; Supabase's copy is in `connect/poc/supabase.sql`). Each rep's own
customers, prospects and recruits: name, phone, email, home address, notes. **Only the owner of a row reads or writes it.**
Managers, admins and owners do not see other people's contacts.

The page keeps its own copy on the device (`connect/contacts.js`, works offline) and syncs both ways:

**`pcPull(since)`** → the current user's rows, oldest `synced_at` first (the page asks from a few seconds before the last
row it saw, so a row written slowly is not missed), at most 1000, only `synced_at > since` (or all of
them when `since` is null). Include rows with `deleted = true` so other devices remove them too.

**`pcPush(rows)`** → upsert by `id` (the device makes the id, a UUID). For each row:
- `owner` is always the current user. A row whose `id` belongs to someone else is refused, not overwritten.
- `kind` is `customer`, `prospect` or `recruit`; `source` is `manual`, `import` or `sale`.
- Keep `updated_at` as sent (the device's edit time). The newer edit wins: when the stored row's `updated_at` is later than
  the one sent, skip that row (no error). Set `synced_at` to the server's
  own now on every insert and update. Never change `owner` or `created_at` on an update.
- Lengths: name 120, phone 40, email 200, address 300, notes 4000, ext_id 80.

**Customers from sales (later, not built yet).** When a sale closes in Vivint's data, insert a row for the rep who sold it:
`kind = 'customer'`, `source = 'sale'`, `ext_id` = the Vivint account id, name / phone / email / service address from the
account, `id` = a new UUID, `updated_at = synced_at = now`. Insert once per (`owner`, `ext_id`): if that pair is already
there, do nothing (the rep may have edited it). Nothing changes in the page: the next `pcPull` brings it to the rep's
devices, and the card shows a "Sale" tag. Decide with Ethan whether the customer's details are copied in or read live
from the account.

The address lookup (Use my location) calls OpenStreetMap's public Nominatim from the device. Its policy allows a moderate
number of users; company-wide, point it at a Vivint geocoder instead (`connect/contacts.js`, search for `nominatim`).

## 8. Rep locations (Admin > People): table `rep_locations`

A rep's general location: `user_id`, `city`, `state` (2 letters), `at` (server time). The device matches its own Location
fix to the nearest US city of 15,000+ people (`connect/cities.json`) and sends only city and state; coordinates never leave
the device. It sends only when the app already has the Location permission, and removes the row when the rep turns off
Settings > Share my city (`shpc_locoff`) or turns Location off. Readers: the rep, leaders for everyone in their organization
(or their division's reps until anyone reports to them), admins and owners everyone (`shp_leads` in supabase.sql). Backend hooks:

- `SHPBackend.whereSet(row)`: `{ city, state }` upserts the signed-in person's row; `null` deletes it. Resolve when done.
- `locs()` (on the object `SHPData` uses as its backend): rows `{ user_id, city, state, at }` this person may read.

Without `whereSet` the page sends nothing. In Pulse, the rep's office or market from Vivint data may be a better source.

## 9. Permissions (Admin > Permissions): table `perm_rules`

What each role and each division sees, switched by owners in the app so nobody needs a code change. One row per switch an
owner moved off its default: `feature` (a key from `FEATS` in shp-data.js: the app keys `home pitch recruit pulse book`, the Feedback keys `fb` (the form) `comments` (page comments) `editmode` (Send to Claude; off for every rank and the Admins column to start), the Tool
keys `cal calls forum doors rec`, `ann` (announcements), `annall` / `calall` (manage every announcement / the whole calendar; off for every rank, on for admins), feature keys inside them (`fp3d` 3D Home, `fppv` PreView, `fpbe` Bird's-eye
view, `fpsoc` / `frsoc` each app's Shareable content, `frsoon` Fast Recruit's coming-soon sections, `caladd` Add to calendar, `annpost`
post announcements, `fmpost` post and comment, `fmdel` delete other people's posts and comments, `rcalc`; the old `fpx` still counts for
`fppv` and `fpbe` until they have their own rows), and page keys `fp_<page>` / `fr_<section>`, at most 24 characters), `scope`
(`role:<role>`, `div:<division>`, or `user:<person id>` = that one person's own setting, which wins over their rank and division),
`allowed` (boolean), `updated_at`, `updated_by` (server-set). No row = the default (on, unless the feature's `off:` in FEATS says otherwise).

- `perms()` → every row `{ feature, scope, allowed, updated_at, updated_by }`: every role and division row, but `user:` rows only
  the person's own (admins and owners: all).
- The server checks the switches that guard writing (supabase.sql `shp_perm`): `fmpost` to post or comment, `fmdel` to delete
  someone else's post or comment (Managers and up to start; everyone deletes their own), `ann` to read announcements and `annpost`
  to post one (every rank but Rep to start). The Snowflake port needs the same checks on its own write calls.
- `permSet(feature, scope, on)`: `on` true/false upserts the row; `null` deletes it (back to the default). **Owners only**,
  enforced on the server; reject anyone else with "Only owners can change permissions".

The page works out what a person sees: role allows AND division allows AND the person's own `apps` switch is on; owners
(the effective role, so not while an owner is viewing as another role) always see everything. In Pulse the role and division
are the Vivint-based ones from section 1, so these rules carry over unchanged. Without `perms` the page shows every feature.

## 10. Resources page (Dashboard menu > Resources): table `resources`

Optional: when the backend has no `resList`, the page keeps items on the device only.

**`resList()`.** Every row the person may see, as `[{ id, sec, kind, data, ord, updated_at }]`, ordered by `sec, ord, id`.
`sec` is `apps | docs | comp | hs | hr`; `kind` is `app | doc | note | block | person`; `data` is the item as the page wrote it
(JSON, under 20 KB). A row is visible when the person has `res` and `res_<sec>` (perm rules), or has `resedit`. Resolve with
`null` when the backend can't be reached (the page keeps its last copy).

**`resSave({ id?, sec, kind, data, ord })`.** No `id`: insert and resolve with the new row. With `id`: update `data` and `ord` only.
Only people with `resedit` (admins and owners by default; ranks off until an owner turns it on). Files inside `data` are addresses
from `upload()`.

**`resDel(id)`.** Remove one row; same rule as `resSave`.

## 11. Edit mode requests (admins and owners): table `edit_requests`

Beta only (nav/editmode.js, `supabase/edit-mode.sql`). Edit mode turns itself off when `window.SHPBackend` exists, so the port needs nothing
for it at first. To bring it over later: `rpc shp_edit_request(r jsonb) -> bigint` (body, app, place, url, target {selector, tag, label, text,
html, box, frame}, device {viewport, model, version, view-as, app state}, optional shot data URL; caller must be admin or owner) and a
"Send now" call that starts the work queue. Requests are read by the scheduled Claude task, never by reps.

## 12. Feedback on any spot: table `spot_comments`

Beta only (nav/editmode.js, nav/comments.js, `supabase/comments.sql`); off when `window.SHPBackend` exists. To bring it over later:
`rpc shp_comment_add(r jsonb) -> bigint` (body, app, place, url, go, spot, target, device, optional shot; managers and up or reps with
the `comments` switch), a list of open rows for admins/owners (no `shot`), `shp_comment_seen(ids)`, `shp_comment_del(id)` and
`shp_comment_apply(id, body) -> edit_requests id`.

## 13. Contacts > Corporate: admin edits and order, table `corp_contacts`

Required for Contacts > Corporate, Who to call and contact search to show anything: since 2026-12-28 the app carries no built-in list (it is for
signed-in people only), so the whole corporate list is these rows.

**`ccList()`.** Every row, `[{ id, data, ord, hidden, updated_at }]`, ordered by `ord`. A row is one team:
`id` is its key (e.g. `1stop`; the Dashboard's Who to call reads `1stop`, `account-creation`, `sos` and `assets`) or `x-<random>` for a team an admin added; `data` is the team
`{ n name, d what they help with, p keys to press after dialing, w website, c [call-only numbers, 10 digits], t [text-only numbers], e [emails], s main line }`;
`ord` its place in the shared order; `hidden` true = removed. Everyone signed in reads it. Resolve with `null` when the backend can't be
reached (the sheet keeps its last copy).

**`ccSave(rows)`.** Upsert by `id` (`data`, `ord`, `hidden`); a drag sends every visible team with its new `ord`. Only people with `ccedit`
(admins and owners by default; every sales rank off until an owner turns it on). Reject with a plain message otherwise.

Favorites are per person and go through `prefGet` / `prefSet` key `cc_fav` (`{ t, ids: [team keys] }`, the newer `t` wins): nothing new.

## 14. Recently deleted (Corporate contacts, Calendar, Announcements; supabase/recently-deleted.sql)

Removing a corporate team, a calendar event or a posted announcement no longer erases it: the row gets `deleted_at` (and
`deleted_by`). Deleted rows are left out everywhere (the calendar feed too) and listed for 30 days in that Tool's Recently deleted, for the
people who were allowed to remove them, who can restore them. A nightly job erases rows deleted more than 30 days ago (a built-in team's
row stays, so it stays removed).

- `anns()`, `cals()` and `ccList()` also return deleted rows, with `deleted_at` (ISO time), to the people allowed to restore them:
  announcements their author, admins and owners; calendar events admins and owners, and a leader for an event they added for their
  organization; corporate rows everyone (the page filters them; `ccedit` people see the list).
- **`trash(t, id, on)`**: `t` is `'ann'` | `'cal'` | `'cc'`. `on` true moves the row to Recently deleted (sets `deleted_at` now), false
  restores it (clears it; for `cc` also `hidden` false). Same permission rules as above. Resolve with the id; reject with a plain message when not allowed.
- Built-in announcements and dates (in the page's own files) are still removed with `cal_events` hides rows (`annr:<id>`, `b:<date>:<title>`);
  their `created_at` is when they went, and restoring one deletes the hides row (`calDel`). A hides row with title `~edit` is an edit's
  stand-in, not a deletion. An edited calendar event is changed in place (`calEdit`).

## 15. Private files (signed-in people only)

**`privateFile(path)` → `Blob` or `null`.** A file only signed-in people may have, by its path (today: `recruit/ps-2027-*.jpg`, the pay scale
pages Fast Recruit's "Save pay scales" hands over). The page never has these among its own files; `SHPPrivate` (nav/shpnav.js) asks for one
when it is needed and keeps it on the device (Cache Storage `shp-private-1`). `null` when there is no such file: the page then draws the
sheet itself. Supabase: storage bucket `private`, read by any signed-in account that is not turned off (supabase/private-files.sql).

## Errors the page knows

The page shows any rejection's `.message` to the person. Keep the messages short and plain, like the ones above. These
messages from the old server must never be shown in SmartHome Pros: anything mentioning `supabase.sql`, "database update",
"schema cache" or "PGRST".
