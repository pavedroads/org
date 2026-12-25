#!/bin/sh
# Fetches what the last run of people.yml on `main` kept: what it saw on GitHub, after it had done all that it wanted to do.
# Nothing there yet is no mistake. Then this is the first run, and that one only adds.
#   sh programs/last-seen.sh FOLDER
set -eu
api="repos/$GITHUB_REPOSITORY/actions"
# The numbers of GitHub do not follow the time, so the newest one is found by its time.
gh api "$api/artifacts?name=seen&per_page=50" --jq '[.artifacts[] | select(.expired | not) | select(.workflow_run.head_branch == "main" and .workflow_run.head_repository_id == .workflow_run.repository_id)] | sort_by(.created_at) | reverse | .[].workflow_run.id' |
  while read -r run; do
    # Somebody else's run may keep a file with the same name.
    [ "$(gh api "$api/runs/$run" --jq '.path')" = .github/workflows/people.yml ] || continue
    gh run download "$run" --repo "$GITHUB_REPOSITORY" --name seen --dir "$1"
    echo "This is what run $run saw."
    break
  done
[ -f "$1/seen.json" ] || echo "No run has kept anything yet."
