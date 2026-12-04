# Redesign: what changed, by area

Branch `redesign` (built on the iPhone preview `iph/preview` plus main as of 4 Dec 2026). Flow, navigation structure,
content and data hooks are unchanged. The rulebook is `design/DESIGN.md`.

## Everywhere

- One set of design tokens (colour, four corner sizes, 4px spacing, type scale, five speeds, three curves) at the top of
  `nav/shpnav.css`; the iPhone tokens in `nav/iph.css` now point at them.
- Every tappable thing presses in the moment a finger lands.
- Movement uses position and fade only; Reduced Motion gets plain fades.
- A filled shape never has an outline or ring (the leftovers were removed).
- Section labels are sentence case instead of tracked capitals wherever the capitals came from styling.

## Shared navigation (`nav/`)

- The floating hide button moved into the side bar (menu, back, hide). When the bar is hidden the top-left row
  (show, Back, wordmark) is restyled glass.
- One close button per menu on iPads (the bar's X). The Dashboard menu no longer repeats the app row beside the bar.
- The green "you are here" marker slides between apps.
- Menus slide out of the bar and their rows follow; closing is one quick fade. Phones: menus rise as sheets.
- Bar labels are the same weight in all three apps.
- NEW: the Dashboard has the iPhone bottom bar (left rail when sideways): Dashboard, Fast Pitch, Fast Recruit, Menu.
  The Menu sheet holds every Dashboard place plus Pulse, Conveyour and Feedback. The header's hamburger is hidden on iPhones.
- The three apps' phone bars and Menu sheets share one height, label style and selected look.
- Toast, app-switch assemble, embed frame, Back pill and pinch-home use the tokens.

## Dashboard (`index.html`)

- Announcement banner: the original full-bleed picture behind the header on iPad and upright iPhone (Ethan's call).
  iPhone sideways keeps the contained billboard, with the promo and all four apps on one screen.
- Header: token title size, glass round buttons with no ring, stories row ends in a soft fade instead of a cut circle.
- App tiles: four across on iPad sideways, two by two on iPad upright and iPhone; consistent type, padding and arrows;
  they settle in once on launch.
- Widgets and the Feedback bar share one card look and header row.
- Settings, quick links, Calendar, All announcements, story viewer, search, edit mode: one header row, 44px close buttons,
  panel motion. Settings no longer opens partly under the side bar on iPads.
- The what's-new marker on the profile photo is a green glow instead of a fill plus a ring.
- Page end, sheets and toasts leave room for the new iPhone bar.

## Accounts, Admin and sheets (`connect/poc/`, `connect/contacts.*`)

- Sign-in, sign-up, the 6-digit email code and password reset: true black, token type, cleaner fields.
- Fields: filled, 12px corners; focus shows only the green ring.
- One green primary button per surface (Sign in, Post, Save, Share, Send); secondary buttons are dark; Remove access is red.
- Account settings, Admin dashboard (People, Insights, Feedback), New announcement, Social library, Feedback form,
  Add widget: one header row, 28px panels, panel motion; on upright iPhones they rise from the bottom.
- Admin People, Insights and Feedback show content-shaped placeholders while loading.
- Contacts: calmer buttons, the filter marker slides, cards fade open.
- Light theme carried through.

## Fast Pitch (`pitch/`)

- Home: a real title at the top left, product names readable and on one line, Tiles | 3D Home and the categories as one
  glass control group, tiles settle in once.
- Every page: the page label is a proper title; section labels are calm sentence case.
- Every in-page switch (Video Plans, Packages, Pricing, Hardware / Specs, Deter, Spotlight, Features / Footage, video
  filters, Tiles | 3D Home) is the same glass pill with a sliding green marker.
- Product pages: tabs stay on the left (Ethan's call), restyled; tapping a tab fades instead of scrolling past every section.
- Pop-ups open with the panel motion; All Products sheet and the $ switch restyled.
- 3D Home: carousel tiles, cards, hint and back button restyled (scene untouched).
- Fixed on the way: a stray light block at the top left of the home in Safari; Buyouts step 3 overlapping the fine print
  on upright iPhones.

## Fast Recruit (`recruit/src/index.src.html`, rebuilt)

- Header: "Onboard now" is the one lime primary on every page; "Guide" is a glass secondary; both sentence case with
  proper tap size. Star, Sales rules and Create Custom Flow are glass.
- Rail and menu: "Coming soon" tags are small lime labels; the iPad menu uses the shared surfaces, 44px rows and labels.
- Sales rules, edit flow, What's New, guide, FAQ list and Video Library sheets: one look, 44px close, one green primary.
- Section cards: corner sizes snapped to the system and thin highlight rings removed.
- Page changes fade out and in; the home has one arrival moment.
- iPad upright: section bodies sit between the headline and the bottom row instead of floating at the page centre.
- Fixed on the way: on phones the Sales rules sheet opened underneath the page text.

## Known leftovers

- Fast Recruit section content is drawn on a fixed-width board and shrunk to fit, so body text inside sections is still
  small on iPad upright (about half size) and the lower part of some sections is empty there. Fixing it means re-laying
  out those boards for a tall screen: a project of its own.
- Fast Recruit section internals (calculator inputs, sliders, tables, History, awards) only got corners, rings and press
  feedback.
- Fast Pitch: a few deliberate shape-morph animations still animate size (home tile opening, FAQ accordion, Pricing expand).
  Pricing and NRG keep tracked capital labels that are part of their content.
- Reduced Motion paths are written but were not exercised in a browser.
- Supabase: no changes.
