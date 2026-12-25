// The repository of an app is called app-<type>-<app>: what the check lets through, and what a run does with a line that says `was`.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { check } from '../programs/check.ts'
import { olderName, readYaml } from '../programs/files.ts'
import { forEverybody } from '../programs/people.ts'
import { plan } from '../programs/plan.ts'
import { FILES, folderWith, inTeam, run, settled, TODAY, type Files, type Run } from './company.ts'
import type { Repo, StandIn } from './github.ts'

const NEW = 'app-api-refunds: {team: checkout, was: refunds}'
/** The list with the new name of every app, like ours. */
const list = FILES['repositories.yaml']!.replaceAll(/^(app-[a-z]+-(\S+)): (\S+)/gm, '$1: {team: $3, was: $2}')
/** The same list, with these lines in place of the one of refunds. */
const refunds = (...lines: string[]): Files => ({ 'repositories.yaml': list.replace(`${NEW}\n`, lines.map(line => `${line}\n`).join('')) })
/** The files from before refunds got its new name. They are only compared with: as files of today the check refuses them. */
const BEFORE = refunds('refunds: checkout')

/** What the check says to a change from these files to those. Each no is one sentence. */
function no(now: Files, before: Files = BEFORE): string[] {
  const said = check(folderWith(now), folderWith(before), TODAY).map(one => one.text)
  for (const text of said) assert.match(text, /^[^.]+(\.yaml[^.]+)*\.$/, 'one sentence')
  return said
}

test('the words are those of specs, to the letter', () => {
  const words = (path: string) => readFileSync(join(import.meta.dirname, '..', path), 'utf8')
  assert.equal(words('programs/specs/words.js'), words('node_modules/@pavedroads/specs/words.js'))
})

/** GitHub, and what the last run saw, right before these repositories got their new names. No run makes that any more, because the check refuses such a list. */
const early = (...names: string[]) => earlyWith({ 'repositories.yaml': list }, names.length ? names : ['app-api-refunds'])
async function earlyWith(files: Files, names: string[]): ReturnType<typeof settled> {
  const { hub, before } = await settled(files)
  let seen = JSON.stringify(before.seen)
  for (const name of names) {
    const old = olderName(name)!
    hub.notYet(name, old)
    seen = seen.replaceAll(name, old)
  }
  return { hub, before: { ...before, seen: JSON.parse(seen) } }
}

test('Somebody writes the name of an app alone', () => {
  const said = (app: string, team: string) => `The repository of an app is called app-<type>-<app>, so write app-api-${app}: ${team}, or one of web, worker, job, custom in place of api.`
  // A new app, and one that nobody has given its new name. The files from before may still say it.
  assert.deepEqual(no(refunds(NEW, 'statements: merchants')), [said('statements', 'merchants')])
  assert.deepEqual(no(refunds(NEW, 'statements: {team: merchants, visibility: public}')), [said('statements', 'merchants')])
  assert.deepEqual(no(BEFORE), [said('refunds', 'checkout')])
  // Somebody gives an app its old name back.
  for (const line of ['refunds: checkout', 'refunds: {team: checkout, was: refunds}', 'refunds: {team: checkout, was: payouts}']) assert.deepEqual(no(refunds(line), refunds(NEW)), [said('refunds', 'checkout')], line)
  // What it says to write is right.
  assert.deepEqual(no(refunds(NEW, 'app-api-statements: merchants')), [])
})

test('a wrong line that somebody merges all the same makes no repository', async () => {
  const { hub, before } = await settled({ 'repositories.yaml': list }), after = await run(hub, folderWith(refunds(NEW, 'statements: merchants')), { before: before.seen })
  assert.equal(after.good, false, 'every run is red until the line is right')
  assert.deepEqual(hub.done, [])
})

test('a line with a new name is right, and the one before it is not gone', () => {
  for (const line of [NEW, NEW.replace('api', 'custom'), 'app-api-refunds: {team: merchants, was: refunds}', `app-api-refunds: {team: checkout, was: refunds, retired: ${TODAY}}`]) assert.deepEqual(no(refunds(line)), [], line)
  // A new app, and what a line may do once it has the new name.
  assert.deepEqual(no(refunds(NEW, 'app-job-statements: merchants'), refunds(NEW)), [])
  for (const line of [NEW, 'app-api-refunds: {team: merchants, was: refunds}', `app-api-refunds: {team: checkout, was: refunds, retired: ${TODAY}}`]) assert.deepEqual(no(refunds(line), refunds(NEW)), [], line)
})

