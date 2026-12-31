#!/bin/bash
# Keeps the claude.ai artifact "SHP Design Hub" (the app plus the hub around it, tools/hub.py; https://claude.ai/artifact/Te4syByxZ1wBLsGHmGYf63) in step with the repo.
# A hook cannot publish an artifact (only Claude can), so the Stop hook runs `check`: if anything that goes into the artifact
# changed since the last publish, it blocks the end of the turn and tells Claude to republish.
#   artifact-sync.sh check   - Stop hook: block with instructions when the artifact is out of date
#   artifact-sync.sh build   - build the packed copy in _artifact/ and list the files that differ from the last publish
#   artifact-sync.sh mark    - after publishing: remember what is now live
input=""; [ "$1" = "check" ] && input=$(cat)
[ "$1" = "build" ] && export PYTHONPATH="$(cd "$(dirname "$0")" && pwd)/quiet${PYTHONPATH:+:$PYTHONPATH}"   # the pictures are taken without sound
cwd=$(printf '%s' "$input" | python3 -c 'import json,sys
try: print(json.load(sys.stdin).get("cwd",""))
except Exception: pass' 2>/dev/null)
top=$(git -C "${cwd:-$(dirname "$0")/..}" rev-parse --show-toplevel 2>/dev/null) || top="$(dirname "$0")/.."
cd "$top" || exit 0
# The artifact is the SHP Design Hub now, and only a copy that has the hub's builder (tools/hub.py) may build or mark it: an older copy would overwrite the hub
if [ ! -f tools/hub.py ]; then
  [ "$1" = "check" ] || echo "Nothing to publish: the artifact is the SHP Design Hub and its own thread updates it. Skip the artifact steps (no publish, no manifest commit)."
  exit 0
fi
# what is live in the artifact is one fact for every copy of the repo (each session's worktree): kept in git's shared folder
STAMP="$(cd "$(git rev-parse --git-common-dir)" && pwd)/shp-artifact-stamp"
[ -f "$STAMP" ] || cp "$(git worktree list --porcelain | awk '/^worktree /{print substr($0,10); exit}')/.claude/artifact-stamp" "$STAMP" 2>/dev/null
OUT=_artifact; MAN=.claude/artifact-manifest.txt
URL=https://claude.ai/artifact/Te4syByxZ1wBLsGHmGYf63

fingerprint() {   # content of everything tools/hub.py packs (the SHP page, its assets, both apps, the dock, the hub)
  { git ls-files -co --exclude-standard -- index.html dock.js manifest.webmanifest '*.png' connect pitch recruit tools/hub tools/hub.py tools/art.py tools/pack.py tools/pack_loader.js 2>/dev/null | sort | while read -r f; do [ -f "$f" ] && echo "$f"; done | tee /dev/fd/3 | git hash-object --stdin-paths; } 3>/dev/null | shasum | cut -c1-40
}

case "$1" in
  check)
    [ "$(git rev-parse --abbrev-ref HEAD 2>/dev/null)" = "dev" ] && exit 0   # the artifact mirrors what is live, never the Dev branch
    [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main 2>/dev/null)" ] || exit 0   # only a copy that is exactly what is live (just shipped)
    [ -z "$(git status --porcelain --untracked-files=no)" ] || exit 0
    echo "$input" | grep -q '"stop_hook_active": *true' && exit 0   # never loop: one reminder per turn
    [ "$(fingerprint)" = "$(cat $STAMP 2>/dev/null)" ] && exit 0
    printf '{"decision":"block","reason":"The SHP Design Hub artifact is out of date with the repo. Before finishing: run `bash tools/artifact-sync.sh build`, publish the files it lists from _artifact/ to %s with publish_files (get_artifact first; at most 64 MiB a call, and put each removed path in the same call as its replacements), then run `bash tools/artifact-sync.sh mark`."}\n' "$URL"
    ;;
  build)
    python3 tools/navstamp.py >/dev/null || exit 1   # shared nav: content version into the pages that load it
    git fetch -q origin main || exit 1
    python3 tools/hub.py || exit 1   # the hub, with the app as it is live, not released and as last handed over (it adds the Mac-only files itself)
    (cd $OUT && find . -type f ! -name .DS_Store | sed 's|^\./||' | sort | while read -r f; do echo "$(shasum -a 256 "$f" | cut -c1-64) $f"; done) > $OUT.manifest
    if [ -f $MAN ]; then
      echo "changed or new (publish these):"; comm -13 <(sort $MAN) <(sort $OUT.manifest) | cut -d' ' -f2-
      echo "removed (map to null):"; comm -23 <(cut -d' ' -f2- $MAN | sort) <(cut -d' ' -f2- $OUT.manifest | sort) | grep -vxE 'hub/private\.json|app/connect/res/(resources|contacts)\.json|app/private/.*'   # (Mac-only files: a copy without them leaves the artifact's own in place)
    else echo "no record of the last publish: compare with the live file listing"; cut -d' ' -f2- $OUT.manifest; fi
    ;;
  mark)
    python3 tools/devbranch.py push || exit 1   # dev on GitHub = the Dev Branch just put in the artifact (it checks for anything private first)
    [ -f $OUT.manifest ] && cp $OUT.manifest $MAN; fingerprint > $STAMP; echo "artifact marked up to date"
    ;;
esac
exit 0
