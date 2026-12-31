# Fast Recruit: state machines

Every moving part of the app is a state machine. The six that span the whole app are **explicit**: they change only through `FR.set()` in `src/index.src.html`. The rest are small and local, so they stay inside their own code. They're listed below so nobody has to rediscover them.

## How to read the state

| Where | What you get |
|---|---|
| Browser console | `FR.snapshot()` returns every machine plus page, section, flow step, the selected flow's name (`flowName`), zoom and device mode. `FR.flows` lists, chooses, makes, renames, copies and deletes the named flows and stars sections into them (it hands out copies). `FR.history()` / `FR.trail(10)` return the last changes. |
| CSS / tests | Each machine is mirrored on `<html data-fr-<machine>="<state>">`, for example `html[data-fr-ui="sheet"]`. |
| Tests / agents | `await FR.whenIdle()` resolves once the app has booted and no page change is running. Use it instead of fixed waits. |
| Events | `addEventListener('fr:state', e => e.detail)` gives `{machine, from, to, why}`. |
| Crash and feedback emails | Every report includes **App state** (snapshot). Crash reports also include **Last steps** (the last 8 changes before the crash). |

An unknown state logs `[FR] unknown state` in the console. It never throws, so a mistake can't take the app down.

## Explicit machines (`FR.machines`)

| Machine | States | Changes when | Notes |
|---|---|---|---|
| `boot` | loading → ready | First page shown. An auto-refresh after an error goes back to loading. | `hardReload()` allows at most 3 refreshes a minute. |
| `safety` | normal / safe | Set at start. Safe = 2+ crashes within 10 minutes (`fr_safe` in sessionStorage). | Safe mode drops background photos, animations and glows. |
| `nav` | idle → transitioning → idle; transitioning → queued → transitioning | `go()` / `openOverlay()`. A tap during a transition is queued and runs after `NAV_GAP`. | Only one page change runs at a time. Same-page section jumps don't transition. A newer page change that goes ahead drops an older queued one. |
| `ui` | none / overlay / menu / quickmenu / sheet / popup | Menu, long-press section menu, the flow switcher (on each page's flow button, Home's arrow and the menu's top row) and its small lists (`.cfm`: flows, a flow's ⋯ actions, the flow to copy, and the section star's checklist of flows; read as quickmenu), sheets (edit flow, add sections, new custom flow, rename, feedback, crash report, What's New), add-to-home-screen popup, video overlay. | Priority: popup > sheet > quickmenu > menu > overlay. Only one sheet or menu at a time. Anything except none/overlay blocks swipes, trackpad and arrow-key page changes. Escape closes the top one, and only goes back a page when nothing is open. |
| `flow` | off / on | `startFlow()` / `playFlow(id)` / `endFlow()`. Restored from `fr_flow` and `fr_seg` (sessionStorage). On plays the selected flow; arriving at Home always turns it off. | Up to 10 named flows; the selected one (`selectFlow`) is what the stars, Home's button and a play mean. The named flows (`FR.flows`) live in localStorage `fr_flows` (selected one: `fr_fsel`) with an IndexedDB backup, the account (`SHPPrefs` key `fr_flows`) and the selected flow's stars in the `fr_favs` cookie. `FAVS`/`MORD` are the selected flow's live copies. Nothing goes to the account until its first answer is in. |
| `offline` | unavailable / idle / downloading / ready | Service worker messages (`dlp`). Unavailable = no service worker (the Claude preview). | The download keeps going in the service worker if the menu closes. |

## Local machines (kept inside their own code)

| Machine | States | Where (search for) | Storage |
|---|---|---|---|
| Crash detection | alive → closed normally / crashed | `fr_alive`, `crashLoop`, `CRASH` | sessionStorage `fr_alive`, `fr_pos` (where, plus App state), `fr_reloads` |
| Swipe between pages | none → tracking → (page change / snap back) | `let sw =`, `swipeTo`, `snapBack` | — |
| Trackpad paging | idle → accumulating → cooldown | `wAcc`, `wCool` | — |
| Pinch and double-tap zoom | 1x → pinching → zoomed | `zoom`, `pinch`, `zpan`, `zoomTo` | — |
| Section snapping | free → touching → springing | `setupSnap`, `springing`, `touching` | — |
| Section loading (phones) | parked ⇄ loaded per section | `setupVirtual`, `park`, `load` | — |
| Image retry | ok → failed → retrying (up to 9) | `retryImg`, `failed` | — |
| Header idle hide | shown → hidden after idle → shown on scroll | `hdrHide`, `hdrKick` (in each board) | — |
| Mail queue | empty → queued → sent (14-day expiry) | `FB`, `fr_mailq` | localStorage `fr_mailq` |
| Add-to-home-screen popup | shows on visits 1–3, then never (or until dismissed forever) | `fr_a2hs` | localStorage and cookie `fr_a2hs`, sessionStorage `fr_a2hs_s` |
| Art board (Edit layout) | off → on (adds `ly-on`, `ui` reads as sheet) → select / drag / crop / text | `lyBar`, `lyInsp`, `setOn` | artifact db `layout/*` (live edits), `nav/last`; baked into `<script id="lyBakedData">` by `src/bake.py` |
| What's New dot | unseen → seen | `fr_wn` | localStorage `fr_wn` |

