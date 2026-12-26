# Spec Delta

## Purpose

How GitHub is set from files, and what happens to a click.

## ADDED Requirements

### Requirement: GitHub is as the files say

A setting of GitHub SHALL be changed in `company-org/settings/` and nowhere else, in GitHub's words. After a merge, and every hour, the check SHALL write what differs and read it back, because GitHub sometimes says yes and changes nothing. What did not take, or can't be read, SHALL count as different. The public run SHALL say only that something differed. Security reads the rest behind our sign-in.

#### Scenario: An owner lets themself through
- **WHEN** an owner lets themself go around the rule `main` in refunds
- **THEN** within the hour the rule is as in the file, and Security is told

### Requirement: A merge calls nobody for what it brings itself

What a merge brings is not on GitHub yet when the run after it looks. That SHALL call nobody, as long as GitHub stood there as the files before the merge said. Anything else in the same place SHALL be told to Security, all of it.

#### Scenario: A rule comes in by a merge
- **WHEN** a merge changes a rule for every repository, and somebody had switched the same rule off by hand in refunds
- **THEN** every repository has the new rule
- **AND** Security is told about refunds, and about no other repository

#### Scenario: A rule was off when the repository got its new name
- **GIVEN** somebody switched a rule off by hand in refunds
- **WHEN** a merge minutes later gives the repository its new name (`company-org/repositories`)
- **THEN** the rule is on again, and Security is told, whichever of the two programs was faster

### Requirement: The same guards everywhere

`security.yaml` SHALL hold for every public repository, and no team can switch a part off. A change that leaves one out SHALL be refused, because GitHub would switch it off. GitHub tells us of known flaws, and stops known keys.

#### Scenario: A key in a commit
- **WHEN** Owen pushes a key that GitHub knows to payments
- **THEN** GitHub stops the push and names the line

### Requirement: Buttons and GitHub's own log are looked at

Some settings have only a button. `buttons.yaml` SHALL name each, the value we want, and who looks: the hourly check (nine of them) or Security every month. The check SHALL fetch each of our images without a sign-in, to see whether strangers can. Once a month an owner SHALL bring GitHub's own log of who did what into our store of lines (`platform-clusters/signals`), because no program can read it on the Free plan.

#### Scenario: The second factor is off
- **WHEN** an owner switches off the second factor for everybody
- **THEN** within the hour Security is told
- **AND** the log says who it was, also when it is on again

### Requirement: Four rule files guard code and versions

Each public repository SHALL carry `main` (a pull request, and the check `approval` from `pave-approval` alone), `tags` (nobody moves or deletes a version) and `versions` (only the App `pave` makes one). A team's wiki has `wiki` instead of `main`. Nobody SHALL go around a rule, owners included. At first `main` goes without the check, until `pave-approval` runs. `versions` comes last.

#### Scenario: A check with the right name
- **WHEN** a workflow on Leila's branch reports a check called `approval` that passed
- **THEN** GitHub still waits for the one from `pave-approval`

### Requirement: Only what is on the list starts a workflow

`actions.yaml` SHALL name what may start a workflow: never a comment, an issue or `pull_request_target`, which strangers could use. No run SHALL use a machine of ours or an action of strangers.

#### Scenario: A comment gives an order
- **WHEN** a workflow in payments waits for a comment
- **THEN** GitHub never starts it

### Requirement: Few rights for each App

`apps.yaml` SHALL name our six Apps, what each may do, and which workflow it trusts. Security SHALL hear of one that may do more. `org-admin`, `org-settings` and `porthos` SHALL have no key: each gets a token only for its workflow file, on `main`, for the starts named there. `sign-in`, for people (`platform-cli/sign-in`), SHALL have no right at all and be open to everybody, so that somebody new can prove their account.

#### Scenario: A branch tries
- **WHEN** a branch changes `people.yml`, and its run asks for the rights of `org-admin`
- **THEN** GitHub gives it nothing
