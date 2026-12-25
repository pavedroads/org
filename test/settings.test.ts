import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { settings, SETTINGS_MAY, type Options } from '../programs/settings.ts'
import { GitHub } from '../programs/github.ts'
import { readSettings } from '../programs/settings-files.ts'
import { FILES, folderWith } from './company.ts'
import { Settings } from './github-settings.ts'

const NAMES = ['org', 'product-api-refunds', 'product-api-payouts', 'product-web-merchant-app', 'platform-deployments', 'platform-images']
const LISTS = { 'repositories.yaml': `${FILES['repositories.yaml']}platform-images: platform\n` }

function github(names = NAMES): Settings {
  const hub = new Settings()
  for (const name of names) hub.repo(name)
  return hub
}
async function run(hub: Settings, folder = folderWith(LISTS), more: Partial<Options> = {}) {
  const said: string[] = []
  const result = await settings({ folder, write: true, open: true, token: 'key-of-github', fetch: hub.fetch, wait: async () => {}, tell: line => said.push(line), ...more })
  return { ...result, said }
}
/** GitHub as the files say, after a first run. The wikis have their lines and are not there yet: that stops nobody. */
async function settled() {
  const hub = github(), first = await run(hub)
  assert.ok(first.good, first.said.join('\n'))
  hub.changes.length = 0
  return hub
}
const rule = (hub: Settings, repo: string, name: string) => hub.repos.get(repo)!.rulesets.find(one => one.name === name)!

test('a second run changes nothing', async () => {
  const hub = await settled(), second = await run(hub)
  assert.deepEqual(second.said, ['GitHub is as the files say.'])
  assert.deepEqual(hub.changes, [])
})

test('a merge calls nobody for what it brings itself, and Security for what somebody did by hand', async () => {
  const hub = await settled(), before = folderWith(LISTS), folder = folderWith(LISTS), file = join(folder, 'settings/rules/tags.json')
  writeFileSync(file, readFileSync(file, 'utf8').replace(/"include": *\[[^\]]*\]/, '"include": ["refs/tags/another-*"]'))
  // Somebody switched the same rule off in one repository, minutes before the merge.
  rule(hub, 'product-api-refunds', 'tags').enforcement = 'disabled'
  const { details, said, good } = await run(hub, folder, { before, open: false })
  assert.ok(good)
  assert.deepEqual(details.map(line => line.split(':')[0]), ['product-api-refunds, rule tags'], 'the others only waited for this merge')
  assert.match(details[0]!, /enforcement is disabled, and should be active/)
  assert.ok(said.some(line => /^\d+ of them came with this merge, so nobody is called for them\.$/.test(line)), said.join('\n'))
  assert.equal(rule(hub, 'product-api-payouts', 'tags').conditions.ref_name.include[0], 'refs/tags/another-*')
  // The same change without a hand in it, and then without the files from before.
  const quiet = await settled()
  assert.deepEqual((await run(quiet, folder, { before })).details, [])
  assert.ok((await run(await settled(), folder, { before: join(before, 'nothing-here') })).details.length > 1, 'when nobody knows how it was, Security hears everything')
})

/** The files before refunds got its new name, and with it. Another rule changes in the same merge, and one list names refunds. */
function newName(): { before: string, folder: string } {
  const line = (text: string) => ({ 'repositories.yaml': LISTS['repositories.yaml'].replace('product-api-refunds: checkout', text) })
  const before = folderWith(line('app-api-refunds: checkout')), folder = folderWith(line('product-api-refunds: {team: checkout, was: app-api-refunds}')), tags = join(folder, 'settings/rules/tags.json')
  for (const [place, name] of [[before, 'app-api-refunds'], [folder, 'product-api-refunds']] as const) writeFileSync(join(place, 'settings/rules/where.yaml'), `wiki: everywhere\ntags: everywhere\nmain: everywhere\napproval: {everywhereBut: [${name}]}\nversions: everywhere\nstarts: everywhere\n`)
  writeFileSync(tags, readFileSync(tags, 'utf8').replace(/"include": *\[[^\]]*\]/, '"include": ["refs/tags/another-*"]'))
  return { before, folder }
}

/** GitHub as the files before say, while app-api-refunds has its old name. No run makes that any more, because the check refuses such a list. */
async function early(before: string): Promise<Settings> {
  const hub = github(), folder = folderWith(LISTS), where = 'settings/rules/where.yaml'
  writeFileSync(join(folder, where), readFileSync(join(before, where), 'utf8').replace('app-api-refunds', 'product-api-refunds'))
  assert.ok((await run(hub, folder)).good)
  hub.notYet('product-api-refunds', 'app-api-refunds')
  return hub
}