test('Somebody wants the images of another app', () => {
  assert.deepEqual(no(refunds(NEW, 'app-api-evil: {team: merchants, was: refunds}')), ['was names the same app, so in the line of app-api-evil it can only be evil, and not refunds.'])
  assert.deepEqual(no(refunds(NEW, 'app-api-evil: {team: merchants, was: evil}')), ['There never was a repository evil here, so write app-api-evil: merchants.'])
})

test('One app, two repositories', () => {
  const taken = (app: string, line: string) => `${app} has a line already, ${line}, and a name is given once, so take this line out, or give a new app another name.`
  // Neither its name nor the one from before ever comes back: not as a line, not as an app of another type, and not after the app has ended.
  for (const mine of [NEW, `app-api-refunds: {team: checkout, was: refunds, retired: ${TODAY}}`]) for (const theirs of ['refunds: merchants', 'app-web-refunds: merchants', 'app-web-refunds: {team: checkout, was: refunds}']) {
    assert.deepEqual(no(refunds(mine, theirs), refunds(mine)), [taken('refunds', 'app-api-refunds')], theirs)
  }
})

test('a name that no app can have is refused, with the form that is right', () => {
  const said = 'write app-<type>-<app>, such as app-api-loyalty, with a type out of api, web, worker, job, custom and a free name of at most 20 letters.'
  for (const name of ['app-service-loyalty', 'app-loyalty', 'app-api-pave', 'app-api-team-checkout', 'app-api-app-web-loyalty', 'app-api-a-name-of-many-letters', 'a-name-of-many-letters']) {
    assert.deepEqual(no(refunds(NEW, `${name}: merchants`)), [`${name} can't be the repository of an app, so ${said}`])
  }
})

test('Somebody takes the old name out: was stays for good, and stands only where a name changes', () => {
  const stays = 'Old links and images still say refunds, so was stays for good: app-api-refunds: {team: checkout, was: refunds}.', keeps = (other: string) => `A repository called app-<type>-<app> keeps its name for good, so write app-api-refunds again, and not ${other}.`
  assert.deepEqual(no(refunds('app-api-refunds: checkout')), ['refunds gets a new name here, so say what it was: app-api-refunds: {team: checkout, was: refunds}.'])
  assert.deepEqual(no(refunds('app-api-refunds: checkout'), refunds(NEW)), [stays])
  assert.deepEqual(no(refunds('app-web-refunds: {team: checkout, was: refunds}'), refunds(NEW)), [keeps('app-web-refunds')])
  assert.deepEqual(no(refunds(NEW), refunds('app-api-refunds: checkout')), ['There never was a repository refunds here, so write app-api-refunds: checkout.'])
  // Only an app has one, and it is one word.
  const only = (was: string) => `was names the same app, so in the line of app-api-refunds it can only be refunds, and not ${was}.`
  for (const was of ['app-web-refunds', 'app-api-refunds', 'Refunds', 'payouts', 'null', '7']) assert.deepEqual(no(refunds(NEW.replace('was: refunds', `was: ${was}`))), [only(was)])
  assert.deepEqual(no({ 'repositories.yaml': list.replace('org: security', 'org: {team: security, was: lists}') }), ['Others ask for org by its name, so it keeps it: take was out.'])
  assert.deepEqual(no({ 'repositories.yaml': list.replace('team-checkout: checkout', 'team-checkout: {team: checkout, was: team-tills}') }), ['A wiki is called like its team, so write was into teams/checkout.yaml and not here.'])
})

test('An app that has ended keeps the name of its repository', () => {
  const ended = 'refunds: {team: checkout, retired: 2026-01-31}'
  assert.deepEqual(no(refunds('app-api-refunds: {team: checkout, was: refunds, retired: 2026-01-31}'), refunds(ended)), [`refunds ended on 2026-01-31 and is read-only on GitHub, so it keeps its name: ${ended}.`])
})

/** What the check says when the line `approval` in where.yaml says this. */
function said(line: string, now: Files, before = BEFORE): string[] {
  const folder = folderWith(now)
  writeFileSync(join(folder, 'settings/rules/where.yaml'), `wiki: everywhere\ntags: everywhere\nmain: everywhere\napproval: ${line}\nversions: nowhere\nstarts: everywhere\n`)
  return check(folder, folderWith(before), TODAY).map(one => `${one.file}:${one.line}: ${one.text}`)
}

test('A list still says the old name', () => {
  for (const list of ['[org, refunds]', '{everywhereBut: [refunds]}']) {
    assert.deepEqual(said(list, refunds(NEW)), ['settings/rules/where.yaml:4: refunds is called app-api-refunds from now on, so write the new name into the line approval too.'], list)
    assert.deepEqual(said(list.replace('refunds', 'app-api-refunds'), refunds(NEW)), [], list)
  }
})

