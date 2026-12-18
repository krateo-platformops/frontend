// @vitest-environment jsdom
/**
 * AN ENTRY'S COUNT BADGE (FE-D6): a page's `krateo.io/nav-badge`, passed through as `badge`.
 *
 * Every portal page declares a `krateo.io/nav-group`, and restaction.sidebar-nav passes it through
 * on each item. A run of consecutive entries (in `order`) with the same group renders under one
 * heading carrying its name; an entry with no group renders with no heading, so a nav from before
 * groups existed looks exactly as it did. Each entry shows its page's icon, which the Menu's CSS
 * used to hide (`display: none`), and the selected row is a tint plus an accent bar, not a block.
 *
 * Geometry (one left edge, row height, the header band) needs a layout engine and is measured in
 * Chromium by visual/sidebar.spec.ts; the colours' contrast on the rail is in
 * theme/tokens.contrast.test.ts. This holds the structure and which tokens the stylesheet paints with.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { library } from '@fortawesome/fontawesome-svg-core'
import { fas } from '@fortawesome/free-solid-svg-icons'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('react-router', () => ({
  useLocation: () => ({ pathname: '/compositions/krateo-system' }),
  useNavigate: () => vi.fn(),
}))
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { params: { FRONTEND_NAMESPACE: 'krateo-system' } } }),
}))
vi.mock('../../context/RoutesContext', () => ({
  createRoute: (route: unknown) => route,
  useRoutesContext: () => ({ menuRoutes: [], registerRoutes: vi.fn(), updateMenuRoutes: vi.fn() }),
}))

const { Menu } = await import('./Menu')
const { badgeOf } = await import('./navModel')

// The app registers the solid set at startup (App.tsx); the nav's icons are names in it.
library.add(fas)

vi.stubGlobal('ResizeObserver', class {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
})

afterEach(cleanup)

type Item = { badge?: number; icon?: string; label: string; order: number; path: string }

const renderNav = (items: Item[]) => render(
  <Menu resourcesRefs={{ items: [] }} uid='nav' widgetData={{ allowedResources: ['flexes'], items, mode: 'inline' }} />
)

describe('the count badge', () => {
  it('draws a positive count beside the label and names it for a screen reader', () => {
    const { container } = renderNav([{ badge: 3, label: 'Access requests', order: 1, path: '/access-requests' }])
    expect(container.querySelector('.ant-badge-count')?.textContent).toBe('3')
    expect(screen.getByRole('menuitem').textContent).toContain('3 waiting')
  })

  it('puts the same antd badge on the icon for the folded rail (99+ above 99), and the count in the tooltip text', () => {
    const { container } = renderNav([{ badge: 3, icon: 'fa-bell', label: 'Access requests', order: 1, path: '/access-requests' }])
    // Menu.module.css draws it only in the folded rail; it is decoration, the row's name carries the number.
    const onIcon = container.querySelector('.ant-menu-item-icon .ant-badge')
    expect(onIcon?.querySelector('.ant-badge-count')?.textContent).toBe('3')
    expect(onIcon?.getAttribute('aria-hidden')).toBe('true')
    expect(screen.getByRole('menuitem').getAttribute('title')).toBe('Access requests, 3 waiting')
    const { container: big } = renderNav([{ badge: 250, icon: 'fa-bell', label: 'Big', order: 1, path: '/big' }])
    expect(big.querySelector('.ant-menu-item-icon .ant-badge-count')?.textContent).toBe('99+')
  })

  it('draws no badge on the icon and no title for an entry without a count', () => {
    const { container } = renderNav([{ icon: 'fa-bell', label: 'Alerts', order: 1, path: '/alerts' }])
    expect(container.querySelector('.ant-menu-item-icon .ant-badge')).toBeNull()
    expect(screen.getByRole('menuitem').getAttribute('title')).toBeNull()
  })

  it('caps the drawn count at 99+', () => {
    const { container } = renderNav([{ badge: 250, label: 'Access requests', order: 1, path: '/access-requests' }])
    expect(container.querySelector('.ant-badge-count')?.textContent).toBe('99+')
  })

  it.each([0, -2, 1.5, undefined])('draws none for %s, and the row is as it was', (badge) => {
    const { container } = renderNav([{ badge, label: 'Compositions', order: 1, path: '/compositions' }] as Item[])
    expect(container.querySelector('.ant-badge')).toBeNull()
    expect(screen.getByRole('menuitem').textContent).toBe('Compositions')
  })
})

describe('badgeOf', () => {
  it('keeps only a positive whole number', () => {
    expect(badgeOf(4)).toBe(4)
    expect([0, -1, 2.5, NaN, '3', null, undefined].map(badgeOf)).toEqual([undefined, undefined, undefined, undefined, undefined, undefined, undefined])
  })
})

describe('the badge look (the stylesheet)', () => {
  const css = readFileSync(join(__dirname, 'Menu.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

  it('rings the badge with the rail ground, in the row and on the icon, not the container white', () => {
    expect(css).toMatch(/\.navBadge,\s*\.iconBadge\s*\{\s*:global\(\.ant-badge-count\)\s*\{\s*box-shadow: 0 0 0 1px var\(--krateo-nav-gradient-end\)/)
  })

  it('draws the icon badge only in the folded rail', () => {
    expect(css).toMatch(/\.iconBadge \{\s*display: none/)
    expect(css).toMatch(/inline-collapsed\) \.iconBadge \{\s*display: block/)
  })
})
