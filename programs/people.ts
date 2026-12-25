// People, teams, repositories, boards and wikis on GitHub, as the files of this repository say.
//
//   node programs/people.ts                    says what it would change, and changes nothing
//   node programs/people.ts --write            does it, and looks again afterwards
//   node programs/people.ts --seen FILE        asks nobody: compares with what the last run saw
//
//   --before FILE    what the last run saw (programs/last-seen.sh fetches it). When there was no run yet, this one only adds
//   --only-add       takes nothing away from anybody, and says what it left
//   --keep-members   leaves whoever has no line at all to an owner. Their rights in teams and repositories still end
//   --go-on NAMES    these may go, although the check stopped. An owner writes this by hand
//   --invite-again NAMES   a new invitation for these, because the last one ended without a yes
//   --only NAMES     only these teams, repositories or people, with commas: --only checkout,team-checkout
//   --keep FILE      writes down what it saw, for the next run and for the list below a pull request
//   --news FILE      what strangers may not read, locked for Pave
//   --copy FILE      in the first run after midnight: all our boards with their cards, locked for Pave
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { boardOf, compare, forProduct, type Change, type Compared, type Note, type Wanted } from './compare.ts'
import { carryOut, PEOPLE_MAY, type Failed } from './change.ts'
import { isFirstToday, writeCopy } from './copy.ts'
import { isList, lineOf, namesOnGitHub, readOrg, readYaml, repositoryCalled, title, type Org, type Problem } from './files.ts'
import { GitHub } from './github.ts'
import { readRules, rulesFor, stands, STARTS, type Rules } from './rules.ts'
import { look, type Seen } from './seen.ts'
import { writeNews } from './news.ts'

export type Options = {
  folder: string
  write?: boolean
  onlyAdd?: boolean
  keepMembers?: boolean
  only?: string[]
  copy?: string
  seen?: Seen
  before?: Seen
  /** There were runs before, and nothing is left of what they saw. */
  lost?: boolean
  /** What a person agreed to, sent by Pave or written by an owner by hand: accounts that may go, and accounts that are invited again. */
  yes?: { goOn?: string[], again?: string[] }
  today?: string
  token?: string
  fetch?: typeof globalThis.fetch
  wait?: (seconds: number) => Promise<void>
  tell?: (line: string) => void
  /** Names nobody but us may read are printed too. Never in a run on GitHub, because everybody can read those. */
  open?: boolean
}
export type Result = Compared & { seen: Seen, problems: Problem[], failed: Failed[], good: boolean, details: string[] }

const LISTS = ['accounts.yaml', 'guests.yaml', 'repositories.yaml']
const NAMELESS = 'a-team-without-a-file'     // stands above the start of the program: whatever stands below it is not there yet
const LOST: Note = { to: 'security', stops: true, say: 'Nothing is left of what the last run saw. So this one took nothing from anybody, made no repository, and put no issue on a board that came since then. The next one does all of it again, except those issues.' }

