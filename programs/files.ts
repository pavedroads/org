// Reads the lists and the team files of this repository. Everything that is wrong is named with its file and line.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CORE_SCHEMA, load, YAMLException } from './yaml/reader.ts'

export const ORGANISATION = 'pavedroads'
export const NOBODY = 'no second person'
export const ROLES = ['engineer', 'approver', 'product', 'platform', 'security'] as const
export const DOORS = ['github', 'approval-machine', 'clusters-machine', 'key-services', 'secret-stores', 'sign-in']

/** The platform can't do without these, so none of them ends by a line. Without `org` nobody could even take such a line back. */
const STAYS = ['.github', 'agents', 'clusters', 'deployments', 'golden-paths', 'guardrails', 'handbook', 'images', 'org', 'pave', 'porthos', 'porthos-results', 'specs', 'workflows']
/** Findings that nobody has mended yet. Everything else is public: GitHub takes no rules for a private repository on our plan, and Flux comes without a sign-in. */
const PRIVATE = 'porthos-results'

export type Role = typeof ROLES[number]
export type Member = { name: string, role: Role, away?: string, playedBy?: string }
export type Team = { name: string, was?: string, purpose: string, invented: boolean, members: Member[] }
export type Account = { name: string, number: number, person: string }
export type Repository = { name: string, team: string, private: boolean, retired?: string }
export type Guest = { name: string, reason: string, until: string }
export type Week = { from: string, first: string, second: string }
export type Door = { door: string, platform: string, security: string }
export type Problem = { file: string, line: number, text: string, stops: boolean }

export type Org = {
  accounts: Map<string, Account>
  teams: Map<string, Team>
  unread: string[]              // teams whose file nobody can read: they stay as they are
  repositories: Map<string, Repository>
  guests: Map<string, Guest>
  rota: Week[]
  doors: Door[]
}

const NAME = /^[a-z0-9][a-z0-9-]*$/
const REPOSITORY = /^\.?[a-z0-9][a-z0-9-]*$/
const ACCOUNT = /^[a-z0-9][a-z0-9-]*$/i
const DAY = /^\d{4}-\d{2}-\d{2}$/
type Line = Record<string, unknown>

export const isList = (value: unknown): value is Line => typeof value === 'object' && value !== null && !Array.isArray(value)
export const dayAfter = (day: string, days: number): string => new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10)
const isDay = (value: unknown): value is string => typeof value === 'string' && DAY.test(value) && !Number.isNaN(Date.parse(value))

