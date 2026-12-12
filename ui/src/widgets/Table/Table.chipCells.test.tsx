// @vitest-environment jsdom
/**
 * A string cell with `secondaryVariant: chip` writes its `secondaryText` beside the value, on one line, as a small
 * chip (a tenant's name with its namespace), where without it the text is the muted line under the value.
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

afterEach(() => { cleanup() })

type Cell = NonNullable<TableWidgetData['dataSource']>[number][number]

const named = (extra: Partial<Cell>): Cell => ({ kind: 'jsonSchemaType', secondaryText: 'tenant-redi +2', stringValue: 'redi', type: 'string', valueKey: 'tenant', ...extra })

const table = (columns: string[], rows: Cell[][]) => ({
  columns: columns.map((valueKey) => ({ title: valueKey, valueKey })),
  dataSource: rows,
}) as unknown as TableWidgetData

const renderTable = (widgetData: TableWidgetData) => render(
  <MemoryRouter><Table resourcesRefs={{ items: [] }} uid='t' widgetData={widgetData} /></MemoryRouter>,
)

describe('a string cell and secondaryVariant', () => {
  it('chip: the value and the chip share one line, the chip carrying the second text', () => {
    const { container } = renderTable(table(['tenant'], [[named({ secondaryVariant: 'chip' })]]))
    const line = container.querySelector('[class*="nameChip"]')
    expect(line).not.toBeNull()
    expect(line?.querySelector('[class*="chipMain"]')?.textContent).toBe('redi')
    expect(line?.querySelector('[class*="chip"]:not([class*="chipMain"])')?.textContent).toBe('tenant-redi +2')
    expect(container.querySelector('[class*="twoLines"]')).toBeNull()
    expect(container.querySelector('[class*="lineSecondary"]')).toBeNull()
  })

  it('line, or no variant: the muted second line under the value, as before', () => {
    for (const extra of [{ secondaryVariant: 'line' as const }, {}]) {
      const { container, unmount } = renderTable(table(['tenant'], [[named(extra)]]))
      expect(container.querySelector('[class*="twoLines"] [class*="lineSecondary"]')?.textContent).toBe('tenant-redi +2')
      expect(container.querySelector('[class*="nameChip"]')).toBeNull()
      unmount()
    }
  })

  it('chip without secondaryText is the bare value', () => {
    const { container } = renderTable(table(['tenant'], [[named({ secondaryText: '', secondaryVariant: 'chip' })]]))
    expect(container.querySelector('[class*="nameChip"]')).toBeNull()
    expect(container.textContent).toContain('redi')
  })
})
