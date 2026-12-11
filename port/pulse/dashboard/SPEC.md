# Dashboard: what it is and how it must behave

The Dashboard is the home screen of the Smart Home Pros app, used by Vivint sales reps and managers, mostly on iPads
(landscape and portrait) and also on iPhones. This port must keep it looking and working **exactly** as it does today at
https://ethvz.github.io/SmartHomePros/. The screenshots in `reference/` (made by `tools/pulse_kit.py --check`) show how
it should look.

The page under `app/` is already finished. It is plain HTML, CSS and JavaScript with no build step and no framework. It
does not need to be rebuilt in another framework: doing that is what broke the first Pulse port. The job is to **serve
it as it is**, from the `D2H_PROS_APP` repo as its own Snowpark Container Service (SPCS) called SmartHome Pros, and
**connect its data to Snowflake** through `app/shp-backend.js`. It is its own app, not part of Pulse.

## What is on screen

- **Header row:**
  - iPads: a black side bar down the left edge holds the menu, the Dashboard, the apps, Contacts, Calendar, Forum,
    Notifications (the bell) and your photo (Settings).
  - iPhones: a top row with the menu, title, stories, bell, settings and photo.
- **Background:** the rep's photo fills the screen behind everything.
- **Stories row:** round "story" circles for incentives and announcements. Tapping one opens the story viewer.
- **App tiles:** Fast Pitch (Sell), Fast Recruit (Recruit), Pulse (Track) and Conveyour (Train, the training video
  library), shown as four tiles.
- **Widgets below the tiles:**
  - Everyone sees Calendar and Who to call.
  - Admins and up can add more with the + tile in Edit mode: My FP+, Watch list, Team board, Announcements and Forum.
  - My FP+ shows **sample numbers** until real Pulse production data is connected. That is a later phase, not this one.
- **Door tracker, contacts, season calendar, feedback bar:** further down the page.
- **Panels that open over the page:**
  - Notifications, with Announcements, What's new, Forum and Activity pills
  - Settings
  - Account settings
  - Admin dashboard (people, usage, insights, reports)
  - Forum
  - Social media library
  - Feedback
  - Add to Home Screen

## Behaviour that must survive the move

1. **It must feel like an app, not a website.**
   - No text selection, no image dragging, no long-press callouts, no browser pinch zoom.
   - The page's own `appLock` block does this; keep it.
   - Double-tap zooms the page, while the side bar and header stay put; a Zoom out pill or another double-tap goes back.
2. **Fonts.** The Vivint Sans font files load from `pitch/assets/fonts/`. If the font is missing, the page falls back to
   a system font, which is wrong.
3. **Colours.**
   - Vivint green `rgb(5,229,175)`, lime `rgb(223,255,26)`, dark background. The page is always dark: iOS light mode
     must change nothing.
   - Never draw a fill and a border on the same shape.
4. **Sizes.** It must look right at iPad landscape 1180×820, iPad portrait 820×1180 and iPhone 390×844, plus everything
   in between. It uses the full window and `env(safe-area-inset-*)`.
5. **Storage on the device.**
   - The page keeps settings and caches in `localStorage` (keys starting `shpc_`, `shpd_`, `shp_`, `shpn_`, `shpt_`,
     `shpf_`) and `sessionStorage` (`shpn_trail`).
   - The SPCS service must serve the page from **one fixed origin**, so these persist between visits.
   - If the service can only host the page in a sandboxed iframe without storage, the page still works, but settings reset on
     every visit. Say so before going that way.
6. **Frames.**
   - The page opens some panels by loading itself in an iframe (`index.html?embed=calls|cal|ann|settings|account|forum`)
     and talks to that copy with `postMessage`.
   - The iframe must be same-origin: do not set a Content-Security-Policy `frame-src` or `frame-ancestors` that blocks
     the page framing itself.
7. **Roles.** What a person sees depends on `role` (rep, manager, admin, owner) and `division`. See DATA_CONTRACT.md.
   The founding owner can preview the app as each role from Account settings.
8. **Sign-in.**
   - In SmartHome Pros, people are already signed in (Snowflake / Okta, through the SPCS ingress), so the Dashboard's own sign-in, sign-up, email, password and sign-out
     screens never show.
   - `SHPBackend.sso = true` and `restore()` returning the person's row do this. Nothing else in the page needs
     changing.
9. **Links out.**
   - The Pulse tile opens https://pulse.vivint.com.
   - Fast Pitch and Fast Recruit open the live apps on GitHub Pages for now (the redirect files in `app/pitch/` and
     `app/recruit/`); they move to Snowflake in later phases.
   - Conveyour, Jira, buyouts, Outlook and Google Calendar links open in a new tab (Conveyour's tile included).
10. **Offline.** Offline downloads and the service worker are GitHub Pages features and are left out in SmartHome Pros. The
    Downloads rows in Settings show "not saved" and that is fine.

## Out of scope for this phase

- Fast Pitch and Fast Recruit themselves: they come in later phases, each with its own kit.
- Real FP+ production numbers from Pulse data: a later phase. `SHPData.stats()` is the one place they will plug in.
- The public recruiting website (`connect/site/`) and the "Add to my calendar" feed (`connect/shp.ics`), which is a
  Supabase function today.
