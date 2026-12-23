// @vitest-environment jsdom
/**
 * `exportOnly` and `notExported` on a column: what the screen folds for the eye (an Object column
 * that shows a name with its kind beneath) the export, which an auditor takes away, still carries
 * as columns of their own. The control: the same columns without the two flags draw every one of
 * them and export every one of them.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App, notification } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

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
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }),
}))
vi.mock('../../utils/getAccessToken', () => ({ getAccessToken: () => 'tok' }))

import Table from './Table'
import type { TableWidgetData } from './Table'
import { buildExportRequest } from './tableExport'

const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })

const FOLDED = [
  { notExported: true, title: 'Object', valueKey: 'object' },
  { exportOnly: true, title: 'Resource', valueKey: 'resource' },
  { exportOnly: true, title: 'Name', valueKey: 'name' },
  { title: 'Namespace', valueKey: 'namespace' },
]
const PLAIN = FOLDED.map(({ title, valueKey }) => ({ title, valueKey }))

const widgetData = (columns: unknown) => ({
  columns,
  dataSource: [[cell('object', 'web'), cell('resource', 'Deployment'), cell('name', 'web'), cell('namespace', 'team-a')]],
} as unknown as TableWidgetData)

const renderTable = (columns: unknown) => render(
  <MemoryRouter>
    <App>
      <Table exportRequestFor={(query: string) => ({ extras: '{}', url: `http://sp/export?resource=tables&${query}` })} resourcesRefs={{ items: [] }} uid='t1' widgetData={widgetData(columns)} />
    </App>
  </MemoryRouter>,
)

let requested: string[] = []

beforeEach(() => {
  requested = []
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }))
  vi.stubGlobal('fetch', (url: string) => {
    requested.push(url)
    return Promise.resolve(new Response('a\n1\n', { status: 200 }))
  })
})
afterEach(async () => {
  notification.destroy()
  cleanup()
  vi.restoreAllMocks()
  await new Promise((resolve) => { setTimeout(resolve, 0) })
})

describe('exportOnly and notExported', () => {
  it('draws only the columns that are not export-only', () => {
    const { container } = renderTable(FOLDED)
    const headers = [...container.querySelectorAll('thead th')].map((th) => th.textContent)
    expect(headers.includes('Object')).toBe(true)
    expect(headers.includes('Namespace')).toBe(true)
    expect(headers.includes('Resource')).toBe(false)
    expect(headers.includes('Name')).toBe(false)
  })

  it('control: the same columns without the flags draw every one of them', () => {
    const { container } = renderTable(PLAIN)
    const headers = [...container.querySelectorAll('thead th')].map((th) => th.textContent)
    expect(['Object', 'Resource', 'Name', 'Namespace'].every((title) => headers.includes(title))).toBe(true)
  })

  it('the trailing column that holds only the download control is given the control\'s width, in any layout', () => {
    const { container } = renderTable(PLAIN)
    const cols = [...container.querySelectorAll<HTMLElement>('colgroup')[0].querySelectorAll('col')]
    expect(cols.length).toBe(PLAIN.length + 1)
    expect(parseFloat(cols[cols.length - 1].style.width)).toBeGreaterThan(0)
    expect(parseFloat(cols[cols.length - 1].style.width)).toBeLessThan(80)
  })

  it('exports the export-only columns in their place and leaves the not-exported one out', () => {
    const request = buildExportRequest(FOLDED, 'csv')
    expect(request?.fields).toEqual(['resource', 'name', 'namespace'])
    expect(new URLSearchParams(request?.params).getAll('header')).toEqual(['Resource', 'Name', 'Namespace'])
  })

  it('control: without the flags the export carries all four, in column order', () => {
    expect(buildExportRequest(PLAIN, 'csv')?.fields).toEqual(['object', 'resource', 'name', 'namespace'])
  })

  it('the download the page asks for carries the same fields', async () => {
    renderTable(FOLDED)
    fireEvent.click(screen.getByLabelText('Export'))
    await waitFor(() => expect(screen.getByText('CSV')).toBeTruthy())
    fireEvent.click(screen.getByText('CSV'))
    await waitFor(() => expect(requested).toHaveLength(1))
    expect(new URLSearchParams(requested[0].split('?')[1]).get('fields')).toBe('resource,name,namespace')
  })
})
