# Prompts for Coco (Snowflake Cortex Code)

Give Coco the kit folder first: upload `smart-home-pros-dashboard.zip` into the Pulse workspace and unzip it. Then
paste **Prompt 0**. After that, paste **one phase at a time**, and only move on once Coco's report for that phase passes
its checklist. Small steps are the point: last time the whole app went over in one go, and things broke without anyone
seeing where.

---

## Prompt 0: the ground rules (paste first, once)

```
You are moving the Smart Home Pros Dashboard into Pulse. The kit is in the folder smart-home-pros-dashboard/:

- app/                     the finished web page (plain HTML/CSS/JS, no build step, no framework). It already works.
- MANIFEST.json            the SHA-256 of every file in app/, so we can prove nothing changed
- SPEC.md                  what the page is and the behaviour that must survive
- DATA_CONTRACT.md         every data method the page calls, its exact return shape, and the access rules
- shp-backend.template.js  the ONLY JavaScript you will write: the page's connection to Snowflake
- schema.snowflake.sql     draft tables for the page's data
- ACCEPTANCE.md            the checklist that decides when each phase is done
- reference/               screenshots of how it must look at iPad and iPhone sizes

Read SPEC.md, DATA_CONTRACT.md and ACCEPTANCE.md in full before doing anything.

Hard rules, for every phase:
1. Do not change any file under app/ except creating app/shp-backend.js. Do not reformat, minify, rename, move, split,
   "modernize", convert to modules, or rewrite any of it in React, Streamlit or anything else. Its behaviour depends on
   details you cannot see from reading it (iOS Safari quirks, timing, iframes, storage keys). If something in app/
   seems to need a change, stop and tell me what and why. Do not make the change.
2. Serve app/ as static files from one fixed origin, with folder paths exactly as they are. index.html loads
   files by relative paths like connect/poc/shp-data.js and pitch/assets/fonts/VivintSans-Bold.woff.
3. The page must be allowed to: run its inline <script> and <style> blocks; use localStorage and sessionStorage;
   load itself in a same-origin iframe (index.html?embed=...) and postMessage with it; open links in new tabs.
   If Pulse's hosting blocks any of these (CSP, sandbox, iframe), stop and tell me which one before working around it.
4. All data goes through window.SHPBackend in app/shp-backend.js, exactly as DATA_CONTRACT.md describes. Every
   access rule in DATA_CONTRACT.md is enforced on the server (stored procedures / API / row access policies) using
   the Pulse session's real user, never an id sent by the page.
5. Work one phase at a time. At the end of each phase, report: what you built, which files you created or changed
   (outside app/: list them; inside app/: only shp-backend.js), the output of the manifest check below, and each
   ACCEPTANCE.md line for that phase as pass or fail, with a screenshot for every fail. Then stop and wait for me.
6. If you are unsure, ask. A question costs a minute; a guess cost us the last port.

Manifest check (run it after every phase; it must print "app/ unchanged"):

    import hashlib, json, os, sys
    root = 'smart-home-pros-dashboard'   # change to where app/ is served from in Pulse if you copied it
    m = json.load(open(os.path.join(root, 'MANIFEST.json')))['files']
    bad = [f for f, h in m.items() if hashlib.sha256(open(os.path.join(root, 'app', f), 'rb').read()).hexdigest() != h]
    extra = [os.path.relpath(os.path.join(d, f), os.path.join(root, 'app')) for d, _, fs in os.walk(os.path.join(root, 'app')) for f in fs]
    extra = [f for f in extra if f not in m and f != 'shp-backend.js']
    print('app/ unchanged' if not bad and not extra else 'CHANGED: %s  NEW: %s' % (bad, extra))

Reply only with "Ready", plus any question you have after reading the documents. Do not start Phase 0 yet.
```

---

## Phase 0: look at how Pulse is built, and change nothing

```
Phase 0. Change nothing yet. Tell me:
1. How pulse.vivint.com is served today: Streamlit in Snowflake, Snowpark Container Services (a container with
   its own web server), a Native App, or something else. Show me where you saw it.
2. Pulse signs people in with Okta. Show how a page in Pulse learns who is signed in (for example the
   Sf-Context-Current-User header on SPCS ingress, or st.user in Streamlit), and what stable id and Vivint email it
   gives for a person. That id becomes profiles.id; the email (lower case) is how existing accounts are matched.
3. Where Pulse's Vivint employee data is (table and columns) for each person: job title or job code, sales division
   (Evolution, Puma, Coalition, Triumph, or none = Corporate), badge or employee number, phone, and whether they still
   work at Vivint. Then list every distinct job title in sales with a head count, and draft role_map (title -> rep or
   manager) as described in DATA_CONTRACT.md, "Roles and divisions come from Vivint", for Ethan to confirm.
4. Your plan to serve app/ as plain static files from one origin under Pulse's sign-in (see the hosting notes at the
   end of COCO_PROMPT.md), and to add small API routes beside it for shp-backend.js to call.
5. Anything in Pulse's hosting that would block rule 3 of my ground rules (CSP, iframe sandbox, storage).
Wait for my OK before Phase 1.
```

