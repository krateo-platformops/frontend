// @vitest-environment jsdom
/**
 * A Table cell's `href`: the cell's content is a real link (a component's name opens its page).
 *
 * The rules are a navigate action's: an in-app route goes through the router, an http(s) URL opens in a new
 * tab, anything else is no link at all. The counter-cases are the point: `javascript:`, `data:` and a
 * protocol-relative `//host` leave the cell as plain text, and a cell without `href` renders as it always has.
 */
import { library } from '@fortawesome/fontawesome-svg-core'
import { fas } from '@fortawesome/free-solid-svg-icons'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App } from 'antd'
import type * as ReactRouter from 'react-router'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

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

library.add(fas)

const navigateSpy = vi.fn()
vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof ReactRouter>()),
  useNavigate: () => navigateSpy,
}))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ getFilteredData: (data: unknown) => data }),
}))

import Table from './Table'
import type { TableWidgetData } from './Table'


type Cell = NonNullable<TableWidgetData['dataSource']>[number][number]

const table = (nameCell: Partial<Cell> = {}, extra: Partial<TableWidgetData> = {}) => ({
  columns: [
    { title: 'Name', valueKey: 'name' },
    { title: 'State', valueKey: 'state' },
  ],
  dataSource: [[
    { kind: 'jsonSchemaType', stringValue: 'snowplow', type: 'string', valueKey: 'name', ...nameCell },
    { kind: 'jsonSchemaType', stringValue: 'Ready', type: 'string', valueKey: 'state' },
  ]],
  ...extra,
}) as unknown as TableWidgetData

const renderTable = (widgetData: TableWidgetData) => render(
  <MemoryRouter>
    <App>
      <Table resourcesRefs={{ items: [] }} uid='links' widget={{} as never} widgetData={widgetData} />
    </App>
  </MemoryRouter>,
)

afterEach(() => {
  cleanup()
  navigateSpy.mockClear()
  vi.restoreAllMocks()
})

describe('Table — a cell with `href`', () => {
  it('draws the content as a link a keyboard and a screen reader can use', () => {
    renderTable(table({ href: '/observability/component/snowplow' }))
    const link = screen.getByRole('link', { name: 'snowplow' })

    expect(link.getAttribute('href')).toBe('/observability/component/snowplow')
    expect(link.getAttribute('target')).toBeNull()
    expect(screen.getAllByRole('link')).toHaveLength(1)
  })

  it('follows an in-app route through the router on a plain click, and the row does not also navigate', () => {
    renderTable(table({ href: '/observability/component/snowplow' }, { rowNavigateTo: '/row/{state}' } as Partial<TableWidgetData>))

    fireEvent.click(screen.getByRole('link', { name: 'snowplow' }))

    expect(navigateSpy).toHaveBeenCalledTimes(1)
    expect(navigateSpy.mock.calls[0][0]).toBe('/observability/component/snowplow')
  })

  it('leaves a modified click to the browser (new tab, new window)', () => {
    renderTable(table({ href: '/observability/component/snowplow' }))

    fireEvent.click(screen.getByRole('link', { name: 'snowplow' }), { ctrlKey: true })
    fireEvent.click(screen.getByRole('link', { name: 'snowplow' }), { metaKey: true })
    fireEvent.click(screen.getByRole('link', { name: 'snowplow' }), { button: 1 })

    expect(navigateSpy).not.toHaveBeenCalled()
  })

  it('opens an http(s) URL in a new tab with noopener noreferrer, and never through the router', () => {
    renderTable(table({ href: 'https://example.com/a?b=1' }))
    const link = screen.getByRole('link', { name: 'snowplow' })

    fireEvent.click(link)

    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    expect(navigateSpy).not.toHaveBeenCalled()
  })

  it.each([
    // eslint-disable-next-line no-script-url -- the refused address under test
    ['javascript:', 'javascript:alert(1)'],
    ['data:', 'data:text/html,<script>alert(1)</script>'],
    ['protocol-relative', '//evil.example/x'],
    ['a backslash path', '/\\evil.example/x'],
    ['a relative path', 'observability/x'],
    ['a tab hiding a host', '/\t/evil.example/x'],
    ['mailto:', 'mailto:a@b.c'],
  ])('is no link for %s: the content is drawn as plain text', (_name, href) => {
    renderTable(table({ href }))

    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('snowplow')).toBeTruthy()
  })

  it('is no link for an empty href, and a cell without one renders exactly as before', () => {
    const { container } = renderTable(table({ href: '' }))
    const withEmpty = container.innerHTML
    cleanup()
    const { container: plain } = renderTable(table())

    expect(screen.queryByRole('link')).toBeNull()
    expect(plain.innerHTML).toBe(withEmpty)
  })

  it('links only the cell that has an href, not the row\'s other cells', () => {
    renderTable(table({ href: '/x' }))

    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(screen.getByText('Ready').closest('a')).toBeNull()
  })
})
