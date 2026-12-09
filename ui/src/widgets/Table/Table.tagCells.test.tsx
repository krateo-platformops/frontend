// @vitest-environment jsdom
/**
 * A `tag` cell takes a `secondaryText` line (a red NotReady tag with its reason under it), and a tag does
 * not decide whether a column is numeric: a Cost column of numbers with one "Measured, not billed" tag row
 * stays right-aligned, and its tag still fits.
 */
import { cleanup, render } from '@testing-library/react'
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
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ getFilteredData: (data: unknown) => data }),
}))

import Table from './Table'
import type { TableWidgetData } from './Table'
import { columnLayout, isNumericColumn, TAG_GLYPH_EM } from './tableColumnWidths'

afterEach(() => { cleanup() })

type Cell = NonNullable<TableWidgetData['dataSource']>[number][number]

const text = (valueKey: string, stringValue: string): Cell => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const num = (valueKey: string, numberValue: number): Cell => ({ kind: 'jsonSchemaType', numberValue, type: 'number', valueKey })
const tag = (valueKey: string, stringValue: string, extra: Partial<Cell> = {}): Cell => ({ color: 'red', kind: 'tag', stringValue, valueKey, ...extra })

const table = (columns: string[], rows: Cell[][]) => ({
  columns: columns.map((valueKey) => ({ title: valueKey, valueKey })),
  dataSource: rows,
}) as unknown as TableWidgetData

const renderTable = (widgetData: TableWidgetData) => render(
  <MemoryRouter><Table resourcesRefs={{ items: [] }} uid='t' widgetData={widgetData} /></MemoryRouter>,
)

describe('a tag cell and its secondaryText', () => {
  it('shows the reason as a muted second line under the tag', () => {
    const { container } = renderTable(table(['status'], [[tag('status', 'NotReady', { secondaryText: 'Back-off pulling image' })]]))
    const lines = container.querySelector('[class*="twoLines"]')
    expect(lines).not.toBeNull()
    expect(lines?.querySelector('.ant-tag')?.textContent).toBe('NotReady')
    expect(lines?.querySelector('[class*="lineSecondary"]')?.textContent).toBe('Back-off pulling image')
  })

  it('without secondaryText, or with an empty one, the cell is the bare tag, as before', () => {
    const { container } = renderTable(table(['status'], [[tag('status', 'Ready')], [tag('status', 'Pending', { secondaryText: '' })]]))
    expect(container.querySelectorAll('.ant-tag')).toHaveLength(2)
    expect(container.querySelector('[class*="twoLines"]')).toBeNull()
    expect(container.querySelector('[class*="lineSecondary"]')).toBeNull()
  })
})

describe('a tag does not decide whether a column is numeric', () => {
  const cost = [[num('cost', 12.5)], [tag('cost', 'Measured, not billed')], [num('cost', 3)]]

  it('numbers with a tag row stay numeric, and the column is right-aligned', () => {
    expect(isNumericColumn(cost, 'cost')).toBe(true)
    const { container } = renderTable(table(['cost'], cost))
    const cells = [...container.querySelectorAll('tbody tr.ant-table-row td')]
    expect(cells).toHaveLength(3)
    expect(cells.map((cell) => (cell as HTMLElement).style.textAlign)).toEqual(['right', 'right', 'right'])
  })

  it('a column of only tags has no number, so it is not numeric', () => {
    expect(isNumericColumn([[tag('s', 'A')], [tag('s', 'B')]], 's')).toBe(false)
  })

  it('a column mixing text and numbers is still not numeric, tag or no tag, and left-aligned', () => {
    const { container } = renderTable(table(['c'], [[num('c', 1)], [text('c', 'pending')]]))
    expect([...container.querySelectorAll('tbody tr.ant-table-row td')].map((cell) => (cell as HTMLElement).style.textAlign)).toEqual(['', ''])
    expect(isNumericColumn([[num('c', 1)], [text('c', 'pending')]], 'c')).toBe(false)
    expect(isNumericColumn([[num('c', 1)], [text('c', 'pending')], [tag('c', 'X')]], 'c')).toBe(false)
  })

  it('the column is as wide as its widest tag, and as its widest number when that is wider', () => {
    const tokens = { cellFontSize: 14, cellPadding: 16, fontSize: 12, headerFontSize: 11, sorterWidth: 16, tagChrome: 16 }
    const tagFit = Math.ceil('Measured, not billed'.length * 12 * TAG_GLYPH_EM + 16 + 16)
    const [width] = columnLayout([{ title: 'cost', valueKey: 'cost' }], cost, tokens).widths
    expect(width).toBe(tagFit)
    const wide = [[num('cost', 123456789012345)], [tag('cost', 'Hi')]]
    const [wider] = columnLayout([{ title: 'cost', valueKey: 'cost' }], wide, tokens).widths
    expect(wider).toBeGreaterThan(Math.ceil('Hi'.length * 12 * TAG_GLYPH_EM + 32))
  })
})
