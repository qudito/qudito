import { createRouter } from '@tanstack/react-router'
import type { RouterHistory } from '@tanstack/react-router'
import type { JSX, ReactNode } from 'react'
import { routeTree } from './routes'
import { RouteFallback, ScreenLoadFailed } from './shell/RouteBoundary'
import { parseSearch, stringifySearch } from './search'

export interface AdminRouterOptions {
  /** Wraps every screen INSIDE the router, so providers and the sign-in gate can read the
   *  location and navigate. main.tsx passes the real stack; tests wrap their own. */
  InnerWrap?: (props: { children: ReactNode }) => JSX.Element
  /** Defaults to the browser's address bar. Tests pass a memory history. */
  history?: RouterHistory
}

/** How every route behaves unless it says otherwise. Shared with the tests' throwaway router
 *  (apps/admin/test/lib/router.tsx) so they run under the admin's real settings. */
export const routerDefaults = {
  parseSearch,
  stringifySearch,
  // The router wraps each screen in its own Suspense and error boundaries, inside ours. Without
  // these it would show a blank area while a lazy screen's chunk loads, and its own bare
  // "Something went wrong!" when the chunk never arrives, instead of the frames #597 added.
  defaultPendingComponent: RouteFallback,
  defaultErrorComponent: ScreenLoadFailed
}

export function createAdminRouter(options: AdminRouterOptions = {}) {
  return createRouter({
    routeTree,
    ...routerDefaults,
    ...options
  })
}

// Teaches `<Link>`, `navigate()` and the search/params hooks this app's real routes.
declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAdminRouter>
  }
}
