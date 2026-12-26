# Spec Delta

## Purpose

Which repositories the company has, which one team answers for each, and who may write in them.

## ADDED Requirements

### Requirement: One line names one team

`company-org/repositories.yaml` SHALL have one line for each repository, such as `product-api-refunds: checkout`. It says who owns it. Two lists in `company-specs/release` say its kind, a tool, one without versions or an app, and so which shared file it calls (`security-guardrails/approval`). The long form may add `was`, `visibility` and `retired`. A second line, or an unknown team or word, SHALL be refused, with its line. One without a line SHALL be reported to Security and opened to no team.

#### Scenario: A repository made with a click
- **WHEN** an owner makes a repository by hand
- **THEN** the next check tells Security, and no team gets in until it has a line

### Requirement: Every program can read the list

Some of our programs read `company-org/repositories.yaml` line by line, without a reader for YAML. So each repository SHALL have one line of its own, `name: team` or `name: {…}`, without quotes. Any other form SHALL be refused, with the line to write.

#### Scenario: Somebody puts the name in quotes
- **WHEN** a change writes `"product-api-refunds": checkout`
- **THEN** the check refuses it, and shows the line without them

### Requirement: The repository of an app says its type and its name

The repository of an app SHALL be called `product-<type>-<app>` (`company-specs/app-file`). A line with the name of the app alone SHALL be refused, with the line to write. One app SHALL have one repository, whatever the type. A name that is neither ours nor the one of an app SHALL be refused.

#### Scenario: One app, two repositories
- **GIVEN** `product-api-refunds` belongs to Checkout
- **WHEN** somebody adds the line `product-web-refunds: merchants`
- **THEN** the check refuses it, and names the line that is there

#### Scenario: Somebody writes the name of an app alone
- **WHEN** a change adds the line `statements: merchants`
- **THEN** the check refuses it, and shows `product-api-statements: merchants`
- **AND** when somebody merges it all the same, no repository is made

### Requirement: One of our own says whose it is

What every team reads or stands in SHALL begin with `company-`: the handbook (`company-handbook`), the files that say who is who (`company-org`), and the contracts between our repositories (`company-specs`). Any other repository of Platform or Security SHALL have the team in front, such as `platform-cli` and `security-guardrails`. Only `.github` SHALL have nothing in front, because GitHub asks for it by that name.

#### Scenario: Whose is it?
- **WHEN** Leila opens the list of our repositories on GitHub
- **THEN** the first word of each name says it: the company, Platform, Security, an app, or the wiki of a team. Only `.github` has none

### Requirement: A repository gets its new name by its line

When a line says `was`, such as `product-api-refunds: {team: checkout, was: old-name}`, the repository SHALL get its new name on GitHub within a minute of the merge, and nothing else in it SHALL change. What a run has seen under the old name SHALL count for the new one. The repository of an app that has ended is read-only, so it SHALL keep its name.

#### Scenario: refunds gets its new name
- **WHEN** the line `old-name: checkout` becomes `product-api-refunds: {team: checkout, was: old-name}`
- **THEN** within a minute of the merge the repository has its new name, and commits, issues, versions, rules and rights are as they were

#### Scenario: A run breaks off right after the new name
- **WHEN** GitHub gives no more answers from that moment on
- **THEN** the next run does what is left, and makes no second repository

#### Scenario: An app that has ended keeps the name of its repository
- **GIVEN** refunds has ended
- **WHEN** somebody writes a new name into its line
- **THEN** the check refuses it, and shows the line as it was

#### Scenario: A list still says the old name
- **WHEN** refunds gets its new name, and `where.yaml` still says the old one
- **THEN** the check names that line, and the name to write there
- **AND** when somebody merges it all the same, every run is red until the list is right, a new app of that time gets every rule, and nobody loses one

### Requirement: The name from before stands there for one run

`was` SHALL be the name right before this one, of the same app or of the same repository of ours, and nothing else. It SHALL go with a later change, once GitHub has the new name and our programs run with the new words: from then on none of them asks this list for an old one. When it goes too early, no program SHALL make an empty repository, and Security is told what to write.

#### Scenario: Somebody wants the repository of another app
- **WHEN** somebody adds the line `product-api-evil: merchants` with the old name of refunds as `was`
- **THEN** the check refuses it, because `was` names the same app

#### Scenario: GitHub has the new name
- **WHEN** a change makes `product-api-refunds: checkout` of the line with `was`
- **THEN** the check lets it in, and the next run finds nothing to change

#### Scenario: The name from before goes too early
- **GIVEN** GitHub still says the old name
- **WHEN** the line does not say `was`
- **THEN** no empty repository is made, the one with the old name stays as it is, and Security is told which word is missing

### Requirement: Nobody guesses which repository is ours

When both names of a repository are on GitHub, or neither of them, no program SHALL give a name or a right, or make a repository, and Security is told. The rules of the one with the new name go on (`company-org/github-settings`).

#### Scenario: Somebody makes a new refunds
- **GIVEN** refunds has its new name
- **WHEN** an owner makes a repository with the old one by hand
- **THEN** both stay as they are, nobody new gets in, and Security is told

#### Scenario: Nothing is left under either name
- **GIVEN** an owner deleted refunds before it got its new name
- **WHEN** the run looks for it
- **THEN** it makes no empty one, and Security is told

### Requirement: A name is given once

The name of a repository or a team SHALL never be given a second time, also when the first one has ended or is called otherwise now: old links would lead elsewhere. A team with a new name SHALL keep the old one in its file as `was`, and old links still work.

#### Scenario: An old name is wanted again
- **GIVEN** refunds ended last year
- **WHEN** Leila asks for a new app called refunds
- **THEN** Pave refuses, and names the old line

### Requirement: The rules come before the people

A new repository SHALL be open to nobody but our Apps until its rules are on (`company-org/github-settings`). Pave puts in the first files (`platform-cli/apps`), then the rules go on, then the team gets in. When one step fails, the team stays out, and the next check goes on from there.

#### Scenario: Leila starts refunds
- **WHEN** the line `product-api-refunds: checkout` is merged
- **THEN** within a minute it has its first files and its rules, and Checkout can write in it

### Requirement: The line decides who writes, and nobody is Admin

The owning team SHALL get Write, as far as the role of each person goes (`company-org/people`), and no other team: everybody else proposes from a copy of their own. Only the owners and our two Apps in `company-org` SHALL have Admin, because whoever has it can change the rules. In `platform-deployments` only Pave writes (`platform-deployments/cells`). A right given by hand is gone after the next check, and Security is told.

#### Scenario: Admin for a day
- **WHEN** an owner makes Yuki Admin on payments
- **THEN** within the hour Yuki has Write again, and Security knows about it

### Requirement: A repository moves with its app

When an app changes team, one merge SHALL end the old team's right and begin the new team's. Open cards SHALL go to the new team's board. Address, history and issues stay.

#### Scenario: payouts changes team
- **WHEN** Marta and Sofia have agreed, and the line now says `product-api-payouts: checkout`
- **THEN** within a minute Checkout can write in payouts and Settlement can't
- **AND** within the hour its open cards are on Checkout's board

### Requirement: A repository is retired, never deleted

When an app or a tool ends, its repository SHALL become read-only, and its line stays with the day. No program of ours SHALL delete a repository. One that an owner deleted SHALL raise an alarm for Security and come back from last night's copy (`company-org/boards`).

#### Scenario: refunds ends
- **WHEN** `pave app retire refunds` is done
- **THEN** GitHub refuses new commits, and code, versions and issues can still be read
