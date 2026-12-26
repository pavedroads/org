# A repository gets a new name

The first word in the name of a repository says whose it is. What belongs to all of us begins with `company-`: the handbook, the files that say who is who (`company-org`), and the contracts between our repositories (`company-specs`). `platform-` is the team Platform, `security-` the team Security, `product-` an app, `team-` the wiki of a team. Only `.github` has nothing in front, because GitHub asks for it by that name.

`product-api-payments` holds the app `payments`. The word in the middle is what an app was made as: `api`, `web`, `worker`, `job`, or `custom` for one that fits none of the four. It keeps that type and its own name for good. A new app gets such a repository from its first day. The check refuses a line such as `loyalty: merchants`, and shows the one to write.

So the repository of an app gets a new name only when we change what stands in front, for all of them at once. That was on 25 December 2026. One of our own can also get another word behind its front, one that says better what is in it: `platform-cli` and `platform-archetypes` did on 26 December 2026. On the same day what belongs to all of us got `company-` in front.

Nobody clicks a new name on GitHub. Somebody changes the line, and the App `org-admin` does the rest. Only the five of 26 December got their names by hand, seconds before their lines: first [two](https://github.com/pavedroads/company-org/pull/79), then [three](https://github.com/pavedroads/company-org/pull/81). The approval page of that day could not read `was` for them yet. And `company-org` can't give itself a name, because the program that gives names runs there. Never the other way round: with the line first and no `was`, a run could make an empty repository of that name.

## One line

The words in `company-specs` say what stands in front, and what stood there before. They change first, and the check here takes them from there. Then, in `repositories.yaml`:

```yaml
old-name: checkout                                       # before
product-api-payments: {team: checkout, was: old-name}    # the change that gives the new name
product-api-payments: checkout                           # the change after it
```

1. Wait until the last build on `main` of that repository has ended.
2. Change the line. Does a list in `settings/rules/where.yaml` say the old name? Write the new one there too. The check says so when you forget it.
3. One person from Security agrees. Below the pull request stands `old-name is called product-api-payments from now on`, and nothing else about this repository.
4. After the merge it takes about a minute.
5. When all our programs run with the new words, take `was` out. Nobody asks this list for an old name then: `namesOf` in `company-specs` knows every name that the repository of an app has had, because images from before carry them.

Never make a new repository with an old name. GitHub leads that name on only [as long as nobody else has it](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository).

**A repository that comes from elsewhere** has no line yet, so it has no name from before here either. The owner who brings it in calls it `product-api-reports` at once. Then comes its line, `product-api-reports: merchants`, and its team gets in. The code stays as it is.

## One of our own

The line is the same, `platform-cli: {team: platform, was: old-name}`. What is different: others call these repositories, trust them, or check what they signed, and there GitHub leads nobody on. So the order counts:

1. **`company-specs`** says the new names first. A program with the words from before takes `platform-cli` for an app, and one with the new words takes the old name for one. So the approval page, Pave and Porthos take the new words right after the line is in, the approval page first. `was` stays in the line until they have them.
2. **The shared build, still under its old name.** A new version of it knows the new names, and Security adds that version to `build-versions.yaml`. A check that still calls the version of before takes the new name for an app. It refuses to build a tool, and in any other repository it leaves out our own kinds of file. Only when the shared build itself gets a new name does no check start at all, until each one calls the new place.
3. **Whoever checks signatures** gets the new signer beside the one of before: the last check in each cluster, the approval page and Pave.
4. **The line.** The merge gives GitHub the new name within a minute. As the name from before, the check takes only the one without the word in front. If another word changes too, `olderName` in `programs/files.ts` has to know it for this one run, [as it did for `security-scanning`](https://github.com/pavedroads/company-org/pull/74).
5. **Whoever calls something in it** names the new place, such as `pavedroads/platform-workflows/.github/workflows/repository.yml@v1.3.3`. Until then no check starts there, and the run says `startup_failure`.
6. **Pave.** It asks GitHub for a pass by the name of the repository, and GitHub gives none for a name from before. So Pave reads and writes nothing there until its own next version runs. Have the pull request for that version ready before the line goes in. What waits for it goes on by itself, for a day. After 24 hours it ends as failed, and only the next change on `main` of that app brings a build again.
7. **An App that trusts a workflow in it.** An owner writes the new name into that rule, on the page of the App on GitHub, and `settings/apps.yaml` says it too. Until then the App opens nothing for this workflow.
8. **New signatures.** Each one names the repository it was made in. So whatever a repository with a new name signs is made once more: its programs, the signed copies when it is `platform-images`, and what Porthos, our scanner, says about every image when it is `security-scanning`.

## The repository that holds this list

`company-org` is one of our own, so all of that counts for it too. Two things more are special, because this very list lies in it:

- **Its own two runs.** The Apps `org-admin` and `org-settings` have no key. Each trusts one workflow file here, and GitHub compares [the name of the repository](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/creating-a-workload-federation-policy-for-a-github-app) too. No program can change that. So an owner writes the new name into both rules in the browser, as soon as GitHub has it: the settings of the organisation, GitHub Apps, the App, Credentials, "Workload federation". No rule with the old name stays. Until then `people.yml` and `settings.yml` end red with "Federated credential authentication failed", and nothing changes on GitHub: a line lets nobody in, and nobody out.
- **Whoever asks here who is who.** Pave and the approval page need a pass to this repository for everything they do, and GitHub gives none for the old name. Within an hour Pave stands still, and within two nobody can say yes. So the next version of both is ready before the new name comes, and goes live right after it, the approval page first. The sign-in reads this list without a pass. GitHub leads it on, so it goes on until its own next version.

What only Pave may read leaves here locked, and the name of this repository is in the lock (`programs/news.ts` and `programs/copy.ts`). Pave opens it with the same words, so they change there and here together.

## What goes on by itself

| | |
|---|---|
| Links to code, issues, pull requests and versions | GitHub leads them on |
| `git pull` and `git push` in a clone from before | go on too. The new name for your clone: `git remote set-url origin https://github.com/pavedroads/product-api-payments` |
| Calls to GitHub's API with the old name | GitHub leads them on, but not the one that asks for a pass of an App |
| Commits, issues, versions, rules, the rights of the team, cards on boards | stay with the repository. The next run compares rules and rights with our files |
| The app: its address, its environments, what runs | goes by the name of the app, and that stays |

## What does not

| | |
|---|---|
| Images from before | stay where they are, under the old name. The next build puts its image at `ghcr.io/pavedroads/product-api-payments` |
| The page of an old version | says the old name in its command, and that is right: the certificate of that image says it too. The pages of `platform-cli` and `platform-archetypes` v1.0.0 ask for `--owner pavedroads` instead, which is right under both names |
| What GitHub says one of our own is for | an owner changes this description by hand. A program writes it only for apps and wikis |
| A key that Porthos, our scanner, once found in one of our own | its private issue keeps the old name, and the next round would open a second one. Security writes the new name into the last lines of that issue. For an app Porthos does it itself |
| An action or a shared workflow in the repository | GitHub [does not lead on](https://docs.github.com/en/actions/reference/workflows-and-actions/reusing-workflow-configurations) whoever calls it. No app has one, but our own do: [One of our own](#one-of-our-own) |
| A site on GitHub Pages | its address has the name of the repository in it. The old one ends at once, and GitHub leads nobody on from there. No app of ours has one, but `company-handbook` does. So its new address goes into `settings/organization.yaml`, into `company-specs` and into every page that links there, on the same day |
| An app that has ended | its repository is read-only, so it keeps its name |
| Texts that name the repository | links lead on, but the words get old. Look for them in the handbook, in the wiki of the team and in the README |

## Going back

No line does that. The check refuses the old name, because images and links carry the new one by then. For an app our programs know both names, so whatever is wrong is mended under the new one. One of our own can go back only while Pave still runs with the words of before.

If the name itself has to go back all the same, the line stays as it is, and an owner gives the old name back by hand: the page of the repository, Settings, "Repository name". The app runs on. `people.yml` is red each hour until the new name is there again, because it can't know whether that repository is still ours.

## A run is red

The repository gets no name, no team and no person until somebody has looked. Only the rules go on: when both names are there, `settings.yml` looks after the one with the new name.

- **"old-name is still called so on GitHub, so the line of product-api-payments needs was: old-name".** Somebody took `was` out before GitHub had the new name. Write it back, and the next run gives the name. No program makes an empty repository in its place.
- **"old-name and product-api-payments are both on GitHub".** Somebody made a second one. Ours is the one with the commits and the issues. An owner looks at what is in the other one, and deletes it. If that one was called `product-api-payments`, the owner then gives ours this name by hand: its page, Settings, "Repository name".
- **"product-api-payments is gone from GitHub, and old-name is there again and may be another one".** Is it ours, and somebody gave it the old name back? Then an owner gives it the new one by hand, too. Is it another one? Then ours was deleted: [A board or a repository is gone](a-board-or-a-repository-is-gone.md).
- **"old-name is read-only on GitHub, so it can't be called product-api-payments".** The app has ended: write its line as it was. It has not: an owner opens the repository again, and the next run gives it the name.
- **"Neither product-api-payments nor old-name is on GitHub any more".** See [A board or a repository is gone](a-board-or-a-repository-is-gone.md).
