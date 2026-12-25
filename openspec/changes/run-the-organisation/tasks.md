# Tasks

## 1. What nobody has tried yet

- [ ] 1.1 Let `org-admin` copy a board, fill it with cards from a file, share it as Write, make it public, close it and open it again. See that the smaller of the two rights on boards is enough, or write down why not, and what a copy leaves behind. If the App may not make a board public, an owner's click does it, and no team waits for that.
  - Open: seen on 25 December: copy, share as Write, find by number. GitHub lets no App change who can see a board, so an owner did it. Not tried yet: fill a board from a file, and close a real one.
- [ ] 1.2 Invite a second real account by its number, into the organisation and a team in one call. This needs somebody who accepts with that account. Until then recorded answers of GitHub stand in, and this task stays open. See that one message comes, that repositories, board and wiki are open a minute after the yes, and that all is closed a minute after its line has gone. Later let it in as a guest, without an invitation, and see that it reads and changes nothing.
  - Open: needs a second person who says yes.
- [ ] 1.3 Make an empty repository, put in first files, write the rules, let a team in. See that it takes less than a minute, and that a push to `main` by the team is refused from the first moment.
  - Open: seen with `ledger` on 25 December: 12 seconds from the empty repository over Pave's first files and the rules to "settlement can write". A push by somebody who is no owner was not tried.
- [x] 1.4 Send every file of `org/settings/` to our organisation and read it back (GitHub took the security file on 25 December). Add what `actions.yaml` does not say yet: what may start a workflow, written into each repository on the Free plan, and no machine of ours. Let the program read the nine buttons too. Compare, and see that each line GitHub refuses or ignores is found by the program and not by us.
- [ ] 1.5 Try the two Apps without a key. Since 25 December GitHub trusts `people.yml` for `org-admin` and `settings.yml` for `org-settings`, both on `main` of `org`, after a merge (`push`), a call (`repository_dispatch`) or the timer (`schedule`). See that each of these three starts gets a token, and that a pull request, another branch and another file get none. A start by hand is a call too, so see that neither file has GitHub's own button for it (`workflow_dispatch`). Then, by hand, by an owner: throw the first keys away, and see that they open nothing any more.
  - Open: a merge and a call got a token, another branch and another file got none (401). The timer has to be seen, and an owner still has to throw the first keys away.
- [ ] 1.6 By hand, by an owner, in the browser: make the App `sign-in`, open to everybody and without any right, with the address of our sign-in. This waits for the owner's yes, until then `porthos` is used: GitHub has taken the same address there. Only members of the organisation can use that one, so until then somebody new sends their number, and is invited before they sign in. With `sign-in`, see that an account outside the organisation can prove itself, and that its token shows nothing that a stranger can't see.
  - Open: it waits for the owner. Until then the way goes through `porthos`, so somebody new sends their number and is invited before they sign in.

## 2. What both programs share

- [x] 2.1 Write the part that talks to GitHub: every page of an answer, GitHub's limits, a line that breaks off. The test with recorded answers passes: half an answer is never taken for a whole one.
- [x] 2.2 Give each program a list of the calls it may make, and copy the YAML reader into `org` with its checksum. The test shows that a call that deletes a board, a repository or the organisation, or makes an owner, is refused before it leaves, that a reader with one changed letter never starts, and that a program fetches nothing from elsewhere while it holds a right.
- [ ] 2.3 Let one run work at a time, always for the newest commit that `pave-approval` let in. Until `pave-approval` runs, that is the newest one on `main`. See that after two merges within ten seconds GitHub is as the second one says. Push a line into a test copy of `org` around the check, and see that it lets nobody in, and that the run ends as failed.
  - Open: one run at a time, always for `main`. The look at `pave-approval` in each commit is missing, and two quick merges were not tried.

## 3. Settings

- [x] 3.1 Check the files against what GitHub publishes. The test shows that a wrong word is refused with the right one, and so is a security file with a line missing.
- [ ] 3.2 Write, read back and compare, with GitHub's own defaults filled in first, and write the page "A setting has to change". A rule that comes back without the list of who may go around it counts as different. See that a second run changes nothing, that a changed rule, right or first branch is back within the hour, and that a stranger who reads the run learns only that something differed.
  - Open: a second run changes nothing, and a rule that an owner switched off was back within two minutes. On 25 December a description of the organisation and one of a repository, both changed by hand, came back with the next run, and Security got its card (`org` 44). A changed first branch was tried against the stand-in only.
