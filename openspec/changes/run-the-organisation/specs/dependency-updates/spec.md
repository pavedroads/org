# Spec Delta

## Purpose

Says how one file keeps the packages, base images and pipelines of every repository current, how long a new version waits, and who lets it in.

## ADDED Requirements

### Requirement: One file for every repository

`company-org/settings/dependabot.yml` SHALL be the only place that says what Dependabot looks at, and when. Pave SHALL copy it into each repository by pull request, without the blocks that repository does not need, and SHALL put right a copy that somebody changed. `approval` lets such a request in without a person only if this one file is changed, and it is what `company-org` says for that repository.

#### Scenario: A change for all
- **WHEN** Daniel and Amara have agreed on a new block for Java packages, and it is merged in `company-org`
- **THEN** each repository with Java packages gets one pull request from Pave, and it goes in without another yes

#### Scenario: Something else comes along
- **WHEN** such a request also changes a line in a workflow
- **THEN** it waits for a person, like every other change

### Requirement: Dependabot never touches what runs

`platform-deployments` SHALL never get the block for images, because Dependabot would then rewrite the files that say what runs. A new image SHALL reach production as a release only (`platform-cli/releases`).

#### Scenario: Somebody adds the block
- **WHEN** a pull request gives `platform-deployments` the block for images
- **THEN** the check refuses it and says why

### Requirement: A new package waits a week

A new version of somebody else's package SHALL wait 7 days before Dependabot offers it, so that others can find a bad one first. A version that mends a known flaw SHALL not wait. Our own images and our own pipeline SHALL not wait either.

#### Scenario: Two days old
- **WHEN** a package of refunds got a new version on Saturday, and Dependabot looks on Monday
- **THEN** it leaves that version alone, and offers it a week later

#### Scenario: It mends a flaw
- **WHEN** a new version closes a flaw that GitHub knows
- **THEN** the pull request comes without the 7 days

### Requirement: The level decides who merges

At level 2 (`platform-agents/levels`) a person SHALL agree to an update. At level 3 Pave SHALL merge it once every check has passed, but only while every commit is from Dependabot or `upkeep` and only version lines changed. A new major version, a new maker and the end of a base always go to a person. In `company-org`, `platform-workflows`, `security-guardrails`, `platform-clusters` and `platform-agents` two of us SHALL read each update. `security-guardrails/approval` judges all this, never Pave.

#### Scenario: A small step at level 3
- **WHEN** Dependabot offers a small step for payments, and every check passes
- **THEN** Pave merges it, and the next question goes to Sofia: put it live?

#### Scenario: A line of code comes along
- **WHEN** `upkeep` had to mend a line of our code on that branch
- **THEN** two of us read it before it goes in

### Requirement: A waiting update is seen

An update that has waited for 14 days, and a repository where Dependabot has stopped, SHALL stand on the team's morning list (`platform-cli/portal-pages`). Dependabot stops when nobody has reacted for 90 days, and only a banner on GitHub says so.

#### Scenario: Nobody looked for three months
- **WHEN** Dependabot has stopped in merchant-app
- **THEN** Ines reads it on the morning list, with the update to merge or close first
