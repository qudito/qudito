import { createContext, useCallback, useContext, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { apiFetch } from '@/lib/api-fetch'
import { BUILT_IN_COLLECTIONS } from './collections'
import type { CollectionDescriptor } from './collections'

const apiBase = import.meta.env.VITE_QUDITO_API ?? ''

// Function-property syntax (not method syntax): consumers destructure `reload`; method
// syntax trips unbound-method at every call site. Same reason as taxonomy-store.tsx.
export interface CollectionsContextValue {
  /** The site's declared collections. The two built-ins stand in until a read succeeds, so
   *  no consumer ever renders an empty content sidebar; a later failed read keeps the last
   *  set it got. */
  collections: CollectionDescriptor[]
  /** True until the first read settles — loading is not the same as "only the built-ins". */
  loading: boolean
  /** True when the LAST read rejected, so `collections` may not be the site's real set. Lets a consumer tell "this site declares only post/page"
   *  from "we could not find out" (§4 row 22).
   *  Enforced by apps/admin/test/collections-store.test.tsx. */
  failed: boolean
  /** Re-run the read. The retry the `failed` flag owes the user — nothing else re-reads
   *  the collection set, so a transient failure would otherwise last until a full reload. */
  reload: () => Promise<void>
}

/** Exported so a test can render a consumer against a chosen collection set without stubbing
 *  the network. The provider above is still the only production writer.
 */
export const CollectionsContext = createContext<CollectionsContextValue | null>(
  null
)

async function fetchCollections(): Promise<CollectionDescriptor[]> {
  const res = await apiFetch(`${apiBase}/api/collections`)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = (await res.json()) as { collections?: CollectionDescriptor[] }
  // An empty array is a real answer only if the server sent one; a malformed body
  // is a failure rather than a blank sidebar.
  if (!Array.isArray(data.collections)) throw new Error('malformed response')
  return data.collections
}

export function CollectionsProvider({ children }: { children: ReactNode }) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['collections'],
    queryFn: fetchCollections
  })
  const reload = useCallback(async () => {
    await refetch()
  }, [refetch])

  const value = useMemo(
    () => ({
      collections: data ?? BUILT_IN_COLLECTIONS,
      loading: isLoading,
      failed: isError,
      reload
    }),
    [data, isLoading, isError, reload]
  )
  return (
    <CollectionsContext.Provider value={value}>
      {children}
    </CollectionsContext.Provider>
  )
}

/** The site's declared collections. Outside the provider (tests, isolated stories) this
 *  degrades to the built-ins rather than throwing, because every consumer only ever needs
 *  a list to render — a hard throw here would take down screens that work fine on
 *  post/page alone. */
export function useCollections(): CollectionsContextValue {
  return (
    useContext(CollectionsContext) ?? {
      collections: BUILT_IN_COLLECTIONS,
      loading: false,
      failed: false,
      reload: () => Promise.resolve()
    }
  )
}
