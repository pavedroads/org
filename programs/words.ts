// Takes from GitHub's own description of its API the few names that our settings files use, and writes them to words.json.
// The check compares our files with them, so a wrong word is found before the merge.
//
//   node programs/words.ts api.github.com.json     the file from https://github.com/github/rest-api-description (MIT)
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export type Word = { type?: string, may?: string[], default?: unknown }
export type Words = { from: string, settings: Record<string, Record<string, Word>>, rules: Record<string, Record<string, Word>>, starts: string[] }

const ORG = '/orgs/{org}', ACTIONS = `${ORG}/actions/permissions`, SECURITY = `${ORG}/code-security/configurations/{configuration_id}`
/** A part of our files, and the call that takes it. */
const CALLS: Record<string, [string, string]> = {
  organization: ['patch', ORG],
  'immutable-releases': ['put', `${ORG}/settings/immutable-releases`],
  permissions: ['put', ACTIONS],
  'selected-actions': ['put', `${ACTIONS}/selected-actions`],
  workflow: ['put', `${ACTIONS}/workflow`],
  'fork-pr-contributor-approval': ['put', `${ACTIONS}/fork-pr-contributor-approval`],
  'self-hosted-runners': ['put', `${ACTIONS}/self-hosted-runners`],
  configuration: ['patch', SECURITY],
  default: ['put', `${SECURITY}/defaults`],
  repository: ['patch', '/repos/{owner}/{repo}']
}

/** The description points from one place to another a lot. This follows it. */
function reader(description: any): (thing: any) => any {
  const follow = (thing: any): any => {
    while (thing?.$ref) thing = thing.$ref.split('/').slice(1).reduce((at: any, key: string) => at[key], description)
    return thing
  }
  return follow
}

export function takeWords(text: string): Words {
  const description = JSON.parse(text), follow = reader(description)
  const word = (thing: any): Word => { const it = follow(thing); return { type: [it.type].flat()[0], ...(it.enum ? { may: it.enum.filter(Boolean).map(String) } : {}), ...(it.default === undefined ? {} : { default: it.default }) } }
  const words = (thing: any): Record<string, Word> => Object.fromEntries(Object.entries(follow(thing)?.properties ?? {}).map(([name, one]) => [name, word(one)]))
  const settings = Object.fromEntries(Object.entries(CALLS).map(([name, [method, path]]) => [name, words(follow(description.paths[path][method].requestBody).content['application/json'].schema)]))
  const rules: Words['rules'] = {}
  for (const one of follow(description.components.schemas['repository-rule']).oneOf) {
    const { properties } = follow(one)
    rules[follow(properties.type).enum[0]] = words(properties.parameters)
  }
  const starts = follow(description.components.schemas['actions-rule']).oneOf.map(follow).find((one: any) => one.title === 'restrict_action_events')
  return {
    from: `github/rest-api-description, api.github.com.json, version ${description.info.version}, MIT. SHA-256 ${createHash('sha256').update(text).digest('hex')}`,
    settings, rules,
    starts: follow(starts.properties.parameters).properties.allowed_events.items.enum
  }
}

export const readWords = (): Words => JSON.parse(readFileSync(join(import.meta.dirname, 'words.json'), 'utf8'))

if (import.meta.main) writeFileSync(join(import.meta.dirname, 'words.json'), `${JSON.stringify(takeWords(readFileSync(process.argv[2]!, 'utf8')), null, 1)}\n`)
