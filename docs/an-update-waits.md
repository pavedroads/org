# An update waits

Dependabot opens a pull request when a newer version of something we use is seven days old. A version that mends a known flaw does not wait.

- **The checks are green.** An approver reads what changed at the maker, and agrees.
- **A check is red.** The new version breaks something. Whoever answers for the repository mends it in the same pull request, or closes it with a sentence that says why. Dependabot asks again with the next version.
- **It mends a flaw.** Today, not next week. The names of the flaw stand in the pull request.
- **Nothing comes any more.** Dependabot [pauses](https://docs.github.com/en/code-security/reference/supply-chain-security/troubleshoot-dependabot/dependabot-updates-stopped) when a pull request of its own stood open for 90 days and nobody touched one. Merge or close one of them, and it goes on.