/** The line of a key, looked for one after the other: lineOf(text, 'members', 'leila-haddad'). */
export function lineOf(text: string, ...keys: string[]): number {
  const lines = text.split('\n')
  let at = 0
  for (const key of keys) {
    const word = new RegExp(`(^|[\\s{,'"])${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]?\\s*:`)
    const next = lines.findIndex((line, n) => n >= at && word.test(line.replace(/\s#.*$/, '').replace(/^#.*$/, '')))
    if (next < 0) break
    at = next
  }
  return at + 1
}

/** One YAML file. An empty one is an empty list. What can't be read comes back as a problem. */
export function readYaml(file: string, text: string): { value: unknown, problem?: Problem } {
  if (text.split('\n').every(line => /^\s*(#.*)?$/.test(line))) return { value: {} }
  try {
    return { value: load(text, { schema: CORE_SCHEMA }) }
  } catch (error) {
    if (!(error instanceof YAMLException)) throw error
    const line = (error.mark?.line ?? 0) + 1
    const key = /^\s*(?:- )?["']?([^:"']+)["']?\s*:/.exec(text.split('\n')[line - 1] ?? '')?.[1]
    const twice = error.reason.startsWith('duplicated') && key
    return { value: undefined, problem: { file, line, stops: true, text: twice ? `${key} stands in line ${lineOf(text, key)} already. One line for each.` : `Nobody can read this line: ${error.reason}.` } }
  }
}

export function readOrg(folder: string, today = new Date().toISOString().slice(0, 10)): { org: Org, problems: Problem[] } {
  const problems: Problem[] = []
  const text = (file: string) => existsSync(join(folder, file)) ? readFileSync(join(folder, file), 'utf8') : ''
  const org: Org = { accounts: new Map(), teams: new Map(), unread: [], repositories: new Map(), guests: new Map(), rota: [], doors: [] }

  /** Every line of a plain list, and a way to complain about it. */
  const eachLine = (file: string, look: (name: string, value: unknown, no: (text: string, stops?: boolean) => void) => void) => {
    const read = readYaml(file, text(file))
    if (read.problem) return void problems.push(read.problem)
    if (!isList(read.value)) return void problems.push({ file, line: 1, stops: true, text: 'This is a list with one line for each name, and nothing else.' })
    for (const [name, value] of Object.entries(read.value)) {
      look(name, value, (said, stops = true) => problems.push({ file, line: lineOf(text(file), name), text: said, stops }))
    }
  }
  /** Refuses every word that a line may not hold. */
  const onlyKnows = (line: Line, words: string[], no: (text: string) => void): boolean => {
    const strange = Object.keys(line).filter(word => !words.includes(word))
    for (const word of strange) no(`${word} is no word of this list. It knows ${words.join(', ')}.`)
    return !strange.length
  }

  eachLine('accounts.yaml', (name, value, no) => {
    const line: Line = isList(value) ? value : { number: value }
    if (!ACCOUNT.test(name)) return no(`${name} can't be the name of an account on GitHub.`)
    if (!onlyKnows(line, ['number', 'person'], no)) return
    if (!Number.isInteger(line.number) || (line.number as number) < 1) return no(`${name} needs the number of the account on GitHub, because a name there can go to somebody else.`)
    const same = [...org.accounts.values()].find(one => one.number === line.number)
    if (same) return no(`${name} has the same number as ${same.name}. One account has one line.`)
    org.accounts.set(name, { name, number: line.number as number, person: String(line.person ?? name) })
  })
  for (const { name, person } of org.accounts.values()) {
    if (person === name) continue
    const first = org.accounts.get(person)
    const no = (said: string) => void problems.push({ file: 'accounts.yaml', line: lineOf(text('accounts.yaml'), name), stops: true, text: said })
    if (!first) no(`${name} belongs to ${person}, and no account here has that name. Is a letter wrong? We count people by it.`)
    else if (first.person !== first.name) no(`${name} belongs to ${person}, and that is a second account too. Name the person's first one.`)
  }

  for (const each of existsSync(join(folder, 'teams')) ? readdirSync(join(folder, 'teams')).sort() : []) {
    const file = `teams/${each}`, name = each.replace(/\.yaml$/, '')
    if (name === each) { problems.push({ file, line: 1, stops: true, text: 'Nobody reads this file. The file of a team ends in .yaml.' }); continue }
    const before = problems.length
    const team = readTeam(file, name, text(file), problems, org)
    if (team) org.teams.set(name, team)
    if (!team || problems.slice(before).some(problem => problem.stops)) org.unread.push(name), org.teams.delete(name)
  }
  for (const team of org.teams.values()) {
    const holder = team.was && (org.teams.get(team.was) ?? [...org.teams.values()].find(other => other !== team && other.was === team.was))
    if (holder) problems.push({ file: `teams/${team.name}.yaml`, line: lineOf(text(`teams/${team.name}.yaml`), 'was'), stops: true, text: `${team.was} belongs to another team.` })
  }

  eachLine('repositories.yaml', (name, value, no) => {
    const line: Line = isList(value) ? value : { team: value }
    if (!REPOSITORY.test(name)) return no(`${name} can't be the name of a repository. Small letters, digits and hyphens.`)
    if (!onlyKnows(line, ['team', 'visibility', 'retired'], no)) return
    if (line.visibility !== undefined && !['public', 'private'].includes(line.visibility as string)) return no(`visibility is public or private, not ${line.visibility}.`)
    if (line.visibility === 'private' && name !== PRIVATE) return no(`${name} can't be private. Only ${PRIVATE} is: on our plan GitHub takes no rules for a private repository, and nobody could fetch it without a sign-in.`)
    if (line.retired !== undefined && !isDay(line.retired)) return no(`retired takes the day it ended, such as ${today}.`)
    if (isDay(line.retired) && line.retired > today) return no(`${name} becomes read-only as soon as this line is merged, so retired takes no day after today, ${today}. Merge the line on the day itself.`)
    if (line.retired && STAYS.includes(name)) return no(`The platform can't do without ${name}, so it can't end.`)
    const said = String(line.team), team = teamCalled(org, said)
    if (!team && !org.unread.includes(said) && !line.retired) return no(`There is no team ${said}. The teams are ${[...org.teams.keys()].join(', ')}.`)
    const owner = team?.name ?? said, wiki = name.startsWith('team-')
    if (wiki && ![said, team?.was].includes(name.slice(5))) return no(`${name} is the wiki of ${name.slice(5)}, so it belongs to that team.`)
    if (wiki && line.retired && team) return no(`${name} is retired, but ${said} still has a file. The name of a team is given once.`)
    // A team with a new name takes its wiki along. The line may still say the old name: it is the same repository.
    const called = wiki ? `team-${owner}` : name
    org.repositories.set(called, { name: called, team: owner, private: line.visibility === 'private', ...(line.retired ? { retired: line.retired as string } : {}) })
  })
  // The wiki comes with the team's file, whether it has a line here or not.
  for (const team of org.teams.keys()) {
    const name = `team-${team}`
    if (!org.repositories.has(name)) org.repositories.set(name, { name, team, private: false })
  }

  eachLine('guests.yaml', (name, value, no) => {
    const line: Line = isList(value) ? value : {}
    if (!onlyKnows(line, ['reason', 'until'], no)) return
    if (!org.accounts.has(name)) return no(`${name} has no number in accounts.yaml.`)
    if (typeof line.reason !== 'string' || !line.reason) return no(`Say why ${name} comes: reason.`)
    if (!isDay(line.until)) return no(`${name} needs a last day: until, such as ${dayAfter(today, 30)}.`)
    if (line.until > dayAfter(today, 30)) return no(`${name} may stay 30 days at most, so until ${dayAfter(today, 30)}.`)
    if (line.until < today) no(`The last day of ${name} was ${line.until}. This line can go.`, false)
    org.guests.set(name, { name, reason: line.reason, until: line.until })
  })

  const everybody = new Set([...org.teams.values()].flatMap(team => team.members.map(member => member.name)))
  eachLine('rota.yaml', (from, value, no) => {
    const line: Line = isList(value) ? value : {}
    if (!onlyKnows(line, ['first', 'second'], no)) return
    if (!isDay(from) || new Date(from).getUTCDay() !== 1) return no(`${from} is no Monday.`)
    const { first, second } = line
    if (typeof first !== 'string' || typeof second !== 'string') return no(`The week from ${from} needs two names: who is called first, and who is called second.`)
    if (first === second) return no(`${first} can't be the second call to themselves.`)
    org.rota.push({ from, first, second })
  })
  org.rota.sort((a, b) => a.from < b.from ? -1 : 1)
  for (const [n, week] of org.rota.entries()) {
    const over = (org.rota[n + 1]?.from ?? '9999') <= today
    const strange = [week.first, week.second].filter(who => !everybody.has(who))
    if (!over && !org.unread.length) for (const who of strange) problems.push({ file: 'rota.yaml', line: lineOf(text('rota.yaml'), week.from), stops: true, text: `${who} is on call from ${week.from}, and is in no team.` })
  }

  eachLine('strong-accounts.yaml', (door, value, no) => {
    const line: Line = isList(value) ? value : {}
    if (!DOORS.includes(door)) return no(`${door} is no door of ours. The doors are ${DOORS.join(', ')}.`)
    if (!onlyKnows(line, ['platform', 'security'], no)) return
    const { platform, security } = line
    if (typeof platform !== 'string' || typeof security !== 'string') return no(`${door} needs two people, one from Platform and one from Security. Where one is missing, write: ${NOBODY}.`)
    if (platform === NOBODY && security === NOBODY) return no(`Nobody could open ${door}. At least one of the two is a person.`)
    const people = { platform, security }
    for (const side of ['platform', 'security'] as const) {
      const account = people[side]
      if (account === NOBODY) continue
      if (!org.accounts.has(account)) return no(`${account} has no number in accounts.yaml.`)
      const person = org.accounts.get(account)!.person
      if (org.teams.has(side) && !org.teams.get(side)!.members.some(member => (member.playedBy ?? member.name) === person)) {
        return no(`${account} is not from ${title(side)}. One of the two has to be.`)
      }
    }
    if (platform !== NOBODY && security !== NOBODY && org.accounts.get(platform)!.person === org.accounts.get(security)!.person) {
      return no(`One person stands behind both accounts. Two people, or write: ${NOBODY}.`)
    }
    org.doors.push({ door, platform, security })
  })
  if (!problems.some(problem => problem.file === 'strong-accounts.yaml')) for (const door of DOORS) if (!org.doors.some(one => one.door === door)) problems.push({ file: 'strong-accounts.yaml', line: 1, stops: true, text: `The line for ${door} is missing: who opens this door?` })

  return { org, problems }
}

function readTeam(file: string, name: string, text: string, problems: Problem[], org: Org): Team | undefined {
  const no = (said: string, ...keys: string[]) => void problems.push({ file, line: lineOf(text, ...keys), text: said, stops: true })
  const { value, problem } = readYaml(file, text)
  if (problem) return void problems.push(problem)
  if (!isList(value) || !isList(value.members) || !Object.keys(value.members).length) return no('This file names nobody. The team stays as it is until it does.')
  if (value.name !== name) return no(`The file is called ${name}, and the team in it ${String(value.name)}.`, 'name')
  if (!NAME.test(name)) return no(`${name} can't be the name of a team. Small letters, digits and hyphens.`, 'name')
  if (isGroup(name)) return no(`${name} can't be the name of a team: our sign-in has a group called like that, and the team would get its rights.`, 'name')
  const invented = value.invented === true
  const played = new Set<string>()
  const members: Member[] = []
  for (const [person, said] of Object.entries(value.members)) {
    const line: Line = isList(said) ? said : { role: said }
    const strange = Object.keys(line).find(word => !['role', 'away', 'playedBy'].includes(word))
    if (strange) return no(`${person}: a member has role, away and playedBy, but not ${strange}.`, 'members', person)
    const role = line.role as Role, playedBy = line.playedBy === undefined ? undefined : String(line.playedBy)
    if (!ROLES.includes(role)) return no(`${person}: ${String(line.role)} does not exist. Use ${ROLES.join(', ')}.`, 'members', person)
    if ((role === 'platform' || role === 'security') && role !== name) return no(`${person}: ${role} stands only in the file of ${title(role)}.`, 'members', person)
    if (line.away !== undefined && !isDay(line.away)) return no(`${person}: away takes the first day back, such as 2027-09-01.`, 'members', person)
    if (playedBy && !invented) return no(`${person} is a real person, so nobody can play them.`, 'members', person)
    if (playedBy && played.has(playedBy)) return no(`${playedBy} plays somebody in this team already.`, 'members', person)
    if (playedBy) played.add(playedBy)
    const account = invented ? playedBy : person
    if (account && !org.accounts.has(account)) return no(`${account} has no number in accounts.yaml.`, 'members', person)
    members.push({ name: person, role, ...(line.away ? { away: line.away as string } : {}), ...(playedBy ? { playedBy } : {}) })
  }
  return { name, purpose: String(value.purpose ?? ''), invented, members, ...(value.was ? { was: String(value.was) } : {}) }
}

/** Groups that our sign-in makes by itself: everyone, on-call, me-leila-haddad, checkout-approver. */
const isGroup = (name: string): boolean => ['everyone', 'on-call'].includes(name) || name.startsWith('me-') || ROLES.some(role => name.endsWith(`-${role}`))

export const title = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1).replaceAll('-', ' ')

/** A team by its name of today or by the one before it. */
export const teamCalled = (org: Org, name: string): Team | undefined => org.teams.get(name) ?? [...org.teams.values()].find(team => team.was === name)

/** The names under which our repositories can stand on GitHub: a wiki still has the old name until people.yml has given it the new one. */
export const namesOnGitHub = (org: Org): Set<string> => new Set([...org.repositories.keys(), ...[...org.teams.values()].flatMap(team => team.was ? [`team-${team.was}`] : [])])

/** What must not happen to a list: a line that goes away, or a name that is given a second time. */
export function comparedWithBefore(before: Org, now: Org, text: string): Problem[] {
  const file = 'repositories.yaml', problems: Problem[] = []
  for (const old of before.repositories.values()) {
    const team = old.name.startsWith('team-') ? teamCalled(now, old.name.slice(5)) : undefined
    const line = now.repositories.get(team ? `team-${team.name}` : old.name)
    if (!line && !(old.name.startsWith('team-') && now.unread.includes(old.team))) {
      problems.push({ file, line: 1, stops: true, text: `The line of ${old.name} is gone. A repository is retired, never forgotten: ${old.name}: {team: ${old.team}, retired: the day}.` })
    } else if (line && old.retired && line.retired !== old.retired) {
      problems.push({ file, line: lineOf(text, old.name), stops: true, text: `${old.name} ended on ${old.retired}. A name is given once, so take another one.` })
    }
  }
  const inTeam = new Set([...now.teams.values()].flatMap(team => team.members.map(member => member.playedBy ?? member.name)))
  for (const { name } of before.guests.values()) if (!now.guests.has(name) && now.accounts.has(name) && !inTeam.has(name)) {
    problems.push({ file: 'accounts.yaml', line: 1, stops: true, text: `${name} is no guest any more, and still has a number here. Take that line out too, or GitHub invites them again.` })
  }
  return problems
}
