# Spec Delta

## Purpose

Says which few accounts can change what our own rules protect, who holds them, and how the others notice when one is used.

## ADDED Requirements

### Requirement: One list names every strong account

`org/strong-accounts.yaml` SHALL name the two owners of the GitHub organisation, and the administrators of the key services, the approval machine, the secret stores and the sign-in. Each line says what the account opens and whose it is. Nobody SHALL get such a right before the line is there, and somebody from Security who did not write it agrees to every change of the list.

#### Scenario: Mateo is to look after a secret store
- **WHEN** Tom asks for a line for Mateo
- **THEN** Daniel agrees to it first, and only then Mateo gets the right

### Requirement: Two people from two teams

Each of these doors SHALL have two named people, one from Platform and one from Security. Each has an account of their own, used for nothing else and shared with nobody. The check SHALL refuse a pair from one team, and one person behind both accounts. Where a second person or a separate account is still missing, the line SHALL say so.

#### Scenario: Two names from one team
- **WHEN** somebody writes Tom and Mateo, both from Platform, beside a key service
- **THEN** the check refuses the line and says that one of the two has to be from Security

#### Scenario: Our demo today
- **WHEN** only one real person belongs to the company
- **THEN** every line says "no second person", nothing waits, and that one person gets the alarms

### Requirement: The other person hears of a sign-in

When a strong account signs in to a key service, the approval machine, a secret store or our own sign-in, the other person of the pair SHALL have an alarm within five minutes (`clusters/alarms`). Which account, which door and when SHALL stand behind our sign-in, never in a public issue. GitHub shows an owner's sign-in to nobody else. There the next check SHALL tell both owners what is different from our files.

#### Scenario: Tom opens the approval machine at night
- **WHEN** Tom signs in to it at 02:00 to mend something
- **THEN** Amara has an alarm before 02:05, and the sign-in is on the record

### Requirement: The owners are compared every hour

The hourly check SHALL compare the owners of the GitHub organisation with the list. One who is not on it, or one who is missing, SHALL raise an alarm for Security and Platform. The check SHALL not remove an owner by itself: a mistake there could lock all of us out.

#### Scenario: A third owner
- **WHEN** a third account becomes an owner, and the list has no line for it
- **THEN** within the hour Security and Platform have an alarm
- **AND** the account keeps its right until one of the two owners takes it away

### Requirement: Both lists are confirmed every six months

Every six months each lead SHALL confirm the file of their team, and Security this list, name by name, in Pave. What nobody has confirmed after 14 days SHALL be shown to Security. Nobody loses access only because nobody looked.

#### Scenario: Marta reads the names
- **WHEN** six months have passed since Marta last confirmed Settlement's file
- **THEN** Pave shows them each name with its role and asks: still right?
- **AND** a name that Marta strikes out becomes a request to take the line away
