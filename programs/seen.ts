// What GitHub looks like now, as far as people.yml looks after it. Plain data: the check of a pull request reads the last one instead of asking GitHub.
import { namesOnGitHub, ORGANISATION, type Org } from './files.ts'
import { GitHub, GitHubSaid } from './github.ts'
import { STARTS } from './rules.ts'

export type SeenPerson = { login: string, number: number, maintainer: boolean }
export type SeenTeam = { slug: string, node: string, description: string, people: SeenPerson[], waiting: string[] }
export type SeenRepository = {
  name: string
  description: string
  private: boolean
  archived: boolean
  fields: Record<string, unknown>      // GitHub's own words, only those in settings/repository.yaml
  teams: Record<string, string>        // team, then its right
  people: { login: string, number: number }[]   // who has a right of their own here, owners left out
  rules: string[]
  starts?: boolean                     // the list of what may start a workflow is there
  empty: boolean                       // only GitHub's first commit is in it
  purpose: string                      // from its app.yaml
  licence: string
}
export type SeenBoard = { node: string, number: number, title: string, closed: boolean, public: boolean, about: string, columns: string[], ours: boolean }
export type SeenIssue = { node: string, repository: string, number: number }
export type Seen = {
  at: string
  cards?: string                       // the next run looks for new issues from here on. It stays where it is while a card did not go in
  known?: string[]                     // every repository of ours that a run has seen, also one that is gone by now
  owners: number[]
  members: { login: string, number: number }[]
  invited: string[]                    // accounts with an invitation that waits
  missed: string[]                     // accounts whose invitation ended
  names: Record<number, string>        // GitHub's name of today for each number of ours that is no member yet
  teams: SeenTeam[]
  repositories: SeenRepository[]
  others: { name: string, private: boolean }[]  // repositories without a line
  boards: SeenBoard[]
  issues: SeenIssue[]                  // new ones of ours, for the boards
}

const O = `/orgs/${ORGANISATION}`
export const OUR_APPS = ['pave', 'pave-approval', 'org-admin', 'org-settings', 'porthos'].map(name => `${ORGANISATION}-${name}[bot]`)
type Account = { login: string, id: number }

export async function look(github: GitHub, org: Org, fields: string[], columnsOf: number, { known = [], since }: { known?: string[], since?: string | undefined } = {}): Promise<Seen> {
  const at = new Date().toISOString()
  const owners = await github.all<Account>(`${O}/members?role=admin`)
  const members = await github.all<Account>(`${O}/members`)
  if (!owners.length || !members.length) throw new GitHubSaid(200, 'GitHub gave an empty list of members. That can not be, so nothing happens.')
  const inside = new Set(members.map(member => member.id))
  const names: Record<number, string> = {}
  for (const { number } of org.accounts.values()) {
    if (!inside.has(number)) names[number] = (await github.get<Account>(`/user/${number}`))?.login ?? ''
  }
  const teams = await Promise.all((await github.all(`${O}/teams`)).map(async (team): Promise<SeenTeam> => {
    const path = `${O}/teams/${team.slug}`
    const maintainers = new Set((await github.all<Account>(`${path}/members?role=maintainer`)).map(one => one.id))
    const people = (await github.all<Account>(`${path}/members`)).map(one => ({ login: one.login, number: one.id, maintainer: maintainers.has(one.id) }))
    const waiting = (await github.all(`${path}/invitations`)).map(one => String(one.login ?? ''))
    return { slug: team.slug, node: team.node_id, description: team.description ?? '', people, waiting }
  }))
  const all = await github.all(`${O}/repos?type=all`), called = namesOnGitHub(org), ours = all.filter(one => called.has(one.name))
  const isOwner = new Set(owners.map(owner => owner.id))
  const repositories = await Promise.all(ours.map(one => lookAt(github, one.name, fields, isOwner)))
  return {
    at,
    known: [...new Set([...known, ...ours.map(one => String(one.name))])].sort(),
    owners: owners.map(owner => owner.id),
    members: members.map(({ login, id }) => ({ login, number: id })),
    invited: (await github.all(`${O}/invitations`)).map(one => String(one.login ?? '')),
    missed: (await github.all(`${O}/failed_invitations`)).map(one => String(one.login ?? '')),
    names,
    teams,
    repositories,
    others: all.filter(one => !called.has(one.name)).map(one => ({ name: one.name, private: one.private })),
    boards: await lookAtBoards(github, columnsOf),
    issues: since ? await newIssues(github, org, new Set(ours.map(one => one.name)), since) : []
  }
}

