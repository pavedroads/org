import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { FILES, folderWith, github, run, settled } from './company.ts'
import type { StandIn } from './github.ts'

const boardOf = (hub: StandIn, title: string) => hub.boards.find(board => board.title === title)!
const LATER = '2099-01-01T00:00:00.000Z'
/** An issue between two runs: after the look of the last one, and before the next one begins. */
async function justNow(hub: StandIn, repo: string, login: string) {
  const issue = hub.issue(repo, login, { created_at: new Date(Date.now() + 1).toISOString() })
  await new Promise(done => setTimeout(done, 5))
  return issue
}

test('Sofia makes a team', async () => {
  const { hub, before } = await settled({ 'teams/merchants.yaml': null, 'repositories.yaml': FILES['repositories.yaml']!.replace('product-web-merchant-app: merchants\n', '').replace('team-merchants: merchants\n', '') })
  hub.repos.delete('product-web-merchant-app')
  hub.repo('product-web-merchant-app', { commits: ['Initial commit', 'First files'] })
  const after = await run(hub, folderWith(), { before: before.seen })
  assert.ok(after.good, after.said.join('\n'))
  const board = boardOf(hub, 'Merchants')
  assert.deepEqual(board.columns, ['Inbox', 'Ready', 'In progress', 'In review', 'Done'])
  assert.deepEqual(Object.fromEntries(board.shared), { merchants: 'WRITER' }, 'its people can write, and no other team')
  assert.deepEqual([board.shortDescription, board.creator], ['Looks after the businesses we serve', 'pavedroads-org-admin'])
  assert.equal(hub.teams.get('merchants')!.description, `Looks after the businesses we serve. Board ${board.number}.`)
})

test('Two boards called Checkout', async () => {
  const { hub, before } = await settled()
  const right = boardOf(hub, 'Checkout'), hers = hub.board('Checkout', { creator: 'chloe-dubois' })
  const after = await run(hub, folderWith(), { before: before.seen })
  assert.ok(after.good, 'every member can make a board, so this is no trouble')
  assert.deepEqual([...right.shared.keys()], ['checkout', 'checkout-product'])
  assert.deepEqual([hers.shared.size, hers.public, hers.closed], [0, false, false])
  assert.ok(after.notes.some(note => note.to === 'platform' && note.hidden?.includes(`${hers.number} Checkout`)))
})

test('Closed by mistake', async () => {
  const { hub, before } = await settled()
  const board = boardOf(hub, 'Checkout')
  Object.assign(board, { closed: true, title: 'Ours', cards: ['I_1', 'I_2'] })
  board.shared.delete('checkout')
  await run(hub, folderWith(), { before: before.seen })
  assert.deepEqual([board.closed, board.title, board.shared.get('checkout')], [false, 'Checkout', 'WRITER'])
  assert.deepEqual(board.cards, ['I_1', 'I_2'])
})

test('only an owner can open a board to everybody: Security is told, and no team waits', async () => {
  const { hub, before } = await settled()
  const told = await run(hub, folderWith(), { before: before.seen })
  assert.ok(told.good)
  assert.equal(told.notes.filter(note => note.to === 'security' && note.say.startsWith('Not open to everybody, as settings/board.yaml says: board 2 of checkout, ')).length, 1)
  for (const board of hub.boards) board.public = true
  const quiet = await run(hub, folderWith(), { before: before.seen })
  assert.ok(!quiet.notes.some(note => note.say.startsWith('Not open')))
})

test('A new column', async () => {
  const { hub, before } = await settled()
  boardOf(hub, 'Checkout').columns.push('Waits for the bank')
  await run(hub, folderWith(), { before: before.seen })
  assert.equal(boardOf(hub, 'Checkout').columns.at(-1), 'Waits for the bank')
  assert.deepEqual(hub.done, [])
})

test('Ines asks Checkout', async () => {
  const { hub, before } = await settled()
  const asked = hub.issue('team-checkout', 'ines-carvalho', { title: 'Can a café pay back in cash?', created_at: LATER })
  const after = await run(hub, folderWith(), { before: before.seen })
  assert.deepEqual(boardOf(hub, 'Checkout').cards, [asked.node_id])
  assert.ok(after.good, after.said.join('\n'))
  // The team takes the card away, and it stays away.
  boardOf(hub, 'Checkout').cards.length = 0
  await run(hub, folderWith(), { before: { ...after.seen, at: '2099-01-02T00:00:00.000Z' } })
  assert.deepEqual(boardOf(hub, 'Checkout').cards, [])
})

test('a card that the team took off stays away, also while something else fails', async () => {
  const { hub, before } = await settled(), files = { 'repositories.yaml': `${FILES['repositories.yaml']}product-api-new-app: checkout\n` }, cards = boardOf(hub, 'Checkout').cards
  const issue = await justNow(hub, 'team-checkout', 'ines-carvalho'), one = await run(hub, folderWith(files), { before: before.seen })
  assert.equal(one.failed.length, 1, 'the new app waits for its first files')
  assert.deepEqual(cards.splice(0), [issue.node_id])
  const two = await run(hub, folderWith(files), { before: one.seen })
  assert.ok((await run(hub, folderWith(files), { before: two.seen })).failed.length)
  assert.deepEqual(cards, [])
})

