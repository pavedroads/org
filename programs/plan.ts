// What a pull request would change on GitHub, as a text for the page of the pull request. It asks nobody: it compares with what the last run saw.
//
//   node programs/plan.ts SEEN PLAN
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { people, type Options } from './people.ts'
import type { Seen } from './seen.ts'

export async function plan(folder: string, seen: Seen | undefined, how: Pick<Options, 'onlyAdd' | 'keepMembers'> = {}): Promise<string> {
  const title = '**What a merge would change on GitHub**\n\n'
  if (!seen) return `${title}Nobody can say yet: no run has looked at GitHub.\n`
  const lines: string[] = []
  try { await people({ folder, seen, before: seen, ...how, tell: line => lines.push(line) }) } catch (error) { lines.push(error instanceof Error ? error.message : String(error)) }
  // Four strokes, so that no text from a file gets out of its box and calls somebody by name.
  return `${title}\`\`\`\`text\n${lines.join('\n').replaceAll('````', "''''")}\n\`\`\`\`\nCompared with what \`people.yml\` saw on ${seen.at.slice(0, 16).replace('T', ' at ')} (UTC). GitHub's settings are not part of this list: \`settings.yml\` compares them after the merge.\n`
}

if (import.meta.main) {
  const [from, to] = process.argv.slice(2) as [string, string]
// The same way as in the workflow, which starts this line of package.json.
  const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: { people: string } }
  const how = { onlyAdd: scripts.people.includes('--only-add'), keepMembers: scripts.people.includes('--keep-members') }
  writeFileSync(to, await plan('.', existsSync(from) ? JSON.parse(readFileSync(from, 'utf8')) as Seen : undefined, how))
}
