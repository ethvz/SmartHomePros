# Smart Home Pros design system

The rules every screen of the app follows: the Dashboard, Fast Pitch, Fast Recruit, the Tools (Calendar, Contacts,
Forum, Door counter) and the iPad side bar. It is written down from what is already built, not a new look. Use it
for every new screen, for the Pulse port (SmartHome Pros on Snowflake) and for the native iOS app later.

Visual version (swatches, type and live pieces you can open on an iPad): the "Smart Home Pros design system"
artifact, https://claude.ai/artifact/V5412gJ5kZ8dYwbveWEjyN. This file is the source of truth; the artifact mirrors it.

**How to use it.** Start any design request with "Follow DESIGN.md". A new screen takes its colours, text sizes,
corners, shadows and pieces from here instead of inventing new ones. If something new is truly needed, add it here
in the same change, so the next screen can reuse it.

Status: Dec 15 2026, written from main at d07f4c0 (v12.14.6). Values in the "Clean-ups" list at the end are real
inconsistencies in today's code; nothing was changed to fix them yet.

---

## 1. The rules (Ethan's, never break)

1. **App, not a website.** No text selection, image dragging, long-press callouts, browser zoom or rubber banding
   (`overscroll-behavior: none` everywhere). Every page carries the shared `appLock` block.
2. **Always dark.** `color-scheme: dark only` on every page; the iPhone/iPad light or dark setting never changes the
   look. The Dashboard has its own Light look (Settings > Look), the only light surface in the app.
3. **Never a fill and a border together.** A filled shape (button, pill, tile, card, label, menu) has no outline or
   thin ring. Outline-only shapes are fine. Soft glow halos are fine. Allowed exceptions: story rings, drawn phone
   bezels, table divider lines, rail dots whose dark fill only masks the line behind them.
4. **Nothing overlaps.** If a new piece lands on an occupied spot, move the old piece to a clean spot.
5. **Photos fade, never crop hard.** A photo ends in a gradient fade into the background, never a hard crop line.
   (Fast Recruit has one more rule: no top or bottom fades over the whole screen; fix footer overlaps by layout.)
6. **Same spot everywhere.** Headlines, titles and Highlights tiles sit in the same place on every product page, per
   screen size. A piece that exists in two apps sits in the same place in both.
