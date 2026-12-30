# Smart Home Pros: architecture

A guide for a developer opening this repo for the first time. It explains how the app is put together and where to look.
`CLAUDE.md` at the root is the exhaustive, feature-by-feature reference; this file is the map.

## The big picture

- **Plain static files.** HTML, CSS and JavaScript served by GitHub Pages straight from `main`. No framework, no npm, no
  bundler. Each app is mostly one large HTML file with its own inline CSS and JS, plus helper files beside it.
- **Three apps, one shell.** The Dashboard (root), Fast Pitch (`pitch/`) and Fast Recruit (`recruit/`) are separate pages.
  They share sign-in, settings and the iPad side bar through `nav/shpnav.js` + `nav/shpnav.css`, which every page loads.
- **Backend: Supabase** (accounts, roles, announcements, calendar events, forum, feedback, usage stats). All calls go
  through one object, `window.SHPData` (`connect/poc/shp-data.js`). Schema and security rules: `connect/poc/supabase.sql`.
- **Works offline.** Each app has its own service worker (`sw.js`, `pitch/sw.js`, `recruit/sw.js`).
- **Feels like a native app.** No text selection, zoom or rubber-band scrolling (the `appLock` block at the top of every
  page), always dark, Vivint Sans font, built for iPad first.

## Folder map

```
index.html              Dashboard (called "SHP page" in code). Header, stories, tiles, contacts, calendar, notifications
sw.js                   Dashboard's offline cache (bump CACHE when its FILES change)
manifest.webmanifest    Home Screen install info; icon-*.png, apple-touch-icon.png, favicon-32.png
dock.js                 Editor pill (Edit layout / Screens), shown to editors only

nav/                    Shared by all three apps
  shpnav.js / .css      iPad side bar, Back trail, download manager (SHPDl), settings sync (SHPSync),
                        per-user prefs (SHPPrefs), usage tracking (SHPTrack), feedback + crash reports (SHPFeedback)

connect/                Dashboard assets and features
  poc/                  Accounts, roles, admin, widgets: shp-data.js (SHPData, the only door to the backend),
                        shp-poc.js / .css (the screens), supabase.sql (database), README.md (feature notes)
  forum.js / .css       Forum (Reddit-style)
  contacts.*            Contacts Tool (the corporate teams come from the account, never from a file)
  whatsnew.js           What's New entries (newest first)
  cal-base.json, shp.ics  Built-in calendar dates (built by tools/ics.py)
  search.js / .json     Dashboard search (index built by tools/search/build.py)
  ann/, hero/, social/  Story / announcement art, header hero, social media library starter posts
  ocr/                  Tesseract (reads dates off announcement pictures, on the device), third-party
  site/                 Static copy of smarthomepros.com, shown to signed-out visitors

pitch/                  Fast Pitch. Edit in place: this folder is the source of truth
  index.html            The whole presentation (pages, compare views, menu, 3D Home launcher)
  pp/  ipp/             Extra layout + behaviour for iPhone portrait (html.pp) and iPad portrait (html.ipp)
  lp/                   iPhone landscape layout (#stage.phl)
  sw.js, offline.json   Offline helper and the list of files it saves (with fingerprints, from tools/navstamp.py)
  assets/               Pictures, videos, fonts. Notable folders:
    tour/               3D Home (three.js): index.html, demo.js, preview.js (PreView / AR), house.jpg lightmaps
    cover/              Bird's-eye view (Leaflet map)
    oc/                 Outdoor Camera Pro comparisons; all data in oc.json
    db/                 Doorbell Camera Pro comparisons
    ar/                 USDZ product files (kept; ar.json says which mount on a wall)

recruit/                Fast Recruit
  src/index.src.html    THE SOURCE. Edit this, then run python3 tools/build.py
  index.html            Built output (do not edit by hand)
  boards_*.json         Each section's pages
  a_*, am_*, img_*, vid_*  Pictures and videos, named by content hash (flattened from src folders by the build)
  sw.js                 Offline helper (version and file list written by the build)

supabase/functions/shp-ics   Edge function: the live calendar feed people subscribe to
tools/                  Build, check and ship scripts (below)
docs/                   This file, plus design notes from past features (docs/superpowers/)
```

## How a page starts

