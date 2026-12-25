# Tasks

## 1. What nobody has tried yet

- [ ] 1.1 Let `org-admin` copy a board, fill it with cards from a file, share it as Write, make it public, close it and open it again. See that the smaller of the two rights on boards is enough, or write down why not, and what a copy leaves behind. If the App may not make a board public, an owner's click does it, and no team waits for that.
- [ ] 1.2 Invite a second real account by its number, into the organisation and a team in one call. This needs somebody who accepts with that account. Until then recorded answers of GitHub stand in, and this task stays open. See that one message comes, that repositories, board and wiki are open a minute after the account has accepted, and that all is closed a minute after its line has gone.
- [ ] 1.3 Make an empty repository, put in first files, write the rules, let a team in. See that it takes less than a minute, and that a push to `main` by the team is refused from the first moment.
- [ ] 1.4 Send every file of `org/settings/` to our organisation and read it back (GitHub took the security file on 25 December). Add what `actions.yaml` does not say yet: what may start a workflow, written into each repository on the Free plan, and no machine of ours. Let the program read the nine buttons too. Compare, and see that each line GitHub refuses or ignores is found by the program and not by us.
- [ ] 1.5 By hand, by an owner, in the browser: let `org-admin` and `org-settings` each trust its one workflow file on `main` of `org`, for a merge, a call and the timer. Another of our Apps passed this on 25 December: a wrong file, branch or event got nothing. See that each of the three starts gets its token, and a pull request none. Then throw the first keys away, and see that they open nothing any more.

## 2. What both programs share

- [ ] 2.1 Write the part that talks to GitHub: every page of an answer, GitHub's limits, a line that breaks off. The test with recorded answers passes: half an answer is never taken for a whole one.
- [ ] 2.2 Give each program a list of the calls it may make. The test shows that a call that deletes a board, a repository or the organisation, or makes an owner, is refused before it leaves.
- [ ] 2.3 Copy the YAML reader into `org` with its checksum. The test fails when one letter of it is different, or when a program fetches something from elsewhere while it holds a right.
- [ ] 2.4 Let one run work at a time, always for the newest commit. See that after two merges within ten seconds GitHub is as the second one says.

## 3. Settings

- [ ] 3.1 Check the files against what GitHub publishes. The test shows that a wrong word is refused with the right one, and so is a security file with a line missing.
- [ ] 3.2 Write, read back and compare, with GitHub's own defaults filled in first, and write the page "A setting has to change". A rule that comes back without the list of who may go around it counts as different. See that a second run changes nothing, that a changed rule, right or first branch is back within the hour, and that a stranger who reads the run learns only that something differed.
- [ ] 3.3 Give each kind of repository its rules, `versions` last. Try as engineer, approver and owner, and see that a direct commit, a forced push, a check of our own called `approval` and a version made by hand are refused. A run on a machine of ours, one that a comment starts, and a push with a key that GitHub knows are refused too. If the Free plan takes no list of starts, `repository.yml` still refuses such a line on every pull request (`workflows/app-build`).
- [ ] 3.4 Check by eye what the owner set by hand on 24 December, and compare all five Apps with `apps.yaml`. Two rights to read are still missing there: `org-settings` has to see approved tokens, and who sees each image. See that a wrong button and a right too many are told within the hour.

## 4. Repositories

- [ ] 4.1 Read `org/repositories.yaml` in its short and its long form. The test shows that a second line, an unknown team, an unknown word and a name from before are refused, each with its line.
- [ ] 4.2 Make, open, move and retire a repository, and write the page "An app changes team". See that a repository made by hand, a right given by hand and an Admin for a day are told to Security within the hour, that one without a licence is told to its team, and that nobody but Pave can push to `deployments`.

## 5. People

- [ ] 5.1 Bring GitHub in step with the team files and `org/accounts.yaml`. The tests pass for somebody new, moved, gone, away, invented, renamed, added by hand and made a maintainer, for the role `product`, for an account without a number, and for a stranger with an old name.
- [ ] 5.2 Build the stop. The tests pass for three people, half of a team, an empty list, a broken file and the first run, and a "go on" that the App `pave` did not send is refused.
- [ ] 5.3 Write the dry run below a pull request. See that it has no right, that a fork gets none, and that afterwards exactly the lines it named have happened.
- [ ] 5.4 By hand: the first pull request with the teams Platform and Security and the lists of repositories, accounts and strong accounts, and the first yes from the owner of the organisation. See that the first run only adds, and that the next one finds nothing to change.
- [ ] 5.5 Write the pages "Somebody joins", "Somebody leaves" and "The check has stopped". See that somebody who did not write them can follow each one without asking.

## 6. Boards and wikis

- [ ] 6.1 By hand, once: build the template with its five columns, and decide in it what happens to the card of a closed issue. See that a copy has all of it.
- [ ] 6.2 Make boards, find them by number, put them right, add the cards. The tests pass for two boards with one title, a closed board, a new column, a board without a team, an issue of ours, a stranger's issue, and a card that the team removed.
- [ ] 6.3 Make a wiki with its five pages and, with Pave, the card on its front page. See that a commit by the role `product` goes in, that a forced push is refused, and that the text outside the marks is the same to the letter.
- [ ] 6.4 Write the org handbook in `team-platform/org/`, with `calendar.yaml`. Its first page is the domain: each record, and first the proof to GitHub, then the way there (`handbook/company-site`). See that somebody who did not write it finds who renews the domain, how the demo gets an address of its own, and what to do without the owner. A page whose date has passed brings one card and no second one, a test line that ends in 30 days brings an issue, and the check for private things passes.
- [ ] 6.5 Make the nightly copy, and write the page "A board or a repository is gone". Follow it: delete a test board by hand, bring it back, and compare every column and card. See that nobody can open the copy without our key.

## 7. Updates

- [ ] 7.1 Make the copy of `dependabot.yml` for each repository, and write the page "An update waits". See that `deployments` has no block for images, that a request with this one file goes in without a person, and that one with a second file waits.
- [ ] 7.2 Test the waiting. See that a package of two days is left alone, that a fix for a flaw comes at once, and that a repository where Dependabot has stopped is on the morning list.

## 8. Strong accounts, and the whole

- [ ] 8.1 Check the list and the owners. The tests show that a pair from one team and one person behind two accounts are refused, and that a third owner raises an alarm within the hour, also while Pave hides it.
- [ ] 8.2 Write the page "An emergency account is used", and sign in to each strong door except GitHub: the key services, the approval machine, the secret stores, our own sign-in. See that an alarm comes within five minutes, and that account, door and time stand behind our sign-in only. While there is one real person, it comes to them.
- [ ] 8.3 Make the whole company from the files alone: first against a stand-in for GitHub, then in an empty organisation. That one costs nothing, but the owner has to make it by hand. See that GitHub is as the files say, and that the next check of the hour changes nothing.
