// @vitest-environment jsdom
/**
 * THE PAGE IS REQUESTED IN THE TASK THAT RECEIVED THE NAV ANSWER, not after React has committed it.
 *
 * Two things are pinned, on the real NavRoutesPrefetch with a stubbed snowplow:
 *   - ORDER: after the NAV body is parsed, the next thing that happens is the page's request; no React
 *     commit comes between (a Profiler counts commits). The old path needed two commits and two effect
 *     flushes first (frontend 1.8.143: NAV answered at +122 ms, the page was requested at +479 ms).
 *   - INDEPENDENCE: the route state is stubbed so that it NEVER changes (`menuRoutes` stays empty, the
 *     setters are no-ops), as if the commits that carry it were still queued behind the shell's renders.
 *     The page is requested all the same, for a landing on a page and for a landing on `/`.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, waitFor } from '@testing-library/react'
import { Profiler } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { navEndpoint } from './NavRoutesPrefetch'

const NAV_PATH = '/call?resource=menus&apiVersion=widgets.templates.krateo.io/v1beta1&name=sidebar-nav&namespace=krateo-system'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { NAV: NAV_PATH, SNOWPLOW_API_BASE_URL: 'http://sp.test', WIDGET_LIVE_REFRESH_ENABLED: false }, params: { FRONTEND_NAMESPACE: 'krateo-system' } } }),
}))
vi.mock('../../context/RoutesContext', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useRoutesContext: () => ({ menuRoutes: [], registerRoutes: () => undefined, routes: [], updateMenuRoutes: () => undefined }),
}))

const { default: NavRoutesPrefetch } = await import('./NavRoutesPrefetch')

const api = 'widgets.templates.krateo.io/v1beta1'
const ref = (id: string, resource: string, name: string) => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET' })
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  kind, metadata: { name }, status: { resourcesRefs: { items: refs }, widgetData },
})
const answers: Record<string, unknown> = {
  'page-dashboard': widget('Paragraph', 'page-dashboard', { text: 'Dashboard' }),
  'page-other': widget('Paragraph', 'page-other', { text: 'Other' }),
  'sidebar-nav': widget('Menu', 'sidebar-nav', {
    items: [
      { label: 'Dashboard', order: 1, path: '/dashboard', resourceRefId: 'page' },
      { label: 'Other', order: 2, path: '/other', resourceRefId: 'page-2' },
    ],
  }, [ref('page', 'flexes', 'page-dashboard'), ref('page-2', 'flexes', 'page-other')]),
}

const events: string[] = []
beforeEach(() => {
  events.length = 0
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    const name = new URL(url).searchParams.get('name') ?? ''
    events.push(`fetch:${name}`)
    const body = answers[name]
    return Promise.resolve({
      headers: new Headers(),
      json: () => { events.push(`parsed:${name}`); return Promise.resolve(body) },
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

const mount = (at: string) => {
  window.history.pushState({}, '', at)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
  render(
    <MemoryRouter initialEntries={[at]}>
      <QueryClientProvider client={queryClient}>
        <Profiler id='nav' onRender={() => { events.push('commit') }}>
          <NavRoutesPrefetch />
        </Profiler>
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

describe('the page read, started from the NAV answer', () => {
  it('is the very next thing after the NAV body is parsed: no React commit between', async () => {
    mount('/dashboard')
    await waitFor(() => { expect(events).toContain('fetch:page-dashboard') })
    const parsed = events.indexOf('parsed:sidebar-nav')
    expect(parsed, 'the NAV body was parsed').toBeGreaterThan(-1)
    const page = events.indexOf('fetch:page-dashboard')
    expect(events.slice(parsed, page + 1), 'nothing but the page request follows the NAV answer').toEqual(['parsed:sidebar-nav', 'fetch:page-dashboard'])
  })

  it('on a landing on `/`, the landing page is the very next thing after the NAV body, with the address still `/`', async () => {
    mount('/')
    await waitFor(() => { expect(events).toContain('fetch:page-dashboard') })
    const parsed = events.indexOf('parsed:sidebar-nav')
    const page = events.indexOf('fetch:page-dashboard')
    expect(events.slice(parsed, page + 1), 'no commit, no redirect, between the answer and the landing page request').toEqual(['parsed:sidebar-nav', 'fetch:page-dashboard'])
    expect(window.location.pathname).toBe('/')
  })

  it('does not wait for the route state: with it frozen, the page is still requested, once', async () => {
    mount('/dashboard')
    await waitFor(() => { expect(events).toContain('fetch:page-dashboard') })
    await new Promise((resolve) => { setTimeout(resolve, 30) })
    expect(events.filter((event) => event === 'fetch:page-dashboard')).toHaveLength(1)
    expect(events.filter((event) => event === 'fetch:sidebar-nav'), 'NAV is read once: the Menu joins the read').toHaveLength(1)
  })

  it('on a landing on `/` reads the landing page, before the redirect has happened', async () => {
    mount('/')
    await waitFor(() => { expect(events).toContain('fetch:page-dashboard') })
    expect(window.location.pathname, 'the address has not moved: the read does not wait for the redirect').toBe('/')
    expect(events).not.toContain('fetch:page-other')
  })

  it('a page that no menu route names reads nothing', async () => {
    mount('/nowhere')
    await waitFor(() => { expect(events).toContain('parsed:sidebar-nav') })
    await new Promise((resolve) => { setTimeout(resolve, 30) })
    expect(events.filter((event) => event.startsWith('fetch:page'))).toEqual([])
  })

  it('still builds the NAV endpoint in the Menu\'s own form', () => {
    expect(navEndpoint(NAV_PATH)).toBe(NAV_PATH)
  })
})
