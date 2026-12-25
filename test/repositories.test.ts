import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { forEverybody, readAll } from '../programs/people.ts'
import { rulesFor, stands } from '../programs/rules.ts'
import { FILES, folderWith, github, inTeam, newFolder, run, settled, TODAY } from './company.ts'

const repositories = FILES['repositories.yaml']!

test('A repository made with a click', async () => {
  const { hub, before } = await settled()
  hub.repo('made-by-hand')
  hub.repo('a-secret-thing', { private: true })
  const after = await run(hub, folderWith(), { before: before.seen })
  assert.equal(after.good, false)
  assert.equal(after.notes.filter(note => note.to === 'security' && note.say.includes('has no line in repositories.yaml')).length, 2)
  assert.ok(after.details.includes('For Security: a-secret-thing has no line in repositories.yaml.'))
  assert.ok(!after.said.join('\n').includes('a-secret-thing'))
  assert.equal(hub.repos.get('made-by-hand')!.teams.size, 0)
  assert.ok(!hub.done.some(line => line.includes('made-by-hand')), 'it is left alone')
})

test('Leila starts refunds', async () => {
  const { hub, before } = await settled({ 'repositories.yaml': repositories.replace('product-api-refunds: checkout\n', '') })
  hub.repos.delete('product-api-refunds')
  // Pave puts the first files in a moment after the repository is there.
  let asked = 0
  const wait = async () => { if (++asked === 3) { const repo = hub.repos.get('product-api-refunds')!; repo.commits.push('First files'); repo.files.set('app.yaml', 'name: refunds\npurpose: Gives customers their money back   # in one day\n') } }
  const after = await run(hub, folderWith(), { before: before.seen, wait })
  assert.ok(after.good, after.said.join('\n'))
  assert.deepEqual(hub.done.filter(line => line.includes('product-api-refunds')), [
    'PATCH /repos/pavedroads/product-api-refunds', 'PATCH /repos/pavedroads/product-api-refunds', 'POST /repos/pavedroads/product-api-refunds/rulesets', 'POST /repos/pavedroads/product-api-refunds/rulesets', 'POST /repos/pavedroads/product-api-refunds/rulesets', 'POST /repos/pavedroads/product-api-refunds/actions/policies', 'PUT /orgs/pavedroads/teams/checkout/repos/pavedroads/product-api-refunds'
  ], 'the team comes last')
  assert.equal(hub.done[0], 'POST /orgs/pavedroads/repos')
  const repo = hub.repos.get('product-api-refunds')!
  assert.deepEqual([repo.private, repo.allow_squash_merge, repo.allow_merge_commit, repo.allow_rebase_merge, repo.has_wiki, repo.description], [false, true, false, false, false, 'Gives customers their money back'])
  assert.deepEqual(repo.rulesets.map(rule => rule.name).sort(), ['main', 'tags', 'versions'])
  assert.deepEqual(repo.policies.map((one: { name: string }) => one.name), ['starts'])
  assert.deepEqual(Object.fromEntries(repo.teams), { checkout: 'push' })
})

test('a new line gets every guard by itself, also with our own where.yaml', () => {
  const { org, rules, problems } = readAll(join(import.meta.dirname, '..'), TODAY), fresh = { name: 'a-new-app', team: 'checkout', private: false }
  assert.deepEqual(problems, [])
  assert.deepEqual(rulesFor(fresh, rules).map(rule => rule.name), ['main', 'tags', 'versions'])
  assert.match(JSON.stringify(rulesFor(fresh, rules)[0]), /"context":"approval"/)
  assert.ok(stands(rules, 'starts', fresh))
  // Where `main` is missing stands there by name, and an app never does.
  const without = [...org.repositories.values()].filter(one => !one.private && !one.retired && !one.name.startsWith('team-') && !rulesFor(one, rules).some(rule => rule.name === 'main'))
  assert.deepEqual(without.map(one => one.name).filter(name => name !== 'platform-deployments'), [])
})

