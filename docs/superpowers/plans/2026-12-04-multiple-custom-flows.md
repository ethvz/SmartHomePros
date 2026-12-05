# Multiple Named Custom Flows Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fast Recruit holds up to 10 named Custom flows, switched from a dropdown on the flow button and in the hamburger menu, with a per-section checklist to add a section to one or several flows.

**Architecture:** A small flow store sits under the existing single-flow code. `FAVS` and `MORD` stay as the selected flow's live data, so playback (`segs`, `flowCompact`, `flowStep`) is untouched; switching flows swaps what they point at. The existing `.cfm` dropdown grows into the shared flow switcher, and a second small list built the same way serves the section star.

**Tech Stack:** One vanilla JS/CSS page (`recruit/src/index.src.html`), built by `python3 tools/build.py`. Tests are Playwright (Python) run with `~/.shp-sweep/bin/python`, the same interpreter the demo sweep uses.

**Spec:** `docs/superpowers/specs/2026-12-04-multiple-custom-flows-design.md`. Read it and the repo's `CLAUDE.md` before any task.

## Global Constraints

- Edit `recruit/src/index.src.html` only; never `recruit/index.html`. Rebuild with `python3 tools/build.py` before every test run.
- Work on branch `feature/multi-flows`. Commit after each task. Do not merge to `main` or push: `main` is the live site (GitHub Pages) and Ethan decides when it ships.
- At most 10 flows (`FLOW_MAX = 10`). Names 1 to 24 characters after trimming (`NAME_MAX = 24`). A duplicate name gets a number added ("First meeting 2").
- Carry-over flow name: "My flow". Label with no flow playing: "All Sections". Label with no flows: "Create Custom Flow".
- Design rules from `CLAUDE.md`: never a fill and a border together; few words; Vivint green `rgb(5,229,175)`, lime `rgb(223,255,26)`; no text selection or callouts.
- `recruit/src/STATE.md` rules: anything that opens on top of the page calls `uiSync()` on open and close; no new "is X open" globals; a closing element gets a `closing` (or existing `out`) class.
- Listeners added per page go in `layer._off` or an AbortController so they are removed when the page closes.
- All user-typed names are escaped with the existing `esc2` before going into markup.
- UI tasks (3, 4, 5): before Task 3 run `ui-consistency:finding-patterns` on Fast Recruit's existing menus (`.cfm`, `.dw`, `.pmenu`, sheets) and keep its checklist; end each UI task with `ui-consistency:verifying`, and check press, busy and done feedback against `smooth-ux:smooth-ux`.
- Sizes to check: iPad 1180x820 and 820x1180, iPhone 390x844 and 844x390, desktop 1440x900.

## Review Focus

1. **Damaged saved data:** `fr_flows` in local storage is not valid JSON, or a flow lacks `favs`. Expected: the app opens, uses another copy or the old `fr_favs`, and never throws. (Test in Task 1.)
2. **A flow points at a section that no longer exists, or is coming-soon for a standard account.** Expected: it is skipped in counts and playback; the flow still plays. (Test in Task 1.)
3. **Names with `<`, `&`, quotes, emoji, or only spaces.** Expected: shown exactly as typed, never run as markup; an all-space name cannot be created. (Tests in Tasks 1 and 3.)
4. **A long name on a small screen.** A 24-character name at 390x844 and 844x390. Expected: cut with "…", the button stays inside its row and clear of the down arrow and page pills. (Test in Task 3.)
5. **The account copy changes underneath you.** A newer synced record arrives without the flow that is playing. Expected: drop to All Sections on the same section, no error. (Test in Task 1.)

---

### Task 1: Flow store, carry-over and sync

**Files:**
- Modify: `recruit/src/index.src.html` (the "favorites + custom flow" block, about lines 3066-3160: `FAVK`, `favParse`, `saveFavs`, `cloudPut`, `cloudGet`, `MORDK`, `saveMord`, `addFav`)
- Create: `tools/tests/recruit_flows.py`