test('A list still says the old name, and somebody merges it all the same: a new app gets every rule, and nobody loses one', async () => {
  for (const wrong of ['refunds', 'nobody-we-know']) {
    const { hub, before } = await early(), folder = folderWith(refunds(NEW, 'app-api-loyalty: merchants')), rules = (name: string) => JSON.stringify(hub.repos.get(name)!.rulesets), payouts = rules('app-api-payouts')
    writeFileSync(join(folder, 'settings/rules/where.yaml'), `wiki: everywhere\ntags: everywhere\nmain: everywhere\napproval: {everywhereBut: [${wrong}]}\nversions: everywhere\nstarts: everywhere\n`)
    // What a run saw counts only when no file has a mistake, so each one goes on from the last good look.
    await run(hub, folder, { before: before.seen })
    hub.repos.get('app-api-loyalty')!.commits.push('First files')
    const after = await run(hub, folder, { before: before.seen })
    assert.equal(after.good, false, 'every run is red until the list is right')
    assert.deepEqual(Object.fromEntries(hub.repos.get('app-api-loyalty')!.teams), { merchants: 'push' })
    assert.match(rules('app-api-loyalty'), /"required_status_checks":\[\{"context":"approval","integration_id":6385411\}\]/, wrong)
    assert.equal(rules('app-api-payouts'), payouts)
  }
})

test('one mistake gets one answer, also when a list names that repository', () => {
  const line = 'app-api-refunds: {team: checkout, was: payouts}', at = list.split('\n').indexOf(NEW) + 1
  assert.deepEqual(said('[org, app-api-refunds]', refunds(line)), [`repositories.yaml:${at}: was names the same app, so in the line of app-api-refunds it can only be refunds, and not payouts.`])
  assert.deepEqual(said('[org, nobody]', refunds(NEW)), ['settings/rules/where.yaml:4: approval: write everywhere, nowhere, a list, or {everywhereBut: [a list]}. The names have to stand in repositories.yaml.'])
})

test('Somebody puts the name in quotes: a line has the one form that all our programs can read', () => {
  const like = (line: string) => `Our other programs read this list line by line, so write each name on one line and without quotes, like this: ${line}.`
  const unseen = 'This file holds signs that nobody sees, such as the line ends of Windows, and our other programs stop at them, so save it as plain text.'
  for (const line of ['"app-api-refunds": {team: checkout, was: refunds}', "'app-api-refunds': {team: checkout, was: refunds}", 'app-api-refunds : {team: checkout, was: refunds}', '? app-api-refunds\n: {team: checkout, was: refunds}',
    'app-api-refunds: {team: checkout, "was": refunds}', 'app-api-refunds: {team: checkout, was : refunds}', 'app-api-refunds: {team: checkout, was: "refunds"}', 'app-api-refunds: !!map {team: checkout, was: refunds}', 'app-api-refunds: &a {team: checkout, was: refunds}',
    'app-api-refunds:\n  team: checkout\n  was: refunds', 'app-api-refunds:\n  team: checkout\n\n  was: refunds', 'app-api-refunds: {\n  team: checkout,\n  was: refunds\n  }', 'app-api-refunds:\n  {team: checkout, was: refunds}'
  ]) assert.deepEqual(no(refunds(line)), [like(NEW)], line)
  const all = (text: string) => ({ 'repositories.yaml': text })
  assert.deepEqual(no(all(list.replaceAll('\n', '\r\n'))), [unseen])
  assert.deepEqual(no(all(`\ufeff${list}`)), [unseen])
  assert.deepEqual(no(all(list.replaceAll(/^(?=.)/gm, '  '))), [like('org: security')])
  assert.deepEqual(no(all(JSON.stringify(readYaml('repositories.yaml', list).value))), [like('org: security')])
  assert.deepEqual(no(all(`---\n${list}`)), [like('app-api-loyalty: merchants')])
  assert.deepEqual(no(all(`${list}'security-porthos-results': {team: security, visibility: private}\n`)), [like('security-porthos-results: {team: security, visibility: private}')])
  // The name from before of a wiki stands in the file of its team, so the line to write does not say it.
  assert.deepEqual(no({ 'repositories.yaml': list.replace('team-checkout: checkout', '"team-checkout": checkout'), 'teams/checkout.yaml': `was: tills\n${FILES['teams/checkout.yaml']}` }), [like('team-checkout: checkout')])
  // What everybody can read stays right: a remark, an empty line, blanks at the end or in the braces.
  for (const line of [`${NEW}   # was: payouts`, `${NEW}  `, `# refunds\n\n   # and more\n${NEW}`, 'app-api-refunds: { team: checkout, was: refunds }', 'app-api-refunds:   {was: refunds,team: checkout}']) assert.deepEqual(no(refunds(line)), [], line)
})

