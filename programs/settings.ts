// GitHub's settings, as the files in settings/ say.
//
//   node programs/settings.ts            says what differs, and changes nothing
//   node programs/settings.ts --write    puts it right, and reads it back
//
//   --only WORDS     only these, with commas: organization,rules,starts … or the name of a repository
//   --news FILE      what strangers may not read, locked for Pave
//   --before FOLDER  the files as they stood before a merge. What this merge itself brings is no news for anybody
//
// Everybody can read the runs of this repository. So a run on GitHub says how many settings differ, and nothing more.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { namesOnGitHub, ORGANISATION, readOrg, type Org, type Problem, type Repository } from './files.ts'
import { GitHub } from './github.ts'
import { writeNews } from './news.ts'
import { rulesFor, stands, STARTS, startsPolicy, type Rule } from './rules.ts'
import { readSettings, type AppLine, type Fields, type Settings } from './settings-files.ts'

const O = `/orgs/${ORGANISATION}`, SECURITY = `${O}/code-security/configurations`

/** All that settings.yml may change on GitHub. */
export const SETTINGS_MAY = [
  `PATCH ${O}`,
  `PUT ${O}/settings/immutable-releases`,
  `PUT ${O}/actions/permissions`,
  `PUT ${O}/actions/permissions/{part}`,
  `POST ${SECURITY}`,
  `PATCH ${SECURITY}/{configuration}`,
  `PUT ${SECURITY}/{configuration}/defaults`,
  `POST ${SECURITY}/{configuration}/attach`,
  `POST /repos/${ORGANISATION}/{listed}/rulesets`,
  `PUT /repos/${ORGANISATION}/{listed}/rulesets/{rule}`,
  `POST /repos/${ORGANISATION}/{listed}/actions/policies`,
  `PUT /repos/${ORGANISATION}/{listed}/actions/policies/{policy}`
]

/** What each part is called on GitHub, and how it is written. In this order, because the list of actions counts only once it is switched on. */
const PARTS: [string, 'PATCH' | 'PUT', string][] = [
  ['organization', 'PATCH', O],
  ['immutable-releases', 'PUT', `${O}/settings/immutable-releases`],
  ['permissions', 'PUT', `${O}/actions/permissions`],
  ['selected-actions', 'PUT', `${O}/actions/permissions/selected-actions`],
  ['workflow', 'PUT', `${O}/actions/permissions/workflow`],
  ['fork-pr-contributor-approval', 'PUT', `${O}/actions/permissions/fork-pr-contributor-approval`],
  ['self-hosted-runners', 'PUT', `${O}/actions/permissions/self-hosted-runners`]
]

export type Difference = {
  say: string                       // for Security
  about: string                     // what --only names
  fix?: () => Promise<unknown>      // none: only a person can mend it
}
export type Options = {
  folder: string
  write?: boolean
  only?: string[]
  before?: string
  open?: boolean
  token?: string
  fetch?: typeof globalThis.fetch
  wait?: (seconds: number) => Promise<void>
  tell?: (line: string) => void
}
export type Result = { good: boolean, details: string[], problems: Problem[] }