**Interfaces:**
- Produces (inside the main script):
  - `FLOWS: {id: string, name: string, favs: string[], mord: {pages, secs}|null}[]`, `SEL: string|null` (selected flow id)
  - `selFlow(): flow|null`, `flowById(id): flow|null`
  - `selectFlow(id): void` — saves `FAVS`/`MORD` back to the old flow, points them at the new one, stores `fr_fsel`, calls `syncStars()` and `updateFlowCount()`
  - `createFlow(name, copyId?): flow|null` (null when at 10 or the name is empty), `renameFlow(id, name): boolean`, `duplicateFlow(id): flow|null`, `deleteFlow(id): void`
  - `flowHas(id, key): boolean`, `flowToggle(id, key): boolean` (returns the new state; keeps `SHPTrack` counting adds), `flowCount(id): number` (valid sections only)
  - `cleanName(name, exceptId?): string` — trim, cut to 24, add a number if taken; `''` if empty
  - `saveFlows(quiet?)` — replaces `saveFavs`/`saveMord` bodies (both keep their names and call it)
  - `FR.flows = { list(), selected(), playing(), create, select, rename, duplicate, remove, toggle, has }` for tests and the console; `FR.snapshot()` gains `flowName`
- Storage: local storage `fr_flows` = `{v: 1, flows, t}` and `fr_fsel`; IndexedDB the same record; cookie `fr_favs` keeps only the selected flow's stars; account sync `SHPPrefs` key `fr_flows`. The old `fr_flow` account key is read once, only when no `fr_flows` record exists, and never written again.

- [ ] **Step 1: Write the test harness and failing tests**

`tools/tests/recruit_flows.py`: import `serve`, `sign_in`, `BASE` from `tools/sweep/sweep.py`; open `recruit/index.html?art`; `await FR.whenIdle()`; a tiny runner that runs every `test_*` function (or those matching `-k`) in a fresh context at a given size and exits non-zero on failure. A helper `seed(page, storage: dict)` sets local storage before load.

```python
def test_carry_over(page):          # seed fr_favs with 2 real section keys + fr_mord
    assert page.evaluate("FR.flows.list().map(f => f.name)") == ["My flow"]
    assert page.evaluate("FR.flows.list()[0].favs.length") == 2
    assert page.evaluate("FR.flows.selected().name") == "My flow"
def test_no_stars_means_no_flows(page):
    assert page.evaluate("FR.flows.list().length") == 0
def test_create_cap_and_names(page):
    # create 'First meeting' twice -> second is 'First meeting 2'; '   ' -> null; 30 chars -> 24
    # an 11th create returns null and list stays at 10
def test_each_flow_has_its_own_sections_and_order(page):
    # toggle key A into flow 1, key B into flow 2; select each; FR.snapshot() counts and segs differ
def test_duplicate_and_delete(page):
    # duplicate copies favs + order under 'X 2'; deleting the selected flow selects another; deleting the last leaves selected() null
def test_survives_reload(page):     # create 2 flows, reload, same list and same selected
def test_damaged_storage(page):     # seed fr_flows='{oops' and a valid fr_favs -> one flow 'My flow', no page errors
def test_missing_section_is_skipped(page):  # a flow with 'Why-Vivint.dc.html#nope' -> count ignores it, startFlow plays
def test_name_is_not_markup(page):  # create '<img src=x onerror=1>&"' -> list()[0].name equals it exactly
def test_cloud_record_drops_playing_flow(page):
    # stub window.SHPPrefs.get to resolve a newer {v:1, flows:[other], t: now+1e6}; start flow; trigger cloudGet
    # -> FR.get('flow') == 'off', same section on screen, no page errors
def test_old_cloud_key_read_once(page):
    # stub SHPPrefs: 'fr_flows' -> null, 'fr_flow' -> {favs:[k], t: 5}; no local data -> one flow 'My flow'; set() never called with 'fr_flow'
```

- [ ] **Step 2: Run to see them fail**

Run: `python3 tools/build.py && ~/.shp-sweep/bin/python tools/tests/recruit_flows.py`
Expected: FAIL, `FR.flows` is undefined.

