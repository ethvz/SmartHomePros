# Smart Home Pros App

Vivint sales tools in one installable web app, served by GitHub Pages at https://ethvz.github.io/SmartHomePros/
Owner: Ethan (Vivint sales manager). Used mostly on iPads (landscape + portrait), also iPhone.

Design rules: simple, foolproof navigation with no training needed; premium feel with intuitive animations; few words,
use graphics. It must behave like an app, not a website: no text selection, image dragging, callouts, browser zoom or rubber banding (overscroll-behavior none on everything)
(the shared `appLock` block in every page). Vivint Sans font, Vivint green rgb(5,229,175), lime rgb(223,255,26).
Vivint no longer sells solar: never show solar panels or solar products.
Never a fill and a border together: a filled shape (button, pill, tile, card, label, menu) has no outline or thin ring; outline-only
shapes are fine. Soft glow halos are fine.
Menu buttons stay put (Ethan 2026-12-28): choosing an option in a menu, tab row, switch or nav pill never moves or resizes any of its buttons
(guards `*choosing*` measure it in all three apps; a new menu gets the same check).
Mouse hover (desktop, Ethan 2026-12-17): text never grows or moves on a hover, except the names in Fast Recruit's home menu and section
menu (`--shp-hover: title`; the section you are on gets none). Everywhere else a hover recolours: the tile behind the words turns lighter
(lists, menus, pills, FAQ blades: `shade`), or the words / icon change colour when nothing is behind them (`tint`); outline-only buttons
only tint. Two big tiles Ethan kept growing as one piece (whole tile, nothing inside alone): Fast Pitch's product tiles (`tile`) and the
Dashboard's app tiles (`piece`). Since 2026-12-30 (Ethan) every Dashboard widget grows the same way (`.in > .wg`, `piece`, 12 px at most so neighbours never touch):
a click anywhere on it but its own buttons enlarges it, and over those spots its enlarge circle turns lighter (never over its own buttons). Calendar days only change their number's colour, no box. Shared block at the end of nav/shpnav.js; guard `desktop_hover_only_turns_lighter_grey`. Deliberate keeps: story rings, drawn phone bezels, table divider lines, rail dots whose dark fill only masks the line behind them.

## The two branches on GitHub (Ethan 2026-12-29)

- `main` = Main Branch: what reps get. It changes only through `tools/ship.sh` (below).
- `dev` = Dev Branch: the same files as the SHP Design Hub's Dev Branch, main plus everything that is not live yet. The hub's session writes
  it with each hub update, one commit per update, after a check for anything private. Nobody else pushes to it, nothing is ever merged from
  it into main (it holds unreleased pages Ethan keeps off the live app), and nothing merges main into it on its own.
- Work never starts on `dev` and never ships from it: use your own branch off main. (The old `dev`, a concept branch that a workflow kept at
  main, was deleted on 2026-12-29; it held nothing of its own.)

## Working in several sessions (never skip)

Ethan runs several sessions at once, and changes used to break each other. Every session follows this:
- **Your own copy.** Never edit files in the shared main checkout (`/Users/ethan/Documents/SmartHomePros`). Before your first edit,
  call EnterWorktree (a few words for the task) and work there on your own branch. Reading and answering need no worktree. Preview
  from your copy on its own port. Scheduled tasks use their own worktree too.
- **Say it back first** when a request could be read two ways: one line on what you will build and what will NOT change, then build.
- **Ship only with `bash tools/ship.sh --expect <screens>`**, never `git push`. It takes the ship lock (one session at a time), brings
  in what went live meanwhile, runs the guards and the screenshot check on the combined result, and pushes. `--expect` names only
  the screens the task is about (shotcheck names like `pitch-hub`, `recruit-why-vivint`, `dash`); `none` for invisible fixes; `all`
  only when Ethan asked for a change everywhere. Blocked = something else changed: fix it. If it really belongs to the task, tell
  Ethan which screen and why before widening `--expect`. Never bypass or loosen ship, the guards or the screenshot check.
  The pre-push hook refuses any push to main that did not come from ship.sh (it sets `SHP_SHIP=1` on its own push; never set it by hand).
  Proof the screenshot check works: `~/.shp-sweep/bin/python tools/tests/shotcheck_proof.py` (plants one word on 3 screens; passes
  only when exactly those are flagged on every size). Run it after any change to shotcheck.py.
