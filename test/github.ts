// A stand-in for GitHub: one organisation in memory that answers like the real one, its odd sides included.
// Tried on the real one on 24 and 25 December: an owner always shows as maintainer of a team, a repository made with a click has no rules,
// GitHub says yes to a setting that it ignores, no App may change who can see a board, and a new repository holds one commit called "Initial commit".
type Body = Record<string, any>
type Answer = { status: number, body?: unknown, headers?: Record<string, string> }
export type Repo = Body & { name: string, teams: Map<string, string>, people: Map<number, string>, rulesets: Body[], commits: string[], files: Map<string, string>, issues: Body[] }
export type Team = { id: number, node_id: string, name: string, slug: string, description: string, people: Map<number, string>, waiting: string[] }
export type Board = { id: string, number: number, title: string, closed: boolean, public: boolean, shortDescription: string, creator: string, columns: string[], shared: Map<string, string>, cards: string[] }

const O = '/orgs/pavedroads'
const COLUMNS = ['Inbox', 'Ready', 'In progress', 'In review', 'Done']

export class StandIn {
  users = new Map<number, string>()
  members = new Map<number, 'admin' | 'member'>()
  invitations: Body[] = []
  failed: Body[] = []
  teams = new Map<string, Team>()
  repos = new Map<string, Repo>()
  boards: Board[] = []
  /** Every change that arrived. */
  changes: { method: string, path: string, body: any }[] = []
  /** Things that go wrong, each once: the first path that fits gets this answer. */
  trouble: { method?: string, path: RegExp, answer: Answer | 'cut off' | 'no line' }[] = []
  pageSize = 100
  /** Names from before, and the repository that each leads to. GitHub's own page says so: until somebody makes a new one with that name. */
  #ledOn = new Map<string, Repo>()
  #next = 1000

  constructor() {
    this.person(1, 'a-real-account', 'admin')
    this.board('Template', { columns: COLUMNS })
  }

  person(number: number, login: string, role?: 'admin' | 'member'): void {
    this.users.set(number, login)
    if (role) this.members.set(number, role)
  }
  board(title: string, more: Partial<Board> = {}): Board {
    const number = this.boards.length + 1
    const board: Board = { id: `PVT_${number}`, number, title, closed: false, public: false, shortDescription: '', creator: 'a-real-account', columns: [], shared: new Map(), cards: [], ...more }
    this.boards.push(board)
    return board
  }
  team(name: string, people: number[] = [], description = ''): Team {
    const slug = name.toLowerCase().replaceAll(' ', '-'), id = this.#next++
    const team: Team = { id, node_id: `T_${id}`, name, slug, description, people: new Map(people.map(number => [number, 'member'])), waiting: [] }
    this.teams.set(slug, team)
    return team
  }
  repo(name: string, more: Body = {}): Repo {
    const repo = {
      id: this.#next++, node_id: `R_${name}`, name, description: '', private: false, archived: false, default_branch: 'main', has_issues: true, has_projects: true, has_wiki: true,
      allow_squash_merge: true, allow_merge_commit: true, allow_rebase_merge: true, allow_auto_merge: false, allow_update_branch: false, delete_branch_on_merge: false,
      license: { spdx_id: 'MIT' }, squash_merge_commit_title: 'COMMIT_OR_PR_TITLE', squash_merge_commit_message: 'COMMIT_MESSAGES',
      teams: new Map(), people: new Map(), rulesets: [], commits: ['Initial commit'], files: new Map(), issues: [], ...more
    } as unknown as Repo
    this.#ledOn.delete(name)
    this.repos.set(name, repo)
    return repo
  }
  /** As GitHub was before a repository got its new name: it has the old one, and nobody knows the new one yet. */
  notYet(name: string, old: string): void {
    const repo = this.repos.get(name)!
    this.repos.delete(name)
    this.repos.set(old, Object.assign(repo, { name: old }))
  }
  issue(repo: string, login: string, more: Body = {}): Body {
    const number = this.repos.get(repo)!.issues.length + 1
    const user = { login, id: [...this.users].find(([, name]) => name === login)?.[0] ?? 0 }
    const issue = { number, node_id: `I_${repo}_${number}`, user, labels: [], created_at: new Date().toISOString(), ...more }
    this.repos.get(repo)!.issues.push(issue)
    return issue
  }
  /** What a program changed, as short lines. Sharing a board is left out: it happens at every run, because nobody can read it. */
  get done(): string[] { return this.changes.map(({ method, path }) => `${method} ${path}`).filter(line => line !== 'mutation ShareBoard') }

