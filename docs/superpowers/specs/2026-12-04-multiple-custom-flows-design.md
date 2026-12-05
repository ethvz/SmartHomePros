# Multiple named Custom flows — design

Date: 2026-12-04. Status: approved by Ethan 2026-12-04 (cap of 10 flows; side-rail stars become dots).

## Intent

Recruiters prepare different presentations for different kinds of recruits, and for a first meeting versus a second meeting. Today the app holds exactly one Custom flow, so they rebuild it each time. They need several saved flows, each with a label, and a fast way to switch between them in front of a recruit.

## Goals

1. Save several Custom flows, each with its own name, its own sections and its own order.
2. The flow button says what you are on now (a flow's name, or "All Sections") and opens a small dropdown to switch.
3. The dropdown includes "New custom flow".
4. The hamburger menu has the same switcher at the top, and its list, stars and Edit mode act on the chosen flow.
5. The side section rail shows dots only: a section in a flow no longer swaps its dot for a star.
6. The star on each section becomes a button that opens a checklist to add or remove the section from one or several flows.
7. Everyone's existing flow carries over as their first named flow, on every device.

## Non-goals

- Sharing a flow with another recruiter.
- Changing a section's content per flow.
- Reordering the list of flows (they list in the order created).
- Any change to All Sections playback, page content, Fast Pitch or social.html.

## Anti-goals

- Anyone losing the flow they have today.
- Starting a flow from Home taking more than one tap. (On a page, starting, switching or leaving a flow becomes two taps, button then choice. That is accepted: it is what makes room for several flows.)
- New crashes or memory growth on iPhones and iPads (see `recruit/src/crash-log.md`; listeners added per page must be removed when the page closes).

## Constraints

- Fast Recruit lives in the SmartHomePros repo (`~/Documents/SmartHomePros`). The old ethvz/Fast-Recruit repo is retired; do not edit it.
- One source file: `recruit/src/index.src.html`. Never edit `recruit/index.html`. Build with `python3 tools/build.py` from the repo root.
- Follow the repo's `CLAUDE.md`: its design rules (never a fill and a border together, few words, no training needed), its testing sizes (iPad 1180x820 and 820x1180, iPhone 390x844), the demo sweep (`tools/sweep/sweep.py --only recruit`), the What's New rule (`connect/whatsnew.js`, a new entry at the top of `SHP_WN`), and the artifact mirror (`tools/artifact-sync.sh`).
- Follow `recruit/src/STATE.md` rules: anything that opens on top of the page calls `uiSync()`; no new "is X open" globals.
- Must work on iPhone upright and sideways, iPad upright and sideways, and desktop. Several layouts measure the flow button's words (`fitCF`, `alignFlowRow`, `phHome`), so a longer label must not break them.
- An older cached copy of the app on another device may still read and write the synced flow in the old shape.

## Approaches considered

- **A. One switcher everywhere (chosen).** The same dropdown on the flow button and at the top of the hamburger menu. Rename, duplicate and delete sit on a "⋯" beside each flow. One control to learn; switching mid-meeting is two taps; cramped past about eight flows.
- **B. A Flows tab in the hamburger menu.** More room to manage many flows, but managing lives apart from switching, and it is more to build.
- **C. A full-screen flow manager.** Dropped: it takes the recruiter out of the presentation.

Ethan picked A, because quick switching in front of a recruit is the main use.

## Design

### Data

Decided by Ethan: several flows, each labelled.

Claude's calls:

- A flow is `{ id, name, favs: [section keys], mord: { pages, secs } }`. Each flow has its own order.
- Three separate ideas, used with these words from here on:
  - **Selected flow:** the one the star and the Home button refer to. Remembered per device. Exists whenever there is at least one flow.
  - **Playing flow:** the selected flow while it is being presented (`FLOW` on). Per session, as today.
  - **Flow being edited:** the flow the hamburger menu's tools act on. Normally the selected flow.
- All flows are saved together under one new key (suggested `fr_flows`: `{ v: 1, flows: [...], t }`), in the same places the single flow is saved today (local storage, cookie if it fits, IndexedDB, and the account sync).
- Account sync uses a **new** `SHPPrefs` key (`fr_flows`), newest whole record wins, as today. Older copies of the app never touch it.
- "The flow you're on" (the selected flow) is remembered per device, not synced. Whether a flow is playing stays per session, as today (`fr_flow`, `fr_seg`).
- Keep the existing `FAVS` and `MORD` as the selected flow's live data, so `segs()`, `flowCompact()` and the rest of playback stay as they are. Switching flows swaps what they point at.
- **Carry-over:** on first run, the existing `fr_favs` and `fr_mord` become one flow named "My flow". If there are no stars, there are no flows.
- **Older copies of the app:** the old `fr_flow` synced record is read once, only when no `fr_flows` record exists yet, to carry a flow over from another device. After that it is ignored and no longer written. An old cached copy is replaced the next time it launches (the build bumps `sw.js`), so edits made in one in the meantime are not merged.
- Account sync is a Supabase `user_prefs` row holding JSON (`SHPPrefs` in `nav/shpnav.js`), so ten flows fit. The cookie copy is small: keep only what fits there (at least the selected flow) and rely on the other copies for the rest.
- `SHPTrack` counts Custom flow adds through `addFav`; keep that count working.
- Names: 1 to 24 characters, trimmed. A duplicate name gets a number added ("First meeting 2"). At most 10 flows.

### The flow button (every page, and Home)

Decided by Ethan: it names what you're on, with a small dropdown to choose another, and the dropdown offers a new flow.

```
[ First meeting ▾ ]
┌─────────────────────────┐
│   All sections          │
│ ✓ First meeting    7  ⋯ │
│   Second meeting   5  ⋯ │
│   College athletes 9  ⋯ │
│ ─────────────────────── │
│ ＋ New custom flow      │
└─────────────────────────┘
```

Claude's calls:

- On a page: the label is the playing flow's name, or "All Sections" when none is playing. A tap anywhere on it opens the dropdown. This replaces today's tap-to-toggle.
- On Home: the label is the selected flow's name. Tapping the words starts that flow, as the button does today; the ▾ opens the dropdown.
- No flows yet: "Create Custom Flow ＋", as today. Tapping it opens the new-flow sheet.
- Build on the existing `.cfm` dropdown and its styles; it already has the right look and placement logic.
- Choosing a flow selects it and starts it. If the section on screen is in that flow, stay on it; otherwise go to the flow's first section. Choosing "All sections" leaves the flow and stays on the same section (today's `exitFlowHere`). On Home, "All sections" walks every page from the start, as today.
- The number is the flow's section count. An empty flow shows no number, and choosing it opens the menu in Edit mode to add sections (today's `openAdd`).
- "⋯" opens Edit sections, Rename, Duplicate, Delete for that flow. Edit sections selects the flow and opens the hamburger menu in Edit mode for it, without starting it. Delete asks once more before it acts, like Reset does today. Deleting the playing flow drops you to All Sections on the same section. Deleting the last flow returns the button to "Create Custom Flow".
- The list scrolls when it is taller than the screen allows. A long name is cut with "…" so the button never outgrows its place.
- Holding the button still opens Edit for the selected flow, as today.