- **Report what changed.** Every reply that ships lists the screens ship reports as changed, so Ethan knows where to look.
- **Say the version.** Every reply that ships (or reports a merged PR) states the app version, e.g. "Version v12.12.3". It is the small
  "v<month>.<day>.<n>" at the bottom of every menu (Dashboard, Fast Pitch, Fast Recruit; `.shpn-ver`, nav/shpnav.js), so Ethan can check
  his iPad runs it. `nav/ver.js` is written by `tools/navstamp.py` (every build, artifact-sync and ship.sh) from a fingerprint of the files
  reps run (Mountain time date; n = live's n + 1 the same day, else 1); `python3 tools/navstamp.py --version` prints it, ship.sh prints it
  as "Version:". Cloud threads run `python3 tools/navstamp.py` before committing, put the version in the PR description, and after
  merging main into a PR branch run it again (nav/ver.js is a build-written file: on a conflict take main's copy and re-run). Never edit
  nav/ver.js by hand. Every app's offline helper fetches nav/ver.js like its page (fresh online, saved copy offline), never cache-first.
- **Every break Ethan reports gets a guard** in `tools/guards.py` (a check that it stays fixed, proved by failing on the broken
  version), shipped with the fix.
- **One area per session.** If another session is working on the same page (its worktree branch touches the same files, see
  `git worktree list` and `git log origin/main..<branch>`), say so and let it finish first rather than editing the same file.
- After shipping: `bash tools/artifact-sync.sh build`, publish, `mark`, commit the manifest, `tools/ship.sh --expect none`.
- Hooks: session start in the main checkout says to move to a worktree; the end of a turn reminds you once if your copy has work
  that is not live (`tools/git-sync.sh`). Nothing auto-pushes any more.

## Layout

- `index.html` - SHP page, called **Dashboard** in the app (labels, menus, settings): rep background photo, stories row (incentives / announcements), 4 app tiles
  (Fast Pitch, Fast Recruit, Pulse -> https://pulse.vivint.com, The Playbook = coming soon), then the Door tracker widget (first, for everyone),
  who-to-call contacts, season calendar, feedback. Offline downloads only fetch what changed: Fast Pitch's `pitch/offline.json` carries each file's fingerprint and a version made from them
  (`tools/navstamp.py`, every build), and Fast Recruit's sw keeps unchanged files across updates (`HS`, `carry`, written by build.py); a cut-off
  download resumes. Offline downloads save on their own in the background, only in the Home Screen app (first open and every update, from the Dashboard) unless Settings > Download updates automatically is off (`shpc_autodl` '0', per device); no pop-up or menu (a row not yet saved downloads when tapped). Dashboard look: Dark by default, or Match system / Light (`shpc_theme`). Settings follow the account to every device: `SHPSync` (nav/shpnav.js) notices writes to the synced `shpc_*` keys and keeps them in user_prefs 'settings' (each setting has its own time, `kt`; the newer one wins setting by setting, so the side bar's order and hidden pages in `shpc_order` survive changes to other settings on other devices; a write of the same value is not a change); automatic downloads are never synced. Settings (gear): Open on launch (last used / SHP page / an app,
  localStorage `shpc_launch`, last app in `shpc_last`) and Offline downloads (drives each app's own service worker).
- `pitch/` - Fast Pitch (sales presentation). This folder is Fast Pitch's source of truth: edit it in place.
  Doorbell Camera Pro > Compare: one synced side-by-side clip per competitor (`assets/db/cmp_<k>.mp4`, Vivint | competitor, cut
  from the old Fast Pitch recordings) and Why We Win pills that open white proof cards (DBK/DBW, `assets/db/cw_<k>_<i>.webp`).
  Both brand views share one `.cmx` layout (Full comparison row, then the Why We Win list left, Vivint clip above the competitor's right;
  `CMXC` crops one side-by-side clip twice, `cmxFit` lays it out). Why We Win has no pop-up: a reason swaps both boxes to its proof
  (`cmxProof`: each half cropped into its own box from `PFC`, measured gutters; 0 = one picture across both) and its text shows under the list.
  Outdoor Camera Pro > Compare works the same for 8 brands, all data in `assets/oc/oc.json` (made from the iCloud folder
  "Outdoor Camera Comparison"): main clip `cmp_<k>.mp4`, pills -> cards with pages (`oc_<k>_<pill>_<page>`), the i note, a ref still.
  `pitch/assets/tour/` is the 3D Home (three.js): a one-storey 3 bed / 2 bath ranch (Blender model + Cycles lightmaps in
  `house.jpg`) the camera walks through room to room (night lighting). It shows the outside at eye level and switches to the dollhouse
  on its own when the camera looks down from above (no switch). The house is mid-century modern (stone wainscot, olive kitchen open to the great
  room, oak planks, wall art, drapes and roman shades on the windows, floating shelves with plants, black garage); the cul-de-sac and the soft neighbour homes are drawn by the page, not baked. The Smart Hub and Keypad
  throw a downcast light bar wash on the wall in the arm-state colour (`downBar` in `demo.js`). In a product
  close-up the benefits are a still list beside the product and, in landscape, the product carousel stands down the left edge. In the Smart Hub / Vivint App
  emulator close-ups a pinch in goes back to the whole home (`pinchWatch` in demo.js, also inside each emulator frame); while an
  automation plays, holding the 2× pill in its caption doubles the speed (`CLK` / `setSpeed`: tweens, waits and flights) and a pinch in ends it like Skip. See `tools/house/README.md`.
  **3D in Specs** (Ethan 2026-12-29): every product's Specs shows the product itself in 3D on the audio-booth wall (`pitch/assets/spec3d/`: `sp3.js`
  watches the page and puts one small frame, `index.html` + `spec3d.js`, over the still photo; drag turns it, Reset view, See inside on the
  Outdoor Camera). Only while Specs is open, never two 3D scenes at once (it closes for the 3D Home and the Smart Hub, and they for it), and
  leaving takes the whole frame away. The still photo stays until the 3D is ready, or for good if it fails. `ON` in sp3.js switches it per
  kind of device (phones start on the photo; `?sp3=1|0` on one device). No 3D for the recessed door sensor (no model). The Thermostat's and Keypad's light is worked out live from the bar as it stands and brightens the booth's own foam (`GLOW` / `light()` in sp3.js, a color dodge inside `.sp3bg`), so it follows every turn, on iPhones too. Only the product's outline takes a finger (`shape()`, strips from `SP3I.bands`); beside it the page scrolls. Guard `specs_light_follows_the_turn_and_swipes_beside_it_scroll`. The product files are light
  copies of the 3D Home's models, `<k>.l.jpg` / `.s.jpg` (phones), made by `tools/spec3d/bake.py [k]`: run it, then `turn.py` (first pictures and the iPhone turn), when a model in `assets/tour` changes; guard `specs_copies_are_made_from_todays_models` fails until both are done (`made.json`).
  `tools/spec3d/memcheck.py` = memory per product and screen (budgets 60 MB phone, 120 MB others). Guard `specs_3d_view_turns_and_shuts_down`.
  PreView and Bird's-eye view (they replace the old links to the separate "Vivint AR App") are for everyone since Dec 10 2026: the
  `fpadm` script at the top of pitch/index.html now always sets `html.fpadm` (it used to check shp_gate.role for admin|owner), which shows anything with class `fpadmo`; put the role check back to hide a future concept.
  PreView is the 3D Home's third format (Tiles | 3D Home | PreView, `data-hm="pv"`; `assets/tour/preview.js`, loaded the first time
  it is turned on): the house stops drawing and the product carousel stays where it is on every screen. An Object | AR switch (AR
  first) and the name pill are centred on the app; the switch sits on Fast Pitch's header row level with Tiles | 3D Home | PreView
  (measured from `#hmode`, `--pvY`), or just under it where the row has no room (upright iPhone). Object: the product alone on a dark
  backdrop. AR: the rear camera fills the screen (the product shows once it is live) and the product is drawn into it at its real
  size by its own three.js renderer, upright to gravity and facing the iPad, kept in place by the motion sensors. Safari gives web
  pages no surface tracking (no ARKit, no WebXR), so it appears in the middle of the screen (`spawnDist`: real size, about a third of
  the screen) and the rep moves and sizes it onto the wall or floor. Touch: one finger turns it like a ball, two fingers move it with
  the fingers, pinch nearer / farther (0.5x to 4x the start distance), twist turns it on the screen, double tap resets; the camera button on the name pill freezes a snapshot (`#pvShot`, Share / Back); near square-on
  it settles square-on; it never leaves the open part of the screen (`keepOn`). The Smart Lock shows only its outside keypad. iOS asks for the motion sensors only on a tap, so the taps that open PreView ask
  (`fpMotionAsk` in pitch/index.html, and the 3D Home close-up's "See it here" pill, which opens PreView on that product). Apple's AR
  Quick Look is no longer used (it cannot show the carousel or take these touches); the `.usdz` files from `tools/ar/export.py` stay in
  `pitch/assets/ar/` and `ar.json` still says which products go on a wall. On product pages PreView is the third choice of their own Tiles | 3D Home | PreView menu (`#tourBack`, opens PreView on
  that product). On the camera pages Bird's-eye view is its own button just under the section menu, the menu's width and look, dimming with
  it (`#fpTools`, `.idle`; a round button above its right end on iPhones). Bird's-eye view (menu > More and
  those buttons; a `.page.fpf` frame pinned to the stage by `fpfFit`; `pitch/assets/cover/`, Leaflet + Esri imagery/geocoding, online
  only): find the home, drop Outdoor Camera Pro / + Spotlight Pro / Doorbell Camera Pro, drag to move, drag the dot to aim and set
  range, Blind spots dims what no camera sees. Plans save by themselves (`shpcov_plans`, synced as user_prefs `cov_plans`). Its view
  angles and the doorbell's 30 ft range are estimates (see DEV in cover/index.html).
- `recruit/` - Fast Recruit (recruiting presentation). All three apps live in this one repo. Its source is
  `recruit/src/index.src.html` (with `recruit/src/STATE.md`, `crash-log.md`, `bake.py`): edit that, never `recruit/index.html`, then run
  `python3 tools/build.py`, which writes `recruit/index.html` from it (and the menu's section lists in `proto.json`, the `recruit/sw.js`
  version) and applies the Smart Home Pros patches. Its pictures, videos and `boards_*.json` pages sit in `recruit/` itself.
  The old ethvz/Fast-Recruit repo is retired (moved here 2026-12-02); nothing here reads from it any more.
- `nav/shpnav.js` + `.css` - shared navigation. iPads (shortest side 600+), in Fast Pitch, Fast Recruit and the Dashboard (once signed in): a black side bar down
  the left edge. Top: hide/show (the side-panel icon, fixed in the bar's top spot `.shpn-rsp`), back (only when there is somewhere to go back to: the exact last place, see
  below), then the download ring (one ring for the whole app, the same in every app: both apps' offline copies; `SHPDl` in shpnav.js is the one
  download manager, shared by the ring and Settings > Offline downloads' single Smart Home Pros row; last status in `shpc_dls`; it sits under Back, or moves up
  under hide/show when there is no Back). Centred: the page buttons (Dashboard to More; the microapp buttons are the ones between them): Dashboard, then the four apps, Contacts and Calendar in one order (`shpc_order.rail`, the bar's own order: moving the Dashboard's
  tiles never moves the bar). **The four apps are locked in** (Ethan 2026-12-29): always on the bar and in the phone's bottom pill (`.hfoot`: Dashboard, Pitch, Recruit, Pulse, Conveyour, More; Contacts is in the menu), no -, never under More. Hold an icon 2 s for edit mode (`shpn-redit`): the icons wiggle, drag to reorder, the - on a Tool takes it off the bar (`shpc_order.railoff`); a tap elsewhere ends it. More (three dots, last, fixed) lists what was taken off: tap to open, + to put back, Edit bar. The page buttons are always centred on the bar. Buttons stay full size: when the microapp buttons don't all fit, they scroll in a list showing as many as fit (min 2, `duoZoom`/`duoList`, `--shpn-rsh` height), fading only at an end with more; only a screen too short for 2 shrinks them (`--shpn-rz`). New users (no `shpc_order.rail`/`railoff` yet) get the four apps and the Counter on the bar, the rest (`ROFF0`: Contacts, Calendar, Forum) under More; the first edit saves what was off. A thin line sits under Dashboard on every bar (all the same icon + name look). **Names (Ethan, 2026-12-29):** the menus list everything under "Tools", the four apps first (Fast Pitch, Fast Recruit, Pulse, Conveyour; full screen), then Calendar, Contacts, Forum and the Door counter; Admin > Permissions still groups the four as Apps. The other Tools are cards over whatever is open, never pages of their own: in the apps through the Dashboard's see-through frame (`embOpen('cal'|'calls'|'forum'|'doors')`), on the Dashboard in place (`homePg`); smaller than the screen (`--tlm` in index.html, `.wov.tool`, `.mc-pn`, `.fm-pn`), X top right, a tap on the dim edge or the button again closes it; their button lights and the app's stays lit. Old `index.html?pick&pg=calls|cal|forum` links open the Dashboard with that Tool over it (`pgArrive`, then drops ?pg). A Tool open over an app counts in Insights as that Tool on the Dashboard (`SHPTrack` `tool()`). Bottom: your photo
  = Settings (ring-sized, 40px; one button: the account row at the top of Settings opens Account settings), then the spot for the hamburger (`.shpn-rmsp`): the menu button is one body-level
  button (`.shpn-rmn`) in the same place with the bar open or hidden, on the footer line (level with Fast Pitch's All Products pill and the Vivint wordmark; Pitch's
  `--fpBarY` keeps its footer row on it with the bar open upright). Its three lines turn into an X while a menu is open (`.shpn-mb`); the menus have no X of their own on iPads.
  Opening the menu with the bar hidden brings the bar out until the menu closes (`railTmp`, shpc_rail unchanged). Notifications live on the Dashboard only (its header bell; not on the bar). On the Dashboard the bar replaces the header's
  menu, gear and photo, and its Contacts / Calendar / Forum open the Dashboard's pages in place. The Dashboard's menu opens from the bar only: with the bar hidden the header shows no menu button (`html.shpn-home.shpn-hasrail .hbm`); phones keep theirs. Hidden, the app is
  full width again: top left the show button (glass) and Back; bottom left the hamburger (`.shpn-rmn`, on the footer line where Fast Pitch
  draws its wordmark, pure CSS from the screen size) with the Vivint wordmark right of it (Recruit `.shpn-rlg`, Pitch's own `#barlogo` via `--fpLgL`; the Dashboard has no wordmark there).
  Back steps through the exact places you were: in the app first (Pitch `fpCanBack`/`fpBack`: Products card, 3D close-up, Why We Win proof,
  compare brand, tabs, pages, 3D -> tiles; Recruit `FRNAV`: overlays, pages, section jumps), then across apps: each app notes its place
  (`shpn_last`, Pitch `fpHere()` -> `#go=`) and arriving adds it to `shpn_trail` (sessionStorage). Every Vivint logo goes straight to the
  Dashboard. On iPads the pages' own back buttons are hidden (Pitch `#bkPill`, "Compare others", the 3D Home's `#back`); iPhones keep them.
  Every menu (Dashboard, Pitch `#drawer`, Recruit `.dw`) is a square, top-to-bottom panel that unrolls out of the bar (clip-path
  reveal, in the bar's black); full screen on an upright iPhone. There, while a menu is open, the same bar shows down the left edge (shpnav.css, phone portrait:
  its menu button is an X that closes the menu; the menu sits right of it and loses its own X and app row). The menu button is an X on iPads too while a menu is open. Open/hidden in `shpc_rail`; the photo comes from `shpc_me` (shp-poc.js);
  an inline `shprail` script in each app page reserves the bar's space from the first frame. Account settings and the gear menu open
  right over the app: the SHP page in a see-through frame (`index.html?embed=account|settings`, `shp-embed` in index.html + shp-poc.js).
  Apps fit right of the bar: `--shpn-rx` (Pitch's safe-area probe, Recruit's fit() via `SHPNav.railW()`). Phones keep the corner.
  Pages run under the status bar on iPads (no top/bottom fades): Fast Recruit's fit() `edge` (content below the clock via `--edgeT`), Pitch's safeBox starts at y=0 when the short side is 500+ (`__satPx`, `--fsat`,
  `#topband` moves pages below the row, `gtPlace` puts the page name beside the wordmark). Upright iPad, bar hidden: Fast Recruit's
  `hdrRow` script fits the header links, Guide and Onboard now on the top row. Sales rules is a pill beside the star (not on upright iPhone).
  Pinch in on the Contacts / Calendar / Forum cards to close them (`pagePinch` in shpnav.js).
  Pinch in on Fast Pitch's or Fast Recruit's home screen (every size) to go to the Dashboard (`pinchHome` in shpnav.js: the app's
  #stage shrinks with `scale` + `translate` over the real Dashboard, `index.html?peek` in a frame loaded while on the home screen; Pitch's 3D Home and other pages keep their own pinch).
  On phones (no side bar) the Dashboard's header is menu (hamburger), title, stories, Notifications, settings, your photo.
- iPhone Duo (Ethan, 2026-12-30): no resting side bar on it, whatever `shpc_rail` says; the menu button stands top left and opens the app's own menu with the
  side bar beside it. The layout follows what iOS reports, live (`duoTag` in nav/shpnav.js), never the model or iOS version: some launches give the page the column
  at the right edge with iOS's clock and battery (right margin 84: 461 to 469 wide closed, 951x669 sideways; pages draw and take taps there), some don't (382 wide, 867x669).
  With it (`html.shp-strip`) every pill (Dashboard `.hfoot`, Fast Pitch `#duoStrip`, Fast Recruit `#pfoot`) stands in that strip under the battery, on the clock's
  center line (`--st-c`, 48 px from the right edge); a long list scrolls inside it. Fast Pitch home's categories lie along the bottom on every Duo, words only, and swipe sideways (Ethan 2027-01-01; `#barRight`, guard `duo_pitch_categories_lie_along_the_bottom`). Pictures, backgrounds and
  sideways rows run on behind the strip, no fade; words, buttons and tiles stop before it. Without it the pill is along the bottom (`html.shp-duo-side` when open).
  Open and upright (`html.shp-duo-up`, 669x869): a pill along the bottom, the header just below the 82 px iOS keeps for its clock (taps there never arrive; `DUOHR`).
  Every Duo pill is frosted glass (`--dg*` in nav/shpnav.css). The upright one is as wide as iOS's own clock and battery pill above it (54, Ethan 2026-12-30) and shows icons only, closed and
  open sideways (`html.shp-noname`, Ethan 2027-01-01, Apple's rule; a name for VoiceOver stays), 12 px between pills, the last one ending 24 px above the bottom. The pills along the bottom keep their names. More in the Dashboard's pill = tools of the whole app (`SHPNav.tools`).
  Back (the shared one, `.shpn-rbk`) stands at the top of that strip just under the battery (`--st-k`), closed and open sideways (Ethan 2027-01-01, Apple's rule; guard `duo_back_stands_at_the_top_of_the_strip`); menus start below its
  place (`--st-t`), also when it isn't there. Left alone 2 s the upright one fades and shrinks toward its foot on the clock's center line (never to the corner, Ethan 2027-01-01) with the Bird's-eye button (`html.shp-midle`, `SHPMenuWake`; a tap lands first, then it grows back);
  Fast Pitch home, About, Videos and Yard Sign share one pill there (`#duoMore`: Products, About, Videos, Yard Sign). No space is kept at the left for the old section menu (`setVars` in pitch/index.html).
  Specs is always dark, in Light too, and turns the menus dark while it is on screen (`__fpDark`). Guards `duo_*`, `specs_stay_dark_in_light_mode`.
- Light look (Settings > Light; Ethan 2026-12-30: every page). Fast Pitch: `READY` in pitch/index.html's head (1 = light, 2 / 3 = one full photo: words stay
  white, `html.ltph` turns only the menus white). Fast Recruit: every section but the full photos (`PHOTO` in recruit/src's head script); `ltPaint` reads a
  section's dark colours once and gives each element a light one (`.lc` words, `.lb` fills, `.lr` lines; `.ltm` stops transitions while it reads, `ltBack`
  puts them back when a page rewrites its styles), so new sections turn light by themselves. Specs always stay dark, menus too. Same place and size in both looks.
  Fast Recruit paints every section light as it loads (`ltAhead`), never on arrival, so no white words flash; a section being read has `.ltr` / `.ltm`. Background photos stay, washed out
  (`.ltp`), and only the black shades go (`.lts`). Fast Pitch parts that stay dark carry `.ltkd`. No drop shadows on buttons, menus, tiles or cards (Ethan 2026-12-30); a product keeps a soft one on the floor.
  **Light = the same app as dark, only lighter** (Ethan 2026-12-30): frosted glass stays glass (`.lf` keeps dark's blur, a thin white tint and sheen), menus step back when idle (as far as names
  still read 4.5:1), photo colours show through the veil. **Everything is right on the first visible frame**: floor shadows (`SHPFloor`, script `#shpfloor` in both apps' heads, same text)
  come with the product, colours change without a fade when a page opens (`html.ltnow` Pitch, `html.frin` / `.rv-now` Recruit). Guard `light_is_right_from_the_first_moment`. New rules use a class, not `:has()`.
  Dashboard banner: one rule for every announcement, built-in or posted (Ethan 2026-12-30): the graphic fills most of the header, never blurred, no solid black; only a see-through fade under
  the typed title and description (`d` in POSTS, the typed text of a posted one). `fRead` looks at the picture once: nothing fine at its left = edge to edge (`data-lay` full); words of its own =
  whole and large at the right, its own colour going on to the left (side); on an upright phone such a flyer shows alone. Its headline may stand behind the header buttons (Ethan's yes).
  Nothing is set by hand per flyer (guard `every_banner_picture_fills_the_header`).
- `connect/desk/` - the app on a computer (Ethan, 2026-12-28): a mouse, no touch, 1000+ px wide (`deskOn` in nav/shpnav.js, `html.shpn-desk`); phones, iPads
  and the Duo never load it. `desk.js` draws the side bar with words (`.shpd`, 232 px, 264 from 1680 px, 72 as icons: `shpc_deskmin`; the icon bar stays the
  fallback when the file is missing): main pages 1-5 (the arrow opens an app's page list beside the bar), pinned Tools (`shpc_deskpin`), All tools, recents (`shpc_deskrec`, four fixed places), Settings; page
  pictures under the mouse; Command+K; `?`; right-click menus (`SHPDesk.menu`). It follows `shp_gate` like every menu. Control+B = words or icons. **Picking something never moves or resizes a
  menu's buttons** (Ethan, 2026-12-28): nothing opens inside the bar, Back keeps its space, icons and words share the same rows.
  Menus over other content are frosted glass and a page picture is only the screen, its name top left over a fade (Ethan, 2026-12-28; Settings over an app gets
  its glass from `glass()` in desk.js, under the frame). Playwright's WebKit draws no backdrop blur: look at glass in Chromium.
  `pages.json` is written by `tools/desk_pages.py` (every build), the pictures `pv_*.webp` by `tools/desk_previews.py [main|tool|pitch|recruit]`: run it when a
  page's look changes. `tools.js` / `tools.css` (`html.dkt`): Contacts as a list with the open team beside it (drag the edge, `shpc_deskcw`), large monitors.
  Not in any offline list yet. Fast Pitch's section rail has no pictures (Ethan, 2026-12-16). Guards: `desktop_*`, `control_b_*`.
- `nav/editmode.js` + `nav/comments.js` - Feedback on any spot (Ethan 2026-12-15; replaced the admins' floating Edit mode pill the same day).
  Who: managers and up, plus reps an owner switches on (FEATS `comments`, off for `role:rep`; server `shp_perm('comments', ['role:rep'])`).
  The Feedback button (speech bubble, `.shpn-rcm`) sits in the side bar above your photo; every menu's Feedback link (`SHPNav.feedback`,
  the Dashboard's `shpcFeedback`) starts it too, and falls back to the old form only for people without it. shpnav.js `cmOk()`
  (`window.__shpeOk`: cm / adm / ai) decides; never with the artifact, `?art` or SHPBackend. On: green glow, a top bar (General, Done), a
  cover that takes every tap; a tap outlines the part (frames too), Bigger / Smaller, a card that asks for a specific comment (too short is
  refused) and an optional picture. Rows: Supabase `spot_comments` (rpc `shp_comment_add`, `supabase/comments.sql`) with target, device,
  `go` (the address back) and `spot` (Fast Pitch {go}, Fast Recruit {fn, sid} from `FR.snapshot().at`). Comments are private: the writer
  and admins/owners read them. Admins/owners (as seen now, not while viewing as a rep) also load comments.js: badges of unseen feedback on
  the bar button, the Dashboard app tiles, Fast Pitch `#mitems` and Fast Recruit's menu pages/rows; Notifications > Feedback (`.annx .cmp`,
  pill `data-t="cm"`, counted on the bell); a tap goes to the spot (`shpe_focus`) where the card shows Delete / Apply. Apply writes an
  editable prompt and Send to Claude (FEATS `editmode`, admins/owners): rpc `shp_comment_apply` -> `edit_requests`
  (`supabase/edit-mode.sql`), then edge function `shp-edit` fires the "Edit mode requests" scheduled task (hourly, secrets
  `EDIT_FIRE_URL` / `EDIT_FIRE_TOKEN`, never in the app). Crash reports still go to `feedback` (SHPFeedback) as before.
  Feedback push (Ethan 2026-12-18, `supabase/feedback-push.sql`): each new Feedback form row (not crashes or automatic Return checks) and
  page comment calls shp-push (`t` 'f' / 'm', rpc `shp_push_fb`) and pushes to admins/owners with FEATS `fbpush` on (off for every rank
  and the Admins column: owners only) unless Settings > Feedback is off (`shpc_fbpush` '0', synced); a tap opens Settings > Feedback
  (`shp:feedback`) or Notifications > Feedback (`shp:cm`).
- `dock.js` - shared editor pill (Edit layout + Screens), draggable, shown to editors.
- `screens.html` - device-size simulator for the dock's Screens button (gitignored; artifact-only, so Screens
  404s on GitHub Pages - un-ignore it if wanted there).
- `sw.js` - offline cache for the SHP page only (bump `CACHE` when its FILES change). Each app has its own worker.
- `connect/` - SHP page assets.
- `connect/poc/` - accounts on the SHP page (on for everyone): no passwords (Ethan 2026-12-17): sign-up and every sign-in are the Vivint email + a 6-digit code emailed to that inbox (Supabase /otp then /verify, `SB.signUp` / `SB.signIn` / `verify`; guard `sign_in_is_vivint_email_and_a_code_no_passwords`; sender = a Gmail made for the app, ~500 emails a day; nobody is signed out automatically (Ethan 2026-12-20: no 3-day / 30-day rule, never add one unasked); only the server ending a sign-in signs a device out, never lost signal or a 5xx; sign-up asks name, phone, division Evolution /
  Puma / Coalition / Triumph), roles rep (every new account) / manager / admin / owner (Ethan's email, matched by SHA-256 fingerprint, is the founding owner;
  your name in the gear menu opens Account settings: photo, email, password; managers and up get the gear menu's Admin page: people with photos and last sign-on, sortable, who is active, app usage (managers their division); its Map tab (`mapView` in shp-poc.js) puts a dot at each person's shared city (rep_locations, placed at the city's centre from connect/cities.json, Leaflet from pitch/assets/cover over Esri's dark gray canvas, online only), dots near each other merge with a count, zoom from the country to about a state, filters Active now (last 10 min) / Today / This week / This month / All time; only owners change roles incl. owner, apps, remove access; its Permissions tab (`permView`, admins and up see it, only owners change it) is a grid of features (`FEATS` in shp-data.js: apps, Tools, `fpx` = PreView + Bird's-eye view) by role or by division, rules in Supabase `perm_rules` (no row = on); someone sees a feature only when their role AND division allow it AND their own People switch is on, owners always see everything; `applyPerms` folds it into `access.apps` / `shp_gate.apps`, so every existing app/Tool check follows; to make a new feature switchable add a FEATS line and hide it where `shp_gate.apps[key] === false`; Admin and Owner are app powers: owners see everything, admins follow the Admins column, everyone else needs rank AND division; Fast Pitch and Fast Recruit rows drop down to their pages: `fp_<page>` (`FP_PAGES`, pitch `__fpOff` hides `[data-go]` and `go()` refuses) and `fr_<section>` (from recruit/proto.json; recruit/src hides them like coming-soon sections, `OFFS`/`STD`); inside an app or Tool are FEATS with `in:` (rows at the top of its drop-down): Fast Pitch `fp3d` 3D Home, `fppv` PreView,
  `fpbe` Bird's-eye view (pitch head script classes `fp3d` / `fpadm` / `fpbe`, elements `.fp3do` / `.fpadmo` / `.fpbeo`; `fpx` = the old
  combined switch, still read through `INH`), `fpsoc` / `frsoc` each app's Shareable content (Selling / Recruiting library), Calendar
  `caladd`, Announcements (`ann`) `annpost`, Forum `fmpost` and `fmdel` (delete others'; server-checked by `shp_perm` in supabase.sql,
  like `ann` / `annpost`); **the switches follow each other (Ethan 2026-12-17)**: one answer per person and feature, `SHPData.permEff(person, key)`: the People card's Apps / Tools switches, its Permissions list and the closed card's count all show it, and a tap on either writes what is needed (their own switch, or a `user:` rule when rank or division has it off); a switch inside something that is off (`permParent`: FEATS `in:` / `need:`, `fp_` -> pitch, `fr_` -> recruit) is off too (`applyPerms`), dimmed on the grid (`.gone`) and on the card ("Fast Pitch is off"); Fast Recruit's coming-soon sections (`SOON` in shp-data.js = recruit/proto.json `ph`, keep in step: guard `permission_switches_sync_and_work`) each carry their own answer and follow `frsoon` for a rank / division until they have a rule; `frsoon` shows on only when all are on (a dash for some, `soonAll`), a tap on it sets them all, and for one person `setSoonUser` writes each section; Feedback is three switches in their own group: `fb` General feedback (the form; off and no Page comments = no Feedback link anywhere, `html.shp-nofb`, shpnav.js `fbSync`), `comments` Page comments, `editmode` Send to Claude (`need: 'comments'`; off for every rank and the Admins column to start, so owners only); `home` (Dashboard) is on the grid too; **anything switched off is not there at all for that person** (Ethan 2026-12-12: no lock, grey, gap or hint;
  Dashboard app tiles close up, Fast Pitch home tiles close up via `tileClose`, What's New / search drop links to it via `SHPData.goOff`,
  What's New `f:`); Admin > People: each open card ends with a Permissions drop-down (`permBox`) of the same switches for that person,
  filled from rank and division; a change that differs is a `user:<id>` rule (that person alone) and their closed card shows a key;
  Fast Recruit's coming-soon sections are FEATS `frsoon` ("All coming-soon sections", the first row of Fast Recruit's drop-down via `in:`, not in the Made for list: they are unreleased, not personalized; starts off for every rank, on for Admins; each section also has its own `fr_` switch); **every personalization made for one division or role gets a FEATS line with `for:` (who it was made for) and `off:` (where it starts off)**, so it shows in the tab's "Made for a division or role" list (e.g. `rcalc`, the Evolution recruiter override calculator); "Off right now" lists every switch that is off), My FP+ / Watch list / Team board / Announcements widgets
  (FP+ are sample numbers until Pulse), usage tracking. Everything goes through `SHPData` (`shp-data.js`). Supabase free plan: 5 GB downloads a month, so lists never carry photos: rows have `avatar_v` (a fingerprint), the photo comes once from `people_avatars` and stays on the device (`shpd_av`); `sw.js` keeps ann-files photos (cache `shp-ann-1`); uploads are shrunk (1600 px, avatars 256 px) (guard `profile_photos_download_only_once`). Accounts live
  in Supabase (project clnfoxrdymusstlmiepi, set in `config.supabase`; schema + security in `supabase.sql`, Confirm email off); see its README.
  Signed out, everything but `connect/site/` sends people back to the SHP page: an inline `shpgate` script heads every app page
  (build.py adds it to Fast Recruit), and `nav/shpnav.js` also handles turned-off apps.
  Names: First name + Last name are both required (sign-up, Account settings; saved as one `profiles.name` "First Last", `nameCheck` in shp-data.js);
  an account with only a first name is blocked by an "Add your last name" card on the Dashboard that cannot be closed (`maybeName`, filled from the email by `nameGuess`, Sign out the only other way; Fast Pitch / Fast Recruit send them back through `shp_gate.nm`).
  Creating an account asks for the Vivint badge ID (`profiles.badge`); signing in is just email + emailed code, never a badge
  screen (older accounts without one can add it in Account settings). The sign-in form says these are not Vivint Okta credentials. Every page is `color-scheme: dark only`: iOS light/dark mode must not change anything.
  First sign-in on a device offers Add to Home Screen (steps per platform, `shpc_a2hs`; also in the gear menu). In Safari / Chrome on an iPhone or iPad the sign-in screen starts with those steps (`hs` view in `signInScreen`, Ethan 2026-12-18): iOS keeps the Home Screen app's sign-in apart from the browser's, so signing in first and adding the app after cost a second emailed code; "Sign in here" stays (`shpc_hsweb` remembers it); guard `sign_in_asks_for_the_home_screen_app_first`.
  Managers (to their division) and admins and up (anyone) post announcements (title, description, photos/files) from the + in Notifications > Announcements. Posted ones join the
  header circles (`window.__annDb`) and open as a card in the story viewer, where admins and up edit or remove them. Ethan's account
  (founding owner) can view the app as Rep / Manager / Admin / Owner from Account settings (`shpd_viewas`), and in any division (admins and owners can too; `shpd_viewdiv` {u, d}, only for that account: `me.team` is the previewed division, `me.realTeam` the saved one; this device only, never saved to the server; the calendar feed keeps the real one). Apps read the division from `shp_gate.div` / `SHPNav.div()` for division-only features.
  Social media library (menus: SHP page, Fast Pitch footer, Fast Recruit's Social media link; opens over the apps through the
  embed frame): Recruiting | Selling, starter photos in `connect/social/` (SOC in shp-poc.js), admins add more (Supabase
  `social_posts`, same `ann-files` bucket). Share / Save / Copy caption.
  Its third tab, Customer videos (Ethan 2026-12-29), is Fast Pitch's Video Library for customers who aren't there in person: `connect/social/videos.json`,
  written from `#p-videos` in pitch/index.html by `tools/navstamp.py` (every build), so a new library video joins by itself; a tile with `data-noshare`
  stays out (none now: Ethan 2026-12-30 kept the two Welcome videos in until the new one comes). Share sends the video file, never a link. Guard `customer_videos_send_the_video_itself`.
  Notifications (the bell; index.html `.annx`) is one page with pills (swipe a panel sideways for the next; no total count in the header, only each pill's new count): Announcements (the grid: + tile, hold to wiggle, archive), What's new,
  and Activity (admins and up only for now; a "Coming with Pulse" placeholder for customizable notifications such as watch-list production).
  What's New lives in Notifications > What's new (`.annx .wnp`, painted by shp-poc.js; Settings `#stWn` is one row that opens it; data in `connect/whatsnew.js`): **every new feature or bigger change gets an
  entry at the top of SHP_WN** (date, short title, one line, `go` target that a tap opens: `pitch:<page>[/<tab>]`, `pitch:3d`,
  `recruit:<section>`, `shp:<place>`); small fixes and polish do not. Fast Pitch handles `#go=` deep links. Unseen entries
  count on the bell and the What's new pill until that pill is opened (`shpc_wnseen`; `shpc_wnnew` and the gear dot are gone).
  Admins and owners swipe an entry left to delete it for everyone, like Mail (`wnSwipe` / `wnDel` in shp-poc.js, red Delete grows beside the row, Undo toast):
  a hide, not an erase: its key `<d> <t>` goes in Supabase `wn_hidden` (everyone reads; only admin/owner add or remove, by RLS), cached in `shpd_wnhid`;
  the 7 AM push skips hidden entries and any entry whose `f` or `go` is switched off for that person (`shp_feat_ok` / `shp_go_ok` mirror applyPerms / goOff: keep them in step).
  **The four apps are widgets too** (Ethan 2026-12-29), from the first frame and for everyone, on top until moved: they are tiles of the widget grid (`.more .in > .card`);
  `.cards` in the banner is only their empty room (`--mixh`). The script under the grid lays everything out before the first paint. Saved in `shpc_order`: `mix` (every key in
  order), `az` (the apps' sizes), `secs` (the widgets alone) and `tiles` (the apps alone); apps stay out of `secs` and `shpc_wsz` because an older version on another device
  rewrites those. Always save through `shpcSave()`. The grid fills its gaps, so a drag that would fall back into its own gap swaps the two tiles instead (`moveTo`). An app's size is a part of the row (`--sw`, a quarter), not a number of columns: 8 on an iPad, 12 or 16 on a computer; `shpcFill` gives columns left empty at a row's right end to the tiles beside them (guard `the_top_row_of_apps_fills_the_width`). Mini and Small are the app's own color fading over its video with only a big bold name, so they stand out. Reset layout (edit mode only) gives back the
  first layout, with Undo. Guards `the_four_apps_are_widgets`, `the_apps_are_widgets_from_the_first_picture`.
  Edit mode: a + tile at the end of the grid adds back removed widgets. Everyone sees only Calendar and Who to call; the other
  widgets are for admins and up (off until added with +). Admins and up add calendar events (everyone or chosen divisions) and
  remove any event (Supabase `cal_events`), and edit the social library in place (hold, x, drag; `social_layout`).
  `SHPPrefs` (nav/shpnav.js) keeps per-user settings in Supabase `user_prefs` (Fast Recruit's named Custom flows, key `fr_flows`; the old single-flow key `fr_flow` is only read once to carry it over).
  Usage insights: `SHPTrack` (nav/shpnav.js, top window only) counts per person and day active time per app, section views + time
  (Pitch `window.__fpWhere`, Recruit `FR.snapshot()`, Dashboard open dialog), Custom flow adds (Recruit `addFav`), sessions/device,
  hour of day, Dashboard taps (`SHPData.track`) and script errors; queued in `shpt_q`, sent each minute to rpc `shp_track` (table
  `usage_daily`), or kept in `shpd_ev` without a server. Admin > Insights (`insightsView` in shp-poc.js, rpc `shp_insights`) and the
  People rows (time today / this week / all time); Export makes a CSV.
  Fast Recruit on iPads: every section photo fills the screen with no black fades; the only shade is a soft one behind the section
  menu while it is open (the Background's ::after). Page changes keep the outgoing page's header on screen (a "ghost",
  `destroyLayer(old, true)`) until the next page shows, and `__hdrRow` lines the new header up first, so the header never blinks.
  Fast Recruit Marketing (boards_Why-Vivint.json): the commercials play in the app (`INAPP` -> `vid_<hash>.mp4`, from iCloud
  "Smart Home Pros App"; Undercover Boss stays a YouTube link) and a silent hero reel (`vid_2900f87e…`, "Hero reel") loops behind
  the section; on iPads it plays in the pinned background copy (`pinSlot` hands play/pause to it). The artifact leaves the four
  big commercials out (256 MiB cap; their buttons fall back to the YouTube link) and `recruit/social_*` and `connect/vcf/*` (512-file cap; `tools/art.py` stops when a build goes over).
  Fast Recruit's coming-soon sections show to admins and up only. Feedback is a thin bar at the bottom, not a widget.
  Feedback: every menu's Feedback link (`SHPNav.feedback`, the Dashboard's bar) opens one form (`feedbackSheet` in shp-poc.js, over
  the apps through the embed frame). `SHPFeedback` (nav/shpnav.js) adds the place, device model, screen, orientation, version and
  app state, and sends crashes by itself (script errors, and an app that closed on screen); rpc `shp_feedback`, table `feedback`.
  Settings > Feedback (admins and owners) lists them; owners Approve builds. The scheduled task `shp-feedback` (hourly) fixes
  crashes and ships them, builds ideas on `feedback/<id>` branches, notifies Ethan, and ships only rows he approved.
  Forum: `connect/forum.js` + `forum.css` (`window.shpcForum`), a Reddit-style page for everyone: feed
  (Hot / New / Top, topics), posts, comments with one level of replies, up / down votes (admins and up tap a score: who upvoted and downvoted, `D.forumVoters` / `D.forumSeeVotes`), profiles (karma, posts), report (profanity,
  inappropriate, false claim, other). Authors delete their own posts and comments; only admins and up delete someone else's (not managers); managers and up see and dismiss reports in Admin > Reports
  (`shpcForum.reports`). Opens from the side bar's Forum button (`.shpn-rfm`, over the apps via `embed=forum`), the Dashboard menu and
  the Forum widget (everyone). Data through `SHPData.forum*`; Supabase `forum_posts / forum_comments / forum_votes / forum_reports`
  (scores and counts kept by triggers, rpc `shp_forum_report`; already applied to the project).
  Forum notifications: Notifications > Forum pill (`.annx .fmp`, `shpcForum.notif`), counted on the bell: comments on your posts, replies,
  upvotes (counted; named only to admins and up), new posts (opt-in: off until turned on, `{"post":1}`), and reports for managers and up (rpc `shp_forum_activity`). Settings > Forum notifications
  switches each kind off (`shpc_fmn`; new since `shpc_fmseen`; both follow the account). Push notifications (lock screen, app closed; iOS 16.4+ Home Screen app only):
  `connect/push.js` (`SHPPush`), `sw.js` push / notificationclick (a tap opens `index.html?pick&fpost=<id>`), Settings > Forum notifications'
  Push notifications switch (per device, `shpc_push` '0' = off, not synced) + Send me a test, and a one-time "Turn on notifications" sheet
  on the Dashboard (`shpc_pushask`, shp-poc.js `pushOffer`). Server: tables `push_subs` / `push_sent` / `push_keys`, rpc `shp_push_event`
  (who gets what, once, under 10 min old), triggers `shp_push_fire` (pg_net) -> edge function `shp-push` (verify_jwt off; makes and keeps
  its own VAPID keys). What's new morning summary: at most one push a day at 7 AM in the device's time zone (`push_subs.tz`, Mountain
  until a device sends one) listing the What's new entries the person can see (lv / div) and hasn't read or been sent (`push_wn`);
  pg_cron `shp-wn-digest` calls shp-push `{t:'w'}` every 30 min, which reads the live `connect/whatsnew.js` as data (`wnlist.ts`, keep that
  file plain data) and asks rpc `shp_wn_digest`. Settings > What's new > Morning summary (`shpc_wnpush` '0' = off, follows the account).
  Its tap opens the one entry's place or Notifications > What's new (`shp:wn`). Tests: `node tools/tests/webpush_test.mjs`, `push_fn_test.mjs`.
- Contacts (Tool): `connect/contacts.js` + `contacts.css` (`window.shpcContacts`). Corporate = the rows of Supabase `corp_contacts` (`supabase/corp-contacts.sql`, `SHPData.corpContacts` / `ccSave`: only changed rows come down, kept in `shpd_cc`):
  admins (FEATS `ccedit`) tap Edit to drag teams into the shared order, hide one from everyone else (data.x, the eye), and edit, add or remove a team; every Save card is made in the
  page (`vcard()`). The Dashboard's Who to call and search read the same rows (`shp:cc` event). Everyone stars favorites, which float to the top (`shpc_ccfav_<uid>`, user_prefs `cc_fav`).
  Customers / Prospects / Recruits are each rep's own (`personal_contacts`).
- Signed-in only content (Ethan 2026-12-28: "everything on the app requires a sign-in"): this repo and GitHub Pages are public, so anything only
  signed-in people may have is never a file here. The corporate contacts are rows of `corp_contacts`; Fast Recruit's pay scale pages ("Save pay
  scales") sit in the Supabase storage bucket `private` (`supabase/private-files.sql`: signed-in accounts read, admins/owners write) and come through
  `SHPPrivate.get(path)` in nav/shpnav.js (once per device, kept in Cache Storage `shp-private-1`, removed on sign-out; Pulse: `SHPBackend.privateFile`).
  Without a server (tests, `?art`) Contacts shows the placeholder list `connect/contacts-sample.json` and SHPPrivate reads the git-ignored folder `private/`;
  the artifact build takes the real copies from `.git/shp-artifact-contacts.json` and `.git/shp-private/` on Ethan's Mac (`tools/artifact-sync.sh`).
  Never commit real numbers, emails, pay pages or names. Guard `contacts_and_pay_scale_pages_come_from_the_account`.
- Content staff keep up in the app (Ethan 2026-12-30: corporate employees without Claude must be able to change it all themselves):
  announcements, the calendar and corporate contacts are added, edited and removed in the app, never in code. Three switches in Admin >
  Permissions, admins and owners to start, any one person through Admin > People: `annall`, `calall` (`D.annAll()` / `D.calAll()`; server
  `supabase/content-editors.sql`) and `ccedit`. `newAnn(ed)` in shp-poc.js edits everything about an announcement; its dates are `cal_events`
  rows linked by `ann` and go and come back with it. Editing a built-in one (in index.html) saves a posted copy with its dates.
  Guards `staff_can_change_everything_*`, `the_two_editor_switches_*`.
- Recently deleted (Ethan 2026-12-16): removing a corporate team, a calendar event or an announcement sets `deleted_at` (rpc `shp_trash`,
  `supabase/recently-deleted.sql`; `SHPData.trash` / `ccTrash` / `annTrash`); it shows for 30 days in that Tool's Recently deleted (Contacts > Edit's
  last row, the open Calendar's bin pill `shpcCalTrash`, Notifications > Announcements' grid section after Archive) with Restore, then pg_cron
  `shp-trash-purge` erases it nightly. Built-in announcements / dates stay hides rows (restore = delete the row); `~edit` hides rows and edited
  events' old copies are not deletions.
- Door tracker: `connect/doors.js` + `doors.css` (`window.shpcDoors`), the Dashboard widget `#secDoors` (first in the grid for everyone; `shpcOrder` puts
  'doors' first in a saved order that lacks it), ported from Ethan's Street Genie concept. Every number is tapped in by hand (no data feed yet): Knock
  (tap +1, hold 430 ms for -1; `[data-hold]` is skipped by the Dashboard's hold-to-edit; no knock statuses, those stay in Street Genie), Doors knocked /
  Installs rings with goals and Set count (type the number in),
  the rep's own counters, Past days (30 knocking days, week totals). Saved per person in `shpc_dt_<uid>` and user_prefs key `doors` (SHPPrefs, newer
  day wins). The side bar's Counter button (tally-counter icon, `shpn-rdoor`, RFIX 'doors', on by default, last) opens it over any app (`embOpen('doors')`); a tap outside closes it.
  The old Quick links widget, page, drawer and menu entry were removed (Ethan, 2026-12-11).
- `connect/site/` - static clone of smarthomepros.com (recruiting site, solar timeline entry removed). Signed-out people see it
  over the SHP page (`PUBLIC_SITE` in `shp-poc.js`); its Log in button posts `{shp:'signin'}` to lift it off the sign-in form.
- Calendar > Add to my calendar subscribes to a live feed: Supabase edge function `shp-ics` (source `supabase/functions/shp-ics`,
  public, verify_jwt off; `?div=` adds that division's events) = the announcements' dates in `connect/cal-base.json` (there are no other built-in events) + events admins
  add in the app, minus ones removed there (rpc `shp_cal_feed`). After editing EVENTS in `index.html` run `python3 tools/ics.py`
  (writes cal-base.json and the old static `connect/shp.ics`).
- `tools/art.py` - builds the packed copy published as the private claude.ai artifact "Smart Home Pros App" (titled from <title>)
  (https://claude.ai/artifact/Te4syByxZ1wBLsGHmGYf63; images are bundled into packs/*.json). The owner wants every change
  mirrored there: `tools/artifact-sync.sh` (a Stop hook in `.claude/settings.json`) blocks the end of a turn while the
  artifact is out of date. Then: `bash tools/artifact-sync.sh build` (builds `_artifact/`, lists changed files), publish
  those files with the Artifact tool (page `_artifact/index.html`, root `_artifact`), `bash tools/artifact-sync.sh mark`.
  Resources there reads `connect/res/resources.json`, a copy of the `resources` table's text that `artifact-sync.sh build` takes from
  `.git/shp-artifact-resources.json` (Ethan's Mac only, never in this public repo; made 2026-12-27, redo it when Resources changes).
  Publish only changed files (the artifact keeps the rest and its stored layouts) and never pass `capabilities`.
- `tools/house/` - Blender + bake pipeline for the 3D Home house.
- `port/pulse/` - kit for moving the app onto Snowflake (built with Coco), one part at a time; the Dashboard first. Since 2026-12-11 it is its own
  app, "SmartHome Pros", in its own repo (D2H_PROS_APP) as its own SPCS service behind Snowflake/Okta sign-in, not inside Pulse (the Pulse tile still links out). The page goes over
  unchanged and Coco writes only `shp-backend.js` (`window.SHPBackend`: when present, `SHPData`, `SHPPrefs`, `SHPTrack` and `SHPFeedback` use it
  instead of Supabase; `SHPData.sso` hides email / password / sign-out). Its data contract mirrors `SB` in shp-data.js and supabase.sql: change
  `port/pulse/dashboard/DATA_CONTRACT.md` with them. `python3 tools/pulse_kit.py --check` builds `port/pulse/dist/` (zip, MANIFEST, screenshots).

The old standalone sites (ethvz/Fast-Pitch, ethvz/Fast-Recruit Pages) now redirect here and retire their offline copies. Keep those
repos (archived is fine) so old bookmarks and Home Screen icons still land here; nothing in this repo reads from them (link previews use
this site's own og.jpg).

## Testing

`python3 -m http.server 8766` in the repo root, open http://localhost:8766/index.html?pick (`?pick` skips the
launch redirect). Check iPad landscape 1180x820, portrait 820x1180 and iPhone 390x844 (and the iPhone Duo, iPhone UA: closed 461x678 and sideways 951x669 with an 84 right margin, 382x678 and 867x669 without, upright 669x869 with an 82 top margin; guards.py `duo_out()` / `duo_up()` fake the margins). The 3D Home exposes
`window.__tour` (camera, controls, scene, focus(k), overview(), MODELS) for scripted checks: `__tour.MODELS.k()` builds
one product on its own for close inspection.
Guards: `~/.shp-sweep/bin/python tools/guards.py [name]` (about a minute): one WebKit check per thing that broke before.
Screenshot check: `~/.shp-sweep/bin/python tools/shotcheck.py --expect <screens>` compares every screen of the apps a change
touches with what is live, on 3 sizes (report with before | after | difference in `tools/sweep/last/shotcheck/index.html`; the live
pictures are cached per commit in `~/.shp-shots/`). Both run inside `tools/ship.sh`.
No sound (Ethan 2026-12-30: he works on the Mac the checks run on): every Python tool that opens a browser has `import silent` (`tools/silent.py`, through
sweep.py or directly); a new one gets it too. `~/.shp-sweep/bin/python tools/silent.py` proves it. Simulator: turn its own volume to 0 before opening anything. Never touch the Mac's volume.
Finger swipes (Ethan 2026-12-31, after two swipe faults reached his Duo and iPhones with every other check green): `~/.shp-sweep/bin/python tools/swipecheck.py`
(`--quick`: iPad, iPhone, closed Duo, four product pages; `--sizes`, `--pages`) sends real touch events in Chromium (WebKit cannot be sent a finger) with
iOS's margins written into the pages, the Duo's clock column included, through every Fast Pitch product page down and back up. Run it before any launch
that touches pitch/index.html, pitch/rb, pitch/pp, pitch/ipp, pitch/lp or nav/, on a quiet computer: "NOT CHECKED" (a swipe too slow to be a flick) is
never a pass. Not part of ship.sh yet. Rules it protects: a box that reads `overflow` on a `.lpage` must expect it locked (`hidden`) while the page
glides to a section, and a section taller than the screen hands a finger's scroll on to the page (`sctall`).
Demo sweep: `~/.shp-sweep/bin/python tools/sweep/sweep.py` (`--quick`, `--only dash|pitch|recruit`) opens every Dashboard,
Fast Pitch page/tab, 3D Home product and Fast Recruit section on 5 iPad/iPhone sizes in WebKit (+ Chromium memory) and reports
crashes, errors, missing files, broken images, blank screens, safe mode and listeners left behind (report in `tools/sweep/last/`).
The scheduled task `shp-demo-sweep` runs it every 2 hours and ships fixes that make it pass. Pages must remove their window
listeners when they close (Recruit: `layer._off` / an AbortController), or every visited page stays in memory.

## Side bar guard (never regress)

Ethan has had to re-fix side bar stutter many times. The bar must be pixel-identical in the Dashboard, Fast Pitch and Fast Recruit
on every frame of every app switch, in both orientations, open and hidden: same box, same button spots (hide/show and the corner menu button too), same label font file, same zoom, never missing.
- `tools/railcheck.py` checks exactly that in WebKit (6 iPad sizes + the opened iPhone Duo upright 669x869; `--quick` = 1180x820 + 820x1180 + 669x869). It also checks the bar with words on a computer
  (`--desk`: words, icons, a short scrolled window; WebKit as an Add to Dock web app, and Chromium; `DESK`). It runs from the git pre-push
  hook (`tools/githooks/pre-push`, `core.hooksPath` set by `tools/git-sync.sh`) whenever a push touches nav/, the app pages,
  connect/poc/ or build.py, and in the demo sweep. A failing check blocks the push: fix the bar, never bypass it
  (`SHP_SKIP_RAILCHECK=1` only if Ethan says so) and never loosen the check to make it pass.
- Rules that keep it true: anything that sizes the bar must give the same answer in every app (the download button floats and its
  spot is always counted); bar text uses weight 700 (each app maps 600 to a different font file); the first-frame copy (`shprail`
  in each page) must match the live bar (it reads `shpc_railz` / `shpc_railh`); the bar keeps its full height while a page loads
  (`--shpn-rh`). Run railcheck after any change to nav/ or the page heads.

## Open items (waiting on Ethan)

- SHP page: confirmed story copy (promo amounts,
  Fast Start tiers, drug-screen steps, Constructors Race), the 2027 season calendar, and a sharp photo of a rep
  actually knocking on a door for the background.
- 3D Home: only the
  Smart Hub and the Outdoor Camera Pro mount come from CAD; the camera heads and the other products are modelled in
  `pitch/assets/tour/index.html` (MODELS) from the official renders and spec sheet in iCloud
  `Vivint/Vivint Products/` (Product Renders, Full Product Spec Sheets.pdf). Head CAD would still beat the model.
- Awards gator board PDF (24x36) was made from the Fast Pitch awards page; may need 0.125" bleed for the printer.
