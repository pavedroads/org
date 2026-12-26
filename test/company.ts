// The company of the story with real accounts, as files in a new folder, and the same company on the stand-in for GitHub.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { DOORS, isList, readOrg, readYaml } from '../programs/files.ts'
import { people, type Options, type Result } from '../programs/people.ts'
import { StandIn } from './github.ts'

const HERE = join(import.meta.dirname, '..')
export const NUMBERS: Record<string, number> = {
  'tom-okafor': 1, 'amara-mensah': 2, 'sofia-marques': 11, 'yuki-tanaka': 12, 'leila-haddad': 13, 'owen-price': 14, 'ben-whitfield': 15,
  'marta-nowak': 21, 'ravi-shah': 22, 'chloe-dubois': 23, 'ines-carvalho': 31, 'elin-berg': 41, 'mateo-ruiz': 42, 'priya-nair': 43, 'daniel-cho': 51
}
const team = (name: string, purpose: string, members: string) => `apiVersion: pavedroads.dev/v1\nkind: Team\nname: ${name}\npurpose: ${purpose}\nlead: somebody\nbuddy: somewhere\nbudget: £400 a month\nmembers:\n${members.trim().split(', ').map(line => `  ${line}\n`).join('')}`

export const FILES: Record<string, string> = {
  'accounts.yaml': Object.entries(NUMBERS).map(([name, number]) => `${name}: ${number}\n`).join(''),
  'guests.yaml': '# nobody\n',
  'rota.yaml': '2026-12-21: {first: chloe-dubois, second: elin-berg}\n2026-12-28: {first: yuki-tanaka, second: mateo-ruiz}\n',
  'strong-accounts.yaml': DOORS.map(door => `${door}: {platform: tom-okafor, security: amara-mensah}\n`).join(''),
  // Like ours, with a line for each wiki.
  'repositories.yaml': 'company-org: security\nproduct-api-refunds: checkout\nproduct-api-payouts: settlement\nproduct-web-merchant-app: merchants\nplatform-deployments: platform\n' + ['checkout', 'merchants', 'platform', 'security', 'settlement'].map(name => `team-${name}: ${name}\n`).join(''),
  'teams/checkout.yaml': team('checkout', 'Takes payments', 'sofia-marques: approver, yuki-tanaka: approver, leila-haddad: engineer, owen-price: engineer, ben-whitfield: product'),
  'teams/settlement.yaml': team('settlement', 'Keeps the books', 'marta-nowak: approver, ravi-shah: approver, chloe-dubois: engineer'),
  'teams/merchants.yaml': team('merchants', 'Looks after the businesses we serve', 'ines-carvalho: approver'),
  'teams/platform.yaml': team('platform', 'Builds the paths', 'tom-okafor: platform, elin-berg: platform, mateo-ruiz: platform, priya-nair: product'),
  'teams/security.yaml': team('security', 'Writes the rules', 'amara-mensah: security, daniel-cho: security')
}
export const TODAY = '2026-12-25'

export type Files = Record<string, string | null>
/** A new folder that is gone when the tests end, also when one of them fails or breaks off. */
export function newFolder(name = 'org-test-'): string {
  const folder = mkdtempSync(join(tmpdir(), name))
  process.on('exit', () => rmSync(folder, { recursive: true, force: true }))
  return folder
}
process.setMaxListeners(0)
export function folderWith(changes: Files = {}): string {
  const folder = newFolder()
  cpSync(join(HERE, 'settings'), join(folder, 'settings'), { recursive: true })
  writeFileSync(join(folder, 'settings/board.yaml'), readFileSync(join(HERE, 'settings/board.yaml'), 'utf8').replace(/^template: \d+/m, 'template: 1'))
  for (const [file, text] of Object.entries({ ...FILES, ...changes })) {
    if (text === null) continue
    mkdirSync(dirname(join(folder, file)), { recursive: true })
    writeFileSync(join(folder, file), text)
  }
  writeFileSync(join(folder, 'settings/rules/where.yaml'), whereFor(folder))
  return folder
}
/** Our own where.yaml, so that the tests see what a new app really gets. Only the names that this company does not have are left out. */
function whereFor(folder: string): string {
  const { value } = readYaml('where.yaml', readFileSync(join(HERE, 'settings/rules/where.yaml'), 'utf8')), { org } = readOrg(folder, TODAY)
  const here = (places: unknown): unknown => Array.isArray(places) ? places.filter(name => org.repositories.has(name)) : isList(places) ? Object.fromEntries(Object.entries(places).map(([word, names]) => [word, here(names)])) : places
  return JSON.stringify(here(value), null, 1)
}

/** GitHub with everybody in the organisation, two owners, and the repositories of this list. The first run makes the wikis. */
export function github(list = FILES['repositories.yaml']!): StandIn {
  const hub = new StandIn()
  for (const [name, number] of Object.entries(NUMBERS)) hub.person(number, name, number <= 2 ? 'admin' : 'member')
  for (const [, name, line] of list.matchAll(/^(?!team-)([\w-]+):(.*)/gm)) hub.repo(name!, { commits: ['Initial commit', 'First files'], private: line!.includes('visibility: private') })
  return hub
}

export type Run = Result & { said: string[] }
export async function run(hub: StandIn, folder: string, more: Partial<Options> = {}): Promise<Run> {
  const said: string[] = []
  const result = await people({ folder, write: true, token: 'x', fetch: hub.fetch, wait: async () => {}, today: TODAY, tell: line => said.push(line), ...more })
  return { ...result, said }
}

/** The company after its first good run. The next runs know what this one saw. */
export async function settled(changes: Files = {}): Promise<{ hub: StandIn, before: Run }> {
  const hub = github(changes['repositories.yaml'] ?? undefined), before = await run(hub, folderWith(changes))
  hub.changes.length = 0
  return { hub, before }
}
export const inTeam = (hub: StandIn, team: string): string[] => [...hub.teams.get(team)?.people.keys() ?? []].map(number => hub.users.get(number)!).sort()
