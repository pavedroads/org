// People, teams, repositories, boards and wikis on GitHub, as the files of this repository say.
//
//   node programs/people.ts                    says what it would change, and changes nothing
//   node programs/people.ts --write            does it, and looks again afterwards
//   node programs/people.ts --seen FILE        asks nobody: compares with what the last run saw
//
//   --before FILE    what the last run saw. Without it this is the first run, and it only adds
//   --only-add       takes nothing away from anybody, and says what it left
//   --keep-members   puts nobody out of the organisation, and says who has no line. Rights in teams and repositories still end
//   --only NAMES     only these teams, repositories or people, with commas: --only checkout,team-checkout
//   --keep FILE      writes down what it saw, for the next run and for the check of a pull request
//   --news FILE      what strangers may not read, locked for Pave
//   --copy FILE      in the first run after midnight: all our boards with their cards, locked for Pave
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { boardOf, compare, type Change, type Compared, type Wanted } from './compare.ts'
import { carryOut, PEOPLE_MAY, type Failed } from './change.ts'
import { isFirstToday, writeCopy } from './copy.ts'
import { isList, lineOf, readOrg, readYaml, type Org, type Problem } from './files.ts'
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
  /** Only Pave may send this: accounts that Security lets go, and accounts that are invited again. */
  fromPave?: { goOn?: string[], again?: string[] }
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

