import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { readYaml } from '../programs/files.ts'

const PROGRAMS = join(import.meta.dirname, '../programs')

test('a reader with one changed letter never starts', () => {
  const folder = mkdtempSync(join(tmpdir(), 'org-yaml-')), start = () => spawnSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(join(folder, 'files.ts'))})`], { encoding: 'utf8' })
  cpSync(PROGRAMS, folder, { recursive: true })
  assert.equal(start().status, 0)
  writeFileSync(join(folder, 'yaml/js-yaml.mjs'), readFileSync(join(folder, 'yaml/js-yaml.mjs'), 'utf8').replace('e', 'E'))
  assert.match(start().stderr, /is not the file we looked at/)
})

test('a program fetches nothing from elsewhere: it imports only Node and files of its own', () => {
  const files = readdirSync(PROGRAMS, { recursive: true }).map(String).filter(name => /\.(ts|mjs)$/.test(name))
  for (const file of files) for (const [, from] of readFileSync(join(PROGRAMS, file), 'utf8').matchAll(/^(?:import|export)\b[^'"\n]*?\bfrom ['"]([^'"]+)['"]/gm)) assert.match(from!, /^(node:|\.\.?\/)/, `${file} takes ${from}`)
})

test('dates and no stay words, and a key that stands twice has its line', () => {
  assert.deepEqual(readYaml('a.yaml', 'day: 2026-12-25\nanswer: no\n').value, { day: '2026-12-25', answer: 'no' })
  const { problem } = readYaml('a.yaml', 'a: 1\nb: 2\na: 3\n')
  assert.equal(problem!.line, 3)
  assert.deepEqual(readYaml('a.yaml', '# only a comment\n').value, {})
  assert.equal(readYaml('a.yaml', 'a: [1\n').problem!.stops, true)
})
