import { useNavigate } from '@tanstack/react-router'
import { newEntryLink } from '@/links'
import {
  LayoutDashboard,
  FileText,
  Files,
  Folders,
  Image,
  Palette,
  Settings,
  Activity,
  Plus,
  Rocket,
  SunMoon
} from 'lucide-react'
import { useRegisterCommands, type CommandAction } from './registry'
import { toggleTheme } from '../shell/theme'
import { useDeploy } from '../deploy/deploy'
import { useCan } from '../auth/actor'

export function GlobalCommands() {
  const navigate = useNavigate()
  const { requestRebuild, status: deployStatus } = useDeploy()
  const can = useCan()

  const actions: CommandAction[] = [
    {
      id: 'create.post',
      title: 'New post',
      group: 'Create',
      icon: Plus,
      run: () => {
        void navigate(newEntryLink('post'))
      }
    },
    {
      id: 'create.page',
      title: 'New page',
      group: 'Create',
      icon: Plus,
      run: () => {
        void navigate(newEntryLink('page'))
      }
    },
    {
      id: 'nav.dashboard',
      title: 'Dashboard',
      group: 'Go to',
      icon: LayoutDashboard,
      run: () => {
        void navigate({ to: '/dashboard' })
      }
    },
    {
      id: 'nav.posts',
      title: 'Posts',
      group: 'Go to',
      icon: FileText,
      run: () => {
        void navigate({ to: '/posts' })
      }
    },
    {
      id: 'nav.pages',
      title: 'Pages',
      group: 'Go to',
      icon: Files,
      run: () => {
        void navigate({ to: '/pages' })
      }
    },
    {
      id: 'nav.taxonomies',
      title: 'Taxonomies',
      group: 'Go to',
      icon: Folders,
      keywords: 'categories tags',
      run: () => {
        void navigate({ to: '/taxonomies' })
      }
    },
    {
      id: 'nav.media',
      title: 'Media',
      group: 'Go to',
      icon: Image,
      run: () => {
        void navigate({ to: '/media' })
      }
    },
    {
      id: 'nav.appearance',
      title: 'Appearance',
      group: 'Go to',
      icon: Palette,
      // #855: gate to match AppSidebar.tsx (theme.manage) — an unguarded palette
      // entry lets a role without access select it and be silently bounced to
      // /dashboard by RequireCan (app.tsx). Route + server already enforce; this
      // only stops the palette advertising an action the role can't take.
      enabled: () => can('theme.manage'),
      run: () => {
        void navigate({ to: '/appearance' })
      }
    },
    {
      id: 'nav.settings',
      title: 'Settings',
      group: 'Go to',
      icon: Settings,
      // #855: gate to match AppSidebar.tsx (settings.view). See nav.appearance.
      enabled: () => can('settings.view'),
      run: () => {
        void navigate({ to: '/settings' })
      }
    },
    {
      id: 'nav.health',
      title: 'Site Health',
      group: 'Go to',
      icon: Activity,
      keywords: 'audit checks',
      // #855: was absent from the palette entirely; gated to match
      // AppSidebar.tsx (sitehealth.view) — the route lives at /health.
      enabled: () => can('sitehealth.view'),
      run: () => {
        void navigate({ to: '/health' })
      }
    },
    {
      id: 'site.deploy',
      title: 'Publish site (rebuild)',
      group: 'Site',
      icon: Rocket,
      enabled: () => can('site.deploy') && deployStatus?.canRebuild === true,
      // #571: the palette asks the same confirmation the sidebar control does — a
      // deploy is outward and costly, so no entry point starts one unconfirmed. The
      // dialog (and its progress/outcome reporting) lives in DeployControl.
      run: () => {
        requestRebuild()
      }
    },
    {
      id: 'site.theme',
      title: 'Toggle theme',
      group: 'Site',
      icon: SunMoon,
      keywords: 'dark light mode',
      run: () => {
        toggleTheme()
      }
    }
  ]

  useRegisterCommands(actions)
  return null
}
