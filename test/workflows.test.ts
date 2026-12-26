import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { test } from 'node:test'
import { load } from '../programs/yaml/reader.ts'
import { newFolder } from './company.ts'

const FOLDER = join(import.meta.dirname, '../.github/workflows')
const text = (name: string) => readFileSync(join(FOLDER, name), 'utf8')
type Workflow = { on: Record<string, any>, permissions: object, jobs: Record<string, { permissions: Record<string, string>, 'timeout-minutes'?: number, uses?: string }> }
const read = (name: string) => load(text(name)) as Workflow

test('A branch tries: only main, and only the three starts that GitHub trusts, get the rights of an App', () => {
  for (const name of ['people.yml', 'settings.yml']) {
    const { on } = read(name)
    assert.deepEqual(Object.keys(on).sort(), ['push', 'repository_dispatch', 'schedule'], `${name}: no button of GitHub's own`)
    assert.deepEqual(on.push, { branches: ['main'] })
    assert.match(text(name), /ref: main/, 'always the newest commit on main')
    assert.match(text(name), /concurrency: \{group: \w+, cancel-in-progress: false\}/, 'one run at a time')
    assert.doesNotMatch(text(name), /private-key|npm ci|npm install/, 'no key, and nothing is fetched while it holds a right')
  }
})

test('every workflow starts without a right, names a version for every action, and never runs what somebody typed', () => {
  for (const name of readdirSync(FOLDER)) {
    const { permissions, jobs, on } = read(name)
    assert.deepEqual(permissions, {}, name)
    for (const start of ['pull_request_target', 'workflow_run', 'issue_comment', 'issues']) assert.ok(!(start in on), `${name}: ${start}`)
    for (const [job, { 'timeout-minutes': minutes, permissions: its }] of Object.entries(jobs)) assert.ok(its && (minutes || jobs[job]!.uses), `${name}, ${job}`)
    // Our own shared check goes by its version: nobody can move a tag of ours, and the approval machine compares it.
    for (const [line] of text(name).matchAll(/uses: .*/g)) if (!/^uses: pavedroads\/platform-workflows\/\.github\/workflows\/repository\.yml@v\d+\.\d+\.\d+$/.test(line)) assert.match(line, /^uses: [\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/, name)
    for (const [line] of text(name).matchAll(/run: .*/g)) assert.doesNotMatch(line, /\$\{\{/, `${name}: a value belongs into env`)
  }
})

test('our check calls the shared one for every pull request, or the approval machine lets nothing in, not even the line of a new app', () => {
  const { on, jobs } = read('ci.yml')
  assert.ok('pull_request' in on)
  assert.ok(Object.values(jobs).some(({ uses }) => /^pavedroads\/platform-workflows\/\.github\/workflows\/repository\.yml@v\d+\.\d+\.\d+$/.test(uses ?? '')))
})

test('people.yml knows what the last run saw, leaves whoever has no line to an owner, and keeps what it saw', () => {
  const run = text('people.yml').split('\n').find(line => line.includes('people -- '))!
  assert.match(run, /npm run --silent people -- --write --before last\/seen\.json --keep seen\.json --news pave-request\.json --copy boards\.locked$/)
  assert.match(text('people.yml'), /run: sh programs\/last-seen\.sh last\n/)
  const { scripts } = JSON.parse(readFileSync(join(import.meta.dirname, '../package.json'), 'utf8')) as { scripts: Record<string, string> }
  assert.equal(scripts.people, 'node programs/people.ts --keep-members')
})

test('the check of a pull request compares with how it was before', () => {
  assert.match(text('ci.yml'), /ref: '\$\{\{ github\.event\.pull_request\.base\.sha \}\}', path: before,/)
  assert.match(text('ci.yml'), /run: node programs\/check\.ts --before before\n/)
})

/** programs/last-seen.sh with a pretend GitHub: what each question gets for an answer. Our own filters run with the real jq. */
function lastSeen(answers: Record<string, unknown>) {
  const bin = newFolder(), folder = join(newFolder(), 'last')
  writeFileSync(join(bin, 'answers.json'), JSON.stringify(answers))
  writeFileSync(join(bin, 'gh'), `#!/usr/bin/env node
const { readFileSync, writeFileSync } = require('node:fs'), { spawnSync } = require('node:child_process'), { join } = require('node:path')
const [what, second, third, ...rest] = process.argv.slice(2), answers = JSON.parse(readFileSync(join(__dirname, 'answers.json'), 'utf8'))
if (what === 'run') { writeFileSync(join(rest.at(-1), 'seen.json'), JSON.stringify({ run: third })); process.exit(0) }
const answer = Object.entries(answers).find(([part]) => second.includes(part))?.[1]
if (answer === undefined) { console.error('gh: HTTP 502'); process.exit(1) }
process.stdout.write(spawnSync('jq', ['-r', rest[0]], { input: JSON.stringify(answer), encoding: 'utf8' }).stdout)
`)
  chmodSync(join(bin, 'gh'), 0o755)
  const { status, stdout } = spawnSync('sh', [join(import.meta.dirname, '../programs/last-seen.sh'), folder], { encoding: 'utf8', env: { ...process.env, PATH: bin + delimiter + process.env.PATH, GITHUB_REPOSITORY: 'pavedroads/company-org' } })
  const seen = join(folder, 'seen.json')
  return { status, stdout, seen: existsSync(seen) ? JSON.parse(readFileSync(seen, 'utf8')) as { run: string } : undefined, lost: existsSync(join(folder, 'lost')) }
}
const kept = (id: number, at: string, more: { branch?: string, from?: number, expired?: boolean } = {}) => ({ created_at: at, expired: more.expired ?? false, workflow_run: { id, head_branch: more.branch ?? 'main', repository_id: 1, head_repository_id: more.from ?? 1 } })
const PEOPLE = { path: '.github/workflows/people.yml' }

test('the last look is the newest one that people.yml kept on main, and nobody else\'s file of that name', () => {
  const artifacts = [kept(1, '2026-12-25T01:00:00Z'), kept(2, '2026-12-25T02:00:00Z'), kept(3, '2026-12-25T03:00:00Z'), kept(4, '2026-12-25T04:00:00Z', { branch: 'a-branch' }), kept(5, '2026-12-25T05:00:00Z', { from: 9 }), kept(6, '2026-12-25T06:00:00Z', { expired: true })]
  const { status, seen, lost } = lastSeen({ '/artifacts': { artifacts }, '/runs/3': { path: '.github/workflows/ci.yml' }, '/runs/2': PEOPLE, '/runs/1': PEOPLE })
  assert.deepEqual([status, seen, lost], [0, { run: '2' }, false])
})

test('no answer of GitHub is not "there was no run", and a look that is gone is told', () => {
  assert.notEqual(lastSeen({}).status, 0)
  assert.notEqual(lastSeen({ '/artifacts': { artifacts: [kept(1, '2026-12-25T01:00:00Z')] } }).status, 0, 'also when the second question gets no answer')
  assert.notEqual(lastSeen({ '/artifacts': { artifacts: [] } }).status, 0)
  const nothing = { '/artifacts': { artifacts: [] } }
  assert.deepEqual(lastSeen({ ...nothing, '/workflows/people.yml/runs': { total_count: 0 } }), { status: 0, stdout: 'No run has looked at GitHub yet.\n', seen: undefined, lost: false })
  const { status, lost, stdout } = lastSeen({ ...nothing, '/workflows/people.yml/runs': { total_count: 12 } })
  assert.deepEqual([status, lost], [0, true])
  assert.match(stdout, /There were 12 runs, and nothing is left/)
})
