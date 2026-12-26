# Spec Delta

## Purpose

How every team gets one board on GitHub, how it is kept right, closed and copied, and what the team alone decides.

## ADDED Requirements

### Requirement: Every team has one board

A merged team file SHALL give the team one board within a minute, copied from our template: Inbox, Ready, In progress, In review, Done. Its people SHALL get Write, only owners and our App more.

#### Scenario: Sofia makes a team
- **WHEN** Daniel has agreed to `pave team create checkout`, and the file is merged
- **THEN** a minute later its people can put cards on it, and no other team can

### Requirement: A board is found by its number

The number of each board SHALL be written down where only our App and the owners can change it. The check SHALL find the board by this number, never by its title. A board without a team SHALL be reported to Platform and left alone, because every member can make one.

#### Scenario: Two boards called Checkout
- **WHEN** Chloe makes a board and calls it Checkout
- **THEN** the team's board keeps its people, Chloe's stays as it is, and Platform hears of it

### Requirement: The frame is put right, the content is the team's

Within the hour the check SHALL put back a board's name, the team's right to write, and a board closed by hand. Who may see it only an owner can change, so the check SHALL tell Security when that is wrong. It SHALL never touch cards, columns, fields or views. Who was let in by hand no program can read, so Security looks once a month.

#### Scenario: Closed by mistake
- **WHEN** Yuki closes Checkout's board
- **THEN** within the hour it is open again, with every card in its column

#### Scenario: A new column
- **WHEN** Leila adds the column "Waits for the bank"
- **THEN** it is still there after the next check

### Requirement: Our issues land in Inbox, a stranger's waits

An issue that one of us or one of our Apps opens in a repository of the team SHALL stand in Inbox within the hour. An alarm never does (`platform-clusters/alarms`), because boards are public. A stranger's issue SHALL become a card only when the team puts it there. A card that the team removed stays away.

#### Scenario: Ines asks Checkout
- **WHEN** Ines opens an issue in `team-checkout`: can a café pay back in cash?
- **THEN** within the hour it is a card in Checkout's Inbox

#### Scenario: Two that stay away
- **WHEN** a stranger and an alarm each open an issue in refunds
- **THEN** no card appears, until Leila adds one for the stranger's

#### Scenario: An issue from just before a new name
- **WHEN** Leila opens an issue in refunds, and minutes later the repository gets its new name (`company-org/repositories`)
- **THEN** within the hour it is a card in Checkout's Inbox

### Requirement: A board is closed, never deleted

When a team ends, its board SHALL be closed with all its cards. No program of ours SHALL delete a board: GitHub would allow it, and a deleted board can't come back.

#### Scenario: Merchants ends
- **WHEN** Merchants has handed over its app and is ended
- **THEN** its board is closed, and every card is still there

### Requirement: A copy leaves GitHub every night

Every night the fields, views and cards of all boards, and all repositories, SHALL be copied to our own side (`platform-clusters/three-clusters`). On the way nobody else SHALL be able to open a copy: not all of it is public.

#### Scenario: An owner deletes a board
- **WHEN** an owner deletes Checkout's board
- **THEN** the next check raises an alarm for Security
- **AND** Platform brings it back from last night's copy, each card in its column