test('A rule was off when the repository got its new name', async () => {
  // people.yml and settings.yml start with the same merge, so the new name comes before this run, after it, or in the middle.
  for (const when of ['before', 'after', 'in the middle']) {
    const { before, folder } = newName(), hub = await early(before)
    const it = hub.repos.get('app-api-refunds')!, rename = () => hub.fetch('https://api.github.com/repos/pavedroads/app-api-refunds', { method: 'PATCH', body: '{"name": "product-api-refunds"}' })
    it.rulesets.find(one => one.name === 'versions')!.enforcement = 'disabled'
    if (when === 'before') await rename()
    const fetch: typeof globalThis.fetch = async (input, init) => {
      const answer = await hub.fetch(input, init)
      if (when === 'in the middle' && String(input).includes('/orgs/pavedroads/repos') && !hub.repos.has('product-api-refunds')) await rename()
      return answer
    }
    const { details, good, said } = await run(hub, folder, { before, open: false, fetch })
    assert.ok(good, `${when}: ${said.join('\n')}`)
    assert.deepEqual(details.map(line => line.split(':')[0]).sort(), ['product-api-refunds, rule tags', 'product-api-refunds, rule versions'], when)
    assert.equal(it.rulesets.find(one => one.name === 'versions')!.enforcement, 'active', when)
  }
})

test('a new name alone calls nobody', async () => {
  for (const when of ['before', 'after']) {
    const { before, folder } = newName(), hub = await early(before)
    if (when === 'before') await hub.fetch('https://api.github.com/repos/pavedroads/app-api-refunds', { method: 'PATCH', body: '{"name": "product-api-refunds"}' })
    const { details, good } = await run(hub, folder, { before, open: false })
    assert.deepEqual([good, details], [true, []], when)
    assert.equal(hub.repos.get(when === 'before' ? 'product-api-refunds' : 'app-api-refunds')!.rulesets.find(one => one.name === 'tags')!.conditions.ref_name.include[0], 'refs/tags/another-*', when)
  }
})

test('our own get their new names in this minute: every rule stays, every image is still looked at, and nobody is called for the names', async () => {
  const lines = (text: string) => ({ 'repositories.yaml': LISTS['repositories.yaml'].replace(/^platform-(deployments|images): platform$/gm, text) }), where = 'settings/rules/where.yaml'
  const before = folderWith(lines('$1: platform')), folder = folderWith(lines('platform-$1: {team: platform, was: $1}'))
  writeFileSync(join(before, where), readFileSync(join(folder, where), 'utf8').replaceAll('"platform-images"', '"images"'))
  for (const when of ['before', 'after', 'in the middle']) {
    const hub = await settled(), all = () => JSON.stringify([...hub.repos.values()].map(({ id, rulesets, policies }) => [id, rulesets, policies]).sort())
    for (const name of ['deployments', 'images']) hub.notYet(`platform-${name}`, name)
    const were = all(), rename = async () => { for (const name of ['deployments', 'images']) await hub.fetch(`https://api.github.com/repos/pavedroads/${name}`, { method: 'PATCH', body: `{"name": "platform-${name}"}` }) }
    hub.images.set('images/node-26', false)
    if (when === 'before') await rename()
    const fetch: typeof globalThis.fetch = async (input, init) => {
      const answer = await hub.fetch(input, init)
      if (when === 'in the middle' && String(input).includes('/orgs/pavedroads/repos') && !hub.repos.has('platform-images')) await rename()
      return answer
    }
    const { details } = await run(hub, folder, { before, open: false, fetch })
    assert.deepEqual(details, ["Strangers can't fetch ghcr.io/pavedroads/images/node-26. An owner opens it: the page of the package, Package settings."], when)
    assert.equal(all(), were, when)
    assert.ok(hub.changes.every(one => one.method === 'PATCH' && Object.keys(one.body).join() === 'name'), when)
  }
})

test('both names are there: the rules of the one with the new name go on, and the other one stops nobody', async () => {
  const hub = await settled(), { folder } = newName()
  hub.repo('refunds', { private: true })
  rule(hub, 'product-api-refunds', 'versions').enforcement = 'disabled'
  assert.ok((await run(hub, folder)).good, 'GitHub answers no question about the rules of a private one')
  assert.equal(rule(hub, 'product-api-refunds', 'versions').enforcement, 'active')
  assert.deepEqual(hub.repos.get('refunds')!.rulesets, [])
})