- [ ] **Step 3: Implement the store** with the names above. Load order: `fr_flows` (local storage, then IndexedDB) → else carry over `fr_favs` + `fr_mord` as "My flow" → else none. Every parse is inside try/catch and validated field by field. `groupFavs`, `mord()`, `validFavs`, `segs` are not changed.

- [ ] **Step 4: Sync.** `cloudPut` writes `fr_flows`; `cloudGet` reads `fr_flows`, newest `t` wins whole; if the selected id is gone, select the first flow; if a flow was playing and is gone, `exitFlowHere()`.

- [ ] **Step 5: Run the tests**

Run: `python3 tools/build.py && ~/.shp-sweep/bin/python tools/tests/recruit_flows.py`
Expected: all Task 1 tests PASS; the page looks and behaves as before with one flow.

- [ ] **Step 6: Commit** `git commit -m "Fast Recruit: flow store for several named Custom flows (carry-over, sync)"`

---

### Task 2: Side rail shows dots only

**Files:**
- Modify: `recruit/src/index.src.html` (`syncNavStars` about line 3271, its callers, `--navstar-off` line 57, comment line 53)
- Test: `tools/tests/recruit_flows.py`

**Interfaces:** Consumes `FR.flows.toggle`. Produces nothing.

- [ ] **Step 1: Failing test**

```python
def test_rail_has_no_stars(page):   # star a section of Why Vivint, open Why Vivint
    assert page.evaluate("!document.getElementById('navfav-css')")
    # the starred section's rail dot span has computed opacity != '0' and its ::after has content 'none'
```

- [ ] **Step 2: Run** `... recruit_flows.py -k rail` → FAIL (`navfav-css` exists).
- [ ] **Step 3: Remove** `syncNavStars`, its two calls, the `navfav-css` style and `--navstar-off`. Keep `--navstar` (used as an icon by `.cfm` and `.pgflow`).
- [ ] **Step 4: Run** → PASS. Check a flow's rail on iPad landscape by eye: dots, progress line intact.
- [ ] **Step 5: Commit** `git commit -m "Fast Recruit: section rail shows dots only"`

---

### Task 3: Flow switcher, flow button, new-flow sheet

**Files:**
- Modify: `recruit/src/index.src.html` (`.cfm` styles lines ~96-112, `.pgflow` styles ~922, `pgfMode`/`pgfText`/`pgfAttr`/`syncPgFlow` ~3305, the `.pgflow` click handler, `fitCF`, `setupFlowBtn`, `flowMenu`, `startFlow`, `openAdd`)
- Test: `tools/tests/recruit_flows.py`

**Interfaces:**
- Consumes: Task 1 store.
- Produces:
  - `flowLabel(): string` — playing flow's name, else on Home the selected flow's name, else "All Sections"; "Create Custom Flow" with no flows
  - `flowMenu(anchor, opts?: {onPick?: (id|null) => void})` — the switcher: "All sections", one row per flow (check on the playing one, section count, "⋯"), a divider, "＋ New custom flow" (hidden at 10 flows, replaced by a quiet "10 flows is the most" line)
  - `flowActions(anchor, id)` — Edit sections, Rename, Duplicate, Delete (Delete arms then confirms, like `.dw-reset`)
  - `playFlow(id): void` — `selectFlow(id)`; empty flow → `openAdd()`; else start it, staying on the current section if it is in the flow
  - `newFlowSheet(): void` — name field (`maxlength=24`), "Start empty" / "Copy of [flow]" (copy only when a flow exists), Create disabled until the trimmed name is non-empty; on Create: `createFlow`, `selectFlow`, `openAdd()`
  - `renameSheet(id): void`

- [ ] **Step 1: Failing tests**

