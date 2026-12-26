#!/bin/sh
# Fetches what the last run of people.yml on `main` kept: what it saw on GitHub.
#   sh programs/last-seen.sh FOLDER
# Afterwards the folder holds seen.json. Before the very first run it is empty. `lost` stands in it when there were runs and nothing of them is left.
# When GitHub does not answer, this ends badly, because no answer does not mean "there was no run".
set -eu
api="repos/${GITHUB_REPOSITORY:=pavedroads/company-org}/actions"
mkdir -p "$1"
rm -f "$1/seen.json" "$1/lost"
# The numbers of GitHub do not follow the time, so the newest one is found by its time.
runs=$(gh api "$api/artifacts?name=seen&per_page=50" --jq '[.artifacts[] | select(.expired | not) | select(.workflow_run.head_branch == "main" and .workflow_run.head_repository_id == .workflow_run.repository_id)] | sort_by(.created_at) | reverse | .[].workflow_run.id')
for run in $runs; do
  # Somebody else's run may keep a file with the same name.
  file=$(gh api "$api/runs/$run" --jq .path)
  [ "$file" = .github/workflows/people.yml ] || continue
  gh run download "$run" --repo "$GITHUB_REPOSITORY" --name seen --dir "$1"
  echo "This is what run $run saw."
  exit 0
done
runs=$(gh api "$api/workflows/people.yml/runs?branch=main&status=completed&per_page=1" --jq .total_count)
if [ "$runs" = 0 ]; then
  echo "No run has looked at GitHub yet."
else
  touch "$1/lost"
  echo "There were $runs runs, and nothing is left of what they saw."
fi
