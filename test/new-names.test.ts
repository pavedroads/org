// A repository gets a new name: what the check lets through, and what a run does with a line that says `was`.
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

const NEW = 'product-api-refunds: {team: checkout, was: app-api-refunds}'
/** The list with the new name of every app, like ours. */
const list = FILES['repositories.yaml']!.replaceAll(/^product-([a-z]+-\S+): (\S+)/gm, 'product-$1: {team: $2, was: app-$1}')
/** The same list, with these lines in place of the one of refunds. */
const refunds = (...lines: string[]): Files => ({ 'repositories.yaml': list.replace(`${NEW}\n`, lines.map(line => `${line}\n`).join('')) })
/** The files from before refunds got its new name. They are only compared with: as files of today the check refuses them. */
const BEFORE = refunds('app-api-refunds: {team: checkout, was: refunds}')

/** What the check says to a change from these files to those. Each no is one sentence. */
function no(now: Files, before: Files = BEFORE): string[] {
  const said = check(folderWith(now), folderWith(before), TODAY).map(one => one.text)
  for (const text of said) assert.match(text, /^[^.]+(\.(yaml|github)[^.]+)*\.$/, 'one sentence')
  return said
}

test('the words are those of company-specs, to the letter', () => {
  const words = (path: string) => readFileSync(join(import.meta.dirname, '..', path), 'utf8')
  assert.equal(words('programs/specs/words.js'), words('node_modules/@pavedroads/specs/words.js'))
})

/** GitHub, and what the last run saw, right before these repositories got their new names. No run makes that any more, because the check refuses such a list. */
const early = (...names: string[]) => earlyWith({ 'repositories.yaml': list }, names.length ? names : ['product-api-refunds'])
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

test('Somebody writes the name of an app alone, or with the front of before', () => {
  const said = (right: string) => `The repository of an app is called product-<type>-<app>, so write ${right}.`, alone = (app: string, team: string) => said(`product-api-${app}: ${team}, or one of web, worker, job, custom in place of api`)
  // A new app, and one that nobody has given its new name. The files from before may still say it.
  for (const line of ['statements: merchants', 'statements: {team: merchants, visibility: public}']) assert.deepEqual(no(refunds(NEW, line)), [alone('statements', 'merchants')], line)
  for (const line of ['app-job-statements: merchants', 'app-job-statements: {team: merchants, was: statements}']) assert.deepEqual(no(refunds(NEW, line)), [said('product-job-statements: merchants')], line)
  assert.deepEqual(no(BEFORE), [said('product-api-refunds: checkout')])
  // Somebody gives an app an old name back.
  assert.deepEqual(no(refunds('refunds: checkout'), refunds(NEW)), [alone('refunds', 'checkout')])
  for (const line of ['app-api-refunds: checkout', 'app-api-refunds: {team: checkout, was: refunds}', 'app-api-refunds: {team: checkout, was: product-api-refunds}']) assert.deepEqual(no(refunds(line), refunds(NEW)), [said('product-api-refunds: checkout')], line)
  // What it says to write is right.
  for (const type of ['api', 'job']) assert.deepEqual(no(refunds(NEW, `product-${type}-statements: merchants`)), [])
})

test('a wrong line that somebody merges all the same makes no repository', async () => {
  for (const line of ['statements: merchants', 'app-api-statements: merchants']) {
    const { hub, before } = await settled({ 'repositories.yaml': list }), after = await run(hub, folderWith(refunds(NEW, line)), { before: before.seen })
    assert.equal(after.good, false, 'every run is red until the line is right')
    assert.deepEqual(hub.done, [], line)
  }
})

test('a line with a new name is right, and the one before it is not gone', () => {
  for (const line of [NEW, 'product-api-refunds: {team: merchants, was: app-api-refunds}', `product-api-refunds: {team: checkout, was: app-api-refunds, retired: ${TODAY}}`]) assert.deepEqual(no(refunds(line)), [], line)
  // A new app, and what a line may do once it has the new name.
  assert.deepEqual(no(refunds(NEW, 'product-job-statements: merchants'), refunds(NEW)), [])
  for (const line of [NEW, 'product-api-refunds: {team: merchants, was: app-api-refunds}', `product-api-refunds: {team: checkout, was: app-api-refunds, retired: ${TODAY}}`]) assert.deepEqual(no(refunds(line), refunds(NEW)), [], line)
})

