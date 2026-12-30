import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import manifest from '../package.json' with { type: 'json' }
import lock from '../package-lock.json' with { type: 'json' }
import { Window } from 'happy-dom'
import React, { act, createElement as h } from 'react'

test('the plugin and EmDash admin share the same router context', () => {
  const name = '@tanstack/react-router'
  const admin = lock.packages['node_modules/@emdash-cms/admin']
  assert.equal(manifest.peerDependencies[name], admin.dependencies[name])
  const require = createRequire(import.meta.url)
  const fromAdmin = createRequire(require.resolve('@emdash-cms/admin'))
  assert.equal(require.resolve(name), fromAdmin.resolve(name))
})

test('dashboard navigation asks before discarding an unsaved draft', async (t) => {
  const win = new Window()
  globalThis.self = win
  globalThis.window = win
  globalThis.document = win.document
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  t.after(async () => {
    await win.happyDOM.close()
    delete globalThis.self
    delete globalThis.window
    delete globalThis.document
    delete globalThis.IS_REACT_ACT_ENVIRONMENT
  })
  const { createRoot } = await import('react-dom/client')
  const { RouterContextProvider, createRouter, createMemoryHistory, createRootRoute } =
    await import('@tanstack/react-router')
  const { pages } = await import('@literary-universe/emdash/admin')
  const history = createMemoryHistory({ initialEntries: ['/'] })
  const router = createRouter({ routeTree: createRootRoute(), history })
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ success: true, data: { rows: [] } }),
  )
  const root = createRoot(document.body)
  await act(async () => {
    root.render(h(RouterContextProvider, { router }, h(pages['/posts'])))
  })
  const create = [...document.querySelectorAll('button')].find(
    (el) => el.textContent === 'New post',
  )
  await act(async () => create.click())
  const title = document.querySelector('input')
  let leave = false
  let prompts = 0
  win.confirm = () => {
    prompts++
    return leave
  }
  const checkbox = document.querySelector('input[type="checkbox"]')
  await act(async () => checkbox.click())
  await act(async () => checkbox.click())
  await act(async () => history.push('/unchanged'))
  assert.equal(prompts, 0)
  await act(async () => history.push('/'))
  await act(async () => {
    Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value').set.call(
      title,
      'Draft',
    )
    title.dispatchEvent(new win.Event('input', { bubbles: true }))
  })
  await act(async () => history.push('/elsewhere'))
  assert.equal(history.location.pathname, '/')
  assert.equal(title.value, 'Draft')
  leave = true
  await act(async () => history.push('/elsewhere'))
  assert.equal(history.location.pathname, '/elsewhere')
  assert.equal(prompts, 2)
  await act(async () => root.unmount())
})