test('a card that did not go in is tried again', async () => {
  const { hub, before } = await settled(), issue = await justNow(hub, 'product-api-refunds', 'leila-haddad')
  const real = hub.fetch, broken: typeof hub.fetch = async (input, init) => String(init?.body).includes('AddCard') ? new Response('{"data": null, "errors": [{"message": "Something went wrong"}]}') : real(input, init)
  const one = await run(hub, folderWith(), { before: before.seen, fetch: broken })
  assert.equal(one.failed.length, 1)
  const two = await run(hub, folderWith(), { before: one.seen })
  assert.deepEqual(boardOf(hub, 'Checkout').cards, [issue.node_id])
  assert.ok(two.good, two.said.join('\n'))
})

test('Two that stay away', async () => {
  const { hub, before } = await settled()
  hub.person(99, 'a-stranger')
  hub.issue('product-api-refunds', 'a-stranger', { created_at: LATER })
  hub.issue('product-api-refunds', 'pavedroads-pave-approval[bot]', { created_at: LATER, labels: [{ name: 'alarm' }] })
  hub.issue('product-api-refunds', 'leila-haddad', { created_at: LATER, pull_request: {} })
  await run(hub, folderWith(), { before: before.seen })
  assert.deepEqual(boardOf(hub, 'Checkout').cards, [])
})

test('an issue of one of our Apps lands in Inbox', async () => {
  const { hub, before } = await settled()
  const issue = hub.issue('product-api-refunds', 'pavedroads-pave[bot]', { created_at: LATER })
  await run(hub, folderWith(), { before: before.seen })
  assert.deepEqual(boardOf(hub, 'Checkout').cards, [issue.node_id])
})

test('Merchants ends', async () => {
  const { hub, before } = await settled()
  const ended = { 'teams/merchants.yaml': null, 'repositories.yaml': FILES['repositories.yaml']!.replace('product-web-merchant-app: merchants', 'product-web-merchant-app: checkout').replace('team-merchants: merchants', 'team-merchants: {team: merchants, retired: 2026-12-25}') }
  const board = boardOf(hub, 'Merchants')
  board.cards.push('I_1')
  const after = await run(hub, folderWith(ended), { before: before.seen })
  assert.deepEqual([board.closed, board.cards], [true, ['I_1']])
  assert.equal(hub.repos.get('team-merchants')!.archived, true, 'its pages can be read, and nobody can change one')
  assert.ok(after.good, after.said.join('\n'))
  assert.equal(hub.teams.get('merchants')!.people.size, 0)
  hub.changes.length = 0
  await run(hub, folderWith(ended), { before: after.seen })
  assert.deepEqual(hub.done, [])
})

test('An owner deletes a board', async () => {
  const { hub, before } = await settled()
  hub.boards.splice(hub.boards.indexOf(boardOf(hub, 'Checkout')), 1)
  const after = await run(hub, folderWith(), { before: before.seen })
  assert.equal(after.good, false)
  assert.ok(after.notes.some(note => note.to === 'security' && /The board of checkout, number \d+, is gone/.test(note.say)))
  assert.ok(!hub.done.some(line => line.includes('CopyBoard')), 'an empty one in its place would hide the loss')
})

test('a run that breaks off after making a board does not make a second one', async () => {
  const hub = github()
  hub.trouble.push({ method: 'PATCH', path: /teams\/checkout$/, answer: { status: 422, body: { message: 'no' } } })
  const broken = await run(hub, folderWith())
  assert.equal(broken.good, false)
  assert.equal(hub.boards.filter(board => board.title === 'Checkout').length, 1)
  const next = await run(hub, folderWith(), { before: broken.seen })
  assert.ok(next.good, next.said.join('\n'))
  assert.equal(hub.boards.filter(board => board.title === 'Checkout').length, 1)
  assert.match(hub.teams.get('checkout')!.description, /Board \d+\.$/)
})

test('Checkout\'s first pages: the wiki is there, with its rules, and its people can write', async () => {
  const { hub } = await settled(), wiki = hub.repos.get('team-checkout')!
  assert.deepEqual(wiki.commits, ['Initial commit'], 'GitHub makes the front page, and Pave writes the others')
  assert.deepEqual(wiki.rulesets.map(rule => rule.name).sort(), ['tags', 'versions', 'wiki'])
  assert.match(wiki.description, /^Checkout: Takes payments\./)
})

test('the five pages that a new wiki begins with: every mark is one that Pave fills, and every link leads to one of them', () => {
  const folder = join(import.meta.dirname, '../wiki'), pages = readdirSync(folder).sort()
  assert.deepEqual(pages, ['README.md', 'ask-us.md', 'decisions.md', 'how-we-work.md', 'our-words.md'])
  for (const page of pages) {
    const text = readFileSync(join(folder, page), 'utf8')
    for (const [, mark] of text.matchAll(/\{\{(.*?)\}\}/g)) assert.ok(['name', 'Name', 'purpose', 'board', 'today'].includes(mark!), `${page}: ${mark}`)
    for (const [, to] of text.matchAll(/\]\((?!https:)([^)#]+)/g)) assert.ok(existsSync(join(folder, to!)), `${page} leads to ${to}`)
  }
  const front = readFileSync(join(folder, 'README.md'), 'utf8')
  assert.match(front, /<!-- pave:card:start -->[^]*<!-- pave:card:end -->/, 'the place for the card')
  for (const word of ['secret', 'customer', 'incident', 'open flaw']) assert.ok(front.includes(`no ${word}`) || front.includes(`No ${word}`), word)
})
