/// <reference types="astro/client" />

// Custom env vars read via `import.meta.env.*` (see apps/site/src/lib/rss-xml.ts,
// pages/*.astro, preview/preview.astro) had no declaration anywhere in the repo — every
// read of PUBLIC_QUDITO_MEDIA / QUDITO_API_URL silently typed as `any` and passed unchecked
// into typed function params. typescript-eslint's `no-unsafe-argument` caught this
// (bringing #267's type-aware linting online); this is the missing declaration.
interface ImportMetaEnv {
  /** Public origin serving uploaded media (client + server); see @qudito/image-astro's
   *  resolveMediaBase. Falls back to http://localhost:4444 in dev when unset. */
  readonly PUBLIC_QUDITO_MEDIA?: string
  /** The @qudito/api origin the contact block's form posts to. Under `astro dev` it falls back
   *  to http://localhost:4444; a production build without it renders contact forms as
   *  unavailable and warns once (see @qudito/blocks/contact-endpoint, #1248). */
  readonly PUBLIC_QUDITO_API_BASE?: string
  /** Captcha provider for the contact form ('turnstile' | 'recaptcha'; default turnstile). */
  readonly PUBLIC_CAPTCHA_PROVIDER?: string
  /** The captcha provider's public site key; unset = no captcha widget. */
  readonly PUBLIC_CAPTCHA_SITE_KEY?: string
  /** The @qudito/api origin the live-preview bridge polls. Falls back to
   *  http://localhost:4444 when unset (see preview/preview.astro). */
  readonly QUDITO_API_URL?: string
  /** The running Astro command (`dev` | `build` | `preview` | `sync`), defined by the
   *  `qudito:astro-command-env` integration in astro.config.mjs. Unlike PROD it does not follow
   *  NODE_ENV. Undefined outside Astro's pipeline (plain vitest). */
  readonly QUDITO_ASTRO_COMMAND?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

// Vite alias (see astro.config.mjs) resolving repo-root `blocks/*.astro` bare-specifier imports
// to this app's collision-aware permalink map, without blocks importing site libs by relative
// path. Declared here (rather than inferred from the aliased file) because `tsc` never resolves
// bundler-only virtual/aliased specifiers on its own.
declare module 'qudito:permalinks' {
  export function permalinkMap(): Promise<Map<string, string>>
}

// Companion alias (see astro.config.mjs): the shared entry→PostRow projection for
// dynamic block renderers.
declare module 'qudito:post-row' {
  export function toPostRow(
    entry: { id: string; data: Record<string, unknown>; body?: string },
    urlPath?: string
  ): import('@qudito/core').PostRow
}

// Virtual module (see astro.config.mjs): the resolved qudito.config's declared collections, for
// block renderers that need a collection's human label.
declare module 'qudito:collections' {
  export const collections: ReadonlyArray<{
    name: string
    label: string
    labelPlural: string
  }>
}

// Virtual module (see integrations/theme-options.mjs): the active theme's option declaration,
// already validated by `parseThemeOptions` at config time.
declare module 'qudito:theme-options' {
  export const themeOptions: ReadonlyArray<import('@qudito/core').ThemeOption>
}