export async function settings(options: Options): Promise<Result> {
  const { folder, open = false, tell = console.log, wait = seconds => new Promise(done => setTimeout(done, seconds * 1000)) } = options
  const { org, problems } = readOrg(folder), read = readSettings(folder, org.repositories.values())
  problems.push(...read.problems)
  for (const problem of problems) tell(`Mistake in ${problem.file}, line ${problem.line}: ${problem.text}`)
  if (problems.some(problem => problem.stops)) { tell('Nothing was looked at or changed, because a file has a mistake.'); return { good: false, details: [], problems } }

  const fetch = options.fetch ?? globalThis.fetch
  const github = new GitHub({ token: options.token ?? '', may: options.write ? SETTINGS_MAY : [], listed: namesOnGitHub(org), fetch, wait })
  const compareNow = async (ask = github, repositories = org, wanted = read.settings) => (await compare(ask, repositories, wanted, fetch)).filter(one => !options.only || options.only.includes(one.about) || options.only.includes(one.about.split(' ')[0]!))
  const list = (title: string, differences: Difference[]) => { if (open) { tell(title); for (const one of differences) tell(`  ${one.say}`) } }

  const once = remembering(github), first = await compareNow(once), mine = first.filter(one => one.fix), theirs = first.filter(one => !one.fix)
  const came = options.before && mine.length ? await cameWithMerge(options.before, org, mine, (repositories, wanted) => compareNow(once, repositories, wanted)) : []
  const details = first.filter(one => !came.includes(one)).map(one => one.say)
  if (!first.length) { tell('GitHub is as the files say.'); return { good: true, details, problems } }
  if (mine.length) { tell(`${mine.length} ${mine.length === 1 ? 'setting differs' : 'settings differ'} from the files.`); list(options.write ? 'Put right now:' : 'Would put right:', mine) }
  if (came.length) tell(`${came.length === mine.length ? 'All' : came.length} of them came with this merge, so nobody is called for them.`)
  if (theirs.length) { tell(`${theirs.length} ${theirs.length === 1 ? 'thing' : 'things'} only a person can put right.`); list('For Security:', theirs) }
  if (!options.write || !mine.length) return { good: !first.length, details, problems }

  for (const one of mine) await one.fix!().catch(error => { details.push(`Not done: ${one.say}: ${error.message}`); if (open) tell(`  NOT done: ${one.say}. ${error.message}`) })
  // GitHub sometimes says yes and changes nothing, and sometimes it needs a moment.
  let left: Difference[] = []
  for (let turn = 0; turn < 3; turn++) {
    left = (await compareNow()).filter(one => one.fix)
    if (!left.length) break
    await wait(5)
  }
  if (left.length) { tell(`${left.length} did not take.`); list('Still not so:', left); details.push(...left.map(one => `Did not take: ${one.say}`)) }
  else tell('Read back: all of them are as the files say.')
  return { good: !left.length && !theirs.length, details, problems }
}

/** What GitHub lacks only because this merge has just brought it. A place where GitHub was not as the files before the merge said is somebody's hand, and Security hears of all of it. */
async function cameWithMerge(before: string, now: Org, mine: Difference[], compare: (org: Org, wanted: Settings) => Promise<Difference[]>): Promise<Difference[]> {
  if (!existsSync(join(before, 'settings'))) return []
  const { org, problems } = readOrg(before, undefined, true), then = readSettings(before, org.repositories.values())
  if ([...problems, ...then.problems].some(problem => problem.stops)) return []
  // One that gets a new name with this merge is the same repository in the files from before.
  for (const { name, was } of now.repositories.values()) {
    const line = was && org.repositories.get(was)
    if (line) org.repositories.delete(was), org.repositories.set(name, { ...line, name, was })
  }
  const hands = new Set((await compare(org, then.settings)).map(one => one.about))
  return mine.filter(one => !hands.has(one.about))
}

/** The same GitHub, and each question goes there once. */
function remembering(github: GitHub): GitHub {
  const known = new Map<string, Promise<unknown>>(), once = (key: string, ask: () => Promise<unknown>): Promise<any> => { if (!known.has(key)) known.set(key, ask()); return known.get(key)! }
  return Object.assign(Object.create(github) as GitHub, { get: (path: string) => once(path, () => github.get(path)), all: (path: string, field?: string) => once(`${path} ${field ?? ''}`, () => github.all(path, field)), send: (...what: Parameters<GitHub['send']>) => github.send(...what) })
}

/** One of our repositories, and the name that it has on GitHub at this moment. */
type Place = Repository & { at: string }

