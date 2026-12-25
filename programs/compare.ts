// Compares the files with what GitHub looks like, and says what has to change. No network in here.
import { olderName, teamCalled, title, type Org } from './files.ts'
import { appOf } from './specs/words.js'
import type { Seen, SeenBoard, SeenRepository, SeenTeam } from './seen.ts'

export type Doing =
  | { kind: 'make team', team: string, description: string }
  | { kind: 'change team', team: string, fields: { name?: string, description?: string } }
  | { kind: 'make repository', repository: string, description: string, private: boolean, fields: Record<string, unknown> }
  | { kind: 'change repository', repository: string, fields: Record<string, unknown> }
  | { kind: 'wait for the first files', repository: string }
  | { kind: 'put rules', repository: string, rules: string[] }
  | { kind: 'limit starts', repository: string }
  | { kind: 'let team in', team: string, repository: string, right: Right }
  | { kind: 'put team out', team: string, repository: string }
  | { kind: 'put person out of repository', login: string, repository: string }
  | { kind: 'invite', number: number, teams: string[] }
  | { kind: 'let person in', login: string, team: string }
  | { kind: 'put person out of team', login: string, team: string }
  | { kind: 'put person out', login: string }
  | { kind: 'make board', team: string, name: string, about: string, teams: string[] }
  | { kind: 'share board', board: number, teams: string[] }
  | { kind: 'change board', board: number, fields: { title?: string, closed?: boolean, shortDescription?: string } }
  | { kind: 'add card', board: number, issue: string }
  | { kind: 'move cards', repository: string, team: string }

export type Right = 'push' | 'pull'
const RIGHTS = ['pull', 'triage', 'push', 'maintain', 'admin']
export type Change = {
  say: string          // one line that everybody may read
  about: string        // the repository, team or person. When a change fails, the later ones about the same thing wait
  takes?: true         // somebody can do less afterwards
  who?: string         // the account that loses something
  hidden?: string      // what really happens, when `say` may not tell it to strangers
  stranger?: true      // about somebody who has no line in accounts.yaml
  every?: true         // done at every run, because nobody can read how it is
  do: Doing
}
/** What no program mends. `to` says who has to know. */
export type Note = { to: string, say: string, hidden?: string, stops?: true }
export type Wanted = {
  org: Org
  seen: Seen
  today: string
  fields: Record<string, unknown>                        // settings/repository.yaml
  board: { template: number, public: boolean, columns: string[] }
  rulesOf: (repository: string) => string[]              // names of the rules that belong there
  startsIn: (repository: string) => boolean              // the list of what may start a workflow belongs there
  goOn?: string[]                                        // accounts that Security agreed to let go
  again?: string[]                                       // accounts that get a second invitation
  onlyAdd?: boolean
  keepMembers?: boolean                                  // whoever has no line at all stays in the organisation: an owner takes them out by hand
}
export type Compared = { changes: Change[], held: Change[], notes: Note[] }

/** The people of a team with the role `product` have a team of their own on GitHub, because one team can't give its people two rights. */
export const forProduct = (team: string): string => `${team}-product`
const BOARD = / Board (\d+)\.$/
export const boardOf = (description: string): number => Number(BOARD.exec(description)?.[1] ?? 0)
export const withBoard = (purpose: string, board: number): string => `${purpose}.${board ? ` Board ${board}.` : ''}`

