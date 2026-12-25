import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readOrg } from '../programs/files.ts'
import { fromPave, withoutStrangers } from '../programs/people.ts'
import { plan } from '../programs/plan.ts'
import { FILES, folderWith, github, inTeam, run, settled } from './company.ts'

const teamFile = (name: string, from: string, to: string) => ({ [`teams/${name}.yaml`]: FILES[`teams/${name}.yaml`]!.replace(from, to) })

test('the first run only adds, and the next one finds nothing to change', async () => {
  const hub = github()
  hub.person(99, 'somebody-else', 'member')
  const first = await run(hub, folderWith())
  assert.deepEqual(first.failed, [])
  assert.ok(first.good, first.said.join('\n'))
  assert.ok(hub.members.has(99), 'the first run takes nobody out')
  assert.ok(!hub.done.some(line => line.startsWith('DELETE')))
  assert.deepEqual(inTeam(hub, 'checkout'), ['leila-haddad', 'owen-price', 'sofia-marques', 'yuki-tanaka'])
  hub.changes.length = 0
  const second = await run(hub, folderWith(), { before: first.seen, onlyAdd: true })
  assert.deepEqual(hub.done, [])
  assert.ok(second.said.some(line => line.startsWith('Nothing to change')))
})

test('what happens between the two looks of a run is not lost for the next one', async () => {
  const hub = github(), changes: string[] = []
  const { seen } = await run(hub, folderWith(), { fetch: async (input, init) => {
    if (init?.method === 'PUT') { changes.push(new Date().toISOString()); if (changes.length === 1) await new Promise(done => setTimeout(done, 5)) }
    return hub.fetch(input, init)
  } })
  assert.ok(seen.at <= changes[0]!, 'the next run goes on from before the first change')
})

test('without --write nothing is changed, and every line says what would be', async () => {
  const hub = github(), look = await run(hub, folderWith(), { write: false })
  assert.deepEqual(hub.done, [])
  assert.equal(look.said[0], 'Would change on GitHub:')
  assert.ok(look.said.includes('  leila-haddad joins checkout'))
})

test('one team at a time', async () => {
  const hub = github()
  await run(hub, folderWith(), { only: ['merchants'] })
  assert.deepEqual([...hub.teams.keys()], ['merchants'])
  assert.deepEqual(hub.boards.map(board => board.title), ['Template', 'Merchants'])
})

test('Added by hand', async () => {
  const { hub, before } = await settled()
  hub.person(99, 'somebody-else', 'member')
  hub.teams.get('checkout')!.people.set(99, 'member')
  const after = await run(hub, folderWith(), { before: before.seen })
  assert.ok(!inTeam(hub, 'checkout').includes('somebody-else'))
  assert.ok(!hub.members.has(99), 'whoever has no number is not in the organisation')
  assert.ok(after.details.some(line => line === 'somebody-else was in checkout without a line.'), 'Security reads who it was')
  assert.ok(!after.said.join('\n').includes('somebody-else'), 'and strangers do not')
})

test('Ben pushes to refunds', async () => {
  const { hub } = await settled()
  assert.deepEqual(inTeam(hub, 'checkout-product'), ['ben-whitfield'])
  assert.ok(!inTeam(hub, 'checkout').includes('ben-whitfield'))
  assert.deepEqual(Object.fromEntries(hub.repos.get('refunds')!.teams), { checkout: 'push' })
  assert.deepEqual(Object.fromEntries(hub.repos.get('team-checkout')!.teams), { checkout: 'push', 'checkout-product': 'push' })
  assert.deepEqual(Object.fromEntries(hub.boards.find(board => board.title === 'Checkout')!.shared), { checkout: 'WRITER', 'checkout-product': 'WRITER' })
})

test('Owen joins Checkout', async () => {
  const { hub, before } = await settled({ ...teamFile('checkout', '  owen-price: engineer\n', ''), 'accounts.yaml': FILES['accounts.yaml']!.replace('owen-price: 14\n', '') })
  hub.members.delete(14)
  const folder = folderWith(), joined = await run(hub, folder, { before: before.seen })
  assert.equal(hub.done.filter(line => line.includes('invitations')).length, 1)
  const invited = hub.changes.find(change => change.path.endsWith('/invitations'))!
  assert.deepEqual(invited.body, { invitee_id: 14, role: 'direct_member', team_ids: [hub.teams.get('checkout')!.id] })
  // One invitation, and not one more while it waits.
  hub.changes.length = 0
  const waits = await run(hub, folder, { before: joined.seen })
  assert.ok(!hub.done.some(line => line.includes('invitations')))
  // It ended after seven days: whoever asked is told, and only Pave can send a new one.
  hub.failed.push(...hub.invitations.splice(0))
  hub.teams.get('checkout')!.waiting.length = 0
  const ended = await run(hub, folder, { before: waits.seen })
  assert.ok(ended.said.some(line => line.includes('The invitation of owen-price ended after 7 days')))
  assert.ok(!hub.done.some(line => line.includes('invitations')))
  await run(hub, folder, { before: waits.seen, fromPave: { again: ['owen-price'] } })
  assert.ok(hub.done.some(line => line.includes('invitations')))
})