test('An owner lets themself through', async () => {
  const hub = await settled()
  rule(hub, 'product-api-refunds', 'main').bypass_actors = [{ actor_type: 'OrganizationAdmin', actor_id: null, bypass_mode: 'always' }]
  const after = await run(hub)
  assert.deepEqual(rule(hub, 'product-api-refunds', 'main').bypass_actors, [])
  assert.ok(after.details.some(line => line.startsWith('product-api-refunds, rule main: who may go around it is')), 'Security is told')
})

test('a rule that comes back without the list of who may go around it counts as different', async () => {
  const hub = await settled()
  delete rule(hub, 'product-api-refunds', 'main').bypass_actors
  const { said } = await run(hub, undefined, { write: false })
  assert.ok(said.some(line => line.includes('GitHub does not say who may go around it')))
})

test('something that GitHub switched on by itself in a rule is found', async () => {
  const hub = await settled(), folder = folderWith(LISTS), file = join(folder, 'settings/rules/main.json')
  writeFileSync(file, readFileSync(file, 'utf8').replace(/.*require_extra_approval_for_unattributed_changes.*\n/, ''))
  const { details } = await run(hub, folder, { write: false })
  assert.ok(details.includes('product-api-refunds, rule main: pull_request: require_extra_approval_for_unattributed_changes is true, and no file says so'))
})

test('a stranger who reads the run learns only that something differed', async () => {
  const hub = await settled()
  rule(hub, 'product-api-refunds', 'tags').enforcement = 'disabled'
  hub.there.get('/orgs/pavedroads')!.two_factor_requirement_enabled = false
  const { said } = await run(hub, undefined, { open: false })
  assert.deepEqual(said, ['1 setting differs from the files.', '1 thing only a person can put right.', 'Read back: all of them are as the files say.'])
  assert.equal(rule(hub, 'product-api-refunds', 'tags').enforcement, 'active')
})

test('GitHub says yes and changes nothing', async () => {
  const hub = await settled()
  hub.there.get('/orgs/pavedroads')!.members_can_create_pages = true
  hub.ignored.add('members_can_create_pages')
  const after = await run(hub)
  assert.equal(after.good, false)
  assert.ok(after.said.includes('1 did not take.'))
})

test('The second factor is off', async () => {
  const hub = await settled()
  hub.there.get('/orgs/pavedroads')!.two_factor_requirement_enabled = false
  const after = await run(hub)
  assert.equal(after.good, false, 'a run that ends badly is an alarm')
  assert.match(after.details.join(), /Two-factor sign-in.*should be for everybody/)
  assert.deepEqual(hub.changes, [])
})

test('A key in a commit: the guards that stop it are back within the hour', async () => {
  const hub = await settled()
  hub.configuration.secret_scanning_push_protection = 'disabled'
  hub.attached.delete('product-api-payouts')
  hub.standard = 'none'
  const after = await run(hub)
  assert.ok(after.good, after.said.join('\n'))
  assert.deepEqual([hub.configuration.secret_scanning_push_protection, hub.configuration.dependabot_alerts, hub.standard, hub.attached.has('product-api-payouts')], ['enabled', 'enabled', 'public', true])
})

test('A comment gives an order: the list of what may start a workflow is put right', async () => {
  const hub = await settled(), [policy] = hub.repos.get('product-api-payouts')!.policies
  assert.ok(!policy.rules[0].parameters.allowed_events.includes('issue_comment'))
  policy.rules[0].parameters.allowed_events.push('issue_comment')
  await run(hub)
  assert.ok(!hub.repos.get('product-api-payouts')!.policies[0].rules[0].parameters.allowed_events.includes('issue_comment'))
  // The same list for one workflow only leaves the others open.
  hub.repos.get('product-api-payouts')!.policies[0].conditions = { workflow_path: { include: ['ci.yml'], exclude: [] } }
  assert.equal((await run(hub)).details.length, 1)
  assert.deepEqual(hub.repos.get('product-api-payouts')!.policies[0].conditions.workflow_path.include, ['~ALL'])
})

test('A check with the right name: only the App pave-approval can report it', () => {
  const main = JSON.parse(readFileSync(join(import.meta.dirname, '../settings/rules/main.json'), 'utf8'))
  assert.deepEqual(main.rules.find((one: { type: string }) => one.type === 'required_status_checks').parameters.required_status_checks, [{ context: 'approval', integration_id: 6385411 }])
})