```python
def test_button_names_what_you_are_on(page):      # 2 flows; on Why Vivint, not playing
    assert label(page) == "All Sections"
    pick(page, "Second meeting"); assert label(page) == "Second meeting"; assert page.evaluate("FR.get('flow')") == "on"
    pick(page, "All sections");   assert label(page) == "All Sections";   assert page.evaluate("FR.get('flow')") == "off"
def test_switch_stays_on_section_when_in_both(page)
def test_switch_goes_to_first_when_not_in_flow(page)
def test_home_words_start_selected_flow_arrow_opens_list(page)
def test_no_flows_button_opens_new_flow_sheet(page):  # label 'Create Custom Flow'
def test_new_flow_sheet(page):   # Create disabled on '   '; 'Athletes' -> selected, menu open in edit mode, list shows 'Athletes'
def test_new_flow_copy_of(page)  # copy has the source's sections
def test_rename_duplicate_delete_from_dots(page)
def test_delete_playing_flow_drops_to_all_sections(page)   # same section on screen
def test_delete_last_flow_returns_to_create(page)
def test_menu_hides_new_at_ten(page)
def test_escape_and_outside_tap_close(page)   # and FR.get('ui') returns to 'none'
def test_name_shown_as_text(page):            # flow named '<b>x</b>' -> menu row textContent has it, row has no <b>
def test_long_name_fits(page):                # 24 x 'W' at 390x844 and 844x390: button right edge <= its row's, no overlap with .secdn or page pills
```

- [ ] **Step 2: Run** `... -k "button or switch or home or new_flow or dots or delete or menu or escape or name"` → FAIL.
- [ ] **Step 3: Implement** the functions above on the existing `.cfm` element and its placement code. The page button: a tap anywhere opens `flowMenu`. Home: words call `playFlow(SEL)`, the ▾ opens `flowMenu`. Holding either still calls `openEdit`. Remove the dead `if (false)` arrow block and the unused `.cfdd` rules. Truncate the label with `text-overflow: ellipsis` at a max width, and let `fitCF` / `alignFlowRow` / `phHome` measure the truncated label.
- [ ] **Step 4: Run** → PASS at all five sizes (`--size` loop in the runner).
- [ ] **Step 5: Run** `ui-consistency:verifying`; fix what it finds.
- [ ] **Step 6: Commit** `git commit -m "Fast Recruit: flow button names the flow you're on, with a switcher and New custom flow"`

---

### Task 4: Section star opens a flow checklist