test('a list that nobody can read gets one answer', () => {
  const answers = said('[org, refunds]', refunds('refunds: {team: checkout'))
  assert.equal(answers.length, 1, answers.join('\n'))
  assert.match(answers[0]!, /^repositories\.yaml:\d+: Nobody can read this line/)
})

const RENAMED = 'PATCH /repos/pavedroads/refunds'
/** All of a repository but its name. */
const all = ({ name: _, teams, people, files, policies = [], ...rest }: Repo) => JSON.stringify([rest, policies, [...teams], [...people], [...files]])
const nothing = (said: Run) => said.said.includes('Nothing to change: GitHub is as the files say.')

test('refunds gets its new name', async () => {
  const { hub, before } = await early(), it = hub.repos.get('refunds')!, asked: string[] = []
  it.files.set('app.yaml', 'name: refunds\npurpose: Gives customers their money back\n')
  it.description = 'Gives customers their money back'
  hub.issue('refunds', 'owen-price', { created_at: '2026-01-31T10:00:00Z' })
  const was = all(it), folder = folderWith(refunds(NEW))
  const after = await run(hub, folder, { before: before.seen, fetch: (input, init) => { asked.push(`${init?.method} ${new URL(String(input)).pathname}`); return hub.fetch(input, init) } })
  assert.ok(after.good, after.said.join('\n'))
  assert.ok(after.said.includes('  refunds is called app-api-refunds from now on'), after.said.join('\n'))
  // One call, with the name alone in it. Commits, issues, rules, rights and settings stay as they were.
  assert.deepEqual(hub.done, [RENAMED])
  assert.deepEqual(hub.changes.find(one => one.method === 'PATCH')!.body, { name: 'app-api-refunds' })
  assert.equal(hub.repos.get('app-api-refunds'), it)
  assert.equal(all(it), was)
  assert.deepEqual(asked.slice(asked.indexOf(RENAMED) + 1).filter(line => /refunds/.test(line) && !/app-api-refunds/.test(line)), [], 'from then on nobody asks for the old name')
  // The next run finds nothing to do.
  hub.changes.length = 0
  const next = await run(hub, folder, { before: forEverybody(after.seen, folder) })
  assert.ok(next.good && nothing(next), next.said.join('\n'))
  assert.deepEqual(hub.done, [])
})

test('two new names in one change', async () => {
  const { hub, before } = await early('app-api-refunds', 'app-api-payouts')
  const after = await run(hub, folderWith(refunds(NEW)), { before: before.seen })
  assert.ok(after.good, after.said.join('\n'))
  assert.deepEqual(hub.done, [RENAMED, 'PATCH /repos/pavedroads/payouts'])
  assert.ok(hub.repos.has('app-api-refunds') && hub.repos.has('app-api-payouts'))
})

test('a new name, a new member and another team in one change', async () => {
  const { hub, before } = await early()
  const joins = { 'teams/merchants.yaml': `${FILES['teams/merchants.yaml']}  ravi-shah: engineer\n` }
  const after = await run(hub, folderWith({ ...joins, ...refunds('app-api-refunds: {team: merchants, was: refunds}') }), { before: before.seen })
  assert.ok(after.good, after.said.join('\n'))
  assert.equal(hub.done[0], RENAMED, 'the name comes first, and everything else goes by the new one')
  assert.ok(hub.done.slice(1).every(line => !/repos\/pavedroads\/refunds/.test(line)), hub.done.join('\n'))
  assert.deepEqual(Object.fromEntries(hub.repos.get('app-api-refunds')!.teams), { merchants: 'push' })
  assert.ok(inTeam(hub, 'merchants').includes('ravi-shah'))
})

test('A run breaks off right after the new name', async () => {
  const { hub, before } = await early(), folder = folderWith(refunds('app-api-refunds: {team: merchants, was: refunds}'))
  // From the moment of the new name GitHub does not answer any more.
  let on = true
  const fetch: typeof globalThis.fetch = async (input, init) => {
    if (!on) throw new TypeError('fetch failed')
    const answer = await hub.fetch(input, init)
    if (init?.method === 'PATCH') on = false
    return answer
  }
  await assert.rejects(run(hub, folder, { before: before.seen, fetch }), /no answer/)
  assert.deepEqual(hub.done, [RENAMED])
  // The next run knows only what the last whole one saw, and goes on from there.
  hub.changes.length = 0
  const after = await run(hub, folder, { before: before.seen })
  assert.ok(after.good, after.said.join('\n'))
  assert.ok(!hub.done.some(line => line === RENAMED || line === 'POST /orgs/pavedroads/repos'), hub.done.join('\n'))
  assert.deepEqual(Object.fromEntries(hub.repos.get('app-api-refunds')!.teams), { merchants: 'push' })
})

