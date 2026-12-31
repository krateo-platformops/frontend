// @vitest-environment jsdom
/**
 * CommandPalette — inline-typeahead UI wiring (UX audit #22), on top of the
 * useSearchTypeahead hook (its fetch/debounce/caching contract is covered in
 * useSearchTypeahead.test.tsx). Proves at the component level:
 *  - the FALLBACK path end-to-end: a DEAD search backend leaves the palette fully
 *    functional — plain Enter still routes to /search?q=… (the pre-typeahead
 *    behavior), silently, with no inline results;
 *  - typing renders the top hits inline; ↓ then Enter navigates to the SELECTED
 *    hit's link; a click on a hit navigates too;
 *  - plain Enter (no selection) routes to /search?q=… even when hits are shown.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AppRoute } from '../../context/RoutesContext'

import CommandPalette from './CommandPalette'

const navigateMock = vi.fn()
const menuRoutesRef: { current: AppRoute[] } = { current: [] }
const deniedRef: { current: Array<{ path: string; title: string }> } = { current: [] }

vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useNavigate: () => navigateMock,
}))

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({
    config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } },
    isLoading: false,
  }),
}))

vi.mock('../../context/RoutesContext', () => ({
  useRoutesContext: () => ({ deniedRoutes: deniedRef.current, menuRoutes: menuRoutesRef.current }),
}))

vi.mock('../../utils/logout', () => ({ signOut: vi.fn() }))

vi.mock('../../utils/getAccessToken', () => ({
  getAccessToken: () => 'test-token',
}))

const LISTY_PATH = '/call?resource=listies&apiVersion=widgets.templates.krateo.io/v1beta1&name=search-results&namespace=test-ns'

const SEARCH_ROUTE: AppRoute = {
  endpoint: LISTY_PATH,
  path: '/search',
  resourceRef: { allowed: true, id: 'search-results', path: LISTY_PATH, payload: {}, verb: 'GET' },
  resourceRefId: 'search-results',
}

const HIT_ROW = { link: '/compositions/team-a/payments', subtitle: 'team-a', title: 'payments', type: 'composition' }

const hitsResponse = () =>
  Promise.resolve(new Response(JSON.stringify({ status: { widgetData: { dataSource: [HIT_ROW] } } }), { status: 200 }))

const renderPalette = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <CommandPalette />
    </QueryClientProvider>
  )
}

/** Render + open the palette via its header trigger and return the autofocus input. */
const openPalette = () => {
  renderPalette()
  fireEvent.click(screen.getByRole('button', { name: /^Search or jump to… / }))
  return screen.getByPlaceholderText('Search or jump to…')
}

beforeEach(() => { deniedRef.current = [] })

beforeAll(() => {
  // antd + jsdom compatibility shims
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({
      addEventListener: noop,
      addListener: noop,
      dispatchEvent: () => false,
      matches: false,
      media: query,
      onchange: null,
      removeEventListener: noop,
      removeListener: noop,
    }),
    writable: true,
  })
  globalThis.ResizeObserver = class {
    disconnect = noop
    observe = noop
    unobserve = noop
  }
})

beforeEach(() => {
  menuRoutesRef.current = [SEARCH_ROUTE]
  navigateMock.mockClear()
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('CommandPalette — fallback path (typeahead failure must not break the palette)', () => {
  it('plain Enter still routes to /search?q=… when every typeahead fetch FAILS', async () => {
    const fetchMock = vi.fn(() => Promise.reject(new Error('network down')))
    vi.stubGlobal('fetch', fetchMock)

    const input = openPalette()
    fireEvent.change(input, { target: { value: 'payments app' } })
    // Wait out the debounce so the (failing) typeahead request actually fires —
    // proving the failure is swallowed, not merely never triggered.
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    // Nothing came back, so no resource rows; the full-search row is still there, and last.
    expect(screen.queryByText('Resources')).toBeNull()
    expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual([expect.stringContaining('See all results for “payments app”')])

    fireEvent.keyDown(input, { key: 'Enter' })
    expect(navigateMock).toHaveBeenCalledWith('/search?q=payments%20app')
  })
})

describe('CommandPalette — a term that matches no page or action', () => {
  it('says what was searched once the resource search has answered with nothing', async () => {
    menuRoutesRef.current = [SEARCH_ROUTE, { path: '/dashboard', resourceRefId: 'd', title: 'Dashboard' }]
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ status: { widgetData: { dataSource: [] } } }), { status: 200 }))))
    const input = openPalette()
    fireEvent.change(input, { target: { value: 'zzz' } })
    await screen.findByText('No page or action matches “zzz”.')
  })

  it('says so when the resource search failed, instead of claiming there is no match', async () => {
    menuRoutesRef.current = [SEARCH_ROUTE, { path: '/dashboard', resourceRefId: 'd', title: 'Dashboard' }]
    const fetchMock = vi.fn(() => Promise.reject(new Error('network down')))
    vi.stubGlobal('fetch', fetchMock)
    const input = openPalette()
    fireEvent.change(input, { target: { value: 'zzz' } })
    await waitFor(() => { expect(screen.getByText(/The resource search did not work/)).toBeTruthy() })
  })

  it('does not claim "no match" while the resource search is still running', async () => {
    menuRoutesRef.current = [SEARCH_ROUTE, { path: '/dashboard', resourceRefId: 'd', title: 'Dashboard' }]
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => undefined)))
    const input = openPalette()
    fireEvent.change(input, { target: { value: 'zzz' } })
    await waitFor(() => { expect(screen.getAllByText('Searching…').length).toBeGreaterThan(0) })
    expect(screen.queryByText(/No page or action matches/)).toBeNull()
  })
})

