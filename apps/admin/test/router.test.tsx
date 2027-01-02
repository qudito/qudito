import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from './lib/render'
import { useLocation, useNavigate } from '@tanstack/react-router'
import { Fragment, lazy } from 'react'
import type { ComponentType, ReactNode } from 'react'
import type { Actor } from '@qudito/core'
import { createMemoryDataPort } from '@qudito/db-memory'
import { createMemoryGitPort } from '@qudito/git-memory'
import { AdminTestRouter, Matches, TestRouter } from './lib/router'
import { ActorProvider } from '../src/auth/actor'
import { ServicesProvider, servicesFor } from '../src/data/store'
import { DeployProvider } from '../src/deploy/deploy'
import { IndexProvider } from '../src/data/index-store'
import { AppMediaIndexProvider } from '../src/data/media-index-store'
import { TaxonomyProvider } from '../src/data/taxonomy-store'
import { TagsProvider } from '../src/data/tags-store'
import { NotificationProvider } from '../src/ui/notify'
import { CommandRegistryProvider } from '../src/command/registry'
import { SettingsProvider } from '../src/data/settings-store'
import { TooltipProvider } from '../src/components/ui/tooltip'
import { entryLink } from '../src/links'

// The real route tree, driven end to end. Screen-level tests mount one component at a time,
// so these cover what only exists once the routes are joined up.

const ADMIN: Actor = { id: 'u1', role: 'admin' }
const AUTHOR: Actor = { id: 'u2', role: 'author' }

beforeEach(() => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
    Response.json({ users: [], submissions: [], forms: [], items: [] })
  )
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function LocationProbe() {
  const { pathname, searchStr } = useLocation()
  return <output data-testid="url">{pathname + searchStr}</output>
}
const url = () => screen.getByTestId('url').textContent

function renderAt(
  path: string,
  actor: Actor = ADMIN,
  extra?: ReactNode,
  Session: ComponentType<{ children: ReactNode }> = Fragment
) {
  const services = servicesFor(createMemoryDataPort(), createMemoryGitPort())
  return render(
    <TooltipProvider>
      <AdminTestRouter initialEntries={[path]}>
        <ActorProvider actor={actor}>
          <Session>
            <ServicesProvider services={services}>
              <NotificationProvider>
                <DeployProvider>
                  <IndexProvider>
                    <AppMediaIndexProvider>
                      <TaxonomyProvider>
                        <TagsProvider>
                          <CommandRegistryProvider>
                            <SettingsProvider>
                              <LocationProbe />
                              {extra}
                              <Matches />
                            </SettingsProvider>
                          </CommandRegistryProvider>
                        </TagsProvider>
                      </TaxonomyProvider>
                    </AppMediaIndexProvider>
                  </IndexProvider>
                </DeployProvider>
              </NotificationProvider>
            </ServicesProvider>
          </Session>
        </ActorProvider>
      </AdminTestRouter>
    </TooltipProvider>
  )
}