test('Somebody wants the repository of another app', () => {
  assert.deepEqual(no(refunds(NEW, 'product-api-evil: {team: merchants, was: app-api-refunds}')), ['was names the same app, so in the line of product-api-evil it can only be app-api-evil, and not app-api-refunds.'])
  assert.deepEqual(no(refunds(NEW, 'product-api-evil: {team: merchants, was: app-api-evil}')), ['There is no repository app-api-evil here that could get a new name, so write product-api-evil: merchants.'])
})

test('One app, two repositories', () => {
  const taken = (app: string, line: string) => `${app} has a line already, ${line}, and a name is given once, so take this line out, or give a new app another name.`
  // Neither its name nor the one from before ever comes back: not as a line, not as an app of another type, and not after the app has ended.
  for (const mine of [NEW, `product-api-refunds: {team: checkout, was: app-api-refunds, retired: ${TODAY}}`]) for (const theirs of ['refunds: merchants', 'app-api-refunds: merchants', 'product-web-refunds: merchants', 'product-web-refunds: {team: checkout, was: app-web-refunds}']) {
    assert.deepEqual(no(refunds(mine, theirs), refunds(mine)), [taken('refunds', 'product-api-refunds')], theirs)
  }
})

test('a name that no app can have is refused, with the form that is right', () => {
  const said = 'write product-<type>-<app>, such as product-api-loyalty, with a type out of api, web, worker, job, custom and a free name of at most 20 letters.'
  for (const name of ['product-service-loyalty', 'product-loyalty', 'app-service-loyalty', 'app-loyalty', 'product-api-pave', 'product-api-app-web-loyalty', 'product-api-team-checkout', 'product-api-product-web-loyalty', 'product-api-a-name-of-many-letters', 'a-name-of-many-letters']) {
    assert.deepEqual(no(refunds(NEW, `${name}: merchants`)), [`${name} can't be the repository of an app, so ${said}`])
  }
})

test('was stands in a line for the one run that gives the new name', () => {
  assert.deepEqual(no(refunds('product-api-refunds: checkout')), ['app-api-refunds gets a new name here, so say what it was: product-api-refunds: {team: checkout, was: app-api-refunds}.'])
  // Once GitHub has the new name it goes, and it never comes back.
  assert.deepEqual(no(refunds('product-api-refunds: checkout'), refunds(NEW)), [])
  assert.deepEqual(no(refunds(NEW), refunds('product-api-refunds: checkout')), ['There is no repository app-api-refunds here that could get a new name, so write product-api-refunds: checkout.'])
  // An app keeps its type, in that change and after it.
  for (const line of ['product-web-refunds: checkout', 'product-web-refunds: {team: checkout, was: app-web-refunds}']) for (const before of [BEFORE, refunds(NEW), refunds('product-api-refunds: checkout')]) {
    assert.deepEqual(no(refunds(line), before), ['The repository of an app keeps its type for good, so write product-api-refunds, and not product-web-refunds.'], line)
  }
  // It is one word: the name right before this one.
  const only = (was: string) => `was names the same app, so in the line of product-api-refunds it can only be app-api-refunds, and not ${was}.`
  for (const was of ['refunds', 'app-web-refunds', 'product-api-refunds', 'App-api-refunds', 'app-api-payouts', 'null', '7']) assert.deepEqual(no(refunds(NEW.replace('was: app-api-refunds', `was: ${was}`))), [only(was)])
  assert.deepEqual(no({ 'repositories.yaml': `${list}.github: {team: platform, was: github}\n` }), ['GitHub asks for .github by this name, so it keeps it: take was out.'])
  assert.deepEqual(no({ 'repositories.yaml': list.replace('team-checkout: checkout', 'team-checkout: {team: checkout, was: team-tills}') }), ['A wiki is called like its team, so write was into teams/checkout.yaml and not here.'])
})

test('An app that has ended keeps the name of its repository', () => {
  const ended = 'app-api-refunds: {team: checkout, retired: 2026-01-31}'
  assert.deepEqual(no(refunds('product-api-refunds: {team: checkout, was: app-api-refunds, retired: 2026-01-31}'), refunds(ended)), [`app-api-refunds ended on 2026-01-31 and is read-only on GitHub, so it keeps its name: ${ended}.`])
})

/** What the check says when the line `approval` in where.yaml says this. */
function said(line: string, now: Files, before = BEFORE): string[] {
  const folder = folderWith(now)
  writeFileSync(join(folder, 'settings/rules/where.yaml'), `wiki: everywhere\ntags: everywhere\nmain: everywhere\napproval: ${line}\nversions: nowhere\nstarts: everywhere\n`)
  return check(folder, folderWith(before), TODAY).map(one => `${one.file}:${one.line}: ${one.text}`)
}

