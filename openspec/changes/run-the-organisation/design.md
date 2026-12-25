# Design

## Context

`org` belongs to Security, and Platform writes its programs. Tried on GitHub with two accounts: access follows a line within a second, a member with Write can close a board but not delete it, and the rules stop a version made by hand. GitHub took the security file on the Free plan, and gives an App without a key a token only for the named file, branch and event. The five Apps are made.

## Goals / Non-Goals

- Goals: one truth in files, two programs as small as possible, and nothing that calls in.
- Non-goals: what a team file may say (`specs/team-file`), who must say yes (`guardrails/approval`), and accounts that a company manages itself.

## Decisions

**Two programs, two workflow files, two Apps.** `people.yml` runs as `org-admin`, `settings.yml` as `org-settings`, because the right to change an organisation's settings includes the right to delete it. Looked at: Otterdog, plan B, has no boards. Terraform lacks two parts of the settings.

**What each App may do** stands in `apps.yaml`. `pave` writes code, requests, versions, issues and GitHub's view of deployments, and reads runs and proofs. `pave-approval` sets one check. The short names are taken on GitHub, so all five begin with `pavedroads-` there. Which workflow an App trusts can only be clicked.

**TypeScript on Node 26 with one package.** That is a YAML reader, copied into `org` with its checksum. Nothing is installed while a program holds a right. Looked at: ready-made kits, with many packages inside.

**Every run compares everything.** A merge, Pave's hourly call and GitHub's timer start the same comparison with the files on `main`. Whoever has Write can send such a call (tried). So what comes along counts only if the App `pave` sent it: go on with these names, invite again.

**Where numbers stand.** A plain list of its own, `org/accounts.yaml`, has the number of each real account. Pave writes it in the same pull request as the line. The number of a board stands in the description of its GitHub team, because `org-admin` may not write files. Looked at: the team file, which may hold no more words.

**The role `product` has a GitHub team of its own.** `checkout` has the apps, the board and the wiki, `checkout-product` the board and the wiki only, because one GitHub team can't give its people different rights.

**First the files, then the rules, then the people.** Each waits for the one before. Looked at: rules first, but then the first files of a repository need a yes of their own.

**The dry run reads the last known picture:** what the last good run on `main` saw. So it needs no right.

**Boards are copied and shared.** Linking a board to a team gives Read only (tried). We don't link it to repositories, because that needs the right to write code. The check adds only what is new since its last good end, so a removed card stays away.

**The nightly copy.** The first run after midnight copies the boards, because only `org-admin` may read them, and locks the copy with a public key. Pave fetches it, and copies the repositories itself.

**News** leaves a run as `pave-request.json`, locked with that same key, because everybody can read our runs. Pave shows it behind the sign-in, and an issue says only where to look. What only a person can mend ends the run as failed, so the approval machine hears of it too.

**What may start a workflow** is a policy, new since September. On the Free plan our App writes it into each repository: one for the whole organisation only looks switched on there. If that fails, `workflows/app-build` still refuses such a line.

**Rules** are set for each public repository on the Free plan, and once for all on Team. `versions` goes on last, after the first version of each tool, made by hand.

## Risks / Trade-offs

- [`org-admin` could make an owner, `org-settings` could delete everything] → two of us read each change, GitHub accepts only the file on `main`, and the approval machine looks at the runs too.
- [Apps without a key are a preview] → plan B: their keys go into a key service, and the programs run beside it, because nothing calls in.
- [An owner clicks and takes it back between two looks] → GitHub's audit log, read once a month.
- [Somebody with Write fakes the list below a request] → the yes is for the lines of the file, which GitHub shows itself.
- [The private repository has no rules on Free] → nobody but Porthos writes there.
- [GitHub allows one free account for each person] → in the demo an owner has no second one, and the list says so.
- [One account of Platform can change the org handbook alone] → it holds no commands, it links to pages that two people read.

## Not tried yet

- An App without a key after a merge, Pave's call and the timer.
- An invitation by an account's number.
- Our App copies the template, shares the copy, makes it public, and fills a board from the nightly copy.
- Files, rules and team within a minute.
- On Free: unchangeable releases for all, what may start a workflow, no machine of ours.
- An App reads all nine buttons.
