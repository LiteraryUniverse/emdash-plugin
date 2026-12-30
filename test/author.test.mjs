import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPlugin, literaryUniverse } from '@literary-universe/emdash'
import { pages } from '@literary-universe/emdash/admin'
import { author } from '../dist/author.js'

const row = {
  id: 'post',
  version: 'v1',
  data: {
    blogId: 'ink',
    title: 'Draft',
    markdown: 'body',
    restrictions: { selectedPlans: ['private'] },
  },
}
const calls = []
async function request(url, init) {
  assert.equal(url, 'https://literaryuniverse.com/graphql')
  assert.equal(init.redirect, 'manual')
  assert.equal(init.headers.Authorization, 'Bearer secret')
  const op = JSON.parse(init.body)
  calls.push(op)
  return Response.json({ data: op.query.includes('authorBlogPosts') ? { rows: [row] } : { row } })
}
const send = (body) => author(body, 'ink', 'secret', request)

test('authoring is opt-in, private and POST-only with no credentials in the descriptor', async () => {
  assert.equal(createPlugin().routes.posts, undefined)
  const descriptor = literaryUniverse({ authoring: true, token: 'secret' })
  assert.doesNotMatch(JSON.stringify(descriptor), /secret/)
  assert.equal(typeof pages[descriptor.adminPages[0].path], 'function')
  const route = createPlugin(descriptor.options).routes.posts
  assert.ok(!route.public)
  assert.equal(route.permission, 'plugins:manage')
  assert.deepEqual(route.methods, ['POST'])
  assert.deepEqual(await route.handler({}), { error: 'FORBIDDEN' })
})

test('list, open, draft, edit, publish, schedule and withdraw use one blog and versioned writes', async () => {
  const list = await send({ action: 'list', after: 'cursor' })
  assert.equal(list.rows[0].gated, true)
  assert.doesNotMatch(JSON.stringify(list), /body|private|secret/)
  assert.deepEqual(calls.at(-1).variables, { blogId: 'ink', after: 'cursor' })
  assert.equal((await send({ action: 'open', id: 'post' })).row.markdown, 'body')
  await send({
    action: 'save',
    post: { title: 'Test', slug: 'test' },
    version: null,
    blogId: 'other',
  })
  assert.deepEqual(calls.at(-1).variables.input, {
    action: 'save',
    post: { title: 'Test', slug: 'test' },
    blogId: 'ink',
    expectedVersion: null,
  })
  for (const change of [
    { action: 'save', post: { title: 'Updated' } },
    { action: 'publish' },
    { action: 'publish', publishAt: '2099-12-30T00:00:00.000Z' },
    { action: 'unpublish' },
  ]) {
    const result = await send({ id: 'post', version: 'v1', ...change })
    assert.equal(result.row.id, 'post')
    assert.deepEqual(calls.at(-1).variables.input, {
      postId: 'post',
      blogId: 'ink',
      expectedVersion: 'v1',
      ...change,
    })
  }
})

test('rejects unauthorized actions and never returns raw author errors or another blog', async () => {
  const before = calls.length
  for (const input of [
    { action: 'publish' },
    { action: 'save', id: 'a', post: { title: 'a' } },
    { action: 'save', version: null, post: { restrictions: null } },
    { action: 'delete' },
  ]) {
    assert.equal((await send(input)).error, 'BAD_USER_INPUT')
  }
  assert.equal(calls.length, before)
  const open = { action: 'open', id: 'post' }
  assert.equal((await author(open, 'other', 'secret', request)).error, 'REQUEST_FAILED')
  const stale = await author(open, 'ink', 'secret', async () =>
    Response.json({ errors: [{ message: 'secret', extensions: { code: 'VERSION_CONFLICT' } }] }),
  )
  assert.deepEqual(stale, { error: 'VERSION_CONFLICT' })
})

test('the private handler reads credentials at runtime and scopes the request', async (t) => {
  const prior = process.env
  process.env = { ...prior, LU_BLOG_ID: 'ink', LU_BLOG_TOKEN: 'secret' }
  t.after(() => {
    process.env = prior
  })
  t.mock.method(globalThis, 'fetch', request)
  const route = createPlugin({ authoring: true }).routes.posts
  const result = await route.handler({
    user: { id: 'admin' },
    request: { method: 'POST' },
    input: { action: 'list' },
  })
  assert.equal(result.rows[0].id, 'post')
  assert.doesNotMatch(JSON.stringify(result), /secret|private|body/)
})

test('known GraphQL refusals are safe to display, partial error data is never success', async () => {
  const save = { action: 'save', id: 'post', version: 'v1', post: { markdown: 'body' } }
  for (const [status, code, error] of [
    [400, 'MARKDOWN_UNSUPPORTED', 'MARKDOWN_UNSUPPORTED'],
    [400, 'CONTENT_UNSUPPORTED', 'CONTENT_UNSUPPORTED'],
    [404, 'NOT_FOUND', 'NOT_FOUND'],
    [409, 'VERSION_CONFLICT', 'VERSION_CONFLICT'],
    [400, 'UNKNOWN', 'REQUEST_FAILED'],
    [400, null, 'REQUEST_FAILED'],
    [500, 'FORBIDDEN', 'REQUEST_FAILED'],
  ]) {
    const errors = code ? [{ message: 'secret', extensions: { code } }] : []
    const result = await author(save, 'ink', 'secret', async () =>
      Response.json({ data: { row }, errors }, { status }),
    )
    assert.deepEqual(result, { error })
  }
})
