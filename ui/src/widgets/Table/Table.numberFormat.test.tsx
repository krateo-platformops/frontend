// @vitest-environment jsdom
/**
 * A column's `numberFormat: grouped` (a cost page's Quantity as "88,334"): the viewer's thousands separators in the
 * portal's language, as rendering only. Unset, a number is shown as sent (a port, a year, a replica count); the column
 * still sorts on the number; an export reads the raw numberValue.
 */
import { cleanup, fireEvent, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })
vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ getFilteredData: (data: unknown) => data }) }))

import { setLocale } from '../../i18n'

import Table from './Table'
import type { TableWidgetData } from './Table'
import { buildExportRequest, EXPORT_PATH } from './tableExport'
import { groupedIf } from './tableNumberFormat'

afterEach(async () => {
  cleanup()
  await setLocale('en')
})

const row = (name: string, quantity: number) => [
  { kind: 'jsonSchemaType', stringValue: name, type: 'string', valueKey: 'name' },
  { kind: 'jsonSchemaType', numberValue: quantity, type: 'integer', valueKey: 'quantity' },
]
// Server order: a 88334, b 2, c 1234567 (sorted as text "1234567" < "2" < "88334").
const make = (numberFormat?: 'grouped'): TableWidgetData => ({
  columns: [{ title: 'Name', valueKey: 'name' }, { title: 'Quantity', valueKey: 'quantity', ...(numberFormat ? { numberFormat } : {}) }],
  dataSource: [row('a', 88334), row('b', 2), row('c', 1234567)],
  resizableColumns: false,
} as unknown as TableWidgetData)

const renderTable = (widgetData: TableWidgetData) => render(
  <MemoryRouter><App><Table resourcesRefs={{ items: [] }} uid='q' widget={{} as never} widgetData={widgetData} /></App></MemoryRouter>,
)
const quantities = (container: HTMLElement) => Array.from(container.querySelectorAll('tbody tr.ant-table-row')).map((tr) => tr.querySelectorAll('td')[1].textContent)
const names = (container: HTMLElement) => Array.from(container.querySelectorAll('tbody tr.ant-table-row')).map((tr) => tr.querySelectorAll('td')[0].textContent)

describe('Table column numberFormat', () => {
  it('grouped, in English: 88,334', () => {
    expect(quantities(renderTable(make('grouped')).container)).toEqual(['88,334', '2', '1,234,567'])
  })

  it('grouped, in Italian: 88.334', async () => {
    await setLocale('it')
    expect(quantities(renderTable(make('grouped')).container)).toEqual(['88.334', '2', '1.234.567'])
  })

  it('unset: the number is shown exactly as sent, in either language', async () => {
    expect(quantities(renderTable(make()).container)).toEqual(['88334', '2', '1234567'])
    cleanup()
    await setLocale('it')
    expect(quantities(renderTable(make()).container)).toEqual(['88334', '2', '1234567'])
  })

  it('a port and a year in an UNSET column keep rendering as sent', () => {
    expect(groupedIf(undefined, 8080, 'en')).toBe(8080)
    expect(groupedIf(undefined, 2026, 'it')).toBe(2026)
  })

  it('decimals are not changed', () => {
    expect(groupedIf('grouped', 1234.5678, 'en')).toBe('1,234.5678')
  })

  it('a grouped column still sorts on the NUMBER, not on "88,334" as text', () => {
    const { container } = renderTable(make('grouped'))
    const [, header] = Array.from(container.querySelectorAll('thead th'))
    fireEvent.click(header)
    expect(names(container)).toEqual(['b', 'a', 'c'])
    fireEvent.click(header)
    expect(names(container)).toEqual(['c', 'a', 'b'])
  })

  it('an export carries the raw number: the request is the same grouped or not, and reads numberValue', () => {
    const grouped = buildExportRequest(make('grouped').columns, 'csv')
    expect(grouped).toEqual(buildExportRequest(make().columns, 'csv'))
    expect(grouped?.params).not.toContain('grouped')
    expect(EXPORT_PATH).toContain('.numberValue')
  })
})