test('A list still says the old name', () => {
  for (const list of ['[company-org, app-api-refunds]', '{everywhereBut: [app-api-refunds]}']) {
    assert.deepEqual(said(list, refunds(NEW)), ['settings/rules/where.yaml:4: app-api-refunds is called product-api-refunds from now on, so write the new name into the line approval too.'], list)
    assert.deepEqual(said(list.replace('app-api-refunds', 'product-api-refunds'), refunds(NEW)), [], list)
  }
})

test('A list still says the old name, and somebody merges it all the same: a new app gets every rule, and nobody loses one', async () => {
  for (const wrong of ['app-api-refunds', 'nobody-we-know']) {
    const { hub, before } = await early(), folder = folderWith(refunds(NEW, 'product-api-loyalty: merchants')), rules = (name: string) => JSON.stringify(hub.repos.get(name)!.rulesets), payouts = rules('product-api-payouts')
    writeFileSync(join(folder, 'settings/rules/where.yaml'), `wiki: everywhere\ntags: everywhere\nmain: everywhere\napproval: {everywhereBut: [${wrong}]}\nversions: everywhere\nstarts: everywhere\n`)
    // What a run saw counts only when no file has a mistake, so each one goes on from the last good look.
    await run(hub, folder, { before: before.seen })
    hub.repos.get('product-api-loyalty')!.commits.push('First files')
    const after = await run(hub, folder, { before: before.seen })
    assert.equal(after.good, false, 'every run is red until the list is right')
    assert.deepEqual(Object.fromEntries(hub.repos.get('product-api-loyalty')!.teams), { merchants: 'push' })
    assert.match(rules('product-api-loyalty'), /"required_status_checks":\[\{"context":"approval","integration_id":6385411\}\]/, wrong)
    assert.equal(rules('product-api-payouts'), payouts)
  }
})

test('one mistake gets one answer, also when a list names that repository', () => {
  const line = 'product-api-refunds: {team: checkout, was: app-api-payouts}', at = list.split('\n').indexOf(NEW) + 1
  assert.deepEqual(said('[company-org, product-api-refunds]', refunds(line)), [`repositories.yaml:${at}: was names the same app, so in the line of product-api-refunds it can only be app-api-refunds, and not app-api-payouts.`])
  assert.deepEqual(said('[company-org, nobody]', refunds(NEW)), ['settings/rules/where.yaml:4: approval: write everywhere, nowhere, a list, or {everywhereBut: [a list]}. The names have to stand in repositories.yaml.'])
})

test('Somebody puts the name in quotes: a line has the one form that all our programs can read', () => {
  const like = (line: string) => `Our other programs read this list line by line, so write each name on one line and without quotes, like this: ${line}.`
  const unseen = 'This file holds signs that nobody sees, such as the line ends of Windows, and our other programs stop at them, so save it as plain text.'
  for (const line of ['"product-api-refunds": {team: checkout, was: app-api-refunds}', "'product-api-refunds': {team: checkout, was: app-api-refunds}", 'product-api-refunds : {team: checkout, was: app-api-refunds}', '? product-api-refunds\n: {team: checkout, was: app-api-refunds}',
    'product-api-refunds: {team: checkout, "was": app-api-refunds}', 'product-api-refunds: {team: checkout, was : app-api-refunds}', 'product-api-refunds: {team: checkout, was: "app-api-refunds"}', 'product-api-refunds: !!map {team: checkout, was: app-api-refunds}', 'product-api-refunds: &a {team: checkout, was: app-api-refunds}',
    'product-api-refunds:\n  team: checkout\n  was: app-api-refunds', 'product-api-refunds:\n  team: checkout\n\n  was: app-api-refunds', 'product-api-refunds: {\n  team: checkout,\n  was: app-api-refunds\n  }', 'product-api-refunds:\n  {team: checkout, was: app-api-refunds}'
  ]) assert.deepEqual(no(refunds(line)), [like(NEW)], line)
  const all = (text: string) => ({ 'repositories.yaml': text })
  assert.deepEqual(no(all(list.replaceAll('\n', '\r\n'))), [unseen])
  assert.deepEqual(no(all(`\ufeff${list}`)), [unseen])
  assert.deepEqual(no(all(list.replaceAll(/^(?=.)/gm, '  '))), [like('company-org: security')])
  assert.deepEqual(no(all(JSON.stringify(readYaml('repositories.yaml', list).value))), [like('company-org: security')])
  assert.deepEqual(no(all(`---\n${list}`)), [like('product-api-loyalty: merchants')])
  assert.deepEqual(no(all(`${list}'security-scanning-results': {team: security, visibility: private}\n`)), [like('security-scanning-results: {team: security, visibility: private}')])
  // The name from before of a wiki stands in the file of its team, so the line to write does not say it.
  assert.deepEqual(no({ 'repositories.yaml': list.replace('team-checkout: checkout', '"team-checkout": checkout'), 'teams/checkout.yaml': `was: tills\n${FILES['teams/checkout.yaml']}` }), [like('team-checkout: checkout')])
  // What everybody can read stays right: a remark, an empty line, blanks at the end or in the braces.
  for (const line of [`${NEW}   # was: payouts`, `${NEW}  `, `# app-api-refunds\n\n   # and more\n${NEW}`, 'product-api-refunds: { team: checkout, was: app-api-refunds }', 'product-api-refunds:   {was: app-api-refunds,team: checkout}']) assert.deepEqual(no(refunds(line)), [], line)
})

