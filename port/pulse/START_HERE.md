# Smart Home Pros Dashboard → SmartHome Pros on Snowflake

Hi! This folder moves the Smart Home Pros Dashboard (Ethan's sales app for reps and managers, today at
https://ethvz.github.io/SmartHomePros/) into its own app, **SmartHome Pros**: served from the `D2H_PROS_APP` repo as its own Snowpark Container Service (SPCS),
behind Snowflake / Okta sign-in. It does not go inside Pulse: Pulse stays a separate app, and the Dashboard's Pulse tile
still opens https://pulse.vivint.com. This is phase 1 of a few; Fast Pitch and Fast Recruit follow later.

**The approach:** the Dashboard is served as it is (`app/`), and Coco only writes one file, `app/shp-backend.js`,
to connect it to Snowflake. Rebuilding it is what broke the first Pulse port, so these files avoid that.

## What to do

1. Put this whole folder in the `D2H_PROS_APP` repo / Coco workspace where Coco can read it.
2. Open `COCO_PROMPT.md` and paste **Prompt 0** into Coco. Then paste **Phase 0**. Coco confirms the SPCS setup for the
   new service, the header that says who is signed in, and where Vivint's employee data tables are, and **changes nothing**.
3. Read Coco's Phase 0 answer and OK the SPCS plan (the hosting notes are at the end of `COCO_PROMPT.md`). Then paste
   Phase 1, Phase 2, and so on, one at a time.
   Coco stops after each phase with a pass/fail report against `ACCEPTANCE.md`.
4. Send each report to Ethan.

## What Coco will need from you

- Permission to create a few tables (`schema.snowflake.sql`, about 15 small tables), plus the SPCS service (compute
  pool, image repository, service with a public endpoint) that serves the page and its API routes.
- Ethan's Okta / Snowflake sign-in: he is the app's owner (top admin).
- Read access to Vivint's employee data in Snowflake (the same tables Pulse reads: job title, sales division, badge
  number, phone, still employed): roles and divisions are set from it automatically. Coco drafts a short title → role
  list in Phase 0 for Ethan to confirm.

## What is in here

| | |
|---|---|
| `app/` | the Dashboard itself; do not edit it (`MANIFEST.json` checks this) |
| `COCO_PROMPT.md` | the prompts, phase by phase |
| `SPEC.md` | what the page does and what must keep working |
| `DATA_CONTRACT.md` | every data call and who is allowed to do what |
| `shp-backend.template.js` | the one file Coco fills in |
| `schema.snowflake.sql` | the tables (a draft to adapt to the new app's database and schema naming) |
| `ACCEPTANCE.md` | the checklist for each phase |
| `reference/` | screenshots of how it must look on iPad and iPhone |
