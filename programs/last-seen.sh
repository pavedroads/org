#!/bin/sh
# Fetches what the last good run of a workflow on `main` kept. Nothing there yet is no mistake: then this is the first run.
#   sh programs/last-seen.sh WORKFLOW-FILE NAME FOLDER
set -eu
run=$(gh run list --repo "$GITHUB_REPOSITORY" --workflow "$1" --branch main --status success --limit 1 --json databaseId --jq '.[0].databaseId // empty')
if [ -n "$run" ] && gh run download "$run" --repo "$GITHUB_REPOSITORY" --name "$2" --dir "$3"; then
  echo "The last good run was $run."
else
  echo "No good run yet, or it kept nothing."
fi