test('Nothing is left under either name', async () => {
  const { hub, before } = await early(), folder = folderWith(refunds(NEW))
  hub.repos.delete('refunds')
  const said = 'Somebody has to look (security): Neither app-api-refunds nor refunds is on GitHub any more. No program makes an empty one in its place.'
  // Whether the last run knew it or not: the line itself says that there was one.
  for (const last of [before.seen, { ...before.seen, known: [], repositories: [] }]) {
    const after = await run(hub, folder, { before: last })
    assert.equal(after.good, false)
    assert.ok(after.said.some(line => line.startsWith(said)), after.said.join('\n'))
    assert.ok(!hub.done.some(line => line.startsWith('POST')), hub.done.join('\n'))
  }
})

test('Somebody makes a new refunds', async () => {
  const { hub, before } = await early(), folder = folderWith({ ...refunds(NEW), 'teams/merchants.yaml': `${FILES['teams/merchants.yaml']}  ravi-shah: engineer\n` })
  const untouched = async (last: Run) => {
    for (const name of ['refunds', 'app-api-refunds']) hub.repos.get(name)!.people.set(99, 'admin')
    const were = ['refunds', 'app-api-refunds'].map(name => all(hub.repos.get(name)!)), after = await run(hub, folder, { before: last.seen })
    assert.equal(after.good, false)
    assert.deepEqual(after.notes.filter(note => note.stops).map(note => [note.to, note.say]), [['security', 'refunds and app-api-refunds are both on GitHub, and only one of them is ours. Nothing changes until somebody has looked: docs/a-repository-gets-a-new-name.md.']])
    assert.deepEqual(['refunds', 'app-api-refunds'].map(name => all(hub.repos.get(name)!)), were)
    assert.ok(inTeam(hub, 'merchants').includes('ravi-shah'), 'everything else goes on')
  }
  hub.person(99, 'a-stranger')
  // Somebody was faster than the run, and then the same after it.
  hub.repo('app-api-refunds')
  await untouched(before)
  hub.repos.delete('app-api-refunds')
  hub.repos.get('refunds')!.people.clear()
  const renamed = await run(hub, folder, { before: before.seen })
  assert.ok(renamed.good, renamed.said.join('\n'))
  hub.repo('refunds')
  await untouched(renamed)
})

test('an app ends in the same change, or later, under its new name', async () => {
  const ENDS = `app-api-refunds: {team: checkout, was: refunds, retired: ${TODAY}}`, { hub, before } = await early()
  const after = await run(hub, folderWith(refunds(ENDS)), { before: before.seen })
  assert.ok(after.good, after.said.join('\n'))
  assert.deepEqual(hub.done, [RENAMED, 'PATCH /repos/pavedroads/app-api-refunds'], 'first the name, because GitHub gives none to one that is read-only')
  assert.equal(hub.repos.get('app-api-refunds')!.archived, true)
  // Somebody deletes it: told once, whatever name the last run knew.
  hub.repos.delete('app-api-refunds')
  const told = await run(hub, folderWith(refunds(ENDS)), { before: forEverybody(before.seen, folderWith(refunds(ENDS))) })
  assert.ok(told.said.some(line => line.includes('refunds has ended, and should still be there to read')), told.said.join('\n'))
  assert.ok((await run(hub, folderWith(refunds(ENDS)), { before: forEverybody(told.seen, folderWith(refunds(ENDS))) })).good)
})

test('one that is read-only gets no new name, and the run says so', async () => {
  const { hub, before } = await early()
  hub.repos.get('refunds')!.archived = true
  const after = await run(hub, folderWith(refunds(NEW)), { before: before.seen })
  assert.equal(after.good, false)
  assert.ok(after.said.includes('Somebody has to look (security): refunds is read-only on GitHub, so it can\'t be called app-api-refunds. Nothing changes until somebody has looked: docs/a-repository-gets-a-new-name.md.'), after.said.join('\n'))
  assert.deepEqual(hub.done, [])
})