async function lookAt(github: GitHub, name: string, fields: string[], owners: Set<number>): Promise<SeenRepository> {
  const path = `/repos/${ORGANISATION}/${name}`
  const it = await github.get(path)
  if (!it) throw new GitHubSaid(404, `${name} was there a moment ago, and is not any more.`)
  const teams = await github.all(`${path}/teams`)
  const people = await github.all(`${path}/collaborators?affiliation=direct`)
  // The Free plan has no rules for a private repository, and the App may not read its files.
  const rules = it.private ? [] : (await github.all(`${path}/rulesets`)).map(rule => String(rule.name))
  const starts = !it.private && (await github.all(`${path}/actions/policies`, 'policies')).some(policy => policy.name === STARTS)
  const wiki = name.startsWith('team-')
  const empty = !it.private && !wiki && await isEmpty(github, name)
  return {
    name,
    description: it.description ?? '',
    private: it.private,
    archived: it.archived,
    fields: Object.fromEntries(fields.map(field => [field, it[field]])),
    teams: Object.fromEntries(teams.map(team => [team.slug, team.permission])),
    people: people.filter(one => !owners.has(one.id)).map(one => ({ login: one.login, number: one.id })),
    rules,
    starts,
    empty,
    purpose: it.private || wiki ? '' : await purposeOf(github, name),
    licence: it.license?.spdx_id ?? ''
  }
}

/** Is there nothing in it but the first commit that GitHub makes with a new repository? */
export async function isEmpty(github: GitHub, name: string): Promise<boolean> {
  const commits = await github.get<{ commit: { message: string } }[]>(`/repos/${ORGANISATION}/${name}/commits?per_page=2`).catch(error => {
    if (error.status === 409) return []      // GitHub's answer for a repository without any commit
    throw error
  }) ?? []
  return !commits.length || (commits.length === 1 && commits[0]!.commit.message === 'Initial commit')
}

/** What an app is for, from its own file. */
export async function purposeOf(github: GitHub, name: string): Promise<string> {
  const file = await github.get<{ content?: string }>(`/repos/${ORGANISATION}/${name}/contents/app.yaml`)
  const text = Buffer.from(file?.content ?? '', 'base64').toString('utf8')
  return /^purpose:[ \t]*(["']?)(.+?)\1[ \t]*(#.*)?$/m.exec(text)?.[2] ?? ''
}

async function lookAtBoards(github: GitHub, columnsOf: number): Promise<SeenBoard[]> {
  const boards: SeenBoard[] = []
  for (let after: string | null = null; ;) {
    const page: any = await github.graph(`query Boards($organisation: String!, $after: String) {
      organization(login: $organisation) { projectsV2(first: 50, after: $after) {
        pageInfo { hasNextPage endCursor }
        nodes { id number title closed public shortDescription creator { login } field(name: "Status") { ... on ProjectV2SingleSelectField { options { name } } } }
      } }
    }`, { organisation: ORGANISATION, after })
    const { nodes, pageInfo } = page.organization.projectsV2
    for (const board of nodes) {
      boards.push({
        node: board.id, number: board.number, title: board.title, closed: board.closed, public: board.public, about: board.shortDescription ?? '',
        columns: board.number === columnsOf ? (board.field?.options ?? []).map((option: { name: string }) => option.name) : [],
        ours: board.creator?.login === `${ORGANISATION}-org-admin`
      })
    }
    if (!pageInfo.hasNextPage) return boards
    after = pageInfo.endCursor
  }
}

/** Issues that one of us or one of our Apps opened since then. A repository that gets its new name in this run still has the old one. */
async function newIssues(github: GitHub, org: Org, there: Set<string>, since: string): Promise<SeenIssue[]> {
  const open = [...org.repositories.values()].filter(one => !one.private && !one.retired)
  return (await Promise.all(open.map(({ name, was }) => openIssues(github, org, was && !there.has(name) ? was : name, since)))).flat()
}

/** The open issues that belong on a board: ours, and never an alarm, because boards are public. A stranger's comes there by hand. */
export async function openIssues(github: GitHub, org: Org, repository: string, since = ''): Promise<SeenIssue[]> {
  const ours = new Set([...org.accounts.values()].map(account => account.number))
  const issues = await github.all(`/repos/${ORGANISATION}/${repository}/issues?state=open${since ? `&since=${since}` : ''}`).catch(error => { if (error.status === 404) return []; throw error })
  return issues.filter(issue => {
    const byUs = ours.has(issue.user?.id) || OUR_APPS.includes(issue.user?.login)
    const alarm = issue.labels.some((label: { name: string } | string) => (typeof label === 'string' ? label : label.name) === 'alarm')
    return byUs && !alarm && !issue.pull_request && issue.created_at >= since
  }).map(issue => ({ node: issue.node_id, repository, number: issue.number }))
}
