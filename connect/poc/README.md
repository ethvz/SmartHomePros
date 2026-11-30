# Smart Home Pros: accounts, admin and live widgets

Everything on the SHP page goes through `window.SHPData` (`shp-data.js`). The screens are in `shp-poc.js` / `shp-poc.css`.

## Accounts

- Everyone signs in with email and password. **Create an account** asks for full name, email, phone, sales division
  (Evolution, Puma, Coalition, Triumph) and a password (8+ characters). Forgot password sends a reset link (server only).
- The **first account ever created is the owner**. Only the owner sees **Admin** in the gear menu.
- Fast Pitch and Fast Recruit send signed-out people, removed people and people whose app is turned off back to the SHP
  page (`nav/shpnav.js` reads `shp_gate`, which `shp-data.js` keeps current).

## Where accounts live

| | Until the server is set | With the server (Supabase) |
|---|---|---|
| Accounts | Saved in this browser only (passwords hashed with PBKDF2) | Real accounts, any device |
| Admin page | Accounts made on this device | Everyone |
| Announcements, usage | This device | Everyone, by division |

### Connect the server (one time, about 10 minutes, free)

1. Create a free project at supabase.com (pick a strong database password; you will not need it here).
2. In the project: **SQL Editor > New query**, paste all of `connect/poc/supabase.sql`, press **Run**.
3. **Authentication > Sign In / Providers > Email**: keep Email on. For a sales team, turning **Confirm email** off
   lets people in right away (with it on, they must tap a link first; Supabase's built-in mailer only sends a few
   emails an hour, so add your own SMTP under Authentication > Emails if you keep it on).
4. **Authentication > URL Configuration**: Site URL `https://ethvz.github.io/SmartHomePros/` (or the smarthomepros.com
   address later), and add the same under Redirect URLs.
5. **Project Settings > API**: copy the **Project URL** and the **anon / publishable** key into `config.supabase` at
   the top of `shp-data.js`. (Never put the `service_role` / secret key in the page.)
6. Sign up first yourself: the first account becomes the owner.

Accounts made in preview mode stay on the device that made them; they do not move to the server.

## Roles

| Role | Sees | Can |
|---|---|---|
| Rep | Own FP+, watch list, announcements for their division and everyone | |
| Manager | + their division's team board and usage | Post to their division |
| Admin | + everyone's team board and usage | Post to any division or everyone |
| Owner | + Admin page | Promote to manager or admin, turn apps on or off per person, remove or give back access |

The database enforces these rules too (row level security in `supabase.sql`), not just the screens.

## Sample numbers

FP+ (My FP+, watch list, team board) are sample numbers made up per person per day until Pulse / Snowflake is
connected. Swap `stats()` in `shp-data.js` for the real source then.

## Calendar

`connect/shp.ics` is built from the SHP page's events by `python3 tools/ics.py`. Calendar > Add to my calendar.
