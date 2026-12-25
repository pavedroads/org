// The check of a pull request: are the lists and the settings right? It asks nobody and changes nothing.
//
//   node programs/check.ts                  looks at the files of this folder
//   node programs/check.ts --before FOLDER  also compares with how they were, so that no line and no old name gets lost
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { comparedWithBefore, readOrg, type Problem } from './files.ts'
import { readAll } from './people.ts'
import { readSettings } from './settings-files.ts'

/** Pages of the handbook, for whoever does not know what to do. Nobody owns pavedroads.dev yet, so this is the address that opens: the same as in settings/organization.yaml. */
const handbook = 'https://pavedroads.github.io/handbook'
const PAGES: Record<string, string> = { 'repositories.yaml': 'name-is-taken', default: 'not-a-word' }

export function check(folder: string, before?: string, today = new Date().toISOString().slice(0, 10)): Problem[] {
  const { org, problems } = readAll(folder, today)
  for (const problem of readSettings(folder, org.repositories.values()).problems) if (!problems.some(one => one.file === problem.file && one.text === problem.text)) problems.push(problem)
  if (before && existsSync(join(before, 'accounts.yaml'))) problems.push(...comparedWithBefore(readOrg(before, today).org, org, readFileSync(join(folder, 'repositories.yaml'), 'utf8')))
  return problems
}

export const pageOf = (problem: Problem): string => `${handbook}/no/${problem.text.includes('A name') || problem.text.includes('given once') ? PAGES['repositories.yaml'] : PAGES.default}/`

if (import.meta.main) {
  const { values } = parseArgs({ options: { before: { type: 'string' }, folder: { type: 'string', default: '.' } } })
  const problems = check(values.folder, values.before)
  for (const problem of problems) {
    console.log(`${problem.file}, line ${problem.line}: ${problem.text}${problem.stops ? ` (${pageOf(problem)})` : ''}`)
    if (process.env.GITHUB_ACTIONS) console.log(`::${problem.stops ? 'error' : 'warning'} file=${problem.file},line=${problem.line}::${problem.text.replaceAll('%', '%25').replaceAll('\n', '%0A')}`)
  }
  const stops = problems.filter(problem => problem.stops).length
  console.log(stops ? `${stops} ${stops === 1 ? 'mistake' : 'mistakes'}. Mend it and push again.` : 'All lists and settings are right.')
  process.exitCode = stops ? 1 : 0
}
