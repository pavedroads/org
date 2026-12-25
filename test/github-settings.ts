// The stand-in for GitHub, with the settings of the organisation.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { load } from '../programs/yaml/reader.ts'
import { StandIn, type Repo } from './github.ts'

type Body = Record<string, any>
const settings = (name: string): any => load(readFileSync(join(import.meta.dirname, '../settings', name), 'utf8'))
const O = '/orgs/pavedroads', SECURITY = `${O}/code-security/configurations`

export class Settings extends StandIn {
  /** Address, then what stands there. */
  there = new Map<string, Body>()
  configuration: Body = { id: 7, ...settings('security.yaml').configurations[0] }
  standard = 'public'
  attached = new Set<string>()
  apps: Body[] = settings('apps.yaml').map((app: Body) => ({ app_id: app.id, app_slug: `pavedroads-${app.name}`, permissions: { ...app.may, metadata: 'read' }, events: [], repository_selection: app.sits === 'everywhere' ? 'all' : 'selected', suspended_at: null }))
  tokens: Body[] = []
  images = new Map([['images/node-26', true]])
  /** Settings that GitHub says yes to, and does not change. */
  ignored = new Set<string>()

  /** What is written down by name goes back too. */
  override notYet(name: string, old: string): void {
    super.notYet(name, old)
    if (this.attached.delete(name)) this.attached.add(old)
  }

  constructor() {
    super()
    const { organization, 'immutable-releases': immutable } = settings('organization.yaml'), { starts: _, permissions, ...actions } = settings('actions.yaml')
    const clicked = Object.assign({}, ...settings('buttons.yaml').map((button: Body) => button.field ?? {}))
    this.there.set(O, { ...organization, ...clicked, billing_email: 'somebody@example.com' })
    this.there.set(`${O}/settings/immutable-releases`, immutable)
    this.there.set(`${O}/actions/permissions`, permissions)
    for (const [name, value] of Object.entries(actions)) this.there.set(`${O}/actions/permissions/${name}`, value as Body)

    // Beside GitHub stands the place where our images lie.
    const github = this.fetch
    this.fetch = async (input, init) => {
      const url = new URL(String(input))
      if (url.host !== 'ghcr.io') return github(input, init)
      if (new Headers(init?.headers).get('authorization')?.includes('key-of-github')) throw new Error('The key of GitHub went to somebody else.')
      if (url.pathname === '/token') return new Response('{"token": "for strangers"}')
      return new Response('{}', { status: this.images.get(url.pathname.replace('/v2/pavedroads/', '').replace('/tags/list', '')) ? 200 : 403 })
    }
  }

  override answer(method: string, path: string, query: URLSearchParams, body: Body = {}): { status: number, body?: unknown } {
    const ok = (value: unknown) => ({ status: 200, body: value }), here = this.there.get(path)
    if (here && method === 'GET') return ok(here)
    if (here) { for (const [field, value] of Object.entries(body)) if (!this.ignored.has(field)) here[field] = value; return ok({}) }
    if (path === `${O}/installations`) return ok({ installations: this.apps })
    if (path === `${O}/personal-access-tokens`) return ok(this.tokens)
    if (path === `${O}/personal-access-token-requests`) return ok([])
    if (path === SECURITY) return ok([this.configuration])
    if (path === `${SECURITY}/defaults`) return ok([{ default_for_new_repos: this.standard, configuration: this.configuration }])
    // What is left out is switched off, like at GitHub.
    if (path === `${SECURITY}/7` && method === 'PATCH') { this.configuration = { id: 7, ...Object.fromEntries(Object.keys(this.configuration).map(field => [field, 'disabled'])), ...body }; return ok({}) }
    if (path === `${SECURITY}/7/defaults`) { this.standard = body.default_for_new_repos; return ok({}) }
    if (path === `${SECURITY}/7/attach`) { for (const repo of this.repos.values()) if (body.selected_repository_ids.includes(repo.id)) this.attached.add(repo.name); return { status: 202, body: {} } }
    return super.answer(method, path, query, body)
  }

  override repository(method: string, repo: Repo, rest: string, query: URLSearchParams, body: Body): { status: number, body?: unknown } {
    const ok = (value: unknown) => ({ status: 200, body: value })
    const one = /^\/(rulesets|actions\/policies)\/(\d+)$/.exec(rest)
    const list: Body[] = one?.[1] === 'rulesets' ? repo.rulesets : repo.policies ??= []
    if (one) {
      const it = list.find(thing => thing.id === Number(one[2]))!
      if (method === 'PUT') for (const [field, value] of Object.entries(body)) if (!this.ignored.has(field)) it[field] = value
      return ok(it)
    }
    if (rest === '/code-security-configuration') return this.attached.has(repo.name) ? ok({ status: 'enforced', configuration: this.configuration }) : { status: 404 }
    if (!rest && method === 'PATCH' && body.name && this.attached.delete(repo.name)) this.attached.add(body.name)     // it hangs on the repository, not on its name
    if (rest === '/contents/' && ['images', 'platform-images'].includes(repo.name)) return ok([{ name: 'README.md' }, { name: 'node-26.yaml' }])
    return super.repository(method, repo, rest, query, body)
  }
}
