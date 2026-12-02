// @vitest-environment jsdom
/**
 * `rowSelectedKey`: the row whose cell at that key reads "true" is the SELECTED one.
 *
 * It is drawn in the selected background and announced: aria-selected on a plain row; aria-current on a row that
 * navigates, because that row is a button and aria-selected is not allowed on one. Every other row, and a table with
 * no `rowSelectedKey`, is exactly as before: no class, no aria state, the same navigation.
 */
import { cleanup, fireEvent, render } from '@testing-library/react'
import { App } from 'antd'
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
const navigateSpy = vi.fn()
vi.mock('react-router', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  return { ...actual, useNavigate: () => navigateSpy }
})
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ getFilteredData: (data: unknown) => data }),
}))

import Table from './Table'
import type { TableWidgetData } from './Table'

afterEach(() => {
  cleanup()
  navigateSpy.mockClear()
})

const text = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const rows = (marks: (string | undefined)[]) => marks.map((mark, index) => [
  text('name', `tenant-${index}`),
  text('route', `/dashboard?projects=ns-${index}`),
  ...(mark === undefined ? [] : [text('selected', mark)]),
])

const renderTable = (extra: Record<string, unknown>, marks: (string | undefined)[]) => render(
  <MemoryRouter>
    <App>
      <Table
        resourcesRefs={{ items: [] }}
        uid='t'
        widget={{} as never}
        widgetData={{ columns: [{ title: 'Name', valueKey: 'name' }], dataSource: rows(marks), ...extra } as unknown as TableWidgetData}
      />
    </App>
  </MemoryRouter>,
)

const bodyRows = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('tbody tr.ant-table-row')]
const isMarked = (row: HTMLElement) => /selectedRow/.test(row.className)

describe('Table rowSelectedKey', () => {
  it('marks only the row whose cell reads "true", with aria-selected on a plain row', () => {
    const { container } = renderTable({ rowSelectedKey: 'selected' }, ['false', 'true', 'false'])
    const found = bodyRows(container)
    expect(found.map(isMarked)).toEqual([false, true, false])
    expect(found.map((row) => row.getAttribute('aria-selected'))).toEqual([null, 'true', null])
    expect(found.map((row) => row.getAttribute('aria-current'))).toEqual([null, null, null])
  })

  it('on a row that navigates says aria-current, keeps role=button, and still navigates', () => {
    const { container } = renderTable({ rowNavigateTo: '{route}', rowSelectedKey: 'selected' }, ['true', 'false'])
    const [selected, other] = bodyRows(container)
    expect(isMarked(selected)).toBe(true)
    expect(selected.getAttribute('aria-current')).toBe('true')
    expect(selected.getAttribute('aria-selected')).toBeNull()
    expect(selected.getAttribute('role')).toBe('button')
    expect(isMarked(other) || other.hasAttribute('aria-current')).toBe(false)
    fireEvent.click(selected)
    expect(navigateSpy).toHaveBeenCalledWith('/dashboard?projects=ns-0')
  })

  it('reads only the exact "true": "false", "True", "1" and a missing cell are not selected', () => {
    const { container } = renderTable({ rowSelectedKey: 'selected' }, ['false', 'True', '1', undefined])
    expect(bodyRows(container).map(isMarked)).toEqual([false, false, false, false])
  })

  it('without a rowSelectedKey nothing is marked, whatever a cell says, and the rows are as before', () => {
    const { container } = renderTable({ rowNavigateTo: '{route}' }, ['true', 'true'])
    const found = bodyRows(container)
    expect(found.map(isMarked)).toEqual([false, false])
    expect(found.map((row) => row.hasAttribute('aria-current') || row.hasAttribute('aria-selected'))).toEqual([false, false])
    expect(found.map((row) => row.getAttribute('role'))).toEqual(['button', 'button'])
  })

  it('a table with neither key has plain rows (no role, no tabindex)', () => {
    const { container } = renderTable({}, ['true'])
    const [row] = bodyRows(container)
    expect(row.getAttribute('role')).toBeNull()
    expect(row.getAttribute('tabindex')).toBeNull()
  })
})