export function compare(said: Wanted): Compared {
  const { org, today, board: frame } = said
  const changes: Change[] = [], notes: Note[] = []
  const renamed = newNames(org, said.seen)
  const wanted: Wanted = { ...said, seen: withNewNames(said.seen, renamed) }, { seen } = wanted
  for (const [old, name] of renamed.teams) changes.push({ say: `The team ${old} is called ${name} from now on`, about: name.replace(/-product$/, ''), do: { kind: 'change team', team: old, fields: { name } } })
  for (const [old, name] of renamed.repositories) changes.push({ say: `${old} is called ${name} from now on`, about: name, do: { kind: 'change repository', repository: old, fields: { name } } })
  const seenTeam = new Map(seen.teams.map(team => [team.slug, team]))
  const seenBoard = new Map(seen.boards.map(board => [board.number, board]))
  const nameOf = new Map([...org.accounts.values()].map(account => [account.number, account.name]))
  const loginOf = new Map(seen.members.map(member => [member.number, member.login]))
  const belongs = belonging(org, today)
  const used = new Set<number>(), wrongEyes: string[] = []

  for (const team of org.teams.values()) {
    const about = team.name
    const now = seenTeam.get(team.name)
    const slugs = [team.name, ...(team.members.some(member => member.role === 'product') || seenTeam.has(forProduct(team.name)) ? [forProduct(team.name)] : [])]
    if (!now) changes.push({ say: `Make the team ${team.name}`, about, do: { kind: 'make team', team: team.name, description: withBoard(team.purpose, 0) } })
    const second = slugs[1]
    if (second && !seenTeam.has(second)) changes.push({ say: `Make the team ${second}, for the role product`, about, do: { kind: 'make team', team: second, description: `${title(team.name)}'s people with the role product: the board and the wiki.` } })

    const number = boardOf(now?.description ?? ''), its = seenBoard.get(number)
    const name = title(team.name), text = team.purpose
    // A board of ours that nobody wrote down: a run broke off between making it and writing its number.
    const left = number ? undefined : seen.boards.find(one => one.ours && one.title === name && !seen.teams.some(other => boardOf(other.description) === one.number))
    if (!number && !left) {
      changes.push({ say: `Make the board ${name} from our template, and share it with ${slugs.join(' and ')}`, about, do: { kind: 'make board', team: team.name, name, about: text, teams: slugs } })
    } else if (number && !its) {
      notes.push({ to: 'security', stops: true, say: `The board of ${team.name}, number ${number}, is gone. Platform brings it back from last night's copy.` })
    } else {
      const it = (its ?? left)!
      used.add(it.number)
      changes.push(...putBoardRight(it, { title: name, closed: false, shortDescription: text }, about))
      // GitHub lets no App change who can see a board (tried on 25 December), so an owner does it.
      if (it.public !== frame.public) wrongEyes.push(`${it.number} of ${team.name}`)
      if (withBoard(team.purpose, it.number) !== now?.description) changes.push({ say: `Write down that ${team.name} has board ${it.number}`, about, do: { kind: 'change team', team: team.name, fields: { description: withBoard(team.purpose, it.number) } } })
      changes.push({ say: `Share board ${it.number} with ${slugs.join(' and ')}`, about, every: true, do: { kind: 'share board', board: it.number, teams: slugs } })
    }
  }

  if (wrongEyes.length) notes.push({ to: 'security', say: `Not ${frame.public ? 'open to everybody' : 'closed to strangers'}, as settings/board.yaml says: board ${wrongEyes.join(', ')}. Only an owner can change that: on the board, Settings, Visibility.` })

  const those = repositories(wanted, notes), waiting = new Set(those.flatMap(change => change.do.kind === 'wait for the first files' ? [change.about] : []))
  changes.push(...those.filter(change => !waiting.has(change.about)))
  changes.push(...people(wanted, belongs, { nameOf, loginOf, seenTeam }, notes))

  // A team without a file. One that had a board has ended. Any other one was made by hand.
  for (const team of seen.teams) {
    const of = [...org.teams.keys(), ...org.unread].some(name => [name, forProduct(name)].includes(team.slug))
    if (of) { used.add(boardOf(team.description)); continue }
    const board = seenBoard.get(boardOf(team.description))
    if (!board) { if (!team.slug.endsWith('-product')) notes.push({ to: 'security', say: 'A team on GitHub has no file here.', hidden: `The team ${team.slug} on GitHub has no file in teams/.` }); continue }
    used.add(board.number)
    if (!board.closed) changes.push({ say: `Close the board of ${team.slug}, because the team has ended`, about: team.slug, takes: true, do: { kind: 'change board', board: board.number, fields: { closed: true } } })
  }
  const strange = seen.boards.filter(board => !used.has(board.number) && board.number !== frame.template)
  if (strange.length) notes.push({ to: 'platform', say: `${strange.length} ${strange.length === 1 ? 'board belongs' : 'boards belong'} to no team. We leave them alone.`, hidden: `Boards without a team: ${strange.map(board => `${board.number} ${board.title}`).join(', ')}.` })
  const template = seenBoard.get(frame.template)
  if (!template) notes.push({ to: 'platform', stops: true, say: `The template, board ${frame.template}, is not there. Make it, and write its number into settings/board.yaml.` })
  else if (String(template.columns) !== String(frame.columns)) notes.push({ to: 'platform', say: `The template has the columns ${template.columns.join(', ')}, and settings/board.yaml says ${frame.columns.join(', ')}.` })

  for (const issue of seen.issues) {
    const team = teamCalled(org, org.repositories.get(issue.repository)?.team ?? ''), board = boardOf(seenTeam.get(team?.name ?? '')?.description ?? '')
    if (board) changes.push({ say: `Put issue ${issue.number} of ${issue.repository} into the Inbox of ${team!.name}`, about: `${issue.repository}#${issue.number}`, do: { kind: 'add card', board, issue: issue.node } })
  }
  changes.push(...those.filter(change => waiting.has(change.about)))
  const turn = ({ do: it }: Change) => (it.kind === 'change team' || it.kind === 'change repository') && it.fields.name ? 0 : ENDS.includes(it.kind) ? 1 : 2
  return stop(changes.sort((a, b) => turn(a) - turn(b)), notes, wanted, seenTeam)
}
/** Access ends first, and only then somebody gets in. */
const ENDS = ['put person out of team', 'put person out of repository', 'put person out', 'put team out']

