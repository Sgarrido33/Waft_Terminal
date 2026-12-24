#!/usr/bin/env bash
# Commits results/ to the ci-results branch, in the folder of this run.
set -euo pipefail
name=$1
printf 'commit %s\nrun %s\n%s\n' "$GITHUB_SHA" "$GITHUB_RUN_ID" "$*" > "results/summary-$name.txt"
for log in results/*.log; do
  [ -f "$log" ] || continue
  tail -n 3000 "$log" > trimmed && mv trimmed "$log"
done
git config user.name Sgarrido33
git config user.email 103430365+Sgarrido33@users.noreply.github.com
git fetch origin ci-results && git worktree add ../ci -B ci-results origin/ci-results ||
  git worktree add --orphan -b ci-results ../ci
to="run-$GITHUB_RUN_NUMBER"
mkdir -p "../ci/$to" && cp -r results/. "../ci/$to/"
cd ../ci
git add -A
git commit -qm "chore: results of run $GITHUB_RUN_NUMBER"
# Another job of this run may have saved first.
for _ in 1 2 3 4 5; do
  git push origin ci-results && exit
  git pull --rebase origin ci-results
done
exit 1
