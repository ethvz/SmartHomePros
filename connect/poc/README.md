# Smart Home Pros: accounts, admin and live widgets

Everything on the SHP page goes through `window.SHPData` (`shp-data.js`). The screens are in `shp-poc.js` / `shp-poc.css`.

## Accounts

- No passwords (Ethan, Dec 17 2026). Everyone signs in with their Vivint email and a 6-digit code sent to that inbox.
  **Create an account** asks for first and last name, email, phone, badge ID and sales division (Evolution, Puma, Coalition,
  Triumph), then the code. Without the server (this device only) the email alone opens the account.
- Ethan's email is the **founding owner** (recognised by a SHA-256 fingerprint of the email in `shp-data.js` and
  `supabase.sql`; the repo is public, so the email itself is not in the code). Every other new account is a **Rep**.
- Tap your name at the top of the gear menu for **Account settings**: profile photo (cropped square, about 30 KB, saved on
  the profile), name, phone, badge ID. The sign-in email is shown but not changed there.
- Managers, admins and owners see **Admin** in the gear menu: everyone (managers: their division), who is active and how
  they use the apps. Only owners change roles, apps and access, including making other owners.
  Nobody changes their own access, and the founding owner can't be demoted or removed.
  Each person shows their photo and when they were last on ("Today 3:42 PM"); sort by last active, most used, newest or
  oldest account, name or role (remembered in `shpc_asort`).
- **Admin > Insights** shows how the three apps are used (Today / 7 / 30 / 90 days): active people, total time, time per
  person, sessions and average session, active people per day, time by app, top sections per app (views, time, average
  stay), most added to Custom flow, Dashboard features, hour of day, devices, who hasn't used the apps this week and app
  errors (admins and owners). People rows show each person's time this week; open one for today / this week / all time
  and time per app. **Export** downloads a CSV. The numbers come from `SHPTrack` (`nav/shpnav.js`): active time counts
  only while the screen is on and touched in the last 3 minutes (or a video plays with sound). They are stored per
  person and day in `usage_daily` through `shp_track` / `shp_insights` in `supabase.sql`: **run supabase.sql again
  once** to add them (until then the apps keep the numbers on each device and send them later, for up to two weeks).
- After someone signs in for the first time on a device (and it isn't already the Home Screen app) a sheet explains
  how to add it to the Home Screen and why (full screen, works offline, one tap). Once per device (`shpc_a2hs`);
  the gear menu keeps an Add to Home Screen item until it's installed. On Chrome/Android it uses the browser's Install prompt.
- Signed out, only the public smarthomepros.com page (`connect/site/`) shows. Fast Pitch, Fast Recruit and the 3D Home
  send signed-out and removed people back to it before anything shows (an inline `shpgate` script in each page's head),
  and `nav/shpnav.js` also sends people whose app is turned off. `shp-data.js` keeps `shp_gate` current.

## Where accounts live

The server is connected (Supabase project `clnfoxrdymusstlmiepi`), so accounts work on every device.

| | Until the server is set | With the server (Supabase) |
|---|---|---|
| Accounts | Saved in this browser only | Real accounts, any device |
| Admin page | Accounts made on this device | Everyone |
| Announcements, usage | This device | Everyone, by division |

### Connect the server (one time, about 10 minutes, free)

1. Create a free project at supabase.com (pick a strong database password; you will not need it here).
2. In the project: **SQL Editor > New query**, paste all of `connect/poc/supabase.sql`, press **Run**.
3. **Authentication > Sign In / Providers > Email**: keep Email on, **Confirm email** on, **Email OTP length 6** (the app
   sends the code off at six digits). **Authentication > Emails**: custom SMTP (the built-in mailer cannot reach reps; the beta
   sends from a Gmail account made for the app, about 500 emails a day), and the **Confirm sign up** and **Magic link**
   templates show `{{ .Token }}` (the code) with no link. **Rate Limits**: raise emails per hour above the default 30.
4. **Authentication > URL Configuration**: Site URL `https://ethvz.github.io/SmartHomePros/` (or the smarthomepros.com
   address later), and add the same under Redirect URLs.
5. **Project Settings > API**: copy the **Project URL** and the **anon / publishable** key into `config.supabase` at
   the top of `shp-data.js`. (Never put the `service_role` / secret key in the page.)
6. Sign up with the owner email: that account becomes the founding owner.

Accounts made in preview mode stay on the device that made them; they do not move to the server.

## Roles

| Role | Sees | Can |
|---|---|---|
| Rep | Own FP+, watch list, announcements for their division and everyone | |
| Manager | + their division's team board, Admin page for their division | Post to their division |
| Admin | + everyone's team board, Admin page for everyone | Post to any division or everyone |
| Owner | + Admin page for everyone | Set anyone's role (Rep to Owner), turn apps on or off per person, remove or give back access |

The database enforces these rules too (row level security in `supabase.sql`), not just the screens.

## Sample numbers

The FP+ widgets (My FP+, watch list, team board) left the live app Dec 28 2026; they are only in the Design Hub's Not published
version. `stats()` still makes sample numbers per person per day until Pulse / Snowflake is connected. Swap `stats()` in `shp-data.js` for the real source then.

## Calendar

`connect/shp.ics` is built from the SHP page's events by `python3 tools/ics.py`. Calendar > Add to my calendar.
