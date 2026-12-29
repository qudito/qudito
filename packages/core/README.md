# @qudito/core

The engine behind [Qudito](https://github.com/qudito/qudito), an open-source, Git-backed CMS.
Content lives in Git as Markdoc files, and this package holds the logic for working with it:

- converting between Markdoc and the rich-text editor's document format
- content types, with frontmatter validated by [Zod](https://zod.dev)
- permalinks, redirects, taxonomies and SEO metadata
- roles and permissions
- the interfaces that storage, Git, email and image adapters implement

**Status: early.** Qudito has not reached 1.0. Any 0.x release can change or remove an API, so pin
an exact version. The admin, the API server and the site are not on npm yet; they live in the
[main repository](https://github.com/qudito/qudito).

## Install

```bash
npm install @qudito/core
```

It is ESM only and needs Node 22 or later. The main entry point uses no Node built-ins, so it also
runs in browsers and on Cloudflare Workers.

## Use

```js
import { markdocToTiptap, tiptapToMarkdoc } from '@qudito/core'

const doc = markdocToTiptap('# Hello\n\nThis is **Qudito**.\n')
const source = tiptapToMarkdoc(doc)
```

Load and resolve a `qudito.config.ts` from disk with the Node-only entry point:

```js
import { loadConfig } from '@qudito/core/node'

const config = await loadConfig('/path/to/qudito.config.ts')
```

## License

[AGPL-3.0-only](https://github.com/qudito/qudito/blob/main/LICENSE)
