# Spec Delta

## Purpose

How one line (`company-specs/team-file`) lets a person in and out, and who is a guest or on call.

## ADDED Requirements

### Requirement: One line lets a person in and out

A person SHALL have the access that their line in `company-org` gives them, and no other: on GitHub within a minute of the merge, behind our sign-in within five (`platform-cli/sign-in`). Whoever plays an invented person gets that person's access.

#### Scenario: Added by hand
- **WHEN** an owner puts somebody without a line into a GitHub team
- **THEN** within the hour they are out, and Security is told

### Requirement: The role decides what is open

Every role SHALL get Write on the team's board and wiki, and all but `product` on its repositories. On GitHub nobody SHALL be a maintainer, who could add people.

#### Scenario: Ben pushes to refunds
- **WHEN** Ben, with the role `product`, tries it
- **THEN** GitHub refuses, but takes what they write on the board and wiki

### Requirement: A new account comes in by its number

GitHub gives old names to new people. So `company-org/accounts.yaml` SHALL hold each real account's number, and no other SHALL get in. Beside a second account stands whose it is, because we count people (`security-guardrails/approval`). Somebody new signs in once with GitHub: that proves their number, and opens nothing. After the merge GitHub invites them. After 7 days without an answer, whoever asked is told. A number without a team lets somebody ask for one.

#### Scenario: Owen joins Checkout
- **WHEN** Daniel has agreed, and Owen's line and number are merged
- **THEN** GitHub writes to Owen within a minute, and a minute after their yes they can work in refunds

### Requirement: Access ends first

When somebody leaves, moves or is away, their access SHALL end with the merge. The request then lists their open cards. `away` keeps the place until its date. Whoever leaves for good loses line, number and membership with one request and one yes (`security-guardrails/approval`).

#### Scenario: Leila moves to Settlement
- **WHEN** Marta and Sofia have agreed
- **THEN** a minute after the merge Leila can write in ledger, not in refunds

### Requirement: Nobody goes by mistake

Below a pull request in `company-org` SHALL stand line by line what it would change on GitHub. The check SHALL take nobody out, and ask, when three people would go, or half of a team and at least two, or a list comes back empty. After a yes from Security it takes out exactly those. Half an answer takes nobody out.

#### Scenario: Three at once
- **WHEN** a merged change takes three people out of Checkout
- **THEN** all three keep their access, and Security reads who and why

### Requirement: A guest has a last day

`company-org/guests.yaml` SHALL let in an auditor: account, reason, and a last day at most 30 days away. Two people agree on it, one from Security. A guest joins no team, and only reads (`platform-cli/sign-in`).

#### Scenario: Too long
- **WHEN** Daniel writes a last day 45 days away
- **THEN** the check refuses: 30 days at most

### Requirement: One list says who is on call

`company-org/rota.yaml` SHALL name week by week who is on call, and the second call (`platform-clusters/alarms`). To swap a week, one asks and the other agrees. A new name SHALL need a yes from Security.

#### Scenario: Chloe can't take a week
- **WHEN** Chloe asks Ravi to swap, and Ravi agrees
- **THEN** from that Monday alarms call Ravi, not Chloe
