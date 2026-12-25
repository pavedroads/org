import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { forEverybody, fromPave } from '../programs/people.ts'
import { plan } from '../programs/plan.ts'
import type { Seen } from '../programs/seen.ts'
import { FILES, folderWith, github, inTeam, run, settled, type Files } from './company.ts'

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
  assert.deepEqual(Object.fromEntries(hub.repos.get('product-api-refunds')!.teams), { checkout: 'push' })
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
  await run(hub, folder, { before: waits.seen, yes: { again: ['owen-price'] } })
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

test('with --keep-members whoever has no line at all is left to an owner, every right still ends, and every run ends badly until it is done', async () => {
  const { hub, before } = await settled(), files = { ...teamFile('checkout', '  owen-price: engineer\n', ''), 'accounts.yaml': FILES['accounts.yaml']!.replace('owen-price: 14\n', '') }
  const after = await run(hub, folderWith(files), { before: before.seen, keepMembers: true })
  assert.ok(!inTeam(hub, 'checkout').includes('owen-price'))
  assert.ok(hub.members.has(14))
  assert.deepEqual(after.held.map(change => change.do.kind), ['put person out'])
  assert.equal(after.good, false)
  assert.ok(after.said.some(line => line.includes('The last step is left for 1 account that has no line here any more. An owner takes it out by hand')))
  assert.ok(after.details.some(line => line.startsWith('For Security: Without a line, and still in the organisation: owen-price.')), 'Security reads who it is')
  assert.ok(!after.said.join('\n').includes('owen-price is'), 'and strangers do not')
  hub.members.delete(14)
  assert.ok((await run(hub, folderWith(files), { before: after.seen, keepMembers: true })).good)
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
  await run(hub, folder, { before: stopped.seen, yes: { goOn: ['yuki-tanaka', 'leila-haddad', 'owen-price'] } })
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
  // The way people.yml runs: --keep-members holds back only somebody without a line, and a guest has one.
  const last = await run(hub, folderWith(files), { before: invited.seen, today: '2027-01-20', keepMembers: true })
  assert.ok(hub.members.has(77))
  const gone = await run(hub, folderWith(files), { before: last.seen, today: '2027-01-21', keepMembers: true })
  assert.ok(!hub.members.has(77))
  assert.ok(gone.good, gone.said.join('\n'))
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
  hub.repos.get('product-api-refunds')!.people.set(99, 'admin')
  hub.invitations.push({ login: 'one-more' })
  hub.repo('hidden-thing', { private: true })
  // Boards and teams that are none of ours: one of a member, and one with a name that says too much.
  hub.board('Break-in at a customer', { creator: 'leila-haddad', shortDescription: 'who, and what they took' })
  const theirs = hub.team('break-in-team', [99], 'Looks into the break-in. Board 1.')
  hub.repos.get('product-api-refunds')!.teams.set(theirs.slug, 'push')
  hub.users.set(13, 'a-new-name-of-leila')
  hub.members.delete(13)
  const { seen } = await run(hub, folderWith(), { write: false }), kept = JSON.stringify(forEverybody(seen, folderWith()))
  assert.ok(JSON.stringify(seen).includes('somebody-else'))
  for (const word of ['somebody-else', 'one-more', 'hidden-thing', 'reak-in', 'took', theirs.node_id, 'PVT_7', 'a-new-name']) assert.ok(JSON.stringify(seen).includes(word) && !kept.includes(word), word)
  // What the list below a pull request needs is still there: ours by name, the others as a number.
  const { boards, teams } = JSON.parse(kept) as Seen
  assert.deepEqual([boards.length, boards.filter(board => board.title).length, teams.length], [7, 6, 8])
  assert.ok((await plan(folderWith(), JSON.parse(kept))).includes('1 board belongs to no team'))
})

test('whoever has to know something reads it in the news: Security, Platform and the team', async () => {
  const files = { 'accounts.yaml': `${FILES['accounts.yaml']}new-one: 77\n` }, { hub, before } = await settled()
  hub.person(77, 'new-one')
  hub.failed.push({ login: 'new-one' })                                                                  // an invitation that ended without a yes
  hub.users.set(13, 'a-new-name')                                                                        // an account with another name
  hub.repos.get('product-api-payouts')!.license = null
  hub.boards[0]!.columns = ['Inbox', 'Done']                                                             // somebody changed the template
  const { details } = await run(hub, folderWith(files), { before: before.seen })
  for (const start of ['For Security: The invitation of new-one ended', 'For Security: leila-haddad has another name on GitHub now', 'For Settlement: product-api-payouts has no licence', 'For Security: Not open to everybody', 'For Platform: The template has the columns Inbox, Done']) {
    assert.equal(details.filter(line => line.startsWith(start)).length, 1, start)
  }
})

