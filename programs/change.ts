// Does one change after the other on GitHub. When one fails, the later ones about the same thing wait for the next run.
import { ORGANISATION, type Org } from './files.ts'
import { GitHub } from './github.ts'
import { boardOf, withBoard, type Change, type Doing } from './compare.ts'
import { startsPolicy, type Rule } from './rules.ts'
import { isEmpty, openIssues, purposeOf, type Seen } from './seen.ts'

const O = `/orgs/${ORGANISATION}`

/** All that people.yml may change on GitHub. No line here deletes a repository, a board, a team or the organisation. */
export const PEOPLE_MAY = [
  `POST ${O}/teams`,
  `PATCH ${O}/teams/{team}`,
  `PUT ${O}/teams/{team}/memberships/{login}`,
  `DELETE ${O}/teams/{team}/memberships/{login}`,
  `PUT ${O}/teams/{team}/repos/${ORGANISATION}/{listed}`,
  `DELETE ${O}/teams/{team}/repos/${ORGANISATION}/{listed}`,
  `POST ${O}/invitations`,
  `DELETE ${O}/memberships/{login}`,
  `POST ${O}/repos`,
  `PATCH /repos/${ORGANISATION}/{listed}`,
  `POST /repos/${ORGANISATION}/{listed}/rulesets`,
  `POST /repos/${ORGANISATION}/{listed}/actions/policies`,
  `DELETE /repos/${ORGANISATION}/{listed}/collaborators/{login}`,
  'copyProjectV2',
  'updateProjectV2',
  'updateProjectV2Collaborators',
  'addProjectV2ItemById'
]

export type Tools = {
  github: GitHub
  org: Org
  seen: Seen
  rules: Map<string, (repository: string) => Rule>
  starts: string[]     // what may start a workflow
  purposes: Map<string, string>
  template: number
  turns?: number       // how often we still ask for first files, five seconds apart: two minutes for all of them together
  wait?: (seconds: number) => Promise<void>
}
export type Failed = { change: Change, why: string }

export async function carryOut(changes: Change[], tools: Tools, tell: (line: string) => void): Promise<Failed[]> {
  const failed: Failed[] = [], waiting = new Set<string>()
  tools.turns = 24
  for (const change of changes) {
    if (waiting.has(change.about)) { tell(`  waits: ${change.say}`); continue }
    try {
      await doIt(change.do, tools)
      tell(`  done: ${change.say}`)
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error)
      failed.push({ change, why })
      waiting.add(change.about)
      tell(`  NOT done: ${change.say}`)
    }
  }
  return failed
}

async function doIt(it: Doing, tools: Tools): Promise<void> {
  const { github, seen } = tools
  const repo = (name: string) => `/repos/${ORGANISATION}/${name}`
  const boardNode = (number: number) => {
    const board = seen.boards.find(one => one.number === number)
    if (!board) throw new Error(`There is no board ${number}.`)
    return board.node
  }
  switch (it.kind) {
    case 'make team': {
      const team = await github.send('POST', `${O}/teams`, { name: it.team, description: it.description, privacy: 'closed', notification_setting: 'notifications_enabled' })
      seen.teams.push({ slug: team.slug, node: team.node_id, description: it.description, people: [], waiting: [] })
      return
    }
    case 'change team': {
      const team = await github.send('PATCH', `${O}/teams/${it.team}`, it.fields)
      const known = seen.teams.find(one => one.slug === it.team)
      if (known) Object.assign(known, { slug: team.slug, description: team.description ?? '' })
      return
    }
    case 'make repository': {
      const { default_branch: _, ...fields } = it.fields
      await github.send('POST', `${O}/repos`, { name: it.repository, description: it.description, private: it.private, visibility: it.private ? 'private' : 'public', auto_init: true, ...fields })
      return void await github.send('PATCH', repo(it.repository), it.fields)
    }
    case 'change repository': return void await github.send('PATCH', repo(it.repository), it.fields)
    case 'wait for the first files': return waitForFiles(it.repository, tools)
    case 'put rules': {
      for (const name of it.rules) await github.send('POST', `${repo(it.repository)}/rulesets`, tools.rules.get(name)!(it.repository))
      return
    }
    case 'limit starts': return void await github.send('POST', `${repo(it.repository)}/actions/policies`, startsPolicy(tools.starts))
    case 'let team in': return void await github.send('PUT', `${O}/teams/${it.team}/repos/${ORGANISATION}/${it.repository}`, { permission: it.right })
    case 'put team out': return void await github.send('DELETE', `${O}/teams/${it.team}/repos/${ORGANISATION}/${it.repository}`)
    case 'put person out of repository': return void await github.send('DELETE', `${repo(it.repository)}/collaborators/${it.login}`)
    case 'invite': {
      const team_ids: number[] = []
      for (const team of it.teams) team_ids.push((await github.get(`${O}/teams/${team}`)).id)
      return void await github.send('POST', `${O}/invitations`, { invitee_id: it.number, role: 'direct_member', team_ids })
    }
    case 'let person in': return void await github.send('PUT', `${O}/teams/${it.team}/memberships/${it.login}`, { role: 'member' })
    case 'put person out of team': return void await github.send('DELETE', `${O}/teams/${it.team}/memberships/${it.login}`)
    case 'put person out': return void await github.send('DELETE', `${O}/memberships/${it.login}`)
    case 'make board': return makeBoard(it, tools, boardNode)
    case 'share board': return share(github, boardNode(it.board), it.teams, seen)
    case 'change board': return changeBoard(github, boardNode(it.board), it.fields)
    case 'add card': return addCard(github, boardNode(it.board), it.issue)
    case 'move cards': {
      const board = boardNode(boardOf(seen.teams.find(one => one.slug === it.team)?.description ?? ''))
      for (const issue of await openIssues(github, tools.org, it.repository)) await addCard(github, board, issue.node)
    }
  }
}

