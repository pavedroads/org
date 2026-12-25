// Reads settings/ and checks every word in it against what GitHub publishes. No network in here.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isList, lineOf, readYaml, type Problem, type Repository } from './files.ts'
import { readRules, type Rules } from './rules.ts'
import { readWords, type Word, type Words } from './words.ts'

export type Fields = Record<string, unknown>
export type AppLine = { name: string, id: number, may: Record<string, string>, sits: string }
export type Button = { what: string, want: string, seenBy: string, field?: Fields, look?: 'apps' | 'tokens' | 'images', where?: string }
export type Settings = {
  /** Part of a file, then its fields: `permissions` of actions.yaml, `organization` of organization.yaml … */
  parts: Map<string, Fields>
  configurations: Fields[]
  defaults: Record<string, Fields>
  starts: string[]
  apps: AppLine[]
  buttons: Button[]
  rules: Rules
}

const PARTS = {
  'organization.yaml': ['organization', 'immutable-releases'],
  'actions.yaml': ['permissions', 'selected-actions', 'workflow', 'fork-pr-contributor-approval', 'self-hosted-runners']
}
// GitHub takes these words, but gives them to companies on another plan, or shows them only as part of `advanced_security`.
const NOT_FOR_US = ['code_security', 'secret_protection', 'dependabot_reachability']
// A stranger could start these with a comment, an issue or a pull request of their own.
const NEVER_START = ['issue_comment', 'issues', 'pull_request_target', 'workflow_run', 'discussion', 'discussion_comment', 'fork', 'watch', 'pull_request_review', 'pull_request_review_comment', 'label', 'milestone', 'gollum']

// What the hourly check reads of the things that have only a button: GitHub's own word, or what it does instead. All nine have to stand in buttons.yaml, or nobody looks any more.
const LOOKED_AT = {
  field: ['two_factor_requirement_enabled', 'members_can_delete_repositories', 'members_can_change_repo_visibility', 'members_can_create_teams', 'members_can_delete_issues', 'default_repository_branch'],
  look: ['apps', 'tokens', 'images']
}
const BY_PROGRAM = 'the hourly check', BY_HAND = 'Security, monthly'

