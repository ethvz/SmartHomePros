# Smart Home Pros

One installable web app (a PWA) for Vivint sales reps, managers and admins. It is live at
https://ethvz.github.io/SmartHomePros/ (GitHub Pages serves this repo as is: there is no bundler and no npm).

It holds three parts that share one sign-in and one iPad side bar:

| Part | Where | What it is |
|---|---|---|
| **Dashboard** | `index.html` (+ `connect/`) | Home page: stories, app tiles, contacts, calendar, notifications, forum, settings, admin |
| **Fast Pitch** | `pitch/` | Sales presentation: product pages, competitor comparisons, the 3D Home |
| **Fast Recruit** | `recruit/` (source in `recruit/src/`) | Recruiting presentation |

Start with **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**: how the pieces fit, where each feature lives, how data, offline
use and shipping work, and the rules that must not break. `CLAUDE.md` is the detailed reference the AI sessions work from.

## Run it locally

```sh
python3 -m http.server 8766
# open http://localhost:8766/index.html?pick   (?pick skips the "open last app" redirect)
```

Check iPad landscape 1180x820, iPad portrait 820x1180 and iPhone 390x844 (the app is used mostly on iPads).

## Change it

- **Dashboard, Fast Pitch, shared nav**: edit the files in place.
- **Fast Recruit**: edit `recruit/src/index.src.html`, never `recruit/index.html`, then run `python3 tools/build.py`.
- After changing `nav/`, run `python3 tools/railcheck.py --quick` (the git pre-push hook runs it too and blocks a push that breaks the side bar).
- Ship with `tools/ship.sh` (see ARCHITECTURE.md > Shipping).

## Beta status

This repo is the beta. It runs on its own Supabase project with placeholder data (no real Vivint or rep data). It is built
to move into Vivint's Pulse site later (Okta sign-in, roles from Vivint data); see ARCHITECTURE.md > Moving to Pulse.
