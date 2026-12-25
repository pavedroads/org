# org

People, teams, repositories and GitHub's settings, as files.

A line in a file lets somebody in, moves them or lets them go. A team gets its board and its wiki the same way. Nobody clicks, and whatever somebody clicked anyway is put right within the hour.

**For whom:** everybody here who joins, leaves, starts a team or an app, or wants to know who may do what.

## What stands where

| File | Says |
|---|---|
| [`teams/`](teams) | who is in which team, with which role |
| [`accounts.yaml`](accounts.yaml) | the number of each real account, so nobody gets in under an old name |
| [`repositories.yaml`](repositories.yaml) | which team answers for which repository |
| [`guests.yaml`](guests.yaml) | who may look for up to 30 days |
| [`rota.yaml`](rota.yaml) | who is on call, week by week |
| [`strong-accounts.yaml`](strong-accounts.yaml) | the two accounts that open each strong door |
| [`settings/`](settings) | GitHub's settings, in GitHub's own words |

You want to change one of these? Change the line and open a pull request. Below it stands, line by line, what the merge would do on GitHub.

## Try it in five minutes

You need Node 26. Nothing here can change GitHub without a right that you do not have.

```sh
git clone https://github.com/pavedroads/org && cd org
node programs/check.ts          # are all lists and settings right?
```

Now write `leila: engineer` a second time into a team, or a guest for 45 days, and run it again. It names the line and what to do.

```sh
npm ci && npm test              # both programs against a stand-in for GitHub, in a few seconds
```

## How it works

Two programs compare GitHub with these files, after every merge and once an hour. Each has a workflow and a GitHub App of its own, and no key: GitHub gives the right to that one file on `main` only.

| Workflow | App | Looks after |
|---|---|---|
| [`people.yml`](.github/workflows/people.yml) | `org-admin` | people, teams, repositories, boards, wikis |
| [`settings.yml`](.github/workflows/settings.yml) | `org-settings` | the organisation, Actions, the guards against flaws and lost keys, the rules |

Both say what differs before they change anything. No call that deletes a repository, a board or a team is on their lists. The first one takes nobody out when three people or half of a team would go at once, and asks Security instead. Everybody can read their runs, so they name nobody who does not stand in our files.

An owner can run them by hand, and without `--write` they only look:

```sh
GH_TOKEN=… npm run people
GH_TOKEN=… npm run settings
```

There are no releases here: what stands on `main` is what holds.

## Where the rest is

[Why and what](openspec/changes/run-the-organisation/proposal.md), [how](openspec/changes/run-the-organisation/design.md), [what is done and what is not](openspec/changes/run-the-organisation/tasks.md). The text was written first, and it is what we build against.

**What to do when** somebody joins or leaves, a run is red, or a board is gone: [`docs/`](docs/README.md).

This repository belongs to Security. It is one of several that make up [Paved Roads](https://github.com/pavedroads), a small and complete example of a developer platform. Licence: [MIT](LICENSE).
