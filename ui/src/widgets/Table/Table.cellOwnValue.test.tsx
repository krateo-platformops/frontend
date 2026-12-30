// @vitest-environment jsdom
/**
 * #1538: a `type: number` cell with `decimalValue` (the CRD's "value if type = number or decimal"; `numberValue` is an integer
 * there) showed a dash, and an icon or number cell took its column's colour instead of its own `color`.
 */
import { library } from '@fortawesome/fontawesome-svg-core'
import { fas } from '@fortawesome/free-solid-svg-icons'
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })
vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ getFilteredData: (data: unknown) => data }) }))

import { resolveTextColor } from '../../theme/palette'

import Table from './Table'
import type { TableWidgetData } from './Table'
import { getCellSortValue } from './tableSorting'

library.add(fas)
afterEach(cleanup)

const make = (): TableWidgetData => ({
  columns: [{ title: 'Price', valueKey: 'price' }, { title: 'Seats', valueKey: 'seats' }, { title: 'State', valueKey: 'state' }],
  dataSource: [[
    { decimalValue: '9.99', kind: 'jsonSchemaType', type: 'number', valueKey: 'price' },
    { color: 'red', kind: 'jsonSchemaType', numberValue: 5, type: 'number', valueKey: 'seats' },
    { color: 'green', kind: 'icon', stringValue: 'fa-circle', valueKey: 'state' },
  ]],
  resizableColumns: false,
} as unknown as TableWidgetData)

/** The colour as the browser writes it back from a style. */
const toCss = (colour: string): string => {
  const probe = document.createElement('i')
  probe.style.color = colour
  return probe.style.color
}

const draw = () => render(<MemoryRouter><App><Table resourcesRefs={{ items: [] }} uid='c' widget={{} as never} widgetData={make()} /></App></MemoryRouter>)
const cellsOf = (container: HTMLElement) => Array.from(container.querySelectorAll('tbody tr.ant-table-row td'))

describe('Table — a cell\'s own value and colour (#1538)', () => {
  it('a number cell with decimalValue shows the decimal, not a dash', () => {
    const { container } = draw()
    expect(cellsOf(container)[0].textContent).toBe('9.99')
  })

  it('a number cell takes its own colour', () => {
    const { container } = draw()
    const span = cellsOf(container)[1].querySelector('span') as HTMLElement
    expect(span.style.color).toBe(toCss(resolveTextColor('red') ?? ''))
  })

  it('an icon cell takes its own colour', () => {
    const { container } = draw()
    const icon = cellsOf(container)[2].querySelector('svg') as SVGElement
    expect(icon.getAttribute('color')).toBe(resolveTextColor('green'))
  })

  it('a number cell with decimalValue sorts by it', () => {
    expect(getCellSortValue({ decimalValue: '9.99', kind: 'jsonSchemaType', type: 'number', valueKey: 'price' } as never)).toBe(9.99)
  })
})
