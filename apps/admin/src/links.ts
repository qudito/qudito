import { linkOptions } from '@tanstack/react-router'
import type { EntryRef } from '@qudito/core'
import { NEW_SLUG } from './editor/new-entry'

/** The admin's links that take a parameter, in one place. Each returns what `<Link>` and
 *  `navigate()` both accept, so a route that is renamed in routes.tsx fails typecheck here
 *  instead of leaving a dead link. */

export const entryLink = ({ collection, locale, slug }: EntryRef) =>
  linkOptions({
    to: '/edit/$collection/$locale/$slug',
    params: { collection, locale, slug }
  })

/** A blank entry. Nothing is saved until the first edit gives it a real slug. */
export const newEntryLink = (collection: string) =>
  entryLink({ collection, locale: 'en', slug: NEW_SLUG })

/** A collection's list. `post` and `page` keep the addresses they had before collections
 *  could be declared (#253), so existing bookmarks still work; the rest share one route.
 *  Enforced by apps/admin/test/links.test.tsx. */
export const collectionLink = (name: string) => {
  if (name === 'post') return linkOptions({ to: '/posts' })
  if (name === 'page') return linkOptions({ to: '/pages' })
  return linkOptions({
    to: '/content/$collection',
    params: { collection: name }
  })
}
