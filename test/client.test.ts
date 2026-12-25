import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { PEOPLE_MAY } from '../programs/change.ts'
import { GitHub, mutationsIn } from '../programs/github.ts'
import { github } from './company.ts'
import type { StandIn } from './github.ts'

const waits: number[] = []
const client = (hub: StandIn) => { waits.length = 0; return new GitHub({ token: 'x', may: PEOPLE_MAY, listed: ['product-api-refunds'], fetch: hub.fetch, wait: async seconds => void waits.push(seconds) }) }

test('a call that deletes a board, a repository or the organisation, or makes an owner, never leaves', async () => {
  const hub = github(), hub_ = client(hub), O = '/orgs/pavedroads'
  const refused: [string, string, unknown?][] = [
    ['DELETE', O], ['PATCH', O, { name: 'x' }], ['DELETE', '/repos/pavedroads/product-api-refunds'], ['DELETE', `${O}/teams/checkout`], ['POST', '/repos/pavedroads/product-api-refunds/transfer', { new_owner: 'x' }],
    ['PATCH', '/repos/pavedroads/not-on-our-list', { private: false }], ['PATCH', '/repos/somebody-else/product-api-refunds', {}], ['PATCH', '/repos/pavedroads/product-api-refunds/../product-api-payouts', {}], ['PATCH', '/repos/pavedroads/..', {}],
    ['PUT', `${O}/memberships/leila-haddad`, { role: 'admin' }], ['POST', `${O}/invitations`, { invitee_id: 1, role: 'admin' }], ['PUT', `${O}/teams/checkout/memberships/leila-haddad`, { role: 'maintainer' }],
    ['PUT', `${O}/teams/checkout/repos/pavedroads/product-api-refunds`, { permission: 'admin' }], ['DELETE', '/repos/pavedroads/product-api-refunds/rulesets/1']
  ]
  for (const [method, path, body] of refused) await assert.rejects(hub_.send(method, path, body), /may not do that|never makes an owner/, `${method} ${path}`)
  for (const query of ['mutation Go($b: ID!) { deleteProjectV2(input: {projectId: $b}) { clientMutationId } }', 'mutation { x: deleteProjectV2(input: {projectId: "1"}) { clientMutationId } }',
    'mutation Go { updateProjectV2(input: {projectId: "1"}) { projectV2 { id } } deleteProjectV2Item(input: {}) { deletedItemId } }', '# a comment\nmutation Go { deleteRepository(input: {}) { clientMutationId } }']) {
    await assert.rejects(hub_.graph(query), /may not do that/, query)
  }
  await assert.rejects(hub_.graph('mutation Share($board: ID!, $c: X) { updateProjectV2Collaborators(input: {projectId: $board, collaborators: $c}) { clientMutationId } }', { board: '1', c: [{ teamId: 'T', role: 'ADMIN' }] }), /never makes an owner/)
  assert.deepEqual(hub.changes, [])
})

test('the names of all changes in a text are found', () => {
  assert.deepEqual(mutationsIn('mutation A($a: ID!) { one(input: {a: $a, deep: {b: 1}}) { id } other: two { id } }'), ['one', 'two'])
  assert.deepEqual(mutationsIn('query A { organization(login: "x") { id } }'), [])
})

test('every page of an answer is read', async () => {
  const hub = github()
  hub.pageSize = 2
  assert.equal((await client(hub).all('/orgs/pavedroads/members')).length, hub.members.size)
})

test('one page that fails makes the whole answer fail', async () => {
  const hub = github()
  hub.pageSize = 2
  for (let n = 0; n < 4; n++) hub.trouble.push({ path: /page=3/, answer: 'cut off' })
  await assert.rejects(client(hub).all('/orgs/pavedroads/members'), /breaks off/)
  hub.trouble.push({ path: /page=2/, answer: { status: 403, body: { message: 'Resource not accessible by integration' } } })
  await assert.rejects(client(hub).all('/orgs/pavedroads/members'), /not accessible/)
})

test('something else than a list, and a list that is not there, are no empty list', async () => {
  const hub = github()
  hub.trouble.push({ path: /members/, answer: { status: 200, body: { message: 'Try again later' } } }, { path: /members/, answer: { status: 404 } })
  await assert.rejects(client(hub).all('/orgs/pavedroads/members'), /gave no list/)
  await assert.rejects(client(hub).all('/orgs/pavedroads/members'), /gave no list/)
})

test('a line that breaks off once is asked again, a change that may have happened is not', async () => {
  const hub = github()
  hub.trouble.push({ path: /members/, answer: 'no line' }, { path: /members/, answer: { status: 502 } })
  assert.equal((await client(hub).all('/orgs/pavedroads/members')).length, hub.members.size)
  assert.deepEqual(waits, [2, 4])
  hub.trouble.push({ method: 'POST', path: /repos$/, answer: 'no line' })
  await assert.rejects(client(hub).send('POST', '/orgs/pavedroads/repos', { name: 'x' }), /no answer/)
  assert.deepEqual(waits, [])
})

test('GitHub\'s limit is waited for, and a long one ends the run', async () => {
  const hub = github(), limited = (after: string) => ({ status: 403, body: { message: 'You have exceeded a secondary rate limit' }, headers: { 'retry-after': after } })
  hub.trouble.push({ method: 'POST', path: /repos$/, answer: limited('7') })
  await client(hub).send('POST', '/orgs/pavedroads/repos', { name: 'x' })
  assert.deepEqual(waits, [7])
  assert.equal(hub.changes.length, 1)
  hub.trouble.push({ path: /members/, answer: limited('3600') })
  await assert.rejects(client(hub).all('/orgs/pavedroads/members'), /rate limit/)
  assert.deepEqual(waits, [])
})

test('a GraphQL answer with an error in it is no answer, also when something stands beside the error', async () => {
  const hub = github(), half = { data: { organization: { projectsV2: { nodes: [], pageInfo: {} } } }, errors: [{ message: 'Something went wrong' }] }
  hub.trouble.push({ method: 'POST', path: /graphql/, answer: { status: 200, body: half } })
  await assert.rejects(client(hub).graph('query Boards { organization { id } }'), /Something went wrong/)
})

test('no key and no name of a token is ever in a message', async () => {
  const hub = github()
  hub.trouble.push({ path: /members/, answer: { status: 401, body: { message: 'Bad credentials' } } })
  const quiet = new GitHub({ token: 'a-very-secret-token', may: [], fetch: hub.fetch })
  await assert.rejects(quiet.all('/orgs/pavedroads/members'), error => !String(error).includes('secret-token') && !JSON.stringify(error).includes('secret-token'))
})

test('the rules let the right ones through, and nobody around them', () => {
  const rule = (name: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../settings/rules/${name}.json`), 'utf8'))
  for (const name of ['main', 'wiki', 'tags']) assert.deepEqual(rule(name).bypass_actors, [], name)
  assert.deepEqual(rule('versions').bypass_actors, [{ actor_type: 'Integration', actor_id: 6385407, bypass_mode: 'always' }])
  for (const name of ['main', 'wiki']) assert.deepEqual(rule(name).conditions.ref_name.include, ['~DEFAULT_BRANCH', 'refs/heads/main'])
  // A version called 1.0.0 is a version too. While the two rules named only `v*`, somebody could make one by hand, and GitHub showed it as Latest.
  for (const name of ['tags', 'versions']) assert.deepEqual(rule(name).conditions.ref_name, { include: ['~ALL'], exclude: [] }, name)
})
