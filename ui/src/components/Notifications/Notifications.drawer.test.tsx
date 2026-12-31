// @vitest-environment jsdom
/**
 * The notifications drawer, as a person reads it: what is new since they last looked, warnings first
 * and grouped, a row that cannot lead anywhere says so, and the footer says what it offers and what it
 * is not showing. "Seen" is kept in this browser only.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AppRoute } from '../../context/RoutesContext'
import type { SSEK8sEvent } from '../../utils/types'

import { NotificationsDrawer, pluralCache } from './Notifications'
import { SEEN_STORAGE_KEY } from './notificationsModel'

const harness = vi.hoisted(() => ({
  notifications: [] as unknown[],
  routes: [] as unknown[],
  setOpen: vi.fn(),
}))
const navigateMock = vi.fn()

vi.mock('./NotificationsContext', () => ({
  useNotifications: () => ({
    isLoading: false,
    notifications: harness.notifications,
    open: true,
    scope: { kind: 'unscoped' },
    setOpen: harness.setOpen,
  }),
}))
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ deniedRoutes: [], menuRoutes: harness.routes }) }))
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } } }) }))
vi.mock('../../utils/getAccessToken', () => ({ getAccessToken: () => 'tok' }))
vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useNavigate: () => navigateMock,
}))

const NOW = Date.parse('2026-12-14T12:00:00Z')

const event = (over: Partial<SSEK8sEvent> & { name: string }): SSEK8sEvent => ({
  involvedObject: { apiVersion: 'v1', kind: 'Pod', name: over.name, namespace: 'shop' },
  lastTimestamp: new Date(NOW - 60_000).toISOString(),
  message: `message ${over.name}`,
  reason: `Reason${over.name}`,
  type: 'Normal',
  ...over,
} as SSEK8sEvent)

const route = (path: string): AppRoute => ({ path, resourceRefId: path })

const renderDrawer = () => render(<NotificationsDrawer />)

beforeAll(() => {
  // antd + jsdom compatibility shims
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  pluralCache.clear()
  navigateMock.mockClear()
  harness.setOpen.mockClear()
  harness.routes = []
  harness.notifications = []
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ plural: 'pods' }), { status: 200 }))))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('NotificationsDrawer — new since last looked', () => {
  it('marks rows newer than the last look and counts them in the header', () => {
    localStorage.setItem(SEEN_STORAGE_KEY, String(NOW - 3_600_000))
    harness.notifications = [
      event({ lastTimestamp: new Date(NOW - 60_000).toISOString(), name: 'a' }),
      event({ lastTimestamp: new Date(NOW - 2 * 3_600_000).toISOString(), name: 'b' }),
    ]
    renderDrawer()

    expect(screen.getByText('1 new')).toBeTruthy()
    expect(screen.getAllByRole('img', { name: 'New' })).toHaveLength(1)
  })

  it('marks nothing new the first time, then "Mark all as seen" clears the dots', () => {
    harness.notifications = [event({ name: 'a' })]
    renderDrawer()
    expect(screen.queryByText(/ new$/)).toBeNull()
    cleanup()

    localStorage.setItem(SEEN_STORAGE_KEY, String(NOW - 3_600_000))
    renderDrawer()
    expect(screen.getByText('1 new')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Mark all as seen' }))
    expect(screen.queryByText('1 new')).toBeNull()
    expect(Number(localStorage.getItem(SEEN_STORAGE_KEY))).toBe(NOW)
  })
})

describe('NotificationsDrawer — grouping and footer', () => {
  it('lists Warnings first under their own heading, repeat count and time on the reason line', () => {
    harness.notifications = [
      event({ name: 'ok', type: 'Normal' }),
      event({ name: 'w', type: 'Warning' }),
      event({ name: 'w', type: 'Warning' }),
    ]
    renderDrawer()

    const groups = screen.getAllByRole('region')
    expect(groups.map((group) => group.getAttribute('aria-label'))).toEqual(['Warnings', 'Other'])
    expect(groups[0].textContent).toContain('Reasonw')
    expect(groups[0].textContent).toContain('×2')
  })

  it('a row says what it is about (the object) and does not repeat its group as a tag', () => {
    harness.notifications = [event({ name: 'w', type: 'Warning' })]
    renderDrawer()

    const [warnings] = screen.getAllByRole('region')
    expect(warnings.textContent).toContain('Pod/w')
    expect(Array.from(warnings.querySelectorAll('span')).map((node) => node.textContent)).not.toContain('Warning')
  })

  it('a row without a type shows no tag at all, not "Unknown"', () => {
    harness.notifications = [event({ name: 'w', type: undefined })]
    renderDrawer()

    expect(document.body.textContent).toContain('Pod/w')
    expect(document.body.textContent).not.toMatch(/Unknown/)
  })

  it('offers Open Incidents only when the person can open it', () => {
    harness.notifications = [event({ name: 'a' })]
    renderDrawer()
    expect(screen.queryByRole('button', { name: 'Open Incidents' })).toBeNull()
    cleanup()

    harness.routes = [route('/incidents')]
    renderDrawer()
    fireEvent.click(screen.getByRole('button', { name: 'Open Incidents' }))
    expect(navigateMock).toHaveBeenCalledWith('/incidents')
  })

  it('says how many older events it is not showing past the cap', () => {
    harness.notifications = Array.from({ length: 53 }, (_, index) => event({ name: `p${index}` }))
    renderDrawer()

    expect(screen.getByText(/Showing the 50 most recent of 53 events\./)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Show 3 older' }))
    expect(screen.queryByText(/most recent of 53/)).toBeNull()
    expect(screen.queryByRole('button', { name: /older/ })).toBeNull()
  })
})

describe('NotificationsDrawer — a page that cannot be opened', () => {
  it('says so on the row from the start, and the row is not a link', async () => {
    harness.notifications = [event({ name: 'a' })]
    harness.routes = [route('/dashboard')]
    renderDrawer()

    await waitFor(() => { expect(screen.getByText('Can’t open this page: it is not available to you.')).toBeTruthy() })
    // Not a button, not a tab stop: nothing to click and nothing that does nothing.
    expect(screen.queryByRole('button', { name: /Reasona/ })).toBeNull()
    expect(screen.getByText('message a').closest('.ant-list-item')?.hasAttribute('tabindex')).toBe(false)
    expect(navigateMock).not.toHaveBeenCalled()
  })

  it('navigates when the route table has a page for it', async () => {
    harness.notifications = [event({ name: 'a' })]
    harness.routes = [route('/resources/{namespace}/{group}/{version}/{plural}/{name}')]
    renderDrawer()

    const row = await screen.findByRole('button', { name: /Reasona/ })
    fireEvent.click(row)
    await waitFor(() => { expect(navigateMock).toHaveBeenCalled() })
    expect(screen.queryByText('Can’t open this page: it is not available to you.')).toBeNull()
    expect(harness.setOpen).toHaveBeenCalledWith(false)
  })
})