- [ ] 3.3 Give each kind of repository its rules, in this order: `main` without the check `approval`, then with it, once `pave-approval` has answered one pull request, and `versions` last. A real person reads every commit from before that day. Try as engineer, approver and owner, and see that a direct commit, a forced push, a check of our own called `approval` and a version made by hand are refused. A run on a machine of ours, one that a comment starts, and a push with a key that GitHub knows are refused too. If the Free plan takes no list of starts, `repository.yml` still refuses such a line on every pull request (`workflows/app-build`).
  - Open: `main` stands everywhere, `approval` in the five apps and in `deployments`, `versions` everywhere but in our seven tools (`settings/rules/where.yaml` says why, and what comes first there). On 25 December GitHub refused an owner and our App `pave` alike: a push, a merge without a yes, a forced push and a file straight into `main`, a moved version, and in `deployments` a check called `approval` that an owner had set by hand. It refused an owner a version made by hand. The versions of Pave went through. Still to do: `approval` in our own tools and lists, once a real person has a passkey, `versions` in the tools, and the tries as engineer and approver, because the invented ones have no account on GitHub.
- [ ] 3.4 Check by eye what the owner set by hand on 24 December, and compare all Apps with `apps.yaml`. Write into it what was set on 25 December: `pave-approval` may read and write issues, for alarms and for a no in `porthos-results`, and `org-settings` may read approved tokens and requests for them. Fetch each image without a sign-in. See that a wrong button, a right too many and an image that strangers can't fetch are told within the hour. Then an owner downloads GitHub's own log, once a month from then on. Bring it into our store of lines, and see that Security finds there who switched a rule off, and when.
  - Open: the Apps, the tokens and thirteen images are compared every hour. The monthly log is missing, and so are the images of our own apps.

## 4. The lists and the repositories

- [x] 4.1 Read the five plain lists. The test shows that each of these is refused with its line: a repository that stands there twice, an unknown team or word, a name from before, an account without a number, a guest for 45 days, a week on the rota without a name. See that each repository there has its kind: it stands on one of the two lists in `specs/release`, or it is an app.
- [ ] 4.2 Make, open, move and retire a repository, and write the page "An app changes team". See that a repository made by hand, a right given by hand and an Admin for a day are told to Security within the hour, that one without a licence is told to its team, and that nobody but Pave can push to `deployments`.
  - Open: a right given by hand was gone after 90 seconds, a repository without a line is told, and `ledger` was made and opened. Moving, ending and losing a repository were tried against the stand-in only.
- [ ] 4.3 Give a repository its new name by its line, and write the page "A repository gets a new name". The tests pass for the old name on GitHub, the new one, none, both, a run that breaks off after it, two at once, one with a new member and another team, one that ends, and a list that still says the old name. Then give `practice-letters` its new name, and the other five after it. See that below each pull request stand these lines and no other, that the next run finds nothing to change, and that an old link, an old clone and a card on a board still lead to it.
  - Open: tried against the stand-in only. The two changes for our six apps wait: the shared check in `ci.yml` knows `was` from v1.1.0 of `workflows` on, and each app has to call the build of that version before its repository gets the new name. That version is not out yet.
- [ ] 4.4 When the last of the six has its new name, refuse a line that is none of ours and not `app-<type>-<app>`. The test shows that the name of an app alone is refused, with the line to write instead, and that our own files pass.

## 5. People

- [x] 5.1 Bring GitHub in step with the team files, the accounts and the guests. The tests pass for somebody new, in no team yet, moved, gone, away, invented, renamed, added by hand and made a maintainer, for the role `product`, for an account without a number, for a stranger with an old name, for somebody who leaves for good, with line and number in one request, and for a guest on the last day and the day after.
- [x] 5.2 Build the stop. The tests pass for three people, half of a team, an empty list, a broken file and the first run, and a "go on" that the App `pave` did not send is refused.
- [ ] 5.3 Write the dry run below a pull request. See that it has no right, that a fork gets none, and that afterwards exactly the lines it named have happened.
  - Open: it stands below each pull request, and that job has no right to change anything. A fork was not tried.
