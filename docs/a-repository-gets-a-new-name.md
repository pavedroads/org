# A repository gets a new name

The repository of an app is called `app-<type>-<app>`. In `app-api-payments` lives the app `payments`, which was made as an `api`. The types are `api`, `web`, `worker`, `job`, and `custom` for an app that fits none of the four. A new app gets such a repository from its first day.

The app keeps its name, and it keeps the type it was made as. So a repository gets a new name once: from the form of before to this one. Nobody clicks it on GitHub. Somebody changes one line, and the App `org-admin` does the rest.

All six apps of ours have theirs since 25 December 2026. So the check refuses a line with the name of an app alone, such as `loyalty: merchants`, and shows the one to write.

## One line

In `repositories.yaml`:

```yaml
payments: checkout                                    # before
app-api-payments: {team: checkout, was: payments}     # after
```

1. Look into `.github/workflows` of the app: it has to call `app.yml` in v1.1.0 or a newer one, and that build has ended. An older one looks for its image by the name of the repository, so it can end red for good when the name changes in the middle.
2. Change the line. Does a list in `settings/rules/where.yaml` say `payments`? Write the new name there too. The check says so when you forget it.
3. One person from Security agrees. Below the pull request stands `payments is called app-api-payments from now on`, and nothing else about this repository.
4. After the merge it takes about a minute.

`was` stays in the line for good. GitHub leads the old name on only [as long as nobody else has it](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository), so no other line can take it. And images from before carry it.

**A repository that comes from elsewhere** has no line yet, so it has no name from before here either. The owner who brings it in calls it `app-api-reports` at once. Then comes its line, `app-api-reports: merchants`, and its team gets in. The code stays as it is.

## What goes on by itself

| | |
|---|---|
| Links to code, issues, pull requests and versions | GitHub leads them on |
| `git pull` and `git push` in a clone from before | go on too. The new name for your clone: `git remote set-url origin https://github.com/pavedroads/app-api-payments` |
| Calls to GitHub's API with the old name | GitHub leads them on |
| Commits, issues, versions, rules, the rights of the team, cards on boards | stay with the repository. The next run compares rules and rights with our files |
| The app: its address, its environments, what runs | goes by the name of the app, and that stays |

## What does not

| | |
|---|---|
| Images from before | stay where they are, at `ghcr.io/pavedroads/payments`. The next build puts its image at `ghcr.io/pavedroads/app-api-payments` |
| The page of an old version | says the old name in its command, and that is right: the certificate of that image says it too |
| An action or a shared workflow in the repository | GitHub [does not lead on](https://docs.github.com/en/actions/reference/workflows-and-actions/reusing-workflow-configurations) whoever calls it. So our own tools keep their names, and the check refuses `was` there |
| A site on GitHub Pages | its address has the name of the repository in it, and the old one ends. No app of ours has one |
| An app that has ended | its repository is read-only, so it keeps its name |
| Texts that name the repository | links lead on, but the words get old. Look for them in the handbook, in the wiki of the team and in the README |

## Going back

No line does that. The check refuses each change that takes the new name away, because images and links carry it by then. Every program of ours knows both names, so whatever is wrong is mended under the new one.

If the name itself has to go back all the same, the line stays as it is, and an owner gives the old name back by hand: the page of the repository, Settings, "Repository name". The app runs on. `people.yml` is red each hour until the new name is there again, because it can't know whether that repository is still ours.

## A run is red

The repository gets no name, no team and no person until somebody has looked. Only the rules go on: when both names are there, `settings.yml` looks after the one with the new name.

- **"payments and app-api-payments are both on GitHub".** Somebody made a second one. Ours is the one with the commits and the issues. An owner looks at what is in the other one, and deletes it. If that one was called `app-api-payments`, the owner then gives ours this name by hand: its page, Settings, "Repository name".
- **"app-api-payments is gone from GitHub, and payments is there again and may be another one".** Is it ours, and somebody gave it the old name back? Then an owner gives it the new one by hand, too. Is it another one? Then ours was deleted: [A board or a repository is gone](a-board-or-a-repository-is-gone.md).
- **"payments is read-only on GitHub, so it can't be called app-api-payments".** The app has ended: write its line as it was. It has not: an owner opens the repository again, and the next run gives it the name.
- **"Neither app-api-payments nor payments is on GitHub any more".** See [A board or a repository is gone](a-board-or-a-repository-is-gone.md).
