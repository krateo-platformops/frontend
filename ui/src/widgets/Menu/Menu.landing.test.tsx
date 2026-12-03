// @vitest-environment jsdom
/**
 * Where `/` lands (navModel `landingOf`, written out at Menu.schema.json items[].home): the first
 * ALLOWED route item with `home: true`, else the first allowed route item. Allowed is the ref's
 * (a denied ref is absent from resourcesRefs), and an item with no ref is allowed. The Menu redirects
 * there; NavRoutesPrefetch reads the same `landing` from buildNavModel.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AppRoute } from '../../context/RoutesContext'

import { buildNavModel, type InlineNavItem } from './navModel'

const navigate = vi.fn()
const menuRoutesRef: { current: AppRoute[] } = { current: [] }

vi.mock('react-router', () => ({
  useLocation: () => ({ pathname: '/', search: '' }),
  useNavigate: () => navigate,
}))
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { params: { FRONTEND_NAMESPACE: 'krateo-system' } } }),
}))
vi.mock('../../context/RoutesContext', () => ({
  createRoute: (route: unknown) => route,
  useRoutesContext: () => ({ menuRoutes: menuRoutesRef.current, registerRoutes: vi.fn(), updateMenuRoutes: vi.fn() }),
}))

const { Menu } = await import('./Menu')

vi.stubGlobal('ResizeObserver', class {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
})
vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(),
  addListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
  matches: false,
  media: query,
  onchange: null,
  removeEventListener: vi.fn(),
  removeListener: vi.fn(),
}))

const ref = (id: string) => ({ allowed: true, id, path: `/call?resource=flexes&name=${id}`, payload: {}, verb: 'GET' as const })
const refs = (...ids: string[]) => ({ items: ids.map(ref) })

const comps: InlineNavItem = { label: 'Compositions', order: 2, path: '/compositions', resourceRefId: 'page-compositions' }
const dash: InlineNavItem = { home: true, label: 'Dashboard', order: 50, path: '/dashboard', resourceRefId: 'page-dashboard' }
const other: InlineNavItem = { home: true, label: 'Other', order: 60, path: '/other', resourceRefId: 'page-other' }

const landingFor = (items: InlineNavItem[], ids: string[]) => buildNavModel(items, refs(...ids), 'krateo-system').landing

const renderMenu = (items: InlineNavItem[], ids: string[]) => {
  menuRoutesRef.current = buildNavModel(items, refs(...ids), 'krateo-system').routes
  return render(<Menu resourcesRefs={refs(...ids)} uid='nav' widgetData={{ allowedResources: ['flexes'], items }} />)
}

beforeEach(() => { navigate.mockClear() })
afterEach(cleanup)

const ALL = ['page-compositions', 'page-dashboard', 'page-other']

describe('`/` opens the first allowed home, else the first allowed route (the Menu redirect)', () => {
  it('home allowed: the home, though it sorts after another page', () => {
    renderMenu([comps, dash], ALL)
    expect(navigate).toHaveBeenCalledWith('/dashboard')
  })

  it('home denied (its ref was dropped): the first allowed route', () => {
    renderMenu([comps, dash], ['page-compositions'])
    expect(navigate).toHaveBeenCalledWith('/compositions')
  })

  it('no home: today\'s behaviour, the first route', () => {
    renderMenu([comps, { ...dash, home: undefined }], ALL)
    expect(navigate).toHaveBeenCalledWith('/compositions')
  })

  it('an old portal, whose items carry no `home` at all: the first route', () => {
    renderMenu([{ label: 'Compositions', order: 2, path: '/compositions' }, { label: 'Dashboard', order: 1, path: '/dashboard' }], [])
    expect(navigate).toHaveBeenCalledWith('/dashboard')
  })

  it('two homes: the first in order wins', () => {
    renderMenu([other, dash, comps], ALL)
    expect(navigate).toHaveBeenCalledWith('/dashboard')
  })
})

describe('landing, by rule (what NavRoutesPrefetch follows too)', () => {
  it('two homes, the first denied: the second', () => {
    expect(landingFor([dash, other], ['page-other'])).toBe('/other')
  })

  it('every home denied: the first allowed route, not a denied one', () => {
    expect(landingFor([{ ...comps, order: 1 }, dash], ['page-dashboard'])).toBe('/dashboard')
    expect(landingFor([{ ...comps, order: 1 }, { ...dash, home: undefined }, other], ['page-other'])).toBe('/other')
  })

  it('a link-only item registers no route, so it is never the landing, home or not', () => {
    const link: InlineNavItem = { home: true, label: 'Desk', linkOnly: true, order: 1, path: '/service-desk/team-a' }
    expect(landingFor([link, comps], ALL)).toBe('/compositions')
  })

  it('an item with no resourceRefId is allowed (no ref to gate on), a route-only one included', () => {
    expect(landingFor([{ order: 1, path: '/search' }, comps], ['page-compositions'])).toBe('/search')
  })

  it('no route item is allowed: undefined, and the caller keeps the first route', () => {
    expect(landingFor([comps, dash], ['unrelated'])).toBeUndefined()
  })
})