test('a list that nobody can read gets one answer', () => {
  const answers = said('[company-org, app-api-refunds]', refunds('app-api-refunds: {team: checkout'))
  assert.equal(answers.length, 1, answers.join('\n'))
  assert.match(answers[0]!, /^repositories\.yaml:\d+: Nobody can read this line/)
})

const RENAMED = 'PATCH /repos/pavedroads/app-api-refunds'
/** All of a repository but its name. */
const all = ({ name: _, teams, people, files, policies = [], ...rest }: Repo) => JSON.stringify([rest, policies, [...teams], [...people], [...files]])
const nothing = (said: Run) => said.said.includes('Nothing to change: GitHub is as the files say.')

test('app-api-refunds gets its new name', async () => {
  const { hub, before } = await early(), it = hub.repos.get('app-api-refunds')!, asked: string[] = []
  it.files.set('app.yaml', 'name: refunds\npurpose: Gives customers their money back\n')
  it.description = 'Gives customers their money back'
  hub.issue('app-api-refunds', 'owen-price', { created_at: '2026-01-31T10:00:00Z' })
  const was = all(it), folder = folderWith(refunds(NEW))
  const after = await run(hub, folder, { before: before.seen, fetch: (input, init) => { asked.push(`${init?.method} ${new URL(String(input)).pathname}`); return hub.fetch(input, init) } })
  assert.ok(after.good, after.said.join('\n'))
  assert.ok(after.said.includes('  app-api-refunds is called product-api-refunds from now on'), after.said.join('\n'))
  // One call, with the name alone in it. Commits, issues, rules, rights and settings stay as they were.
  assert.deepEqual(hub.done, [RENAMED])
  assert.deepEqual(hub.changes.find(one => one.method === 'PATCH')!.body, { name: 'product-api-refunds' })
  assert.equal(hub.repos.get('product-api-refunds'), it)
  assert.equal(all(it), was)
  assert.deepEqual(asked.slice(asked.indexOf(RENAMED) + 1).filter(line => /app-api-refunds/.test(line) && !/product-api-refunds/.test(line)), [], 'from then on nobody asks for the old name')
  // The next run finds nothing to do.
  hub.changes.length = 0
  const next = await run(hub, folder, { before: forEverybody(after.seen, folder) })
  assert.ok(next.good && nothing(next), next.said.join('\n'))
  assert.deepEqual(hub.done, [])
})

test('two new names in one change', async () => {
  const { hub, before } = await early('product-api-refunds', 'product-api-payouts')
  const after = await run(hub, folderWith(refunds(NEW)), { before: before.seen })
  assert.ok(after.good, after.said.join('\n'))
  assert.deepEqual(hub.done, [RENAMED, 'PATCH /repos/pavedroads/app-api-payouts'])
  assert.ok(hub.repos.has('product-api-refunds') && hub.repos.has('product-api-payouts'))
})

test('a new name, a new member and another team in one change', async () => {
  const { hub, before } = await early()
  const joins = { 'teams/merchants.yaml': `${FILES['teams/merchants.yaml']}  ravi-shah: engineer\n` }
  const after = await run(hub, folderWith({ ...joins, ...refunds('product-api-refunds: {team: merchants, was: app-api-refunds}') }), { before: before.seen })
  assert.ok(after.good, after.said.join('\n'))
  assert.equal(hub.done[0], RENAMED, 'the name comes first, and everything else goes by the new one')
  assert.ok(hub.done.slice(1).every(line => !/repos\/pavedroads\/app-api-refunds/.test(line)), hub.done.join('\n'))
  assert.deepEqual(Object.fromEntries(hub.repos.get('product-api-refunds')!.teams), { merchants: 'push' })
  assert.ok(inTeam(hub, 'merchants').includes('ravi-shah'))
})

