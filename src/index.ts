import { definePlugin, type PluginDescriptor } from 'emdash'

import { author } from './author.js'

const identity = { id: 'literary-universe', version: '0.2.0' }
const labels = {
  en: {
    archive: 'Literary Universe blog archive',
    community: 'Literary Universe blog community',
    club: 'Literary Universe fan club',
    latest: 'Literary Universe latest posts',
    featured: 'Literary Universe featured post',
    blog: 'Blog ID',
    language: 'Language (optional, e.g. cs)',
    count: 'Number of posts',
    post: 'Public post ID',
  },
  cs: {
    archive: 'Archiv blogu Literary Universe',
    community: 'Komunita blogu Literary Universe',
    club: 'Fanklub Literary Universe',
    latest: 'Nejnovější příspěvky z Literary Universe',
    featured: 'Vybraný příspěvek z Literary Universe',
    blog: 'ID blogu',
    language: 'Jazyk (nepovinný, např. cs)',
    count: 'Počet příspěvků',
    post: 'ID veřejného příspěvku',
  },
}
type Options = { authoring?: boolean; editorLanguage?: keyof typeof labels }

function blocks({
  editorLanguage = 'en',
}: Options): NonNullable<PluginDescriptor['portableTextBlocks']> {
  const strings =
    typeof editorLanguage === 'string' && editorLanguage.toLowerCase().split('-')[0] === 'cs'
      ? labels.cs
      : labels.en
  const fields = [
    { type: 'text_input' as const, action_id: 'blogId', label: strings.blog },
    { type: 'text_input' as const, action_id: 'language', label: strings.language },
  ]
  return [
    {
      type: 'literaryUniverseLatest',
      label: strings.latest,
      fields: [
        ...fields,
        {
          type: 'select',
          action_id: 'count',
          label: strings.count,
          initial_value: '3',
          options: [1, 3, 5, 10, 25].map((n) => ({ value: String(n), label: String(n) })),
        },
      ],
    },
    {
      type: 'literaryUniverseFeatured',
      label: strings.featured,
      fields: [...fields, { type: 'text_input', action_id: 'postId', label: strings.post }],
    },
    { type: 'literaryUniverseArchive', label: strings.archive, fields },
    { type: 'literaryUniverseCommunity', label: strings.community, fields },
    { type: 'literaryUniverseFanClub', label: strings.club, fields },
  ]
}

const pages = [{ path: '/posts', label: 'Literary Universe' }]

export function literaryUniverse(options: Options = {}): PluginDescriptor<Options> {
  return {
    ...identity,
    displayName: 'Literary Universe',
    format: 'native',
    entrypoint: '@literary-universe/emdash',
    componentsEntry: '@literary-universe/emdash/astro',
    portableTextBlocks: blocks(options),
    ...(options.authoring && { adminEntry: '@literary-universe/emdash/admin', adminPages: pages }),
    options: { editorLanguage: options.editorLanguage, authoring: options.authoring === true },
  }
}

export function createPlugin(options: Options = {}) {
  return definePlugin({
    ...identity,
    admin: { portableTextBlocks: blocks(options), ...(options.authoring && { pages }) },
    routes: options.authoring
      ? {
          posts: {
            permission: 'plugins:manage',
            methods: ['POST'],
            async handler({ input, user, request }) {
              if (!user || request.method !== 'POST') return { error: 'FORBIDDEN' }
              // Runtime secrets only. Native plugin options are serialized by EmDash.
              const env = globalThis.process?.env
              return author(input, env?.LU_BLOG_ID, env?.LU_BLOG_TOKEN)
            },
          },
        }
      : {},
  })
}

export default createPlugin