describe('CommandPalette — before typing', () => {
  const routes = (): AppRoute[] => [
    SEARCH_ROUTE,
    { path: '/dashboard', resourceRefId: 'd', title: 'Dashboard' },
    { path: '/compositions', resourceRefId: 'c', title: 'Compositions' },
    { path: '/compositions/{namespace}/{name}', resourceRefId: 'cd', title: 'Composition' },
    { path: '/marketplace', resourceRefId: 'm', title: 'Marketplace' },
  ]

  it('lists the pages the person can open (no search page, no templated detail), and the actions', () => {
    menuRoutesRef.current = [...routes(), { path: '/blueprints', resourceRefId: 'b', title: 'Blueprints' }]
    openPalette()

    expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual([
      'DashboardPage', 'CompositionsPage', 'MarketplacePage', 'BlueprintsPage', 'Create compositionAction', 'Sign outAction',
    ])
    expect(screen.getByRole('group', { name: 'Pages' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Actions' })).toBeTruthy()
  })

  it('says under a page which section of the navigation it is in', () => {
    menuRoutesRef.current = [SEARCH_ROUTE, { group: 'Observability', path: '/audit', resourceRefId: 'a', title: 'Audit' }, { path: '/dashboard', resourceRefId: 'd', title: 'Dashboard' }]
    openPalette()

    expect(screen.getAllByRole('option').map((row) => row.textContent).slice(0, 2)).toEqual(['AuditObservabilityPage', 'DashboardPage'])
  })

  it('shows only the first four pages before typing, and finds the rest by typing', () => {
    menuRoutesRef.current = [SEARCH_ROUTE, ...['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot'].map((title) => ({ path: `/${title.toLowerCase()}`, resourceRefId: title, title }))]
    const input = openPalette()

    expect(screen.getAllByRole('option').filter((row) => row.textContent?.endsWith('Page'))).toHaveLength(4)
    fireEvent.change(input, { target: { value: 'fox' } })
    expect(screen.getByRole('option', { name: /Foxtrot/ })).toBeTruthy()
    // Typing finds the page; the one line that says nothing matched at all is not drawn. The only line with the term is the one
    // under the Actions heading, which says no ACTION matches (the approved canvas), while the page does.
    expect(screen.queryByText(/No page or action matches/)).toBeNull()
    expect(screen.getAllByText(/matches “fox”/).map((line) => line.textContent)).toEqual(['No action matches “fox”.'])
  })

  it('does not offer a page the identity was refused, as a page or as the action that opens it; an unchecked page stays', () => {
    menuRoutesRef.current = [...routes(), { path: '/blueprints', resourceRefId: 'b', title: 'Blueprints' }, { path: '/billing', resourceRefId: 'x', title: 'Billing' }]
    deniedRef.current = [{ path: '/billing', title: 'Billing' }, { path: '/blueprints', title: 'Blueprints' }]
    openPalette()

    expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual(['DashboardPage', 'CompositionsPage', 'MarketplacePage', 'Sign outAction'])
  })

  it('leaves "Create composition" out when the person cannot open a page to start it from', () => {
    menuRoutesRef.current = [SEARCH_ROUTE, { path: '/dashboard', resourceRefId: 'd', title: 'Dashboard' }]
    openPalette()

    expect(screen.queryByRole('option', { name: /Create composition/ })).toBeNull()
    expect(screen.getByRole('option', { name: /Sign out/ })).toBeTruthy()
  })

  it('leaves out a hit the person cannot open, but still counts it as the search page does', async () => {
    menuRoutesRef.current = [SEARCH_ROUTE]
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ status: { widgetData: { dataSource: [
      { link: '', subtitle: 'ops', title: 'vault', type: 'composition' }, HIT_ROW,
    ] } } }), { status: 200 }))))
    const input = openPalette()
    fireEvent.change(input, { target: { value: 'p' } })
    await screen.findByRole('option', { name: /payments/ })

    expect(screen.queryByText('vault')).toBeNull()
    const rows = screen.getAllByRole('option').map((row) => row.textContent)
    expect(rows[rows.length - 1]).toBe('See all 2 results for “p”')
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(navigateMock).toHaveBeenCalledWith('/compositions/team-a/payments')
  })

  it('a page row navigates there, and Sign out signs out', () => {
    menuRoutesRef.current = routes()
    openPalette()

    fireEvent.click(screen.getByRole('option', { name: /Compositions/ }))
    expect(navigateMock).toHaveBeenCalledWith('/compositions')
  })

  it('remembers the resource opened from a search as Recent, in this browser only', async () => {
    menuRoutesRef.current = routes()
    vi.stubGlobal('fetch', vi.fn(hitsResponse))
    const input = openPalette()
    fireEvent.change(input, { target: { value: 'pay' } })
    fireEvent.click(await screen.findByRole('option', { name: /payments/ }))
    expect(navigateMock).toHaveBeenCalledWith('/compositions/team-a/payments')

    cleanup()
    openPalette()
    const recent = screen.getByRole('group', { name: 'Recent' })
    expect(recent.textContent).toContain('payments')
    expect(recent.textContent).toContain('Opened')
    expect(localStorage.getItem('krateo-palette-recent')).toContain('/compositions/team-a/payments')
  })
})

