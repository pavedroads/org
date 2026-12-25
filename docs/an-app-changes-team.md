# An app changes team

1. Change one line in `repositories.yaml`: `payouts: settlement` becomes `payouts: checkout`.
2. An approver of each team agrees.
3. With the merge the old team can't write any more, and a minute later the new team can. Address, history, versions and issues stay, and the open issues of the app stand on the new team's board too.

Then, by hand:

- Take the cards off the old team's board. No program touches the cards of a team.
- Look into `rota.yaml`: does the new team know what to do when the app calls at night?

**An app ends.** Write the day into the long form: `refunds: {team: checkout, retired: 2027-03-31}`. Everybody can still read it and nobody can change it. Never take the line out, because a name is given once.
