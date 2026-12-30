import { useBlocker } from '@tanstack/react-router'
import { createElement as h, useEffect, useState, useRef } from 'react'
import { apiFetch, parseApiResponse } from 'emdash/plugin-utils'

async function send(body) {
  return parseApiResponse(
    await apiFetch('/_emdash/api/plugins/literary-universe/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
}

const translations = {
  en: {
    tags: 'Tags (one per line)',
    generated: 'Generated with AI',
    publicPost:
      'This post has no fan club restriction. Set access on Literary Universe before publishing to members only.',
    heading: 'Literary Universe posts',
    newPost: 'New post',
    refresh: 'Refresh',
    empty: 'No posts yet.',
    more: 'Load more',
    title: 'Title',
    slug: 'URL slug (a–z, 0–9, - or _)',
    intro: 'Introduction',
    markdown: 'Body (Markdown)',
    back: 'All posts',
    draft: 'Draft',
    live: 'Published',
    scheduled: 'Scheduled',
    gated: 'Restricted on LU',
    save: 'Save changes',
    create: 'Create draft',
    saveFirst: 'Save edits before changing publication. Changes to live posts appear immediately.',
    publish: 'Publish now',
    when: 'Schedule in local time (optional)',
    schedule: 'Schedule',
    unpublish: 'Return to draft',
    confirmPublish: 'Publish this post on Literary Universe now?',
    confirmSchedule: 'Schedule publication on Literary Universe?',
    confirmUnpublish: 'Return this post to draft on Literary Universe?',
    discard: 'Discard your unsaved changes?',
    rich: 'Edit this rich body on Literary Universe. You can still update the other fields here.',
    future: 'Choose a future date and time.',
    working: 'Working…',
    saved: 'Saved on Literary Universe.',
    VERSION_CONFLICT: 'This post changed. Copy your edits, then reopen the post.',
    CONFLICT: 'This slug is in use. Check the post list before trying again.',
    FORBIDDEN: 'Check posting permissions and API scopes.',
    BAD_USER_INPUT: 'Check the title, slug and publication time.',
    MARKDOWN_UNSUPPORTED: 'Edit this body on Literary Universe to preserve its formatting.',
    CONTENT_UNSUPPORTED: 'Edit this body on Literary Universe to preserve its formatting.',
    NOT_FOUND: 'The post is unavailable. Refresh the post list.',
    FAILED_PRECONDITION: 'Check the blog and fan club settings on Literary Universe.',
    CONFIGURATION: 'Configure the blog ID and token on the server.',
    REQUEST_FAILED: 'Could not confirm the result. Check Literary Universe before retrying.',
  },
  cs: {
    tags: 'Štítky (jeden na řádek)',
    generated: 'Vytvořeno pomocí AI',
    publicPost:
      'Tento příspěvek nemá omezení pro fanklub. Pro zveřejnění jen pro členy nejprve nastavte přístup na Literary Universe.',
    heading: 'Příspěvky na Literary Universe',
    newPost: 'Nový příspěvek',
    refresh: 'Obnovit',
    empty: 'Zatím žádné příspěvky.',
    more: 'Načíst další',
    title: 'Název',
    slug: 'Část URL (a–z, 0–9, - nebo _)',
    intro: 'Úvod',
    markdown: 'Text (Markdown)',
    back: 'Všechny příspěvky',
    draft: 'Koncept',
    live: 'Publikováno',
    scheduled: 'Naplánováno',
    gated: 'Omezený přístup na LU',
    save: 'Uložit změny',
    create: 'Vytvořit koncept',
    saveFirst:
      'Před změnou zveřejnění uložte úpravy. U publikovaných příspěvků se změny projeví ihned.',
    publish: 'Publikovat nyní',
    when: 'Naplánovat v místním čase (nepovinné)',
    schedule: 'Naplánovat',
    unpublish: 'Vrátit do konceptů',
    confirmPublish: 'Publikovat příspěvek na Literary Universe nyní?',
    confirmSchedule: 'Naplánovat publikaci na Literary Universe?',
    confirmUnpublish: 'Vrátit příspěvek na Literary Universe do konceptů?',
    discard: 'Zahodit neuložené změny?',
    rich: 'Text upravte na Literary Universe. Ostatní pole můžete upravit zde.',
    future: 'Zvolte budoucí datum a čas.',
    working: 'Zpracovávám…',
    saved: 'Uloženo na Literary Universe.',
    VERSION_CONFLICT: 'Příspěvek se změnil. Zkopírujte úpravy a příspěvek znovu otevřete.',
    CONFLICT: 'Tuto adresu už používá jiný příspěvek. Zkontrolujte seznam příspěvků.',
    FORBIDDEN: 'Zkontrolujte oprávnění k publikaci a rozsah přístupu API.',
    BAD_USER_INPUT: 'Zkontrolujte název, adresu a čas publikace.',
    MARKDOWN_UNSUPPORTED: 'Pro zachování formátování upravte text na Literary Universe.',
    CONTENT_UNSUPPORTED: 'Pro zachování formátování upravte text na Literary Universe.',
    NOT_FOUND: 'Příspěvek není dostupný. Obnovte seznam příspěvků.',
    FAILED_PRECONDITION: 'Zkontrolujte nastavení blogu a fanklubu na Literary Universe.',
    CONFIGURATION: 'Nastavte na serveru ID blogu a token.',
    REQUEST_FAILED:
      'Výsledek se nepodařilo ověřit. Před dalším pokusem zkontrolujte Literary Universe.',
  },
}
const labels =
  globalThis.document?.documentElement.lang.toLowerCase().split('-')[0] === 'cs'
    ? translations.cs
    : translations.en

function Posts() {
  const requestId = useRef(0)
  const [rows, setRows] = useState([])
  const [more, setMore] = useState(false)
  const [post, setPost] = useState(null)
  const [draft, setDraft] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [when, setWhen] = useState('')
  const [notice, setNotice] = useState('')

  const changed = Object.fromEntries(
    Object.entries(draft).filter(([key, value]) => value !== (post?.[key] ?? '')),
  )
  if (typeof changed.tags === 'string')
    changed.tags = changed.tags
      .split('\n')
      .map((tag) => tag.trim())
      .filter(Boolean)
  const dirty = Object.keys(changed).length > 0
  useBlocker({
    disabled: !dirty,
    enableBeforeUnload: true,
    shouldBlockFn: ({ current, next }) =>
      current.pathname !== next.pathname && !window.confirm(labels.discard),
  })

  function edit(row) {
    setPost(row)
    setDraft({})
    setWhen('')
    setError('')
    setNotice('')
  }
  async function run(body) {
    if (busy) return
    const current = ++requestId.current
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await send(body)
      if (requestId.current !== current) return
      if (result.error) {
        setError(labels[result.error] || labels.REQUEST_FAILED)
      } else if (result.rows) {
        setRows(body.after ? [...rows, ...result.rows] : result.rows)
        setMore(result.rows.length === 10)
        edit(null)
      } else if (result.row) {
        edit(result.row)
        if (body.action !== 'open') setNotice(labels.saved)
      } else setError(labels.REQUEST_FAILED)
    } catch {
      if (requestId.current === current) setError(labels.REQUEST_FAILED)
    } finally {
      if (requestId.current === current) setBusy(false)
    }
  }
  const load = () => run({ action: 'list' })
  useEffect(() => {
    load()
  }, [])

  const button = (text, onClick, disabled = false, primary = false) =>
    h(
      'button',
      {
        type: 'button',
        className: primary ? 'button button-primary' : 'button',
        disabled: busy || disabled,
        onClick,
      },
      text,
    )
  function status(row) {
    const date = row.publishedAt && new Date(row.publishedAt)
    const state = !date ? labels.draft : date > new Date() ? labels.scheduled : labels.live
    return (
      state + (date ? ' · ' + date.toLocaleString() : '') + (row.gated ? ' · ' + labels.gated : '')
    )
  }
  function field(key, lines, maxLength) {
    return h(
      'label',
      null,
      labels[key],
      h(lines ? 'textarea' : 'input', {
        style: {
          display: 'block',
          width: '100%',
          font: key === 'markdown' ? '1em monospace' : 'inherit',
        },
        rows: lines,
        maxLength,
        disabled: busy,
        value: draft[key] ?? post[key] ?? '',
        onChange: (e) => setDraft({ ...draft, [key]: e.target.value }),
      }),
    )
  }
  const stack = { display: 'grid', gap: '1rem', maxWidth: '48rem' }
  const actions = { display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }
  const list = () =>
    h(
      'div',
      { style: stack },
      h(
        'div',
        { style: actions },
        button(labels.newPost, () => edit({ version: null, isAIGenerated: false }), false, true),
        button(labels.refresh, load),
      ),
      !rows.length && !busy && !error && h('p', null, labels.empty),
      rows.map((row) =>
        h(
          'div',
          { key: row.id, style: actions },
          button(row.title || row.id, () => run({ action: 'open', id: row.id })),
          h('small', null, status(row)),
        ),
      ),
      more && button(labels.more, () => run({ action: 'list', after: rows[rows.length - 1].id })),
    )
  function editor() {
    const { id, version } = post
    const canSave =
      dirty && (draft.title ?? post.title ?? '').trim() && (draft.slug ?? post.slug ?? '').trim()
    const scheduled = post.publishedAt && new Date(post.publishedAt) > new Date()
    const publish = () => {
      if (when && !(Date.parse(when) > Date.now())) return setError(labels.future)
      if (window.confirm(when ? labels.confirmSchedule : labels.confirmPublish)) {
        run({
          action: 'publish',
          id,
          version,
          ...(when && { publishAt: new Date(when).toISOString() }),
        })
      }
    }
    return h(
      'div',
      { style: stack },
      h(
        'div',
        { style: actions },
        button(labels.back, () => {
          if (!dirty || window.confirm(labels.discard)) load()
        }),
        h('strong', null, status(post)),
        id && h('code', null, id),
      ),
      !post.gated && !post.publishedAt && h('small', null, labels.publicPost),
      field('title', undefined, 200),
      field('slug', undefined, 100),
      field('intro', 3, 500),
      post.markdown === null ? h('p', null, labels.rich) : field('markdown', 16),
      field('tags', 2),
      h(
        'label',
        null,
        h('input', {
          type: 'checkbox',
          disabled: busy,
          checked: draft.isAIGenerated ?? post.isAIGenerated ?? false,
          onChange: (event) => setDraft({ ...draft, isAIGenerated: event.target.checked }),
        }),
        ' ',
        labels.generated,
      ),
      h(
        'div',
        { style: actions },
        button(
          id ? labels.save : labels.create,
          () => run({ action: 'save', id, version, post: changed }),
          !canSave,
          true,
        ),
        id && h('small', null, labels.saveFirst),
      ),
      id &&
        (!post.publishedAt || scheduled) &&
        h(
          'div',
          { style: actions },
          h(
            'label',
            null,
            labels.when,
            ' ',
            h('input', {
              type: 'datetime-local',
              value: when,
              disabled: busy,
              onChange: (e) => setWhen(e.target.value),
            }),
          ),
          button(when ? labels.schedule : labels.publish, publish, dirty),
        ),
      id &&
        post.publishedAt &&
        button(
          labels.unpublish,
          () => {
            if (window.confirm(labels.confirmUnpublish)) run({ action: 'unpublish', id, version })
          },
          dirty,
        ),
    )
  }
  return h(
    'section',
    { style: stack, 'aria-busy': busy },
    h('h1', null, labels.heading),
    error && h('p', { role: 'alert' }, error),
    h('div', { role: 'status' }, busy ? labels.working : notice),
    post ? editor() : list(),
  )
}

export const pages = { '/posts': Posts }
