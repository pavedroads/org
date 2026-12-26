// Reads the lists and the team files of this repository. Everything that is wrong is named with its file and line.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { appOf, appRepository, componentTypes, longestName, namesOf, plain, tools } from './specs/words.js'
import { CORE_SCHEMA, load, YAMLException } from './yaml/reader.ts'

export const ORGANISATION = 'pavedroads'
export const NOBODY = 'no second person'
export const ROLES = ['engineer', 'approver', 'product', 'platform', 'security'] as const
export const DOORS = ['github', 'approval-machine', 'clusters-machine', 'key-services', 'secret-stores', 'sign-in']

/** The platform can't do without these, so none of them ends by a line. Without `org` nobody could even take such a line back. */
const STAYS: readonly string[] = [...tools, ...plain]
/** Findings that nobody has mended yet. Everything else is public: GitHub takes no rules for a private repository on our plan, and Flux comes without a sign-in. */
const PRIVATE = 'security-scanning-results'
/** The page of the handbook that says why a name stays used. */
const TAKEN = 'name-is-taken'

/** These two get another word behind their team, one that says what is in them. An owner gives both names on GitHub by hand, right before this list comes in, so their lines need no `was`. */
const OTHER_WORD: Record<string, string> = { 'platform-archetypes': 'platform-golden-paths', 'platform-cli': 'platform-pave' }
/** The name right before this one: one of our own without the team, and for an app what `specs` says. `was` names it for the one run that gives the new name. */
export const olderName = (name: string): string | undefined => OTHER_WORD[name] ?? (STAYS.includes(name) ? /^(?:platform|security)-(.+)$/.exec(name)?.[1] : namesOf(name)[0] === name ? namesOf(name)[1] : undefined)