describe('admin routes', () => {
  it.each([
    ['/dashboard', /./],
    ['/posts', /^Posts/],
    ['/pages', /^Pages/],
    ['/content', /^All content/],
    ['/taxonomies', /^Taxonomies/],
    ['/media', /^Media/],
    ['/forms', /^Forms/],
    ['/appearance', /^Appearance/],
    ['/settings', /^Settings/],
    ['/users', /Users & Roles/],
    ['/health', /Site Health/]
  ])('%s shows its screen', async (path, heading) => {
    renderAt(path)
    expect(
      await screen.findByRole(
        'heading',
        { name: heading, level: 1 },
        { timeout: 5000 }
      )
    ).toBeInTheDocument()
    expect(url()).toBe(path)
  })

  it.each([
    ['/', '/dashboard'],
    ['/categories', '/taxonomies'],
    ['/content/never-declared', '/content']
  ])('%s goes to %s', async (from, to) => {
    renderAt(from)
    await waitFor(() => expect(url()).toBe(to))
  })

  it('says so when a page does not exist, and keeps the sidebar', async () => {
    renderAt('/no-such-screen')
    expect(await screen.findByText('Page not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Posts' })).toBeInTheDocument()
  })

  it.each(['/users', '/settings', '/appearance', '/health', '/forms'])(
    'sends an author away from %s',
    async (path) => {
      renderAt(path, AUTHOR)
      await waitFor(() => expect(url()).toBe('/dashboard'))
    }
  )

  // SessionGate sits above every screen, re-renders on each address change and hands down a new
  // actor object. That once re-fired the redirect before it could finish, so the page locked up.
  it('finishes sending an author away while the signed-in user is re-provided on every address change', async () => {
    function LikeSessionGate({ children }: { children: ReactNode }) {
      useLocation()
      return <ActorProvider actor={{ ...AUTHOR }}>{children}</ActorProvider>
    }
    renderAt('/users', AUTHOR, undefined, LikeSessionGate)
    expect(
      await screen.findByRole('heading', { name: 'Dashboard', level: 1 })
    ).toBeInTheDocument()
    expect(url()).toBe('/dashboard')
  })

  it('says a screen could not be loaded when its code never arrives, and recovers on the next one', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const Broken = lazy(() => Promise.reject(new Error('chunk gone')))
    function Go() {
      const navigate = useNavigate()
      return (
        <button onClick={() => void navigate({ to: '/elsewhere' as '/' })}>
          go
        </button>
      )
    }
    render(
      <TestRouter
        initialEntries={['/broken']}
        routes={{ '/broken': <Broken />, '/elsewhere': <p>recovered</p> }}
      >
        <Go />
        <Matches />
      </TestRouter>
    )
    expect(await screen.findByText(/couldn't be loaded/i)).toBeInTheDocument()
    fireEvent.click(screen.getByText('go'))
    expect(await screen.findByText('recovered')).toBeInTheDocument()
    expect(screen.queryByText(/couldn't be loaded/i)).toBeNull()
  })

  it('marks only the current screen in the sidebar, filters or not', async () => {
    renderAt('/posts?status=live')
    const posts = await screen.findByRole('link', { name: 'Posts' })
    expect(posts).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Pages' })).not.toHaveAttribute(
      'aria-current'
    )
  })

  it('keeps a shared filter link, numbers included', async () => {
    renderAt('/posts?q=2027&status=live')
    expect(await screen.findByDisplayValue('2027')).toBeInTheDocument()
    expect(url()).toBe('/posts?q=2027&status=live')
  })

  it('keeps the other filters when one changes', async () => {
    renderAt('/posts?status=live')
    fireEvent.change(await screen.findByPlaceholderText(/search/i), {
      target: { value: 'launch' }
    })
    await waitFor(() => expect(url()).toContain('q=launch'))
    expect(url()).toContain('status=live')
  })
})

describe('the editor and its address', () => {
  function Rename() {
    const navigate = useNavigate()
    return (
      <button
        onClick={() =>
          void navigate({
            ...entryLink({ collection: 'post', locale: 'en', slug: 'renamed' }),
            replace: true
          })
        }
      >
        rename
      </button>
    )
  }

  // The jsdom half of test-browser/lazy-route-autosave.test.tsx (#549, #597). The editor
  // rewrites its own address when a new entry is first saved; if the router remounted the
  // screen for that, the save in flight and the cursor would be lost.
  it('does not rebuild the editor when only the slug changes', async () => {
    renderAt('/edit/post/en/new', ADMIN, <Rename />)
    const title = await screen.findByRole(
      'textbox',
      { name: 'Title' },
      { timeout: 10000 }
    )
    fireEvent.change(title, { target: { value: 'Typed before the rename' } })
    await waitFor(() => expect(url()).not.toBe('/edit/post/en/new'), {
      timeout: 5000
    })
    expect(screen.getByRole('textbox', { name: 'Title' })).toBe(title)
    expect(title).toHaveValue('Typed before the rename')
    expect(
      await screen.findByText('Backed up on this device', {}, { timeout: 5000 })
    ).toBeInTheDocument()
    await act(async () => {})
  }, 20000)
})
