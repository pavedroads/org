# An app changes team

1. Change one line in `repositories.yaml`: `app-api-payouts: {team: settlement, was: payouts}` becomes `app-api-payouts: {team: checkout, was: payouts}`.
2. An approver of each team agrees.
3. With the merge the old team can't write any more, and a minute later the new team can. Address, history, versions and issues stay, and the open issues of the app stand on the new team's board too.

Then, by hand:

- Take the cards off the old team's board. No program touches the cards of a team.
- Look into `rota.yaml`: does the new team know what to do when the app calls at night?

**An app ends.** On its last day write that day into the long form: `app-api-refunds: {team: checkout, was: refunds, retired: 2026-12-25}`. With the merge everybody can still read it and nobody can change it, so the check refuses a day that has not come yet. Never take the line out, because a name is given once.
