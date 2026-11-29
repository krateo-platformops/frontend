// @vitest-environment jsdom
/**
 * Where `/` lands: the Menu follows `widgetData.home`, which sidebar-nav resolves for the viewer
 * (the declared home when they may see it, else the first page of their navigation), and keeps
 * today's first-route redirect when the field is absent or empty (an old portal, or none declared).
 * The same rule serves NavRoutesPrefetch, through `landingPath`.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AppRoute } from '../../context/RoutesContext'

import { landingPath } from './navModel'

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

const routes: AppRoute[] = [
  { path: '/compositions', resourceRefId: 'page-compositions' },
  { path: '/dashboard', resourceRefId: 'page-dashboard' },
]
const items = [
  { label: 'Compositions', order: 2, path: '/compositions' },
  { label: 'Dashboard', order: 1, path: '/dashboard' },
]

const renderMenu = (home?: string) =>
  render(<Menu resourcesRefs={{ items: [] }} uid='nav' widgetData={{ allowedResources: ['flexes'], home, items } as never} />)

beforeEach(() => {
  navigate.mockClear()
  menuRoutesRef.current = routes
})
afterEach(cleanup)

describe('the Menu redirects `/` to the home sidebar-nav resolved', () => {
  it('the declared home, when the viewer may see it: the home, not the first route', () => {
    renderMenu('/dashboard')
    expect(navigate).toHaveBeenCalledWith('/dashboard')
  })

  it('the declared home is not the viewer\'s: sidebar-nav resolved the first route of their navigation, and that is followed', () => {
    renderMenu('/compositions')
    expect(navigate).toHaveBeenCalledWith('/compositions')
  })

  it('no home declared (empty field): today\'s behaviour, the first route', () => {
    renderMenu('')
    expect(navigate).toHaveBeenCalledWith('/compositions')
  })

  it('an old portal, without the field: the first route', () => {
    renderMenu(undefined)
    expect(navigate).toHaveBeenCalledWith('/compositions')
  })
})

describe('landingPath (NavRoutesPrefetch\'s redirect too)', () => {
  it.each([
    ['home set', '/dashboard', '/dashboard'],
    ['home empty', '', '/compositions'],
    ['home absent', undefined, '/compositions'],
  ])('%s', (_name, home, expected) => {
    expect(landingPath(home, routes)).toBe(expected)
  })
})
