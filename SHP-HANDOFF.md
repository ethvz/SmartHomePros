# Smart Home Pros: full project handoff

Written 21 Dec 2026 at app version **v12.21.4** (commit `577849f` on `main`), so a new Claude session (or a developer)
with no memory of earlier chats can pick the project up. It sums up the code, the hosting, the decisions and why they
were made, and what is still open.

**Read in this order:** this file, then `CLAUDE.md` (the detailed feature-by-feature reference that every session
follows; when the two disagree, `CLAUDE.md` wins on code details), then `docs/ARCHITECTURE.md` (the code map).

> This repo is **public**. Nothing secret goes in it: no passwords, app passwords, API tokens, personal emails, real rep or
> customer data. Supabase's publishable (anon) key is the only key in the code, which is fine because every table is
> locked down with row-level security.

---

## 1. What this is, and why

**Smart Home Pros** is one installable web app (a PWA, Progressive Web App: a website that installs on the Home Screen and
behaves like an app) for Vivint's door-to-door sales force: reps, managers, leaders and admins.

- **Owner:** Ethan, a Vivint sales manager in the **Evolution (EVO)** division. He is the founding owner account. He is
  **not a coder**: explain things in plain English, say whether something was tested on a real device or only in a
  simulated browser, and teach the terms you use.
- **Live (beta):** https://ethvz.github.io/SmartHomePros/ (GitHub Pages serves the `main` branch as is).
- **Used on:** mostly iPads (landscape and portrait), also iPhones, including a foldable "iPhone Duo" (opened it is
  604x859 upright / 859x604 sideways, with an iOS status band over part of the page).
- **Goal:** the best sales and recruiting toolkit in the company ("the Apple of home security"): higher close rates, bigger
  packages, faster ramp for new reps, better recruiting.

### Where the same code is headed (three destinations)

1. **This beta** (GitHub Pages + Supabase). Where all building happens. Placeholder data only, because it has no access
   to Vivint's corporate data.
2. **The EVO app** (the Evolution division's own app, built by an outside developer, Kash of TechEase Solutions). Fast
   Pitch and Fast Recruit get integrated first, then the Dashboard pieces. Ethan wrote this handoff partly so the work
   can be built into the EVO app.
3. **Vivint's company-wide version**: a separate app "SmartHome Pros" on Snowflake (SPCS container, Okta sign-in, roles
   and org chart from Vivint's employee data), built by Vivint's Pulse developer (Jamison) with Snowflake's AI "Coco".
   The kit for that is `port/pulse/`. Pulse itself (pulse.vivint.com, sales data and competitions) stays separate; the
   Dashboard just links to it.

Because of this, code must stay **portable**: relative paths, all server calls behind one data layer (`SHPData`), offline
working from bundled files, and nothing that only works on GitHub Pages. A later phase may wrap the web app as a native
iOS app (Capacitor-style wrapper for push and Home Screen widgets) while the website stays live.

---

## 2. The screens

### Dashboard (`index.html` + `connect/`)

Called "SHP page" in code, **always "Dashboard"** to users. The home screen after sign-in.

- Rep background photo, a "BETA" pill, a **stories row** (incentive / announcement circles that open a story viewer).
- **App tiles:** Fast Pitch, Fast Recruit, Pulse (link out to pulse.vivint.com), The Playbook (coming soon).
- **Widgets** (hold to rearrange, + to add back): Door counter (first, for everyone), Who to call, season Calendar,
  Resources shortcuts. (My FP+, Watch list and Team board, sample numbers until Pulse data exists, left the live app Dec 28 2026.)
- **Notifications** (the bell): one page with pills: Announcements (grid, + to post, archive), What's new (feature log,
  admins swipe to hide an entry), Forum activity, Feedback (admins).
- **Settings** (your photo): open on launch (last app / Dashboard / an app), offline downloads, theme (Dark default, Match
  system, Light), notification switches, share my city, feedback. Settings follow the account to every device.
- **Account settings:** photo, name, badge ID, division. Founding owner can "View as" any role; admins/owners can preview
  any division (device only).
- **Admin page** (managers and up): People (cards with photo, last seen, usage, permissions, "View as this rep"),
  Insights (usage, device mix, Door counter totals, CSV export), Map (dots at reps' shared cities), Reports (Forum
  reports), Permissions (grid of every feature by role or division; owners edit).