### New custom flow

Claude's calls:

- A small sheet: a name field, then "Start empty" or "Copy of ▾ [a flow]" (copy only shown when a flow exists). Create is disabled until there is a name.
- After Create the new flow is selected, and the hamburger menu opens in Edit mode showing all sections, with the existing hint toast.

### The section button (was the star)

Decided by Ethan: it drops down to add or remove the section from one or several flows.

```
 ★ ▾
┌─────────────────────────┐
│ ✓ First meeting         │
│   Second meeting        │
│ ✓ College athletes      │
│ ─────────────────────── │
│ ＋ New custom flow      │
└─────────────────────────┘
```

Claude's calls:

- It stays a star. Filled when the section is in the selected flow, outline when not.
- Two or more flows: a tap opens the checklist, whether or not a flow is playing. Each row toggles on its own and the list stays open, so several can be changed; a tap outside closes it.
- One flow: a tap adds or removes directly, with today's toast.
- No flows: a tap creates "My flow" and adds the section, as starring does today.
- The same rule applies to the star on the page, in the header's long-press page menu, and the copies shown in the header on upright iPhones.
- **Exception, the hamburger menu:** its row stars add or remove directly from the flow being edited, one tap each, as today. The menu is where a flow is built, and a checklist per row would triple the taps.
- Removing the on-screen section from the playing flow keeps today's behaviour (it stays for now, then leaves; `flowDrop`).
- Decided by Ethan: the side section rail shows dots only. Remove the star swap (`syncNavStars`, `--navstar-off`, the `navfav-css` style) so every section is a dot, in and out of a flow. `--navstar` stays where other controls use it as an icon.
- The section counts follow the selected flow.
- Holding the star still opens Edit.

