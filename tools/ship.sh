#!/bin/bash
# Ships finished, committed work to the live app (main -> GitHub Pages), one session at a time, after checking that nothing else broke.
#
#   bash tools/ship.sh --expect pitch-hub            screens this change is meant to change (name parts, comma separated; see shotcheck.py)
#   bash tools/ship.sh --expect all                  only for a change Ethan asked to apply everywhere
#   bash tools/ship.sh --expect none                 a change that should look the same everywhere (a fix behind the scenes)
#
# Steps:
#   1. Your work must be committed (nothing left over in this copy).
#   2. Takes the ship lock (shared by every session and copy of the repo); waits while another session is shipping.
#   3. Brings in what is live now (git merge origin/main). Files the build writes (Fast Recruit's index.html, offline lists, the
#      artifact manifest, sw.js versions) are rebuilt instead of conflicting; any other conflict stops here for you to sort out.
#   4. Checks the combined result: the guards (tools/guards.py) and the screenshot check (tools/shotcheck.py) against what is live.
#      A guard that fails, or a screen that changed outside --expect, stops here. The side bar check runs in the pre-push hook.
#   (Before the checks it stamps the app version, nav/ver.js: the "v<month>.<day>.<n>" at the bottom of every menu.)
#   5. Pushes to main, brings the main checkout (/Users/ethan/Documents/SmartHomePros) up to date when nobody is editing it, and
#      releases the lock. Then publish the artifact (bash tools/artifact-sync.sh build / publish / mark) and ship that manifest commit.
# `dev` never ships this way: it is the SHP Design Hub's Dev Branch, everything unreleased in one. Each change ships from its own branch.
set -u
cd "$(git rev-parse --show-toplevel)" || exit 1
EXPECT=""
while [ $# -gt 0 ]; do case "$1" in --expect) EXPECT="$2"; shift 2;; --expect=*) EXPECT="${1#*=}"; shift;; *) echo "ship: unknown option $1"; exit 2;; esac; done
PY="$HOME/.shp-sweep/bin/python"
COMMON="$(cd "$(git rev-parse --git-common-dir)" && pwd)"
LOCK="$COMMON/shp-ship.lock"
MAIN="$(git worktree list --porcelain | awk '/^worktree /{print substr($0,10); exit}')"
branch="$(git rev-parse --abbrev-ref HEAD)"
say() { printf '\nship: %s\n' "$*"; }

[ "$branch" = "dev" ] && { say "this is dev, the Design Hub's Dev Branch: everything unreleased in one. Ship one change from its own branch instead."; exit 1; }
[ -z "$EXPECT" ] && { say "say which screens this change is meant to change: --expect <names> (or --expect none / --expect all)."; exit 2; }
if [ -n "$(git status --porcelain)" ]; then say "commit your work first (git status shows changes that are not committed)."; git status --short | head -20; exit 1; fi

# ---- 2. the ship lock --------------------------------------------------------------------------------------------------------
take() { mkdir "$LOCK" 2>/dev/null && { printf '%s\n' "pid=$$" "where=$PWD" "branch=$branch" "since=$(date '+%H:%M:%S')" > "$LOCK/who"; return 0; }; return 1; }
waited=0
until take; do
  holder=$(cat "$LOCK/who" 2>/dev/null | tr '\n' ' ')
  pid=$(sed -n 's/^pid=//p' "$LOCK/who" 2>/dev/null)
  age=$(( $(date +%s) - $(stat -f %m "$LOCK" 2>/dev/null || echo 0) ))
  if { [ -n "$pid" ] && ! kill -0 "$pid" 2>/dev/null; } || [ $age -gt 2700 ]; then rm -rf "$LOCK"; continue; fi   # holder gone or stuck 45 min
  [ $waited = 0 ] && say "another session is shipping ($holder). Waiting for it..."
  waited=$((waited + 15)); [ $waited -gt 2400 ] && { say "still locked after 40 minutes ($holder). Try again later."; exit 1; }
  sleep 15
done
trap 'rm -rf "$LOCK"' EXIT

# ---- 3. bring in what is live --------------------------------------------------------------------------------------------------
GEN='^(recruit/index\.html|recruit/proto\.json|recruit/sw\.js|pitch/offline\.json|nav/ver\.js|sw\.js|\.claude/artifact-manifest\.txt)$'
rebuild() {   # regenerate what the build writes, from the merged sources ($1 = 1 when Fast Recruit's built files were involved)
  [ "$1" = 1 ] && python3 tools/build.py >/dev/null
  python3 tools/navstamp.py >/dev/null 2>&1
}
bring_in() {
  git fetch -q origin main || { say "could not reach GitHub."; exit 1; }
  git merge-base --is-ancestor origin/main HEAD && return 0
  if git merge -q --no-edit origin/main -m "Bring in live main" 2>/dev/null; then return 0; fi
  local bad; bad=$(git diff --name-only --diff-filter=U | grep -vE "$GEN")
  if [ -n "$bad" ]; then
    git merge --abort
    say "your change and what went live meanwhile changed the same lines in:"; echo "$bad" | sed 's/^/  /'
    say "merge origin/main yourself (git merge origin/main), keep both changes, test, commit, and run ship again."; exit 1
  fi
  local fr=0
  for f in $(git diff --name-only --diff-filter=U); do
    case "$f" in recruit/*) fr=1;; esac
    git checkout --theirs -- "$f"
    if [ "$f" = "sw.js" ]; then   # both sides bumped the Dashboard's cache: one more than live
      n=$(sed -n "s/.*CACHE *= *'shpc-\([0-9]*\)'.*/\1/p" sw.js | head -1); [ -n "$n" ] && sed -i '' "s/'shpc-$n'/'shpc-$((n + 1))'/" sw.js
    fi
    git add -- "$f"
  done
  git commit -q --no-edit && rebuild $fr
  [ -n "$(git status --porcelain)" ] && { git add -A && git commit -q -m "Rebuild after bringing in live main"; }
  say "brought in what went live meanwhile (generated files rebuilt)."
}
bring_in
# the app version (nav/ver.js, the small number at the bottom of every menu) is made from what ships: one more than what is live
python3 tools/navstamp.py >/dev/null 2>&1
if [ -n "$(git status --porcelain -- nav/ver.js index.html pitch/index.html pitch/offline.json)" ]; then
  git add -- nav/ver.js index.html pitch/index.html pitch/offline.json && git commit -q -m "Stamp the app version"
fi
VER="v$(python3 tools/navstamp.py --version 2>/dev/null)"
[ -z "$(git log origin/main..HEAD --oneline)" ] && { say "nothing new to ship: this copy already matches what is live."; exit 0; }

# ---- 4. check the combined result ------------------------------------------------------------------------------------------------
changed=$(git diff --name-only origin/main HEAD)
if echo "$changed" | grep -qvE '^(\.claude/|tools/|[^/]*\.md$|.*/README\.md$|\.gitignore$)'; then
  [ -x "$PY" ] || { say "$PY is missing: set it up (see tools/sweep/sweep.py) before shipping."; exit 1; }
  say "checking the guards (things that broke before)..."
  "$PY" tools/guards.py || { say "BLOCKED: a guard failed (above). Fix the change; never loosen a guard."; exit 1; }
  say "checking every screen against what is live (a few minutes)..."
  if [ "$EXPECT" = "none" ]; then "$PY" tools/shotcheck.py --base origin/main; else "$PY" tools/shotcheck.py --base origin/main --expect "$EXPECT"; fi
  [ $? = 0 ] || { say "BLOCKED: screens outside '$EXPECT' look different (above; pictures in tools/sweep/last/shotcheck/index.html). Fix them, or if they are really part of the task, tell Ethan which and why, then ship with them in --expect."; exit 1; }
else
  say "only tools / notes / settings changed: no screens to check."
fi

# ---- 5. go live ------------------------------------------------------------------------------------------------------------------
if ! SHP_SHIP=1 git push -q origin HEAD:main; then
  say "push failed (above). If GitHub moved meanwhile, run ship again."; exit 1
fi
sha=$(git rev-parse --short HEAD)
if [ "$MAIN" != "$PWD" ] && [ "$(git -C "$MAIN" rev-parse --abbrev-ref HEAD)" = "main" ] && [ -z "$(git -C "$MAIN" status --porcelain --untracked-files=no)" ]; then
  git -C "$MAIN" fetch -q origin main && git -C "$MAIN" merge -q --ff-only origin/main 2>/dev/null
fi
say "LIVE: $VER ($sha) is on main (GitHub Pages updates in a few minutes)."
echo "  Version: $VER  (tell Ethan; it shows at the bottom of every menu once a device has the update)"
echo "  Changed screens: $(python3 -c "import json;r=json.load(open('tools/sweep/last/shotcheck/result.json'));print(', '.join(r['changed']) or 'none')" 2>/dev/null || echo 'not checked')"
echo "  Next: bash tools/artifact-sync.sh build, publish what it lists, bash tools/artifact-sync.sh mark, commit the manifest and run ship again (--expect none)."
exit 0