test('a rule that no file knows, a strange App, a right too many, a token and a closed image are told, and nothing is taken away', async () => {
  const hub = await settled()
  hub.repos.get('product-api-refunds')!.rulesets.push({ id: 5, name: 'by-hand' })
  hub.apps[0]!.permissions.administration = 'write'
  hub.apps.push({ app_id: 1, app_slug: 'somebody-elses', permissions: {}, events: [], repository_selection: 'all', suspended_at: null })
  hub.tokens.push({ id: 1 })
  hub.images.set('images/node-26', false)
  const { details } = await run(hub), all = details.join('\n')
  for (const words of ['product-api-refunds has a rule by-hand', 'The App pave may write administration', 'The App somebody-elses is installed', 'there are 1 approved', "Strangers can't fetch ghcr.io/pavedroads/images/node-26"]) assert.ok(all.includes(words), words)
  assert.deepEqual(hub.changes, [])
})

test('an App that is switched off, or that hears of more than we said, is told', async () => {
  const hub = await settled()
  hub.apps[0]!.suspended_at = '2026-12-25T00:00:00Z'
  hub.apps[1]!.events = ['push']
  const { details } = await run(hub)
  assert.ok(details.includes('The App pave is switched off'), details.join('\n'))
  assert.ok(details.includes('The App pave-approval hears of push, and no file says so'))
})

test('a repository that has ended keeps what it has: nobody can change it any more', async () => {
  const hub = await settled(), files = { 'repositories.yaml': LISTS['repositories.yaml'].replace('product-api-refunds: checkout', 'product-api-refunds: {team: checkout, retired: 2026-12-25}') }
  hub.repos.get('product-api-refunds')!.rulesets.length = 0
  assert.deepEqual((await run(hub, folderWith(files))).details, [])
  assert.deepEqual(hub.changes, [])
})

test('until the approval machine answers, main asks for a pull request only', async () => {
  const hub = github(), folder = folderWith(LISTS)
  writeFileSync(join(folder, 'settings/rules/where.yaml'), 'wiki: everywhere\ntags: everywhere\nmain: [org]\napproval: nowhere\nversions: nowhere\nstarts: nowhere\n')
  await run(hub, folder, { only: ['rules'] })
  assert.deepEqual(rule(hub, 'org', 'main').rules.map((one: { type: string }) => one.type), ['deletion', 'non_fast_forward', 'pull_request'])
  assert.deepEqual(hub.repos.get('product-api-refunds')!.rulesets.map(one => one.name), ['tags'])
})

test('an app that nobody has thought of yet has every rule from its first day: a yes before a merge, and only Pave makes a version', async () => {
  const hub = github(), folder = folderWith({ 'repositories.yaml': `${LISTS['repositories.yaml']}product-api-brand-new: checkout\n` })
  hub.repo('product-api-brand-new')
  await run(hub, folder, { only: ['rules'] })
  assert.deepEqual(hub.repos.get('product-api-brand-new')!.rulesets.map(one => one.name).sort(), ['main', 'tags', 'versions'])
  const checks = rule(hub, 'product-api-brand-new', 'main').rules.find((one: { type: string }) => one.type === 'required_status_checks')
  assert.deepEqual(checks?.parameters.required_status_checks, [{ context: 'approval', integration_id: 6385411 }])
  assert.deepEqual(rule(hub, 'product-api-brand-new', 'versions').bypass_actors, [{ actor_type: 'Integration', actor_id: 6385407, bypass_mode: 'always' }])
  for (const name of ['main', 'tags']) assert.deepEqual(rule(hub, 'product-api-brand-new', name).bypass_actors, [], `nobody gets around ${name}`)
})

test('what runs changes only with a yes: platform-deployments asks for the check too, and nobody gets around it', { skip: 'the check is off for one change, and the next change here puts it back' }, async () => {
  const hub = github(), folder = folderWith(LISTS)
  await run(hub, folder, { only: ['rules'] })
  const { rules, bypass_actors } = rule(hub, 'platform-deployments', 'main')
  assert.deepEqual(rules.find((one: { type: string }) => one.type === 'required_status_checks')?.parameters.required_status_checks, [{ context: 'approval', integration_id: 6385411 }])
  assert.deepEqual(bypass_actors, [])
})

test('the settings program can not delete anything, and not change a repository without a line', async () => {
  const hub = github(), client = new GitHub({ token: 'x', may: SETTINGS_MAY, listed: ['product-api-refunds'], fetch: hub.fetch })
  for (const [method, path] of [['DELETE', '/orgs/pavedroads'], ['DELETE', '/repos/pavedroads/product-api-refunds'], ['DELETE', '/repos/pavedroads/product-api-refunds/rulesets/1'], ['PATCH', '/repos/pavedroads/product-api-refunds'], ['PUT', '/repos/pavedroads/other/rulesets/1'], ['PUT', '/orgs/pavedroads/memberships/x']] as const) {
    await assert.rejects(client.send(method, path, {}), /may not do that/, `${method} ${path}`)
  }
})

