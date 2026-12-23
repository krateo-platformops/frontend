// @vitest-environment jsdom
/**
 * THE ROUTES THE SHELL WRITES FROM THE NAV ANSWER ARE IN THE VIEWER'S LANGUAGE, AND CARRY THE LANDING AND THE REFUSALS.
 *
 * The breadcrumb, the command palette and the page name for the assistant read `menuRoutes[].title`. Two writers fill
 * it: the Menu (its widget has its `*Key` siblings resolved by WidgetRenderer) and NavRoutesFromMenu, which reads the same
 * answer raw and writes again on every address change. Read raw, a route is titled with the English literal, so
 * who wrote last decided the language of the breadcrumb ("Groups" on an Italian page). And its call left out the landing
 * and the refusals the Menu passes, so the landing became undefined after the first page change.
 *
 * Pinned on the real NavRoutesPrefetch with a stubbed snowplow; the instrument is the argument of updateMenuRoutes, the
 * only thing the breadcrumb reads from.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import { MemoryRouter, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setLocale } from '../../i18n'

const NAV_PATH = '/call?resource=menus&apiVersion=widgets.templates.krateo.io/v1beta1&name=sidebar-nav&namespace=krateo-system'
type Call = { denied: unknown; landing: unknown; titles: (string | undefined)[] }
const calls: Call[] = []
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { NAV: NAV_PATH, SNOWPLOW_API_BASE_URL: 'http://sp.test', WIDGET_LIVE_REFRESH_ENABLED: false }, params: { FRONTEND_NAMESPACE: 'krateo-system' } } }),
}))
vi.mock('../../context/RoutesContext', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useRoutesContext: () => ({
    menuRoutes: [],
    registerRoutes: () => undefined,
    routes: [],
    updateMenuRoutes: (routes: { title?: string }[], denied?: unknown, landing?: unknown) => { calls.push({ denied, landing, titles: routes.map((route) => route.title) }) },
  }),
}))

const { default: NavRoutesPrefetch } = await import('./NavRoutesPrefetch')

const api = 'widgets.templates.krateo.io/v1beta1'
const ref = (id: string, name: string, allowed = true) => ({ allowed, id, path: `/call?resource=flexes&apiVersion=${api}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET' })
const answers: Record<string, unknown> = {
  'page-groups': { kind: 'Paragraph', metadata: { name: 'page-groups' }, status: { widgetData: { text: 'Groups' } } },
  'page-other': { kind: 'Paragraph', metadata: { name: 'page-other' }, status: { widgetData: { text: 'Other' } } },
  'sidebar-nav': {
    kind: 'Menu',
    metadata: { name: 'sidebar-nav' },
    status: {
      resourcesRefs: { items: [ref('p1', 'page-groups'), ref('p2', 'page-other'), ref('p3', 'page-denied', false)] },
      widgetData: {
        items: [
          { label: 'Groups', labelKey: 'app.groups.header.title', order: 1, path: '/groups', resourceRefId: 'p1' },
          { home: true, label: 'Other', order: 2, path: '/other', resourceRefId: 'p2' },
          { label: 'Denied', order: 3, path: '/denied', resourceRefId: 'p3' },
        ],
      },
    },
  },
}

let go: (to: string) => void = () => undefined
const Go = () => {
  const navigate = useNavigate()
  useEffect(() => {
    go = (to) => { void navigate(to) }
  }, [navigate])
  return null
}

beforeEach(async () => {
  calls.length = 0
  await setLocale('it')
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    const body = answers[new URL(url).searchParams.get('name') ?? '']
    return Promise.resolve({ headers: new Headers(), json: () => Promise.resolve(body), ok: true, status: 200 })
  }))
})
afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  await setLocale('en')
})

const mount = (at: string) => {
  window.history.pushState({}, '', at)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
  render(
    <MemoryRouter initialEntries={[at]}>
      <QueryClientProvider client={queryClient}>
        <Go />
        <NavRoutesPrefetch />
      </QueryClientProvider>
    </MemoryRouter>,
  )
}
const last = () => calls[calls.length - 1]

describe('the routes written from the NAV answer', () => {
  it('are titled in the viewer\'s language, on the first page and after an address change', async () => {
    mount('/groups')
    await waitFor(() => { expect(calls.length).toBeGreaterThan(0) })
    expect(last().titles[0], 'first page').toBe('Gruppi')
    const before = calls.length
    act(() => { go('/other') })
    await waitFor(() => { expect(calls.length).toBeGreaterThan(before) })
    expect(last().titles[0], 'after going to another page').toBe('Gruppi')
    expect(calls.every((call) => call.titles[0] === 'Gruppi'), 'no write ever carried the English literal').toBe(true)
  })

  it('carry the declared landing and the refusals on every write, not only the first', async () => {
    mount('/groups')
    await waitFor(() => { expect(calls.length).toBeGreaterThan(0) })
    const before = calls.length
    act(() => { go('/other') })
    await waitFor(() => { expect(calls.length).toBeGreaterThan(before) })
    expect(last().landing, 'the declared landing, after a page change').toBe('/other')
    expect(JSON.stringify(last().denied), 'the refused page is reported').toContain('/denied')
  })

  it('follow a change of language without a new read', async () => {
    mount('/groups')
    await waitFor(() => { expect(calls.length).toBeGreaterThan(0) })
    const reads = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.length
    await act(async () => { await setLocale('en') })
    await waitFor(() => { expect(last().titles[0]).toBe('Groups') })
    expect((fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.length, 'no extra request').toBe(reads)
  })
})