7. **Few words, more graphics.** Short labels, plain words, no training needed. Premium feel, smooth motion.
8. **Brand.** Vivint Sans only (plus Duster for Fast Recruit's home headline). Vivint green and lime. No solar
   panels or solar products anywhere (the admin-only "Vs Solar" recruiting placeholder is the one exception).
9. **Side bar is sacred.** It is pixel-identical in the Dashboard, Fast Pitch and Fast Recruit on every frame, in
   both orientations, open and hidden. `tools/railcheck.py` blocks any push that breaks it.
10. **Check every size.** iPad landscape 1180x820 and portrait 820x1180 (bar open and hidden), iPhone 390x844, and
    the opened iPhone Duo (sideways 859x604, upright 604x859 with a ~62pt status bar: no taps in that band).
11. **Hidden means gone.** Anything switched off for a person (Admin > Permissions) is not there at all: no lock,
    grey, gap or hint. Admin-only features never show to reps and managers.
12. **One exception to the brand colours:** the Bird's-eye view "you are here" dot is blue (`#1a8cff`, like Maps),
    with a soft pulse and no ring.

## 2. Colours

All colours are written as they are in the code. In CSS the brand colours live as RGB triplets so they can take any
opacity: Dashboard `--g: 5, 229, 175` and `--y: 223, 255, 26`, used as `rgb(var(--g))` and `rgba(var(--g), .16)`.

### Brand

| Token | Value | Use it for |
|---|---|---|
| `green` | `#05e5af` / `rgb(5,229,175)` | Vivint green. The main action button, the selected item (side bar, tabs, today), links, Fast Pitch's accent ("Sell"). Text on it is black. |
| `green-deep` | `#009676` / `rgb(0,150,118)` | Green text and icons on the Dashboard's Light look (plain green is too pale on white). |
| `green-tint` | `rgba(5,229,175,.14)` | The soft green behind a selected side bar button or menu row (text on it is `green`). |
| `lime` | `#dfff1a` / `rgb(223,255,26)` | Fast Recruit's accent ("Recruit"), the Beta pill, highlights. Text on it is black. |
| `pink` | `#ff66cc` / `rgb(255,102,204)` | Pulse's accent ("Track"). |
| `orange` | `#ff8736` / `rgb(255,135,54)` | Conveyour's accent ("Train"), announcement tags. Also the Smart Hub's "armed" colour in Fast Pitch. |
| `here-blue` | `#1a8cff` | Bird's-eye view location dot only. Never anywhere else. |

The four app accents always pair with the same app: green = Fast Pitch, lime = Fast Recruit, pink = Pulse,
orange = Conveyour. They colour the small word above an app's name and the round arrow when pressed.

### Surfaces and text (dark, the default)

| Token | Value | Use it for |
|---|---|---|
| `bg` | `#000000` | Page background in every app; the side bar. |
| `surface` | `#151515` | Menus and pop-up cards (`--m-bg`). |
| `tile` | `#1c1c1c` | Fast Pitch tiles, floating pill bars, segmented control backs. |
| `control` | `#262626` | Solid buttons in Fast Pitch (no glass). |
| `selected` | `#3a3a3c` | The selected segment in Fast Pitch's grey controls. |
| `fill-1` | `rgba(255,255,255,.06)` | Grouped rows and small tiles inside a card or menu. |
| `fill-2` | `rgba(255,255,255,.12)` | Round icon buttons, secondary buttons, chips. Pressed: `.2`. |
| `glass` | `rgba(255,255,255,.14)` + `blur(14px)` | Round buttons that sit over photos and video. |
| `widget` | gradient `rgba(255,255,255,.09)` to `.035` at 160deg | Dashboard widget cards. |
| `line` | `rgba(255,255,255,.08)` | Divider lines only (never a border around a filled shape). |
| `text` | `#ffffff` | Titles and main text. |
| `text-2` | `rgba(255,255,255,.72)` | Supporting lines (an app tile's one-liner). |
| `text-3` | `rgba(255,255,255,.45)` | Small labels, hints, empty states. Fast Pitch uses `#8e8e93` for the same job. |
| `scrim` | `rgba(0,0,0,.5)`, `.7` + `blur(8px)` behind sheets | The dim behind a pop-up. |
| `danger` | `#ff453a` (dark), `#d64234` (light) | Delete, errors, "remove". |

### Dashboard Light look

Light is a Dashboard-only setting (`shpc_theme`, `html.lt`). Background `#f2f4f7`, cards `#ffffff`, text
`rgb(14,18,22)` (`#0e1216`), text-2 `rgba(14,18,22,.66)`, text-3 `rgba(14,18,22,.46)`, fills
`rgba(14,18,22,.04 / .07 / .1)`, green text `green-deep`. The side bar stays black.

## 3. Type

**Vivint Sans** everywhere (files in `pitch/assets/fonts/`: Light 300, Regular 400, Medium 500, Bold 700; Fast
Recruit also bundles Thin, Air, Black and italics). Stack: `'Vivint Sans', Helvetica, Arial, sans-serif`.
**Duster** is only for Fast Recruit's home headline ("NOT LIKE US", white, tight lines).

Use weights **400, 500 and 700 only**. Weight 600 is used about 260 times today, but each app maps it to a
different font file (Medium in Fast Pitch and Fast Recruit, Bold on the Dashboard), so it looks different per app.
Side bar text is always 700 for that reason.

| Style | Size / line height | Weight | Where |
|---|---|---|---|
| `display` | 60-76px, uppercase, tight | 700 | Fast Recruit section headlines |
| `title-1` | 30px (26-38px, grows with the screen) / 1.0, -0.02em | 700 | Dashboard "Smart Home Pros" title |
| `title-2` | 27px (22-32px) / 1.02, -0.02em | 700 | App tile names, page titles |
| `title-3` | 26px / 1.15 | 700 | Pop-up card titles ("Welcome to the beta") |
| `number` | 32px, tabular numbers, -0.02em | 700 | Big counts (Door counter rings) |
| `headline` | 17px / 1.3 | 700 | Row titles, card headings |
| `button-lg` | 18px | 700 | Full-width buttons (56px tall) |
| `body` | 15px / 1.35 | 400-500 | Main text, buttons, toasts |
| `sub` | 14px / 1.3 | 500 | Supporting lines (`text-2`) |
| `footnote` | 13px / 1.3 | 500 | Small notes, row details |
| `caption` | 12px | 500 | Tags, pills, timestamps |
| `eyebrow` | 12px, uppercase, 0.1em | 700 | Small section labels (`text-3`) |
| `rail` | 10.5px / 1, -0.01em | 700 | Side bar button names |

Sizes in the Dashboard grow with the screen through `clamp()` (for example `clamp(22px, 3.1vmin, 32px)`); the
table gives the iPad value. Fast Pitch draws on a fixed design canvas that is scaled to fit the screen, so its
pixel values are canvas pixels (the canvas is shown at about 0.8x on a 1180-wide iPad).

## 4. Spacing and sizes

Spacing steps in use: **4, 6, 8, 10, 12, 14, 16, 24, 36 px**. Most gaps are 8, 10 or 12.

- Page edge: `--pad: clamp(16px, 3vmin, 36px)`; grid gap `--gap: clamp(10px, 1.8vmin, 18px)`.
- Tap targets are at least **44 x 44px**. Buttons: small 38-40px, standard 44px, big 50-56px.
- Icons 24px, stroke 1.8, round caps and joins, no fill (the side bar's set).
- Avatar 40px. Side bar 76px wide, its buttons 64px wide with 24px icons.
- Always add the safe areas (`env(safe-area-inset-*)`) at the screen edges.

## 5. Corners

| Token | Value | Use it for |
|---|---|---|
| `radius-sm` | 10-11px | Small chips, inner segment thumb |
| `radius-md` | 14-16px | Segmented control, toast, side bar buttons |
| `radius-lg` | 18px | Grouped row blocks inside cards and menus |
| `radius-xl` | 22px | App tiles and widgets on phones; Fast Pitch tiles (20.5 canvas px) |
| `radius-2xl` | 30px | App tiles and widgets on iPads (`clamp(20-22px, ..., 30px)`), pop-up cards |
| `radius-3xl` | 36px | Big sheets (`clamp(24px, 3.6vmin, 36px)`) |
| `pill` | 999px or half the height | Buttons, pills, tags |
| `round` | 50% | Icon buttons, avatars |

Buttons are always pills. Cards get rounder as the screen grows.

## 6. Shadows, glass and glow

| Token | Value | Use it for |
|---|---|---|
| `shadow-tile` | `0 14px 34px -16px rgba(0,0,0,.7)` | Dashboard widgets |
| `shadow-card` | `0 30px 60px -28px rgba(0,0,0,.95)` | Dashboard app tiles |
| `shadow-float` | `0 6px 20px rgba(0,0,0,.4)` | Fast Pitch floating pill bars |
| `shadow-pop` | `0 28px 70px rgba(0,0,0,.55)` | Menus and pop-up cards |
| `shadow-lift` | `0 12px 26px rgba(0,0,0,.55)` | A piece being dragged (edit mode) |
| `glow-green` | `0 4px 14px rgba(5,229,175,.35)` | The green selected segment |

Glass (blur behind): `blur(14px)` for round buttons over photos, `blur(18px)` for toasts and floating buttons,
`blur(34px) saturate(1.4)` for big sheets. Fast Pitch is deliberately monochrome: no glass, no coloured glows.

## 7. Motion

- **Snappy** `cubic-bezier(.22,1,.36,1)`: side bar, Fast Pitch, anything that slides in.
- **Soft** `cubic-bezier(.2,.8,.2,1)`: Dashboard, menus, cards (`--ease`, `--m-ease`).
- Press: shrink to `scale(.9)` (icon buttons) or `.95` (big buttons) in 80-150ms, with the fill a step lighter.
- Quick changes 0.15-0.25s; moves and opens 0.35-0.45s; the side bar menu unrolls in 0.36s (clip-path reveal).
- Animate only `transform` and `opacity`. Respect "reduce motion" (animations drop to 0.01s).

## 8. The pieces

Each piece below exists in the app today. Reuse it before making a new one.

- **Primary button.** Green pill, black text 15px 700 (or 18px 700 and 56px tall full width). Pressed:
  `scale(.95)`, slightly darker. One per screen. (`.pz-go`, `.pz-go2`, "Let's go", "+ Knock".)
- **Secondary button.** `fill-2` pill, white text. Over photos: `glass`. (`.pz-alt`, story footer buttons.)
- **Text button.** Green text, no fill ("Send feedback").
- **Outline button.** Thin white outline, no fill, uppercase spaced text. Fast Recruit only ("GUIDE").
- **Icon button.** 44px circle, `fill-2` (or `glass` over photos), 24px line icon. Close (X) is always top right.
- **Tag / pill.** 24-26px tall, `caption` text. Beta = lime with black text. Status pill = `fill-2` with a 6px
  coloured dot. Announcement tag = orange with dark text, uppercase.
- **Segmented control.** Dashboard: `fill-1` track, green thumb with `glow-green`, 44px tall. Fast Pitch: `tile`
  track, `selected` thumb, white text.
- **Tab bar (Fast Pitch).** Words in a row, the selected one green with a short green underline.
- **App tile (Dashboard).** Photo or video that fills the tile, a dark gradient from the bottom (never a hard edge),
  then the accent word ("Sell"), the name (`title-2`), one line (`text-2`) and a round `glass` arrow at the bottom
  right that fills with the app's accent when pressed. `radius-2xl`, `shadow-card`.
- **Widget (Dashboard).** `widget` gradient card, `radius-2xl`, `shadow-tile`. Header: 15px green line icon + name
  (15px 500), round enlarge button top right. Contents use `fill-1` blocks.
- **Pop-up card (Tools, Settings, Beta welcome).** `surface` card, `radius-2xl`, `shadow-pop`, over a `scrim`.
  Smaller than the screen (`--tlm` margin), close X top right, a tap on the dim edge closes it. Rows inside are
  `fill-1` blocks at `radius-lg`, each with a 44px icon square in `green-tint`. On an upright iPhone it becomes a
  sheet from the bottom.
- **Menu.** Square panel that unrolls out of the side bar (`surface`, full height), rows of icon + label; the menu
  button's three lines turn into an X while it is open.
- **Side bar (iPads).** Black, 76px, down the left edge. Top: hide/show, Back, download ring. Middle: page buttons
  (24px icon over a 10.5px bold name, `text` at 66%); the current one is green on `green-tint`. Bottom: your photo
  (Settings) and the menu button. Never restyle it without railcheck.
- **Toast.** Bottom centre, `rgba(29,29,29,.86)` + `blur(18px)`, `radius-md`, 15px text, an optional green "Undo".
- **List rows / grouped rows.** `fill-1` block at `radius-lg`, rows 44px+ tall, divider `line` between rows.
- **Ring (Door counter).** Thick grey track, coloured progress, big `number` in the middle, `caption` under it.

## 9. Photos and video

- Photos fill their frame (`cover`) and fade into the background with a gradient; text over a photo sits on a
  bottom gradient from transparent to `rgba(0,0,0,.8-.88)`.
- Fast Recruit section photos fill the iPad screen with no black fades; the only shade is behind the open section
  menu.
- Product renders sit on `tile` grey with their name under them in `footnote` size.
- Never show solar panels.

## 10. For the Pulse port and the native app

- Use the token names in this file. In CSS they become custom properties (`--green`, `--surface`, `--radius-xl`);
  in Swift they become a `Color`/`Font` set with the same names.
- Keep data behind `SHPData`; keep relative paths; keep offline working from bundled files.

## 11. Clean-ups to consider (not done yet, ask Ethan first)

These are real inconsistencies found while writing this down. None are bugs reps would notice today, but fixing
them makes new screens faster and the Pulse/native ports simpler.

1. **Too many near-black greys.** Dark cards and panels use at least 12 greys between `#111111` and `#2c2c2e`
   (`#111`, `#121212`, `#141414`, `#151515`, `#161616`, `#191919`, `#1c1c1c`, `#1c1c1e`, `#1d1d1f`, `#202020`, ...).
   Suggest three: `surface #151515`, `tile #1c1c1c`, `control #262626`.
2. **Two Vivint greens.** Fast Pitch also uses `#1bfba5` ("mint", 26 places) and `#1fae6b` beside `#05e5af`.
   Suggest `#05e5af` everywhere.
3. **Nine different reds** for errors and delete (`#ff453a`, `#ff3b30`, `#ff5a4f`, `#ff7062`, `#ff786e`, `#cd2828`, ...).
   Suggest one `danger` per look.
4. **Weight 600 looks different per app** (Medium in Fast Pitch/Recruit, Bold on the Dashboard). Suggest 500 or
   700 only.
5. **About 40 text sizes**, including half sizes (10.5, 11.5, 12.5, 13.5, 14.5, 15.5). Suggest the 13-step scale
   in section 3.
6. **Each app names its colours differently**: Dashboard `--g`/`--y`, Fast Pitch `--vg`/`--mint`, Fast Recruit
   `--accent`/`--acr`, side bar `--shpn-g`, menus `--m-*`, Forum `--f*`, search `--s*`. Suggest one shared
   `nav/tokens.css` that every page loads, with the names in this file.
7. **Muted text has two looks**: `rgba(255,255,255,.45-.55)` on the Dashboard and Apple grey `#8e8e93` in Fast Pitch.
8. **Light look card ring.** The Dashboard's Light cards (`--lt-card`) start with a 1px ring around a filled card,
   which is a fill plus a thin ring (rule 3). Suggest a soft shadow only.
9. **Contrast on the Light look.** Green text `#009676` on `#f2f4f7` is 3.4:1 and light `text-3` is 3.1:1; small
   text needs 4.5:1. Suggest a darker green (about `#007a60`) for small green text in Light.
10. **Two segmented control looks** (green thumb on the Dashboard, grey thumb in Fast Pitch). Fine if Fast Pitch's
    monochrome look is on purpose; worth a decision.
11. **About 30 corner sizes** (2, 3, 4, ... 40px). Suggest the 8 in section 5.
12. **Many easing curves** (12+). Suggest Snappy and Soft only.

## 12. Open items

- **Division brands (Evolution etc.).** If a division has its own brand colours (for example a red, black, white
  and greys look for Evolution), add them here as a separate palette used only on that division's pieces.
