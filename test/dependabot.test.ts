import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { load } from '../programs/yaml/reader.ts'

type Block = { 'package-ecosystem': string, cooldown: { 'default-days': number, exclude?: string[] } }
const blocks = (file: string) => (load(readFileSync(join(import.meta.dirname, '..', file), 'utf8')) as { updates: Block[] }).updates

test('Two days old: a package of somebody else waits seven days, our own does not', () => {
  for (const { 'package-ecosystem': what, cooldown } of blocks('settings/dependabot.yml')) {
    assert.equal(cooldown['default-days'], what === 'docker' ? 0 : 7, what)
    if (what === 'github-actions') assert.deepEqual(cooldown.exclude, ['pavedroads/*'])
  }
})

test('A change for all: our own copy is what company-org says', () => {
  const all = blocks('settings/dependabot.yml')
  for (const block of blocks('.github/dependabot.yml')) assert.deepEqual(block, all.find(one => one['package-ecosystem'] === block['package-ecosystem']))
})
