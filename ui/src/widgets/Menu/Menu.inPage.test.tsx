// @vitest-environment jsdom
/**
 * A Menu inside a page's content is the page's own menu, not the navigation.
 *
 * frontend#1531: every Menu wrote its routes to the one shared route list, on every render. With the sidebar's Menu and
 * a page's Menu both mounted, each replaced the other's routes and the two re-rendered each other until React gave up
 * (error 185), taking the whole sidebar with it. A page's Menu now leaves the routes alone.
 *
 * frontend#1548: it was drawn with the sidebar's item colour, made for the dark rail: white text on a light page.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { WidgetScopeProvider } from '../../context/WidgetScopeContext'

const navigateMock = vi.fn()
const updateMenuRoutes = vi.fn()
const registerRoutes = vi.fn()
const locationRef = { current: { pathname: '/' } }

vi.mock('react-router', () => ({
  useLocation: () => locationRef.current,
  useNavigate: () => navigateMock,
}))
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { params: { FRONTEND_NAMESPACE: 'krateo-system' } } }),
}))
vi.mock('../../context/RoutesContext', () => ({
  createRoute: (route: unknown) => route,
  useRoutesContext: () => ({
    menuRoutes: [{ path: '/compositions' }],
    registerRoutes,
    updateMenuRoutes,
  }),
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

const items = [
  { label: 'First', order: 10, page: 'none', path: '/demo-page-menu/first' },
  { label: 'Second', order: 20, page: 'none', path: '/demo-page-menu/second' },
]

const menu = <Menu resourcesRefs={{ items: [] }} uid='menu' widgetData={{ allowedResources: ['flexes'], items, mode: 'vertical', theme: 'light' }} />

beforeEach(() => {
  navigateMock.mockClear()
  updateMenuRoutes.mockClear()
  registerRoutes.mockClear()
})
afterEach(() => { cleanup() })

describe('Menu — in a page, or as the navigation', () => {
  it('in a page it writes no routes and redirects nothing', () => {
    render(<WidgetScopeProvider scope='page'>{menu}</WidgetScopeProvider>)

    expect(screen.getByText('First')).toBeTruthy()
    expect(updateMenuRoutes).not.toHaveBeenCalled()
    expect(registerRoutes).not.toHaveBeenCalled()
    expect(navigateMock).not.toHaveBeenCalled()
  })

  it('in a page it is drawn without the sidebar rail styling', () => {
    const { container } = render(<WidgetScopeProvider scope='page'>{menu}</WidgetScopeProvider>)
    const root = container.querySelector('.ant-menu-root')

    expect(root?.className).toContain('pageMenu')
    expect(root?.className).not.toMatch(/(^|\s)menu(\s|$)/)
  })

  it('in the app frame it is the navigation: it writes the routes', () => {
    render(<WidgetScopeProvider scope='chrome'>{menu}</WidgetScopeProvider>)

    expect(updateMenuRoutes).toHaveBeenCalled()
    expect(registerRoutes).toHaveBeenCalled()
  })

  it('with no scope declared (as before) it is the navigation', () => {
    render(menu)

    expect(updateMenuRoutes).toHaveBeenCalled()
  })
})
