// @vitest-environment jsdom
/**
 * A row action's extras reach EVERY widget inside the drawer or modal it opens: the drawer of the
 * mockup is a Flex holding a Descriptions and the remediation Form, each read by its own
 * `useWidgetQuery`. The extras ride in each read's `?extras=` (so each has its own query key per row),
 * a widget outside the drawer is unaffected, and a drawer opened with none reads as it always did.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { useWidgetQuery } from '../hooks/useWidgetQuery'
import Drawer, { closeDrawer, openDrawer } from '../widgets/Drawer/Drawer'
import Modal, { closeModal, openModal } from '../widgets/Modal/Modal'

vi.mock('./ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', SNOWPLOW_IDENTITY_INJECTION: 'true', WIDGET_LIVE_REFRESH_ENABLED: false } } }),
}))

const DESCRIPTIONS = '/call?resource=descriptions&apiVersion=widgets.templates.krateo.io/v1beta1&name=violation-facts&namespace=ns'
const FORM = '/call?resource=forms&apiVersion=widgets.templates.krateo.io/v1beta1&name=fix-tag&namespace=ns'
const OUTSIDE = '/call?resource=tables&apiVersion=widgets.templates.krateo.io/v1beta1&name=violations&namespace=ns'

// What the drawer's widget is: a Flex holding a Descriptions and a Form, each fetched on its own.
vi.mock('../components/WidgetRenderer', async () => {
  const { useWidgetQuery: read } = await import('../hooks/useWidgetQuery')
  const Reader = ({ endpoint, label }: { endpoint: string; label: string }) => {
    read(endpoint)
    return <span>{label}</span>
  }
  const Tree = () => (
    <div data-testid='flex'>
      <Reader endpoint={DESCRIPTIONS} label='descriptions' />
      <Reader endpoint={FORM} label='form' />
    </div>
  )
  return { default: Tree }
})

const fetchMock = vi.fn((): Promise<Response> => Promise.resolve(new Response(JSON.stringify({ kind: 'Form', metadata: { name: 'x' }, status: { widgetData: {} } }), { headers: { 'Content-Type': 'application/json' }, status: 200 })))
const requests = () => fetchMock.mock.calls.map((call) => {
  const url = new URL(String((call as unknown as [string])[0]))
  return { extras: url.searchParams.get('extras'), name: url.searchParams.get('name') }
})
const extrasOf = (name: string) => requests().filter((request) => request.name === name).map((request) => request.extras)

const Outside = () => {
  useWidgetQuery(OUTSIDE)
  return <span>outside</span>
}

const mount = () => render(
  <MemoryRouter initialEntries={['/violations']}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Outside />
      <Drawer />
      <Modal />
    </QueryClientProvider>
  </MemoryRouter>,
)

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class {
    disconnect = noop
    observe = noop
    unobserve = noop
  }
})
beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  act(() => {
    closeDrawer()
    closeModal()
  })
  cleanup()
  vi.unstubAllGlobals()
})

describe('drawer extras reach the whole drawer subtree', () => {
  it('the Form nested in the Flex, and its sibling, are read with the row\'s extras, a different row with its own', async () => {
    mount()
    act(() => { openDrawer({ extras: { violationId: 'v-1' }, title: 'Fix', widgetEndpoint: FORM }) })
    await waitFor(() => { expect(extrasOf('fix-tag')).toContain('{"violationId":"v-1"}') })
    expect(extrasOf('violation-facts')).toContain('{"violationId":"v-1"}')
    act(() => { openDrawer({ extras: { violationId: 'v-2' }, title: 'Fix', widgetEndpoint: FORM }) })
    await waitFor(() => { expect(extrasOf('fix-tag')).toContain('{"violationId":"v-2"}') })
    expect(extrasOf('violation-facts')).toContain('{"violationId":"v-2"}')
  })

  it('a widget outside the drawer is read without them', async () => {
    mount()
    act(() => { openDrawer({ extras: { violationId: 'v-1' }, title: 'Fix', widgetEndpoint: FORM }) })
    await waitFor(() => { expect(extrasOf('fix-tag').length).toBeGreaterThan(0) })
    expect(extrasOf('violations')).toEqual([null])
  })

  it('a drawer opened by an action without extras reads as before', async () => {
    mount()
    act(() => { openDrawer({ title: 'Fix', widgetEndpoint: FORM }) })
    await waitFor(() => { expect(extrasOf('fix-tag').length).toBeGreaterThan(0) })
    expect(extrasOf('fix-tag')).toEqual([null])
    expect(extrasOf('violation-facts')).toEqual([null])
  })
})

describe('modal extras reach the whole modal subtree', () => {
  it('both widgets of the modal are read with the row\'s extras, the one outside is not', async () => {
    mount()
    act(() => { openModal({ extras: { violationId: 'v-1' }, title: 'Fix', widgetEndpoint: FORM }) })
    await waitFor(() => { expect(extrasOf('fix-tag')).toContain('{"violationId":"v-1"}') })
    expect(extrasOf('violation-facts')).toContain('{"violationId":"v-1"}')
    expect(extrasOf('violations')).toEqual([null])
  })

  it('without extras it reads as before', async () => {
    mount()
    act(() => { openModal({ title: 'Fix', widgetEndpoint: FORM }) })
    await waitFor(() => { expect(extrasOf('fix-tag').length).toBeGreaterThan(0) })
    expect(extrasOf('fix-tag')).toEqual([null])
    expect(screen.getByText('outside')).toBeTruthy()
  })
})
