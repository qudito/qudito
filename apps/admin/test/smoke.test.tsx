import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AdminTestRouter, Matches } from './lib/router'
import { DataProvider, createAppDataPort } from '../src/data/store'
import { ActorProvider } from '../src/auth/actor'
import { DeployProvider } from '../src/deploy/deploy'
import { IndexProvider } from '../src/data/index-store'
import { TaxonomyProvider } from '../src/data/taxonomy-store'
import { NotificationProvider } from '../src/ui/notify'
import { CommandRegistryProvider } from '../src/command/registry'

function renderApp(path: string) {
  return render(
    <AdminTestRouter initialEntries={[path]}>
      <DataProvider adapter={createAppDataPort()}>
        <ActorProvider>
          <NotificationProvider>
            <DeployProvider>
              <IndexProvider>
                <TaxonomyProvider>
                  <CommandRegistryProvider>
                    <Matches />
                  </CommandRegistryProvider>
                </TaxonomyProvider>
              </IndexProvider>
            </DeployProvider>
          </NotificationProvider>
        </ActorProvider>
      </DataProvider>
    </AdminTestRouter>
  )
}

describe('App', () => {
  it('renders the shell without crashing', async () => {
    renderApp('/posts')
    expect(await screen.findByText('Qudito')).toBeInTheDocument()
  })

  it('redirects / to /dashboard', async () => {
    renderApp('/')
    expect(
      await screen.findByText(/here's your site at a glance/)
    ).toBeInTheDocument()
  })
})