type NewNames = { teams: Map<string, string>, repositories: Map<string, string> }

/** What gets a new name in this run: the old one on GitHub, and the one in our files. */
function newNames(org: Org, seen: Seen): NewNames {
  const names: NewNames = { teams: new Map(), repositories: new Map() }
  const slugs = new Set(seen.teams.map(team => team.slug)), places = new Map(seen.repositories.map(one => [one.name, one])), known = new Set([...seen.known ?? [], ...places.keys()])
  for (const { name, was } of org.teams.values()) {
    if (!was) continue
    for (const [old, now] of [[was, name], [forProduct(was), forProduct(name)]] as const) if (slugs.has(old) && !slugs.has(now)) names.teams.set(old, now)
  }
  // GitHub gives no new name to one that is read-only. And once a run has seen the new name, whatever has the old one is not ours.
  for (const { name, was } of org.repositories.values()) if (was && places.get(was)?.archived === false && !known.has(name)) names.repositories.set(was, name)
  return names
}

/** What GitHub looks like once the new names are there. Everything else is compared with that. */
function withNewNames(seen: Seen, { teams, repositories }: NewNames): Seen {
  const team = (slug: string) => teams.get(slug) ?? slug, place = (name: string) => repositories.get(name) ?? name
  return {
    ...seen,
    teams: seen.teams.map(one => ({ ...one, slug: team(one.slug) })),
    repositories: seen.repositories.map(one => ({ ...one, name: place(one.name), teams: Object.fromEntries(Object.entries(one.teams).map(([slug, right]) => [team(slug), right])) })),
    issues: seen.issues.map(one => ({ ...one, repository: place(one.repository) }))
  }
}

function putBoardRight(board: SeenBoard, want: { title: string, closed: boolean, shortDescription: string }, about: string): Change[] {
  const change = (say: string, fields: object): Change => ({ say, about, do: { kind: 'change board', board: board.number, fields } })
  return [
    ...(board.closed !== want.closed ? [change(`Open board ${board.number} of ${about} again`, { closed: want.closed })] : []),
    ...(board.title !== want.title ? [change(`Board ${board.number} is called ${want.title} again`, { title: want.title })] : []),
    ...(board.about !== want.shortDescription ? [change(`Say on board ${board.number} what ${about} does`, { shortDescription: want.shortDescription })] : [])
  ]
}

const BRING_BACK = 'An owner brings it back: docs/a-board-or-a-repository-is-gone.md.'
const NEW_NAME = 'docs/a-repository-gets-a-new-name.md'