async function compare(github: GitHub, org: Org, wanted: Settings, fetch: typeof globalThis.fetch): Promise<Difference[]> {
  const found: Difference[] = []
  const organisation = await github.get<Fields>(O) ?? {}
  for (const [name, method, path] of PARTS) {
    const want = wanted.parts.get(name)!, now = name === 'organization' ? organisation : await github.get<Fields>(path) ?? {}
    const wrong = Object.keys(want).filter(field => !same(want[field], now[field]))
    if (wrong.length) found.push({ about: name, say: `${name}: ${wrong.map(field => `${field} is ${show(now[field])}, and should be ${show(want[field])}`).join('; ')}`, fix: () => github.send(method, path, name === 'organization' ? Object.fromEntries(wrong.map(field => [field, want[field]])) : want) })
  }
  // A line can be there before its repository, or before its new name: people.yml makes both. The Free plan takes no rules for a private one.
  const there = new Set((await github.all<{ name: string }>(`${O}/repos?type=all`)).map(one => one.name))
  const open = [...org.repositories.values()].filter(one => !one.private && !one.retired).flatMap((line): Place[] => {
    const at = [line.name, line.was].find(name => name && there.has(name))
    return at ? [{ ...line, at }] : []
  })
  found.push(...await security(github, open, wanted))
  found.push(...(await Promise.all(open.map(async repository => [
    ...await rules(github, repository, rulesFor(repository, wanted.rules)),
    ...(stands(wanted.rules, STARTS, repository) ? await starts(github, repository, wanted.starts) : [])
  ]))).flat())
  for (const { what, want, field, look, where } of wanted.buttons) {
    const click = (more: string) => found.push({ about: 'buttons', say: `${what}: ${more}, and should be ${want}. Only an owner can change that: ${where}.` })
    if (field) for (const [name, value] of Object.entries(field)) if (!same(value, organisation[name])) click(`${name} is ${show(organisation[name])}`)
    if (look === 'apps') found.push(...compareApps(wanted.apps, await github.all(`${O}/installations`, 'installations')))
    if (look === 'tokens') {
      const tokens = (await github.all(`${O}/personal-access-tokens`)).length, asked = (await github.all(`${O}/personal-access-token-requests`)).length
      if (tokens + asked) click(`there are ${tokens} approved and ${asked} asked for`)
    }
    if (look === 'images') for (const name of await closedImages(github, fetch, open.find(one => one.name === 'platform-images'))) found.push({ about: 'images', say: `Strangers can't fetch ghcr.io/${ORGANISATION}/${name}. An owner opens it: ${where}.` })
  }
  return found
}

async function security(github: GitHub, repositories: Place[], { configurations, defaults }: Settings): Promise<Difference[]> {
  const found: Difference[] = [], there = await github.all<Fields>(SECURITY), standard = await github.get<{ default_for_new_repos: string, configuration: Fields }[]>(`${SECURITY}/defaults`) ?? []
  for (const want of configurations) {
    const now = there.find(one => one.name === want.name)
    if (!now) { found.push({ about: 'security', say: `The security configuration ${want.name} is not there`, fix: () => github.send('POST', SECURITY, want) }); continue }
    const wrong = Object.keys(want).filter(field => !same(want[field], now[field]))
    if (wrong.length) found.push({ about: 'security', say: `${want.name}: ${wrong.map(field => `${field} is ${show(now[field])}, and should be ${show(want[field])}`).join('; ')}`, fix: () => github.send('PATCH', `${SECURITY}/${now.id}`, want) })
    const forNew = defaults[String(want.name)]?.default_for_new_repos, is = standard.find(one => one.configuration.name === want.name)?.default_for_new_repos ?? 'none'
    if (forNew && forNew !== is) found.push({ about: 'security', say: `${want.name} is for ${is} new repositories, and should be for ${forNew}`, fix: () => github.send('PUT', `${SECURITY}/${now.id}/defaults`, { default_for_new_repos: forNew }) })
    if (forNew !== 'public') continue
    const each = await Promise.all(repositories.map(async ({ name, at }) => ({ name, at, has: await github.get<{ status: string, configuration?: Fields }>(`/repos/${ORGANISATION}/${at}/code-security-configuration`) })))
    for (const { name, at, has } of each) {
      const its = String(has?.configuration?.name ?? 'none'), status = has?.status ?? 'none'
      if (its === want.name && ['enforced', 'attached'].includes(status)) continue
      found.push({ about: `security ${name}`, say: `${name} has the security configuration ${its} (${status}), and should have ${want.name}`, fix: async () => github.send('POST', `${SECURITY}/${now.id}/attach`, { scope: 'selected', selected_repository_ids: [(await github.get(`/repos/${ORGANISATION}/${at}`)).id] }) })
    }
  }
  return found
}

