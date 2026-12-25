# Spec Delta

## Purpose

How one line in a team's file (`specs/team-file`) lets a person in, moves them or lets them go.

## ADDED Requirements

### Requirement: One line opens and closes four locks

A person SHALL have the access that the team files on `main` give them, and no other: on GitHub within a minute of the merge, in Pave, OpenRiti and the clusters within five (`pave/sign-in`). Every hour the check SHALL take back changes made by hand.

#### Scenario: Added by hand
- **WHEN** an owner puts somebody without a line into a GitHub team
- **THEN** the next check takes them out, and Security is told

### Requirement: The role decides what is open

Every role SHALL get Write on the team's board and wiki, and all but `product` on its repositories too. In OpenRiti nobody deploys by hand. On GitHub nobody SHALL be a maintainer: a maintainer can add people.

#### Scenario: Ben pushes to refunds
- **WHEN** Ben, with the role `product`, tries it
- **THEN** GitHub refuses, but takes what they write on Checkout's board and wiki

### Requirement: A new account gets one invitation

Somebody new SHALL first sign in once with GitHub. That proves the account and its number, and opens nothing. Then their line sends one invitation, for organisation and team together. After 7 days it ends, and the lead is told. Invented people get none, real accounts that play them do.

#### Scenario: Owen joins Checkout
- **WHEN** Daniel has agreed, and the line is merged
- **THEN** GitHub writes to Owen within a minute
- **AND** a minute after their yes they can work in refunds

### Requirement: An account is known by its number

GitHub gives old names to new people. So `org/accounts.yaml` SHALL hold the name and number of each real account, and no other number SHALL get in, on GitHub or at our sign-in. A changed number counts as a new account.

#### Scenario: The name changes hands
- **WHEN** Owen renames their account, and a stranger takes the old name
- **THEN** the stranger gets nothing, and Owen keeps their access

### Requirement: Access ends first

When somebody leaves, moves or is away, their access SHALL end with the merge. Then the request SHALL list their open cards. `away` keeps the place until its date. One person from Security can mark anybody as away. With the last line a person leaves the organisation.

#### Scenario: Leila moves to Settlement
- **WHEN** Marta and Sofia have agreed, and it is merged
- **THEN** a minute later Leila can write in ledger, not in refunds

### Requirement: The check stops when too many would go

The check SHALL take nobody out, and ask, when three people would go, or half of a team and at least two, or a list comes back empty. After one yes from Security it SHALL go on with exactly those names. Half an answer from GitHub takes nobody out, and the first run only adds.

#### Scenario: A mistake in a file
- **WHEN** a merged change takes three people out of Checkout
- **THEN** all three keep their access, and Security reads who and why

### Requirement: A request shows what it would do

Below a pull request in `org` SHALL stand, line by line, what would change on GitHub. This dry run changes nothing, and a fork gets none.

#### Scenario: Daniel looks first
- **WHEN** Daniel opens Sofia's request for Owen
- **THEN** they read: a proven account from 2019, one invitation, two repositories, one board, one wiki