test('a stranger who took over an old name gets nothing', async () => {
  const { hub, before } = await settled()
  hub.users.set(13, 'leila-h')          // Leila has a new name, and somebody else took the old one
  hub.person(99, 'leila-haddad')
  const after = await run(hub, folderWith(), { before: before.seen })
  assert.deepEqual(hub.done, [], 'the number is right, so nothing changes')
  assert.ok(after.said.some(line => line.includes('leila-haddad has another name on GitHub now')))
  assert.ok(!hub.members.has(99))
})

test('somebody in no team yet comes in, and gets nothing but the door', async () => {
  const { hub, before } = await settled()
  hub.person(88, 'nora-lind')
  await run(hub, folderWith({ 'accounts.yaml': `${FILES['accounts.yaml']}nora-lind: 88\n` }), { before: before.seen })
  assert.deepEqual(hub.changes.map(change => change.body).filter(body => body?.invitee_id), [{ invitee_id: 88, role: 'direct_member', team_ids: [] }])
})

test('Leila moves to Settlement', async () => {
  const { hub, before } = await settled()
  const after = await run(hub, folderWith({ ...teamFile('checkout', '  leila-haddad: engineer\n', ''), ...teamFile('settlement', 'members:\n', 'members:\n  leila-haddad: engineer\n') }), { before: before.seen })
  assert.ok(after.good, after.said.join('\n'))
  assert.deepEqual(hub.done, ['DELETE /orgs/pavedroads/teams/checkout/memberships/leila-haddad', 'PUT /orgs/pavedroads/teams/settlement/memberships/leila-haddad'], 'access ends first')
  assert.ok(inTeam(hub, 'settlement').includes('leila-haddad'))
  assert.ok(!inTeam(hub, 'checkout').includes('leila-haddad'))
  assert.ok(hub.members.has(13))
})

test('somebody who is away keeps the place until the first day back', async () => {
  const { hub, before } = await settled()
  const away = folderWith(teamFile('checkout', 'leila-haddad: engineer', 'leila-haddad: {role: engineer, away: 2027-01-04}'))
  const gone = await run(hub, away, { before: before.seen })
  assert.ok(!inTeam(hub, 'checkout').includes('leila-haddad'))
  await run(hub, away, { before: gone.seen, today: '2027-01-04' })
  assert.ok(inTeam(hub, 'checkout').includes('leila-haddad'))
})

test('whoever loses the number leaves the organisation', async () => {
  const { hub, before } = await settled()
  await run(hub, folderWith({ ...teamFile('checkout', '  owen-price: engineer\n', ''), 'accounts.yaml': FILES['accounts.yaml']!.replace('owen-price: 14\n', '') }), { before: before.seen })
  assert.ok(!hub.members.has(14))
})

test('with --keep-members nobody is put out of the organisation, and every right still ends', async () => {
  const { hub, before } = await settled(), files = { ...teamFile('checkout', '  owen-price: engineer\n', ''), 'accounts.yaml': FILES['accounts.yaml']!.replace('owen-price: 14\n', '') }
  const after = await run(hub, folderWith(files), { before: before.seen, keepMembers: true })
  assert.ok(!inTeam(hub, 'checkout').includes('owen-price'))
  assert.ok(hub.members.has(14))
  assert.deepEqual(after.held.map(change => change.do.kind), ['put person out'])
})

