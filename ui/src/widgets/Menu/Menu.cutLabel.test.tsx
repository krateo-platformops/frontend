// @vitest-environment jsdom
/**
 * A side-menu label the rail cuts to an ellipsis ("Revisione della piattaform…" at 1240) is given in full as the row's title
 * when the row is hovered or focused; a label that fits has none (nothing to repeat). jsdom has no layout, so the widths are set by hand.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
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

vi.stubGlobal('ResizeObserver', class {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
})

afterEach(cleanup)

const renderNav = () => render(
  <Menu
    resourcesRefs={{ items: [] }}
    uid='nav'
    widgetData={{ allowedResources: ['flexes'], items: [{ label: 'Revisione della piattaforma', order: 1, path: '/platform-review' }, { label: 'Alerts', order: 2, path: '/alerts' }], mode: 'inline' }}
  />,
)

/** What the layout would say about the row's label: how wide its text is, and how much room it has. */
const measure = (row: HTMLElement, scrollWidth: number, clientWidth: number) => {
  const content = row.querySelector('.ant-menu-title-content') as HTMLElement
  Object.defineProperty(content, 'scrollWidth', { configurable: true, value: scrollWidth })
  Object.defineProperty(content, 'clientWidth', { configurable: true, value: clientWidth })
}

describe('a label the rail cuts', () => {
  it('gives the whole label as the row\u2019s title when hovered', () => {
    renderNav()
    const row = screen.getByRole('menuitem', { name: 'Revisione della piattaforma' })
    expect(row.getAttribute('title')).toBeNull()
    measure(row, 168, 120)
    fireEvent.mouseEnter(row)
    expect(row.getAttribute('title')).toBe('Revisione della piattaforma')
  })

  it('and when focused with the keyboard', () => {
    renderNav()
    const row = screen.getByRole('menuitem', { name: 'Revisione della piattaforma' })
    measure(row, 168, 120)
    fireEvent.focus(row)
    expect(row.getAttribute('title')).toBe('Revisione della piattaforma')
  })

  it('CONTROL: a label that fits carries no title, so nothing repeats what is there', () => {
    renderNav()
    const row = screen.getByRole('menuitem', { name: 'Alerts' })
    measure(row, 40, 120)
    fireEvent.mouseEnter(row)
    expect(row.getAttribute('title')).toBeNull()
  })

  it('takes the title back when the rail is wide enough again', () => {
    renderNav()
    const row = screen.getByRole('menuitem', { name: 'Revisione della piattaforma' })
    measure(row, 168, 120)
    fireEvent.mouseEnter(row)
    expect(row.getAttribute('title')).not.toBeNull()
    measure(row, 168, 200)
    fireEvent.mouseEnter(row)
    expect(row.getAttribute('title')).toBeNull()
  })
})