export async function people(options: Options): Promise<Result> {
  const { folder, tell = console.log, open = false, today = new Date().toISOString().slice(0, 10), wait = seconds => new Promise(done => setTimeout(done, seconds * 1000)) } = options
  const { org, rules, starts, fields, board, problems } = readAll(folder, today)
  for (const problem of problems) tell(`${problem.stops ? 'Mistake' : 'Note'} in ${problem.file}, line ${problem.line}: ${problem.text}`)
  if (!org.accounts.size || !org.teams.size) throw new Error('There is no account or no team left in the files. That can not be meant, so nothing happens.')

  const github = new GitHub({ token: options.token ?? '', may: options.write ? PEOPLE_MAY : [], listed: namesOnGitHub(org), ...(options.fetch ? { fetch: options.fetch } : {}), wait })
  const lookNow = (known: string[], since?: string) => look(github, org, Object.keys(fields), board.template, { known, since })
  const wanted = (seen: Seen): Wanted => ({
    org, seen, today, fields, board,
    rulesOf: name => rulesFor(org.repositories.get(name)!, rules).map(rule => rule.name),
    startsIn: name => { const line = org.repositories.get(name)!; return !line.private && stands(rules, STARTS, line) },
    ...(options.yes?.goOn ? { goOn: options.yes.goOn } : {}), ...(options.yes?.again ? { again: options.yes.again } : {}),
    // The first run only adds. And a mistake in a list never costs anybody their access. (A team file with a mistake holds up its own team only.)
    ...(options.keepMembers ? { keepMembers: true } : {}),
    onlyAdd: options.onlyAdd || !(options.before ?? options.seen) || problems.some(problem => problem.stops && LISTS.includes(problem.file))
  })

  const asked = (changes: Change[]) => options.only ? changes.filter(change => options.only!.includes(change.about)) : changes
  const compareNow = (seen: Seen): Compared => { const all = compare(wanted(seen)); return { changes: asked(all.changes), held: asked(all.held), notes: options.lost ? [...all.notes, LOST] : all.notes } }

  // Without a last look nobody knows whether a missing repository is new or gone. Then we take it for gone, because an empty one in its place would hide a loss.
  const { before } = options, known = before?.known ?? before?.repositories.map(one => one.name) ?? (options.lost ? [...org.repositories.values()].map(one => one.was ?? one.name) : [])
  const since = before?.cards ?? before?.at
  let seen = options.seen ?? await lookNow(known, since)
  let compared = compareNow(seen)
  const details = [...compared.changes.concat(compared.held).flatMap(change => change.hidden ?? []), ...compared.notes.map(note => `For ${title(note.to)}: ${note.hidden ?? note.say}`)]
  report(compared, tell, open, options.write)
  let failed: Failed[] = [], left: Change[] = []
  if (options.write) {
    failed = await carryOut(compared.changes, {
      github, org, seen, starts, template: board.template, purposes: new Map([...org.teams.values()].map(team => [team.name, team.purpose])),
      rules: new Map([...rules.files.keys()].map(name => [name, repository => rulesFor(org.repositories.get(repository)!, rules).find(rule => rule.name === name)!])),
      wait
    }, tell)
    for (const { change, why } of failed) { tell(`NOT done: ${change.say}. ${open || !change.hidden ? why : ''}`); details.push(`Not done: ${change.hidden ?? change.say}: ${why}`) }
    if (compared.changes.some(change => !change.every)) {
      let again = compared
      // GitHub sometimes needs a moment until it shows what it said yes to: a new name in the list of all repositories, for one.
      for (let turn = 0; turn < 3; turn++) {
        if (turn) await wait(5)
        // The next run goes on from the first look, so that nothing gets lost in between.
        seen = { ...await lookNow(seen.known ?? []), at: seen.at }
        again = compareNow(seen)
        left = again.changes.filter(change => !change.every && !failed.some(one => one.change.about === change.about))
        if (!left.length) break
      }
      if (left.length) tell('GitHub said yes to these, and they are not so:'), left.forEach(change => tell(`  ${change.say}`))
      else if (!failed.length) tell('Looked again: GitHub is as the files say.')
      compared = { ...again, held: compared.held }
    }
    // A card that a team took off stays away. So the time moves on as soon as all cards are in, whatever else went wrong.
    if (failed.some(one => one.change.do.kind === 'add card') && since) seen.cards = since
  }
  // Our boards are those with a number in the description of a team, and the template.
  const numbers = new Set([board.template, ...seen.teams.map(team => boardOf(team.description))])
  if (options.copy && isFirstToday(before?.at, new Date())) tell(await writeCopy(folder, options.copy, github, seen.boards.filter(one => numbers.has(one.number))))
  const good = !failed.length && !left.length && !problems.some(problem => problem.stops) && !compared.notes.some(note => note.stops)
  return { ...compared, seen, problems, failed, details, good }
}

function report({ changes, held, notes }: Compared, tell: (line: string) => void, open: boolean, write = false): void {
  const real = changes.filter(change => !change.every), line = (one: { say: string, hidden?: string }) => `  ${open && one.hidden ? one.hidden : one.say}`
  tell(real.length ? `${write ? 'Differs, and is put right now' : 'Would change on GitHub'}:` : 'Nothing to change: GitHub is as the files say.')
  for (const change of real) tell(line(change))
  if (held.length) { tell('This would take something away, and is left for a person:'); for (const change of held) tell(line(change)) }
  for (const note of notes) tell(`${note.stops ? 'Somebody has to look' : 'To know'} (${note.to}):${line(note).slice(1)}`)
}

