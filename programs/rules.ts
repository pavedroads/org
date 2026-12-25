// Which rule goes on which repository. The rules themselves are the files in settings/rules, in the form in which GitHub takes them.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isList, lineOf, namesIn, readYaml, textOf, type Problem, type Repository } from './files.ts'

export type Rule = {
  name: string
  target: string
  enforcement: string
  bypass_actors: { actor_type: string, actor_id: number, bypass_mode: string }[]
  conditions: { ref_name: { include: string[], exclude: string[] } }
  rules: { type: string, parameters?: Record<string, any> }[]
}
type Places = 'everywhere' | 'nowhere' | string[] | { everywhereBut: string[] }
export type Rules = { files: Map<string, Rule>, where: Map<string, Places> }

const FOLDER = 'settings/rules'
const WHERE = `${FOLDER}/where.yaml`
/** Lines of where.yaml without a file of their own: the check inside `main`, and the list in actions.yaml of what may start a workflow. */
const OTHERS = ['approval', 'starts']

export function readRules(folder: string, repositories: Iterable<Repository>): { rules: Rules, problems: Problem[] } {
  // One with a mistake in its line stands there too, and readOrg has said what is wrong with it.
  const ours = [...repositories], names = namesIn(textOf(folder, 'repositories.yaml')), known = new Set([...ours.map(one => one.name), ...names ?? []]), problems: Problem[] = []
  const files = new Map<string, Rule>()
  for (const file of readdirSync(join(folder, FOLDER)).filter(name => name.endsWith('.json')).sort()) {
    const name = file.replace(/\.json$/, ''), rule = JSON.parse(readFileSync(join(folder, FOLDER, file), 'utf8')) as Rule
    if (rule.name !== name) problems.push({ file: `${FOLDER}/${file}`, line: 1, stops: true, text: `The file is called ${name}, and the rule in it ${rule.name}.` })
    files.set(name, rule)
  }
  const text = readFileSync(join(folder, WHERE), 'utf8'), { value, problem } = readYaml(WHERE, text)
  if (problem) problems.push(problem)
  const where: Rules['where'] = new Map()
  for (const [name, places] of Object.entries(isList(value) ? value : {})) {
    const no = (said: string) => void problems.push({ file: WHERE, line: lineOf(text, name), text: said, stops: true })
    const list = isList(places) && Object.keys(places).join() === 'everywhereBut' ? places.everywhereBut : places
    const older = Array.isArray(list) ? ours.filter(one => one.was && list.includes(one.was)) : []
    if (!files.has(name) && !OTHERS.includes(name)) no(`There is no rule ${name}.`)
    else if (older.length) for (const one of older) no(`${one.was} is called ${one.name} from now on, so write the new name into the line ${name} too.`)
    else if (places === 'everywhere' || places === 'nowhere') where.set(name, places)
    else if (Array.isArray(list) && (!names || list.every(one => known.has(one)))) where.set(name, places as Places)
    else no(`${name}: write everywhere, nowhere, a list, or {everywhereBut: [a list]}. The names have to stand in repositories.yaml.`)
  }
  for (const name of [...files.keys(), ...OTHERS]) if (!where.has(name) && !problems.length) problems.push({ file: WHERE, line: 1, stops: true, text: `The line for ${name} is missing.` })
  return { rules: { files, where }, problems }
}

/** Does this line of where.yaml reach the repository? A list from before its new name still says the old one. While a line has a mistake, nobody is free of its rule: else a new app would go without it. */
export function stands({ where }: Rules, name: string, repository: Repository): boolean {
  const places = where.get(name), isIn = (list: string[]) => list.some(one => one === repository.name || one === repository.was)
  if (Array.isArray(places)) return isIn(places)
  return typeof places === 'object' ? !isIn(places.everywhereBut) : places !== 'nowhere'
}

/** Our list of what may start a workflow, in the form in which GitHub takes it. */
export const STARTS = 'starts'
export const startsPolicy = (events: string[]) => ({ name: STARTS, enforcement: 'active', conditions: { workflow_path: { include: ['~ALL'], exclude: [] } }, rules: [{ type: 'restrict_action_events', parameters: { allowed_events: events } }] })

/** The rules of one repository. GitHub takes none for a private one on the Free plan. */
export function rulesFor(repository: Repository, rules: Rules): Rule[] {
  if (repository.private || repository.retired) return []
  const wiki = repository.name.startsWith('team-')
  return [...rules.files]
    .filter(([name]) => stands(rules, name, repository) && name !== (wiki ? 'main' : 'wiki'))
    .map(([, rule]) => stands(rules, 'approval', repository) ? rule : withoutApproval(rule))
}

/** Until the approval machine answers, `main` asks for a pull request only. Otherwise nobody could merge anything. */
function withoutApproval(rule: Rule): Rule {
  const rules = rule.rules.flatMap(one => {
    if (one.type !== 'required_status_checks') return [one]
    const checks = (one.parameters!.required_status_checks as { context: string }[]).filter(check => check.context !== 'approval')
    return checks.length ? [{ ...one, parameters: { ...one.parameters, required_status_checks: checks } }] : []
  })
  return { ...rule, rules }
}