export type Role = typeof ROLES[number]
export type Member = { name: string, role: Role, away?: string, playedBy?: string }
export type Team = { name: string, was?: string, purpose: string, invented: boolean, members: Member[] }
export type Account = { name: string, number: number, person: string }
/** `was` is the name from before: of a wiki out of the file of its team, where it stays, and of any other one out of its line, where it goes once GitHub has the new name. */
export type Repository = { name: string, team: string, was?: string, private: boolean, retired?: string }
export type Guest = { name: string, reason: string, until: string }
export type Week = { from: string, first: string, second: string }
export type Door = { door: string, platform: string, security: string }
/** `page` is a page of the handbook below /no/. Without one it is the page for a word that nobody knows. */
export type Problem = { file: string, line: number, text: string, stops: boolean, page?: string }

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
/** Some of our other programs read repositories.yaml without a reader for YAML. This is the form of a line that all of them can read. */
const LINE = /^\.?[a-z0-9][a-z0-9-]*: +(?:[a-z0-9-]+|\{ *[a-z]+: +[a-z0-9-]+ *(?:, *[a-z]+: +[a-z0-9-]+ *)*\}) *(?: #.*)?$/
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

export const textOf = (folder: string, file: string): string => existsSync(join(folder, file)) ? readFileSync(join(folder, file), 'utf8') : ''

/** `before`: these files are only compared with. A line that was right in its day still counts there. */
export function readOrg(folder: string, today = new Date().toISOString().slice(0, 10), before = false): { org: Org, problems: Problem[] } {
  const problems: Problem[] = []
  const text = (file: string) => textOf(folder, file)
  const org: Org = { accounts: new Map(), teams: new Map(), unread: [], repositories: new Map(), guests: new Map(), rota: [], doors: [] }

  /** Every line of a plain list, and a way to complain about it. */
  const eachLine = (file: string, look: (name: string, value: unknown, no: (text: string, stops?: boolean, page?: string) => void) => void) => {
    const read = readYaml(file, text(file))
    if (read.problem) return void problems.push(read.problem)
    if (!isList(read.value)) return void problems.push({ file, line: 1, stops: true, text: 'This is a list with one line for each name, and nothing else.' })
    for (const [name, value] of Object.entries(read.value)) {
      look(name, value, (said, stops = true, page) => problems.push({ file, line: lineOf(text(file), name), text: said, stops, ...(page ? { page } : {}) }))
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
    // One of our own. The files from before its new name still say the old one.
    const ours = STAYS.find(one => one === name || (before && olderName(one) === name))
    const app = appOf(name), older = olderName(name), wiki = name.startsWith('team-'), taken = (said: string) => no(said, true, TAKEN)
    if (!REPOSITORY.test(name)) return no(`${name} can't be the name of a repository. Small letters, digits and hyphens.`)
    if (!onlyKnows(line, ['team', 'was', 'visibility', 'retired'], no)) return
    if (!app && !wiki && !ours) return no(`${name} can't be the repository of an app, so write product-<type>-<app>, such as product-api-loyalty, with a type out of ${componentTypes.join(', ')} and a free name of at most ${longestName} letters.`, true, 'name-does-not-fit')
    const twin = app && [...org.repositories.keys()].find(other => appOf(other) === app)
    if (twin) return taken(`${app} has a line already, ${twin}, and a name is given once, so take this line out, or give a new app another name.`)
    if (app && !older && !before) return no(`The repository of an app is called product-<type>-<app>, so write ${app === name ? `${appRepository('api', app)}: ${line.team}, or one of ${componentTypes.slice(1).join(', ')} in place of api` : `${namesOf(name)[0]}: ${line.team}`}.`, true, 'name-does-not-fit')
    if (line.was !== undefined && !before) {
      if (wiki) return no(`A wiki is called like its team, so write was into teams/${name.slice(5)}.yaml and not here.`)
      if (!older) return no(`Others ask for ${name} by its name, so it keeps it: take was out.`)
      if (line.was !== older) return taken(`was names the same ${app ? 'app' : 'repository'}, so in the line of ${name} it can only be ${older}, and not ${line.was}.`)
    }
    if (line.visibility !== undefined && !['public', 'private'].includes(line.visibility as string)) return no(`visibility is public or private, not ${line.visibility}.`)
    if (line.visibility === 'private' && ours !== PRIVATE) return no(`${name} can't be private. Only ${PRIVATE} is: on our plan GitHub takes no rules for a private repository, and nobody could fetch it without a sign-in.`)
    if (line.retired !== undefined && !isDay(line.retired)) return no(`retired takes the day it ended, such as ${today}.`)
    if (isDay(line.retired) && line.retired > today) return no(`${name} becomes read-only as soon as this line is merged, so retired takes no day after today, ${today}. Merge the line on the day itself.`)
    if (line.retired && ours) return no(`The platform can't do without ${name}, so it can't end.`)
    const said = String(line.team), team = teamCalled(org, said)
    if (!team && !org.unread.includes(said) && !line.retired) return no(`There is no team ${said}. The teams are ${[...org.teams.keys()].join(', ')}.`)
    const owner = team?.name ?? said
    if (wiki && ![said, team?.was].includes(name.slice(5))) return no(`${name} is the wiki of ${name.slice(5)}, so it belongs to that team.`)
    if (wiki && line.retired && team) return taken(`${name} is retired, but ${said} still has a file. The name of a team is given once.`)
    // A team with a new name takes its wiki along. The line may still say the old name: it is the same repository.
    const called = wiki ? `team-${owner}` : name, was = wiki ? team?.was && `team-${team.was}` : line.was as string | undefined
    org.repositories.set(called, { name: called, team: owner, ...(was ? { was } : {}), private: line.visibility === 'private', ...(line.retired ? { retired: line.retired as string } : {}) })
  })
  // The wiki comes with the team's file, whether it has a line here or not.
  for (const { name: team, was } of org.teams.values()) {
    const name = `team-${team}`
    if (!org.repositories.has(name)) org.repositories.set(name, { name, team, ...(was ? { was: `team-${was}` } : {}), private: false })
  }
  // One mistake gets one answer: what a line says goes before how it is written.
  if (!problems.some(one => one.file === 'repositories.yaml')) problems.push(...otherForm(text('repositories.yaml'), org))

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

/** A repository by its name of today or by the one before it. */
export const repositoryCalled = (org: Org, name: string): Repository | undefined => org.repositories.get(name) ?? [...org.repositories.values()].find(one => one.was === name)

/** The names under which our repositories can stand on GitHub: one with a new name has the old one until people.yml was there. */
export const namesOnGitHub = (org: Org): Set<string> => new Set([...org.repositories.values()].flatMap(({ name, was }) => was ? [name, was] : [name]))

/** A line of repositories.yaml, to be copied. The name from before of a wiki stands in the file of its team. */
function written({ name, team, was, private: hidden, retired }: Repository): string {
  const more = [...(was && !name.startsWith('team-') ? [`was: ${was}`] : []), ...(hidden ? ['visibility: private'] : []), ...(retired ? [`retired: ${retired}`] : [])]
  return `${name}: ${more.length ? `{${[`team: ${team}`, ...more].join(', ')}}` : team}`
}

/** The first line of repositories.yaml that is right for YAML, and that not all of our programs can read. */
function otherForm(text: string, org: Org): Problem[] {
  const no = (line: number, said: string): Problem[] => [{ file: 'repositories.yaml', line, stops: true, text: said }]
  if (/[\r\ufeff]/.test(text)) return no(1, 'This file holds signs that nobody sees, such as the line ends of Windows, and our other programs stop at them, so save it as plain text.')
  const lines = text.split('\n'), at = lines.findIndex(line => !/^\s*(#.*)?$/.test(line) && !LINE.test(line))
  if (at < 0) return []
  const right = repositoryCalled(org, /[\w.-]+/.exec(lines[at]!)?.[0] ?? '')
  return no(at + 1, `Our other programs read this list line by line, so write each name on one line and without quotes, like this: ${right ? written(right) : 'product-api-loyalty: merchants'}.`)
}

/** The names in repositories.yaml, also those with a mistake in their line. Nothing when nobody can read the file: then readOrg has said so. */
export function namesIn(text: string): string[] | undefined {
  const { value, problem } = readYaml('repositories.yaml', text)
  return problem ? undefined : Object.keys(isList(value) ? value : {})
}

/** What must not happen to a list: a line that goes away, or a name that is given a second time. */
export function comparedWithBefore(before: Org, now: Org, text: string): Problem[] {
  const file = 'repositories.yaml', problems: Problem[] = []
  const no = (name: string, said: string) => void problems.push({ file, line: lineOf(text, name), stops: true, text: said, page: TAKEN })
  const names = namesIn(text)
  if (names) for (const old of before.repositories.values()) {
    const wiki = old.name.startsWith('team-'), line = repositoryCalled(now, old.name), app = appOf(old.name)
    const isIt = (name: string) => olderName(name) === old.name || (app !== undefined && appOf(name) === app), other = [...now.repositories.values()].find(one => isIt(one.name))
    if (!line && other && OTHER_WORD[other.name] === old.name) continue
    if (!line && other) {
      if (olderName(other.name) === old.name) no(other.name, `${old.name} gets a new name here, so say what it was: ${written({ ...other, was: old.name })}.`)
      else no(other.name, `The repository of an app keeps its type for good, so write ${namesOf(old.name)[0]}, and not ${other.name}.`)
    } else if (!line && !(wiki && now.unread.includes(old.team)) && !names.some(name => name === old.name || isIt(name))) {
      // One with a mistake in it stands there, and readOrg has said what is wrong with it.
      no(old.name, `The line of ${old.name} is gone. A repository is retired, never forgotten: ${old.name}: {team: ${old.team}, retired: the day}.`)
    } else if (line && old.retired && line.retired !== old.retired) {
      no(line.name, `${old.name} ended on ${old.retired}. A name is given once, so take another one.`)
    } else if (line && !wiki && old.retired && line.name !== old.name) {
      no(line.name, `${old.name} ended on ${old.retired} and is read-only on GitHub, so it keeps its name: ${written(old)}.`)
    }
  }
  for (const line of now.repositories.values()) {
    const said = problems.some(one => one.line === lineOf(text, line.name))
    if (line.was && !said && !line.name.startsWith('team-') && !repositoryCalled(before, line.was)) no(line.name, `There is no repository ${line.was} here that could get a new name, so write ${written({ ...line, was: undefined })}.`)
  }
  const inTeam = new Set([...now.teams.values()].flatMap(team => team.members.map(member => member.playedBy ?? member.name)))
  for (const { name } of before.guests.values()) if (!now.guests.has(name) && now.accounts.has(name) && !inTeam.has(name)) {
    problems.push({ file: 'accounts.yaml', line: 1, stops: true, text: `${name} is no guest any more, and still has a number here. Take that line out too, or GitHub invites them again.` })
  }
  return problems
}
