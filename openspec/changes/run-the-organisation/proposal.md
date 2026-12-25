# Proposal

## Why

Who may do what decides everything else. On GitHub people, boards, rights and settings change by click, without a second person. In `org` they become files that two people agree on, and an hourly check keeps GitHub in step.

## What Changes

- One line in a team's file lets a person in, moves them or lets them go, on GitHub and at our sign-in.
- Every team gets a board and a wiki at once, and nobody can lose them.
- One list names every repository and the team that answers for it.
- All settings of GitHub stand in one folder. A click is put back within the hour, or somebody hears of it.
- One file keeps packages, base images and pipelines current everywhere.
- The few accounts that can do anything stand on their own list, with two people each.
- Platform's wiki says how to keep us going, and what ends when.
- Two small programs do the work, each as its own GitHub App without a stored key.

## Capabilities

### New Capabilities

- `people`: one line opens and closes all access, one invitation, a stop when too many would go
- `boards`: one board for each team, kept right, closed and never deleted, copied every night
- `wikis`: pages for each team, a card that Pave writes, Platform's org handbook, the calendar
- `repositories`: one owner for each repository, rights, rules first, names given once
- `github-settings`: settings as files, read back, compared every hour, buttons, rules, Apps
- `dependency-updates`: one file for Dependabot, the week of waiting, who lets an update in
- `strong-accounts`: the emergency accounts, two people each, compared every hour

### Modified Capabilities

None. This is the first change.

## Impact

- A right comes from a file only. Owners click nothing but the list of buttons.
- Leans on `specs/team-file`, `guardrails/approval`, `clusters/alarms`, `pave/github-link`, `pave/clock` and `pave/sign-in`.
- Pave, `guardrails/approval` and the sign-in read from here who is who.
- By hand, once, by an owner: the buttons, the board's template, the first pull request.
