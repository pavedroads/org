import assert from 'node:assert/strict'
import { createDecipheriv, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, type KeyObject } from 'node:crypto'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { isFirstToday } from '../programs/copy.ts'
import { lock, writeNews } from '../programs/news.ts'
import { folderWith, run, settled } from './company.ts'

/** What Pave does with its private key. */
function open(locked: string, key: KeyObject, bound: string): string {
  const bytes = Buffer.from(locked, 'base64url'), fresh = bytes.subarray(0, 32)
  const publicKey = createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b656e032100', 'hex'), fresh]), format: 'der', type: 'spki' })
  const secret = Buffer.from(hkdfSync('sha256', diffieHellman({ privateKey: key, publicKey }), fresh, bound, 32))
  const decipher = createDecipheriv('aes-256-gcm', secret, bytes.subarray(32, 44)).setAAD(Buffer.from(bound)).setAuthTag(bytes.subarray(-16))
  return decipher.update(bytes.subarray(44, -16), undefined, 'utf8') + decipher.final('utf8')
}
const pave = generateKeyPairSync('x25519')
const withKey = () => { const folder = folderWith(); writeFileSync(join(folder, 'settings/pave.pub'), pave.publicKey.export({ format: 'pem', type: 'spki' })); return folder }

test('An owner deletes a board: last night\'s copy has every column and every card, and only Pave can open it', async () => {
  const { hub, before } = await settled(), board = hub.boards.find(one => one.title === 'Checkout')!, folder = withKey(), file = join(folder, 'boards.locked')
  board.columns.push('Waits for the bank')
  board.cards.push('I_1', 'I_2', 'I_3')
  hub.board('Board of a member')
  const after = await run(hub, folder, { before: { ...before.seen, at: '2026-12-24T23:50:00.000Z' }, copy: file })
  assert.ok(after.said.includes('Copied 6 boards with 3 cards, and locked the copy for Pave.'), after.said.join('\n'))
  const locked = readFileSync(file, 'utf8')
  assert.ok(!locked.includes('Checkout') && !Buffer.from(locked, 'base64url').includes('Checkout'))
  const { boards } = JSON.parse(open(locked, pave.privateKey, 'company-org/copy')), copy = boards.find((one: { title: string }) => one.title === 'Checkout')
  assert.deepEqual(copy.fields.find((one: { name: string }) => one.name === 'Status').options.map((one: { name: string }) => one.name), board.columns)
  assert.deepEqual(copy.cards.map((one: { id: string }) => one.id), ['I_1', 'I_2', 'I_3'])
  assert.deepEqual(copy.cards[1].values, { Status: 'Ready', Size: 3 })
  assert.ok(!boards.some((one: { title: string }) => one.title === 'Board of a member'), 'a board of a member is theirs')
  assert.throws(() => open(locked, generateKeyPairSync('x25519').privateKey, 'company-org/copy'))
  assert.throws(() => open(locked, pave.privateKey, 'company-org/news'), 'a copy never passes for news')
})

test('only the first run after midnight makes a copy, and none leaves without a lock', async () => {
  assert.deepEqual(['2026-12-24T23:59:59.000Z', '2026-12-25T00:23:00.000Z', undefined].map(at => isFirstToday(at, new Date('2026-12-25T01:23:00.000Z'))), [true, false, true])
  const { hub } = await settled(), folder = folderWith(), file = join(folder, 'boards.locked')
  rmSync(join(folder, 'settings/pave.pub'))
  const { said } = await run(hub, folder, { copy: file })
  assert.ok(said.some(line => line.startsWith('No copy of the boards tonight: there is no key of Pave')))
  assert.ok(!existsSync(file))
})

test('news leaves a run locked, or not at all', () => {
  const folder = withKey(), file = join(folder, 'pave-request.json')
  writeNews(folder, file, 'people.yml', [])
  assert.ok(!existsSync(file), 'nothing to tell, no file')
  writeNews(folder, file, 'people.yml', ['somebody-else was in checkout without a line.'])
  const { sealed, ...open_ } = JSON.parse(readFileSync(file, 'utf8'))
  assert.deepEqual(open_, { apiVersion: 'pavedroads.dev/v1', kind: 'Request', ask: 'news' })
  assert.deepEqual(JSON.parse(open(sealed, pave.privateKey, 'company-org/news')).details, ['somebody-else was in checkout without a line.'])
  assert.notEqual(lock('x', pave.publicKey, 'company-org/news'), lock('x', pave.publicKey, 'company-org/news'))
})
