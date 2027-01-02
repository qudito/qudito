import { useParams } from '@tanstack/react-router'
import { ContentList } from './ContentList'
import { useCollections } from '@/data/collections-store'
import { findCollection } from '@/data/collections'
import { Redirect } from '../shell/Redirect'

/** Route element for `/content/$collection` — the zero-config list screen every DECLARED
 *  collection gets without hand-written routing (#253 increment C). `post` and `page` keep
 *  their own routes for URL stability; everything from qudito.config lands here.
 *
 *  An unknown `$collection` redirects to the cross-collection list rather than rendering an
 *  empty table under a made-up heading. While the collection set is still loading we render
 *  nothing instead of redirecting — otherwise a direct visit to a valid URL would bounce
 *  before the answer arrived. */
export function CollectionList() {
  const { collection } = useParams({ from: '/content/$collection' })
  const { collections, loading } = useCollections()
  const declared = findCollection(collections, collection)

  if (declared === undefined) {
    return loading ? null : <Redirect to="/content" />
  }
  return <ContentList collection={declared.name} title={declared.labelPlural} />
}