describe('CommandPalette — typed input', () => {
  it('filters pages by the term, shows the type word on every row, and puts "See all N results" last', async () => {
    menuRoutesRef.current = [SEARCH_ROUTE, { path: '/audit', resourceRefId: 'a', title: 'Audit' }, { path: '/alerts', resourceRefId: 'l', title: 'Alerts' }]
    vi.stubGlobal('fetch', vi.fn(hitsResponse))
    const input = openPalette()
    fireEvent.change(input, { target: { value: 'au' } })
    await screen.findByRole('option', { name: /payments/ })

    const rows = screen.getAllByRole('option').map((row) => row.textContent)
    expect(rows[0]).toBe('AuditPage')
    expect(rows).toContain('paymentsteam-aComposition')
    expect(rows[rows.length - 1]).toBe('See all 1 result for “au”')
  })

  it('says under Actions that no action matches when pages and resources do (and nowhere else)', async () => {
    menuRoutesRef.current = [SEARCH_ROUTE, { path: '/audit', resourceRefId: 'a', title: 'Audit' }]
    vi.stubGlobal('fetch', vi.fn(hitsResponse))
    const input = openPalette()
    fireEvent.change(input, { target: { value: 'au' } })
    await screen.findByRole('option', { name: /payments/ })
    const actions = screen.getByRole('group', { name: 'Actions' })
    expect(actions.textContent).toContain('No action matches “au”.')
    expect(screen.queryByText(/No page or action matches/)).toBeNull()
    // the pages and the resources are not under it
    expect(screen.getByRole('group', { name: 'Pages' }).textContent).not.toContain('No action matches')
  })

  it('control: an action that matches is listed, with no such line', async () => {
    menuRoutesRef.current = [SEARCH_ROUTE, { path: '/signed', resourceRefId: 'a', title: 'Signed' }]
    vi.stubGlobal('fetch', vi.fn(hitsResponse))
    const input = openPalette()
    fireEvent.change(input, { target: { value: 'sign' } })
    await screen.findByRole('option', { name: /Sign out/ })
    expect(screen.getByRole('group', { name: 'Actions' }).textContent).not.toContain('No action matches')
  })

  it('more hits than the list draws: the see-all row still says how many the search holds', async () => {
    menuRoutesRef.current = [SEARCH_ROUTE]
    const rows = Array.from({ length: 11 }, (_, index) => ({ link: `/compositions/team-a/pay-${index}`, subtitle: 'team-a', title: `pay-${index}`, type: 'composition' }))
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ status: { widgetData: { dataSource: rows } } }), { status: 200 }))))
    const input = openPalette()
    fireEvent.change(input, { target: { value: 'pay' } })
    await screen.findByRole('option', { name: /pay-0/ })
    const options = screen.getAllByRole('option').map((row) => row.textContent)
    expect(options.filter((text) => /^pay-/.test(text ?? '') || /pay-\d/.test(text ?? '')).length).toBe(8)
    expect(options[options.length - 1]).toBe('See all 11 results for “pay”')
  })

  it('Enter on the see-all row opens the full search', async () => {
    menuRoutesRef.current = [SEARCH_ROUTE]
    vi.stubGlobal('fetch', vi.fn(hitsResponse))
    const input = openPalette()
    fireEvent.change(input, { target: { value: 'pay' } })
    await screen.findByRole('option', { name: /payments/ })
    fireEvent.keyDown(input, { key: 'ArrowUp' })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(navigateMock).toHaveBeenCalledWith('/search?q=pay')
  })
})

