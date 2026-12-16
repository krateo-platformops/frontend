// @vitest-environment jsdom
/**
 * Table widget: server-driven sort (column `sortKey`).
 *
 * A header click on a `sortKey` column writes `?sort=<sortKey>&order=asc|desc` (the page's extras reach the
 * RESTAction from there), sends the pager to page 1, and does NOT reorder the rows itself. A column without
 * `sortKey` still sorts the rows on the page, and only one of the two orders is ever in force.
 */

import { cleanup, fireEvent, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter, useLocation } from 'react-router'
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

afterEach(() => {
  cleanup()
})

// Server order: gamma, alpha, beta: NOT alphabetical, so a client-side sort would be visible.
const widgetData = {
  columns: [
    { title: 'Name', valueKey: 'name' },
    { sortKey: 'status', title: 'Status', valueKey: 'status' },
    { sortKey: 'created', title: 'Created', valueKey: 'created' },
  ],
  dataSource: ['gamma', 'alpha', 'beta'].map((name, index) => [
    { kind: 'jsonSchemaType', stringValue: name, type: 'string', valueKey: 'name' },
    { kind: 'jsonSchemaType', stringValue: `s${3 - index}`, type: 'string', valueKey: 'status' },
    { kind: 'jsonSchemaType', stringValue: `2026-01-0${index + 1}`, type: 'string', valueKey: 'created' },
  ]),
} as unknown as TableWidgetData

const Where = () => <output data-testid='where'>{useLocation().search}</output>

function renderTable(initial = '/', serverPagination?: { page: number; pageSize: number; setPage: (page: number) => void }) {
  return render(
    <MemoryRouter initialEntries={[initial]}>
      <App>
        <Table resourcesRefs={{ items: [] }} serverPagination={serverPagination} uid='t-server-sort' widget={{} as never} widgetData={widgetData} />
        <Where />
      </App>
    </MemoryRouter>,
  )
}

const rowNames = (container: HTMLElement): (string | null)[] => (
  Array.from(container.querySelectorAll('tbody tr.ant-table-row td:first-child')).map((cell) => cell.textContent)
)
const headers = (container: HTMLElement): HTMLElement[] => Array.from(container.querySelectorAll('thead th'))
const search = (container: HTMLElement) => container.ownerDocument.querySelector('[data-testid=where]')!.textContent

describe('Table widget: server sort (column sortKey)', () => {
  it('a header click writes sort and order into the URL and leaves the rows in the server order', () => {
    const { container } = renderTable()
    const [, status] = headers(container)
    fireEvent.click(status)
    expect(search(container)).toBe('?sort=status&order=asc')
    expect(rowNames(container)).toEqual(['gamma', 'alpha', 'beta'])
    expect(status.getAttribute('aria-sort')).toBe('ascending')
  })

  it('cycles ascending, descending, off; off removes both params', () => {
    const { container } = renderTable()
    const [, status] = headers(container)
    fireEvent.click(status)
    fireEvent.click(status)
    expect(search(container)).toBe('?sort=status&order=desc')
    expect(status.getAttribute('aria-sort')).toBe('descending')
    fireEvent.click(status)
    expect(search(container)).toBe('')
    expect(status.getAttribute('aria-sort')).toBeNull()
  })

  it('reads the order from the URL: the named column shows it, the others do not', () => {
    const { container } = renderTable('/?sort=created&order=desc')
    const [name, status, created] = headers(container)
    expect(created.getAttribute('aria-sort')).toBe('descending')
    expect(status.getAttribute('aria-sort')).toBeNull()
    expect(name.getAttribute('aria-sort')).toBeNull()
  })

  it('ignores an order that names a key no column has (a link meant for another page)', () => {
    const { container } = renderTable('/?sort=name')
    for (const th of headers(container)) { expect(th.getAttribute('aria-sort')).toBeNull() }
  })

  it('keeps the other query keys and sends the pager back to page 1', () => {
    const setPage = vi.fn()
    const { container } = renderTable('/?q=ada&projects=a', { page: 4, pageSize: 10, setPage })
    fireEvent.click(headers(container)[1])
    expect(new URLSearchParams(search(container)).get('q')).toBe('ada')
    expect(new URLSearchParams(search(container)).get('projects')).toBe('a')
    expect(setPage).toHaveBeenCalledWith(1)
  })

  it('a column without sortKey still sorts the rows on the page, and replaces the server order', () => {
    const { container } = renderTable('/?sort=status&order=asc')
    const [name, status] = headers(container)
    fireEvent.click(name)
    expect(rowNames(container)).toEqual(['alpha', 'beta', 'gamma'])
    expect(name.getAttribute('aria-sort')).toBe('ascending')
    expect(status.getAttribute('aria-sort')).toBeNull()
    expect(search(container)).toBe('')
  })

  it('choosing a server order drops the page sort', () => {
    const { container } = renderTable()
    const [name, status] = headers(container)
    fireEvent.click(name)
    fireEvent.click(status)
    expect(name.getAttribute('aria-sort')).toBeNull()
    expect(status.getAttribute('aria-sort')).toBe('ascending')
    expect(rowNames(container)).toEqual(['gamma', 'alpha', 'beta'])
  })

  it('announces the new order to assistive tech', () => {
    const { container } = renderTable('/?sort=status&order=desc')
    expect(container.querySelector('[role=status]')?.textContent).toBe('Sorted by Status, descending')
  })

  it('a table with no sortKey renders no status line and keeps its page sort', () => {
    const plain = { ...widgetData, columns: widgetData.columns.map(({ title, valueKey }) => ({ title, valueKey })) }
    const { container } = render(
      <MemoryRouter>
        <App><Table resourcesRefs={{ items: [] }} uid='t-plain' widget={{} as never} widgetData={plain} /></App>
      </MemoryRouter>,
    )
    expect(container.querySelector('[role=status]')).toBeNull()
    fireEvent.click(headers(container)[0])
    expect(rowNames(container)).toEqual(['alpha', 'beta', 'gamma'])
  })
})