test('GitHub refuses the new name: nobody new gets in, and the next run tries again', async () => {
  const { hub, before } = await early(), folder = folderWith(refunds('app-api-refunds: {team: merchants, was: refunds}'))
  hub.trouble.push({ method: 'PATCH', path: /repos\/pavedroads\/refunds$/, answer: { status: 422, body: { message: 'Validation Failed' } } })
  const after = await run(hub, folder, { before: before.seen })
  assert.equal(after.good, false)
  assert.ok(after.said.includes('  NOT done: refunds is called app-api-refunds from now on') && after.said.includes('  waits: merchants can write in app-api-refunds'), after.said.join('\n'))
  assert.deepEqual(Object.fromEntries(hub.repos.get('refunds')!.teams), { checkout: 'push' })
  const next = await run(hub, folder, { before: after.seen })
  assert.ok(next.good, next.said.join('\n'))
  assert.deepEqual(Object.fromEntries(hub.repos.get('app-api-refunds')!.teams), { merchants: 'push' })
})

test('GitHub shows the old name for a moment longer: nobody is called for it', async () => {
  const { hub, before } = await early(), old = [...hub.repos.keys()].map(name => ({ name, private: false, archived: false }))
  const after = await run(hub, folderWith(refunds(NEW)), { before: before.seen, tell: line => { if (line.startsWith('  done: refunds is called')) hub.trouble.push({ path: /orgs\/pavedroads\/repos/, answer: { status: 200, body: old } }) } })
  assert.equal(hub.trouble.length, 0, 'the old list was read')
  assert.ok(after.good)
  assert.deepEqual(hub.done, [RENAMED])
})

test('An issue from just before a new name', async () => {
  const { hub, before } = await early(), issue = hub.issue('refunds', 'leila-haddad', { created_at: '2099-01-01T00:00:00Z' })
  const after = await run(hub, folderWith(refunds(NEW)), { before: before.seen })
  assert.ok(after.good, after.said.join('\n'))
  assert.deepEqual(hub.boards.find(board => board.title === 'Checkout')!.cards, [issue.node_id])
  assert.ok(after.said.includes('  Put issue 1 of app-api-refunds into the Inbox of checkout'), after.said.join('\n'))
})

test('below a pull request stands each new name, and nothing else', async () => {
  const { before } = await early('app-api-refunds', 'app-api-payouts', 'app-web-merchant-app'), text = await plan(folderWith(refunds(NEW)), before.seen)
  assert.deepEqual(text.split('\n').filter(line => line.startsWith('  ')), ['refunds is called app-api-refunds', 'payouts is called app-api-payouts', 'merchant-app is called app-web-merchant-app'].map(line => `  ${line} from now on`))
})

test('a new refunds never takes the place of the app that is gone', async () => {
  const { hub, before } = await early(), folder = folderWith(refunds(NEW)), renamed = await run(hub, folder, { before: before.seen })
  hub.repos.delete('app-api-refunds')
  hub.repo('refunds')
  hub.changes.length = 0
  let last = renamed.seen
  for (const turn of ['first', 'second']) {
    const after = await run(hub, folder, { before: forEverybody(last, folder) })
    assert.equal(after.good, false, turn)
    assert.ok(after.said.includes('Somebody has to look (security): app-api-refunds is gone from GitHub, and refunds is there again and may be another one. Nothing changes until somebody has looked: docs/a-repository-gets-a-new-name.md.'), after.said.join('\n'))
    assert.deepEqual(hub.done, [], turn)
    last = after.seen
  }
})

test('a repository that comes from elsewhere with the right name keeps its code, and its line opens it', async () => {
  const { hub, before } = await settled({ 'repositories.yaml': list }), folder = folderWith(refunds(NEW, 'app-api-reports: merchants')), it = hub.repo('app-api-reports', { commits: ['Count what we sold', 'Second one'] })
  // Until then nobody gets in, and Security hears of it.
  const click = await run(hub, folderWith(refunds(NEW)), { before: before.seen })
  assert.deepEqual([click.good, click.notes.filter(note => note.stops).map(note => note.hidden)], [false, ['app-api-reports has no line in repositories.yaml.']])
  const after = await run(hub, folder, { before: click.seen })
  assert.ok(after.good, after.said.join('\n'))
  assert.equal(hub.repos.get('app-api-reports'), it)
  assert.deepEqual([it.commits, Object.fromEntries(it.teams), hub.done.includes('POST /orgs/pavedroads/repos')], [['Count what we sold', 'Second one'], { merchants: 'push' }, false])
})