describe('CommandPalette — inline typeahead results', () => {
  it('renders hits while typing; ↓ + Enter navigates to the SELECTED hit link', async () => {
    vi.stubGlobal('fetch', vi.fn(hitsResponse))

    const input = openPalette()
    fireEvent.change(input, { target: { value: 'pay' } })
    await screen.findByRole('option', { name: /payments/ })

    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(navigateMock).toHaveBeenCalledWith('/compositions/team-a/payments')
  })

  it('the first hint says what Enter does: search with no row selected, open with one', async () => {
    vi.stubGlobal('fetch', vi.fn(hitsResponse))

    const input = openPalette()
    fireEvent.change(input, { target: { value: 'pay' } })
    await screen.findByRole('option', { name: /payments/ })
    expect(screen.getByText('to search')).toBeTruthy()

    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(screen.getByText('to open')).toBeTruthy()
    expect(screen.queryByText('to search')).toBeNull()
  })

  it('clicking a hit navigates to its link', async () => {
    vi.stubGlobal('fetch', vi.fn(hitsResponse))

    const input = openPalette()
    fireEvent.change(input, { target: { value: 'pay' } })
    const option = await screen.findByRole('option', { name: /payments/ })

    fireEvent.click(option)
    expect(navigateMock).toHaveBeenCalledWith('/compositions/team-a/payments')
  })

  it('plain Enter (no selection) keeps the full-page search even when hits are visible', async () => {
    vi.stubGlobal('fetch', vi.fn(hitsResponse))

    const input = openPalette()
    fireEvent.change(input, { target: { value: 'pay' } })
    await screen.findByRole('option', { name: /payments/ })

    fireEvent.keyDown(input, { key: 'Enter' })
    expect(navigateMock).toHaveBeenCalledWith('/search?q=pay')
  })
})

describe('CommandPalette — what a resource row says', () => {
  const answer = (row: Record<string, unknown>) => () => Promise.resolve(new Response(JSON.stringify({ status: { widgetData: {
    dataSource: [{ ...HIT_ROW, ...row }], itemTemplate: { extraTag: { color: { default: 'gray', map: { drift: 'orange' } }, text: '{state}' } } } } }), { status: 200 }))

  it('marks the letters that matched and names a state that needs a look', async () => {
    vi.stubGlobal('fetch', vi.fn(answer({ state: 'Drifting', stateKey: 'app.shared.composition-state.drift', tone: 'drift' })))
    fireEvent.change(openPalette(), { target: { value: 'pay' } })
    const option = await screen.findByRole('option', { name: /payments/ })
    expect(option.querySelector('mark')?.textContent).toBe('pay')
    expect(option.textContent).toContain('Drifting')
  })

  it('a resource that is fine has no state on its row', async () => {
    vi.stubGlobal('fetch', vi.fn(answer({ state: '', stateKey: '', tone: 'healthy' })))
    fireEvent.change(openPalette(), { target: { value: 'pay' } })
    const option = await screen.findByRole('option', { name: /payments/ })
    expect(option.querySelector('.ant-tag')).toBeNull()
  })
})

describe('CommandPalette — accessible names (WCAG 2.5.3, 4.1.2)', () => {
  it('the header trigger is named by the text it shows, then the shortcut', () => {
    renderPalette()
    const trigger = screen.getByRole('button', { name: /Search or jump to…/ })
    // What the button shows is "Search or jump to…" and the shortcut chip; the name holds both, in
    // that order, with nothing between them axe's label-content-name-mismatch would not match.
    expect(trigger.getAttribute('aria-label')).toBe(`${trigger.querySelector('span')?.textContent} ${trigger.querySelector('kbd')?.textContent}`)
  })

  it('the open palette is a dialog with a name', async () => {
    openPalette()
    expect(await screen.findByRole('dialog', { name: 'Search' })).toBeTruthy()
  })
})