test('a mistake in a list costs nobody their access', async () => {
  const { hub, before } = await settled()
  for (const files of [{ 'accounts.yaml': FILES['accounts.yaml']!.replace('owen-price: 14', 'owen-price: fourteen') }, { ...teamFile('checkout', '  leila-haddad: engineer\n', ''), 'guests.yaml': 'nobody-we-know: {reason: audit, until: 2027-01-01}\n' }, { 'repositories.yaml': FILES['repositories.yaml']!.replace('product-api-refunds: checkout', 'product-api-refunds: treasury') }] as Files[]) {
    const after = await run(hub, folderWith(files), { before: before.seen })
    assert.equal(after.good, false)
    assert.ok(!hub.done.some(line => line.startsWith('DELETE')), hub.done.join('\n'))
  }
  assert.equal(inTeam(hub, 'checkout').length, 4)
})

test('a run keeps what it saw, but not with a mistake in a list: then it did not look at everything', async () => {
  const { hub } = await settled()
  hub.team('a-team-made-by-hand')
  hub.board('Mine', { creator: 'leila-haddad' })
  // The program itself, as people.yml starts it: a mistake that only shows there has been live already.
  const before = await run(hub, folderWith(), { write: false }), program = join(import.meta.dirname, '../programs/people.ts')
  const keeps = (files: Files) => {
    const folder = folderWith(files), file = join(folder, 'kept.json')
    writeFileSync(join(folder, 'seen.json'), JSON.stringify(before.seen))
    const { stdout } = spawnSync(process.execPath, [program, '--seen', 'seen.json', '--before', 'seen.json', '--keep', file], { cwd: folder, encoding: 'utf8' })
    assert.match(stdout, /To know \(platform\): .*1 (board belongs|Mine)|Boards without a team: 7 Mine/)
    assert.ok(!/before initialization|TypeError/.test(stdout), stdout)
    const text = existsSync(file) ? readFileSync(file, 'utf8') : '{}'
    assert.ok(!/by-hand|Mine/.test(text))
    return (JSON.parse(text) as Seen).known?.length
  }
  assert.equal(keeps({}), 10)
  assert.equal(keeps({ 'accounts.yaml': FILES['accounts.yaml']!.replace('owen-price: 14', 'owen-price: fourteen') }), undefined)
})

test('an owner by hand: the names go in with the command, and a run that writes needs the last look', () => {
  const program = join(import.meta.dirname, '../programs/people.ts')
  const { stdout, status } = spawnSync(process.execPath, [program, '--write', '--go-on', 'leila-haddad'], { encoding: 'utf8', cwd: folderWith(), env: { ...process.env, GH_TOKEN: '' } })
  assert.match(stdout, /First fetch what the last run saw.*sh programs\/last-seen.sh last/)
  assert.equal(status, 1)
})

test('below a pull request stands what it would change, and a merge does exactly that', async () => {
  const { hub, before } = await settled()
  const kept = forEverybody(before.seen, folderWith())
  const folder = folderWith({ ...teamFile('checkout', '  leila-haddad: engineer\n', ''), ...teamFile('settlement', 'members:\n', 'members:\n  leila-haddad: engineer\n') })
  const text = await plan(folder, kept), lines = text.split('\n').filter(line => line.startsWith('  ')).map(line => line.trim())
  assert.deepEqual(lines, ['leila-haddad leaves checkout', 'leila-haddad joins settlement'])
  const merged = await run(hub, folder, { before: before.seen })
  assert.deepEqual(merged.said.filter(line => line.startsWith('  done: ') && !line.includes('Share board')).map(line => line.slice(8)), lines)
  assert.match(await plan(folder, undefined), /no run has looked at GitHub/)
  // Four strokes in a file would end the box, and then the text could call somebody by name.
  const sly = await plan(folderWith(teamFile('checkout', 'leila-haddad: engineer', 'leila-haddad: "````\\n@everybody"')), kept)
  assert.ok(sly.includes("''''") && sly.split('````').length === 3, sly)
})
