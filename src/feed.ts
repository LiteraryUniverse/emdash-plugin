export interface BlogBlock {
  _type: 'literaryUniverseLatest' | 'literaryUniverseFeatured'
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
}

const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''

export async function readPosts(block: BlogBlock, request = fetch): Promise<Summary[]> {
  const blog = text(block.blogId)
  const lang = text(block.language)
  const featured = block._type === 'literaryUniverseFeatured'
  const id = text(block.postId)
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(blog) ||
      (lang && !/^[a-z]{2,3}(-[a-zA-Z]{2,4})?$/.test(lang)) ||
      (featured && !id)) return []

  const count = typeof block.count === 'number' ? block.count : Number(text(block.count) || '3')
  const limit = featured ? 1 : Number.isInteger(count) ? Math.min(25, Math.max(1, count)) : 3
  const url = new URL(`https://literaryuniverse.com/api/blogs/${blog}/feed.json`)
  if (lang) url.searchParams.set('lang', lang)

  try {
    const response = await request(url, {
      signal: AbortSignal.timeout(3000),
      credentials: 'omit',
      // Workers rejects redirect: 'error'. Reject 3xx below without following them.
      redirect: 'manual',
      headers: { 'Cache-Control': 'no-store' },
    })
    if (response.status !== 200) return []
    const feed = await response.json()
    if (!Array.isArray(feed?.items)) return []
    const results: Summary[] = []
    for (const item of feed.items.slice(0, 25)) {
      if (!text(item?.id) || (featured && item.id !== id) || !text(item.title) ||
          !text(item.url).startsWith('https://literaryuniverse.com/')) continue
      const intro = text(item.content_text)
      results.push({
        id: item.id,
        url: text(item.url),
        title: text(item.title),
        intro: intro === text(item.title) ? undefined : intro,
        generated: item._literary_universe?.is_ai_generated === true,
      })
      if (results.length === limit) break
    }
    return results
  } catch {
    // Removed posts and outages should never leave a stale copy on the site.
    return []
  }
}
