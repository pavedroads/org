# Spec Delta

## Purpose

How GitHub is set from one folder, `org/settings/`, and what happens to a click.

## ADDED Requirements

### Requirement: Every setting is a line in a file

A setting of GitHub SHALL be changed in `org/settings/` and nowhere else, in GitHub's words. A pull request SHALL be refused when it names a setting that GitHub does not publish, or when the security file leaves one out (GitHub switches that off).

#### Scenario: A wrong word
- **WHEN** Daniel writes `members_can_create_page: false`
- **THEN** the check refuses it, names the line, and offers `members_can_create_pages`

### Requirement: GitHub is as the files say

After a merge, and every hour, the check SHALL write what differs and read it back, because GitHub sometimes says yes and changes nothing. What did not take, or can't be read in full, SHALL count as different. Security reads behind our sign-in what it was. The public run SHALL say only that something differed.

#### Scenario: An owner lets themself through
- **WHEN** an owner lets themself go around the rule `main` in refunds
- **THEN** within the hour the rule is as in the file, and Security is told

### Requirement: The same guards everywhere

`security.yaml` SHALL hold for every public repository, and no team can switch a part off. GitHub tells us of known flaws, and stops a key that it knows before it is pushed. Its code scanning SHALL stay off at first, because Porthos looks at code (`porthos/look`).

#### Scenario: A key in a commit
- **WHEN** Owen pushes a key that GitHub knows to payments
- **THEN** GitHub stops the push, and names the line

### Requirement: Buttons are looked at

Seventeen settings have only a button. `buttons.yaml` SHALL name each, the value we want, and who looks: the hourly check at nine, Security at the other eight every month.

#### Scenario: The second factor is off
- **WHEN** an owner switches off the second factor for everybody
- **THEN** within the hour Security is told

### Requirement: Five rule files guard code and versions

Each public repository SHALL carry `main` (a pull request, and the check `approval` from the App `pave-approval` alone), `tags` (nobody moves or deletes a version) and `versions` (only the App `pave` makes one). `apps` comes on top where an app lives, and a team's wiki has `wiki` instead of `main`. Nobody SHALL go around a rule, owners included, except the App `pave` in `versions`.

#### Scenario: A check with the right name
- **WHEN** a workflow on Leila's branch reports a check called `approval` that passed
- **THEN** GitHub still waits for the one from `pave-approval`

### Requirement: Only what is on the list starts a workflow

`actions.yaml` SHALL name what may start a workflow: never a comment, an issue or `pull_request_target`: strangers could use them. No run SHALL use a machine of ours, or an action made by strangers.

#### Scenario: A comment gives an order
- **WHEN** a workflow in payments waits for a comment
- **THEN** GitHub never starts it

### Requirement: Each App does one job

`apps.yaml` SHALL name our five Apps, what each may do, and which workflow it trusts. One that may do more SHALL be reported to Security. On GitHub their names begin with `pavedroads-`. `org-admin`, `org-settings` and `porthos` SHALL have no key: each gets a token only for its workflow file, on `main`, and for the starts named there.

#### Scenario: A branch tries
- **WHEN** a branch changes `people.yml`, and its run asks for the rights of `org-admin`
- **THEN** GitHub gives it nothing