/** Everything that people.yml needs from the files. */
export function readAll(folder: string, today: string): { org: Org, rules: Rules, starts: string[], fields: Record<string, unknown>, board: Wanted['board'], problems: Problem[] } {
  const { org, problems } = readOrg(folder, today)
  const read = readRules(folder, org.repositories.values())
  problems.push(...read.problems)
  const list = (file: string): Record<string, unknown> => {
    const { value, problem } = readYaml(file, readFileSync(join(folder, file), 'utf8'))
    if (problem) problems.push(problem)
    return isList(value) ? value : {}
  }
  const board = list('settings/board.yaml'), file = 'settings/board.yaml', text = readFileSync(join(folder, file), 'utf8')
  for (const word of Object.keys(board)) if (!['template', 'public', 'columns'].includes(word)) problems.push({ file, line: lineOf(text, word), stops: true, text: `${word} is no word of this file. It knows template, public, columns.` })
  const { starts } = list('settings/actions.yaml')
  if (!Array.isArray(starts) || !starts.length) problems.push({ file: 'settings/actions.yaml', line: 1, stops: true, text: 'starts has to name what may start a workflow.' })
  return { org, rules: read.rules, starts: Array.isArray(starts) ? starts.map(String) : [], fields: list('settings/repository.yaml'), problems, board: { template: Number(board.template), public: board.public === true, columns: Array.isArray(board.columns) ? board.columns.map(String) : [] } }
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { write: { type: 'boolean' }, 'only-add': { type: 'boolean' }, 'keep-members': { type: 'boolean' }, only: { type: 'string' }, folder: { type: 'string', default: '.' }, seen: { type: 'string' }, before: { type: 'string' }, keep: { type: 'string' }, news: { type: 'string' }, copy: { type: 'string' }, 'go-on': { type: 'string' }, 'invite-again': { type: 'string' } } })
  const from = (file?: string): { seen?: Seen } => file && existsSync(file) ? { seen: JSON.parse(readFileSync(file, 'utf8')) as Seen } : {}
  const before = from(values.before).seen, names = (list = '') => list.split(',').filter(Boolean)
  try {
    if (values.write && !values.before) throw new Error('First fetch what the last run saw, or this run can\'t tell a new repository from one that is gone: sh programs/last-seen.sh last. Then add: --before last/seen.json')
    const result = await people({
      folder: values.folder, ...from(values.seen), ...(before ? { before } : { lost: !!values.before && existsSync(join(dirname(values.before), 'lost')) }),
      write: values.write === true, onlyAdd: values['only-add'] === true, keepMembers: values['keep-members'] === true, ...(values.only ? { only: values.only.split(',') } : {}), ...(values.copy ? { copy: values.copy } : {}),
      token: process.env.GH_TOKEN ?? '', open: !process.env.GITHUB_ACTIONS,
      yes: values['go-on'] || values['invite-again'] ? { goOn: names(values['go-on']), again: names(values['invite-again']) } : fromPave(process.env.SENDER, process.env.PAYLOAD)
    })
    // With a mistake in a file we did not look at everything. Then the last look stays the one that counts.
    if (values.keep && !result.problems.some(problem => problem.stops)) writeFileSync(values.keep, JSON.stringify(forEverybody(result.seen, values.folder), null, 1))
    if (values.news) writeNews(values.folder, values.news, 'people.yml', result.details)
    if (!result.good) console.log('Not everything is as it should be. The lines above say what a person has to do.')
    process.exitCode = result.good ? 0 : 1
  } catch (error) {
    console.log(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}

/** Whoever has Write can send such a call, so what comes with it counts from our App `pave` only. */
export function fromPave(sender = '', payload = ''): NonNullable<Options['yes']> {
  if (sender !== 'pavedroads-pave[bot]') return {}
  const said = JSON.parse(payload || '{}') ?? {}, names = (list: unknown) => Array.isArray(list) ? list.filter(one => typeof one === 'string') : []
  return { goOn: names(said.goOn), again: names(said.inviteAgain) }
}

/** Everybody can read what a run keeps. So what the log leaves out stays out of here too: strangers, private boards, and teams that have no file. */
export function forEverybody(seen: Seen, folder: string): Seen {
  const { org, board } = readAll(folder, seen.at.slice(0, 10))
  const ours = new Map([...org.accounts.values()].map(account => [account.number, account.name])), names = new Set([...org.accounts.keys()].map(name => name.toLowerCase()))
  // One of ours stands here under the name in our files, whatever GitHub calls them today.
  const person = <T extends { login: string, number: number }>(one: T): T => ({ ...one, login: ours.get(one.number) ?? 'somebody', number: ours.has(one.number) ? one.number : 0 })
  const known = (list: string[]) => list.filter(login => names.has(login.toLowerCase()))
  const files = new Set([...org.teams.keys(), ...org.unread].flatMap(name => [name, forProduct(name)]))
  // A team without a file that has a board of ours has ended. Its name stood in our files until then.
  const boards = new Set(seen.boards.filter(one => one.ours).map(one => one.number)), isOurs = (team: Seen['teams'][number]) => files.has(team.slug) || boards.has(boardOf(team.description))
  const teams = seen.teams.map(team => isOurs(team) ? { ...team, people: team.people.map(person), waiting: known(team.waiting) } : { slug: NAMELESS, node: '', description: '', people: [], waiting: [] })
  const shown = new Set([board.template, ...teams.map(team => boardOf(team.description))]), slugs = new Set(teams.map(team => team.slug))
  // One that has ended and is gone was told in this run. That is enough.
  const there = new Set(seen.repositories.map(one => one.name)), remembered = seen.known?.filter(name => there.has(name) || !repositoryCalled(org, name)?.retired)
  return {
    ...seen, ...(remembered ? { known: remembered } : {}),
    owners: seen.owners.map(number => ours.has(number) ? number : 0), members: seen.members.map(person),
    invited: known(seen.invited), missed: known(seen.missed),
    names: Object.fromEntries(Object.entries(seen.names).map(([number, login]) => [number, !login || names.has(login.toLowerCase()) ? login : 'somebody'])),
    teams,
    repositories: seen.repositories.map(repository => ({
      ...repository, ...(repository.private ? { description: '' } : {}), people: repository.people.map(person),
      teams: Object.fromEntries(Object.entries(repository.teams).map(([slug, right]) => [slugs.has(slug) ? slug : NAMELESS, right]))
    })),
    others: seen.others.map(other => ({ name: other.private ? 'a private one' : other.name, private: other.private })),
    boards: seen.boards.map(one => shown.has(one.number) ? one : { node: '', number: one.number, title: '', closed: false, public: false, about: '', columns: [], ours: false })
  }
}
