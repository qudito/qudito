import { useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from './api-fetch'

const apiBase = import.meta.env.VITE_QUDITO_API ?? ''

export interface CapFlags {
  imageProcessing: boolean
  writableMediaStore: boolean
  backgroundJobs: boolean
  /** #466: the server's git adapter implements the optional log/readFileAt
   *  capability — false hides the editor's History UI entirely (honest
   *  degradation on git-http/git-idb topologies; card #6). */
  history: boolean
}

/** #248 Task 5's auth capability block — mirrors apps/api/src/capabilities.ts's AuthCapabilities. */
export interface AuthCapabilities {
  enabled: boolean
  providers: ('github' | 'google')[]
  captcha: { provider: 'turnstile' | 'recaptcha'; siteKey: string } | null
  needsSetup: boolean
}

/** #364's email capability block — mirrors apps/api/src/capabilities.ts's EmailCapabilities.
 *  `deliverable` is false for dev/no-op transports (console) — the admin UI should only promise
 *  password-reset emails actually arrive when this is true. */
export interface EmailCapabilities {
  transport: string
  deliverable: boolean
}

/** Why `/api/capabilities` could not be read (#1165). Kept distinct from "the API reports this
 *  capability off": a consumer that sees `error` must not render a claim about the server's
 *  configuration, because it never learned what that configuration is.
 *  - `network` — the request never got an HTTP response (API stopped, restarting, offline)
 *  - `http` — the API answered with a non-2xx status (`status` carries it)
 *  - `malformed` — a 2xx whose body was not a JSON object */
export interface CapabilitiesError {
  kind: 'network' | 'http' | 'malformed'
  status?: number
}

/** Plain-words description of a capabilities failure, for screens that surface it. */
export function describeCapabilitiesError(error: CapabilitiesError): string {
  switch (error.kind) {
    case 'network':
      return "The Qudito API didn't respond. It may be stopped, restarting, or unreachable from this browser."
    case 'http':
      return `The Qudito API answered with an error (HTTP ${error.status ?? 'unknown'}).`
    case 'malformed':
      return "The Qudito API sent a response the admin couldn't read."
  }
}

type CapabilitiesOutcome =
  { ok: true; data: CapabilitiesBody } | { ok: false; error: CapabilitiesError }

/** Never rejects: a failure is an answer here (apps/admin/test/use-capabilities.test.tsx covers
 *  network, non-2xx and malformed-body cases), so a retry keeps the last failure on screen
 *  while it runs instead of flashing back to "loading". */
async function fetchCapabilities(): Promise<CapabilitiesOutcome> {
  let res: Response
  try {
    res = await apiFetch(`${apiBase}/api/capabilities`)
  } catch {
    return { ok: false, error: { kind: 'network' } }
  }
  if (!res.ok) return { ok: false, error: { kind: 'http', status: res.status } }
  let body: unknown
  try {
    body = await res.json()
  } catch {
    body = undefined
  }
  return typeof body === 'object' && body !== null && !Array.isArray(body)
    ? { ok: true, data: body }
    : { ok: false, error: { kind: 'malformed' } }
}

export const CAPABILITIES_KEY = ['capabilities'] as const

/** What the server can do. Every caller shares one request and one answer.
 *
 *  `needsSetup` is NOT boot-time-static — it flips from true to false the moment first-run setup
 *  or an invite creates a user. So `refetch` matters: SessionGate re-runs it on sign-out,
 *  otherwise a stale `needsSetup:true` cached when the instance had 0 users would route a
 *  signed-out admin to the SetupScreen instead of the LoginScreen (UAT 2026-07-05). Overlapping
 *  reads are safe: a newer one cancels the older, so a slow old answer can't win
 *  (apps/admin/test/use-capabilities.test.tsx). */
export function useCapabilities() {
  const { data: outcome, refetch: refetchQuery } = useQuery({
    queryKey: CAPABILITIES_KEY,
    queryFn: fetchCapabilities,
    // ApiUnreachable schedules its next automatic attempt when it gets a FRESH error object, and
    // by default an equal answer would keep the old object and stop the retries.
    // Enforced by apps/admin/test/session-gate.test.tsx ("retries automatically with backoff").
    structuralSharing: false,
    // A failed re-read here swaps the sign-in form for the can't-reach screen, so never start
    // one just because the tab regained focus: someone may be typing a password.
    refetchOnWindowFocus: false
  })
  const queryClient = useQueryClient()
  const refetch = useCallback(async () => {
    // Drop a first read that is still hanging; refetching alone would wait for it.
    await queryClient.cancelQueries({ queryKey: CAPABILITIES_KEY })
    await refetchQuery()
  }, [queryClient, refetchQuery])

  const body = outcome?.ok ? outcome.data : undefined
  return {
    caps: body?.capabilities ?? null,
    auth: body?.auth ?? null,
    email: body?.email ?? null,
    mode: body?.mode ?? null,
    error: outcome && !outcome.ok ? outcome.error : null,
    loading: outcome === undefined,
    refetch
  }
}

interface CapabilitiesBody {
  capabilities?: CapFlags
  auth?: AuthCapabilities
  email?: EmailCapabilities
  mode?: string
}