## Phase 1: serve the page unchanged, in demo mode

```
Phase 1. Serve app/ inside Pulse exactly as it is, under Pulse's sign-in, at a path such as /smart-home-pros/.
Do NOT create app/shp-backend.js yet: without it the page runs in its built-in demo mode, keeping data in the
browser. Open it as /smart-home-pros/index.html?pick&art (?art signs the demo in as an owner, so every screen can
be checked). Then go through ACCEPTANCE.md section A at iPad landscape 1180x820, iPad portrait 820x1180 and iPhone
390x844, and compare against reference/. Report as in rule 5, then stop.
```

## Phase 2: who is signed in, and their profile

```
Phase 2. Create the profiles and role_map tables from schema.snowflake.sql (role_map filled with the mapping Ethan
confirmed after Phase 0) (adapting database, schema and role names to Pulse,
not column names). Seed the founding owner (Ethan) with the id Pulse gives his sign-in; I will confirm which
account. Create app/shp-backend.js from shp-backend.template.js and connect ONLY section 1 (restore, rows, update),
with the server API behind it enforcing every rule in DATA_CONTRACT.md section 1, including roles and divisions
taken from Vivint's records on every visit. Leave every other method as it is
in the template: they reject with "... is not connected to Pulse yet", which is expected for now.
Open /smart-home-pros/index.html?pick (no ?art now) and run ACCEPTANCE.md section B. Report, then stop.
```

## Phase 3: connect one data area at a time

Paste one, wait for its report, then the next. The order is easiest first.

```
Phase 3a: Announcements. Create the announcements table and connect anns, post, annEdit, annDel and upload in
app/shp-backend.js, enforcing DATA_CONTRACT.md section 2 on the server. Test with real accounts in two divisions.
Run ACCEPTANCE.md C > Announcements, and A again (the manifest check must still pass). Report, then stop.
```
```
Phase 3b: Calendar. Table cal_events; methods cals, calPost, calDel; DATA_CONTRACT.md section 3; ACCEPTANCE C > Calendar.
```
```
Phase 3c: Social media library. Tables social_posts, social_layout, social_shares; methods socs, socPost, socDel,
socLay, socLaySave, socShare, socStats; DATA_CONTRACT.md section 4; ACCEPTANCE C > Social media library.
```
```
Phase 3d: Usage, insights, settings, feedback. Tables usage, usage_daily, usage_batches, user_prefs, feedback; methods
events, usageRows, insights, track, prefGet, prefSet, feedback; DATA_CONTRACT.md section 5 (match the insights shape
field by field); ACCEPTANCE C > Usage and insights, Settings sync, Feedback.
```
```
Phase 3e: Forum. Tables forum_posts, forum_comments, forum_votes, forum_reports; all fm* methods; DATA_CONTRACT.md
section 6 (scores, comment counts, one reply level, daily limits, delete rules, report settling); ACCEPTANCE C > Forum.
```

## Phase 4: final check

```
Phase 4. Run all of ACCEPTANCE.md, sections A to D, at all three sizes, signed in as a rep, a manager, an admin and the
owner. Report every line as pass or fail, with screenshots of the Dashboard at each size, and the manifest check
output. Then list anything that behaves differently from https://ethvz.github.io/SmartHomePros/ (the live original),
however small.
```

---

## Hosting notes, for Phase 0

- **Recommended: Snowpark Container Services (SPCS).**
  - A small container serves `app/` as static files, plus the `/api/shp/<op>` routes the template's `call()` expects,
    all behind Pulse's Snowflake sign-in.
  - The ingress tells the server who is signed in; Coco should confirm the exact header in Pulse's setup.
  - The API runs the SQL as that user, or as a service role that applies the rules for that user.
  - The page needs nothing else.
- **If Pulse is Streamlit in Snowflake.**
  - `st.components.v1.html()` puts a page into a sandboxed iframe as one string. The page's ~600 separate files (fonts,
    images, scripts, its own iframes) will not load that way.
  - Do not try to squeeze the page into one HTML string, and do not rebuild it in Streamlit widgets. Rebuilding is what
    broke the first port.
  - Instead, serve `app/` from an SPCS service (or another static host behind Vivint sign-in), and have the Streamlit
    page link to or embed that URL.
  - Ask before deciding.
- **Whichever way:**
  - `shp-backend.js`'s `call(op, args)` is the only place that knows the transport. Change only its body if Pulse needs
    a different URL or auth header.
  - Same origin for the page and its API avoids CORS, and keeps `localStorage` working.
