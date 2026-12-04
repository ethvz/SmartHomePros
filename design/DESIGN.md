# Smart Home Pros: design system (redesign branch)

One system for the Dashboard, Fast Pitch, Fast Recruit and the shared navigation, on every iPad and iPhone size.
Flow, navigation structure, content and data hooks do not change. This file is the rulebook the redesign is checked against.

## The idea: a showroom at night

The products, the people and the numbers are the lit objects. Everything the app itself draws (bars, menus, buttons) is
black glass that stays out of the way, and one green light says "you are here" or "tap this next".

- Black is true black (#000), the brand's own. Surfaces step up from it; nothing is tinted.
- Green means selected or primary. Lime means money and urgency (Onboard now, promos). Neither is decoration.
- One loud thing per screen: the product, the headline or the number. Chrome never competes with it.

## What the audit found (main, 4 Dec 2026)

| | Dashboard | Shared nav | Fast Pitch | Fast Recruit |
|---|---|---|---|---|
| Different corner radii | 27 | 7 | 42 | 29 |
| Easing curves | 4 | 4 | 5+ | 5 |
| Different durations | 12+ | 10 | 20+ | 15+ |
| Transitions that move layout (width, height, top, left...) | 7 | 3 | 20 | 13 |

Seen on screen:

1. The hide/show bubble floats over the top left of every page and collides with what is there (the Dashboard's title,
   Fast Pitch's product name, Fast Recruit's header).
2. Every iPad menu has two close buttons (the bar's X and the panel's X) one thumb apart.
3. The three menus are three designs: tile grid (Dashboard), tiles then a plain list (Pitch), a rail list with previews (Recruit).
   Headers, section labels and footers differ in each.
4. The Dashboard title sits on top of the promo picture's own words.
5. Fast Pitch product pages put a second vertical strip (the tabs) right beside the app bar: two rails side by side.
6. Labels are styled five ways (tracked green capitals, grey capitals, white capitals, sentence case, pills with outlines).
7. The side bar's labels render heavier in Fast Recruit than in Fast Pitch and the Dashboard.
8. Page-level buttons land in a different corner on each page (top right, bottom right, bottom centre).

## Tokens

All tokens live at the top of `nav/shpnav.css` (already loaded by all three apps, before the first frame) as `--shp-*`.
The iPhone preview's `nav/iph.css` tokens become aliases of these, so there is one source.

### Colour

| Token | Value | Use |
|---|---|---|
| `--shp-ink` | `#000` | page, bar, menus |
| `--shp-s1` | `#121414` | cards, tiles, sheets |
| `--shp-s2` | `#1c1f1f` | controls on a card, pressed card |
| `--shp-s3` | `#272b2b` | pressed control, selected neutral |
| `--shp-glass` | `rgba(18,20,20,.72)` + 24px blur | anything that floats over a photo or video |
| `--shp-text` | `#fff` | |
| `--shp-text2` | `rgba(255,255,255,.72)` | supporting text |
| `--shp-text3` | `rgba(255,255,255,.52)` | labels, hints (5.6:1 on black, passes AA) |
| `--shp-green` | `rgb(5,229,175)` | selected, primary action, focus ring |
| `--shp-green-wash` | `rgba(5,229,175,.14)` | fill behind a selected item |
| `--shp-lime` | `rgb(223,255,26)` | money, promos, Onboard now |
| `--shp-on-accent` | `#000` | text on green or lime |
| `--shp-line` | `rgba(255,255,255,.08)` | table and list dividers only |
| `--shp-scrim` | `rgba(0,0,0,.5)` | behind menus and sheets |

House rule kept: a filled shape never has a border or ring. Depth comes from the surface steps and soft shadow, not outlines.

### Type: Vivint Sans only

| Token | iPad | iPhone | Weight | Use |
|---|---|---|---|---|
| `--shp-t-display` | 56 / 1.0, -0.02em | 34 | 700 | one per screen |
| `--shp-t-title` | 34 / 1.1, -0.01em | 28 | 600 | page title |
| `--shp-t-title2` | 24 / 1.2 | 22 | 600 | card and sheet title |
| `--shp-t-head` | 19 / 1.3 | 17 | 600 | row title, button |
| `--shp-t-body` | 17 / 1.45 | 17 | 400 | reading text |
| `--shp-t-sub` | 15 / 1.4 | 15 | 400 | supporting |
| `--shp-t-label` | 13 / 1.3 | 13 | 500 | section label, tab |
| `--shp-t-tab` | 11 / 1.2 | 11 | 600 | bar item |

Section labels are sentence case in `--shp-text3`. Tracked capitals stay only where they are content
(Fast Recruit's poster headlines), never as a label style. Floor: 13px anywhere a person has to read.

### Shape

Four radii, chosen by size of the thing, nothing in between:

| Token | Value | Use |
|---|---|---|
| `--shp-r-s` | 12px | thumbnails, icon wells, inputs |
| `--shp-r-m` | 20px | cards, tiles, big buttons |
| `--shp-r-l` | 28px | menus, sheets, pop-ups, hero pictures |
| `--shp-r-pill` | 999px | pills, chips, round buttons |

A shape inside another uses outer radius minus the gap, so corners stay concentric.

### Space

4px steps: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 (`--shp-1` ... `--shp-10`).
Page gutter `--shp-gut`: 16 (iPhone 390), 20 (iPhone 440), 24 (iPad upright), 32 (iPad sideways).
Tap targets: 44px minimum everywhere, 56px in the side bar.

## Motion

Only `transform` and `opacity` animate. No width, height, top, left, margin, padding or clip-path transitions.

| Token | Value | Use |
|---|---|---|
| `--shp-m-press` | 90ms | finger down |
| `--shp-m-quick` | 180ms | colour, small state changes, leaving |
| `--shp-m-page` | 260ms | tab and page changes |
| `--shp-m-panel` | 340ms | menus, sheets, pop-ups |
| `--shp-m-hero` | 520ms | the one arrival moment per app (home screen) |
| `--shp-e-out` | `cubic-bezier(.23,1,.32,1)` | everything arriving |
| `--shp-e-panel` | `cubic-bezier(.32,.72,0,1)` | menus and sheets (iOS sheet feel) |
| `--shp-e-in` | `cubic-bezier(.4,0,1,1)` | everything leaving, at 70% of the arrival time |

Patterns:

- **Press**: every tappable thing answers the finger at once: scale .97 and opacity .85 in 90ms, back in 200ms.
- **Menu**: the panel slides 24px out from the bar and fades in (340ms); its rows follow 20ms apart, first eight only.
  Leaving is one 180ms fade, no stagger.
- **Sheet** (iPhone): rises from the bottom with the panel curve, follows the finger when dragged, lets go at 30%.
- **Page / tab change**: the old page fades in 120ms, the new one fades in and settles from scale .985 in 260ms.
  The header never blinks (kept from today's Fast Recruit).
- **Selected marker**: the green wash slides between bar items and tabs (a transform on one shared element).
- **App switch**: the screen assembles once (kept), nothing else moves on arrival.
- **Reduced motion**: every pattern becomes a 150ms fade. No movement, no stagger, no scale.

## Where things go (same on every page and size)

| Zone | What lives there | Never |
|---|---|---|
| Side bar (iPad), bottom bar (iPhone upright), left rail (iPhone sideways) | apps, Contacts, Calendar, bell, you | page controls |
| Bar, top | menu, back, and hide (moved in from the floating bubble) | |
| Top left of the page | where you are: wordmark, page name | buttons floating over it |
| Top right of the page | this page's actions (Search, Guide, Onboard now, AI) | navigation |
| Bottom centre | switching views inside the page (tabs, filters, Tiles / 3D Home) in one glass pill | a second vertical strip |
| Bottom right | the one "go to everything" button when a page has it (All Products) | |

Rules:

1. One way to close. On iPads the bar's X closes a menu, so the panel has no X of its own. iPhone sheets keep theirs.
2. One menu design. Header (wordmark + app name), then "Pages" as tiles, "More" as a list, a footer row
   (Social media, Feedback, Privacy). Fast Recruit keeps its section rail and previews inside the same frame.
3. Nothing floats over a title. A control that needs a corner gets a reserved place in the layout.
4. Primary action is the only filled green or lime button on a screen; secondary actions are glass.
5. Nothing moves onto an occupied spot without Ethan's OK (the two moves this needs are listed in the proposal).

## Sizes

| Size | Chrome | Notes |
|---|---|---|
| iPad sideways 1180x820 | 76px side bar | gutter 32, four tiles across |
| iPad upright 820x1180 | 76px side bar | gutter 24, two tiles across, page actions on one top row |
| iPhone upright 390x844 / 440x956 | bottom bar 49px + safe area | gutter 16 / 20, sheets for menus, one column |
| iPhone sideways 844x390 / 956x440 | 64px left rail | gutter follows the safe area, type steps down one size |

## Checks before anything ships

- `~/.shp-sweep/bin/python tools/sweep/sweep.py --quick` passes.
- `tools/sweep/look.py after` at all six sizes, compared with `before`.
- No fill + border on one shape; no solar; no overlap; app lock intact; listeners removed on close.
- Text contrast 4.5:1, focus ring visible, reduced motion honoured.

## Decisions from Ethan (4 Dec 2026)

- Direction approved: roll out to the whole app.
- Dashboard announcement banner (the promo carousel): keep the ORIGINAL full-bleed look (picture behind the header, as on main)
  on iPad sideways, iPad upright and iPhone upright. The contained billboard stays on iPhone sideways only.
- Fast Pitch product tabs stay on the left strip (restyled). Do not move them to bottom centre.
- The Dashboard gets the iPhone bottom bar (left rail when sideways), like Fast Pitch and Fast Recruit.
- Hide button in the bar and one close button per menu: shown in the pilot, approved with the direction.

## Rollout notes for everyone working on this branch

- Pilot code to copy patterns from: Dashboard block at the end of index.html's main `<style>`; Fast Pitch `<style id="rdPilot">`;
  side bar and menus in nav/shpnav.css.
- Weight 600 resolves to Medium in Fast Pitch but Bold in Fast Recruit and the Dashboard (different font files registered).
  Use 500 for UI labels and 700 only where bold is meant, so all three apps match.
- Several agents share this Mac: a 20s page-load timeout in playwright usually means another browser run is going. Retry once,
  shoot only the sizes and screens you need, and leave the full sweep to the lead.