function repositories(wanted: Wanted, notes: Note[]): Change[] {
  const { org, seen, fields } = wanted, changes: Change[] = []
  const now = new Map(seen.repositories.map(repository => [repository.name, repository]))
  for (const line of org.repositories.values()) {
    const { name, was } = line, team = teamCalled(org, line.team), wiki = name.startsWith('team-')
    const it: SeenRepository | undefined = now.get(name)
    const say = (text: string, doing: Doing, takes?: true): void => void changes.push({ say: text, about: name, ...(takes ? { takes } : {}), do: doing })
    const old = was ? now.get(was) : undefined
    if (old) {
      const why = it ? `${was} and ${name} are both on GitHub, and only one of them is ours`
        : old.archived ? `${was} is read-only on GitHub, so it can't be called ${name}`
        : `${name} is gone from GitHub, and ${was} is there again and may be another one`
      notes.push({ to: 'security', stops: true, say: `${why}. Nothing changes until somebody has looked: ${NEW_NAME}.` })
      continue
    }
    const gone = it ? undefined : [name, was].find(one => one && seen.known?.includes(one))
    if (line.retired) {
      if (gone) notes.push({ to: 'security', stops: true, say: `${gone} has ended, and should still be there to read. Somebody deleted it. ${BRING_BACK}` })
      if (it && !it.archived) say(`${name} ended on ${line.retired}. Nobody can change it any more, everybody can read it`, { kind: 'change repository', repository: name, fields: { archived: true } }, true)
      continue
    }
    const about = wiki && team ? `${title(team.name)}: ${team.purpose}. How we work, what we decided, and how to ask us` : it?.purpose ?? ''
    if (gone || (was && !wiki && !it)) {
      // An empty one in its place would hide the loss, and old links would lead into it.
      notes.push({ to: 'security', stops: true, say: `${was && !wiki ? `Neither ${name} nor ${was} is on GitHub any more` : `${gone} was on GitHub, and is not there any more`}. No program makes an empty one in its place. ${BRING_BACK}` })
      continue
    }
    // `was` went out of the line of one of our own before GitHub had the new name.
    const older = it || wiki || appOf(name) ? undefined : olderName(name)
    if (older && [...seen.repositories, ...seen.others].some(one => one.name === older)) {
      notes.push({ to: 'security', stops: true, say: `${older} is still called so on GitHub, so the line of ${name} needs was: ${older}. No program makes an empty one in its place: ${NEW_NAME}.` })
      continue
    }
    if (!it) say(`Make the ${line.private ? 'private' : 'public'} repository ${name}`, { kind: 'make repository', repository: name, description: about, private: line.private, fields })
    else {
      if (it.archived) { notes.push({ to: 'security', stops: true, say: `${name} is read-only on GitHub, but its line does not say that it ended.` }); continue }
      if (it.private !== line.private) {
        if (line.private) say(`${name} is private again`, { kind: 'change repository', repository: name, fields: { private: true } }, true)
        else notes.push({ to: 'security', stops: true, say: `${name} is private, and its line says public. Somebody has to look at what is in it first.` })
      }
      const wrong = Object.entries(fields).filter(([field, value]) => it.fields[field] !== value)
      if (wrong.length) say(`${name}: ${wrong.map(([field, value]) => `${field} is ${value} again`).join(', ')}`, { kind: 'change repository', repository: name, fields: Object.fromEntries(wrong) })
      if (about && about !== it.description) say(`${name}: say what it is for`, { kind: 'change repository', repository: name, fields: { description: about } })
    }
    // Files first, then the rules, and people last. Whoever waits stands at the end, so that nobody else waits with them.
    if (!line.private && !wiki && (!it || it.empty)) say(`${name} waits for its first files from Pave`, { kind: 'wait for the first files', repository: name })
    // Once the team is in, settings.yml looks after the rules. Two programs that mend the same thing at once would get in each other's way.
    if (!team || !it?.teams[team.name]) {
      const missing = wanted.rulesOf(name).filter(rule => !it?.rules.includes(rule))
      if (missing.length) say(`${name} gets the ${missing.length === 1 ? 'rule' : 'rules'} ${missing.join(' and ')}`, { kind: 'put rules', repository: name, rules: missing })
      if (wanted.startsIn(name) && !it?.starts) say(`${name} gets the list of what may start a workflow`, { kind: 'limit starts', repository: name })
    }
    if (!team) continue

    const right: Right = name === 'platform-deployments' ? 'pull' : 'push'
    const may = new Map<string, Right>([[team.name, right]])
    if (wiki && (team.members.some(member => member.role === 'product') || seen.teams.some(one => one.slug === forProduct(team.name)))) may.set(forProduct(team.name), 'push')
    for (const [slug, wants] of may) {
      const has = it?.teams[slug]
      if (has !== wants) say(`${slug} can ${wants === 'push' ? 'write' : 'read'} in ${name}`, { kind: 'let team in', team: slug, repository: name, right: wants }, has && RIGHTS.indexOf(has) > RIGHTS.indexOf(wants) ? true : undefined)
    }
    // Another team of ours had it until now, so its open issues go along.
    const before = Object.keys(it?.teams ?? {}).filter(slug => slug !== team.name && org.teams.has(slug))
    if (it && !it.teams[team.name] && before.length) say(`The open issues of ${name} go to the board of ${team.name} too`, { kind: 'move cards', repository: name, team: team.name })
    if (it && !it.private && !wiki && !it.empty && it.licence === '') notes.push({ to: team.name, say: `${name} has no licence, so nobody else may use it. Add the file LICENSE.` })
    for (const slug of Object.keys(it?.teams ?? {})) if (!may.has(slug)) {
      const known = org.teams.has(slug) || [...org.teams.keys()].some(one => forProduct(one) === slug)
      changes.push({ say: `${known ? slug : 'A team without a file'} has no right in ${name} any more`, about: name, takes: true, ...(known ? {} : { hidden: `The team ${slug} had ${it!.teams[slug]} in ${name}.` }), do: { kind: 'put team out', team: slug, repository: name } })
    }
    for (const person of it?.people ?? []) {
      changes.push({ say: `Take back a right that somebody gave by hand in ${name}`, about: name, takes: true, who: person.login, hidden: `${person.login} had a right of their own in ${name}.`, do: { kind: 'put person out of repository', login: person.login, repository: name } })
    }
  }
  for (const other of seen.others) {
    notes.push({ to: 'security', stops: true, say: `A ${other.private ? 'private ' : ''}repository has no line in repositories.yaml. No team gets in.`, hidden: `${other.name} has no line in repositories.yaml.` })
  }
  return changes
}

