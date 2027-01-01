// @vitest-environment jsdom
/**
 * Every row of a virtual table answers to a key of its own. A row is an array of cells, in which antd finds no `key`: without one from us all rows
 * shared the key `undefined`, and the virtual list, which keeps row heights by key, had one height for rows of unequal height.
 */
import { cleanup, fireEvent, render } from '@testing-library/react'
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
let filter = (data: unknown[]) => data
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ getFilteredData: (data: unknown[]) => filter(data) }),
}))

import Table from './Table'
import type { TableWidgetData } from './Table'
import { VIRTUAL_ROW_THRESHOLD } from './tablePagination'

afterEach(() => {
  cleanup()
  filter = (data) => data
})

const MANY = VIRTUAL_ROW_THRESHOLD + 20

const widgetData = (rows: number, extra: Record<string, unknown> = {}) => ({
  columns: [{ title: 'Name', valueKey: 'name' }],
  dataSource: Array.from({ length: rows }, (_, index) => [{ kind: 'jsonSchemaType', stringValue: `row-${String(rows - index).padStart(3, '0')}`, type: 'string', valueKey: 'name' }]),
  ...extra,
}) as unknown as TableWidgetData

const page = (data: TableWidgetData, serverPagination?: { page: number; pageSize: number; setPage: () => void }) => (
  <MemoryRouter>
    <Table resourcesRefs={{ items: [] }} serverPagination={serverPagination} uid='t' widgetData={data} />
  </MemoryRouter>
)

/** The drawn rows, [key, text]; fails unless there are several and each has a key of its own. */
const drawn = (container: HTMLElement) => {
  expect(container.querySelector('.ant-table-virtual')).not.toBeNull()
  const rows = [...container.querySelectorAll('.ant-table-row')].map((row) => [row.getAttribute('data-row-key'), row.textContent])
  const keys = rows.map(([key]) => key)
  expect(keys.length).toBeGreaterThan(5)
  expect(keys.every(Boolean)).toBe(true)
  expect(new Set(keys).size).toBe(keys.length)
  return rows
}

describe('Table: the key of a row in a virtual table', () => {
  it('every row has its own', () => {
    expect(drawn(render(page(widgetData(MANY))).container)[0]).toEqual(['0', 'row-120'])
  })

  it('a row keeps it when the rows are sorted', () => {
    const { container } = render(page(widgetData(MANY)))
    fireEvent.click(container.querySelector('th.ant-table-column-has-sorters')!)
    expect(drawn(container)[0]).toEqual(['119', 'row-001'])
  })

  it('a row keeps it when the rows are filtered', () => {
    filter = (data) => data.slice(3)
    expect(drawn(render(page(widgetData(MANY, { prefix: 'p' }))).container)[0]).toEqual(['3', 'row-117'])
  })

  it('copies of the rows do not share one', () => {
    filter = (data) => data.map((row) => [...row as unknown[]])
    expect(drawn(render(page(widgetData(MANY, { prefix: 'p' }))).container)[0][1]).toBe('row-120')
  })

  it('every row has its own on another page from the server and after a refresh with a new row on top', () => {
    const pagination = { current: 2, pageSize: MANY, total: 3 * MANY }
    const pager = { page: 2, pageSize: MANY, setPage: vi.fn() }
    const { container, rerender } = render(page(widgetData(MANY, { pagination }), pager))
    drawn(container)
    // The server sends one page of rows, so the last one leaves as the new one arrives.
    rerender(page(widgetData(MANY + 1, { dataSource: widgetData(MANY + 1).dataSource?.slice(0, MANY), pagination }), pager))
    expect(drawn(container)[0]).toEqual(['0', 'row-121'])
  })
})
