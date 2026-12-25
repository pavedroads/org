# Somebody joins

You need: the name of their account on GitHub, and a yes from an approver of the team and from Security.

1. **Find the number of the account.** Open `https://api.github.com/users/THEIR-NAME` in a browser and take `id`. We write down the number, because GitHub gives old names to new people. Ask them whether the picture there is theirs.
2. **Write two lines** in one pull request here:
   - in `accounts.yaml`: `their-name: 12345678`
   - in `teams/TEAM.yaml`, under `members`: `their-name: engineer`

   Is the team invented (`invented: true`)? Then its people are invented too, and a real person plays one of them. All five teams are like that today. Write it beside the invented name: `chloe-dubois: {role: engineer, playedBy: their-name}`. Without `playedBy` you only make one more invented person.

   The roles are `engineer`, `approver`, `product`, `platform` and `security`. Whoever has the role `product` writes on the board and in the wiki, not in the code.
3. **Read what stands below the pull request.** It has to be two things: the invitation, and the team.
4. **After the merge** GitHub writes to them within a minute. A minute after their yes they can work.

No answer after 7 days? Then the invitation is over, and the run of `people.yml` says so. An owner sends a new one, [by hand](the-check-has-stopped.md#an-owner-by-hand): `--invite-again THEIR-NAME`.

Somebody who is here already and joins one more team needs only the line in that team.
