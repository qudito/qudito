import { createContext, useContext, useState } from 'react'
import type { ReactNode } from 'react'
import {
  Matches,
  RouterContextProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter
} from '@tanstack/react-router'
import { createAdminRouter } from '../../src/router'
import { parseSearch, stringifySearch } from '../../src/search'

// Renders the matching route, wherever a test puts it inside its providers.
export { Matches }

/** The latest `routes` prop, so re-rendering a test with new elements reaches the screen. */
const RouteElements = createContext<Record<string, ReactNode>>({})

/** A throwaway router around a component under test. `children` render straight away, at
 *  any address, which is all a component with links in it needs.
 *
 *  A component that reads its own route's params or search needs that route: pass it in
 *  `routes`, keyed by its path in src/routes.tsx, and put `<Matches />` in `children` where
 *  it should appear. Routes appear a tick later, so look for them with `findBy`. For the
 *  admin's real routes use AdminTestRouter. */
export function TestRouter({
  initialEntries = ['/'],
  routes = {},
  children
}: {
  initialEntries?: string[]
  routes?: Record<string, ReactNode>
  children: ReactNode
}) {
  const [router] = useState(() => {
    const root = createRootRoute()
    return createRouter({
      routeTree: root.addChildren(
        Object.keys({ $: null, ...routes }).map((path) =>
          createRoute({
            getParentRoute: () => root,
            path,
            component: function RouteElement() {
              return useContext(RouteElements)[path] ?? null
            }
          })
        )
      ),
      parseSearch,
      stringifySearch,
      history: createMemoryHistory({ initialEntries })
    })
  })
  return (
    <RouteElements.Provider value={routes}>
      {/* The registered router type is the admin's; this one is deliberately smaller. */}
      <RouterContextProvider router={router as never}>
        {children}
      </RouterContextProvider>
    </RouteElements.Provider>
  )
}

/** The admin's real routes at `initialEntries`. Put `<Matches />` in `children` where the
 *  app should render, inside whatever providers the test needs. */
export function AdminTestRouter({
  initialEntries = ['/'],
  children
}: {
  initialEntries?: string[]
  children: ReactNode
}) {
  const [router] = useState(() =>
    createAdminRouter({ history: createMemoryHistory({ initialEntries }) })
  )
  return (
    <RouterContextProvider router={router}>{children}</RouterContextProvider>
  )
}