**Files:**
- Modify: `recruit/src/index.src.html` (star creation ~3240-3268, `syncStars`, `toggleFav`, `flowDrop`, the header star copies `#phdr .ph-fav`, the page long-press menu's `.pm-fv` handler ~4540)
- Test: `tools/tests/recruit_flows.py`

**Interfaces:**
- Consumes: Task 1 store; Task 3 `newFlowSheet`, `.cfm` styles.
- Produces: `starTap(fn, sid, anchor): void` — 0 flows: create "My flow" and add; 1 flow: `toggleFav` as today; 2+: `starMenu`. `starMenu(anchor, fn, sid)` — one checkbox row per flow, divider, "＋ New custom flow"; rows toggle in place and the list stays open.

- [ ] **Step 1: Failing tests**

```python
def test_first_star_creates_my_flow(page)
def test_one_flow_star_toggles_directly(page)          # no .cfm appears; toast 'Added to My flow · 1 section'
def test_two_flows_star_opens_checklist(page):         # rows == flow names; aria-checked matches membership
def test_checklist_toggles_several_and_stays_open(page)
def test_star_filled_follows_selected_flow(page)       # in A not B: select A -> .on; select B -> not .on
def test_uncheck_playing_flow_on_screen_section(page)  # section stays, then leaves (flowDrop); no error
def test_header_and_page_menu_stars_use_same_rule(page)  # 390x844 header copy; long-press page menu .pm-fv
```

- [ ] **Step 2: Run** `... -k star` → FAIL.
- [ ] **Step 3: Implement.** Every on-page star, the header copy and `.pm-fv` call `starTap`. `syncStars` reads the selected flow. Toasts name the flow. Holding a star still calls `openEdit`.
- [ ] **Step 4: Run** → PASS at all five sizes.
- [ ] **Step 5: Run** `ui-consistency:verifying`; fix what it finds.
- [ ] **Step 6: Commit** `git commit -m "Fast Recruit: the section star adds to one or several flows"`

---

### Task 5: Hamburger menu switcher and tools

**Files:**
- Modify: `recruit/src/index.src.html` (`openMenu` ~3973-4100: head markup, `render`, click handler; `.dw-flow`, `.dw-reset` styles; `openEdit`, `openAdd`)
- Test: `tools/tests/recruit_flows.py`

**Interfaces:**
- Consumes: `flowMenu(anchor, {onPick})`, `flowLabel`, `selectFlow`, `playFlow`, `newFlowSheet`, store.
- Produces: nothing new for later tasks.

- [ ] **Step 1: Failing tests**

```python
def test_menu_switcher_label_matches_button(page)
def test_pick_in_menu_redraws_list_then_plays_on_close(page)   # list shows only B's sections under ★; after close FR.get('flow')=='on', label 'B'
def test_pick_in_menu_on_home_only_selects(page)               # flow stays 'off'; Home button reads the name
def test_pick_all_sections_in_menu_leaves_flow_in_place(page)
def test_menu_row_star_toggles_directly_with_two_flows(page)   # no checklist; only the selected flow changes
def test_tools_act_on_selected_flow_when_not_playing(page)     # line 'Editing A' is shown; Select all changes A only
def test_clear_empties_only_this_flow(page)                    # button reads 'Clear', arms, then B is untouched
def test_empty_state_names_the_flow(page)                      # 'A is empty'
def test_no_flows_hides_tools(page)                            # switcher reads 'Create Custom Flow'
def test_edit_sections_from_dots_opens_menu_without_playing(page)
```

- [ ] **Step 2: Run** `... -k "menu or tools or clear or empty or edit_sections"` → FAIL.
- [ ] **Step 3: Implement.** The `.dw-flow` pill becomes the switcher (`flowLabel()` + chevron) and opens `flowMenu` with `onPick`: a flow → `selectFlow(id)`, set `m.__changed`, re-render, and mark it to play on close unless on Home or empty; All sections → close and `exitFlowHere()`. Rename Reset to Clear. Add the "Editing [name]" line when the label is "All Sections" and a flow exists.
- [ ] **Step 4: Run** → PASS at all five sizes. Drag-reorder in Edit still works for the selected flow (existing behaviour; check by hand on iPad landscape).
- [ ] **Step 5: Run** `ui-consistency:verifying`; fix what it finds.
- [ ] **Step 6: Commit** `git commit -m "Fast Recruit: choose and edit flows from the menu"`

---

### Task 6: Words, What's New, state map, full check

**Files:**
- Modify: `recruit/src/index.src.html` (remaining "Custom flow" toasts and aria labels; Fast Recruit's own `WN` list ~3731 if still shown), `connect/whatsnew.js` (new entry at the top of `SHP_WN`, `go: 'recruit:...'`), `recruit/src/STATE.md`, `CLAUDE.md` (the `SHPPrefs` line: key `fr_flows`)

**Interfaces:** none.

- [ ] **Step 1:** Toasts about one flow use its name ("★ Added to First meeting · 8 sections"). General labels keep "Custom flow".
- [ ] **Step 2:** What's New entry: title "Several Custom Flows", one line: "Save a flow for each kind of meeting, name it, and switch from the flow button."
- [ ] **Step 3:** `STATE.md`: the `flow` row notes the selected flow, `fr_flows`, `fr_fsel`; the `ui` row lists the switcher and checklist; note `FR.flows` and `flowName` in the snapshot.
- [ ] **Step 4: Full run**

Run: `python3 tools/build.py && ~/.shp-sweep/bin/python tools/tests/recruit_flows.py && ~/.shp-sweep/bin/python tools/sweep/sweep.py --only recruit`
Expected: every flow test PASS at five sizes; sweep reports no crashes, errors, or listeners left behind.

- [ ] **Step 5:** Take screenshots (deviceScaleFactor 2) of the open switcher, the star checklist and the menu at iPad landscape and iPhone upright for Ethan.
- [ ] **Step 6: Commit** `git commit -m "Fast Recruit: several named Custom flows (words, What's New, state map)"`. Do not merge or push. The artifact mirror (`tools/artifact-sync.sh`) is run when Ethan says to ship.
