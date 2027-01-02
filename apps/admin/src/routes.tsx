import { lazy } from 'react'
import type { ReactNode } from 'react'
import { createRootRoute, createRoute, redirect } from '@tanstack/react-router'
import { App } from './app'
import { Placeholder } from './screens/Placeholder'
import { ContentList } from './screens/ContentList'
import { CollectionList } from './screens/CollectionList'
import { Dashboard } from './screens/Dashboard'
import { Redirect } from './shell/Redirect'
import { useCan } from './auth/actor'
import { contentListSearch, formsSearch, mediaSearch } from './search'
import type { Action } from '@qudito/core'

// Route-level code splitting (#597). The admin shipped as ONE 622 kB-gzipped chunk:
// the whole Tiptap + Markdoc + day-picker editor stack downloaded before the
// dashboard could paint, for every visit, even a visit that never opens an entry.
// Everything below the landing surface (dashboard + the content lists reachable from
// it) is therefore a dynamic import, using the same `lazy()` pattern the DEV-only
// demo panel already used. `RouteBoundary` (one Suspense + error boundary around the
// whole outlet) supplies the loading frame and the honest chunk-load failure state —
// this is a pure load optimization, no route behaves differently.
//
// Eager on purpose: AppShell, Dashboard and ContentList are the first paint and the
// navigation the user makes next; splitting those would trade bytes for a spinner on
// the hottest path.
const Appearance = lazy(() =>
  import('./screens/Appearance').then((m) => ({ default: m.Appearance }))
)
const EditorScreen = lazy(() =>
  import('./editor/EditorScreen').then((m) => ({ default: m.EditorScreen }))
)
const Media = lazy(() =>
  import('./screens/Media').then((m) => ({ default: m.Media }))
)
const Taxonomies = lazy(() =>
  import('./screens/taxonomies/Taxonomies').then((m) => ({
    default: m.Taxonomies
  }))
)
const FormsInbox = lazy(() =>
  import('./screens/FormsInbox').then((m) => ({ default: m.FormsInbox }))
)
const Settings = lazy(() =>
  import('./screens/settings/Settings').then((m) => ({ default: m.Settings }))
)
const SiteHealth = lazy(() =>
  import('./screens/SiteHealth').then((m) => ({ default: m.SiteHealth }))
)
const UsersScreen = lazy(() =>
  import('./screens/users/UsersScreen').then((m) => ({
    default: m.UsersScreen
  }))
)

// Demo Data panel (#513): DEV-ONLY — the ternary makes the dynamic import
// unreachable in production, so Vite/Rollup dead-code-eliminates the whole
// screen (verified by grepping the production bundle; same gating idea as the
// old floating dev-reset button this panel absorbs, #492). Lazy so even dev
// builds only load it when visited.
const DemoDataScreen = import.meta.env.DEV
  ? lazy(() =>
      import('./screens/demo/DemoDataScreen').then((m) => ({
        default: m.DemoDataScreen
      }))
    )
  : null

/** Route-level defense-in-depth (#362): the sidebar already hides nav items an actor lacks the
 *  capability for (AppSidebar), but a direct URL visit must be re-checked here too. Falls back to
 *  the dashboard rather than rendering a gated screen. The server re-enforces every underlying API
 *  call regardless — this is UX, not the security boundary. */
function RequireCan({
  action,
  children
}: {
  action: Action
  children: ReactNode
}) {
  const can = useCan()
  if (!can(action)) return <Redirect to="/dashboard" />
  return <>{children}</>
}

const rootRoute = createRootRoute({
  component: App,
  notFoundComponent: () => <Placeholder title="Page not found" />
})

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => redirect({ to: '/dashboard', replace: true, throw: true })
})

const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/dashboard',
  component: Dashboard
})

const postsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/posts',
  validateSearch: contentListSearch,
  component: () => <ContentList collection="post" title="Posts" />
})

const pagesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/pages',
  validateSearch: contentListSearch,
  component: () => <ContentList collection="page" title="Pages" />
})

// Cross-collection list (#604). Where the dashboard's Live/Staged/Drafts tiles land: they
// count post + page, so /posts could never show what they counted. Same screen, no
// collection scope.
const contentRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/content',
  validateSearch: contentListSearch,
  component: () => <ContentList title="All content" />
})

// Every collection declared in qudito.config (#253). post/page keep the two routes above so
// existing links keep resolving.
const collectionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/content/$collection',
  validateSearch: contentListSearch,
  component: CollectionList
})

const taxonomiesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/taxonomies',
  component: Taxonomies
})

const categoriesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/categories',
  beforeLoad: () => redirect({ to: '/taxonomies', replace: true, throw: true })
})

const mediaRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/media',
  validateSearch: mediaSearch,
  component: Media
})

const formsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/forms',
  validateSearch: formsSearch,
  component: () => (
    <RequireCan action="forms.view">
      <FormsInbox />
    </RequireCan>
  )
})

const appearanceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/appearance',
  component: () => (
    <RequireCan action="theme.manage">
      <Appearance />
    </RequireCan>
  )
})

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  component: () => (
    <RequireCan action="settings.view">
      <Settings />
    </RequireCan>
  )
})

const usersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/users',
  component: () => (
    <RequireCan action="users.view">
      <UsersScreen />
    </RequireCan>
  )
})

const healthRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/health',
  component: () => (
    <RequireCan action="sitehealth.view">
      <SiteHealth />
    </RequireCan>
  )
})

// No `remountDeps` here, on purpose: the editor changes its own slug when a new entry is
// first saved, and remounting then would drop focus and the save in flight (#549, #597).
// Enforced by apps/admin/test/router.test.tsx and test-browser/lazy-route-autosave.test.tsx.
const editorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/edit/$collection/$locale/$slug',
  component: EditorScreen
})

// Registered in every build so its link type-checks; outside dev builds the screen doesn't
// exist (see DemoDataScreen above) and the address reads as not found.
const demoDataRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/demo-data',
  component: () =>
    DemoDataScreen === null ? (
      <Placeholder title="Page not found" />
    ) : (
      // users.delete = the admin-only action seeding honestly maps to
      // (it creates and hard-deletes accounts); the server enforces
      // the same action on every /api/demo route.
      <RequireCan action="users.delete">
        <DemoDataScreen />
      </RequireCan>
    )
})

export const routeTree = rootRoute.addChildren([
  indexRoute,
  dashboardRoute,
  postsRoute,
  pagesRoute,
  contentRoute,
  collectionRoute,
  taxonomiesRoute,
  categoriesRoute,
  mediaRoute,
  formsRoute,
  appearanceRoute,
  settingsRoute,
  usersRoute,
  healthRoute,
  editorRoute,
  demoDataRoute
])