- **Tools** (cards that open over whatever is open, never full pages): **Calendar**, **Contacts** (Corporate list + each
  rep's own Customers / Prospects / Recruits), **Forum** (Reddit-style: posts, comments, votes, reports), **Door counter**
  (knocks, doors, installs, upgrades, typed in by hand; can shrink to a small floating tile).
- **Resources** page (Dashboard menu): App downloads, Documents, Compliance, Health & Safety, HR; admins edit in place.
- **Shareable content** library (was "Social media"): Recruiting | Selling posts to share/save/copy caption.
- Signed out, people see a static copy of the smarthomepros.com recruiting site (`connect/site/`) over the sign-in form.

### Fast Pitch (`pitch/`, sales presentation)

Edit `pitch/` in place; it is its own source of truth.

- **Home**: product tiles (All Products, categories). "Carousel" = the All Products pop-up in the bottom corner.
- **Product pages** with tabs (Overview, Highlights, Specs, Compare, History, ...). Headlines, titles and Highlights tiles
  sit in the same spot on every product for each screen size (Ethan's rule).
- **Competitor comparisons:** Doorbell Camera Pro (side-by-side synced clips per competitor, "Why We Win" reasons that swap
  both boxes to proof pictures) and Outdoor Camera Pro vs 8 brands (all data in `pitch/assets/oc/oc.json`).
- **Smart Hub emulator** (`pitch/assets/emu/`): a working Smart Hub Pro 2 screen (green disarmed/ready, orange armed,
  grey not ready). Modes order: Cameras first.
- **3D Home** (`pitch/assets/tour/`, three.js): a one-storey mid-century modern ranch (3 bed / 2 bath, night lighting,
  Blender model with baked lightmaps, see `tools/house/README.md`). The camera walks room to room; looking down from above
  becomes a dollhouse. Product close-ups, automation "Scenes" with a 2x speed pill.
- **PreView** (third format beside Tiles | 3D Home): Object view (product on a dark backdrop) or AR (rear camera, product
  drawn at real size, moved/sized by touch; Safari gives web pages no surface tracking, so it starts in mid-screen).
- **Bird's-eye view** (`pitch/assets/cover/`, Leaflet + Esri imagery, online only): find the home, drop cameras, aim them,
  see blind spots. Plans save and sync.
- Value-build order Ethan teaches: security/sensors, then smart home, then cameras last (value peaks just before price).
  It is a toolkit to jump around in; a guided mode was considered and rejected.

### Fast Recruit (`recruit/`, recruiting presentation)

- **Source:** `recruit/src/index.src.html`. **Never edit `recruit/index.html`**: run `python3 tools/build.py`, which
  writes it (plus `recruit/sw.js`, section lists in `recruit/proto.json`) and applies the Smart Home Pros patches.
- Pages: **Why Vivint** (History "27 years of success", Awards, NRG, Marketing with in-app commercials, Products, Package
  costs, Sales tools), **Experience** (Housing etc.), **Opportunity**
  (income streams, pay scales, override calculators, 3 Year Plan, positions / path to progression). FAQs pop-over.
- **Custom flows:** a manager's saved order of sections (several named flows, synced). "Complete flow" = all sections.
- Products section = Fast Pitch's tile look with a pop-up built from `recruit/frprod.json` (made by
  `node tools/frprod.mjs` from Fast Pitch; re-run when Pitch product words/pictures change).
- **Recruiter override calculator** is EVO-only (real 2027 EVO rates, Ethan's choice). It is paid out of the MGMT
  override pool, but **never say that to reps** (recruits must not feel undercut).
- Coming-soon sections show to admins and owners only.

### Shared iPad side bar (`nav/shpnav.js` + `nav/shpnav.css`)

A black bar down the left edge in all three apps (iPads only; phones use a corner menu). Hide/show, Back (steps through
exact places, also across apps), one download ring, page buttons (reorder by 2 s hold, remove to More), Feedback, your
photo (Settings), menu button. **It must be pixel-identical in every app, every frame, both orientations.**
`tools/railcheck.py` checks this and the git pre-push hook blocks pushes that break it. Ethan has had to re-fix bar
stutter many times: never loosen that check.

---

## 3. How it is built

- **Plain static files.** HTML/CSS/JS, no framework, no npm, no bundler. Each app is mostly one very large HTML file with
  inline CSS/JS plus helpers beside it (the 7-8k-line files are the main maintainability issue; splitting was deferred
  until the Pulse layout is known).
- **Data layer:** every server call goes through `window.SHPData` (`connect/poc/shp-data.js`); the apps use
  `nav/shpnav.js` helpers (`SHPPrefs` per-user settings, `SHPSync` synced settings, `SHPTrack` usage, `SHPFeedback`
  feedback + crash reports). If a host defines `window.SHPBackend` before these load, they use it instead of Supabase.
  That is the porting seam for the EVO app and Snowflake (see `port/pulse/dashboard/DATA_CONTRACT.md`).
- **Sign-in pass:** `shp_gate` in localStorage (user, role, division, apps). Every app page starts with an inline
  `shpgate` script that sends signed-out people back to the Dashboard.
- **Offline:** each app has its own service worker (`sw.js`, `pitch/sw.js`, `recruit/sw.js`). Code is network-first
  (fresh when online, saved copy offline). Offline downloads only fetch files whose fingerprint changed. Home Screen app
  downloads update on their own unless switched off. **Offline changes are risky** (a wrong cache name deletes reps'
  downloads): Fast Pitch's cache name `fp-offline-v5` must not change.
- **Auto update:** the app checks `nav/ver.js` when you come back to it and every few minutes, and reloads to the new
  version only at a calm moment on a home screen, never mid-pitch.
- **Version number:** "v<month>.<day>.<n>" shown at the bottom of every menu. `nav/ver.js` is written by
  `tools/navstamp.py` (never by hand). Every report of something shipped states the version.

### Build-written files (never edit by hand; on a merge conflict take `main`'s copy and re-run the tool)

`nav/ver.js`, `pitch/offline.json` (navstamp), `recruit/index.html`, `recruit/sw.js`, `recruit/proto.json` lists (build.py).

### Checks (all in `tools/`)

| Command | What it does |
|---|---|
| `python3 tools/build.py` | Rebuild Fast Recruit from source |
| `python3 tools/navstamp.py` | Stamp the version and Fast Pitch offline fingerprints |
| `tools/railcheck.py --quick` | Side bar identical in all apps (WebKit, 1180x820, 820x1180, 604x859) |
| `tools/guards.py [name]` | One check per bug Ethan reported (200+ checks; every reported break gets a new guard, proved failing on the broken version) |
| `tools/shotcheck.py --expect <screens>` | Screenshots every screen vs live, flags unexpected changes |
| `tools/sweep/sweep.py` | Opens every page on 5 sizes, reports crashes, errors, missing files, leaks |

They need Python + Playwright with WebKit (sessions use a virtualenv at `~/.shp-sweep`). Local test:
`python3 -m http.server 8766`, open `http://localhost:8766/index.html?pick` (`?pick` skips the launch redirect). Sizes:
iPad 1180x820 and 820x1180, iPhone 390x844, Duo 604x859 / 859x604.

---

## 4. Hosting, shipping and the artifact mirror

- **GitHub Pages** serves `main`. A merge is live for reps within minutes.
- **Branch rules:** `main` = live. `dev` = the Dev Branch: main plus everything that is not live yet, written only by the
  SHP Design Hub's session and never merged into main. Cloud Claude sessions work on `claude/...` branches and ship by pull request.
- **Ruleset "Protect main":** PR + 1 approval required, repo admin (Ethan) bypasses. Outside collaborators' PRs need a
  Claude review and a railcheck run before Ethan approves. GitHub runs **no** automatic checks; the checks are local.
- **On Ethan's Mac:** `bash tools/ship.sh --expect <screens>` is the only way to push to main from there (lock, merge
  main, guards, screenshot check, push; macOS only). The pre-push hook refuses pushes to main that did not come from it.
- **What merges on its own vs waits for Ethan** (his rule, 18 Dec 2026): small and medium changes (fixes, visual tweaks,
  small additions, small shared-nav fixes) merge once all checks pass. **Wait for Ethan** on: database changes,
  sign-in/account/role/permission changes, offline-use changes, brand-new features or full redesigns, anything hard to
  undo. Always report what shipped and the version.
- **Database changes:** post a decision card that names the SQL file and says in plain English what it changes. His tap
  = approval to apply exactly that SQL with the Supabase connector. If the connector's own approval prompt can't reach him
  (it often doesn't on his iPad), give him a paste-and-Run file and the Supabase SQL Editor link instead. Verify after.
- **Artifact mirror:** a private claude.ai artifact "Smart Home Pros App" mirrors the live app
  (https://claude.ai/artifact/Te4syByxZ1wBLsGHmGYf63). Every change that ships is republished there:
  `bash tools/artifact-sync.sh build`, publish the listed files from `_artifact/`, `bash tools/artifact-sync.sh mark`,
  commit the manifest. A change waiting on Ethan's merge is published there first as a preview; if he declines, put the
  artifact back to match live. The artifact is near its 256 MB / 512-file caps (`ART_SKIP` in `tools/art.py` leaves out
  the biggest videos); any big new media needs something trimmed first.
- **What's New:** every new feature or bigger change gets an entry at the top of `connect/whatsnew.js` (date, title, one
  line, `go` target). Small fixes don't. Keep that file plain data (the push server reads it).

---

## 5. Data, media and where things come from

### Supabase (the beta backend)

- One Supabase project on the **free plan** (Postgres, auth, storage, edge functions). Main schema:
  `connect/poc/supabase.sql`; later changes as separate files in `supabase/*.sql`; edge functions in
  `supabase/functions/` (`shp-push` web push, `shp-ics` calendar feed, `shp-edit` Send to Claude).
- Main tables: `profiles` (+ `people` view), `perm_rules`, `user_prefs`, `usage_daily`, `feedback` (crash reports and the
  feedback form), `spot_comments`, `announcements`/`ann-files` storage, `cal_events`, `forum_*`, `push_*`,
  `personal_contacts`, `corp_contacts`, `resources`, `rep_locations`, `social_posts`, `wn_hidden`, `email_allow`.
- **Free-plan download limit (5 GB/month)** was exceeded in Dec 2026. Fixed in the app (photos download once and stay on
  the device via `avatar_v` fingerprints; the people list syncs only what changed). Measured fixed on 21 Dec. Rule: lists
  never carry photos. A Supabase banner said the organisation went over quota with restrictions from **10 Jan 2027**;
  check usage or upgrade to Pro (~$25/month) before then. Ethan's call.
- Pages/sync use `updated_at` delta sync (`SB.sync` in shp-data.js); any change to the people view must keep `avatar_v`
  and `updated_at`, never the raw `avatar`.

### Pictures and videos

- **Product photos and renders:** Vivint's public image library (Bynder) and Ethan's iCloud folder `Vivint/` (Brand
  Assets, Products, Product Renders, Full Product Spec Sheets PDF). Cloud sessions can't see iCloud; a session on
  Ethan's Mac can (approved folders: the repo checkout and the iCloud `Vivint` folder only).
- **Fast Pitch comparison clips:** cut from old Fast Pitch recordings (`pitch/assets/db/cmp_<k>.mp4`); Outdoor Camera data
  and clips from the iCloud folder "Outdoor Camera Comparison" (`pitch/assets/oc/`).
- **Fast Recruit commercials:** from the iCloud folder "Smart Home Pros App", played in the app (`recruit/vid_<hash>.mp4`);
  Undercover Boss stays a YouTube link. Instagram story graphics are rendered by `tools/stories/render.py`.
- **3D Home:** Blender + Cycles bake pipeline in `tools/house/`. Only the Smart Hub and the Outdoor Camera Pro mount come
  from CAD; the rest are modelled in `pitch/assets/tour/index.html` from official renders. AR `.usdz` files in
  `pitch/assets/ar/`.
- **Maps:** Esri imagery/tiles + Leaflet (Bird's-eye, Admin Map); city matching on device from `connect/cities.json`
  (GeoNames); address lookup in Contacts uses OpenStreetMap Nominatim (company-wide needs a Vivint geocoder).
- **Placeholder data** that real Vivint data will replace: Door counter installs/upgrades, org chart ("Reports to" picker is beta-only). Unreleased pages (FP+ widgets, Watch
  list, Team board, Activity notifications, seven Fast Recruit sections) are only in the Design Hub's Not published version.

---

## 6. Sign-in, roles and permissions

- **Sign-in (since 18 Dec 2026): no passwords.** Vivint email + a 6-digit code emailed to that inbox (Supabase OTP). The
  sender is a free Gmail account made for the app (about 500 emails a day). Sign-up asks first + last name, phone, badge ID,
  division. The sign-in form says these are **not** Vivint Okta credentials.
- **Allowed emails:** `@vivint.com` and `@smarthomepros.com` (a database trigger blocks others), plus an `email_allow`
  table for specific outside emails (for developers without a Vivint email). Add one by SQL only, never in the repo.
- **No automatic sign-out** (Ethan, 21 Dec 2026). Only the server ending a sign-in signs a device out, never lost signal.
  Trade-off he accepted: a rep who leaves keeps access on a signed-in device until an owner removes access in Admin >
  People. Do not add a sign-out rule unless he asks.
- iOS keeps Safari's and the Home Screen app's storage apart, so each needs its own code. That is why the sign-in screen in
  iPhone/iPad Safari starts with "Add to Home Screen" steps.
- **Divisions:** Evolution, Puma, Coalition, Triumph (plus Corporate).
- **Sales ranks** (earned, can be skipped): Rep < Manager (MGMT group leader) < Area Director < Sr Manager < Regional <
  Sr Regional < Partner. **App powers** on top of a rank: Admin, Owner (Ethan is Owner + Area Director in Evolution).
  Leaders see insights for, and switch apps/Tools on or off for, their **whole organisation** below them; roles and
  removing access stay admin/owner only. Leaders post announcements and calendar events only to their organisation;
  only admins/owners post to Everyone or a division. Company-wide announcements show "Smart Home Pros", not the poster.
- **Permissions** (Admin > Permissions, `FEATS` in shp-data.js, rules in `perm_rules`, no row = on): someone sees a
  feature only when their rank AND division allow it AND their own switch is on; owners see everything; admins follow
  the Admins column. Each Fast Pitch page (`fp_<page>`) and Fast Recruit section (`fr_<section>`) has a switch.
  **Anything switched off is completely invisible** to that person: no lock, grey, gap or hint. Every personalisation
  made for one division or role gets a FEATS line with `for:` / `off:` so it shows in "Made for a division or role".
- Disable accounts, never delete (deleting cascades away forum posts, prefs, usage). A `shp_guard` trigger silently
  reverts role/access changes unless made by a signed-in owner (or with the trigger disabled inside one SQL transaction).

---

## 7. Design rules (Ethan's, non-negotiable)

- Simple, foolproof, no training needed. Few words, more graphics. Premium feel, smooth animation (animate only
  transform and opacity).
- **Behaves like an app, not a website:** no text selection, image dragging, iOS callouts, browser zoom, rubber-band
  scrolling (the shared `appLock` block in every page). **Always dark**: iOS light/dark mode must change nothing.
- Brand: Vivint Sans font, Vivint green `rgb(5,229,175)`, lime `rgb(223,255,26)`. Pop-ups/sheets use neutral black
  `rgb(17,17,17)`, never bluish grey. EVO's own colours are red/black/white/greys (exact palette never supplied).
- **Never a fill and a border together.** Soft glow halos are fine.
- **No overlapping elements.** If a move lands on something, move the old element to a clean spot (don't ask).
- **Photos never end in a hard crop line**, only gradient fades.
- **No solar** anywhere (Vivint stopped selling it). Exception: Fast Recruit's "Vs Solar" section, which compares the
  job with selling solar. Keep it.
- **Desktop hover:** recolour only (lighter tile, or tinted word/icon). Text never grows or moves, except the names in
  Fast Recruit's home and section menus. Fast Pitch product tiles and Dashboard app tiles grow as one piece.
- Bird's-eye "you are here" dot is blue (Ethan's one exception to brand colours).
- Admin-only features stay hidden from reps and managers.
- Product facts: Smart Hub Pro 2 only (never old panels like CP04 or SkyControl as sources). Spotlight Pro is a light
  for the Outdoor Camera Pro, not a camera ("Outdoor Camera Pro with Spotlight Pro"). Approved claims: cameras record
  without Wi-Fi; cameras stop crime, not just watch; doorbell pops up on the Smart Hub on motion; devices work together.
- A design-tokens write-up (`DESIGN.md`) exists only on open draft PR #266, not on main yet.

---

## 8. What's done (highlights)

All live as of v12.21.4: the three apps and the shared side bar; email-code sign-in; roles, rank + power, org/downline;
Permissions grid with per-page switches and per-person overrides; Admin People / Insights / Map / Reports / View as this
rep; Announcements with photos; Calendar with a live subscribe feed (`shp-ics`); Forum with votes, reports and lock-screen
push; What's New with a 7 AM morning push; feedback pushes to the owner; Feedback on any spot (managers+) with "Send to
Claude" (an admin turns a comment into a request that auto-starts a Claude task); Recently deleted with 30-day restore;
Contacts (corporate list admins edit; reps' own contacts synced); Door counter with floating tile; Resources page with real
content (stored in the database, sign-in only, because the repo is public); Shareable content; offline downloads with
resume; silent auto-update; desktop mouse/keyboard support; nightly crash fixer and design sweep; packages for Vivint's
Pulse developer and docs for the EVO app developer.

---

## 9. Half done, open or waiting

| Item | State |
|---|---|
| EVO app integration (Kash) | Docs handed over 20 Dec (start, run without a Vivint email, Fast Pitch, Fast Recruit, Dashboard + shared) in the project's shared files folder `handoff-kash/`. His outside email is not added to `email_allow` yet (waiting on Ethan). Next handoff = only what changed since `db18b51`. |
| Company-wide Snowflake app (Jamison / Coco) | Kit in `port/pulse/` (Dashboard) + Fast Pitch and Fast Recruit packages built at v12.15.6 (`95299c3`). Next pull = only files changed since then, plus deleted files. Waiting on Coco's Phase 0 report (SPCS setup, user header, employee tables) and Ethan confirming the job-title to role list. Not decided: exporting beta data to it. |
| Open draft PRs | #154 screenshot tool upgrades (sweep uses its files), #266 `DESIGN.md`, #296 side bar app-list peek. |
| Fast Pitch out-of-memory crashes | Crash row "#37" (iOS kills the page) survived several fixes (compressed 3D textures, lighter phones, shared shapes, one hub screen in Scenes). Next ideas: unload off-screen pages' images/videos in Fast Pitch (hundreds stay in the page), the ~70 MB of uncompressed product images, the emulator frame's cost. Check `usage_daily` 'cver' rows and `feedback` rows for hits on newer versions before calling anything fixed. |
| Supabase quota | Banner: restrictions from 10 Jan 2027. Usage fixes are verified; confirm the banner clears or upgrade (Ethan's call). |
| Owner housekeeping | Revoke an old Web3Forms form key (still in git history). Drop rpc `shp_change_email` (SQL card). Drop an expired temporary storage policy ("temp resources upload 2"). Old Mac scheduled jobs (shp-feedback, shp-demo-sweep) may overlap the cloud nightly tasks. |
| Content owed by Ethan | Confirmed story copy (promo amounts, Fast Start tiers, drug-screen steps, Constructors Race), the 2027 season calendar, a sharp photo of a rep knocking, HR contact details for Resources, CAD for camera heads, EVO colour palette, whether the 24x36 awards board PDF needs 0.125" bleed. |
| Ideas offered, not decided | Per-PR preview links (e.g. Cloudflare Pages; would share the live database); hosting the company app on its own domain behind Okta instead of a Snowflake URL; a second Highlights section for the 12 products that only have Overview in Fast Recruit's pop-up; tightening the server rule for Send to Claude. |
| Not yet seen on a real device | Door counter staying put across app switches, the side bar staying still on pinch-back (checked in the iOS Simulator only), the Home Screen-first sign-in screen. |

### Known bugs / quirks

- Memory crashes above (the biggest field issue).
- On iPad, during a 3D Home Scene the corner hub screen can overlap the Tiles | 3D Home | PreView menu.
- Pinch back to the Dashboard: one-frame header jump, story circles empty for a few frames, Back arrow vanishing while an
  app loads (seen in the Simulator, also on live).
- Duo upright: Fast Recruit MGMT tile footnote overhangs 2 px. Duo sideways first frame draws the bar toggle 2 px smaller
  in Fast Pitch.
- Guard `door_tracker_plus_minus_are_centred [iphone]` already failed on live main.
- Cloud test flakes (not code bugs): railcheck occasionally loses localStorage between pages in Linux WebKit; some
  screenshots of Fast Pitch's Military / Verify / Playback pages stall headless WebKit; guard
  `dashboard_menu_lists_only_what_the_bar_lacks` times out in the cloud. Re-run before blaming code.
- Fast Pitch's service worker caches assets by exact URL: bump the `?v=` (and `TOURV` for the 3D Home) when a file changes
  in place, or devices keep the old copy.
- Never reuse a CSS variable or class name without grepping first (names have clashed across apps before).
- Never time a navigation to equal a CSS transition; wait for `transitionend`.

---

## 10. Decisions and why

| Decision | Why |
|---|---|
| One web app, three parts, shared bar | Reps switch between pitching, recruiting and admin all day; one sign-in, one install, works on every device. |
| No framework / no build step (except Fast Recruit) | GitHub Pages hosting, easy to port to the EVO app and Snowflake, Claude sessions can edit directly. |
| Data behind `SHPData` / `SHPBackend` | So the EVO app and Snowflake swap the backend without touching the pages. |
| Supabase free plan, fix the app instead of paying | Ethan chose to cut downloads rather than pay $25/month (Dec 12). |
| Email code instead of passwords | Proves inbox ownership, nothing to forget; Ethan wanted it more secure during the beta. |
| No automatic sign-out | Reps got signed out mid-day and had to fetch codes; an owner can remove access instead. |
| Switched-off = invisible | Reps must never see locked or "coming soon" teasers for things they can't use. |
| Silent auto-update at calm moments only | Reps never had to force-quit to get fixes, and nothing reloads mid-pitch. |
| Tools are cards over the app, not pages | Reps keep their place in a pitch while checking the calendar or counting doors. |
| Recorder Tool removed | Vivint Legal denied it (13 Dec). Never rebuild a voice recording / transcript feature without new Legal sign-off. |
| Quick links widget removed | Ethan's call (11 Dec); the Door counter took its place. |
| No guided pitch mode | A toolkit reps jump around in fits door-to-door better. |
| Real 2027 EVO rates in the recruiter calculator | Ethan chose real over placeholders for this one. |
| Resources real content kept in the database | Repo is public; the text stays behind sign-in. |
| A premium redesign was scrapped | Ethan's decision; never revive it. |
| Career-comparison story uses the VET summer number | It compares careers that both take years of prep (Ethan, don't re-propose). |
| Dashboard banner flyers' cut-off words | Ethan chose to keep them as is. |
| Repo public + outside collaborator | Ethan opened it so the EVO developer can work in it; main is protected and his PRs need Ethan's approval. |

---

## 11. How to work with Ethan

- Be a business partner, not a cheerleader: analyse, push back on weak ideas with a better alternative. Restate his ask
  in one line when it could be read two ways. Suggest workflow, prompt or plugin improvements.
- Do the work without asking, but ask first if a change could cause side effects elsewhere (other apps, rep data,
  offline use) or can't be undone. Small fixes: just fix.
- He often sends many prompts in a row from his phone or iPad while away from his Mac. Replies must stand alone, be short
  and easy to scan, lead with the result, state the version, list the screens that changed, end design changes with the
  artifact link, and say whether it was tested on a real device or only in simulation.
- Device-sensitive fixes (touch, gestures, rendering) should also be checked in the iOS Simulator on his Mac when it's on.
- Hard, multi-part work (bugs that survived earlier fixes, roles/permissions, Pulse port, database design) runs on the
  strongest model; routine work on the default.
- Glossary: **FP** = families protected (a sale), FP+ adds upgrades. **DTH** = door-to-door. **Street Genie** = field
  sales app (territory map, statuses, Package Builder). **Pipeline** = recruit onboarding tool. **Pulse** = sales data and
  competitions. **The Playbook** = training. **Season:** preseason Oct to mid-April (one-week blitz trips), summer
  mid-April to end of August, extension in September. "Landing pages" = Fast Pitch main + category pages. "Bake" = turn
  his layout edits into code. "Scale to fill" = fill the same page frame as other pages.

---

## 12. Picking up in a new workspace: checklist

1. Clone `ethvz/SmartHomePros`, read this file, `CLAUDE.md`, `docs/ARCHITECTURE.md`.
2. Run it locally (`python3 -m http.server 8766`, `index.html?pick`). To test without a Vivint email, use device-only
   mode: blank the Supabase url/key in `connect/poc/shp-data.js` **locally only** (never commit) and seed a test user in
   localStorage; the EVO doc "01 run without a Vivint email" describes the exact steps.
3. Set up Playwright + WebKit in `~/.shp-sweep` and run `tools/railcheck.py --quick` on untouched main to learn its speed
   on your machine.
4. Ship through a PR (or `tools/ship.sh` on Ethan's Mac), run `python3 tools/navstamp.py` before committing, state the
   version, republish the artifact mirror, add a What's New entry for features.
5. Check section 9 before starting anything new: something may already be half built.
