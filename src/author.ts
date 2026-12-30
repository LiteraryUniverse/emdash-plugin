// The admin client selects an operation, never a GraphQL document, host or blog.
const queries = {
  list: 'query Posts($blogId: ID!, $after: ID) { rows: authorBlogPosts(blogId: $blogId, after: $after, first: 10) { id version data } }',
  open: 'query Post($id: ID!) { row: authorBlogPost(id: $id) { id version data } }',
  write:
    'mutation WritePost($input: AuthorBlogPostMutationInput!) { row: mutateAuthorBlogPost(input: $input) { id version data } }',
}
const invalid = { error: 'BAD_USER_INPUT' }
const failed = { error: 'REQUEST_FAILED' }
const isId = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id)
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)

function operation(body: Record<string, unknown>, blogId: string) {
  const { action, id, version, after, post, publishAt } = body
  if (action === 'list') {
    if (after !== undefined && !isId(after)) return
    return { query: queries.list, variables: { blogId, after } }
  }
  if (action === 'open' && isId(id)) return { query: queries.open, variables: { id } }
  if (action !== 'save' && action !== 'publish' && action !== 'unpublish') return
  if (id === undefined) {
    if (action !== 'save' || version !== null) return
  } else if (!isId(id) || typeof version !== 'string' || !version) return

  const input: Record<string, unknown> = { blogId, postId: id, action, expectedVersion: version }
  if (action === 'save') {
    if (!record(post) || !Object.keys(post).length) return
    for (const [field, value] of Object.entries(post)) {
      if (
        field === 'tags' &&
        Array.isArray(value) &&
        value.length <= 30 &&
        value.every((tag) => typeof tag === 'string')
      )
        continue
      if (field === 'isAIGenerated' && typeof value === 'boolean') continue
      if (!['title', 'slug', 'intro', 'markdown'].includes(field) || typeof value !== 'string')
        return
    }
    input.post = post
  }
  if (publishAt !== undefined) {
    if (
      action !== 'publish' ||
      typeof publishAt !== 'string' ||
      !(Date.parse(publishAt) > Date.now())
    )
      return
    input.publishAt = publishAt
  }
  return { query: queries.write, variables: { input } }
}

function project(row: unknown, blogId: string, summary: boolean) {
  if (
    !record(row) ||
    !isId(row.id) ||
    typeof row.version !== 'string' ||
    !record(row.data) ||
    row.data.blogId !== blogId
  )
    throw new Error('Invalid post')
  const { title, slug, intro, markdown, publishedAt, restrictions, tags, isAIGenerated } = row.data
  return {
    id: row.id,
    title,
    publishedAt,
    gated: !!restrictions,
    ...(!summary && {
      version: row.version,
      slug,
      intro,
      markdown: markdown ?? null,
      tags: Array.isArray(tags) ? tags.join('\n') : '',
      isAIGenerated: isAIGenerated === true,
    }),
  }
}

export async function author(body: unknown, blogId?: string, token?: string, request = fetch) {
  if (!token || !isId(blogId)) return { error: 'CONFIGURATION' }
  const op = record(body) && operation(body, blogId)
  if (!op) return invalid
  try {
    const response = await request('https://literaryuniverse.com/graphql', {
      method: 'POST',
      redirect: 'manual',
      credentials: 'omit',
      signal: AbortSignal.timeout(12000),
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
      body: JSON.stringify(op),
    })
    if (response.status !== 200 && (response.status < 400 || response.status >= 500)) return failed
    const result = await response.json()
    if (result.errors?.length) {
      const code = result.errors[0]?.extensions?.code
      return {
        error: [
          'VERSION_CONFLICT',
          'CONFLICT',
          'FORBIDDEN',
          'MARKDOWN_UNSUPPORTED',
          'CONTENT_UNSUPPORTED',
          'NOT_FOUND',
          'BAD_USER_INPUT',
          'FAILED_PRECONDITION',
        ].includes(code)
          ? code
          : failed.error,
      }
    }
    // A client error may explain a refusal, but can never confirm a write.
    if (response.status !== 200) return failed
    if (op.query === queries.list)
      return { rows: result.data.rows.map((row: unknown) => project(row, blogId, true)) }
    return { row: project(result.data.row, blogId, false) }
  } catch {
    return failed
  }
}