async function rules(github: GitHub, { name, at }: Place, wanted: Rule[]): Promise<Difference[]> {
  const path = `/repos/${ORGANISATION}/${at}/rulesets`, found: Difference[] = [], there = await github.all<{ id: number, name: string }>(path)
  for (const want of wanted) {
    const it = there.find(one => one.name === want.name)
    if (!it) { found.push({ about: `rules ${name}`, say: `${name} has no rule ${want.name}`, fix: () => github.send('POST', path, want) }); continue }
    const wrong = differs(want, await github.get<Rule>(`${path}/${it.id}`))
    if (wrong.length) found.push({ about: `rules ${name}`, say: `${name}, rule ${want.name}: ${wrong.join('; ')}`, fix: () => github.send('PUT', `${path}/${it.id}`, want) })
  }
  // Taking a rule away is never left to a program.
  for (const { name: other } of there) if (!wanted.some(one => one.name === other)) found.push({ about: `rules ${name}`, say: `${name} has a rule ${other} that stands in no file for it. Somebody has to look whose it is.` })
  return found
}

/** What is different in a rule on GitHub. What we do not name has to be GitHub's own "nothing". */
export function differs(want: Rule, now?: Rule): string[] {
  if (!now) return ['it is gone']
  const wrong: string[] = []
  const compare = (what: string, a: unknown, b: unknown) => { if (!same(a, b)) wrong.push(`${what} is ${show(b)}, and should be ${show(a)}`) }
  compare('target', want.target, now.target)
  compare('enforcement', want.enforcement, now.enforcement)
  if (!now.bypass_actors) wrong.push('GitHub does not say who may go around it')
  else compare('who may go around it', want.bypass_actors.map(one => ({ ...one })), now.bypass_actors)
  compare('include', want.conditions.ref_name.include, now.conditions?.ref_name?.include)
  compare('exclude', want.conditions.ref_name.exclude, now.conditions?.ref_name?.exclude)
  const types = (rule: Rule) => rule.rules.map(one => one.type).sort()
  compare('the list of its parts', types(want), types(now))
  for (const { type, parameters = {} } of want.rules) {
    const has = now.rules.find(one => one.type === type)?.parameters ?? {}
    for (const field of new Set([...Object.keys(parameters), ...Object.keys(has)])) {
      if (field in parameters ? same(parameters[field], has[field]) : isNothing(field, has[field])) continue
      wrong.push(`${type}: ${field} is ${show(has[field])}${field in parameters ? `, and should be ${show(parameters[field])}` : ', and no file says so'}`)
    }
  }
  return wrong
}

const isNothing = (field: string, value: unknown): boolean =>
  value === null || value === undefined || value === false || value === '' || (Array.isArray(value) && !value.length)
  || (field === 'allowed_merge_methods' && same(value, ['merge', 'rebase', 'squash']))
  || (typeof value === 'object' && Object.values(value!).every(one => isNothing('', one)))

async function starts(github: GitHub, { name, at }: Place, events: string[]): Promise<Difference[]> {
  const path = `/repos/${ORGANISATION}/${at}/actions/policies`, want = startsPolicy(events)
  const it = (await github.all<{ id: number, name: string }>(path, 'policies')).find(one => one.name === STARTS)
  if (!it) return [{ about: `starts ${name}`, say: `${name} has no list of what may start a workflow`, fix: () => github.send('POST', path, want) }]
  const now = await github.get(`${path}/${it.id}`), list = now?.rules?.find((rule: { type: string }) => rule.type === 'restrict_action_events')?.parameters?.allowed_events
  // GitHub writes "for all workflows" into it by itself (seen on 25 December).
  const forAll = isNothing('', now?.conditions) || same(now.conditions, { workflow_path: { include: ['~ALL'], exclude: [] } })
  if (now?.enforcement === 'active' && now.rules.length === 1 && same(events, list) && forAll) return []
  return [{ about: `starts ${name}`, say: `${name}: the list of what may start a workflow is ${show(list)} (${now?.enforcement}, for ${forAll ? 'all workflows' : show(now.conditions)}), and should be ${show(events)} for all`, fix: () => github.send('PUT', `${path}/${it.id}`, want) }]
}

