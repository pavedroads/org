// Which rule goes on which repository. The rules themselves are the files in settings/rules, in the form in which GitHub takes them.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isList, lineOf, readYaml, type Problem, type Repository } from './files.ts'

export type Rule = {
  name: string
  target: string
  enforcement: string
  bypass_actors: { actor_type: string, actor_id: number, bypass_mode: string }[]
  conditions: { ref_name: { include: string[], exclude: string[] } }
  rules: { type: string, parameters?: Record<string, any> }[]
}
export type Rules = { files: Map<string, Rule>, where: Map<string, 'everywhere' | 'nowhere' | string[]> }

const FOLDER = 'settings/rules'
const WHERE = `${FOLDER}/where.yaml`
/** Lines of where.yaml without a file of their own: the check inside `main`, and the list in actions.yaml of what may start a workflow. */
const OTHERS = ['approval', 'starts']

export function readRules(folder: string, repositories: Iterable<string>): { rules: Rules, problems: Problem[] } {
  const known = new Set(repositories), problems: Problem[] = []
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
    if (!files.has(name) && !OTHERS.includes(name)) no(`There is no rule ${name}.`)
    else if (places === 'everywhere' || places === 'nowhere') where.set(name, places)
    else if (Array.isArray(places) && places.every(one => known.has(one))) where.set(name, places)
    else no(`${name}: write everywhere, nowhere, or a list of repositories that stand in repositories.yaml.`)
  }
  for (const name of [...files.keys(), ...OTHERS]) if (!where.has(name) && !problems.length) problems.push({ file: WHERE, line: 1, stops: true, text: `The line for ${name} is missing.` })
  return { rules: { files, where }, problems }
}

/** The rules of one repository. GitHub takes none for a private one on the Free plan. */
export function rulesFor(repository: Repository, { files, where }: Rules): Rule[] {
  if (repository.private || repository.retired) return []
  const wiki = repository.name.startsWith('team-')
  const stands = (name: string) => { const places = where.get(name); return places === 'everywhere' || (Array.isArray(places) && places.includes(repository.name)) }
  return [...files]
    .filter(([name]) => stands(name) && name !== (wiki ? 'main' : 'wiki'))
    .map(([, rule]) => stands('approval') ? rule : withoutApproval(rule))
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
