import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FILES, folderWith, github, run, settled } from './company.ts'

const repositories = FILES['repositories.yaml']!

test('A repository made with a click', async () => {
  const { hub, before } = await settled()
  hub.repo('made-by-hand')
  hub.repo('a-secret-thing', { private: true })
  const after = await run(hub, folderWith(), { before: before.seen })
  assert.equal(after.good, false)
  assert.equal(after.notes.filter(note => note.to === 'security' && note.say.includes('has no line in repositories.yaml')).length, 2)
  assert.ok(after.details.includes('a-secret-thing has no line in repositories.yaml.'))
  assert.ok(!after.said.join('\n').includes('a-secret-thing'))
  assert.equal(hub.repos.get('made-by-hand')!.teams.size, 0)
  assert.ok(!hub.done.some(line => line.includes('made-by-hand')), 'it is left alone')
})

test('Leila starts refunds', async () => {
  const { hub, before } = await settled({ 'repositories.yaml': repositories.replace('refunds: checkout\n', '') })
  hub.repos.delete('refunds')
  // Pave puts the first files in a moment after the repository is there.
  let asked = 0
  const wait = async () => { if (++asked === 3) { const repo = hub.repos.get('refunds')!; repo.commits.push('First files'); repo.files.set('app.yaml', 'name: refunds\npurpose: Gives customers their money back   # in one day\n') } }
  const after = await run(hub, folderWith(), { before: before.seen, wait })
  assert.ok(after.good, after.said.join('\n'))
  assert.deepEqual(hub.done.filter(line => line.includes('refunds')), [
    'PATCH /repos/pavedroads/refunds', 'PATCH /repos/pavedroads/refunds', 'POST /repos/pavedroads/refunds/rulesets', 'POST /repos/pavedroads/refunds/rulesets', 'PUT /orgs/pavedroads/teams/checkout/repos/pavedroads/refunds'
  ])
  assert.equal(hub.done[0], 'POST /orgs/pavedroads/repos')
  const repo = hub.repos.get('refunds')!
  assert.deepEqual([repo.private, repo.allow_squash_merge, repo.allow_merge_commit, repo.allow_rebase_merge, repo.has_wiki, repo.description], [false, true, false, false, false, 'Gives customers their money back'])
  assert.deepEqual(repo.rulesets.map(rule => rule.name).sort(), ['main', 'tags'])
  assert.deepEqual(Object.fromEntries(repo.teams), { checkout: 'push' })
})

test('no team gets in before the files and the rules are there', async () => {
  const files = { 'repositories.yaml': `${repositories}ledger: settlement\n` }
  const { hub, before } = await settled()
  const waits = await run(hub, folderWith(files), { before: before.seen })
  assert.equal(waits.good, false)
  assert.ok(waits.said.some(line => line.includes('ledger waits for its first files')))
  assert.deepEqual([hub.repos.get('ledger')!.teams.size, hub.repos.get('ledger')!.rulesets.length], [0, 0])
  // The files are there, but GitHub refuses a rule: the team stays out.
  hub.repos.get('ledger')!.commits.push('First files')
  hub.trouble.push({ method: 'POST', path: /ledger\/rulesets/, answer: { status: 422, body: { message: 'Validation Failed' } } })
  await run(hub, folderWith(files), { before: waits.seen })
  assert.equal(hub.repos.get('ledger')!.teams.size, 0)
  // The next check goes on from there.
  const done = await run(hub, folderWith(files), { before: waits.seen })
  assert.ok(done.good, done.said.join('\n'))
  assert.deepEqual(Object.fromEntries(hub.repos.get('ledger')!.teams), { settlement: 'push' })
})

test('Admin for a day', async () => {
  const { hub, before } = await settled()
  hub.repos.get('refunds')!.people.set(12, 'admin')
  hub.repos.get('refunds')!.teams.set('checkout', 'admin').set('merchants', 'push')
  const after = await run(hub, folderWith(), { before: before.seen })
  assert.equal(hub.repos.get('refunds')!.people.size, 0)
  assert.deepEqual(Object.fromEntries(hub.repos.get('refunds')!.teams), { checkout: 'push' })
  assert.ok(after.details.includes('yuki-tanaka had a right of their own in refunds.'), 'Security knows about it')
})

