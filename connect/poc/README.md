# Smart Home Pros: sign-in, roles and live data (proof of concept)

The SHP page already does everything below on **demo data**. Connecting the real services changes one setting in
`shp-data.js` (`config.source = 'live'` plus the Okta and API values). The screens never change, because they only
talk to `window.SHPData`.

## What is built

| Feature | Where | Demo today | Live later |
|---|---|---|---|
| Sign-in | Full-screen sign-in, gear menu (who, switch, sign out) | Pick a demo person | Okta (OIDC, Authorization Code + PKCE, already written in `shp-data.js`) |
| Roles | Rep, Manager, Regional, Admin | Built-in demo org | Okta groups or the HR table in Snowflake |
| Per-person access | Gear > Org & access > Access | Saved on this device | `PUT /people/:id/access` |
| Locked apps | App tiles turn grey with a lock | From access | Same |
| My FP+ widget | Today, WTD, MTD, YTD, last 14/30 days | Generated per rep per day | `GET /stats/:id` (Pulse / Snowflake) |
| Watch list widget | Reps you follow, with Today/WTD/MTD/YTD | Saved on this device | `GET/PUT /watchlist` |
| Team board widget | Managers and up: their org ranked | Generated | `GET /people` + stats |
| Announcements | Widget + feed; managers and up post to their team, regional to their region, admin to anyone | Saved on this device | `GET/POST /announcements` (+ push later) |
| Usage tracking | Gear > Org & access > Usage | Your own taps are real, everyone else is made up | `POST /usage`, `GET /usage` |
| Add / remove widgets | Edit home screen: − on each widget, + Add | Per person, this device | Same (could sync later) |
| Calendar subscription | Calendar > Add to my calendar | **Real now**: `connect/shp.ics` | Same feed |

## API the live mode expects

All requests carry `Authorization: Bearer <Okta access token>`. The API checks the token, works out who the person
is and what they may see, and reads Snowflake. JSON in and out.

- `GET /me` → `{ id, n, role, roleName, team, teamName, region, access: { role, apps: {pitch,recruit,pulse,book}, caps: {post,usage,perms} } }`
- `GET /stats/:id` → `{ today, wtd, mtd, ytd, lastWtd, days: [{ d: <days since 1970-01-01>, v }] (last 30) }`
- `GET /people` → people the caller can see (same shape as `/me`); `GET /people?all=1` for admins; `GET /people/:id`
- `GET /people/:id/access`, `PUT /people/:id/access` with `{ role?, apps?, caps? }` (or `null` to reset to role defaults)
- `GET /watchlist` → `[ids]`, `PUT /watchlist` with `[ids]`
- `GET /announcements` → `[{ id, from, fromName, fromRole, aud: team|region|all, audName, t (ms), urgent, title, body, read }]`
- `POST /announcements` with `{ title, body, aud, urgent }`; `POST /announcements/:id/read`
- `POST /usage` with `[{ t (ms), a }]` (a = pitch, recruit, pulse, book, home, w:<widget>, cal:<app>, …)
- `GET /usage` → `[{ p: person, week, last, top, spark: [14 numbers], activeDays }]`

Rules the API enforces (the page only hides what a person cannot use):
managers see their team, regional their region, admin everyone; only `caps.post` may post, and only to the
audiences of their level; only `caps.perms` may change access.

## Okta

Create an OIDC **Single-Page App** in Okta with the redirect URI of the site (e.g. `https://smarthomepros.com/`),
grant type Authorization Code with PKCE, and add a `groups` claim. Put the issuer and client id in
`shp-data.js` (`config.okta`). For the native iOS app later the same Okta app works with a native redirect.

## Calendar

`connect/shp.ics` is built from the SHP page's events by `python3 tools/ics.py`. Outlook, Apple and Google
re-check it every few hours. To make an Outlook calendar the source instead (leadership edits events in Outlook),
publish that calendar's ICS link and have the API (or a small sync job) copy it into the page's events.