test('each way out that the page names ends in a good run', async () => {
  const folder = folderWith(refunds(NEW)), rename = (hub: StandIn, from: string, to: string) => hub.fetch(`https://api.github.com/repos/pavedroads/${from}`, { method: 'PATCH', body: JSON.stringify({ name: to }) })
  type Way = { renamed: boolean, wrong: (hub: StandIn) => unknown, right: (hub: StandIn) => unknown }
  let kept: Repo
  const ways: Record<string, Way> = {
    'both, and the wrong one has the new name': { renamed: false, wrong: hub => hub.repo('app-api-refunds'), right: hub => (hub.repos.delete('app-api-refunds'), rename(hub, 'refunds', 'app-api-refunds')) },
    'both, and the wrong one has the old name': { renamed: true, wrong: hub => hub.repo('refunds'), right: hub => hub.repos.delete('refunds') },
    'somebody gave ours the old name back': { renamed: true, wrong: hub => rename(hub, 'app-api-refunds', 'refunds'), right: hub => rename(hub, 'refunds', 'app-api-refunds') },
    'read-only, and opened again': { renamed: false, wrong: hub => { hub.repos.get('refunds')!.archived = true }, right: hub => { hub.repos.get('refunds')!.archived = false } },
    'neither, and an owner brings it back': { renamed: false, wrong: hub => { kept = hub.repos.get('refunds')!; hub.repos.delete('refunds') }, right: hub => hub.repos.set('refunds', kept) }
  }
  for (const [what, { renamed, wrong, right }] of Object.entries(ways)) {
    const { hub, before } = await early(), last = renamed ? await run(hub, folder, { before: before.seen }) : before, ours = hub.repos.get(renamed ? 'app-api-refunds' : 'refunds')
    await wrong(hub)
    const red = await run(hub, folder, { before: last.seen })
    assert.equal(red.good, false, what)
    await right(hub)
    const green = await run(hub, folder, { before: red.seen })
    assert.ok(green.good, `${what}: ${green.said.join('\n')}`)
    assert.equal(hub.repos.get('app-api-refunds'), ours, what)
    assert.ok(!hub.repos.has('refunds'), what)
  }
})

test('nothing is left of the last look, and the new name comes all the same', async () => {
  const { hub } = await early(), blind = await run(hub, folderWith(refunds(NEW)), { lost: true })
  assert.deepEqual(hub.done, [RENAMED])
  assert.deepEqual(blind.notes.filter(note => note.stops).map(note => note.say.slice(0, 40)), ['Nothing is left of what the last run saw'])
})

test('the answer to the new name gets lost on the way: asking again does no harm', async () => {
  const { hub, before } = await early()
  let lost = false
  const fetch: typeof globalThis.fetch = async (input, init) => { const answer = await hub.fetch(input, init); if (init?.method === 'PATCH' && !lost) { lost = true; throw new TypeError('fetch failed') } return answer }
  const after = await run(hub, folderWith(refunds(NEW)), { before: before.seen, fetch })
  assert.ok(after.good, after.said.join('\n'))
  assert.deepEqual(hub.done, [RENAMED, RENAMED], 'GitHub leads the second one on')
})

/** Our own ten with the team in front of their names, and the team that answers for each. */
const OURS: Record<string, string> = {
  'platform-agents': 'platform', 'platform-clusters': 'platform', 'platform-deployments': 'platform', 'platform-golden-paths': 'platform', 'platform-images': 'platform', 'platform-pave': 'platform', 'platform-workflows': 'platform',
  'security-guardrails': 'security', 'security-porthos': 'security', 'security-porthos-results': 'security'
}
const old = (name: string) => name.replace(/^(platform|security)-/, ''), names = Object.keys(OURS)
/** The list with these ten: before their new names, in the change that brings them, and once GitHub has them. */
function ten(when: 'before' | 'now' | 'later', ...change: [string, string][]): Files {
  const lines = names.map(name => {
    const more = [`team: ${OURS[name]}`, ...(when === 'now' ? [`was: ${old(name)}`] : []), ...(name === 'security-porthos-results' ? ['visibility: private'] : [])]
    return `${when === 'before' ? old(name) : name}: ${more.length > 1 ? `{${more.join(', ')}}` : OURS[name]}\n`
  })
  return { 'repositories.yaml': change.reduce((text, [from, to]) => { assert.ok(text.includes(from), from); return text.replace(from, to) }, list.replace('platform-deployments: platform\n', lines.join(''))) }
}

