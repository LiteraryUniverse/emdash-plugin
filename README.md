# Literary Universe for EmDash

Display public Literary Universe (LU) content with five server-rendered
blocks. The public blocks need only a blog ID. A separate, optional admin
screen lets trusted creators work on LU posts from this site.

| Block | What it shows |
| --- | --- |
| Latest posts | 1–25 recent public summaries, default 3 |
| Featured post | A public post by ID, even after it leaves the first page |
| Blog archive | Pages of 25 summaries with publication dates, tags, public bylines and available LU covers |
| Blog community | Links to available sections such as Q&A, mailing list, forum and events, plus published pages |
| Fan club | The active club introduction, tier names and highlights, with links to join or access member benefits |

This development preview needs the [extended LU feed](https://github.com/StorytellerCZ/Literary-Universe/blob/develop/docs/api/blog-feed.md)
for community, archive and older featured posts. The package is unreleased.
With an older LU deployment, the community and fan club blocks stay empty
and post selection is limited to the first page. Pricing, sign-in, membership,
payments and member-only reading happen on LU.

## Install from source

Use Node.js 24+ with npm. In this repository run `npm ci`, `npm test` and
`npm pack`. In your EmDash site install the resulting tarball.

```sh
npm install ../emdash-plugin/literary-universe-emdash-0.2.0.tgz
```

Add the descriptor to your existing EmDash integration in `astro.config.mjs`.
Keep your site's database, storage, plugins and other options.

```js
import { literaryUniverse } from '@literary-universe/emdash'

// Inside the existing emdash({ ... }) configuration
plugins: [literaryUniverse()]
```

Use `literaryUniverse({ editorLanguage: 'cs' })` for Czech editor controls.
The public AI disclosure uses Astro's current locale. The plugin runs as
native site code and requires a rebuild and deployment. Use on-demand
rendering for pages containing these blocks and exclude them from page
caching. A static build would freeze the feed at build time.

## Add a block

Use the slash menu in a Portable Text field and search for Literary Universe.
Your theme must render the field with EmDash's `<PortableText>` component.
Choose a blog ID, optional LU story language such as `cs` or `pt-BR`, and
a count or featured post ID where applicable. Latest defaults to three posts.
A featured post disappears if it is unpublished or restricted.
The renderer never substitutes another post.

A theme can also import the Astro component directly.

```astro
---
import BlogPosts from '@literary-universe/emdash/BlogPosts.astro'
---
<BlogPosts node={{ _type: 'literaryUniverseLatest', blogId: 'BLOG_ID', count: 5 }} />
<BlogPosts node={{ _type: 'literaryUniverseFeatured', blogId: 'BLOG_ID', postId: 'POST_ID' }} />
```

## Optional creator access

The editor needs the same TanStack Router instance as EmDash admin. When
upgrading EmDash, run `npm ls @tanstack/react-router` and check that both
packages share one installation. Keep the plugin's router peer version
aligned with the exact version used by `@emdash-cms/admin`.

Set `authoring: true` in `literaryUniverse({ authoring: true })` and rebuild.
Provide `LU_BLOG_ID` and `LU_BLOG_TOKEN` through the server runtime's
`process.env`. On Workers use a Node-compatible runtime with environment
bindings exposed through `process.env`. Never pass a token in Astro plugin
options. Open **Plugins → Literary Universe**. The private POST route requires
an authenticated user with `plugins:manage` and uses EmDash CSRF protection.

Use a dedicated LU credential with `blog:read`, `blog:write` and posting
permission. Every authorized site administrator can read drafts and publish
as that credential on the single configured blog. Use this only on sites
where all such administrators are trusted. Never cache the admin route.

Choose **New post** to save an unpublished draft. Edit the original title,
slug, introduction, Markdown, tags and AI disclosure. Changes to live posts
take effect on save. Publish separately, schedule in your browser's local
time, or return a post to draft. A version conflict leaves your changes in
the form. Copy them before reopening. Check LU before retrying a request
whose outcome is uncertain.

New drafts have no membership gate. Set fan club restrictions on LU before
publishing member content. Existing restrictions are preserved. Use LU for
translations, cover uploads, podcasts, rich widgets, tier management and
any body the [author API](https://github.com/StorytellerCZ/Literary-Universe/blob/develop/docs/api/blog-authoring.md)
cannot safely edit in Markdown.

## Find IDs

For a personal blog at `/blog/ink/`, replace `ink` below with its slug.
Use the returned `_id` as the blog ID.

```sh
curl -sS https://literaryuniverse.com/graphql -H 'Content-Type: application/json' \
  --data '{"query":"{ blog(type: \"user\", slug: \"ink\") { _id } }"}'
```

For a featured post, open
`https://literaryuniverse.com/api/blogs/BLOG_ID/feed.json` with that ID.
Find the title in `items` and copy its `id`.

## Requests and tests

For public blocks the Astro server fetches the blog ID and optional language from
[literaryuniverse.com](https://literaryuniverse.com/) without cookies or a
token. The component displays public titles and introductions, links to the
original and renders nothing on failure. No content is imported into EmDash.

`npm test` checks the native descriptor, runtime, selection and error handling
and builds a fixture site with Astro. The test supplies local feed responses.