async function makeBoard(it: Extract<Doing, { kind: 'make board' }>, { github, seen, purposes, template }: Tools, boardNode: (number: number) => string): Promise<void> {
  const owner = (await github.get(O)).node_id
  const made = await github.graph(`mutation CopyBoard($template: ID!, $owner: ID!, $title: String!) {
    copyProjectV2(input: {projectId: $template, ownerId: $owner, title: $title, includeDraftIssues: false}) { projectV2 { id number title closed public } }
  }`, { template: boardNode(template), owner, title: it.name })
  const { id: node, number, ...board } = made.copyProjectV2.projectV2
  seen.boards.push({ node, number, ...board, about: '', columns: [], ours: true })
  // The number comes first: when the run breaks off after this line, the next one finds the board by it.
  await github.send('PATCH', `${O}/teams/${it.team}`, { description: withBoard(purposes.get(it.team) ?? '', number) })
  await share(github, node, it.teams, seen)
  await changeBoard(github, node, { shortDescription: it.about })
}

/** Write for the team. Linking the board to the team would give Read only (tried on 24 December). */
async function share(github: GitHub, board: string, teams: string[], seen: Seen): Promise<void> {
  const collaborators = teams.map(slug => {
    const team = seen.teams.find(one => one.slug === slug)
    if (!team) throw new Error(`There is no team ${slug} on GitHub.`)
    return { teamId: team.node, role: 'WRITER' }
  })
  await github.graph('mutation ShareBoard($board: ID!, $collaborators: [ProjectV2Collaborator!]!) { updateProjectV2Collaborators(input: {projectId: $board, collaborators: $collaborators}) { collaborators(first: 1) { totalCount } } }', { board, collaborators })
}

async function addCard(github: GitHub, board: string, issue: string): Promise<void> {
  await github.graph('mutation AddCard($board: ID!, $issue: ID!) { addProjectV2ItemById(input: {projectId: $board, contentId: $issue}) { item { id } } }', { board, issue })
}

async function changeBoard(github: GitHub, board: string, fields: object): Promise<void> {
  await github.graph('mutation ChangeBoard($input: UpdateProjectV2Input!) { updateProjectV2(input: $input) { projectV2 { id } } }', { input: { projectId: board, ...fields } })
}

/** Pave puts the first files in. After two minutes the next run goes on from here. Until then no team gets in. */
async function waitForFiles(repository: string, tools: Tools): Promise<void> {
  const { github, wait = (seconds: number) => new Promise<void>(done => setTimeout(done, seconds * 1000)) } = tools
  while (await isEmpty(github, repository)) {
    if (!tools.turns) throw new Error('The first files are not there yet. Nobody gets in until they are, and the next run looks again.')
    tools.turns--
    await wait(5)
  }
  const description = await purposeOf(github, repository)
  if (description) await github.send('PATCH', `/repos/${ORGANISATION}/${repository}`, { description })
}
