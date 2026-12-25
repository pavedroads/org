# A board or a repository is gone

Only an owner can delete one, or give a repository another name. The next run of `people.yml` is red and names it, and so is every run after it until it is back. No program makes an empty one in its place: that would hide the loss, and old links would lead into it.

**A repository has another name now.** Then our run names two: one that was on GitHub and is not there any more, and one without a line. An owner gives it the name of its line back: its page, Settings, "Repository name". If the other name was meant, a line does it, and no click: [A repository gets a new name](a-repository-gets-a-new-name.md).

**A repository was deleted.** GitHub [keeps it for 90 days](https://docs.github.com/en/repositories/creating-and-managing-repositories/restoring-a-deleted-repository), and needs up to an hour before it offers it. An owner opens the settings of the organisation, "Deleted repositories", and presses "Restore". The rights of the team do not come back with it: the next run of `people.yml` gives them again, and `settings.yml` looks at the rules.

This does not work while somebody has a fork of it. Then the copy of last night is the way.

**It was meant.** Then say so in its line, with the day: `app-api-refunds: {team: checkout, was: refunds, retired: 2026-12-25}`. The runs are green again, and nobody ever gets the name a second time.

**A board.** GitHub keeps nothing. It comes back from last night's copy:

1. Take the number out of the description of the team on GitHub ("Board 8."). Without it the next run makes a new board from our template.
2. Fetch the copy of that night from our side, and put the cards back into their columns.

Cards of a day that has no copy are lost, but never the issues behind them: those live in the repositories.

> Step 2 has no program yet. Until then nobody but an owner can delete a board, and there are two of them.