## Rules for changes

1. A new app-wide mode goes in `FR.machines` and changes only through `FR.set(machine, state, why)`.
2. Anything new that opens on top of the page calls `uiSync()` (or `FR.ui()` from outside the main script) when it opens and closes. Give closing elements a `closing` class so they stop counting while they fade out.
3. Never add a new global boolean for "is X open/running". Read the machine instead: `FR.get('ui') === 'none'`.

- Menu sections: `src/sync_sections.py` (run by `rebuild_index.py`) rebuilds proto.json section lists from each page board's `this.sections`, so the hamburger menu follows added/removed/renamed/reordered sections.
- iPhone sections at real phone size (Dec 22 2026): on iPhones, upright and sideways (never iPads or the opened Duo), the sections in `PFLOW` get class `pf`: laid out at the phone's own width with body text about 14-16px and labels 11px or more on screen, instead of the iPad design shrunk to fit. Sections grow as tall as they need and scroll; `flowMeasure` / `flowSize` set the height. Their CSS is the block "iPhones: sections at real phone size". A new section should be added to `PFLOW` (guard `recruit_phone_text_is_readable_without_zooming`). A flick inside a section taller than the screen stops at its end before the next one (`decide` in `setupSnap`; guard `recruit_phone_flick_stops_at_the_end_of_a_long_section`).
- iPhone header while reading (Dec 23 2026): `hdrMove` in `setupSnap` calls `hdrUp(layer, true)` on the way down inside a section taller than the screen, and `false` on a scroll up, at a section's top, on a glide to one, and when a panel opens. Upright it moves `#phdr` and shpnav's `.shpn-corner` (class `up` / `frup`); sideways the page's own Header and the bottom row (class `hup` on the layer). Guard `recruit_phone_header_slides_away_while_reading_a_long_section`.

## Screen sizes and the light look (pilot, Dec 29 2026)

Two sections so far: Products and US salaries by age, plus the frame (page names, section menu, star, Sales rules, Create Custom Flow).
- `fit()` sets `html.med` (shortest side 600+, under 1000 wide), `html.wide` (1600+ and the canvas wider than the 1466 design), `html.wide2`
  (canvas 2250+). iPad sideways and laptops get none of them. All rules are in `<style id="frSize">`; `calc(11px * var(--isc))` = 11px on the glass.
- Upright Medium lays these two sections out in screen px like phones do (`MFLOW`, `flowOn`, class `mf` on `.pcont`). Phone-only rules
  therefore say `.pf:not(.mf)`. To add a section: put its id in `MFLOW` and write its `.pcont.mf` rules. Sideways Medium stays on the board.
- `icxRules` / `icxSet`: the salaries chart in shares of its card instead of fixed px, 1 to 4 columns of ages (`data-cols`, by the canvas width).
- Wide, in general: a section should not be widened by hand as these two are. The general way is to run the same flow layout on Wide
  (`flowOn` + a Wide branch in `flowBox`, --isc 1.x), and let each section say how many columns it takes per 700px of room.
- Small = shortest side under 600 (`SMALL()`, on any device): the phone layout. Crossing 600 saves the place and reloads. From 500 to 599 the
  menu button and logo are moved to their phone places here (`html.sm5`), because nav/shpnav.js switches them at 500.
- Which section is open: always through `vHere` (a page can rest a few px short of its section). `ancHold` keeps the open section on screen
  while heights settle after turning, folding, resizing or landing; the first touch ends it. An address with a section opens that section;
  the saved scroll place is only for a refresh, Back, or the same section.
- The opened Duo sideways: `--duoR` keeps the two sections out of its clock column; Create Custom Flow ends there too (`alignFlowRow`).
- `a_lt_*.webp`: cutouts cleaned for the light tiles, shown only when Light is wanted.
- Section dots, Home names: 44px targets that overlap; a tap goes to the nearest one (the capture click listener before `frDock`).
- Light: script `frLight` (head) reads `shpc_theme`; its `READY` list names the sections that have a light look. `ltSet` puts `.lt` on the page
  with the background's crossfade, `html.lt` follows the page on screen. To make a section ready: write its `.layer.lt` rules in
  `<style id="frLight">`, add it to `READY` and to the two `:not(#sec-...)` lists there. The menu, guide, sheets and pop-ups are still dark.