test('A run breaks off right after the new name', async () => {
  const { hub, before } = await early(), folder = folderWith(refunds('product-api-refunds: {team: merchants, was: app-api-refunds}'))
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
  assert.deepEqual(Object.fromEntries(hub.repos.get('product-api-refunds')!.teams), { merchants: 'push' })
})

test('Nothing is left under either name', async () => {
  const { hub, before } = await early(), folder = folderWith(refunds(NEW))
  hub.repos.delete('app-api-refunds')
  const said = 'Somebody has to look (security): Neither product-api-refunds nor app-api-refunds is on GitHub any more. No program makes an empty one in its place.'
  // Whether the last run knew it or not: the line itself says that there was one.
  for (const last of [before.seen, { ...before.seen, known: [], repositories: [] }]) {
    const after = await run(hub, folder, { before: last })
    assert.equal(after.good, false)
    assert.ok(after.said.some(line => line.startsWith(said)), after.said.join('\n'))
    assert.ok(!hub.done.some(line => line.startsWith('POST')), hub.done.join('\n'))
  }
})

test('Somebody makes a new app-api-refunds', async () => {
  const { hub, before } = await early(), folder = folderWith({ ...refunds(NEW), 'teams/merchants.yaml': `${FILES['teams/merchants.yaml']}  ravi-shah: engineer\n` })
  const untouched = async (last: Run) => {
    for (const name of ['app-api-refunds', 'product-api-refunds']) hub.repos.get(name)!.people.set(99, 'admin')
    const were = ['app-api-refunds', 'product-api-refunds'].map(name => all(hub.repos.get(name)!)), after = await run(hub, folder, { before: last.seen })
    assert.equal(after.good, false)
    assert.deepEqual(after.notes.filter(note => note.stops).map(note => [note.to, note.say]), [['security', 'app-api-refunds and product-api-refunds are both on GitHub, and only one of them is ours. Nothing changes until somebody has looked: docs/a-repository-gets-a-new-name.md.']])
    assert.deepEqual(['app-api-refunds', 'product-api-refunds'].map(name => all(hub.repos.get(name)!)), were)
    assert.ok(inTeam(hub, 'merchants').includes('ravi-shah'), 'everything else goes on')
  }
  hub.person(99, 'a-stranger')
  // Somebody was faster than the run, and then the same after it.
  hub.repo('product-api-refunds')
  await untouched(before)
  hub.repos.delete('product-api-refunds')
  hub.repos.get('app-api-refunds')!.people.clear()
  const renamed = await run(hub, folder, { before: before.seen })
  assert.ok(renamed.good, renamed.said.join('\n'))
  hub.repo('app-api-refunds')
  await untouched(renamed)
})

test('an app ends in the same change, or later, under its new name', async () => {
  const ENDS = `product-api-refunds: {team: checkout, was: app-api-refunds, retired: ${TODAY}}`, { hub, before } = await early()
  const after = await run(hub, folderWith(refunds(ENDS)), { before: before.seen })
  assert.ok(after.good, after.said.join('\n'))
  assert.deepEqual(hub.done, [RENAMED, 'PATCH /repos/pavedroads/product-api-refunds'], 'first the name, because GitHub gives none to one that is read-only')
  assert.equal(hub.repos.get('product-api-refunds')!.archived, true)
  // Somebody deletes it: told once, whatever name the last run knew.
  hub.repos.delete('product-api-refunds')
  const told = await run(hub, folderWith(refunds(ENDS)), { before: forEverybody(before.seen, folderWith(refunds(ENDS))) })
  assert.ok(told.said.some(line => line.includes('app-api-refunds has ended, and should still be there to read')), told.said.join('\n'))
  assert.ok((await run(hub, folderWith(refunds(ENDS)), { before: forEverybody(told.seen, folderWith(refunds(ENDS))) })).good)
})

test('one that is read-only gets no new name, and the run says so', async () => {
  const { hub, before } = await early()
  hub.repos.get('app-api-refunds')!.archived = true
  const after = await run(hub, folderWith(refunds(NEW)), { before: before.seen })
  assert.equal(after.good, false)
  assert.ok(after.said.includes('Somebody has to look (security): app-api-refunds is read-only on GitHub, so it can\'t be called product-api-refunds. Nothing changes until somebody has looked: docs/a-repository-gets-a-new-name.md.'), after.said.join('\n'))
  assert.deepEqual(hub.done, [])
})

