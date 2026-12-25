import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'

const ROOT = join(import.meta.dirname, '..')

test('no page leads into nothing', () => {
  for (const page of ['README.md', ...readdirSync(join(ROOT, 'docs')).map(name => `docs/${name}`)]) {
    for (const [, to] of readFileSync(join(ROOT, page), 'utf8').matchAll(/\]\((?!https?:)([^)#]+)/g)) assert.ok(existsSync(join(ROOT, dirname(page), to!)), `${page} leads to ${to}`)
  }
})

test('every page stands in the list', () => {
  const list = readFileSync(join(ROOT, 'docs/README.md'), 'utf8')
  for (const page of readdirSync(join(ROOT, 'docs')).filter(name => name !== 'README.md')) assert.ok(list.includes(`(${page})`), page)
})
