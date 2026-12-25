# A board or a repository is gone

Only an owner can delete one. The next run of `people.yml` is red and names it.

**A repository.** GitHub [keeps it for 90 days](https://docs.github.com/en/repositories/creating-and-managing-repositories/restoring-a-deleted-repository), and needs up to an hour before it offers it. An owner opens the settings of the organisation, "Deleted repositories", and presses "Restore". The rights of the team do not come back with it: the next run of `people.yml` gives them again, and `settings.yml` looks at the rules.

This does not work while somebody has a fork of it. Then the copy of last night is the way.

**A board.** GitHub keeps nothing. It comes back from last night's copy:

1. Take the number out of the description of the team on GitHub ("Board 8."). Without it the next run makes a new board from our template.
2. Fetch the copy of that night from our side, and put the cards back into their columns.

Cards of a day that has no copy are lost, but never the issues behind them: those live in the repositories.

> Step 2 has no program yet. Until then nobody but an owner can delete a board, and there are two of them.
