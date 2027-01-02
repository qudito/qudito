import { isIndexStatusFilter } from '@qudito/core'
import type { IndexStatusFilter, SortKey } from '@qudito/core'

/** What each list screen keeps in the URL, so a filtered view can be shared and survives
 *  a reload. routes.tsx runs these on every visit (`validateSearch`), which is also what
 *  makes `<Link search>` and `navigate({ search })` type-checked: a misspelled filter name
 *  or value is a compile error, not a link that silently shows everything.
 *
 *  Junk falls back to "no filter" rather than to an empty list the toolbar can't explain
 *  (#576, #577, #579) — enforced by apps/admin/test/search.test.ts. */

type RawSearch = Record<string, unknown>

/** A non-empty string param, or undefined. A repeated param (`?q=a&q=b`) uses the first,
 *  as URLSearchParams.get does. */
function text(raw: RawSearch, key: string): string | undefined {
  const value: unknown = Array.isArray(raw[key]) ? raw[key][0] : raw[key]
  return typeof value === 'string' && value !== '' ? value : undefined
}

function oneOf<T extends string>(
  value: string | undefined,
  allowed: readonly T[]
): T | undefined {
  return allowed.find((a) => a === value)
}

const SORT_KEYS = [
  'updatedAt',
  'title',
  'status',
  'locale'
] as const satisfies readonly SortKey[]

export type ContentSort = `${SortKey}-${'asc' | 'desc'}`

const CONTENT_SORTS: readonly ContentSort[] = SORT_KEYS.flatMap(
  (key) => [`${key}-asc`, `${key}-desc`] as const
)

export interface ContentListSearch {
  q?: string
  status?: IndexStatusFilter
  locale?: string
  category?: string
  tag?: string
  featured?: 'has' | 'none'
  seo?: 'custom' | 'none'
  sort?: ContentSort
}

export function contentListSearch(raw: RawSearch): ContentListSearch {
  const status = text(raw, 'status')
  return {
    q: text(raw, 'q'),
    status: status && isIndexStatusFilter(status) ? status : undefined,
    locale: text(raw, 'locale'),
    category: text(raw, 'category'),
    tag: text(raw, 'tag'),
    featured: oneOf(text(raw, 'featured'), ['has', 'none']),
    seo: oneOf(text(raw, 'seo'), ['custom', 'none']),
    sort: oneOf(text(raw, 'sort'), CONTENT_SORTS)
  }
}

/** Newest edits first when the URL names no sort. */
export function parseContentSort(sort: ContentSort | undefined): {
  key: SortKey
  dir: 'asc' | 'desc'
} {
  if (!sort) return { key: 'updatedAt', dir: 'desc' }
  const [key, dir] = sort.split('-') as [SortKey, 'asc' | 'desc']
  return { key, dir }
}

export interface MediaSearch {
  q?: string
  type?: string
  sort?: string
}

/** `type` and `sort` stay plain strings: the media browser owns those two lists and
 *  already falls back when a value isn't on them. */
export function mediaSearch(raw: RawSearch): MediaSearch {
  return {
    q: text(raw, 'q'),
    type: text(raw, 'type'),
    sort: text(raw, 'sort')
  }
}

export interface FormsSearch {
  form?: string
  read?: 'true' | 'false'
  q?: string
}

export function formsSearch(raw: RawSearch): FormsSearch {
  return {
    form: text(raw, 'form'),
    read: oneOf(text(raw, 'read'), ['true', 'false']),
    q: text(raw, 'q')
  }
}

/** The router's default reader JSON-parses every param, so a search for `123` comes back
 *  as a number and a search for `true` as a boolean. Every param here is text, and links
 *  shared before the router changed must keep working, so read and write plain query
 *  strings — enforced by apps/admin/test/search.test.ts. */
export function parseSearch(searchStr: string): RawSearch {
  const params = new URLSearchParams(searchStr)
  const out: RawSearch = {}
  for (const key of new Set(params.keys())) {
    const all = params.getAll(key)
    out[key] = all.length > 1 ? all : all[0]
  }
  return out
}

export function stringifySearch(search: RawSearch): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(search)) {
    for (const v of Array.isArray(value) ? value : [value]) {
      if (v !== undefined && v !== null) params.append(key, String(v))
    }
  }
  const out = params.toString()
  return out ? `?${out}` : ''
}
