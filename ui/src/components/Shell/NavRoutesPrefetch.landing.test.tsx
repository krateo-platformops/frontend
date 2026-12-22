// @vitest-environment jsdom
/**
 * THE LANDING REDIRECT COMMITS IN THE TASK THAT RECEIVED THE NAV ANSWER.
 *
 * react-router applies a navigation inside `React.startTransition`. The shell keeps committing urgent
 * updates while it loads (every query answer is a `useSyncExternalStore` update), and each one throws the
 * transition's render away and starts it again, so the redirect from `/` to the landing page committed
 * only when the shell had gone quiet: on snowplow's bench (frontend 1.8.143) ~+480 ms, 355 ms after the
 * NAV answer, while every /call answered in 5-28 ms.
 *
 * The property that cannot be starved is a SYNCHRONOUS commit, and that is what is pinned: after the NAV body
 * is parsed, with only microtasks allowed to run (no timer, no scheduler task, so no transition can have
 * rendered), the address is at the landing page and the menu's routes are registered, in one commit.
 * (A starving shell is not emulated: a test's React scheduler does not behave like a loaded browser's, and a
 * control that failed for that reason would prove nothing about this one.)
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { useLayoutEffect, useState } from 'react'
import { createBrowserRouter, useLocation } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AppRoute } from '../../context/RoutesContext'
import { RoutesContext } from '../../context/RoutesContext'

const NAV_PATH = '/call?resource=menus&apiVersion=widgets.templates.krateo.io/v1beta1&name=sidebar-nav&namespace=krateo-system'
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { NAV: NAV_PATH, SNOWPLOW_API_BASE_URL: 'http://sp.test', WIDGET_LIVE_REFRESH_ENABLED: false }, params: { FRONTEND_NAMESPACE: 'krateo-system' } } }),
}))
const { default: NavRoutesPrefetch } = await import('./NavRoutesPrefetch')
const { Menu } = await import('../../widgets/Menu/Menu')

vi.stubGlobal('ResizeObserver', class {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
})
vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))

const api = 'widgets.templates.krateo.io/v1beta1'
const ref = (id: string, name: string) => ({ allowed: true, id, path: `/call?resource=flexes&apiVersion=${api}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET' })
const answers: Record<string, unknown> = {
  'page-dashboard': { kind: 'Paragraph', metadata: { name: 'page-dashboard' }, status: { widgetData: { text: 'Dashboard' } } },
  'sidebar-nav': {
    kind: 'Menu',
    metadata: { name: 'sidebar-nav' },
    status: {
      resourcesRefs: { items: [ref('page', 'page-dashboard')] },
      widgetData: { items: [{ label: 'Dashboard', order: 1, path: '/dashboard', resourceRefId: 'page' }] },
    },
  },
}

const navigations: string[] = []
const seen: { at: number; menuRoutes: number; pathname: string }[] = []
let parsedAt = 0
let onParsed: () => void = () => undefined
let routesNow: AppRoute[] = []
beforeEach(() => {
  seen.length = 0
  parsedAt = 0
  window.history.pushState({}, '', '/')
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    const name = new URL(url).searchParams.get('name') ?? ''
    return Promise.resolve({
      headers: new Headers(),
      json: () => {
        if (name === 'sidebar-nav') {
          parsedAt = performance.now()
          onParsed()
        }
        return Promise.resolve(answers[name])
      },
      ok: true,
      status: 200,
    })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.pushState({}, '', '/')
})

const navStatus = () => (answers['sidebar-nav'] as { status: { resourcesRefs: { items: never[] }; widgetData: { items: never[] } } }).status
let showMenu: (shown: boolean) => void = () => undefined
const Shell = () => {
  const [withMenu, setWithMenu] = useState(false)
  showMenu = setWithMenu
  const [menuRoutes, setMenuRoutes] = useState<AppRoute[]>([])
  const { pathname } = useLocation()
  routesNow = menuRoutes
  useLayoutEffect(() => { seen.push({ at: performance.now(), menuRoutes: menuRoutes.length, pathname }) }, [menuRoutes.length, pathname])
  return (
    <RoutesContext.Provider value={{ deniedRoutes: [], isLoading: false, menuRoutes, registerRoutes: () => undefined, reloadRoutes: () => Promise.resolve(), routes: [], updateMenuRoutes: setMenuRoutes }}>
      <NavRoutesPrefetch />
      {withMenu ? <Menu resourcesRefs={navStatus().resourcesRefs} uid='nav' widgetData={navStatus().widgetData as never} /> : null}
    </RoutesContext.Provider>
  )
}

describe('the landing redirect', () => {
  const land = async () => {
    const router = createBrowserRouter([{ element: <Shell />, path: '*' }])
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
    const parsed = new Promise<void>((resolve) => { onParsed = resolve })
    const entriesBefore = window.history.length
    navigations.length = 0
    router.subscribe((state) => {
      if (navigations.at(-1) !== state.location.key) { navigations.push(state.location.key) }
    })
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>)
    await parsed
    // Microtasks only: enough hops for everything the answer sets off in its own task to have run.
    await Array.from({ length: 300 }).reduce<Promise<void>>((chain) => chain.then(() => undefined), Promise.resolve())
    return { entriesBefore, router }
  }

  it('is committed, with its routes registered, before any timer or scheduler task has run', async () => {
    await land()
    expect(seen.some(({ pathname }) => pathname === '/dashboard'), 'the address reached the landing page without waiting for any task').toBe(true)
    expect(routesNow.length, 'and the menu\'s routes are registered').toBe(1)
  })

  it('replaces `/`: Back does not return to a redirect', async () => {
    const { entriesBefore, router } = await land()
    expect(router.state.location.pathname).toBe('/dashboard')
    expect(router.state.historyAction, 'the redirect replaced the entry').toBe('REPLACE')
    expect(window.history.length, 'no entry was added').toBe(entriesBefore)
  })

  it('the Menu, mounted once the redirect is done, finds `/` gone and navigates nowhere', async () => {
    const { entriesBefore, router } = await land()
    act(() => { showMenu(true) })
    await new Promise((resolve) => { setTimeout(resolve, 50) })
    expect(router.state.location.pathname).toBe('/dashboard')
    expect(router.state.historyAction, 'no second navigation: still the one replace').toBe('REPLACE')
    expect(window.history.length, 'the Menu pushed nothing').toBe(entriesBefore)
    expect(navigations, 'exactly one navigation in all: `/` to the landing page').toHaveLength(1)
  })

  it('leaves every other navigation alone: an address that is not `/` is not redirected', async () => {
    window.history.pushState({}, '', '/dashboard')
    const router = createBrowserRouter([{ element: <Shell />, path: '*' }])
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>)
    await waitFor(() => { expect(parsedAt).toBeGreaterThan(0) })
    await new Promise((resolve) => { setTimeout(resolve, 50) })
    expect(window.location.pathname).toBe('/dashboard')
  })
})
