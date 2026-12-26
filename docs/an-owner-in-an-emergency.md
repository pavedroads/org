# Something has to go in, and nobody can say yes

GitHub merges in our apps and in `platform-deployments` only what our own page let in, and nobody gets around that, owners neither. So what if that page is gone, or its people are?

## First: does it have to?

What runs goes on without Pave, without GitHub and without that page. Only changes wait.

- **An app does worse than before.** One person on call takes it back to a healthy version, or stops it, with the emergency key: [Go back by hand](https://pavedroads.github.io/company-handbook/do/go-back-by-hand/). It needs no pull request, no merge and nothing on this page. The key asks for a touch each time, can do nothing else, and each use calls Security.
- **The page does not answer.** Start it again first. What it let in before still counts, because GitHub keeps the check.

## The one thing an owner can do on GitHub

It is for one case: the approval machine is broken, and what mends it can't get its yes. It is a right that comes with being an owner, not a way that we built.

1. Tell the other owner, by voice. While there is only one, write down why, in an issue without details.
2. Repository, Settings, Rules, Rulesets, `main`: set it to "Disabled". Only in this one repository, and only this rule. Never `tags` or `versions`: what is out never changes, and a version by hand has no proofs.
3. Merge the one pull request that mends it. Its other checks have to be green.
4. Set the rule to "Active" again at once.
5. As soon as the page answers, open the commit there and let somebody else read it: `/requests/REPOSITORY/COMMIT`. That is its yes, only later.

## What it leaves behind

| Where | What | When |
|---|---|---|
| GitHub's own log | who switched the rule off, who switched it on, and when. Nobody can change it | at once |
| `settings.yml` here | puts the rule back by itself, and Security reads in Pave what was different | within the hour, as long as Pave runs, because Pave starts it. GitHub's own timer is the second way in, and comes hours late or not at all. It says nothing when the rule is back before it looks |
| the look from outside | "a commit came past us", for `company-org` and `security-guardrails`: who may do what, and what nobody may. The old files count until somebody has read the new ones | within minutes |
| the permit for production | none for a version that holds such a commit: "Nobody else has read the change" | at the next release |

So nothing that came in this way gets into production by itself, and nobody can say later that it did not happen.
