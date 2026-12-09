#!/bin/bash
# Keeps this checkout in step with GitHub while Claude chat also edits the repo.
# Used by the Claude Code hooks in .claude/settings.json:
#   git-sync.sh pull  - session start and every new message: bring in what Claude chat pushed
#   git-sync.sh push  - end of every Claude Code turn: commit anything left and push to main
# Pushing to main updates the live GitHub Pages site.
cd "$(dirname "$0")/.." || exit 0
mode="$1"
# the side bar guard (tools/githooks/pre-push -> tools/railcheck.py) on every checkout and worktree
[ "$(git config core.hooksPath)" = "tools/githooks" ] || git config core.hooksPath tools/githooks
branch="$(git rev-parse --abbrev-ref HEAD 2>/dev/null)"
say() { printf '{"systemMessage": "%s"}\n' "$1"; }
# The Dev branch (`dev`, worktree .claude/worktrees/dev): concept work that never auto-pushes. Each session start and each
# new message brings in what is new on GitHub's main (merged into dev, local only), so dev never falls behind; the end of a
# turn does nothing (no auto-commit, no push). Dev reaches GitHub only when Ethan asks for it to be shipped.
if [ "$branch" = "dev" ]; then
  [ "$mode" = "pull" ] || exit 0
  git fetch -q origin main 2>/tmp/shpc-sync.err || exit 0
  git merge-base --is-ancestor origin/main HEAD 2>/dev/null && exit 0   # already up to date
  if git merge -q --no-edit --autostash origin/main -m "Bring main into dev" >/tmp/shpc-sync.err 2>&1; then
    say "Dev: brought in the latest from main."
  else
    git merge --abort 2>/dev/null
    say "Dev: could not bring in main (the same lines changed on both). Ask Claude to merge main into dev."
  fi
  exit 0
fi
# Any other branch that is not main (feature branches, scratch worktrees) is left alone.
[ "$branch" = "main" ] || exit 0

pull() {
  if ! git pull --rebase --autostash -q origin main 2>/tmp/shpc-sync.err; then
    git rebase --abort 2>/dev/null
    say "Git sync: could not pull from GitHub (conflict or offline). Ask Claude to sort it out."
    return 1
  fi
}

case "$mode" in
  pull)
    pull
    ;;
  push)
    if [ -n "$(git status --porcelain)" ]; then
      git add -A
      git commit -q -m "Auto-sync from Claude Code" || exit 0
    fi
    # Nothing to send? Stop here.
    [ -z "$(git log origin/main..HEAD --oneline 2>/dev/null)" ] && exit 0
    pull || exit 0
    if git push -q origin HEAD:main 2>/tmp/shpc-sync.err; then
      say "Git sync: pushed to GitHub."
    elif grep -q "PUSH BLOCKED" /tmp/shpc-sync.err; then
      say "Git sync: NOT pushed - the side bar check failed (it moved or blinked between apps). Ask Claude to fix the bar; details: tools/railcheck.py."
    else
      say "Git sync: push to GitHub failed. Ask Claude to check."
    fi
    ;;
esac
exit 0
