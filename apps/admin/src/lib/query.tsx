import { useEffect, useEffectEvent, useState } from 'react'
import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

/** One cache for everything the admin READS. A screen asks with `useQuery` and gets loading,
 *  error and retry for free; two screens asking for the same key share one request; and
 *  coming back to the tab re-reads what is on screen.
 *
 *  Forms that hold unsaved edits (the editor, Settings, Appearance) load their own starting
 *  values instead: a background re-read must never touch what someone is typing. */
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // The default pauses every request while the browser says it is offline, without an
        // error: an eternal skeleton. The API is often on this same machine and the browser's
        // own database needs no network, so always try and let a real failure show.
        // Enforced by apps/admin/test/query.test.tsx.
        networkMode: 'always',
        // Show a failure straight away with its "Try again", rather than after several silent
        // attempts and a growing wait.
        retry: false
      },
      mutations: { networkMode: 'always' }
    }
  })
}

/** Holds everything one signed-in person has loaded. SessionGate keys this by user id, so the
 *  next person to sign in on this browser starts empty and never sees rows the last one was
 *  allowed to read. Enforced by apps/admin/test/query.test.tsx. */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createQueryClient)
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

const instanceIds = new WeakMap<object, number>()
let nextInstanceId = 0

/** A key part for data read THROUGH a service object (the content index, the submissions
 *  port). The service can be replaced while the admin runs, and rows read through the old
 *  one must not be served for the new one. */
export function instanceKey(service: object): number {
  let id = instanceIds.get(service)
  if (id === undefined) {
    id = nextInstanceId++
    instanceIds.set(service, id)
  }
  return id
}

/** Report a failed read once per failure, including a failed background re-read, which leaves
 *  the previous rows on screen and would otherwise go unnoticed. */
export function useQueryError(
  query: { error: unknown; errorUpdatedAt: number },
  report: (error: unknown) => void
) {
  const onError = useEffectEvent(report)
  const { error, errorUpdatedAt } = query
  useEffect(() => {
    if (error) onError(error)
  }, [error, errorUpdatedAt])
}