  fetch: typeof globalThis.fetch = async (input, init) => {
    const url = new URL(String(input)), method = init?.method ?? 'GET', path = url.pathname + url.search
    const body = init?.body ? JSON.parse(String(init.body)) as Body : undefined
    const at = this.trouble.findIndex(one => (one.method ?? method) === method && one.path.test(path))
    if (at >= 0) {
      const { answer } = this.trouble.splice(at, 1)[0]!
      if (answer === 'no line') throw new TypeError('fetch failed')
      if (answer === 'cut off') return new Response('[{"login": "a-re', { status: 200 })
      return new Response(JSON.stringify(answer.body ?? {}), { status: answer.status, headers: answer.headers ?? {} })
    }
    const answer = url.pathname === '/graphql' ? this.#graph(body!) : this.answer(method, url.pathname, url.searchParams, body)
    if (method !== 'GET' && answer.status < 400 && !(url.pathname === '/graphql' && !String(body!.query).startsWith('mutation'))) {
      this.changes.push({ method: url.pathname === '/graphql' ? 'mutation' : method, path: url.pathname === '/graphql' ? /mutation (\w+)/.exec(body!.query)![1]! : url.pathname, body: body?.variables ?? body })
    }
    return this.#page(answer, url)
  }

  #page({ status, body, headers = {} }: Answer, url: URL): Response {
    if (status === 204) return new Response(null, { status })
    if (!Array.isArray(body)) return new Response(JSON.stringify(body ?? {}), { status, headers })
    const page = Number(url.searchParams.get('page') ?? 1), from = (page - 1) * this.pageSize
    if (from + this.pageSize < body.length) {
      url.searchParams.set('page', String(page + 1))
      headers.link = `<${url}>; rel="next"`
    }
    return new Response(JSON.stringify(body.slice(from, from + this.pageSize)), { status, headers })
  }

  answer(method: string, path: string, query: URLSearchParams, body: Body = {}): Answer {
    const ok = (value: unknown, status = 200): Answer => ({ status, body: value }), none = { status: 404, body: { message: 'Not Found' } }
    const what = `${method} ${path}`
    const account = (id: number) => ({ login: this.users.get(id), id })
    const numberOf = (login: string) => [...this.users].find(([, name]) => name.toLowerCase() === login.toLowerCase())?.[0]
    let hit: RegExpExecArray | null

    if (what === `GET ${O}`) return ok({ login: 'pavedroads', node_id: 'O_1' })
    if (what === `GET ${O}/members`) return ok([...this.members].filter(([, role]) => query.get('role') !== 'admin' || role === 'admin').map(([id]) => account(id)))
    if (what === `GET ${O}/invitations`) return ok(this.invitations)
    if (what === `GET ${O}/failed_invitations`) return ok(this.failed)
    if (what === `POST ${O}/invitations`) {
      const login = this.users.get(body.invitee_id)
      if (!login) return { status: 422, body: { message: 'Validation Failed' } }
      this.invitations.push({ id: this.#next++, login, role: body.role, team_ids: body.team_ids })
      for (const team of this.teams.values()) if (body.team_ids.includes(team.id)) team.waiting.push(login)
      return ok({ login }, 201)
    }
    if ((hit = /^\/user\/(\d+)$/.exec(path))) return this.users.has(Number(hit[1])) ? ok(account(Number(hit[1]))) : none
    if ((hit = /^\/orgs\/pavedroads\/memberships\/(.+)$/.exec(path)) && method === 'DELETE') {
      const id = numberOf(hit[1]!)!
      this.members.delete(id)
      for (const team of this.teams.values()) team.people.delete(id)
      return { status: 204 }
    }
    if (what === `GET ${O}/teams`) return ok([...this.teams.values()])
    if (what === `POST ${O}/teams`) {
      if (this.teams.has(body.name)) return { status: 422, body: { message: 'Validation Failed', errors: ['Name must be unique for this org'] } }
      return ok(this.team(body.name, [], body.description), 201)
    }
    if ((hit = /^\/orgs\/pavedroads\/teams\/([^/]+)(\/.*)?$/.exec(path))) return this.#team(method, hit[1]!, hit[2] ?? '', query, body, numberOf, account)
    if (what === `GET ${O}/repos`) return ok([...this.repos.values()].map(({ name, private: hidden, archived }) => ({ name, private: hidden, archived })))
    if (what === `POST ${O}/repos`) {
      if (this.repos.has(body.name)) return { status: 422, body: { message: 'Repository creation failed.', errors: ['name already exists on this account'] } }
      const { visibility: _, auto_init, ...fields } = body
      const repo = this.repo(body.name, fields)
      repo.commits = auto_init ? ['Initial commit'] : []
      return ok({ name: repo.name }, 201)
    }
    if ((hit = /^\/repos\/pavedroads\/([^/]+)(\/.*)?$/.exec(path))) {
      const repo = this.repos.get(hit[1]!) ?? this.#ledOn.get(hit[1]!)
      return repo ? this.repository(method, repo, hit[2] ?? '', query, body) : none
    }
    return none
  }

  #team(method: string, slug: string, rest: string, query: URLSearchParams, body: Body, numberOf: (login: string) => number | undefined, account: (id: number) => Body): Answer {
    const team = this.teams.get(slug), none = { status: 404, body: { message: 'Not Found' } }
    if (!team) return none
    let hit: RegExpExecArray | null
    if (!rest && method === 'GET') return { status: 200, body: team }
    if (!rest && method === 'PATCH') {
      Object.assign(team, body, body.name ? { slug: body.name } : {})
      this.teams.delete(slug)
      this.teams.set(team.slug, team)
      for (const repo of this.repos.values()) if (repo.teams.has(slug) && slug !== team.slug) repo.teams.set(team.slug, repo.teams.get(slug)!), repo.teams.delete(slug)
      return { status: 200, body: team }
    }
    // An owner of the organisation is a maintainer of every team they are in, whatever was asked for.
    const roleOf = (id: number) => this.members.get(id) === 'admin' ? 'maintainer' : team.people.get(id)
    if (rest === '/members') return { status: 200, body: [...team.people.keys()].filter(id => query.get('role') !== 'maintainer' || roleOf(id) === 'maintainer').map(account) }
    if (rest === '/invitations') return { status: 200, body: team.waiting.map(login => ({ login })) }
    if ((hit = /^\/memberships\/(.+)$/.exec(rest))) {
      const id = numberOf(hit[1]!)
      if (!id) return none
      if (method === 'DELETE') { team.people.delete(id); return { status: 204 } }
      if (!this.members.has(id)) { this.invitations.push({ id: this.#next++, login: hit[1] }); team.waiting.push(hit[1]!); return { status: 200, body: { state: 'pending' } } }
      team.people.set(id, body.role)
      return { status: 200, body: { state: 'active', role: roleOf(id) } }
    }
    if ((hit = /^\/repos\/pavedroads\/(.+)$/.exec(rest))) {
      const repo = this.repos.get(hit[1]!)
      if (!repo) return none
      if (method === 'DELETE') repo.teams.delete(slug)
      else repo.teams.set(slug, body.permission)
      return { status: 204 }
    }
    return none
  }

  repository(method: string, repo: Repo, rest: string, query: URLSearchParams, body: Body): Answer {
    const none = { status: 404, body: { message: 'Not Found' } }
    let hit: RegExpExecArray | null
    if (!rest && method === 'GET') { const { teams: _t, people: _p, rulesets: _r, commits: _c, files: _f, issues: _i, ...plain } = repo; return { status: 200, body: plain } }
    if (!rest && method === 'PATCH') {
      if (repo.archived && body.archived !== false) return { status: 403, body: { message: 'Repository was archived so is read-only.' } }
      const old = repo.name
      if (body.name && body.name !== old && this.repos.has(body.name)) return { status: 422, body: { message: 'Validation Failed', errors: ['name already exists on this account'] } }
      Object.assign(repo, body)
      if (repo.name !== old) this.repos.delete(old), this.repos.set(repo.name, repo), this.#ledOn.set(old, repo)
      return { status: 200, body: { name: repo.name } }
    }
    if (rest === '/teams') return { status: 200, body: [...repo.teams].map(([slug, permission]) => ({ slug, permission })) }
    if (rest === '/collaborators') return { status: 200, body: [...repo.people].map(([id, role_name]) => ({ login: this.users.get(id), id, role_name })) }
    if ((hit = /^\/collaborators\/(.+)$/.exec(rest)) && method === 'DELETE') { for (const id of repo.people.keys()) if (this.users.get(id) === hit[1]) repo.people.delete(id); return { status: 204 } }
    if (rest === '/rulesets') {
      if (repo.private) return { status: 403, body: { message: 'Upgrade to GitHub Pro or make this repository public to enable this feature.' } }
      if (method === 'GET') return { status: 200, body: repo.rulesets.map(({ id, name, target, enforcement }) => ({ id, name, target, enforcement })) }
      if (repo.rulesets.some(rule => rule.name === body.name)) return { status: 422, body: { message: 'Validation Failed', errors: ['Name must be unique'] } }
      // GitHub fills in what is left out, and one of these is switched on (seen on 25 December).
      const filled = body.rules.map((rule: Body) => rule.type !== 'pull_request' ? rule : { ...rule, parameters: { allowed_merge_methods: ['merge', 'squash', 'rebase'], required_reviewers: [], dismissal_restriction: { enabled: false, allowed_actors: [] }, require_extra_approval_for_unattributed_changes: true, ...rule.parameters } })
      repo.rulesets.push({ id: this.#next++, ...body, rules: filled })
      return { status: 201, body: repo.rulesets.at(-1) }
    }
    if (rest === '/actions/policies') {
      if (repo.private) return { status: 403, body: { message: 'Upgrade to GitHub Pro or make this repository public to enable this feature.' } }
      const list: Body[] = repo.policies ??= []
      if (method === 'GET') return { status: 200, body: { total_count: list.length, policies: list.map(({ id, name }) => ({ id, name })) } }
      // GitHub writes "for all workflows" into it by itself (seen on 25 December).
      list.push({ id: repo.id * 10 + list.length, ...body, conditions: { workflow_path: { include: ['~ALL'], exclude: [] }, ...body.conditions } })
      return { status: 201, body: {} }
    }
    if (rest === '/commits') return repo.commits.length ? { status: 200, body: repo.commits.toReversed().map(message => ({ commit: { message } })) } : { status: 409, body: { message: 'Git Repository is empty.' } }
    if ((hit = /^\/contents\/(.+)$/.exec(rest))) return repo.files.has(hit[1]!) ? { status: 200, body: { content: Buffer.from(repo.files.get(hit[1]!)!).toString('base64') } } : none
    if (rest === '/issues') return { status: 200, body: repo.issues.filter(issue => issue.created_at >= (query.get('since') ?? '')) }
    return none
  }

  #graph({ query, variables }: Body): Answer {
    const name = /(?:query|mutation) (\w+)/.exec(query)?.[1], data = (value: unknown): Answer => ({ status: 200, body: { data: value } })
    const no = (message: string): Answer => ({ status: 200, body: { errors: [{ message }] } })
    const board = this.boards.find(one => one.id === (variables.board ?? variables.template ?? variables.input?.projectId))
    if (name === 'Boards') {
      const from = Number(variables.after ?? 0), nodes = this.boards.slice(from, from + this.pageSize)
      return data({ organization: { projectsV2: {
        pageInfo: { hasNextPage: from + nodes.length < this.boards.length, endCursor: String(from + nodes.length) },
        nodes: nodes.map(one => ({ ...one, creator: { login: one.creator }, field: { options: one.columns.map(column => ({ name: column })) } }))
      } } })
    }
    if (!board) return no('Could not resolve to a node.')
    if (name === 'BoardCopy') {
      const from = Number(variables.after ?? 0), cards = board.cards.slice(from, from + 2)
      return data({ node: {
        ...board, readme: null, views: { nodes: [{ name: 'Board', layout: 'BOARD_LAYOUT', filter: null }] },
        fields: { nodes: [{ name: 'Title', dataType: 'TITLE' }, { name: 'Status', dataType: 'SINGLE_SELECT', options: board.columns.map(column => ({ name: column, color: 'GRAY', description: '' })) }] },
        items: { pageInfo: { hasNextPage: from + 2 < board.cards.length, endCursor: String(from + 2) }, nodes: cards.map((id, n) => ({
          type: 'ISSUE', isArchived: false, content: { id, number: n + 1, title: `Card ${id}`, repository: { name: 'product-api-refunds' } },
          fieldValues: { nodes: [{}, { value: board.columns[n], field: { name: 'Status' } }, { figure: 3, field: { name: 'Size' } }] }
        })) }
      } })
    }
    if (name === 'CopyBoard') {
      const made = this.board(variables.title, { columns: [...board.columns], creator: 'pavedroads-org-admin' })
      return data({ copyProjectV2: { projectV2: { id: made.id, number: made.number, title: made.title, closed: false, public: false } } })
    }
    if (name === 'ShareBoard') { for (const { teamId, role } of variables.collaborators) board.shared.set([...this.teams.values()].find(team => team.node_id === teamId)!.slug, role); return data({ updateProjectV2Collaborators: { collaborators: { totalCount: 1 } } }) }
    if (name === 'ChangeBoard' && 'public' in variables.input) return no('Viewer not authorized to change project visibility')
    if (name === 'ChangeBoard') { const { projectId: _, ...fields } = variables.input; Object.assign(board, fields); return data({ updateProjectV2: { projectV2: { id: board.id } } }) }
    if (name === 'AddCard') { if (!board.cards.includes(variables.issue)) board.cards.push(variables.issue); return data({ addProjectV2ItemById: { item: { id: variables.issue } } }) }
    return no(`The stand-in does not know ${name}.`)
  }
}
