# Literary Universe for EmDash

A native EmDash plugin with two Portable Text blocks. **Literary Universe latest
posts** displays a list of recent public blog posts. **Literary Universe featured
post** links to one post by ID. Both render on the server with the site's own
typography. English and Czech editor labels and AI disclosures are included.

This is a development preview. Live results require the LU public blog feed
from [the upstream change](https://github.com/StorytellerCZ/Literary-Universe/pull/1484)
to be deployed. The package is not published to npm.

## Install from source

Use Node.js 24+ with npm. In this repository run `npm ci`, `npm test` and
`npm pack`. In your EmDash site install the resulting tarball.

```sh
npm install ../emdash-plugin/literary-universe-emdash-0.1.0.tgz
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
either a count or a featured post ID. Latest defaults to three posts.
A featured post that leaves the latest 25 unrestricted posts disappears.
The renderer never substitutes another post.

A theme can also import the Astro component directly.

```astro
---
import BlogPosts from '@literary-universe/emdash/BlogPosts.astro'
---
<BlogPosts node={{ _type: 'literaryUniverseLatest', blogId: 'BLOG_ID', count: 5 }} />
<BlogPosts node={{ _type: 'literaryUniverseFeatured', blogId: 'BLOG_ID', postId: 'POST_ID' }} />
```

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

The Astro server fetches the blog ID and optional language from
[literaryuniverse.com](https://literaryuniverse.com/) without cookies or a
token. The component displays public titles and introductions, links to the
original and renders nothing on failure. No content is imported into EmDash.

`npm test` checks the native descriptor, runtime, selection and error handling
and builds a fixture site with Astro. The test supplies local feed responses.