export async function people(options: Options): Promise<Result> {
  const { folder, tell = console.log, open = false, today = new Date().toISOString().slice(0, 10) } = options
  const { org, rules, starts, fields, board, problems } = readAll(folder, today)
  for (const problem of problems) tell(`${problem.stops ? 'Mistake' : 'Note'} in ${problem.file}, line ${problem.line}: ${problem.text}`)
  if (!org.accounts.size || !org.teams.size) throw new Error('There is no account or no team left in the files. That can not be meant, so nothing happens.')

  const listed = new Set([...org.repositories.keys(), ...[...org.teams.values()].flatMap(team => team.was ? [`team-${team.was}`] : [])])
  const github = new GitHub({ token: options.token ?? '', may: options.write ? PEOPLE_MAY : [], listed, ...(options.fetch ? { fetch: options.fetch } : {}), ...(options.wait ? { wait: options.wait } : {}) })
  const lookNow = (since?: string) => look(github, org, Object.keys(fields), board.template, since)
  const wanted = (seen: Seen): Wanted => ({
    org, seen, today, fields, board,
    rulesOf: name => rulesFor(org.repositories.get(name)!, rules).map(rule => rule.name),
    startsIn: name => !org.repositories.get(name)!.private && stands(rules, STARTS, name),
    ...(options.fromPave?.goOn ? { goOn: options.fromPave.goOn } : {}), ...(options.fromPave?.again ? { again: options.fromPave.again } : {}),
    // The first run only adds. And a mistake in a list never costs anybody their access. (A team file with a mistake holds up its own team only.)
    ...(options.keepMembers ? { keepMembers: true } : {}),
    onlyAdd: options.onlyAdd || !(options.before ?? options.seen) || problems.some(problem => problem.stops && LISTS.includes(problem.file))
  })

  const asked = (changes: Change[]) => options.only ? changes.filter(change => options.only!.includes(change.about)) : changes
  const compareNow = (seen: Seen): Compared => { const all = compare(wanted(seen)); return { ...all, changes: asked(all.changes), held: asked(all.held) } }

  let seen = options.seen ?? await lookNow(options.before?.at)
  let compared = compareNow(seen)
  const details = compared.changes.concat(compared.held).flatMap(change => change.hidden ?? []).concat(compared.notes.flatMap(note => note.hidden ?? []))
  report(compared, tell, open, options.write)
  let failed: Failed[] = []
  if (options.write) {
    failed = await carryOut(compared.changes, {
      github, org, seen, starts, template: board.template, purposes: new Map([...org.teams.values()].map(team => [team.name, team.purpose])),
      rules: new Map([...rules.files.keys()].map(name => [name, repository => rulesFor(org.repositories.get(repository)!, rules).find(rule => rule.name === name)!])),
      ...(options.wait ? { wait: options.wait } : {})
    }, tell)
    for (const { change, why } of failed) { tell(`NOT done: ${change.say}. ${open || !change.hidden ? why : ''}`); details.push(`Not done: ${change.hidden ?? change.say}: ${why}`) }
    if (compared.changes.some(change => !change.every)) {
      // The new issues are cards by now. The next run goes on from the first look, so that none gets lost in between.
      seen = { ...await lookNow(), at: seen.at }
      const again = compareNow(seen)
      const left = again.changes.filter(change => !change.every && !failed.some(one => one.change.about === change.about))
      if (left.length) tell('GitHub said yes to these, and they are not so:'), left.forEach(change => tell(`  ${change.say}`))
      else if (!failed.length) tell('Looked again: GitHub is as the files say.')
      compared = { ...again, held: compared.held }
      if (left.length) return { ...compared, seen, problems, failed, details, good: false }
    }
  }
  // Our boards are those with a number in the description of a team, and the template.
  const numbers = new Set([board.template, ...seen.teams.map(team => boardOf(team.description))])
  if (options.copy && isFirstToday(options.before?.at, new Date())) tell(await writeCopy(folder, options.copy, github, seen.boards.filter(one => numbers.has(one.number))))
  const good = !failed.length && !problems.some(problem => problem.stops) && !compared.notes.some(note => note.stops)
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
  const read = readRules(folder, org.repositories.keys())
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
  const { values } = parseArgs({ options: { write: { type: 'boolean' }, 'only-add': { type: 'boolean' }, 'keep-members': { type: 'boolean' }, only: { type: 'string' }, folder: { type: 'string', default: '.' }, seen: { type: 'string' }, before: { type: 'string' }, keep: { type: 'string' }, news: { type: 'string' }, copy: { type: 'string' } } })
  const from = (file?: string): { seen?: Seen } => file && existsSync(file) ? { seen: JSON.parse(readFileSync(file, 'utf8')) as Seen } : {}
  const before = from(values.before).seen
  try {
    const result = await people({
      folder: values.folder, ...from(values.seen), ...(before ? { before } : {}),
      write: values.write === true, onlyAdd: values['only-add'] === true, keepMembers: values['keep-members'] === true, ...(values.only ? { only: values.only.split(',') } : {}), ...(values.copy ? { copy: values.copy } : {}),
      token: process.env.GH_TOKEN ?? '', open: !process.env.GITHUB_ACTIONS,
      fromPave: fromPave(process.env.SENDER, process.env.PAYLOAD)
    })
    // A run that did not do all it wanted keeps nothing, so the next one looks back as far as this one.
    if (values.keep && !result.failed.length && !result.problems.some(problem => problem.stops)) writeFileSync(values.keep, JSON.stringify(withoutStrangers(result.seen, readOrg(values.folder).org), null, 1))
    if (values.news) writeNews(values.folder, values.news, 'people.yml', result.details)
    if (!result.good) console.log('Not everything is as it should be. The lines above say what a person has to do.')
    process.exitCode = result.good ? 0 : 1
  } catch (error) {
    console.log(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}

/** Whoever has Write can send such a call, so what comes with it counts from our App `pave` only. */
export function fromPave(sender = '', payload = ''): NonNullable<Options['fromPave']> {
  if (sender !== 'pavedroads-pave[bot]') return {}
  const said = JSON.parse(payload || '{}') ?? {}, names = (list: unknown) => Array.isArray(list) ? list.filter(one => typeof one === 'string') : []
  return { goOn: names(said.goOn), again: names(said.inviteAgain) }
}

/** Everybody can read what a run keeps, so names that do not stand in our files stay out of it. */
export function withoutStrangers(seen: Seen, org: Org): Seen {
  const ours = new Set([...org.accounts.values()].map(account => account.number)), names = new Set([...org.accounts.keys()].map(name => name.toLowerCase()))
  const person = <T extends { login: string, number: number }>(one: T): T => ours.has(one.number) ? one : { ...one, login: 'somebody', number: 0 }
  const known = (list: string[]) => list.filter(login => names.has(login.toLowerCase()))
  return {
    ...seen,
    owners: seen.owners.map(number => ours.has(number) ? number : 0), members: seen.members.map(person),
    invited: known(seen.invited), missed: known(seen.missed),
    teams: seen.teams.map(team => ({ ...team, people: team.people.map(person), waiting: known(team.waiting) })),
    repositories: seen.repositories.map(repository => ({ ...repository, people: repository.people.map(person) })),
    others: seen.others.map(other => ({ name: other.private ? 'a private one' : other.name, private: other.private }))
  }
}
