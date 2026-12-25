# Spec Delta

## Purpose

Which repositories the company has, which one team answers for each, and who may write in them.

## ADDED Requirements

### Requirement: One line names one team

`org/repositories.yaml` SHALL have one line for each repository, such as `refunds: checkout`. This line decides who owns it. Two lists in `specs/release` say its kind: a tool, one without versions, or else an app. That decides which shared file it calls (`guardrails/approval`). The long form may add `visibility` and `retired`. A second line, an unknown team or an unknown word SHALL be refused, with its line. A repository without a line SHALL be reported to Security and opened to no team.

#### Scenario: A repository made with a click
- **WHEN** an owner makes a repository by hand
- **THEN** the next check tells Security, and no team gets in until it has a line

### Requirement: A name is given once

The name of a repository or a team SHALL never be given a second time, also when the first one has ended: old links would lead elsewhere. A team with a new name SHALL keep the old one in its file as `was`, and old links still work.

#### Scenario: An old name is wanted again
- **GIVEN** refunds ended last year
- **WHEN** Leila asks for a new app called refunds
- **THEN** Pave refuses, and names the old line

### Requirement: The rules come before the people

A new repository SHALL be open to nobody but our Apps until its rules are on (`org/github-settings`). Pave puts in the first files (`pave/apps`), then the rules go on, then the team gets in. When one step fails, the team stays out, and the next check goes on from there.

#### Scenario: Leila starts refunds
- **WHEN** the line `refunds: checkout` is merged
- **THEN** within a minute it has its first files and its rules, and Checkout can write in it

### Requirement: The line decides who writes, and nobody is Admin

The owning team SHALL get Write, as far as the role of each person goes (`org/people`), and no other team: everybody else proposes from a copy of their own. Only the owners and our two Apps in `org` SHALL have Admin, because whoever has it can change the rules. In `deployments` only Pave writes (`deployments/cells`). A right given by hand is gone after the next check, and Security is told.

#### Scenario: Admin for a day
- **WHEN** an owner makes Yuki Admin on payments
- **THEN** within the hour Yuki has Write again, and Security knows about it

### Requirement: A repository moves with its app

When an app changes team, one merge SHALL end the old team's right and begin the new team's. Open cards SHALL go to the new team's board. Address, history and issues stay.

#### Scenario: payouts changes team
- **WHEN** Marta and Sofia have agreed, and the line now says `payouts: checkout`
- **THEN** within a minute Checkout can write in payouts and Settlement can't
- **AND** within the hour its open cards are on Checkout's board

### Requirement: A repository is retired, never deleted

When an app or a tool ends, its repository SHALL become read-only, and its line stays with the day. No program of ours SHALL delete a repository. One that an owner deleted SHALL raise an alarm for Security and come back from last night's copy (`org/boards`).

#### Scenario: refunds ends
- **WHEN** `pave app retire refunds` is done
- **THEN** GitHub refuses new commits, and code, versions and issues can still be read
