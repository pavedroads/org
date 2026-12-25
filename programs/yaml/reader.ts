// The YAML reader, but only when it is the file that we looked at. With one changed letter no program here starts.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const FILE = new URL('./js-yaml.mjs', import.meta.url)
const KNOWN = '86b101995518bfe2ce915146cffddd3696a44d1066088180d808edf721ce4053'     // js-yaml 5.6.0

if (createHash('sha256').update(readFileSync(FILE)).digest('hex') !== KNOWN) {
  throw new Error('programs/yaml/js-yaml.mjs is not the file we looked at, so nothing starts. Its README says how to take a newer one.')
}
export const { CORE_SCHEMA, load, YAMLException } = await import('./js-yaml.mjs')