test('Three at once', async () => {
  const { hub, before } = await settled()
  const folder = folderWith({ 'teams/checkout.yaml': FILES['teams/checkout.yaml']!.replace(/ {2}(yuki-tanaka|leila-haddad|owen-price).*\n/g, '') })
  const stopped = await run(hub, folder, { before: before.seen })
  assert.deepEqual(inTeam(hub, 'checkout'), ['leila-haddad', 'owen-price', 'sofia-marques', 'yuki-tanaka'])
  assert.equal(stopped.good, false)
  assert.ok(stopped.said.some(line => line.includes('Nobody was taken out: 3 people would lose their access at once')))
  assert.ok(stopped.details.some(line => ['leila-haddad', 'owen-price', 'yuki-tanaka'].every(name => line.includes(name))), 'Security reads who and why')
  // Security agrees to all three, and exactly those go.
  await run(hub, folder, { before: stopped.seen, fromPave: { goOn: ['yuki-tanaka', 'leila-haddad', 'owen-price'] } })
  assert.deepEqual(inTeam(hub, 'checkout'), ['sofia-marques'])
})

test('three people from three teams stop the check too, two do not', async () => {
  const { hub, before } = await settled()
  const two = { ...teamFile('checkout', '  owen-price: engineer\n', ''), ...teamFile('settlement', '  chloe-dubois: engineer\n', '') }
  const stopped = await run(hub, folderWith({ ...two, ...teamFile('platform', '  mateo-ruiz: platform\n', '') }), { before: before.seen })
  assert.ok(stopped.said.some(line => line.includes('Nobody was taken out: 3 people would lose their access at once')))
  assert.deepEqual([inTeam(hub, 'checkout').length, inTeam(hub, 'settlement').length, inTeam(hub, 'platform').length], [4, 3, 3])
  await run(hub, folderWith(two), { before: before.seen })
  assert.deepEqual([inTeam(hub, 'checkout').length, inTeam(hub, 'settlement').length], [3, 2])
})

test('a "go on" that the App pave did not send is refused', () => {
  const payload = JSON.stringify({ goOn: ['owen-price', 7], inviteAgain: ['yuki-tanaka'] })
  assert.deepEqual(fromPave('pavedroads-pave[bot]', payload), { goOn: ['owen-price'], again: ['yuki-tanaka'] })
  for (const sender of ['tom-okafor', 'pavedroads-pave', 'pavedroads-org-admin[bot]', '', undefined]) assert.deepEqual(fromPave(sender, payload), {})
  assert.deepEqual(fromPave('pavedroads-pave[bot]', 'null'), { goOn: [], again: [] })
})

test('half of a team stops too, one of two does not', async () => {
  const { hub, before } = await settled()
  const half = await run(hub, folderWith({ 'teams/checkout.yaml': FILES['teams/checkout.yaml']!.replace(/ {2}(leila-haddad|owen-price).*\n/g, '') }), { before: before.seen })
  assert.ok(half.said.some(line => line.includes('half of checkout')))
  assert.equal(inTeam(hub, 'checkout').length, 4)
  await run(hub, folderWith(teamFile('security', '  daniel-cho: security\n', '')), { before: before.seen })
  assert.deepEqual(inTeam(hub, 'security'), ['amara-mensah'])
})

test('a file that nobody can read costs nobody their access', async () => {
  const { hub, before } = await settled()
  const after = await run(hub, folderWith({ 'teams/checkout.yaml': 'name: checkout\nmembers:\n\tleila-haddad: engineer\n', ...teamFile('merchants', 'members:\n', 'members:\n  leila-haddad: engineer\n') }), { before: before.seen })
  assert.equal(inTeam(hub, 'checkout').length, 4)
  assert.ok(inTeam(hub, 'merchants').includes('leila-haddad'), 'a change in another file still takes effect')
  assert.equal(after.good, false)
  const empty = await run(hub, folderWith({ 'teams/checkout.yaml': '' }), { before: before.seen })
  assert.equal(inTeam(hub, 'checkout').length, 4)
  assert.ok(empty.said.some(line => line.includes('This file names nobody')))
  await assert.rejects(run(hub, folderWith({ 'accounts.yaml': '# nobody\n' }), { before: before.seen }), /nothing happens/)
})

test('half an answer takes nobody out', async () => {
  const { hub, before } = await settled()
  hub.pageSize = 4
  hub.trouble.push({ path: /\/orgs\/pavedroads\/members\?.*page=3/, answer: { status: 502 } }, ...Array(3).fill({ path: /\/orgs\/pavedroads\/members\?.*page=3/, answer: 'cut off' }))
  await assert.rejects(run(hub, folderWith(), { before: before.seen }), /breaks off|502/)
  assert.deepEqual(hub.done, [])
})

