// @vitest-environment jsdom
/**
 * A PAGE WITH PARAMETERS IS READ FROM THE NAV ANSWER TOO, and read ONCE.
 *
 * Two phases per address, on the real NavRoutesPrefetch and the real route objects:
 *   1. the route state is frozen (nothing is registered): the page is requested all the same, so it did not wait for React;
 *   2. the page is then mounted as the app mounts it (createRoute, useRoutes, PageParamsProvider, useWidgetQuery) over the
 *      same cache: no second request, so both built the same key (endpoint, params, search, identity).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, waitFor } from '@testing-library/react'
import { MemoryRouter, useRoutes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const NAV_PATH = '/call?resource=menus&apiVersion=widgets.templates.krateo.io/v1beta1&name=sidebar-nav&namespace=krateo-system'

const config = { api: { NAV: NAV_PATH, SNOWPLOW_API_BASE_URL: 'http://sp.test', WIDGET_LIVE_REFRESH_ENABLED: false }, params: { FRONTEND_NAMESPACE: 'krateo-system' } }
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config }) }))
vi.mock('../../context/RoutesContext', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useRoutesContext: () => ({ menuRoutes: [], registerRoutes: () => undefined, routes: [], updateMenuRoutes: () => undefined }),
}))
// The page's own component, down to its read: what WidgetPage asks useWidgetQuery for.
vi.mock('../WidgetPage', async () => {
  const { useWidgetQuery } = await import('../../hooks/useWidgetQuery')
  const Page = ({ defaultWidgetEndpoint }: { defaultWidgetEndpoint: string }) => {
    useWidgetQuery(defaultWidgetEndpoint)
    return <p>page</p>
  }
  return { default: Page }
})

const { default: NavRoutesPrefetch } = await import('./NavRoutesPrefetch')
const { navModelOf, routeObjectsOf } = await import('./navPageRead')
const { PageParamsProvider } = await import('../../context/PageParamsContext')

const api = 'widgets.templates.krateo.io/v1beta1'
const ref = (id: string, name: string, extra = '', allowed = true) => ({ allowed, id, path: `/call?resource=flexes&apiVersion=${api}&name=${name}&namespace=krateo-system${extra}`, payload: {}, verb: 'GET' })
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  kind, metadata: { name }, status: { resourcesRefs: { items: refs }, widgetData },
})
const PAGES: [string, string][] = [
  ['/dashboard', 'page-dashboard'],
  ['/compositions/{namespace}/{name}', 'page-composition'],
  ['/blueprints/{namespace}/{name}', 'page-blueprint'],
  ['/blueprints/onboard', 'page-onboard'],
  ['/blueprints/{name}', 'page-blueprint-by-name'],
  ['/alerts/{namespace}/{name}', 'page-alert'],
]
const nav = widget('Menu', 'sidebar-nav', {
  items: [...PAGES.map(([path, name], order) => ({ label: name, order, path, resourceRefId: name })), { label: 'no', order: 99, path: '/secret/{name}', resourceRefId: 'page-secret' }],
}, [...PAGES.map(([, name]) => ref(name, name)), ref('page-secret', 'page-secret', '', false)])

const fetched: string[] = []
beforeEach(() => {
  fetched.length = 0
  localStorage.setItem('K_user', JSON.stringify({ accessToken: 't', groups: [], user: { displayName: 'Ada', username: 'ada' } }))
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    fetched.push(url)
    const name = new URL(url).searchParams.get('name') ?? ''
    const body = name === 'sidebar-nav' ? nav : widget('Paragraph', name, { text: name })
    return Promise.resolve({ headers: new Headers(), json: () => Promise.resolve(body), ok: true, status: 200 })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  window.history.pushState({}, '', '/')
})

const pages = () => routeObjectsOf(navModelOf(nav as never, 'krateo-system')!.routes)
const Pages = () => {
  const table = pages()
  const Served = () => useRoutes(table)
  return <PageParamsProvider routes={table}><Served /></PageParamsProvider>
}
const pageReads = () => fetched.filter((url) => (new URL(url).searchParams.get('name') ?? '').startsWith('page-'))
const pause = () => new Promise((resolve) => { setTimeout(resolve, 40) })

const open = (at: string) => {
  window.history.pushState({}, '', at)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
  const tree = (withPage: boolean) => (
    <MemoryRouter initialEntries={[at]}>
      <QueryClientProvider client={queryClient}>
        <NavRoutesPrefetch />
        {withPage ? <Pages /> : null}
      </QueryClientProvider>
    </MemoryRouter>
  )
  const view = render(tree(false))
  return { mountPage: () => { view.rerender(tree(true)) } }
}

describe('the page read of an address, started from the NAV answer', () => {
  it.each([
    ['/dashboard', 'page-dashboard'],
    ['/compositions/krateo-system/demo-01?apiVersion=composition.krateo.io%2Fv1-0-0&kind=DemoApp', 'page-composition'],
    ['/blueprints/krateo-system/my-chart', 'page-blueprint'],
    ['/blueprints/onboard?name=x', 'page-onboard'],
    ['/alerts/krateo-system/disk-full', 'page-alert'],
    ['/compositions/krateo-system/caf%C3%A9%20one', 'page-composition'],
    ['/compositions/krateo-system/50%25', 'page-composition'],
  ])('%s: requested before the page is mounted, and not again when it is', async (at, name) => {
    const { mountPage } = open(at)
    await waitFor(() => { expect(pageReads()).toHaveLength(1) })
    expect(new URL(pageReads()[0]).searchParams.get('name')).toBe(name)
    mountPage()
    await pause()
    expect(pageReads(), 'one read of the page per opening').toHaveLength(1)
  })

  it.each([['/secret/x'], ['/nowhere/a/b']])('%s: refused or not in the menu, nothing is read early', async (at) => {
    open(at)
    await waitFor(() => { expect(fetched.length).toBeGreaterThan(0) })
    await pause()
    expect(pageReads()).toEqual([])
  })
})