test('GitHub refuses the new name: nobody new gets in, and the next run tries again', async () => {
  const { hub, before } = await early(), folder = folderWith(refunds('product-api-refunds: {team: merchants, was: app-api-refunds}'))
  hub.trouble.push({ method: 'PATCH', path: /repos\/pavedroads\/app-api-refunds$/, answer: { status: 422, body: { message: 'Validation Failed' } } })
  const after = await run(hub, folder, { before: before.seen })
  assert.equal(after.good, false)
  assert.ok(after.said.includes('  NOT done: app-api-refunds is called product-api-refunds from now on') && after.said.includes('  waits: merchants can write in product-api-refunds'), after.said.join('\n'))
  assert.deepEqual(Object.fromEntries(hub.repos.get('app-api-refunds')!.teams), { checkout: 'push' })
  const next = await run(hub, folder, { before: after.seen })
  assert.ok(next.good, next.said.join('\n'))
  assert.deepEqual(Object.fromEntries(hub.repos.get('product-api-refunds')!.teams), { merchants: 'push' })
})

test('GitHub shows the old name for a moment longer: nobody is called for it', async () => {
  const { hub, before } = await early(), old = [...hub.repos.keys()].map(name => ({ name, private: false, archived: false }))
  const after = await run(hub, folderWith(refunds(NEW)), { before: before.seen, tell: line => { if (line.startsWith('  done: app-api-refunds is called')) hub.trouble.push({ path: /orgs\/pavedroads\/repos/, answer: { status: 200, body: old } }) } })
  assert.equal(hub.trouble.length, 0, 'the old list was read')
  assert.ok(after.good)
  assert.deepEqual(hub.done, [RENAMED])
})

test('An issue from just before a new name', async () => {
  const { hub, before } = await early(), issue = hub.issue('app-api-refunds', 'leila-haddad', { created_at: '2099-01-01T00:00:00Z' })
  const after = await run(hub, folderWith(refunds(NEW)), { before: before.seen })
  assert.ok(after.good, after.said.join('\n'))
  assert.deepEqual(hub.boards.find(board => board.title === 'Checkout')!.cards, [issue.node_id])
  assert.ok(after.said.includes('  Put issue 1 of product-api-refunds into the Inbox of checkout'), after.said.join('\n'))
})

test('below a pull request stands each new name, and nothing else', async () => {
  const { before } = await early('product-api-refunds', 'product-api-payouts', 'product-web-merchant-app'), text = await plan(folderWith(refunds(NEW)), before.seen)
  assert.deepEqual(text.split('\n').filter(line => line.startsWith('  ')), ['app-api-refunds is called product-api-refunds', 'app-api-payouts is called product-api-payouts', 'app-web-merchant-app is called product-web-merchant-app'].map(line => `  ${line} from now on`))
})

test('a new app-api-refunds never takes the place of the app that is gone', async () => {
  const { hub, before } = await early(), folder = folderWith(refunds(NEW)), renamed = await run(hub, folder, { before: before.seen })
  hub.repos.delete('product-api-refunds')
  hub.repo('app-api-refunds')
  hub.changes.length = 0
  let last = renamed.seen
  for (const turn of ['first', 'second']) {
    const after = await run(hub, folder, { before: forEverybody(last, folder) })
    assert.equal(after.good, false, turn)
    assert.ok(after.said.includes('Somebody has to look (security): product-api-refunds is gone from GitHub, and app-api-refunds is there again and may be another one. Nothing changes until somebody has looked: docs/a-repository-gets-a-new-name.md.'), after.said.join('\n'))
    assert.deepEqual(hub.done, [], turn)
    last = after.seen
  }
})

test('a repository that comes from elsewhere with the right name keeps its code, and its line opens it', async () => {
  const { hub, before } = await settled({ 'repositories.yaml': list }), folder = folderWith(refunds(NEW, 'product-api-reports: merchants')), it = hub.repo('product-api-reports', { commits: ['Count what we sold', 'Second one'] })
  // Until then nobody gets in, and Security hears of it.
  const click = await run(hub, folderWith(refunds(NEW)), { before: before.seen })
  assert.deepEqual([click.good, click.notes.filter(note => note.stops).map(note => note.hidden)], [false, ['product-api-reports has no line in repositories.yaml.']])
  const after = await run(hub, folder, { before: click.seen })
  assert.ok(after.good, after.said.join('\n'))
  assert.equal(hub.repos.get('product-api-reports'), it)
  assert.deepEqual([it.commits, Object.fromEntries(it.teams), hub.done.includes('POST /orgs/pavedroads/repos')], [['Count what we sold', 'Second one'], { merchants: 'push' }, false])
})

