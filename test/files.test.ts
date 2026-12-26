import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test } from 'node:test'
import { check, pageOf } from '../programs/check.ts'
import { comparedWithBefore, DOORS, readOrg } from '../programs/files.ts'
import { FILES, folderWith, TODAY, type Files } from './company.ts'

/** What the check says about these files, as "file:line: text". */
const said = (changes: Files) => readOrg(folderWith(changes), TODAY).problems.map(one => `${one.file}:${one.line}: ${one.text}`)
const only = (changes: Files, start: string, words: RegExp) => {
  const all = said(changes)
  assert.equal(all.length, 1, all.join('\n'))
  assert.ok(all[0]!.startsWith(start), all[0])
  assert.match(all[0]!, words)
}

/** The list of strong accounts with another line for one door. */
const door = (name: string, line: string) => ({ 'strong-accounts.yaml': FILES['strong-accounts.yaml']!.replace(new RegExp(`^${name}: .*$`, 'm'), `${name}: ${line}`) })

test('the company of the tests has no mistake', () => assert.deepEqual(said({}), []))

test('our own files have no mistake', () => {
  const { problems, org } = readOrg(join(import.meta.dirname, '..'))
  assert.deepEqual(problems, [])
  assert.equal(org.teams.size, 5)
})

test('Whose is it? The first word of each name says it', () => {
  const { org } = readOrg(join(import.meta.dirname, '..'))
  assert.deepEqual([...org.repositories.keys()].filter(name => !/^(company|platform|security|product|team)-/.test(name)), ['.github'])
})

test('Too long', () => {
  const guests = '# a comment\nan-auditor: {reason: yearly audit, until: 2027-02-08}\n', accounts = `${FILES['accounts.yaml']}an-auditor: 77\n`
  only({ 'accounts.yaml': accounts, 'guests.yaml': guests }, 'guests.yaml:2:', /30 days at most, so until 2027-01-24/)
  assert.deepEqual(said({ 'accounts.yaml': accounts, 'guests.yaml': guests.replace('2027-02-08', '2027-01-24') }), [])
})

test('Chloe can\'t take a week', () => {
  const rota = (from: string, first: string) => ({ 'rota.yaml': `2026-12-21: {first: chloe-dubois, second: elin-berg}\n${from}: {first: ${first}, second: mateo-ruiz}\n` })
  const swapped = readOrg(folderWith(rota('2027-01-04', 'ravi-shah')), TODAY)
  assert.deepEqual(swapped.problems, [])
  assert.deepEqual(swapped.org.rota.at(-1), { from: '2027-01-04', first: 'ravi-shah', second: 'mateo-ruiz' })
  only(rota('2027-01-05', 'ravi-shah'), 'rota.yaml:2:', /no Monday/)
  only(rota('2027-01-04', 'nobody-we-know'), 'rota.yaml:2:', /in no team/)
  only({ 'rota.yaml': '2026-12-21: {first: chloe-dubois}\n' }, 'rota.yaml:1:', /needs two names/)
  only(rota('2027-01-04', 'mateo-ruiz'), 'rota.yaml:2:', /second call to themselves/)
})