test('a rule for a repository that nobody knows is refused, whatever the form', () => {
  const said = (line: string) => { const folder = folderWith(), file = join(folder, 'settings/rules/where.yaml'); writeFileSync(file, `wiki: everywhere\ntags: everywhere\nmain: ${line}\napproval: nowhere\nversions: nowhere\nstarts: everywhere\n`); return readAll(folder, TODAY).problems.map(one => `${one.line}: ${one.text}`) }
  for (const line of ['[product-api-refunds]', '{everywhereBut: [product-api-refunds]}', 'nowhere']) assert.deepEqual(said(line), [])
  for (const line of ['[refund]', '{everywhereBut: [refund]}', '{everywhereBut: everywhere}', '{but: [product-api-refunds]}', 'all', '']) assert.match(said(line).join(), /^3: main: write everywhere, nowhere, a list, or \{everywhereBut/, line)
})

test('no team gets in before the files and the rules are there', async () => {
  const files = { 'repositories.yaml': `${repositories}product-api-ledger: settlement\n` }
  const { hub, before } = await settled()
  const waits = await run(hub, folderWith(files), { before: before.seen })
  assert.equal(waits.good, false)
  assert.ok(waits.said.some(line => line.includes('product-api-ledger waits for its first files')))
  assert.deepEqual([hub.repos.get('product-api-ledger')!.teams.size, hub.repos.get('product-api-ledger')!.rulesets.length], [0, 0])
  // The files are there, but GitHub refuses a rule: the team stays out.
  hub.repos.get('product-api-ledger')!.commits.push('First files')
  hub.trouble.push({ method: 'POST', path: /product-api-ledger\/rulesets/, answer: { status: 422, body: { message: 'Validation Failed' } } })
  await run(hub, folderWith(files), { before: waits.seen })
  assert.equal(hub.repos.get('product-api-ledger')!.teams.size, 0)
  // The same with the list of what may start a workflow.
  hub.trouble.push({ method: 'POST', path: /product-api-ledger\/actions\/policies/, answer: { status: 422, body: { message: 'Validation Failed' } } })
  await run(hub, folderWith(files), { before: waits.seen })
  assert.deepEqual([hub.repos.get('product-api-ledger')!.teams.size, hub.repos.get('product-api-ledger')!.rulesets.length], [0, 3])
  // The next check goes on from there.
  const done = await run(hub, folderWith(files), { before: waits.seen })
  assert.ok(done.good, done.said.join('\n'))
  assert.deepEqual(Object.fromEntries(hub.repos.get('product-api-ledger')!.teams), { settlement: 'push' })
})

test('Admin for a day', async () => {
  const { hub, before } = await settled()
  hub.repos.get('product-api-refunds')!.people.set(12, 'admin')
  hub.repos.get('product-api-refunds')!.teams.set('checkout', 'admin').set('merchants', 'push')
  const after = await run(hub, folderWith(), { before: before.seen })
  assert.equal(hub.repos.get('product-api-refunds')!.people.size, 0)
  assert.deepEqual(Object.fromEntries(hub.repos.get('product-api-refunds')!.teams), { checkout: 'push' })
  assert.ok(after.details.includes('yuki-tanaka had a right of their own in product-api-refunds.'), 'Security knows about it')
})

test('a repository without a licence is told to its team', async () => {
  const { hub, before } = await settled()
  hub.repos.get('product-api-refunds')!.license = null
  const after = await run(hub, folderWith(), { before: before.seen })
  assert.deepEqual(after.said.filter(line => line.includes('licence')).map(line => line.slice(0, 41)), ['To know (checkout): product-api-refunds has no licence'.slice(0, 41)])
  // A picture from before we looked at licences says nothing about them.
  const older = { ...after.seen, repositories: after.seen.repositories.map(({ licence: _, ...rest }) => rest) } as unknown as typeof after.seen
  assert.ok(!(await run(hub, folderWith(), { write: false, seen: older })).said.join().includes('licence'))
})

test('payouts changes team', async () => {
  const { hub, before } = await settled()
  const ours = hub.issue('product-api-payouts', 'marta-nowak')
  hub.person(99, 'a-stranger')
  hub.issue('product-api-payouts', 'a-stranger')
  hub.issue('product-api-payouts', 'pavedroads-pave-approval[bot]', { labels: ['alarm'] })
  const after = await run(hub, folderWith({ 'repositories.yaml': repositories.replace('product-api-payouts: settlement', 'product-api-payouts: checkout') }), { before: before.seen })
  assert.ok(after.good)
  assert.deepEqual(Object.fromEntries(hub.repos.get('product-api-payouts')!.teams), { checkout: 'push' })
  assert.deepEqual(hub.boards.find(board => board.title === 'Checkout')!.cards, [ours.node_id], 'its open issues go along, an alarm and a stranger\'s do not')
})

test('refunds ends', async () => {
  const { hub, before } = await settled()
  const files = { 'repositories.yaml': repositories.replace('product-api-refunds: checkout', 'product-api-refunds: {team: checkout, retired: 2026-12-25}') }
  const after = await run(hub, folderWith(files), { before: before.seen })
  assert.equal(hub.repos.get('product-api-refunds')!.archived, true)
  assert.ok(after.good, after.said.join('\n'))
  hub.changes.length = 0
  await run(hub, folderWith(files), { before: after.seen })
  assert.deepEqual(hub.done, [])
  assert.ok(hub.repos.has('product-api-refunds'), 'nothing is ever deleted')
})

test('An owner deletes a repository: no empty one takes its place, and Security hears of it until it is back', async () => {
  const { hub, before } = await settled(), wiki = hub.repos.get('team-checkout')!, app = hub.repos.get('product-api-refunds')!
  hub.repos.delete('team-checkout')
  hub.repos.delete('product-api-refunds')
  let last = before
  for (const turn of ['first', 'second']) {
    last = await run(hub, folderWith(), { before: last.seen })
    assert.equal(last.good, false, turn)
    for (const name of ['team-checkout', 'product-api-refunds']) assert.ok(last.details.some(line => line.startsWith(`For Security: ${name} was on GitHub, and is not there any more.`)), `${turn}: ${name}`)
    assert.ok(!hub.repos.has('product-api-refunds') && !hub.repos.has('team-checkout'), `${turn}: an empty one would hide the loss`)
  }
  // An owner brings both back, without the right of the team. The next run gives it again.
  wiki.teams.clear()
  hub.repos.set('team-checkout', wiki).set('product-api-refunds', app)
  const back = await run(hub, folderWith(), { before: last.seen })
  assert.ok(back.good, back.said.join('\n'))
  assert.deepEqual(Object.fromEntries(wiki.teams), { checkout: 'push', 'checkout-product': 'push' })
})

test('An owner gives a repository another name with a click: nothing takes over the old address', async () => {
  const { hub, before } = await settled(), it = hub.repos.get('product-api-refunds')!
  hub.repos.delete('product-api-refunds')
  hub.repos.set('refunds-old', Object.assign(it, { name: 'refunds-old' }))
  const after = await run(hub, folderWith(), { before: before.seen })
  assert.equal(after.good, false)
  assert.ok(!hub.repos.has('product-api-refunds'))
  assert.ok(after.said.some(line => line.includes('product-api-refunds was on GitHub, and is not there any more')))
})

test('a repository that somebody made read-only with a click is told, and nothing else in it changes', async () => {
  const { hub, before } = await settled()
  Object.assign(hub.repos.get('product-api-refunds')!, { archived: true, has_wiki: true })
  const after = await run(hub, folderWith(), { before: before.seen })
  assert.equal(after.good, false)
  assert.ok(after.said.some(line => line.includes('product-api-refunds is read-only on GitHub, but its line does not say that it ended')))
  assert.deepEqual(hub.done, [])
})

test('once a team is in, the rules are left to settings.yml, so that two programs never mend one thing at once', async () => {
  const { hub, before } = await settled(), it = hub.repos.get('product-api-refunds')!
  it.rulesets.length = 0
  it.policies.length = 0
  await run(hub, folderWith(), { before: before.seen })
  assert.equal(hub.done.length, 0)
  // Another team gets in only behind the rules.
  await run(hub, folderWith({ 'repositories.yaml': repositories.replace('product-api-refunds: checkout', 'product-api-refunds: merchants') }), { before: before.seen })
  assert.deepEqual(hub.done.filter(line => line.startsWith('POST') || line.startsWith('PUT')), ['POST /repos/pavedroads/product-api-refunds/rulesets', 'POST /repos/pavedroads/product-api-refunds/rulesets', 'POST /repos/pavedroads/product-api-refunds/rulesets', 'POST /repos/pavedroads/product-api-refunds/actions/policies', 'PUT /orgs/pavedroads/teams/merchants/repos/pavedroads/product-api-refunds'])
})

test('one that has ended and was deleted is told once', async () => {
  const files = { 'repositories.yaml': repositories.replace('product-api-refunds: checkout', 'product-api-refunds: {team: checkout, retired: 2026-12-25}') }, { hub, before } = await settled(files)
  hub.repos.delete('product-api-refunds')
  const told = await run(hub, folderWith(files), { before: before.seen })
  assert.equal(told.good, false)
  assert.ok(told.said.some(line => line.includes('product-api-refunds has ended, and should still be there to read')))
  assert.ok((await run(hub, folderWith(files), { before: forEverybody(told.seen, folderWith(files)) })).good)
})

test('A team gets a new name: its wiki, its board and its people go along, and nothing is made a second time', async () => {
  const { hub, before } = await settled(), board = hub.boards.find(one => one.title === 'Settlement')!
  hub.repos.get('team-settlement')!.commits.push('a page of the team')
  const books = { 'teams/settlement.yaml': null, 'teams/books.yaml': FILES['teams/settlement.yaml']!.replace('name: settlement', 'name: books\nwas: settlement') }
  for (const line of ['team-settlement: settlement', 'team-books: books']) {
    const folder = folderWith({ ...books, 'repositories.yaml': repositories.replace('team-settlement: settlement', line) }), after = await run(hub, folder, { before: before.seen })
    assert.ok(after.good, after.said.join('\n'))
    assert.ok(!hub.done.includes('POST /orgs/pavedroads/repos'), line)
    assert.ok(!hub.repos.has('team-settlement'), line)
    assert.deepEqual(hub.repos.get('team-books')!.commits, ['Initial commit', 'a page of the team'])
    assert.match(hub.repos.get('team-books')!.description, /^Books: Keeps the books\./)
    assert.deepEqual(Object.fromEntries(hub.repos.get('team-books')!.teams), { books: 'push' })
    assert.deepEqual([board.title, inTeam(hub, 'books').length, hub.boards.length], ['Books', 3, 6])
    const next = await run(hub, folder, { before: after.seen })
    assert.ok(next.said.includes('Nothing to change: GitHub is as the files say.'), next.said.join('\n'))
  }
})

test('a wiki that was gone before its team got a new name is not made again either', async () => {
  const { hub, before } = await settled()
  hub.repos.delete('team-settlement')
  const after = await run(hub, folderWith({ 'teams/settlement.yaml': null, 'teams/books.yaml': FILES['teams/settlement.yaml']!.replace('name: settlement', 'name: books\nwas: settlement') }), { before: before.seen })
  assert.ok(after.said.some(line => line.includes('team-settlement was on GitHub, and is not there any more')))
  assert.ok(!hub.repos.has('team-books'))
})

test('nothing is left of the last look: nobody loses anything, no repository is made, and the run ends badly', async () => {
  const { hub } = await settled()
  hub.repos.delete('product-api-refunds')
  const files = { 'teams/checkout.yaml': FILES['teams/checkout.yaml']!.replace('  leila-haddad: engineer\n', '') }, blind = await run(hub, folderWith(files), { lost: true })
  assert.equal(blind.good, false)
  assert.ok(blind.said.some(line => line.includes('Nothing is left of what the last run saw')))
  assert.ok(inTeam(hub, 'checkout').includes('leila-haddad') && !hub.repos.has('product-api-refunds'))
  // The next one knows again what was there.
  const next = await run(hub, folderWith(files), { before: blind.seen })
  assert.ok(!inTeam(hub, 'checkout').includes('leila-haddad') && !hub.repos.has('product-api-refunds'))
  assert.ok(next.said.some(line => line.includes('product-api-refunds was on GitHub, and is not there any more')))
})

test('in platform-deployments only Pave writes', async () => {
  const { hub } = await settled()
  assert.deepEqual(Object.fromEntries(hub.repos.get('platform-deployments')!.teams), { platform: 'pull' })
})

test('a repository is set again after a click', async () => {
  const { hub, before } = await settled()
  Object.assign(hub.repos.get('product-api-refunds')!, { allow_merge_commit: true, default_branch: 'other' })
  await run(hub, folderWith(), { before: before.seen })
  assert.deepEqual([hub.repos.get('product-api-refunds')!.allow_merge_commit, hub.repos.get('product-api-refunds')!.default_branch], [false, 'main'])
})

test('a private repository gets no rules on the Free plan, and nobody makes it public by a program', async () => {
  const files = { 'repositories.yaml': `${repositories}security-scanning-results: {team: security, visibility: private}\n` }, hub = github()
  hub.repo('security-scanning-results', { private: true })
  const first = await run(hub, folderWith(files))
  assert.ok(first.good, first.said.join('\n'))
  assert.deepEqual(Object.fromEntries(hub.repos.get('security-scanning-results')!.teams), { security: 'push' })
  const opened = await run(hub, folderWith({ 'repositories.yaml': `${repositories}security-scanning-results: security\n` }), { before: first.seen })
  assert.equal(hub.repos.get('security-scanning-results')!.private, true)
  assert.equal(opened.good, false)
})

test('GitHub says yes and changes nothing: the run says so', async () => {
  const { hub, before } = await settled()
  hub.repos.get('product-api-refunds')!.has_wiki = true
  hub.trouble.push({ method: 'PATCH', path: /repos\/pavedroads\/product-api-refunds$/, answer: { status: 200, body: {} } })
  const after = await run(hub, folderWith(), { before: before.seen })
  assert.equal(after.good, false)
  assert.ok(after.said.some(line => line.startsWith('GitHub said yes to these, and they are not so')))
})

test('the tests leave no folder behind, also when one of them breaks off', () => {
  const place = newFolder(), text = `const { folderWith } = await import(${JSON.stringify(join(import.meta.dirname, 'company.ts'))}); folderWith(); folderWith(); throw new Error('breaks off')`
  const { status, stderr } = spawnSync(process.execPath, ['--input-type=module', '-e', text], { env: { ...process.env, TMPDIR: place }, encoding: 'utf8' })
  assert.match(stderr, /breaks off/)
  assert.equal(status, 1)
  assert.deepEqual(readdirSync(place).filter(name => name.startsWith('org-')), [])
})
