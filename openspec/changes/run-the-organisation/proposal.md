# Proposal

## Why

Who may do what decides everything else. On GitHub people, boards, rights and settings change by click, without a second person. In `company-org` they become files that two people agree on, and an hourly check keeps GitHub in step.

## What Changes

- One line in a team's file lets a person in and out, on GitHub and at our sign-in. Two short lists name guests, and who is on call.
- Every team gets a board and a wiki, and nobody can lose them.
- One list names every repository and the team that answers for it. The first word in the name of a repository says whose it is: `company-` is all of us, `platform-` and `security-` a team, `product-` an app, `team-` a wiki.
- GitHub's settings stand in one folder. A click is put back within the hour, or somebody hears of it.
- One file keeps packages, bases and pipelines current.
- The few accounts that can do anything stand on a list, with two people each.
- Platform's wiki says how to keep us going, and what ends when.
- Two small programs do the work, each as its own GitHub App without a key.

## Capabilities

### New Capabilities

- `people`: one line for all access, one invitation, a stop before too many go, guests, the rota
- `boards`: one board for each team, kept right, closed and never deleted, copied every night
- `wikis`: pages for each team, a card that Pave writes, Platform's org handbook, the calendar
- `repositories`: one owner for each, rights, rules first, names given once, a new name by one line
- `github-settings`: settings as files, compared every hour, buttons, rules, Apps, GitHub's own log
- `dependency-updates`: one file for Dependabot, the week of waiting, who lets an update in
- `strong-accounts`: the emergency accounts, two people each, compared every hour

### Modified Capabilities

None. This is the first change.

## Impact

- A right comes from a file only. Owners click only the list of buttons.
- Leans on `company-specs/team-file`, `security-guardrails/approval`, `platform-clusters/alarms`, `platform-clusters/signals`, `platform-cli/github-link`, `platform-cli/clock` and `platform-cli/sign-in`.
- Pave, `security-guardrails/approval` and the sign-in read from here who is who.
- By hand, by an owner: the buttons, the App `sign-in`, the board's template, the first pull request.