test('every mistake in a list is refused with its line', () => {
  const repositories = FILES['repositories.yaml']!, accounts = FILES['accounts.yaml']!
  only({ 'repositories.yaml': `${repositories}product-api-refunds: merchants\n` }, 'repositories.yaml:11:', /product-api-refunds stands in line 2 already/)
  only({ 'repositories.yaml': `${repositories}product-api-ledger: treasury\n` }, 'repositories.yaml:11:', /There is no team treasury/)
  only({ 'repositories.yaml': `${repositories}product-api-ledger: {team: settlement, visible: public}\n` }, 'repositories.yaml:11:', /visible is no word of this list/)
  only({ 'repositories.yaml': repositories.replace('team-checkout: checkout', 'team-checkout: merchants') }, 'repositories.yaml:6:', /the wiki of checkout/)
  only({ 'repositories.yaml': repositories.replace('product-api-refunds: checkout', 'product-api-refunds: {team: checkout, visibility: private}') }, 'repositories.yaml:2:', /product-api-refunds can't be private. Only security-scanning-results is/)
  assert.match(said({ 'accounts.yaml': accounts.replace('owen-price: 14', 'owen-price:') })[0]!, /^accounts.yaml:6: owen-price needs the number/)
  only({ 'accounts.yaml': `${accounts}somebody: 14\n` }, 'accounts.yaml:16:', /same number as owen-price/)
  only({ 'accounts.yaml': accounts.replace('owen-price: 14\n', '') }, 'teams/checkout.yaml:12:', /owen-price has no number in accounts.yaml/)
})

test('An old name is wanted again', () => {
  const read = (changes: Files) => readOrg(folderWith(changes), TODAY).org, repositories = FILES['repositories.yaml']!
  const ended = repositories.replace('product-api-refunds: checkout', 'product-api-refunds: {team: checkout, retired: 2026-01-31}')
  const [again] = comparedWithBefore(read({ 'repositories.yaml': ended }), read({}), repositories)
  assert.equal(`${again!.line}: ${again!.text}`, '2: product-api-refunds ended on 2026-01-31. A name is given once, so take another one.')
  const [gone] = comparedWithBefore(read({}), read({ 'repositories.yaml': repositories.replace('product-api-refunds: checkout\n', '') }), '')
  assert.match(gone!.text, /The line of product-api-refunds is gone. A repository is retired, never forgotten/)
  assert.deepEqual(comparedWithBefore(read({}), read({ 'repositories.yaml': ended }), ended), [])
  // The name of a team that has ended is given once too: the line of its wiki remembers it.
  only({ 'repositories.yaml': repositories.replace('team-merchants: merchants', 'team-merchants: {team: merchants, retired: 2026-01-31}') }, 'repositories.yaml:7:', /The name of a team is given once/)
})

test('a repository ends on the day itself, and the platform keeps what it stands on', () => {
  const ends = (name: string, day: string) => ({ 'repositories.yaml': FILES['repositories.yaml']!.replace(new RegExp(`^${name}: (.*)$`, 'm'), `${name}: {team: $1, retired: ${day}}`) })
  only(ends('product-api-refunds', '2027-03-31'), 'repositories.yaml:2:', /product-api-refunds becomes read-only as soon as this line is merged, so retired takes no day after today, 2026-12-25/)
  assert.deepEqual(said(ends('product-api-refunds', TODAY)), [])
  for (const name of ['company-org', 'platform-deployments']) only(ends(name, TODAY), 'repositories.yaml:', new RegExp(`The platform can't do without ${name}, so it can't end`))
})

test('a guest who has gone leaves with the number, or GitHub would invite them again', () => {
  const accounts = `${FILES['accounts.yaml']}an-auditor: 77\n`, read = (changes: Files) => readOrg(folderWith(changes), TODAY).org
  const before = read({ 'accounts.yaml': accounts, 'guests.yaml': 'an-auditor: {reason: yearly audit, until: 2027-01-20}\n' })
  assert.match(comparedWithBefore(before, read({ 'accounts.yaml': accounts }), '').map(one => one.text).join(), /^an-auditor is no guest any more, and still has a number here/)
  assert.deepEqual(comparedWithBefore(before, read({}), ''), [])
})

test('the check compares with how it was, and nobody plays a real person', () => {
  const gone = { 'repositories.yaml': FILES['repositories.yaml']!.replace('product-api-refunds: checkout\n', '') }
  assert.deepEqual(check(folderWith(gone), undefined, TODAY), [])
  assert.match(check(folderWith(gone), folderWith(), TODAY).map(one => one.text).join(), /^The line of product-api-refunds is gone/)
  only({ 'teams/checkout.yaml': FILES['teams/checkout.yaml']!.replace('leila-haddad: engineer', 'leila-haddad: {role: engineer, playedBy: priya-nair}') }, 'teams/checkout.yaml:11:', /leila-haddad is a real person, so nobody can play them/)
})

test('a no leads to a page of the handbook, at the address that opens', () => {
  const list = FILES['repositories.yaml']!, page = (now: string, before = list) => check(folderWith({ 'repositories.yaml': now }), folderWith({ 'repositories.yaml': before }), TODAY).map(one => pageOf(one).replace('https://pavedroads.github.io/company-handbook/no/', ''))
  assert.deepEqual(page(list, list.replace('product-api-refunds: checkout', 'product-api-refunds: {team: checkout, retired: 2026-01-31}')), ['name-is-taken/'])
  assert.deepEqual(page(list.replace('product-api-refunds: checkout', 'product-api-refunds: {team: checkout, teem: x}')), ['not-a-word/'], 'a line with a mistake is not gone')
  assert.deepEqual(page(`${list}product-service-loyalty: merchants\n`), ['name-does-not-fit/'])
})

test('every file in teams/ is read, or refused', () => {
  only({ 'teams/newteam.yml': FILES['teams/checkout.yaml']! }, 'teams/newteam.yml:1:', /Nobody reads this file. The file of a team ends in .yaml/)
})

test('a team is not called like a group of our sign-in', () => {
  for (const name of ['on-call', 'everyone', 'me-leila', 'checkout-approver', 'checkout-product']) {
    only({ [`teams/${name}.yaml`]: FILES['teams/merchants.yaml']!.replace('name: merchants', `name: ${name}`) }, `teams/${name}.yaml:3:`, /our sign-in has a group called like that/)
  }
})

test('a team with a new name keeps the old one, and old lines still work', () => {
  const treasury = { 'teams/settlement.yaml': null, 'teams/treasury.yaml': FILES['teams/settlement.yaml']!.replace('name: settlement', 'name: treasury\nwas: settlement') }
  const { org, problems } = readOrg(folderWith(treasury), TODAY)
  assert.deepEqual(problems, [])
  assert.equal(org.repositories.get('product-api-payouts')!.team, 'treasury')
  // Its wiki is the same repository, whatever its line says: the old name, the new one, or nothing.
  const { org: before } = readOrg(folderWith(), TODAY), line = 'team-settlement: settlement\n'
  for (const now of [line, 'team-settlement: treasury\n', 'team-treasury: treasury\n', '']) {
    const read = readOrg(folderWith({ ...treasury, 'repositories.yaml': FILES['repositories.yaml']!.replace(line, now) }), TODAY)
    assert.deepEqual([read.problems, comparedWithBefore(before, read.org, '')], [[], []], now)
    assert.deepEqual([...read.org.repositories.keys()].filter(name => /settlement|treasury/.test(name)), ['team-treasury'], now)
  }
  only({ 'teams/checkout.yaml': FILES['teams/checkout.yaml']!.replace('name: checkout', 'name: checkout\nwas: security') }, 'teams/checkout.yaml:4:', /security belongs to another team/)
})

test('Two names from one team', () => {
  only(door('key-services', '{platform: tom-okafor, security: mateo-ruiz}'), 'strong-accounts.yaml:4:', /mateo-ruiz is not from Security. One of the two has to be./)
})

test('somebody who has left, and a door that does not say who is missing, are refused', () => {
  const strong = (line: string) => door('key-services', line)
  const gone = { 'teams/security.yaml': FILES['teams/security.yaml']!.replace('  daniel-cho: security\n', '') }
  only({ ...gone, ...strong('{platform: tom-okafor, security: daniel-cho}') }, 'strong-accounts.yaml:4:', /daniel-cho is not from Security/)
  only(strong('{platform: tom-okafor}'), 'strong-accounts.yaml:4:', /needs two people.*Where one is missing, write: no second person/)
  assert.deepEqual(said(strong('{platform: tom-okafor, security: no second person}')), [])
  only(strong('{platform: no second person, security: no second person}'), 'strong-accounts.yaml:4:', /Nobody could open key-services/)
})

test('every strong door has its line', () => {
  for (const name of DOORS) only({ 'strong-accounts.yaml': FILES['strong-accounts.yaml']!.replace(new RegExp(`^${name}: .*\n`, 'm'), '') }, 'strong-accounts.yaml:1:', new RegExp(`The line for ${name} is missing`))
})

test('a second account belongs to somebody who is here', () => {
  only({ 'accounts.yaml': `${FILES['accounts.yaml']}tom-emergency: {number: 90, person: tom-okafo}\n` }, 'accounts.yaml:16:', /tom-emergency belongs to tom-okafo, and no account here has that name/)
})

test('one person behind two accounts is refused', () => {
  const teams = { 'teams/security.yaml': FILES['teams/security.yaml']!.replace('members:', 'invented: true\nmembers:').replace('amara-mensah: security', 'amara-mensah: {role: security, playedBy: tom-okafor}') }
  only({ ...teams, 'accounts.yaml': `${FILES['accounts.yaml']}tom-emergency: {number: 90, person: tom-okafor}\n`, 'strong-accounts.yaml': FILES['strong-accounts.yaml']!.replaceAll('amara-mensah', 'no second person').replace('tom-okafor, security: no second person', 'tom-emergency, security: tom-okafor') }, 'strong-accounts.yaml:1:', /One person stands behind both accounts/)
})

test('Mateo is to look after a secret store', () => {
  // The line comes before the right, and it names what the account opens and whose it is.
  only(door('secret-stores', '{platform: mateo-emergency, security: daniel-cho}'), 'strong-accounts.yaml:5:', /mateo-emergency has no number in accounts.yaml/)
  const { org, problems } = readOrg(folderWith({ 'accounts.yaml': `${FILES['accounts.yaml']}mateo-emergency: {number: 91, person: mateo-ruiz}\n`, ...door('secret-stores', '{platform: mateo-emergency, security: daniel-cho}') }), TODAY)
  assert.deepEqual(problems, [])
  assert.equal(org.accounts.get('mateo-emergency')!.person, 'mateo-ruiz')
})

test('Our demo today', () => {
  const { org } = readOrg(join(import.meta.dirname, '..'))
  assert.deepEqual(org.doors.map(door => door.door), ['github', 'approval-machine', 'clusters-machine', 'key-services', 'secret-stores', 'sign-in'])
  const real = new Set([...org.accounts.values()].map(account => account.person))
  if (real.size === 1) for (const door of org.doors) assert.ok([door.platform, door.security].includes('no second person'), door.door)
})

test('the line of a key is the right one, also in a long form and below a comment', async () => {
  const { lineOf } = await import('../programs/files.ts')
  const text = '# refunds: no\nmembers:\n  leila: engineer   # owen: here\n  owen: {role: product, away: 2027-01-01}\nowen: 1\n'
  assert.equal(lineOf(text, 'members', 'owen'), 4)
  assert.equal(lineOf(text, 'members', 'owen', 'away'), 4)
  assert.equal(lineOf(text, 'refunds'), 1)
})
