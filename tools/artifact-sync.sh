#!/bin/bash
# Keeps the claude.ai artifact "Smart Home Pros" (https://claude.ai/artifact/Te4syByxZ1wBLsGHmGYf63) in step with the repo.
# A hook cannot publish an artifact (only Claude can), so the Stop hook runs `check`: if anything that goes into the artifact
# changed since the last publish, it blocks the end of the turn and tells Claude to republish.
#   artifact-sync.sh check   - Stop hook: block with instructions when the artifact is out of date
#   artifact-sync.sh build   - build the packed copy in _artifact/ and list the files that differ from the last publish
#   artifact-sync.sh mark    - after publishing: remember what is now live
input=""; [ "$1" = "check" ] && input=$(cat)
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

fingerprint() {   # content of everything tools/art.py packs (the SHP page, its assets, both apps, the dock, the screen preview)
  { git ls-files -co --exclude-standard -- index.html dock.js manifest.webmanifest '*.png' connect pitch recruit 2>/dev/null | sort | while read -r f; do [ -f "$f" ] && echo "$f"; done | tee /dev/fd/3 | git hash-object --stdin-paths
    [ -f screens.html ] && git hash-object screens.html; } 3>/dev/null | shasum | cut -c1-40
}

case "$1" in
  check)
    [ "$(git rev-parse --abbrev-ref HEAD 2>/dev/null)" = "dev" ] && exit 0   # the artifact mirrors what is live, never the Dev branch
    [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main 2>/dev/null)" ] || exit 0   # only a copy that is exactly what is live (just shipped)
    [ -z "$(git status --porcelain --untracked-files=no)" ] || exit 0
    echo "$input" | grep -q '"stop_hook_active": *true' && exit 0   # never loop: one reminder per turn
    [ "$(fingerprint)" = "$(cat $STAMP 2>/dev/null)" ] && exit 0
    printf '{"decision":"block","reason":"The Smart Home Pros artifact is out of date with the repo. Before finishing: run `bash tools/artifact-sync.sh build`, publish the files it lists (page _artifact/index.html, root _artifact, files = the listed paths) to %s with the Artifact tool (read the artifact first), then run `bash tools/artifact-sync.sh mark`."}\n' "$URL"
    ;;
  build)
    MAINDIR="$(git worktree list --porcelain | awk '/^worktree /{print substr($0,10); exit}')"
    [ -f screens.html ] || cp "$MAINDIR/screens.html" . 2>/dev/null   # artifact-only file, not in git: take the main checkout's
    python3 tools/navstamp.py >/dev/null || exit 1   # shared nav: content version into the pages that load it
    SHPC_ART="$PWD/$OUT" python3 tools/art.py >/dev/null || exit 1
    # Resources' list for the artifact (it has no database): real text, so never in this public repo; kept in git's shared folder on Ethan's Mac
    [ -f "${STAMP%/*}/shp-artifact-resources.json" ] && mkdir -p $OUT/connect/res && cp "${STAMP%/*}/shp-artifact-resources.json" $OUT/connect/res/resources.json
    # Same for what only signed-in people get on the live app (2026-12-28): the corporate contacts list (rows, as corp_contacts holds
    # them) and the private files (Fast Recruit's pay scale pages, folder private/ as SHPPrivate reads it without a server)
    [ -f "${STAMP%/*}/shp-artifact-contacts.json" ] && mkdir -p $OUT/connect/res && cp "${STAMP%/*}/shp-artifact-contacts.json" $OUT/connect/res/contacts.json
    [ -d "${STAMP%/*}/shp-private" ] && mkdir -p $OUT/private && cp -R "${STAMP%/*}/shp-private/." $OUT/private/
    (cd $OUT && find . -type f ! -name .DS_Store | sed 's|^\./||' | sort | while read -r f; do echo "$(shasum -a 256 "$f" | cut -c1-64) $f"; done) > $OUT.manifest
    if [ -f $MAN ]; then
      echo "changed or new (publish these):"; comm -13 <(sort $MAN) <(sort $OUT.manifest) | cut -d' ' -f2-
      echo "removed (map to null):"; comm -23 <(cut -d' ' -f2- $MAN | sort) <(cut -d' ' -f2- $OUT.manifest | sort) | grep -vxE 'screens\.html|connect/res/(resources|contacts)\.json|private/.*'   # (Mac-only files: a copy without them leaves the artifact's own in place)
    else echo "no record of the last publish: compare with the live file listing"; cut -d' ' -f2- $OUT.manifest; fi
    ;;
  mark)
    [ -f $OUT.manifest ] && cp $OUT.manifest $MAN; fingerprint > $STAMP; echo "artifact marked up to date"
    ;;
esac
exit 0
