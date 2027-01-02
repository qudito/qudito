import { useState } from 'react'
import type { ComponentType, ReactNode } from 'react'
import * as rtl from '@testing-library/react'
import type {
  RenderHookOptions,
  RenderHookResult,
  RenderOptions,
  RenderResult
} from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import { createQueryClient } from '../../src/lib/query'

// `@testing-library/react` with the query cache every admin screen expects around it. Each
// render gets a cache of its own, so nothing one test loaded can reach the next.
export * from '@testing-library/react'

function withQueryCache(Inner?: ComponentType<{ children: ReactNode }>) {
  return function QueryCacheWrapper({ children }: { children: ReactNode }) {
    const [client] = useState(createQueryClient)
    return (
      <QueryClientProvider client={client}>
        {Inner ? <Inner>{children}</Inner> : children}
      </QueryClientProvider>
    )
  }
}

export function render(
  ui: ReactNode,
  options: Omit<RenderOptions, 'queries'> = {}
): RenderResult {
  return rtl.render(ui, {
    ...options,
    wrapper: withQueryCache(options.wrapper as never)
  })
}

export function renderHook<Result, Props>(
  hook: (props: Props) => Result,
  options: Omit<RenderHookOptions<Props>, 'queries'> = {}
): RenderHookResult<Result, Props> {
  return rtl.renderHook(hook, {
    ...options,
    wrapper: withQueryCache(options.wrapper as never)
  })
}
