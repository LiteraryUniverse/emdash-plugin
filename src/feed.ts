import { sections } from './labels.js'

export interface BlogBlock {
  _type:
    | 'literaryUniverseLatest'
    | 'literaryUniverseFeatured'
    | 'literaryUniverseArchive'
    | 'literaryUniverseCommunity'
    | 'literaryUniverseFanClub'
  blogId: string
  language?: string
  postId?: string
  count?: string | number
}

interface Summary {
  id: string
  title: string
  url: string
  intro?: string
  generated: boolean
  date: string
  tags: string[]
  author: string
  image?: string
}
interface Feed {
  posts: Summary[]
  next?: boolean
  links?: { title: string; url: string }[]
  club?: {
    url: string
    access: string
    introduction: string
    tiers: { name: string; highlights: string[] }[]
  }
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
const link = (value: unknown) =>
  text(value).startsWith('https://literaryuniverse.com/') ? text(value) : ''
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(text).filter(Boolean) : []
const publicCover =
  /^https:\/\/(?:s3\.[a-z0-9-]+\.backblazeb2\.com\/|f\d{3}\.backblazeb2\.com\/file\/)LU-public-data\//
const validId = /^[a-zA-Z0-9_-]{1,100}$/

export async function readFeed(
  block: BlogBlock,
  page = 1,
  locale: 'cs' | 'en' = 'en',
  request = fetch,
): Promise<Feed> {
  const blog = text(block.blogId)
  const lang = text(block.language)
  const featured = block._type === 'literaryUniverseFeatured'
  const community =
    block._type === 'literaryUniverseCommunity' || block._type === 'literaryUniverseFanClub'
  const archive = block._type === 'literaryUniverseArchive'
  const id = text(block.postId)
  const empty = { posts: [] }
  if (
    !validId.test(blog) ||
    (lang && !/^[a-z]{2,3}(-[a-zA-Z]{2,4})?$/.test(lang)) ||
    (featured && !validId.test(id)) ||
    !Number.isInteger(page) ||
    page < 1 ||
    page > 9999
  )
    return empty

  const count = typeof block.count === 'number' ? block.count : Number(text(block.count) || '3')
  const limit = archive
    ? 25
    : featured
      ? 1
      : Number.isInteger(count)
        ? Math.min(25, Math.max(1, count))
        : 3
  const url = new URL(`https://literaryuniverse.com/api/blogs/${blog}/feed.json`)
  if (lang) url.searchParams.set('lang', lang)
  if (featured) url.searchParams.set('postId', id)
  if (archive) url.searchParams.set('page', String(page))
  if (community) url.searchParams.set('view', 'community')

  try {
    const response = await request(url, {
      signal: AbortSignal.timeout(3000),
      credentials: 'omit',
      redirect: 'manual',
      headers: { 'Cache-Control': 'no-store' },
    })
    if (response.status !== 200) return empty
    const feed = await response.json()
    if (!Array.isArray(feed?.items)) return empty
    const result: Feed = { posts: [] }
    if (community) {
      const data = feed._literary_universe
      const club = data?.fan_club
      if (link(club?.url)) {
        result.club = {
          url: link(club.url),
          access: link(club.access_url),
          introduction: text(club.introduction),
          tiers: Array.isArray(club.tiers)
            ? club.tiers.flatMap((tier: { name?: unknown; highlights?: unknown }) =>
                text(tier?.name)
                  ? [{ name: text(tier.name), highlights: strings(tier.highlights) }]
                  : [],
              )
            : [],
        }
      }
      result.links = []
      const names = sections[locale]
      for (const item of Array.isArray(data?.links) ? data.links : []) {
        const key = text(item?.section) as keyof typeof names
        if (Object.hasOwn(names, key) && link(item?.url))
          result.links.push({ title: names[key], url: link(item.url) })
      }
      for (const item of Array.isArray(data?.pages) ? data.pages : []) {
        if (text(item?.title) && link(item.url))
          result.links.push({ title: text(item.title), url: link(item.url) })
      }
      return result
    }
    result.next = !!link(feed.next_url)
    for (const item of feed.items.slice(0, 25)) {
      if (!text(item?.id) || (featured && item.id !== id) || !text(item.title) || !link(item.url))
        continue
      const intro = text(item.content_text)
      result.posts.push({
        id: item.id,
        url: link(item.url),
        title: text(item.title),
        intro: intro === text(item.title) ? undefined : intro,
        generated: item._literary_universe?.is_ai_generated === true,
        author: text(item.authors?.[0]?.name),
        image: publicCover.test(text(item.image)) ? text(item.image) : undefined,
        date: text(item.date_published).slice(0, 10),
        tags: strings(item.tags),
      })
      if (result.posts.length === limit) break
    }
    return result
  } catch {
    return empty
  }
}

export async function readPosts(block: BlogBlock, request = fetch): Promise<Summary[]> {
  return (await readFeed(block, 1, 'en', request)).posts
}