- [ ] 5.4 By hand: the first pull request with the teams Platform and Security and the five lists, and the first yes from the owner of the organisation. See that the first run only adds, and that the next one finds nothing to change. See that the owner, who needs no team for it, can sign in because of the list of strong accounts, and says yes for Platform and for Security.
  - Open: by hand, by the owner.
- [ ] 5.5 Write the pages "Somebody joins" (with the way to the number of an account), "Somebody leaves", "A guest comes" and "The check has stopped". See that somebody who did not write them can follow each one without asking.
  - Open: the pages are in `docs/`. Nobody has followed them yet who did not write them.

## 6. Boards and wikis

- [x] 6.1 By hand, once: build the template with its five columns, and decide in it what happens to the card of a closed issue. See that a copy has all of it.
- [x] 6.2 Make boards, find them by number, put them right, add the cards. The tests pass for two boards with one title, a closed board, a new column, a board without a team, an issue of ours, a stranger's issue, an alarm, and a card that the team removed.
- [ ] 6.3 Make a wiki with its five pages and, with Pave, the card on its front page. See that a commit by the role `product` goes in, that a forced push is refused, and that the text outside the marks is the same to the letter.
  - Open: the wikis stand, with their rules. The five pages for a new one stand in `wiki/`, and Pave does not copy them yet.
- [ ] 6.4 Write the org handbook in `team-platform/org/`, with `calendar.yaml`. The calendar begins with the domain, with Kubernetes 1.35, whose support ends on 28 February 2027, and with the next look at QEMU, its network library, the base image of its container, the two system images and `barman-cloud`, whose maker signs nothing (`specs/image-file`). The first page of the handbook is the domain: each record, and first the proof to GitHub, then the way there (`handbook/company-site`). See that somebody who did not write it finds who renews the domain, how the demo gets an address of its own, and what to do without the owner. A page whose date has passed brings one card and no second one, a test line that ends in 30 days brings an issue, and the check for private things passes.
  - Seen on 25 December: the handbook is there, with `calendar.yaml`. Pave read it, and two days that come near got one card each on Platform's board. Open: nobody who did not write it has looked in it for the domain, the address of the demo, or what to do without the owner.
- [ ] 6.5 Make the nightly copy, and write the page "A board or a repository is gone". Follow it: delete a test board by hand, bring it back, and compare every column and card. See that nobody can open the copy without our key.
  - Open: the copy is made and locked for Pave, with the key in `settings/pave.pub`. Nobody has opened one and put a board back with it, and no program does that yet.

## 7. Updates

- [ ] 7.1 Make the copy of `dependabot.yml` for each repository, and write the page "An update waits". See that `deployments` has no block for images, that a request with this one file goes in without a person, and that one with a second file waits.
  - Open: on 25 December Pave brought the file into sixteen repositories, each as a request with this one file, and merged each when it was green. The one of `deployments` names no images. That a second file makes such a request wait was tried against the stand-in only.
- [ ] 7.2 Test the waiting. See that a package of two days is left alone, that a fix for a flaw comes at once, and that a repository where Dependabot has stopped is on the morning list.
  - Open: the days of waiting stand in every copy of the file. Nobody has seen a package wait and then come: that takes days.

## 8. Strong accounts, and the whole

- [x] 8.1 Check the list and the owners. The tests show that a pair from one team, one person behind two accounts, somebody who has left, and a door that does not say who is missing are refused, and that a third owner raises an alarm within the hour, also while Pave hides it.
- [ ] 8.2 Write the page "An emergency account is used", and sign in to each strong door except GitHub: the key services, the approval machine, the secret stores, our own sign-in, and through SSH the machine of the clusters. A key that only opens the door for pages (`clusters/demo-machine`) is no strong account. See that an alarm comes within five minutes, and that account, door and time stand behind our sign-in only. While there is one real person, it comes to them.
  - Open: the page is there. Nobody has signed in to the doors yet.
- [ ] 8.3 Make the whole company from the files alone: first against a stand-in for GitHub, then in an empty organisation. That one costs nothing, but the owner has to make it by hand. See that GitHub is as the files say, and that the next check of the hour changes nothing.
  - Open: done against the stand-in. An empty organisation has to be made by the owner.
