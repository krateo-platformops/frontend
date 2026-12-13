// @vitest-environment jsdom
/**
 * Accessibility regression tests for ListView's clickable rows.
 *
 * WCAG 2.1 SC 2.1.1 (Keyboard): a row that navigates on click must be operable by keyboard alone
 * — focusable (tabIndex), announced as an actionable control (role=button), and activated by
 * Enter/Space. `Table` fixed this and documented the standard; ListView reproduced the original
 * mouse-only shape across four navigable variants, including the card tile behind the Marketplace
 * grid.
 *
 * The second half matters as much as the first: a row with NO destination must stay inert, or
 * keyboard users collect tab stops that do nothing.
 */
import { cleanup, fireEvent, render } from '@testing-library/react'
import { App } from 'antd'
import type * as ReactRouter from 'react-router'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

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

const navigateSpy = vi.fn()
vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof ReactRouter>()),
  useNavigate: () => navigateSpy,
}))

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }),
}))

import { ListView } from './ListView'

const renderList = (navigateTo?: string) => render(
  <MemoryRouter>
    <App>
      <ListView
        itemTemplate={{ primaryText: '{name}', ...(navigateTo ? { navigateTo } : {}) }}
        items={[{ name: 'Row one' }]}
        rowKey='a11y-test'
      />
    </App>
  </MemoryRouter>,
)

const firstRow = (container: HTMLElement) => container.querySelector('.ant-list-item')

describe('ListView — clickable rows are keyboard-operable', () => {
  afterEach(() => {
    cleanup()
    navigateSpy.mockClear()
  })

  it('a navigating row is a plain list item whose title is a link', () => {
    const { container } = renderList('/compositions/ns/name')
    const row = firstRow(container)
    const link = row?.querySelector('a')

    expect(row?.tagName).toBe('LI')
    expect(row?.getAttribute('role')).toBeNull()
    expect(row?.getAttribute('tabindex')).toBeNull()
    expect(link?.getAttribute('href')).toBe('/compositions/ns/name')
    expect(link?.textContent).toBe('Row one')
  })

  it('the list is a list of list items, with no heading inside a row', () => {
    const { container } = renderList('/compositions/ns/name')

    expect([...container.querySelectorAll('ul.ant-list-items > *')].every((child) => child.tagName === 'LI' && child.getAttribute('role') === null)).toBe(true)
    expect(container.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull()
  })

  it('a click on the link navigates through the router', () => {
    const { container } = renderList('/compositions/ns/name')
    fireEvent.click(container.querySelector('a')!)

    expect(navigateSpy).toHaveBeenCalledWith('/compositions/ns/name')
  })

  it('a modified click is left to the browser (open in a new tab)', () => {
    const { container } = renderList('/compositions/ns/name')
    fireEvent.click(container.querySelector('a')!, { ctrlKey: true })

    expect(navigateSpy).not.toHaveBeenCalled()
  })

  it('an external destination opens in a new tab, as a link', () => {
    const { container } = renderList('https://example.com/x')
    const link = container.querySelector('a')!
    fireEvent.click(link)

    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    expect(navigateSpy).not.toHaveBeenCalled()
  })

  it('a row with NO destination stays inert — no link, no role, no tab stop', () => {
    // Without this, every non-navigating row becomes a focus target that does nothing, which is
    // its own accessibility defect rather than a fix.
    const { container } = renderList()
    const row = firstRow(container)

    expect(row?.querySelector('a')).toBeNull()
    expect(row?.getAttribute('role')).toBeNull()
    expect(row?.getAttribute('tabindex')).toBeNull()
  })
})
