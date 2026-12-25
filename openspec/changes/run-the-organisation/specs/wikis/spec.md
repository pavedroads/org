# Spec Delta

## Purpose

Every team has a repository for its pages and for questions to it: who writes there, and why no page gets lost.

## ADDED Requirements

### Requirement: Every team has a wiki

A merged team file SHALL give the team the repository `team-<name>` within a minute, with five Markdown pages: the front page, Ask us, How we work, Decisions, Our words. The front page SHALL name what never belongs there: secrets, customers, incidents, open flaws.

#### Scenario: Checkout's first pages
- **WHEN** the file of Checkout is merged
- **THEN** a minute later `team-checkout` has its five pages, and its people can write there

### Requirement: Pave writes the card, the team the rest

Between two marks on the front page Pave SHALL keep a card: purpose, lead, people, apps, buddy, and who is on call this week. It SHALL be right within an hour of a change. Pave changes nothing outside the marks. If they are gone, the card comes back on top.

#### Scenario: A new app
- **WHEN** Leila has started refunds
- **THEN** within the hour the card names refunds too, and Sofia's lines below it are untouched

### Requirement: The team writes straight to main

Everybody in the team SHALL be able to change a page on `main` alone. Everybody else, and every script or agent, SHALL propose, and somebody from the team decides. A run there may ask Pave for `site`, a new build of the site, and for nothing else (`platform-pave/github-link`).

#### Scenario: Ben writes down a decision
- **WHEN** Ben commits a page to `main`
- **THEN** GitHub takes it at once, and nobody is asked

### Requirement: Nobody can lose a page

In every wiki GitHub SHALL refuse to delete `main` or to rewrite its history, for owners too. When a team ends, its wiki SHALL stay readable, marked as closed, and take no further commit.

#### Scenario: A forced push
- **WHEN** Yuki pushes an older history over `main`
- **THEN** GitHub refuses it, and every commit is still there

#### Scenario: Merchants ends
- **WHEN** Merchants is ended
- **THEN** the site still finds its pages, and nobody can change one

### Requirement: A page can say how long it is true

A page MAY carry a date. When it has passed, one card, and never a second one, SHALL land in the team's Inbox: is this still true?

#### Scenario: A page passes its date
- **WHEN** How we work is true until 1 June, and 2 June begins
- **THEN** one card about it stands in Checkout's Inbox

### Requirement: Platform's wiki says how to keep us going

`team-platform/org/` SHALL cover the domain and its records, GitHub, keys, certificates, the machine, people in and out, costs, the first five minutes when something breaks, and what to do without the owner. A private fact SHALL never stand there, only where it is kept.

#### Scenario: The owner is away
- **WHEN** nobody can sign in, and the owner does not answer
- **THEN** Elin finds there what to look at first, and what to do

### Requirement: What ends is known 30 days before

`team-platform/org/calendar.yaml` SHALL name everything that ends or needs another look, with its day and who looks after it. Thirty days before, Pave opens an issue (`platform-pave/clock`). What has a file of its own, such as a partner, keeps its day there.

#### Scenario: The domain ends
- **WHEN** `pavedroads.dev` ends in 30 days
- **THEN** an issue for Platform names the day and the page with the steps
