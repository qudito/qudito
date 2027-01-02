import { useState } from 'react'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { focusManager, onlineManager, useQuery } from '@tanstack/react-query'
import * as rtl from '@testing-library/react'
import { act, cleanup, fireEvent, render, screen, waitFor } from './lib/render'
import { Matches, TestRouter } from './lib/router'
import type { ContentRow, IndexService } from '@qudito/core'
import { createMemoryGitPort } from '@qudito/git-memory'
import { createMemoryDataPort } from '@qudito/db-memory'
import { ServicesProvider, servicesFor } from '../src/data/store'
import { DeployProvider } from '../src/deploy/deploy'
import { IndexProvider } from '../src/data/index-store'
import { TaxonomyProvider } from '../src/data/taxonomy-store'
import { NotificationProvider } from '../src/ui/notify'
import { ActorProvider } from '../src/auth/actor'
import { SessionGate } from '../src/auth/SessionGate'
import { authClient } from '../src/auth/auth-client'
import { QueryProvider, instanceKey, useQueryError } from '../src/lib/query'
import { useCapabilities } from '../src/lib/useCapabilities'
import { ContentList } from '../src/screens/ContentList'

vi.mock('../src/auth/auth-client', () => ({
  authClient: { useSession: vi.fn(), signOut: vi.fn() }
}))

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  onlineManager.setOnline(true)
  focusManager.setFocused(undefined)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the shared query cache', () => {
  it('still tries while the browser says it is offline, so a failure shows instead of an endless skeleton', async () => {
    onlineManager.setOnline(false)
    function Probe() {
      const q = useQuery({
        queryKey: ['x'],
        queryFn: () => Promise.reject(new Error('down'))
      })
      return <p>{q.isError ? 'failed' : 'loading'}</p>
    }
    render(<Probe />)
    expect(await screen.findByText('failed')).toBeInTheDocument()
  })

  it('reports every failed read once, including a repeat of the same failure', async () => {
    const report = vi.fn()
    const err = new Error('same object each time')
    function Probe() {
      const [, rerender] = useState(0)
      const q = useQuery({
        queryKey: ['x'],
        queryFn: () => Promise.reject(err)
      })
      useQueryError(q, report)
      return (
        <>
          <button onClick={() => void q.refetch()}>again</button>
          <button onClick={() => rerender((n) => n + 1)}>rerender</button>
        </>
      )
    }
    render(<Probe />)
    await waitFor(() => expect(report).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByText('rerender'))
    expect(report).toHaveBeenCalledTimes(1)
    await new Promise((r) => setTimeout(r, 5)) // a failure is told apart by its time
    fireEvent.click(screen.getByText('again'))
    await waitFor(() => expect(report).toHaveBeenCalledTimes(2))
  })

  it('gives each service object its own key, and the same object the same one', () => {
    const a = {}
    const b = {}
    expect(instanceKey(a)).toBe(instanceKey(a))
    expect(instanceKey(a)).not.toBe(instanceKey(b))
  })

  it('asks for capabilities once however many parts of the screen need them', async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ mode: 'local' }))
    )
    vi.stubGlobal('fetch', fetchMock)
    const Probe = () => <p>{useCapabilities().mode}</p>
    render(
      <>
        <Probe />
        <Probe />
        <Probe />
      </>
    )
    expect(await screen.findAllByText('local')).toHaveLength(3)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('never shows the next person to sign in what the last one loaded', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ auth: {} })))
    )
    const signIn = (id: string) =>
      vi.mocked(authClient.useSession).mockReturnValue({
        data: { user: { id, role: 'admin' } },
        isPending: false,
        refetch: vi.fn()
      } as never)
    let answer: () => Promise<string> = async () => 'rows for ada'
    function Rows() {
      const { data } = useQuery({
        queryKey: ['rows'],
        queryFn: () => answer()
      })
      return <p>{data ?? 'nothing yet'}</p>
    }
    const app = () => (
      <QueryProvider>
        <TestRouter>
          <SessionGate>
            <Rows />
          </SessionGate>
        </TestRouter>
      </QueryProvider>
    )
    signIn('ada')
    const { rerender } = rtl.render(app())
    expect(await screen.findByText('rows for ada')).toBeInTheDocument()
    signIn('grace')
    answer = () => new Promise(() => {})
    rerender(app())
    expect(await screen.findByText('nothing yet')).toBeInTheDocument()
    expect(screen.queryByText('rows for ada')).toBeNull()
  })
})

describe('ContentList reads', () => {
  const row = (title: string): ContentRow =>
    ({
      ref: { collection: 'post', locale: 'en', slug: title.toLowerCase() },
      title,
      categories: [],
      tags: [],
      lifecycle: { state: 'draft' }
    }) as unknown as ContentRow

  function renderList(query: IndexService['query']) {
    const index = {
      ensureBuilt: async () => {},
      reindexAfterDeploy: async () => {},
      distinctLocales: async () => ['en'],
      categoryCounts: async () => ({}),
      tagCounts: async () => ({}),
      query
    } as unknown as IndexService
    render(
      <TestRouter
        initialEntries={['/posts']}
        routes={{ $: <ContentList collection="post" title="Posts" /> }}
      >
        <ServicesProvider
          services={servicesFor(createMemoryDataPort(), createMemoryGitPort())}
        >
          <DeployProvider enabled={false}>
            <IndexProvider service={index}>
              <TaxonomyProvider>
                <ActorProvider>
                  <NotificationProvider>
                    <Matches />
                  </NotificationProvider>
                </ActorProvider>
              </TaxonomyProvider>
            </IndexProvider>
          </DeployProvider>
        </ServicesProvider>
      </TestRouter>
    )
  }

  it('a failed first read offers Try again, not an endless "Loading…" or "No posts yet"', async () => {
    let down = true
    renderList(async () => {
      if (down) throw new Error('index unavailable')
      return { rows: [row('Alpha')], total: 1 }
    })
    const retry = await screen.findByRole('button', { name: /try again/i })
    expect(screen.queryByText('Loading…')).toBeNull()
    expect(screen.queryByText(/no posts yet/i)).toBeNull()
    down = false
    fireEvent.click(retry)
    expect(await screen.findByText('Alpha')).toBeInTheDocument()
  })

  it('re-reads when you come back to the tab', async () => {
    let rows = [row('Alpha')]
    renderList(async () => ({ rows, total: rows.length }))
    expect(await screen.findByText('Alpha')).toBeInTheDocument()
    rows = [row('Alpha'), row('Beta')]
    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })
    expect(await screen.findByText('Beta')).toBeInTheDocument()
  })
})
