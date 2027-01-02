import { Outlet } from '@tanstack/react-router'
import { AppShell } from './shell/AppShell'
import { RouteBoundary } from './shell/RouteBoundary'

/** The frame around every screen: sidebar, command palette, and one error boundary. The
 *  router renders it once and swaps the screen inside it (see routes.tsx). */
export function App() {
  return (
    <AppShell>
      <RouteBoundary>
        <Outlet />
      </RouteBoundary>
    </AppShell>
  )
}
