import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { load } from '../programs/yaml/reader.ts'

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
    for (const [line] of text(name).matchAll(/uses: .*/g)) if (!/^uses: pavedroads\/workflows\/\.github\/workflows\/repository\.yml@v\d+\.\d+\.\d+$/.test(line)) assert.match(line, /^uses: [\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/, name)
    for (const [line] of text(name).matchAll(/run: .*/g)) assert.doesNotMatch(line, /\$\{\{/, `${name}: a value belongs into env`)
  }
})

test('our check calls the shared one for every pull request, or the approval machine lets nothing in, not even the line of a new app', () => {
  const { on, jobs } = read('ci.yml')
  assert.ok('pull_request' in on)
  assert.ok(Object.values(jobs).some(({ uses }) => /^pavedroads\/workflows\/\.github\/workflows\/repository\.yml@v\d+\.\d+\.\d+$/.test(uses ?? '')))
})