const mistakes = (file: string, change: (text: string) => string) => {
  const folder = folderWith(), path = join(folder, 'settings', file), before = readFileSync(path, 'utf8'), after = change(before)
  assert.notEqual(before, after, 'the test changes something')
  writeFileSync(path, after)
  return readSettings(folder, []).problems.filter(one => !one.file.endsWith('where.yaml')).map(one => `${one.file.replace('settings/', '')}:${one.line}: ${one.text}`)
}

test('a wrong word is refused with the right one', () => {
  const line = readFileSync(join(import.meta.dirname, '../settings/organization.yaml'), 'utf8').split('\n').findIndex(one => one.includes('members_can_create_pages')) + 1
  assert.deepEqual(mistakes('organization.yaml', text => text.replace('members_can_create_pages', 'member_can_create_pages')), [`organization.yaml:${line}: GitHub knows no member_can_create_pages here. Did you mean members_can_create_pages?`])
  assert.match(mistakes('organization.yaml', text => text.replace('default_repository_permission: none', 'default_repository_permission: nobody'))[0]!, /^organization.yaml:\d+: default_repository_permission can't be nobody. GitHub takes read, write, admin, none./)
  assert.match(mistakes('actions.yaml', text => text.replace('sha_pinning_required: true', 'sha_pinning_required: yes'))[0]!, /needs true or false/)
  assert.match(mistakes('actions.yaml', text => text.replace('schedule,', 'shedule,'))[0]!, /no start called shedule. Did you mean schedule/)
  assert.match(mistakes('repository.yaml', text => text.replace('has_wiki', 'has_wikis'))[0]!, /Did you mean has_wiki\?/)
  assert.match(mistakes('rules/main.json', text => text.replace('require_code_owner_review', 'require_owner_review'))[0]!, /no require_owner_review in the rule pull_request/)
})

test('a security file with a line missing is refused', () => {
  assert.deepEqual(mistakes('security.yaml', text => text.replace(/ {4}secret_scanning_push_protection.*\n/, '')), ['security.yaml:2: secret_scanning_push_protection is missing in every-repository. GitHub would switch it off, so write down what it should be.'])
})

test('a wrong word in buttons.yaml or apps.yaml would end the hourly look, so it is refused', () => {
  const line = readFileSync(join(import.meta.dirname, '../settings/buttons.yaml'), 'utf8').split('\n').findIndex(one => one.startsWith('- what: Two-factor sign-in')) + 1
  assert.equal(mistakes('buttons.yaml', text => text.replace('field: {two_factor', 'feild: {two_factor'))[0], `buttons.yaml:${line}: feild is no word of this file. Did you mean field?`)
  assert.deepEqual(mistakes('buttons.yaml', text => text.replace('two_factor_requirement_enabled', 'two_factor_requirement_enable')), [`buttons.yaml:${line}: The check does not know how to look at two_factor_requirement_enable. Did you mean two_factor_requirement_enabled?`])
  assert.match(mistakes('buttons.yaml', text => text.replace(/ {2}field: \{two_factor.*\n/, ''))[0]!, /The check needs something to look at here/)
  assert.match(mistakes('buttons.yaml', text => text.replace('look: tokens', 'look: token'))[0]!, /how to look at token. Did you mean tokens\?/)
  assert.match(mistakes('buttons.yaml', text => text.replace('seenBy: the hourly check', 'seenBy: the program'))[0]!, /seenBy is "the hourly check" or "Security, monthly"/)
  assert.deepEqual(mistakes('buttons.yaml', text => text.replace(/- what: Installed Apps(.*\n){5}/, '')), ['buttons.yaml:1: The line for apps is missing. Without it nobody looks at it any more.'])
  for (const file of ['buttons.yaml', 'apps.yaml']) assert.deepEqual(mistakes(file, () => ''), [`${file}:1: This file is a list, and nothing stands in it. Then nobody looks at any of it.`])
  assert.match(mistakes('apps.yaml', text => text.replace('  sits: everywhere', '  sit: everywhere')).join('\n'), /sit is no word of this file. Did you mean sits\?\napps.yaml:\d+: sits is missing here/)
})

test('a start that strangers could use is refused', () => {
  for (const start of ['issue_comment', 'issues', 'pull_request_target', 'workflow_run']) assert.match(mistakes('actions.yaml', text => text.replace('starts: [push,', `starts: [push, ${start},`))[0]!, new RegExp(`${start} may never start a workflow`))
})
