#!/bin/sh
# Fetches what the last run of people.yml on `main` kept: what it saw on GitHub, after it had done all that it wanted to do.
# Nothing there yet is no mistake. Then this is the first run, and that one only adds.
#   sh programs/last-seen.sh FOLDER
set -eu
api="repos/$GITHUB_REPOSITORY/actions"
gh api "$api/artifacts?name=seen&per_page=30" --jq '.artifacts[] | select(.expired | not) | .workflow_run | select(.head_branch == "main" and .head_repository_id == .repository_id) | .id' |
  while read -r run; do
    # Somebody else's run may keep a file with the same name.
    [ "$(gh api "$api/runs/$run" --jq '.path')" = .github/workflows/people.yml ] || continue
    gh run download "$run" --repo "$GITHUB_REPOSITORY" --name seen --dir "$1"
    echo "This is what run $run saw."
    break
  done
[ -f "$1/seen.json" ] || echo "No run has kept anything yet."