### The hamburger menu

Decided by Ethan: you can choose the flow here too.

```
┌──────────────────────────────────────┐
│ [⌂ Recruit home] [First meeting ▾] ✕ │
│ [ All | ★ 7 ]        Clear   ✎ Edit  │
│ Why Vivint                Select all │
│  ● Growth                        ★   │
│  ● Awards                        ☆   │
│ Opportunity               Select all │
│  ● Pay scales                    ★   │
│ ...                                  │
│ Social  Videos  Offline  Feedback    │
└──────────────────────────────────────┘
```

Claude's calls:

- The single flow pill in the top row becomes the same switcher, opening the same dropdown (including ⋯ and New custom flow).
- The switcher's label is the same as the page button's: the playing flow's name, or "All Sections".
- Choosing a flow here does what it does on the button: it becomes the selected flow and it plays. The list redraws for it straight away; the page behind changes when the menu closes or a section is tapped (the menu already does this through `m.__changed` and `flowRefresh`). On Home it is only selected, and Home's button then shows its name. An empty flow is selected and the menu goes into Edit mode; nothing plays until it has a section. Choosing "All sections" leaves the flow, staying put.
- The tools row (All / ★ filter, Clear, Edit with drag to reorder and Select all) and the row stars act on the flow being edited. "Reset" is renamed "Clear" and empties only that flow.
- **Changed 2026-12-05 (Ethan):** in All Sections the menu is plain: every section, no row stars, no filter, no Edit. The tools and stars show only in a flow: the one playing, or one chosen in the menu's switcher or sent to Edit from its dots (then the "Editing <name>" line still applies). This replaces the next bullet's "whenever a flow exists".
- The flow being edited is the selected flow. So the tools are there whenever a flow exists, playing or not, as Edit is today. When the label reads "All Sections", a line above the tools says which flow they act on ("Editing First meeting").
- No flows: the tools row is hidden and the switcher reads "Create Custom Flow ＋".
- The empty state names the flow: "First meeting is empty".

### Words

- Flow names are shown exactly as typed. "Custom flow" stays as the general term in toasts and labels; where a toast is about one flow it uses the name ("★ Added to First meeting · 8 sections").
- Add a What's New entry in `connect/whatsnew.js` (and Fast Recruit's own list if it is still shown).

## Left to the builder

- Exact storage layout and the migration code, within the rules above.
- How the dropdown, the ⋯ actions and the checklist are laid out on each device size, matching the existing `.cfm`, `.dw` and sheet styles.
- Keyboard and screen-reader behaviour, matching the existing menus (roles, Escape closes, focus moves into the list).
- Whether the dropdown and checklist register as `menu` or `sheet` in the `ui` machine; update `recruit/src/STATE.md` either way, and add the selected flow's name to `FR.snapshot()`.
- Removing the dead `if (false)` dropdown-arrow code and unused `.cfdd` styles once the new button replaces them.
- Checking the result in a browser at the `CLAUDE.md` sizes plus iPhone sideways and desktop, including a carry-over from an existing single flow, then running the Fast Recruit demo sweep.
