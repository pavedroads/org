# The check has stopped

`people.yml` is red. Open the run and read the last lines. This is not an accident: it found something that only a person can decide, and until then nobody lost anything.

**"Nobody was taken out: 3 people would lose their access at once"**, or half of a team. Everybody can read our runs, so this one does not say who. An owner sees the names with `GH_TOKEN=$(gh auth token) npm run people`, and Security decides.

- It was a mistake: put the lines back. The next run is green.
- It was meant: an owner says go on, [by hand](#an-owner-by-hand): `--go-on THEIR-NAME,THE-NEXT-ONE`. Exactly those people go, and nobody else.

**"A repository has no line in repositories.yaml"**. Somebody made it with a click. Whose is it? Write its line, or let an owner delete it. No team gets in before that.

**"An owner of the organisation has no line in strong-accounts.yaml"**. Ask the two owners at once, by telephone. If neither knows about it, one of them takes the right away, and Security looks at GitHub's own log.

**"The board of … is gone"**, or "app-api-refunds was on GitHub, and is not there any more": [A board or a repository is gone](a-board-or-a-repository-is-gone.md).

**"Nothing changes until somebody has looked"**. Two repositories have the names of one app, or a new name could not be given: [A repository gets a new name](a-repository-gets-a-new-name.md#a-run-is-red).

**"The last step is left for 1 account that has no line here any more"**: [Somebody leaves](somebody-leaves.md), its end. The rights of this account in our teams have ended already.

**"Nothing is left of what the last run saw"**. Each run keeps a picture of GitHub for the next one, in its artifact `seen`. Somebody deleted it, or none has worked for 14 days. This run took nothing from anybody and kept a new picture, so the next one goes on as always. Look into our repositories for issues that were opened since the run before, and put them on the boards by hand.

**"The first files are not there yet"**. Pave did not put them in. The next run looks again. Still red after an hour? Look at Pave.

**"NOT done"** with an answer of GitHub behind it. The next run tries it again. The same line three times in a row is ours to mend: open an issue here.

## An owner by hand

Pave will ask Security for this one day. Until then an owner does it on their own computer, in a clone of this repository with the newest `main`:

```sh
gh auth refresh --scopes admin:org,project      # the right to change people and boards. A browser opens
export GH_TOKEN=$(gh auth token)
sh programs/last-seen.sh last                   # what the last run saw
npm run people -- --before last/seen.json --go-on leila-haddad                 # says what it would do
npm run people -- --before last/seen.json --go-on leila-haddad --write         # does it
gh auth refresh --remove-scopes admin:org,project
```

`--go-on` lets the named people go. `--invite-again` sends the named people a new invitation. Names are the ones in our files, with commas between them.
