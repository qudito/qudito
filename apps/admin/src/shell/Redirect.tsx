import { memo } from 'react'
import { Navigate } from '@tanstack/react-router'

/** Send the visitor to another screen, replacing the current address. Use this instead of
 *  rendering `<Navigate>` from a component that can re-render: `<Navigate>` goes again every time
 *  it is given new props, and a redirect itself re-renders everything under SessionGate, so the
 *  page would restart the same redirect forever and lock up. `memo` keeps the props the same
 *  object until `to` changes. Enforced by apps/admin/test/router.test.tsx ("finishes sending an
 *  author away") and e2e/specs/auth-role-gate.spec.ts. */
export const Redirect = memo(function Redirect({
  to
}: {
  to: '/' | '/dashboard' | '/content'
}) {
  return <Navigate to={to} replace />
})
