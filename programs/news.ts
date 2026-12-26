// What a run found and strangers may not read. It leaves the run locked, and only Pave can open it.
import { createCipheriv, createHash, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, randomBytes, type KeyObject } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const KEY = 'settings/pave.pub'     // Pave's public key for news and copies, X25519

/** Locks a text so that only the holder of the private key can read it: X25519 with a fresh key, HKDF-SHA-256, AES-256-GCM. The bound text says what it is. */
export function lock(text: string, forWhom: KeyObject, bound: string): string {
  const fresh = generateKeyPairSync('x25519'), iv = randomBytes(12)
  const freshRaw = fresh.publicKey.export({ format: 'der', type: 'spki' }).subarray(-32)
  const shared = diffieHellman({ privateKey: fresh.privateKey, publicKey: forWhom })
  const key = Buffer.from(hkdfSync('sha256', shared, freshRaw, bound, 32))
  const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(bound))
  return Buffer.concat([freshRaw, iv, cipher.update(text, 'utf8'), cipher.final(), cipher.getAuthTag()]).toString('base64url')
}

export const paveKey = (folder: string): KeyObject | undefined => existsSync(join(folder, KEY)) ? createPublicKey(readFileSync(join(folder, KEY))) : undefined

export function writeNews(folder: string, file: string, from: string, details: string[]): void {
  if (!details.length) return
  const key = paveKey(folder)
  if (!key) return console.log(`There is something that only we may read, and no key of Pave in ${KEY} to lock it with. So it stays here: run the program by hand to read it.`)
  const news = JSON.stringify({ from, at: new Date().toISOString(), details })
  writeFileSync(file, JSON.stringify({ apiVersion: 'pavedroads.dev/v1', kind: 'Request', ask: 'news', sealed: lock(news, key, 'company-org/news') }))
}

export const checksum = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')
