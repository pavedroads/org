# Somebody leaves

Their right to write ends within a minute of the merge, before anybody new gets in.

**They move to another team.** Take their line out of one team file and write it into the other, in one pull request. An approver of each team agrees.

**They are away.** Leave the line and write the first day back: `leila-haddad: {role: engineer, away: 2027-01-04}`. Their access ends now and is back on that day. Nobody has to think of it.

**They leave for good.** One pull request takes out three things:

1. their line in the team file
2. their line in `accounts.yaml`
3. their name in `rota.yaml`, if they are on call. Write somebody else there

Then an owner takes them out of the organisation by hand: on GitHub, People, their name, "Remove from organization". Until that is done every run of `people.yml` is red and says "The last step is left for 1 account that has no line here any more". Everybody can read our runs, so it does not say who. An owner sees the name with `GH_TOKEN=$(gh auth token) npm run people`. (The program could do this step too. `--keep-members` in `package.json` holds it back until an owner says yes.)

Are or were they on call? Then take their key out of `platform-clusters/programs/by-hand.yaml` too, the part `keys`. It opens the emergency door, and no program takes it away.

Do they have one of the two strong accounts of a door? Then `strong-accounts.yaml` needs another name first, and the check says so.

Before the merge, look at their open cards on the board of the team and give them to somebody.

Three people at once, or half of a team? Then the check stops and asks. That is on purpose: [The check has stopped](the-check-has-stopped.md).