type Installation = { app_id: number, app_slug: string, permissions: Record<string, string>, events: string[], repository_selection: string, suspended_at: string | null }
export function compareApps(apps: AppLine[], there: Installation[]): Difference[] {
  const found: Difference[] = [], say = (text: string) => found.push({ about: 'apps', say: text })
  for (const app of apps) {
    const now = there.find(one => one.app_id === app.id)
    if (!now) { say(`The App ${app.name} is not installed`); continue }
    const may: Record<string, string> = { ...app.may, metadata: 'read' }
    for (const right of new Set([...Object.keys(may), ...Object.keys(now.permissions)])) {
      if (may[right] !== now.permissions[right]) say(`The App ${app.name} may ${now.permissions[right] ? `${now.permissions[right]} ${right}` : `do nothing with ${right}`}, and apps.yaml says ${may[right] ?? 'nothing'}`)
    }
    if (now.events.length) say(`The App ${app.name} hears of ${now.events.join(', ')}, and no file says so`)
    if ((now.repository_selection === 'all') !== (app.sits === 'everywhere')) say(`The App ${app.name} sits in ${now.repository_selection} repositories, and apps.yaml says ${app.sits}`)
    if (now.suspended_at) say(`The App ${app.name} is switched off`)
  }
  for (const other of there) if (!apps.some(app => app.id === other.app_id)) say(`The App ${other.app_slug} is installed, and has no line in apps.yaml`)
  return found
}

/** Our copies of other people's images. Each has a card in `platform-images`, and each has to be open to everybody. */
async function closedImages(github: GitHub, fetch: typeof globalThis.fetch, place?: Place): Promise<string[]> {
  const cards = place && await github.get<{ name: string }[]>(`/repos/${ORGANISATION}/${place.at}/contents/`) || [], closed: string[] = []
  await Promise.all(cards.map(card => card.name).filter(name => name.endsWith('.yaml')).map(name => `images/${name.replace(/\.yaml$/, '')}`).map(async name => {
    const token = await fetch(`https://ghcr.io/token?service=ghcr.io&scope=repository:${ORGANISATION}/${name}:pull`).then(answer => answer.json()).catch(() => undefined) as { token?: string } | undefined
    const answer = await fetch(`https://ghcr.io/v2/${ORGANISATION}/${name}/tags/list`, { headers: { authorization: `Bearer ${token?.token ?? ''}` } }).catch(() => undefined)
    if (!answer?.ok) closed.push(name)
  }))
  return closed.sort()
}

function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && JSON.stringify(a.map(plain).sort()) === JSON.stringify(b.map(plain).sort())
  return plain(a) === plain(b)
}
/** One text for one value, whatever the order of its fields. */
const plain = (value: unknown): string => JSON.stringify(value, (_, one) => one && typeof one === 'object' && !Array.isArray(one) ? Object.fromEntries(Object.entries(one).sort(([a], [b]) => a < b ? -1 : 1)) : one) ?? 'nothing'
const show = (value: unknown): string => value === undefined ? 'nothing' : typeof value === 'object' ? JSON.stringify(value) : String(value)

if (import.meta.main) {
  const { values } = parseArgs({ options: { write: { type: 'boolean' }, only: { type: 'string' }, folder: { type: 'string', default: '.' }, news: { type: 'string' }, before: { type: 'string' } } })
  try {
    const result = await settings({ folder: values.folder, write: values.write === true, token: process.env.GH_TOKEN ?? '', open: !process.env.GITHUB_ACTIONS, ...(values.only ? { only: values.only.split(',') } : {}), ...(values.before ? { before: values.before } : {}) })
    if (values.news) writeNews(values.folder, values.news, 'settings.yml', result.details)
    process.exitCode = result.good ? 0 : 1
  } catch (error) {
    // The message may name a setting, and everybody can read a run on GitHub.
    console.log(process.env.GITHUB_ACTIONS ? 'GitHub did not answer every question, so this run stops. The next one looks again.' : error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}
