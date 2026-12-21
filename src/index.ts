import { definePlugin, type PluginDescriptor } from 'emdash'

const identity = { id: 'literary-universe', version: '0.1.0' }
const labels = {
  en: {
    latest: 'Literary Universe latest posts',
    featured: 'Literary Universe featured post',
    blog: 'Blog ID',
    language: 'Language (optional, e.g. cs)',
    count: 'Number of posts',
    post: 'Post ID from the latest 25 public posts',
  },
  cs: {
    latest: 'Nejnovější příspěvky z Literary Universe',
    featured: 'Vybraný příspěvek z Literary Universe',
    blog: 'ID blogu',
    language: 'Jazyk (nepovinný, např. cs)',
    count: 'Počet příspěvků',
    post: 'ID příspěvku z posledních 25 veřejných příspěvků',
  },
}
type Options = { editorLanguage?: keyof typeof labels }

function blocks({ editorLanguage = 'en' }: Options): NonNullable<PluginDescriptor['portableTextBlocks']> {
  const strings = typeof editorLanguage === 'string' && editorLanguage.toLowerCase().split('-')[0] === 'cs'
    ? labels.cs : labels.en
  const fields = [
    { type: 'text_input' as const, action_id: 'blogId', label: strings.blog },
    { type: 'text_input' as const, action_id: 'language', label: strings.language },
  ]
  return [
    {
      type: 'literaryUniverseLatest',
      label: strings.latest,
      fields: [...fields, {
        type: 'select',
        action_id: 'count',
        label: strings.count,
        initial_value: '3',
        options: [1, 3, 5, 10, 25].map(n => ({ value: String(n), label: String(n) })),
      }],
    },
    {
      type: 'literaryUniverseFeatured',
      label: strings.featured,
      fields: [...fields, { type: 'text_input', action_id: 'postId', label: strings.post }],
    },
  ]
}

export function literaryUniverse(options: Options = {}): PluginDescriptor<Options> {
  return {
    ...identity,
    displayName: 'Literary Universe',
    format: 'native',
    entrypoint: '@literary-universe/emdash',
    componentsEntry: '@literary-universe/emdash/astro',
    portableTextBlocks: blocks(options),
    options,
  }
}

export function createPlugin(options: Options = {}) {
  return definePlugin({ ...identity, admin: { portableTextBlocks: blocks(options) } })
}

export default createPlugin