test('each way out that the page names ends in a good run', async () => {
  const folder = folderWith(refunds(NEW)), rename = (hub: StandIn, from: string, to: string) => hub.fetch(`https://api.github.com/repos/pavedroads/${from}`, { method: 'PATCH', body: JSON.stringify({ name: to }) })
  type Way = { renamed: boolean, wrong: (hub: StandIn) => unknown, right: (hub: StandIn) => unknown }
  let kept: Repo
  const ways: Record<string, Way> = {
    'both, and the wrong one has the new name': { renamed: false, wrong: hub => hub.repo('product-api-refunds'), right: hub => (hub.repos.delete('product-api-refunds'), rename(hub, 'app-api-refunds', 'product-api-refunds')) },
    'both, and the wrong one has the old name': { renamed: true, wrong: hub => hub.repo('app-api-refunds'), right: hub => hub.repos.delete('app-api-refunds') },
    'somebody gave ours the old name back': { renamed: true, wrong: hub => rename(hub, 'product-api-refunds', 'app-api-refunds'), right: hub => rename(hub, 'app-api-refunds', 'product-api-refunds') },
    'read-only, and opened again': { renamed: false, wrong: hub => { hub.repos.get('app-api-refunds')!.archived = true }, right: hub => { hub.repos.get('app-api-refunds')!.archived = false } },
    'neither, and an owner brings it back': { renamed: false, wrong: hub => { kept = hub.repos.get('app-api-refunds')!; hub.repos.delete('app-api-refunds') }, right: hub => hub.repos.set('app-api-refunds', kept) }
  }
  for (const [what, { renamed, wrong, right }] of Object.entries(ways)) {
    const { hub, before } = await early(), last = renamed ? await run(hub, folder, { before: before.seen }) : before, ours = hub.repos.get(renamed ? 'product-api-refunds' : 'app-api-refunds')
    await wrong(hub)
    const red = await run(hub, folder, { before: last.seen })
    assert.equal(red.good, false, what)
    await right(hub)
    const green = await run(hub, folder, { before: red.seen })
    assert.ok(green.good, `${what}: ${green.said.join('\n')}`)
    assert.equal(hub.repos.get('product-api-refunds'), ours, what)
    assert.ok(!hub.repos.has('app-api-refunds'), what)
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

/** Everything that gets its new name in one change, and the team that answers for it: all of our own but `.github`, and every app. */
const OURS: Record<string, string> = {
  'company-handbook': 'platform', 'company-org': 'security', 'company-specs': 'platform',
  'platform-agents': 'platform', 'platform-archetypes': 'platform', 'platform-cli': 'platform', 'platform-clusters': 'platform', 'platform-deployments': 'platform', 'platform-images': 'platform', 'platform-workflows': 'platform',
  'product-api-payouts': 'settlement', 'product-api-refunds': 'checkout', 'product-web-merchant-app': 'merchants',
  'security-guardrails': 'security', 'security-scanning': 'security', 'security-scanning-results': 'security'
}
const old = (name: string) => name.replace(/^(company|platform|security)-/, '').replace(/^product-/, 'app-'), names = Object.keys(OURS)
/** The list with all of these: before their new names, in the change that brings them, and once GitHub has them. */
function together(when: 'before' | 'now' | 'later', ...change: [string, string][]): Files {
  const lines = names.map(name => {
    const was = when === 'now' ? old(name) : when === 'before' && name.startsWith('product-') ? name.replace(/^product-[a-z]+-/, '') : undefined
    const more = [`team: ${OURS[name]}`, ...(was ? [`was: ${was}`] : []), ...(name === 'security-scanning-results' ? ['visibility: private'] : [])]
    return `${when === 'before' ? old(name) : name}: ${more.length > 1 ? `{${more.join(', ')}}` : OURS[name]}\n`
  })
  const others = list.replaceAll(/^(company|product)-.*\n/gm, '')
  return { 'repositories.yaml': change.reduce((text, [from, to]) => { assert.ok(text.includes(from), from); return text.replace(from, to) }, others.replace('platform-deployments: platform\n', lines.join(''))) }
}

test('All of our own and every app get their new names in one change', async () => {
  assert.deepEqual(no(together('now'), together('before')), [])
  const { hub, before } = await earlyWith(together('later'), names), folder = folderWith(together('now')), were = names.map(name => all(hub.repos.get(old(name))!)), others = [...hub.repos.values()].filter(one => !names.some(name => old(name) === one.name)).map(all)
  // Below the pull request stand these, and nothing else.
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
    last = await run(hub, folderWith(together(when)), { before: forEverybody(last.seen, folder) })
    assert.ok(last.good && nothing(last), last.said.join('\n'))
    assert.deepEqual(hub.done, [], when)
  }
  // Somebody makes one with a name of before. It has no line, and it says nothing about ours.
  hub.repo('clusters')
  const other = await run(hub, folderWith(together('later')), { before: forEverybody(last.seen, folder) })
  assert.deepEqual(other.notes.filter(note => note.stops).map(note => note.hidden ?? note.say), ['clusters has no line in repositories.yaml.'])
  assert.deepEqual(hub.done, [])
})

test('was of one of our own is its name without the word in front, and goes once GitHub has the new one', () => {
  const only = (name: string, was: string) => `was names the same repository, so in the line of ${name} it can only be ${old(name)}, and not ${was}.`
  for (const was of ['people', 'agents', 'refunds', 'Clusters', 'platform-clusters', 'security-clusters', 'company-clusters']) assert.deepEqual(no(together('now', ['was: clusters}', `was: ${was}}`]), together('before')), [only('platform-clusters', was)])
  for (const was of ['lists', 'specs', 'company-org', 'security-org']) assert.deepEqual(no(together('now', ['was: org}', `was: ${was}}`]), together('before')), [only('company-org', was)])
  // An owner gives these three their names by hand, so their lines may come without it.
  assert.deepEqual(no(together('now', ['{team: platform, was: handbook}', 'platform'], ['{team: security, was: org}', 'security'], ['{team: platform, was: specs}', 'platform']), together('before')), [])
  assert.deepEqual(no(together('later'), together('now')), [])
  assert.deepEqual(no(together('now', ['was: clusters}', 'was: clusters, retired: 2026-12-25}']), together('before')), ["The platform can't do without platform-clusters, so it can't end."])
  // The name alone is no line of ours any more. Only the files from before may still say it.
  assert.deepEqual(check(folderWith(together('later', ['platform-clusters: platform', 'clusters: platform'])), undefined, TODAY).map(one => one.text.slice(0, 47)), ["clusters can't be the repository of an app, so "])
  // It never comes back, and it is never left out from the start.
  assert.deepEqual(no(together('later', ['platform-clusters: platform', 'platform-clusters: {team: platform, was: clusters}']), together('later')), ['There is no repository clusters here that could get a new name, so write platform-clusters: platform.'])
  assert.deepEqual(no(together('now', ['{team: platform, was: clusters}', 'platform']), together('before')), ['clusters gets a new name here, so say what it was: platform-clusters: {team: platform, was: clusters}.'])
  assert.deepEqual(said('{everywhereBut: [company-org, clusters]}', together('now'), together('before')), ['settings/rules/where.yaml:4: clusters is called platform-clusters from now on, so write the new name into the line approval too.'])
})

test('An owner gave three new names by hand, right before their lines came in: nothing is left to do, and nobody loses a right', async () => {
  const three = names.filter(name => name.startsWith('company-')), folder = folderWith(together('later')), { hub, before } = await earlyWith(together('later'), three)
  const were = [...hub.repos.values()].map(all)
  for (const name of three) assert.equal((await hub.fetch(`https://api.github.com/repos/pavedroads/${old(name)}`, { method: 'PATCH', body: JSON.stringify({ name }) })).status, 200)
  hub.changes.length = 0
  let last = before.seen
  for (const turn of ['first', 'second']) {
    const after = await run(hub, folder, { before: last })
    assert.ok(after.good && nothing(after), `${turn}: ${after.said.join('\n')}`)
    assert.deepEqual(hub.done, [], turn)
    assert.deepEqual([...hub.repos.values()].map(all), were, turn)
    last = forEverybody(after.seen, folder)
  }
})

test('was went too early: no empty one takes the place, and nobody loses a right', async () => {
  const { hub, before } = await earlyWith(together('later'), names), folder = folderWith(together('later')), were = [...hub.repos.values()].map(all)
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
  const mended = await run(hub, folderWith(together('now')), { before: last })
  assert.ok(mended.good, mended.said.join('\n'))
  assert.deepEqual(hub.done, names.map(name => `PATCH /repos/pavedroads/${old(name)}`))
})
