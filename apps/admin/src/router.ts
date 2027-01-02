import { createRouter } from '@tanstack/react-router'
import type { RouterHistory } from '@tanstack/react-router'
import type { JSX, ReactNode } from 'react'
import { routeTree } from './routes'
import { RouteFallback } from './shell/RouteBoundary'
import { parseSearch, stringifySearch } from './search'

export interface AdminRouterOptions {
  /** Wraps every screen INSIDE the router, so providers and the sign-in gate can read the
   *  location and navigate. main.tsx passes the real stack; tests wrap their own. */
  InnerWrap?: (props: { children: ReactNode }) => JSX.Element
  /** Defaults to the browser's address bar. Tests pass a memory history. */
  history?: RouterHistory
}

export function createAdminRouter(options: AdminRouterOptions = {}) {
  return createRouter({
    routeTree,
    parseSearch,
    stringifySearch,
    // The router wraps each screen in its own Suspense boundary. Without this it would
    // show a blank area while a lazy screen's chunk loads, instead of the frame #597 added.
    defaultPendingComponent: RouteFallback,
    ...options
  })
}

// Teaches `<Link>`, `navigate()` and the search/params hooks this app's real routes.
declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAdminRouter>
  }
}