export function readSettings(folder: string, repositories: Iterable<Repository>, words: Words = readWords()): { settings: Settings, problems: Problem[] } {
  const problems: Problem[] = []
  const read = (name: string) => {
    const file = `settings/${name}`, text = readFileSync(join(folder, file), 'utf8'), { value, problem } = readYaml(file, text)
    if (problem) problems.push(problem)
    const no = (keys: string[], said: string): void => void problems.push({ file, line: lineOf(text, ...keys), stops: true, text: said })
    return { value: value as any, no, text, file, broken: !!problem }
  }
  /** A file that is a list of things, and a way to complain about each one. */
  const items = (name: string, words: string[], needs: string[]): { it: Fields, no: (said: string) => void }[] => {
    const { value, text, file, broken } = read(name), starts = text.split('\n').flatMap((line, n) => line.startsWith('- ') ? [n + 1] : [])
    const mistake = (line: number, said: string): void => void problems.push({ file, line, stops: true, text: said })
    if (broken) return []
    if (!Array.isArray(value) || !value.length) { mistake(1, 'This file is a list, and nothing stands in it. Then nobody looks at any of it.'); return [] }
    return value.map((one, n) => {
      const no = (said: string) => mistake(starts[n] ?? 1, said), it = isList(one) ? one : {}
      for (const word of Object.keys(it)) if (!words.includes(word)) no(`${word} is no word of this file.${near(word, words)}`)
      for (const word of needs) if (!(word in it)) no(`${word} is missing here.`)
      return { it, no }
    })
  }
  const check = (fields: unknown, known: Record<string, Word>, keys: string[], no: (keys: string[], said: string) => void): void => {
    if (!isList(fields)) return no(keys, `${keys.at(-1)} needs a list of settings.`)
    for (const [field, value] of Object.entries(fields)) {
      const word = known[field]
      if (!word) no([...keys, field], `GitHub knows no ${field} here.${near(field, Object.keys(known))}`)
      else if (word.may && !word.may.includes(String(value))) no([...keys, field], `${field} can't be ${value}. GitHub takes ${word.may.join(', ')}.`)
      else if (word.type && !fits(word.type, value)) no([...keys, field], `${field} needs ${NAMES[word.type] ?? word.type}, and ${JSON.stringify(value)} is none.`)
    }
  }

  const parts = new Map<string, Fields>()
  let starts: string[] = []
  for (const [name, wanted] of Object.entries(PARTS)) {
    const { value, no } = read(name), all = isList(value) ? value as Record<string, unknown> : {}
    for (const part of Object.keys(all)) {
      if (name === 'actions.yaml' && part === 'starts') continue
      if (!wanted.includes(part)) no([part], `${part} is no part of this file.${near(part, wanted)}`)
      else { check(all[part], words.settings[part]!, [part], no); parts.set(part, all[part] as Fields) }
    }
    for (const part of wanted) if (!(part in all)) no([part], `${part} is missing. Without it nobody looks at it any more.`)
    if (name === 'actions.yaml') {
      starts = Array.isArray(all.starts) ? all.starts.map(String) : []
      if (!starts.length) no(['starts'], 'starts has to name what may start a workflow.')
      for (const start of starts) {
        if (!words.starts.includes(start)) no(['starts'], `GitHub knows no start called ${start}.${near(start, words.starts)}`)
        else if (NEVER_START.includes(start)) no(['starts'], `${start} may never start a workflow, because strangers could use it.`)
      }
    }
  }

  const security = read('security.yaml'), configurations: Fields[] = Array.isArray(security.value?.configurations) ? security.value.configurations : []
  const known = Object.fromEntries(Object.entries(words.settings.configuration!).filter(([name, word]) => word.type === 'string' && !NOT_FOR_US.includes(name)))
  if (!configurations.length) security.no(['configurations'], 'security.yaml names no configuration.')
  for (const one of configurations) {
    check(one, known, ['configurations'], (keys, said) => security.no([keys.at(-1)!], said))
    for (const field of Object.keys(known)) if (!(field in one)) security.no(['configurations'], `${field} is missing in ${one.name}. GitHub would switch it off, so write down what it should be.`)
  }
  const defaults: Settings['defaults'] = isList(security.value?.defaults) ? security.value.defaults as Settings['defaults'] : {}
  for (const [name, fields] of Object.entries(defaults)) {
    if (!configurations.some(one => one.name === name)) security.no(['defaults', name], `There is no configuration ${name}.`)
    check(fields, words.settings.default!, ['defaults', name], security.no)
  }

  const repository = read('repository.yaml')
  check(repository.value, words.settings.repository!, [], repository.no)

  const { rules, problems: more } = readRules(folder, [...repositories].map(one => one.name))
  problems.push(...more)
  for (const [name, rule] of rules.files) for (const { type, parameters } of rule.rules) {
    const file = `settings/rules/${name}.json`, no = (said: string): void => void problems.push({ file, line: 1, stops: true, text: said })
    if (!words.rules[type]) no(`GitHub knows no rule ${type}.${near(type, Object.keys(words.rules))}`)
    else for (const field of Object.keys(parameters ?? {})) if (!words.rules[type]![field]) no(`GitHub knows no ${field} in the rule ${type}.${near(field, Object.keys(words.rules[type]!))}`)
  }

  const apps = items('apps.yaml', ['name', 'id', 'client', 'does', 'may', 'sits', 'key', 'trusts'], ['name', 'id', 'may', 'sits']).map(({ it }) => it as AppLine)
  const buttons = items('buttons.yaml', ['what', 'want', 'seenBy', 'field', 'look', 'where'], ['what', 'want', 'seenBy']), found = new Set<string>(), before = problems.length
  for (const { it: { seenBy, field, look }, no } of buttons) {
    if (seenBy !== BY_PROGRAM && seenBy !== BY_HAND) no(`seenBy is "${BY_PROGRAM}" or "${BY_HAND}".`)
    const read = [...Object.keys(isList(field) ? field : {}).map(word => ['field', word] as const), ...(look === undefined ? [] : [['look', String(look)] as const])]
    if (seenBy === BY_PROGRAM && !read.length) no(`The check needs something to look at here: field with GitHub's own word, or look with one of ${LOOKED_AT.look.join(', ')}.`)
    for (const [kind, word] of read) LOOKED_AT[kind].includes(word) ? found.add(word) : no(`The check does not know how to look at ${word}.${near(word, LOOKED_AT[kind])}`)
  }
  if (buttons.length && problems.length === before) for (const word of [...LOOKED_AT.field, ...LOOKED_AT.look]) if (!found.has(word)) problems.push({ file: 'settings/buttons.yaml', line: 1, stops: true, text: `The line for ${word} is missing. Without it nobody looks at it any more.` })
  return { problems, settings: { parts, configurations, defaults, starts, rules, apps, buttons: buttons.map(({ it }) => it as Button) } }
}

const NAMES: Record<string, string> = { boolean: 'true or false', array: 'a list', integer: 'a number', string: 'a word' }
const fits = (type: string, value: unknown): boolean =>
  type === 'array' ? Array.isArray(value) : type === 'integer' ? Number.isInteger(value) : type === 'object' ? isList(value) : typeof value === type

/** "Did you mean …?" for a word with a few wrong letters. */
function near(word: string, known: string[]): string {
  const [best] = known.map(one => [distance(word, one), one] as const).sort((a, b) => a[0] - b[0])
  return best && best[0] <= Math.max(2, word.length / 3) ? ` Did you mean ${best[1]}?` : ''
}

/** How many letters have to change to get from one word to the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, n) => n)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)))
    row = next
  }
  return row.at(-1)!
}
