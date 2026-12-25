// Talks to GitHub. A call that is not on the program's list never leaves, and half an answer is never taken for a whole one.

export type Call = { method: string, path: string, body?: unknown }
type Options = {
  token: string
  /** What the program may change: 'PATCH /repos/pavedroads/{listed}', or the name of a GraphQL mutation. Reading is always allowed. */
  may: string[]
  /** The repositories that {listed} stands for. */
  listed?: Iterable<string>
  fetch?: typeof globalThis.fetch
  wait?: (seconds: number) => Promise<void>
}

const ADDRESS = 'https://api.github.com'
const TRIES = 4
const LONGEST_WAIT = 90

/** GitHub said no, or something that can't be used. */
export class GitHubSaid extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

export class NotAllowed extends Error {}

export class GitHub {
  #token: string
  #may: string[]
  #listed: Set<string>
  #fetch: typeof globalThis.fetch
  #wait: (seconds: number) => Promise<void>
  /** Everything that was changed, for the test and for the last line of a run. */
  changed: Call[] = []

  constructor(options: Options) {
    this.#token = options.token
    this.#may = options.may
    this.#listed = new Set(options.listed ?? [])
    this.#fetch = options.fetch ?? globalThis.fetch
    this.#wait = options.wait ?? (seconds => new Promise(done => setTimeout(done, seconds * 1000)))
  }

  /** One thing, or nothing when GitHub does not have it. */
  async get<T = any>(path: string): Promise<T | undefined> {
    const answer = await this.#ask('GET', path)
    return answer.status === 404 ? undefined : answer.body as T
  }

  /** Every page of a list. One page that fails makes the whole list fail. */
  async all<T = any>(path: string, key?: string): Promise<T[]> {
    const found: T[] = []
    let next: string | undefined = path + (path.includes('?') ? '&' : '?') + 'per_page=100'
    while (next) {
      const { status, body, link } = await this.#ask('GET', next)
      const page: unknown = key ? (body as Record<string, unknown> | undefined)?.[key] : body
      if (status === 404 || !Array.isArray(page)) throw new GitHubSaid(status, `GitHub gave no list for ${path}.`)
      found.push(...page as T[])
      next = /<([^>]+)>;\s*rel="next"/.exec(link)?.[1]?.replace(ADDRESS, '')
    }
    return found
  }

  /** Changes something. */
  async send<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    this.#check(method, path, body)
    const answer = await this.#ask(method, path, body)
    if (answer.status === 404) throw new GitHubSaid(404, `${method} ${path}: GitHub does not find it.`)
    this.changed.push({ method, path, body })
    return answer.body as T
  }

  /** A GraphQL question or change. An answer with an error in it is no answer. */
  async graph<T = any>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    const names = mutationsIn(query)
    for (const name of names) this.#check('POST', name, variables)
    const { body } = await this.#ask('POST', '/graphql', { query, variables }, !names.length)
    const { data, errors } = body as { data?: T, errors?: { message: string }[] }
    if (errors?.length || !data) throw new GitHubSaid(200, `GitHub: ${errors?.map(error => error.message).join('; ') ?? 'an answer without data'}`)
    if (names.length) this.changed.push({ method: 'mutation', path: names.join(' '), body: variables })
    return data
  }

  #check(method: string, path: string, body: unknown): void {
    const what = path.startsWith('/') ? `${method} ${path.split('?')[0]}` : path
    const fits = (rule: string) => {
      const a = rule.split('/'), b = what.split('/')
      return a.length === b.length && a.every((part, n) => part === '{listed}' ? this.#listed.has(b[n]!) : /^\{\w+\}$/.test(part) ? /^[\w.-]+$/.test(b[n]!) && !/^\.+$/.test(b[n]!) : part === b[n])
    }
    if (!this.#may.some(fits)) throw new NotAllowed(`This program may not do that: ${what}`)
    if (givesTooMuch(body)) throw new NotAllowed(`This program never makes an owner, a maintainer or an Admin: ${what}`)
  }

  async #ask(method: string, path: string, body?: unknown, safeAgain = method !== 'POST'): Promise<{ status: number, body: unknown, link: string }> {
    for (let turn = 1; ; turn++) {
      let status = 0, said = 'no answer', wait = turn * 2, before = false
      try {
        const answer = await this.#fetch(ADDRESS + path, {
          method,
          headers: { authorization: `Bearer ${this.#token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'pavedroads-org', ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          signal: AbortSignal.timeout(30_000)
        })
        status = answer.status
        const text = await answer.text()
        const read: unknown = text ? JSON.parse(text) : undefined
        if (answer.ok || (status === 404 && method === 'GET')) return { status, body: read, link: answer.headers.get('link') ?? '' }
        said = reason(read)
        // GitHub's limits: it says how long to wait, and has done nothing yet.
        const limited = status === 429 || (status === 403 && (answer.headers.has('retry-after') || answer.headers.get('x-ratelimit-remaining') === '0'))
        if (limited) {
          before = true
          wait = Number(answer.headers.get('retry-after')) || Math.max(1, Number(answer.headers.get('x-ratelimit-reset')) - Date.now() / 1000) || 60
        } else if (status === 404) return { status, body: read, link: '' }
        else if (status < 500) throw new GitHubSaid(status, `${method} ${path}: ${status} ${said}`)
      } catch (error) {
        if (error instanceof GitHubSaid) throw error
        said = status ? 'an answer that breaks off' : 'no answer'
      }
      // What may have happened already is not asked a second time. The next run compares everything again.
      if (turn === TRIES || wait > LONGEST_WAIT || !(before || safeAgain)) throw new GitHubSaid(status, `${method} ${path}: ${said}`)
      await this.#wait(wait)
    }
  }
}

function reason(body: unknown): string {
  const { message = '', errors } = (body ?? {}) as { message?: string, errors?: unknown }
  const more = Array.isArray(errors) ? errors.map(error => typeof error === 'string' ? error : error?.message ?? JSON.stringify(error)) : []
  return [message, ...more].filter(Boolean).join(' | ').slice(0, 300)
}

/** The names of the changes in a GraphQL text: mutation Name(…) { first(…) {…} second(…) {…} } */
export function mutationsIn(query: string): string[] {
  const start = /^\s*mutation\b[^{]*\{/.exec(query)
  if (!start) return /\bmutation\b/.test(query) ? ['a mutation that does not stand first'] : []
  const names: string[] = []
  let depth = 1, round = 0
  for (const part of query.slice(start[0].length).matchAll(/[{}()]|[A-Za-z_]\w*(?:\s*:\s*[A-Za-z_]\w*)?/g)) {
    const word = part[0]
    if (word === '(') round++
    else if (word === ')') round--
    else if (round) continue
    else if (word === '{') depth++
    else if (word === '}') depth--
    else if (depth === 1) names.push(word.split(':').at(-1)!.trim())
  }
  return names
}

/** Is an owner, a maintainer or an Admin made anywhere in here? */
function givesTooMuch(body: unknown): boolean {
  if (Array.isArray(body)) return body.some(givesTooMuch)
  if (typeof body !== 'object' || body === null) return false
  return Object.entries(body).some(([key, value]) => (key === 'role' || key === 'permission') && /^(admin|maintain|maintainer)$/i.test(String(value)) || givesTooMuch(value))
}