test('a repository without a licence is told to its team', async () => {
  const { hub, before } = await settled()
  hub.repos.get('refunds')!.license = null
  const after = await run(hub, folderWith(), { before: before.seen })
  assert.deepEqual(after.said.filter(line => line.includes('licence')).map(line => line.slice(0, 41)), ['To know (checkout): refunds has no licence'.slice(0, 41)])
  // A picture from before we looked at licences says nothing about them.
  const older = { ...after.seen, repositories: after.seen.repositories.map(({ licence: _, ...rest }) => rest) } as unknown as typeof after.seen
  assert.ok(!(await run(hub, folderWith(), { write: false, seen: older })).said.join().includes('licence'))
})

test('payouts changes team', async () => {
  const { hub, before } = await settled()
  const ours = hub.issue('payouts', 'marta-nowak')
  hub.person(99, 'a-stranger')
  hub.issue('payouts', 'a-stranger')
  hub.issue('payouts', 'pavedroads-pave-approval[bot]', { labels: ['alarm'] })
  const after = await run(hub, folderWith({ 'repositories.yaml': repositories.replace('payouts: settlement', 'payouts: checkout') }), { before: before.seen })
  assert.ok(after.good)
  assert.deepEqual(Object.fromEntries(hub.repos.get('payouts')!.teams), { checkout: 'push' })
  assert.deepEqual(hub.boards.find(board => board.title === 'Checkout')!.cards, [ours.node_id], 'its open issues go along, an alarm and a stranger\'s do not')
})

test('refunds ends', async () => {
  const { hub, before } = await settled()
  const files = { 'repositories.yaml': repositories.replace('refunds: checkout', 'refunds: {team: checkout, retired: 2026-12-25}') }
  const after = await run(hub, folderWith(files), { before: before.seen })
  assert.equal(hub.repos.get('refunds')!.archived, true)
  assert.ok(after.good, after.said.join('\n'))
  hub.changes.length = 0
  await run(hub, folderWith(files), { before: after.seen })
  assert.deepEqual(hub.done, [])
  assert.ok(hub.repos.has('refunds'), 'nothing is ever deleted')
})

test('in deployments only Pave writes', async () => {
  const { hub } = await settled()
  assert.deepEqual(Object.fromEntries(hub.repos.get('deployments')!.teams), { platform: 'pull' })
})

test('a repository is set again after a click', async () => {
  const { hub, before } = await settled()
  Object.assign(hub.repos.get('refunds')!, { allow_merge_commit: true, default_branch: 'other' })
  await run(hub, folderWith(), { before: before.seen })
  assert.deepEqual([hub.repos.get('refunds')!.allow_merge_commit, hub.repos.get('refunds')!.default_branch], [false, 'main'])
})

test('a private repository gets no rules on the Free plan, and nobody makes it public by a program', async () => {
  const files = { 'repositories.yaml': `${repositories}porthos-results: {team: security, visibility: private}\n` }, hub = github()
  hub.repo('porthos-results', { private: true })
  const first = await run(hub, folderWith(files))
  assert.ok(first.good, first.said.join('\n'))
  assert.deepEqual(Object.fromEntries(hub.repos.get('porthos-results')!.teams), { security: 'push' })
  const opened = await run(hub, folderWith({ 'repositories.yaml': `${repositories}porthos-results: security\n` }), { before: first.seen })
  assert.equal(hub.repos.get('porthos-results')!.private, true)
  assert.equal(opened.good, false)
})

test('GitHub says yes and changes nothing: the run says so', async () => {
  const { hub, before } = await settled()
  hub.repos.get('refunds')!.has_wiki = true
  hub.trouble.push({ method: 'PATCH', path: /repos\/pavedroads\/refunds$/, answer: { status: 200, body: {} } })
  const after = await run(hub, folderWith(), { before: before.seen })
  assert.equal(after.good, false)
  assert.ok(after.said.some(line => line.startsWith('GitHub said yes to these, and they are not so')))
})
