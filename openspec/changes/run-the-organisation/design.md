# Design

## Context

`org` belongs to Security, and Platform writes its programs. Tried on GitHub with two accounts: access follows a line within a second, and a member with Write can close a board but not delete it. GitHub took the security file on the Free plan, and gives an App without a key a token only for the named file, branch and event. Five of the six Apps are made.

## Goals / Non-Goals

- Goals: one truth in files, two programs as small as possible, and nothing that calls in.
- Non-goals: what a team file may say (`specs/team-file`), who must say yes (`guardrails/approval`), and accounts that a company manages itself.

## Decisions

**Two programs, two workflow files, two Apps.** `people.yml` runs as `org-admin`, `settings.yml` as `org-settings`, because the right to change an organisation's settings includes the right to delete it. Looked at: Otterdog, plan B, has no boards. Terraform lacks two parts of the settings.

**What each App may do** stands in `apps.yaml`. On GitHub their names begin with `pavedroads-`: short ones are taken. `pave-approval` may write issues, because it opens our alarms: from an App without that right GitHub drops the label and the person without a word (tried).

**People sign in through `sign-in`,** an App without any right. Our sign-in gets a token from GitHub for each person, and a stolen one then shows only what everybody can read. Looked at: `pave` and `porthos`, where it could change branches or write issues, and which only members of the organisation can use.

**Who sees an image is tried,** by fetching it without a sign-in, because GitHub gives no App a list. The names come from `deployments`, `images` and `clusters`.

**TypeScript on Node 26 with one package,** a YAML reader, copied into `org` with its checksum. Nothing is installed while a program holds a right. For the same reason the words of `specs` lie here as a copy to the letter, and a test compares it with the package of the commit that `package.json` names.

**Every run compares everything.** A merge, Pave's hourly call and GitHub's timer start the same comparison with `main`. Whoever has Write can send such a call (tried). So what comes along counts only from the App `pave`: go on with these names, invite again. A commit that went around `pave-approval` is left out, and ends the run as failed.

**Five plain lists** stand beside the team files. Four look like this:

```yaml
a-real-account: 12345678                                      # accounts.yaml
a-second-account: {number: 87654321, person: a-real-account}
2026-12-28: {first: yuki-tanaka, second: mateo-ruiz}          # rota.yaml, from this Monday on
an-auditor: {reason: yearly audit, until: 2027-01-20}         # guests.yaml
github: {platform: a-real-account, security: no second person}  # strong-accounts.yaml, no separate account yet
```

**The line of an app ties two names together,** `app-api-refunds: {team: checkout, was: refunds}`, and this list is the only place that does. The new name comes first in a run, and everything else is compared as if it were there already: so one change can bring a new name, a new team and a new person. Looked at: GitHub's own number of the repository in each line. It would prove that two names are one repository, but nobody can read it, and a new app has none before the merge.

The number of a board stands in the description of its GitHub team, because `org-admin` may not write files.

**`product` has a GitHub team of its own,** such as `checkout-product`, with the board and the wiki only: one GitHub team can't give its people different rights.

**The dry run reads what the last good run saw,** so it needs no right.

**Boards are copied and shared.** Linking a board to a team gives Read only (tried). We don't link it to repositories: that needs the right to write code. The check adds only what is new since its last good end, so a removed card stays away. An alarm is left out by its label, `alarm`.

**The nightly copy.** The first run after midnight copies the boards, which no other App may read, and locks the copy with a public key. Pave fetches it.

**News** leaves a run as `pave-request.json` with the word `news`, locked with that same key, because everybody can read our runs. Pave shows it behind the sign-in. What only a person can mend ends the run as failed, so the approval machine hears of it.

**What may start a workflow** is a policy. On the Free plan our App writes it into each repository: one for the whole organisation only looks switched on there.

**Rules** are set for each public repository on the Free plan, and once for all on Team. One required check is enough, because `approval` waits for our others. `main` begins without it, or it would keep the code of `pave-approval` out. `versions` goes on last, and in a tool only after Pave has brought out one version of it. Where each one stands today says `settings/rules/where.yaml`.

## Risks / Trade-offs

- [`org-admin` could make an owner, `org-settings` could delete everything] → two others read each change of the programs, and GitHub accepts only the file on `main`.
- [Apps without a key are a preview] → plan B: their keys go into a key service, and the programs run beside it.
- [An owner clicks and takes it back between two looks] → GitHub's own log, read once a month.
- [Somebody with Write fakes the list below a request] → the yes is for the lines of the file, which GitHub shows itself.
- [One account of Platform can change the org handbook alone] → it holds no commands, it links to pages that two people read.

## Not tried yet

- An App without a key, started by the timer. A merge and a call were seen on 25 December.
- An invitation by an account's number, and `sign-in` for somebody who is no member yet.
- A new name for a real repository, given by our App. What GitHub takes along stands on [our page](../../../docs/a-repository-gets-a-new-name.md), from its own pages.
- Filling a board from the nightly copy. Our App copies the template and shares the copy, but only an owner can make it public (tried).
- First files from Pave, rules and team within a minute.
- On Free GitHub took the settings for unchangeable versions and for no machine of ours. Nobody has tried yet to change a version, or to bring such a machine.
