# Moving Smart Home Pros into Pulse

Pulse (pulse.vivint.com) runs on Snowflake, and its AI builder is Coco (Cortex Code). This folder is the kit for moving
the app into Pulse **one part at a time**, starting with the Dashboard.

## Why the last move broke, and how this one avoids it

The first Pulse versions were built in Claude and then rebuilt in Coco, and things broke along the way. Rebuilding a
finished app means re-creating hundreds of small decisions (iPad quirks, timings, storage, roles), and any of them can
silently go missing.

This kit does not ask Coco to rebuild anything:

1. **The page goes over unchanged.** `app/` is the Dashboard exactly as it runs today, and `MANIFEST.json` holds a
   fingerprint of every file. Coco checks the fingerprints after each phase, so any change to the page shows up at
   once.
2. **Coco writes one file.** All the Dashboard's data already passes through one connection point. Coco fills in
   `shp-backend.js` (from the template) and the Snowflake tables and procedures behind it. Nothing else.
3. **Every method has a written contract.** `DATA_CONTRACT.md` gives what each call returns and who may do what, so the
   rules are enforced on Snowflake's side.
4. **Small phases, each with a checklist.** Phase 0 looks at Pulse. Phase 1 serves the page with no data connected.
   Phase 2 connects sign-in. Phase 3 connects one data area at a time. Each phase ends with Coco's report against
   `ACCEPTANCE.md` and screenshots, and Coco stops until you OK it.

## What you do

1. Build the kit; this makes the zip and the reference screenshots:

   ```bash
   python3 tools/pulse_kit.py --check
   ```

2. In Pulse, give Coco `port/pulse/dist/smart-home-pros-dashboard.zip` (about 39 MB).
3. Paste **Prompt 0** from `COCO_PROMPT.md`, then the phases one at a time. Send each of Coco's reports back to Claude
   if you want a second check.
4. Whoever runs Pulse needs to OK the hosting choice Coco makes in Phase 0: a small Snowpark Container Service is the
   recommended route.

## What is in the kit

| File | For |
|---|---|
| `COCO_PROMPT.md` | the prompts to paste, phase by phase |
| `START_HERE.md` | the note for the Pulse admin who runs Coco (top of the zip) |
| `dashboard/SPEC.md` | what the Dashboard is and the behaviour that must survive |
| `dashboard/DATA_CONTRACT.md` | every data call, its exact shape, and the access rules |
| `dashboard/shp-backend.template.js` | the one file Coco fills in |
| `dashboard/schema.snowflake.sql` | draft Snowflake tables |
| `dashboard/ACCEPTANCE.md` | the pass/fail checklist for each phase |
| `../../tools/pulse_kit.py` | builds `dist/` (git-ignored): `app/`, `MANIFEST.json`, `reference/` screenshots, the zip |

## Changes made in the app itself to allow this (dev branch)

- `connect/poc/shp-data.js` uses `window.SHPBackend` when it is present, instead of Supabase. `SHPData.sso` tells the
  page that the host handles sign-in.
- `nav/shpnav.js` sends settings, usage tracking and feedback through `SHPBackend` when it is present.
- `connect/poc/shp-poc.js` hides Email, Password and Sign out when `SHPData.sso` is set.

Without `shp-backend.js`, as on GitHub Pages today, none of this does anything.

## Later phases

Fast Pitch and Fast Recruit each get their own kit in the same form. They are mostly content (pictures, videos, the 3D
home) with little data, so they should move more easily than the Dashboard. Until then, their tiles open the live apps
on GitHub Pages. Real FP+ numbers from Pulse data plug into `SHPData.stats()` in a later phase.