test('nobody is a maintainer, but an owner shows as one', async () => {
  const { hub, before } = await settled()
  hub.teams.get('checkout')!.people.set(12, 'maintainer')
  const after = await run(hub, folderWith(), { before: before.seen })
  assert.equal(hub.teams.get('checkout')!.people.get(12), 'member')
  assert.ok(after.said.some(line => line.includes('yuki-tanaka is an ordinary member of checkout again')))
  assert.ok(!after.said.some(line => line.includes('tom-okafor')))
})

test('whoever plays an invented person gets that person\'s access, and nobody is invited for the others', async () => {
  const hub = github()
  await run(hub, folderWith({ 'teams/checkout.yaml': FILES['teams/checkout.yaml']!.replace('members:', 'invented: true\nmembers:').replace('leila-haddad: engineer', 'leila-haddad: {role: engineer, playedBy: priya-nair}') }))
  assert.deepEqual(inTeam(hub, 'checkout'), ['priya-nair'])
  assert.ok(!hub.done.some(line => line.includes('invitations')))
})

test('a guest is a member in no team until the last day, and gone the day after', async () => {
  const files = { 'accounts.yaml': `${FILES['accounts.yaml']}an-auditor: 77\n`, 'guests.yaml': 'an-auditor: {reason: yearly audit, until: 2027-01-20}\n' }
  const { hub, before } = await settled()
  hub.person(77, 'an-auditor')
  const invited = await run(hub, folderWith(files), { before: before.seen })
  assert.deepEqual(hub.changes.find(change => change.path.endsWith('/invitations'))!.body, { invitee_id: 77, role: 'direct_member', team_ids: [] })
  hub.invitations.length = 0
  hub.members.set(77, 'member')
  const last = await run(hub, folderWith(files), { before: invited.seen, today: '2027-01-20' })
  assert.ok(hub.members.has(77))
  await run(hub, folderWith(files), { before: last.seen, today: '2027-01-21' })
  assert.ok(!hub.members.has(77))
})

test('A third owner', async () => {
  const { hub, before } = await settled()
  hub.members.set(42, 'admin')
  const after = await run(hub, folderWith(), { before: before.seen })
  assert.equal(after.good, false, 'a run that ends badly is an alarm')
  assert.ok(after.said.some(line => line.includes('An owner of the organisation has no line in strong-accounts.yaml')))
  assert.equal(hub.members.get(42), 'admin', 'the account keeps its right')
  hub.person(99, 'somebody-else', 'admin')
  const stranger = await run(hub, folderWith(), { before: before.seen })
  assert.ok(hub.members.has(99), 'a program never puts an owner out, not even one without a line')
  assert.ok(stranger.details.some(line => line.includes('somebody-else is an owner without a line')))
  hub.members.delete(99)
  hub.members.set(42, 'member')
  hub.members.set(2, 'member')
  const missing = await run(hub, folderWith(), { before: before.seen })
  assert.ok(missing.said.some(line => line.includes('amara-mensah stands in strong-accounts.yaml as an owner')))
})

test('what a run keeps names nobody who is not in our files', async () => {
  const { hub } = await settled()
  hub.person(99, 'somebody-else', 'member')
  hub.teams.get('checkout')!.people.set(99, 'member')
  hub.repos.get('refunds')!.people.set(99, 'admin')
  hub.invitations.push({ login: 'one-more' })
  hub.repo('hidden-thing', { private: true })
  const { seen } = await run(hub, folderWith(), { write: false }), kept = JSON.stringify(withoutStrangers(seen, readOrg(folderWith()).org))
  assert.ok(JSON.stringify(seen).includes('somebody-else'))
  for (const word of ['somebody-else', 'one-more', 'hidden-thing']) assert.ok(!kept.includes(word), word)
})

test('below a pull request stands what it would change, and a merge does exactly that', async () => {
  const { hub, before } = await settled()
  const kept = withoutStrangers(before.seen, readOrg(folderWith()).org)
  const folder = folderWith({ ...teamFile('checkout', '  leila-haddad: engineer\n', ''), ...teamFile('settlement', 'members:\n', 'members:\n  leila-haddad: engineer\n') })
  const text = await plan(folder, kept), lines = text.split('\n').filter(line => line.startsWith('  ')).map(line => line.trim())
  assert.deepEqual(lines, ['leila-haddad leaves checkout', 'leila-haddad joins settlement'])
  const merged = await run(hub, folder, { before: before.seen })
  assert.deepEqual(merged.said.filter(line => line.startsWith('  done: ') && !line.includes('Share board')).map(line => line.slice(8)), lines)
  assert.match(await plan(folder, undefined), /no run has looked at GitHub/)
})