test('Our own ten get the team in front of their names', async () => {
  assert.deepEqual(no(ten('now'), ten('before')), [])
  const { hub, before } = await earlyWith(ten('later'), names), folder = folderWith(ten('now')), were = names.map(name => all(hub.repos.get(old(name))!)), others = [...hub.repos.values()].filter(one => !names.some(name => old(name) === one.name)).map(all)
  // Below the pull request stand these ten, and nothing else.
  assert.deepEqual((await plan(folder, before.seen)).split('\n').filter(line => line.startsWith('  ') || line.startsWith('Somebody')), names.map(name => `  ${old(name)} is called ${name} from now on`))
  const after = await run(hub, folder, { before: before.seen })
  assert.ok(after.good, after.said.join('\n'))
  assert.deepEqual(hub.done, names.map(name => `PATCH /repos/pavedroads/${old(name)}`))
  assert.deepEqual(hub.changes.filter(one => one.method === 'PATCH').map(one => one.body), names.map(name => ({ name })), 'one call for each, with the name alone in it')
  assert.deepEqual(names.map(name => all(hub.repos.get(name)!)), were)
  assert.deepEqual([...hub.repos.values()].filter(one => !names.includes(one.name)).map(all), others)
  assert.deepEqual(Object.fromEntries(hub.repos.get('platform-deployments')!.teams), { platform: 'pull' }, 'only Pave writes there, whatever it is called')
  // The next run finds nothing to do, and neither does the one after `was` has gone.
  let last = after
  for (const when of ['now', 'later', 'later'] as const) {
    hub.changes.length = 0
    last = await run(hub, folderWith(ten(when)), { before: forEverybody(last.seen, folder) })
    assert.ok(last.good && nothing(last), last.said.join('\n'))
    assert.deepEqual(hub.done, [], when)
  }
})

test('was of one of our own is its name without the team, and goes once GitHub has the new one', () => {
  const only = (was: string) => `was names the same repository, so in the line of platform-pave it can only be pave, and not ${was}.`
  for (const was of ['portal', 'agents', 'refunds', 'Pave', 'platform-pave', 'security-pave']) assert.deepEqual(no(ten('now', ['was: pave}', `was: ${was}}`]), ten('before')), [only(was)])
  for (const name of ['handbook', 'specs']) assert.deepEqual(no(ten('now', ['org: security\n', `org: security\n${name}: {team: platform, was: paper}\n`]), ten('before')), [`Others ask for ${name} by its name, so it keeps it: take was out.`])
  assert.deepEqual(no(ten('later'), ten('now')), [])
  assert.deepEqual(no(ten('now', ['was: pave}', 'was: pave, retired: 2026-12-25}']), ten('before')), ["The platform can't do without platform-pave, so it can't end."])
  // The name alone is no line of ours any more. Only the files from before may still say it.
  assert.deepEqual(check(folderWith(ten('later', ['platform-pave: platform', 'pave: platform'])), undefined, TODAY).map(one => one.text.slice(0, 43)), ["pave can't be the repository of an app, so "])
  // It never comes back, and it is never left out from the start.
  assert.deepEqual(no(ten('later', ['platform-pave: platform', 'platform-pave: {team: platform, was: pave}']), ten('later')), ['There never was a repository pave here, so write platform-pave: platform.'])
  assert.deepEqual(no(ten('now', ['{team: platform, was: pave}', 'platform']), ten('before')), ['pave gets a new name here, so say what it was: platform-pave: {team: platform, was: pave}.'])
  assert.deepEqual(said('{everywhereBut: [org, pave]}', ten('now'), ten('before')), ['settings/rules/where.yaml:4: pave is called platform-pave from now on, so write the new name into the line approval too.'])
})

test('was of our own went too early: no empty one takes the place, and nobody loses a right', async () => {
  const { hub, before } = await earlyWith(ten('later'), names), folder = folderWith(ten('later')), were = [...hub.repos.values()].map(all)
  const said = names.map(name => `${old(name)} is still called so on GitHub, so the line of ${name} needs was: ${old(name)}. No program makes an empty one in its place: docs/a-repository-gets-a-new-name.md.`)
  const below = await plan(folder, before.seen)
  for (const line of said) assert.ok(below.includes(`Somebody has to look (security): ${line}`), below)
  let last = before.seen
  for (const turn of ['first', 'second']) {
    const after = await run(hub, folder, { before: last })
    assert.equal(after.good, false, turn)
    assert.deepEqual(after.notes.filter(note => /still called so/.test(note.say)).map(note => note.say), said, turn)
    assert.deepEqual(hub.done, [], turn)
    assert.deepEqual([...hub.repos.values()].map(all), were, turn)
    last = forEverybody(after.seen, folder)
  }
  // With `was` in the lines again they get their names.
  const mended = await run(hub, folderWith(ten('now')), { before: last })
  assert.ok(mended.good, mended.said.join('\n'))
  assert.deepEqual(hub.done, names.map(name => `PATCH /repos/pavedroads/${old(name)}`))
})
