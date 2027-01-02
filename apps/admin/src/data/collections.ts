import type { ResolvedControl } from '@qudito/core'
/** Pure helpers over the declared collection set (#253 increment C). Kept out of the
 *  provider so they can be unit-tested without React — see
 *  apps/admin/test/collections.test.ts. */

export interface CollectionDescriptor {
  name: string
  label: string
  labelPlural: string
  taxonomies: string[]
  /** The collection's declared frontmatter fields, projected into renderable controls by the
   *  API (#1125). Absent when the collection declares none. */
  fields?: ResolvedControl[]
  /** Present instead of `fields` when the collection DOES declare a schema the server could
   *  not project (e.g. an array field with no control hint). Kept apart from "no fields" so
   *  the editor is told the difference rather than shown an empty form (§4 #22). */
  fieldsError?: string
}

/** What the admin assumes before `/api/collections` answers, and what it falls back to if
 *  that read fails. Mirrors `DEFAULT_COLLECTIONS` in packages/core and the API's
 *  FALLBACK_CONFIG, so an offline or degraded admin still shows the two built-ins rather
 *  than an empty sidebar. */
export const BUILT_IN_COLLECTIONS: CollectionDescriptor[] = [
  {
    name: 'post',
    label: 'Post',
    labelPlural: 'Posts',
    taxonomies: ['category', 'tag']
  },
  { name: 'page', label: 'Page', labelPlural: 'Pages', taxonomies: [] }
]

/** Collections with their own addresses, `/posts` and `/pages`, which predate declared
 *  collections (#253) — see collectionLink in links.ts. */
const OWN_ROUTES = ['post', 'page']

/** Collections that need a generic `/content/$collection` route — i.e. everything the
 *  admin does not already have a hand-written screen route for. */
export function dynamicCollections(
  collections: CollectionDescriptor[]
): CollectionDescriptor[] {
  return collections.filter((c) => !OWN_ROUTES.includes(c.name))
}

export function findCollection(
  collections: CollectionDescriptor[],
  name: string | undefined
): CollectionDescriptor | undefined {
  return name === undefined
    ? undefined
    : collections.find((c) => c.name === name)
}

/** Does this collection participate in the given taxonomy? Replaces the hardcoded
 *  `collection === 'post'` check the MetaPanel carried, per the generalize-HERE note it
 *  left behind. An unknown collection participates in nothing — fail closed, so a
 *  taxonomy field is never offered for a type that never declared it. */
export function collectionHasTaxonomy(
  collections: CollectionDescriptor[],
  name: string,
  taxonomy: 'category' | 'tag'
): boolean {
  return (
    findCollection(collections, name)?.taxonomies.includes(taxonomy) ?? false
  )
}