/** Which account belongs into which team on GitHub, by the files. */
export function belonging(org: Org, today: string): Map<string, Set<string>> {
  const teams = new Map<string, Set<string>>()
  const add = (slug: string, account?: string) => { teams.set(slug, teams.get(slug) ?? new Set()); if (account) teams.get(slug)!.add(account) }
  for (const team of org.teams.values()) {
    add(team.name)
    for (const member of team.members) {
      const account = team.invented ? member.playedBy : member.name
      const away = member.away !== undefined && member.away > today
      add(member.role === 'product' ? forProduct(team.name) : team.name, away ? undefined : account)
    }
  }
  return teams
}

type Names = { nameOf: Map<number, string>, loginOf: Map<number, string>, seenTeam: Map<string, SeenTeam> }

function people({ org, seen, today, again = [] }: Wanted, belongs: Map<string, Set<string>>, { nameOf, loginOf, seenTeam }: Names, notes: Note[]): Change[] {
  const changes: Change[] = [], owners = new Set(seen.owners)
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
  const teamsOf = (account: string) => [...belongs].filter(([, accounts]) => accounts.has(account)).map(([slug]) => slug)
  const isOver = (account: string) => { const guest = org.guests.get(account); return !!guest && guest.until < today && !teamsOf(account).length }

  for (const { name, number } of org.accounts.values()) {
    const login = loginOf.get(number), today_ = login ?? seen.names[number]
    if (today_ && !same(today_, name)) notes.push({ to: 'security', say: `${name} has another name on GitHub now. The number is right, so their access stays. Write the new name into our files.` })
    if (login) {
      for (const slug of teamsOf(name)) if (!seenTeam.get(slug)?.people.some(person => person.number === number)) {
        if (!seenTeam.get(slug)?.waiting.some(one => same(one, login))) changes.push({ say: `${name} joins ${slug}`, about: name, do: { kind: 'let person in', login, team: slug } })
      }
      continue
    }
    if (isOver(name)) continue
    if (!today_) notes.push({ to: 'security', stops: true, say: `GitHub knows no account with the number of ${name}.` })
    else if (seen.invited.some(one => same(one, today_))) continue
    else if (seen.missed.some(one => same(one, today_)) && !again.includes(name)) notes.push({ to: 'security', say: `The invitation of ${name} ended after 7 days without a yes. Ask Pave to send a new one.` })
    else changes.push({ say: `Invite ${name}${teamsOf(name).length ? ` into ${teamsOf(name).join(' and ')}` : ''}`, about: name, do: { kind: 'invite', number, teams: teamsOf(name) } })
  }

  // A team that had a board of ours and has no file any more has ended: nobody belongs into it.
  const known = (slug: string) => [...org.teams.keys(), ...org.unread].some(name => [name, forProduct(name)].includes(slug))
  const ended = seen.teams.filter(team => boardOf(team.description) && !known(team.slug)).flatMap(team => [team.slug, forProduct(team.slug)])
  for (const [slug, accounts] of [...belongs, ...ended.map(slug => [slug, new Set<string>()] as const)]) {
    for (const person of seenTeam.get(slug)?.people ?? []) {
      const name = nameOf.get(person.number)
      if (!name || !accounts.has(name)) {
        changes.push({ say: `${name ?? 'Somebody without a line'} leaves ${slug}`, about: `${person.login} in ${slug}`, takes: true, who: person.login, ...(name ? {} : { hidden: `${person.login} was in ${slug} without a line.` }), do: { kind: 'put person out of team', login: person.login, team: slug } })
      } else if (person.maintainer && !owners.has(person.number)) {
        changes.push({ say: `${name} is an ordinary member of ${slug} again, not a maintainer`, about: `${person.login} in ${slug}`, takes: true, do: { kind: 'let person in', login: person.login, team: slug } })
      }
    }
  }
  for (const member of seen.members) {
    const name = nameOf.get(member.number)
    if ((name && !isOver(name)) || owners.has(member.number)) continue
    changes.push({ say: `${name ? `${name}'s time as a guest has ended. They leave` : 'Somebody without a line leaves'} the organisation`, about: name ?? member.login, takes: true, who: member.login, ...(name ? {} : { stranger: true, hidden: `${member.login} was in the organisation without a line in accounts.yaml.` }), do: { kind: 'put person out', login: member.login } })
  }
  const door = org.doors.find(one => one.door === 'github')
  const should = [door?.platform, door?.security].flatMap(name => org.accounts.get(name ?? '')?.number ?? [])
  for (const owner of seen.owners) if (!should.includes(owner)) notes.push({ to: 'security', stops: true, say: `An owner of the organisation has no line in strong-accounts.yaml. They keep the right until one of the two owners takes it away.`, hidden: `${seen.members.find(member => member.number === owner)?.login ?? owner} is an owner without a line.` })
  for (const number of should) if (!owners.has(number)) notes.push({ to: 'security', stops: true, say: `${nameOf.get(number)} stands in strong-accounts.yaml as an owner of the organisation, and is none.` })
  return changes
}

/** Three people at once, or half of a team: that is more often a mistake than a wish. */
function stop(all: Change[], notes: Note[], { goOn = [], onlyAdd, keepMembers, org, seen }: Wanted, seenTeam: Map<string, SeenTeam>): Compared {
  const kept = all.filter(change => onlyAdd ? change.takes : keepMembers && change.do.kind === 'put person out' && change.stranger)
  const changes = all.filter(change => !kept.includes(change))
  if (onlyAdd) return { changes, held: kept, notes }
  // Until an owner has done it, every run ends badly, so that nobody forgets it.
  if (kept.length) notes.push({ to: 'security', stops: true, say: `The last step is left for ${kept.length === 1 ? '1 account that has' : `${kept.length} accounts that have`} no line here any more. An owner takes ${kept.length === 1 ? 'it' : 'them'} out by hand: docs/somebody-leaves.md. Security can read which.`, hidden: `Without a line, and still in the organisation: ${kept.map(change => change.who).join(', ')}. An owner takes them out by hand: docs/somebody-leaves.md.` })
  const nameOf = (login: string) => { const number = seen.members.find(member => member.login === login)?.number; return [...org.accounts.values()].find(account => account.number === number)?.name ?? login }
  const agreed = (change: Change) => goOn.some(name => [change.who!, nameOf(change.who!)].some(one => one.toLowerCase() === name.toLowerCase()))
  const going = changes.filter(change => change.who && !agreed(change))
  const persons = new Set(going.map(change => change.who))
  const half = [...seenTeam.values()].filter(team => {
    const leaving = new Set(going.filter(change => change.do.kind === 'put person out of team' && change.do.team === team.slug).map(change => change.who)).size
    return leaving >= 2 && leaving * 2 >= team.people.length
  })
  if (persons.size < 3 && !half.length) return { changes, held: kept, notes }
  const why = persons.size >= 3 ? `${persons.size} people would lose their access at once` : `half of ${half.map(team => team.slug).join(' and ')} would go at once`
  const names = [...persons].map(login => nameOf(login!))
  notes.push({ to: 'security', stops: true, say: `Nobody was taken out: ${why}. Security looks who and why, and says go on.`, hidden: `${why}: ${names.join(', ')}. ${going.map(change => change.hidden ?? change.say).join('. ')}.` })
  return { changes: changes.filter(change => !going.includes(change)), held: [...going, ...kept], notes }
}