1. An inline `shpgate` script in the page head sends signed-out people back to the Dashboard's sign-in.
2. An inline `shprail` script reserves the side bar's space on the first frame so nothing jumps.
3. `nav/shpnav.js` builds the side bar, Back, downloads and settings sync.
4. The app draws itself. Fast Pitch and Fast Recruit report where the user is (`window.__fpWhere`, `FR.snapshot()`)
   so Back, usage stats and crash reports know the place.

## Data and accounts

- **Everything server-side goes through `SHPData`.** Screens never call Supabase directly. That is deliberate: to move to
  another backend you replace what sits behind `SHPData`, not the screens.
- Roles: rep, manager, admin, owner. Admin-only features are hidden from reps and managers (for example `html.fpadm` /
  `.fpadmo` in Fast Pitch).
- Settings live in `localStorage` keys starting `shpc_`. `SHPSync` copies the synced ones to the account (Supabase
  `user_prefs`) so they follow the person to every device; each setting keeps its own timestamp and the newer one wins.
- Without a server connection the apps still run and queue what they need to send (usage in `shpt_q`, `shpd_ev`).

## Offline and caching (handle with care)

- Every app has its own service worker. Files are loaded with a `?v=N` version in the URL; when you change a file, bump its
  `?v` where it is loaded, or phones keep the old copy.
- Dashboard: bump `CACHE` in `sw.js` when its file list changes.
- Fast Pitch: `tools/navstamp.py` (run by the build) fingerprints every file into `pitch/offline.json`, so an update
  downloads only what changed.
- Fast Recruit: `tools/build.py` writes the file list and fingerprints into `recruit/sw.js`.
- Paths reps have loaded are cached on their devices. Do not move or rename files that pages load unless you also update
  every reference and the caches; a moved file looks fine online and breaks offline.

## Tools

| Script | What it does |
|---|---|
| `tools/build.py` | Builds Fast Recruit from `recruit/src/`, stamps nav versions, updates offline lists |
| `tools/ship.sh` | Ships to the live app: merges main, runs the checks, pushes |
| `tools/railcheck.py` | Side bar must be pixel-identical in all three apps (runs from the pre-push hook) |
| `tools/guards.py` | One check for each thing that broke before |
| `tools/shotcheck.py` | Screenshots every screen, before vs after, lists what changed |
| `tools/sweep/sweep.py` | Opens every page on 5 device sizes and reports crashes, errors, missing files |
| `tools/navstamp.py` | Stamps nav version + Fast Pitch offline fingerprints |
| `tools/art.py`, `pack.py`, `artifact-sync.sh` | Builds the private claude.ai artifact copy of the app |
| `tools/ics.py`, `search/build.py` | Build the calendar feed and search index |
| `tools/house/` | Blender pipeline for the 3D Home house (see its README) |
| `tools/ar/export.py` | Product USDZ files |
| `tools/git-sync.sh`, `githooks/` | Keep a local checkout in step with GitHub; pre-push railcheck |

## Shipping

- `main` is live: GitHub Pages republishes it within a minute or two of a push.
- `tools/ship.sh` is the safe way to push: it runs the guards, the side bar check and the screenshot check first.
- Branch `dev` is the Dev Branch: `main` plus everything that is not live yet. Only the SHP Design Hub's session writes it, and nothing is merged from it into `main`.
- New features get a What's New entry at the top of `SHP_WN` in `connect/whatsnew.js`; small fixes do not.

## Rules that must not break

- The iPad side bar looks identical in every app, every frame, both orientations (`tools/railcheck.py`). Never loosen that check.
- A filled shape never also has an outline. No overlapping elements. Always dark.
- Never show solar products.
- Admin-only features stay hidden from reps and managers.
- Pages remove their listeners when they close, or memory grows on every visit (the sweep checks this).

## Moving to Pulse

The plan is to move this app into Vivint's Pulse site, with Okta sign-in and roles from Vivint data. The port kit
(prompts, data contract, Snowflake tables, a `window.SHPBackend` template) lives on the `dev` branch under `port/pulse/`.
The key seam is `SHPData`: when `window.SHPBackend` is present it is used instead of Supabase, and `SHPData.sso` hides the
email/password screens. Keep new backend calls inside `SHPData` so the port stays a swap, not a rewrite.
