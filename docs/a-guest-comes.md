# A guest comes

A guest looks and changes nothing. An auditor is one.

1. Find the number of their account, as in [Somebody joins](somebody-joins.md).
2. Write two lines in one pull request:
   - in `accounts.yaml`: `their-name: 12345678`
   - in `guests.yaml`: `their-name: {reason: yearly audit, until: 2027-01-20}`
3. Two of us agree, one of them from Security.

The last day is at most 30 days away, and it still counts. The day after, the first run of `people.yml` takes them out of the organisation, and nobody has to do anything. Do they need longer? Write a new day, and two people agree again.

Take both lines out when they have gone, in one pull request. With the number alone GitHub would invite them again, so the check asks for both.
