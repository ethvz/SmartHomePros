#!/bin/bash
# Claude Code hooks (.claude/settings.json). Several sessions work on this repo at once, so each works in its own copy (a git
# worktree on its own branch) and finished work goes live only through tools/ship.sh (one session at a time, checked first).
#   git-sync.sh start - session start: bring the copy up to date; a session in the shared main checkout is told to move to its own
#   git-sync.sh pull  - every new message: keep the main checkout / Dev up to date with GitHub
#   git-sync.sh stop  - end of every turn: work left uncommitted or not shipped -> remind once to ship it with tools/ship.sh
# Nothing here pushes. Pushing to main updates the live GitHub Pages site and only tools/ship.sh does it.
mode="$1"; [ "$mode" = "push" ] && mode=stop   # (sessions started before 2026-12-10 still call it "push")
input=$(cat 2>/dev/null)
cwd=$(printf '%s' "$input" | python3 -c 'import json,sys
try: print(json.load(sys.stdin).get("cwd",""))
except Exception: pass' 2>/dev/null)
top=$(git -C "${cwd:-$PWD}" rev-parse --show-toplevel 2>/dev/null) || top="$(cd "$(dirname "$0")/.." && pwd)"
cd "$top" || exit 0
# the side bar guard (tools/githooks/pre-push -> tools/railcheck.py) on every checkout and worktree
[ "$(git config core.hooksPath)" = "tools/githooks" ] || git config core.hooksPath tools/githooks
branch="$(git rev-parse --abbrev-ref HEAD 2>/dev/null)"
MAIN="$(git worktree list --porcelain | awk '/^worktree /{print substr($0,10); exit}')"
say() { python3 -c 'import json,sys; print(json.dumps({"systemMessage": sys.argv[1]}))' "$1"; }
context() { python3 -c 'import json,sys; print(json.dumps({"hookSpecificOutput": {"hookEventName": "SessionStart", "additionalContext": sys.argv[1]}}))' "$1"; }
block() { printf '%s' "$input" | grep -q '"stop_hook_active": *true' && exit 0   # one reminder per turn, never a loop
  python3 -c 'import json,sys; print(json.dumps({"decision": "block", "reason": sys.argv[1]}))' "$1"; exit 0; }

# The Dev branch (`dev`, worktree .claude/worktrees/dev): concept work that never ships on its own. Each session start and each
# new message brings in what is new on GitHub's main (merged into dev, local only); the end of a turn does nothing.
if [ "$branch" = "dev" ]; then
  [ "$mode" = "stop" ] && exit 0
  git fetch -q origin main 2>/tmp/shpc-sync.err || exit 0
  git merge-base --is-ancestor origin/main HEAD 2>/dev/null && exit 0
  if git merge -q --no-edit --autostash origin/main -m "Bring main into dev" >/tmp/shpc-sync.err 2>&1; then say "Dev: brought in the latest from main."
  else git merge --abort 2>/dev/null; say "Dev: could not bring in main (the same lines changed on both). Ask Claude to merge main into dev."; fi
  exit 0
fi

if [ "$top" = "$MAIN" ] && [ "$branch" = "main" ]; then
  case "$mode" in
    start|pull)
      if ! git pull --rebase --autostash -q origin main 2>/tmp/shpc-sync.err; then
        git rebase --abort 2>/dev/null; say "Git sync: could not bring in GitHub's main (conflict or offline). Ask Claude to sort it out."
      fi
      [ "$mode" = "start" ] && context "This session started in the SHARED main checkout ($MAIN), which other sessions also use. Before you change any file in this repo, call EnterWorktree (name: a few words for the task) so you work in your own copy on your own branch, and ship finished work with tools/ship.sh (see CLAUDE.md, Working in several sessions). Answering questions and reading need no worktree."
      ;;
    stop)
      dirty=$(git status --porcelain --untracked-files=normal | grep -v '^?? _' | head -5)
      ahead=$(git log origin/main..HEAD --oneline 2>/dev/null | head -5)
      [ -z "$dirty$ahead" ] && exit 0
      block "There is work in the shared main checkout that is not live yet (uncommitted changes or unpushed commits). If it is yours and finished: commit it and run \`bash tools/ship.sh --expect <screens you meant to change>\` (CLAUDE.md, Working in several sessions). If you are waiting on Ethan mid-task, leave it and say so. If it is not yours, another session is working here: leave it alone."
      ;;
  esac
  exit 0
fi

# A session's own copy (any other branch): finished work ships with tools/ship.sh. Idea branches waiting for Ethan (feedback/*)
# and other branches he keeps apart (redesign) stay unshipped.
case "$branch" in feedback/*|redesign|HEAD) exit 0;; esac
[ "$mode" = "stop" ] || exit 0
dirty=$(git status --porcelain --untracked-files=normal | grep -v '^?? _' | head -5)
git fetch -q origin main 2>/dev/null
ahead=$(git log origin/main..HEAD --oneline --no-merges 2>/dev/null | head -5)
[ -z "$dirty$ahead" ] && exit 0
block "This copy ($branch) has work that is not live yet. If it is finished: commit it and run \`bash tools/ship.sh --expect <screens you meant to change>\`, then sync the artifact as it says. Ethan wants every finished change live. If you are waiting on Ethan mid-task, leave it and say so."
