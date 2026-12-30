import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build } from 'astro'
import { literaryUniverse, createPlugin } from '@literary-universe/emdash'
import { readPosts, readFeed } from '../dist/feed.js'

const latest = { _type: 'literaryUniverseLatest', blogId: 'ink' }
const featured = { _type: 'literaryUniverseFeatured', blogId: 'ink', postId: 'b' }
const items = [
  { id: 'outside', url: 'https://literaryuniverse.com.evil.example/', title: 'Bad' },
  {
    id: 'a',
    url: 'https://literaryuniverse.com/blog/ink/post/a',
    title: 'A & B',
    content_text: '<script>unsafe()</script>',
  },
  {
    id: 'b',
    url: 'https://literaryuniverse.com/blog/ink/post/b',
    title: 'B',
    content_text: 'B',
    _literary_universe: { is_ai_generated: true },
  },
]
const fixture = async (url) => {
  const root = 'https://literaryuniverse.com/blog/ink/'
  if (url.searchParams.get('view') === 'community')
    return Response.json({
      items: [],
      _literary_universe: {
        links: ['questions', 'fanarts', 'timelines'].map((section) => ({ section, url: root + section })),
        pages: [{ title: 'Books', url: root + 'page/books' }],
        fan_club: {
          url: root + 'fan-club',
          access_url: 'https://evil.example/',
          introduction: '<b>Welcome</b>',
          tiers: [{ name: 'Gold', highlights: ['Early chapters'] }],
        },
      },
    })
  if (url.searchParams.has('page'))
    return Response.json({
      next_url: root + 'older',
      items: [
        {
          ...items[1],
          authors: [{ name: 'Author' }],
          image: 'https://s3.eu-central-003.backblazeb2.com/LU-public-data/cover.jpg',
          date_published: '2026-01-02T10:00:00Z',
          tags: ['News', 'Books'],
        },
      ],
    })
  return Response.json({ items })
}

test('registers all blocks with the native runtime and editor manifest', () => {
  for (const editorLanguage of ['en', 'cs']) {
    const descriptor = literaryUniverse({ editorLanguage })
    const plugin = createPlugin(descriptor.options)
    assert.equal(descriptor.format, 'native')
    assert.equal(descriptor.componentsEntry, '@literary-universe/emdash/astro')
    assert.deepEqual(plugin.admin.portableTextBlocks, descriptor.portableTextBlocks)
    assert.deepEqual(
      plugin.admin.portableTextBlocks.map((b) => b.type),
      [
        latest._type,
        featured._type,
        'literaryUniverseArchive',
        'literaryUniverseCommunity',
        'literaryUniverseFanClub',
      ],
    )
  }
})

test('requests the selected language without credentials and limits valid entries', async () => {
  const calls = []
  const rows = await readPosts({ ...latest, language: 'pt-BR', count: '1' }, async (url, opts) => {
    calls.push([url.href, opts.credentials, opts.redirect, opts.headers['Cache-Control']])
    return fixture(url)
  })
  assert.deepEqual(calls, [
    [
      'https://literaryuniverse.com/api/blogs/ink/feed.json?lang=pt-BR',
      'omit',
      'manual',
      'no-store',
    ],
  ])
  assert.deepEqual(
    rows.map((row) => row.id),
    ['a'],
  )
})

test('blank settings use three posts and an unsupported editor locale uses English', async () => {
  const request = async () =>
    Response.json({ items: ['a', 'b', 'c', 'd'].map((id) => ({ ...items[1], id })) })
  for (const count of ['', '  ', null, undefined]) {
    assert.equal((await readPosts({ ...latest, count }, request)).length, 3)
  }
  assert.equal((await readPosts({ ...latest, count: 2 }, request)).length, 2)
  const label = (editorLanguage) => literaryUniverse({ editorLanguage }).portableTextBlocks[0].label
  assert.equal(label('de'), label('en'))
  assert.equal(label('CS-CZ'), label('cs'))
})

test('featured never substitutes a different post, and preserves disclosure', async () => {
  const [row] = await readPosts(featured, fixture)
  assert.equal(row.id, 'b')
  assert.equal(row.intro, undefined)
  assert.equal(row.generated, true)
  assert.deepEqual(await readPosts({ ...featured, postId: 'gone' }, fixture), [])
})

test('community links are translated and direct selections use the right query', async () => {
  const data = await readFeed({ ...latest, _type: 'literaryUniverseCommunity' }, 1, 'cs', fixture)
  assert.equal(data.links[0].title, 'Otázky a odpovědi')
  assert.equal(data.links[1].title, 'Fanouškovská tvorba')
  assert.equal(data.links[2].title, 'Časové osy')
  const seen = []
  const request = async (url) => {
    seen.push(url.search)
    return fixture(url)
  }
  await readPosts(featured, request)
  await readFeed({ ...latest, _type: 'literaryUniverseArchive' }, 2, 'en', request)
  assert.deepEqual(seen, ['?postId=b', '?page=2'])
})

test('invalid inputs never trigger a request', async () => {
  let calls = 0
  for (const block of [
    { ...latest, blogId: '../x' },
    { ...latest, language: 'en&a' },
    { ...featured, postId: '' },
  ]) {
    assert.deepEqual(
      await readPosts(block, async (url) => {
        calls++
        return fixture(url)
      }),
      [],
    )
  }
  assert.equal(calls, 0)
})

test('hides failed, empty and malformed feeds', async () => {
  for (const response of [
    new Response(JSON.stringify({ items }), { status: 302 }),
    new Response('', { status: 404 }),
    new Response('oops'),
    Response.json({}),
    Response.json({ items: [null] }),
  ]) {
    assert.deepEqual(await readPosts(latest, async () => response), [])
  }
  assert.deepEqual(
    await readPosts(latest, async () => {
      throw new Error('timeout')
    }),
    [],
  )
})

test('Astro renders all registered components and escapes plain text', async (t) => {
  t.mock.method(globalThis, 'fetch', fixture)
  await build({ root: new URL('./site/', import.meta.url).pathname, logLevel: 'silent' })
  const html = await readFile(new URL('./site/dist/index.html', import.meta.url), 'utf8')
  assert.match(html, /A &amp; B/)
  assert.match(html, /&lt;script/)
  assert.match(html, /AI-generated/)
  assert.doesNotMatch(html, /<script>unsafe|evil.example|<p>B<\/p>/)
  assert.match(html, /Gold/)
  assert.match(html, /Early chapters/)
  assert.match(html, /&lt;b&gt;Welcome/)
  assert.match(html, /Questions and answers/)
  assert.match(html, /page\/books/)
  assert.match(html, /lu_page_ink=2/)
  assert.match(html, /2026-01-02/)
  assert.match(html, /News · Books/)
  assert.match(html, /Author/)
  assert.match(html, /LU-public-data\/cover.jpg/)
})
