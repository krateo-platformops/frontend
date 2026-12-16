// @vitest-environment jsdom
/**
 * Column `dimEmpty`: a cell that holds no value is drawn in the muted ink, and so is the header of a column that
 * holds nothing in any row. Unset, nothing changes.
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('ResizeObserver', class {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
})
vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ getFilteredData: (data: unknown) => data }),
}))
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }),
}))

import Table from './Table'
import type { TableWidgetData } from './Table'

const cell = (valueKey: string, stringValue: string, extra: Record<string, unknown> = {}) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey, ...extra })

const renderTable = (columns: unknown[], dataSource: unknown[][]) => render(
  <MemoryRouter>
    <App>
      <Table
        resourcesRefs={{ items: [] }}
        uid='dim-empty'
        widgetData={{ allowedResources: [], columns, dataSource } as unknown as TableWidgetData}
      />
    </App>
  </MemoryRouter>,
)
const bodyCells = (container: HTMLElement, column: number) => [...container.querySelectorAll<HTMLElement>('tbody tr.ant-table-row')].map((row) => row.querySelectorAll<HTMLElement>('td')[column])

afterEach(() => { cleanup() })

describe('Table column dimEmpty', () => {
  const columns = [{ title: 'Name', valueKey: 'name' }, { dimEmpty: true, title: 'Policy', valueKey: 'policy' }]
  const rows = [
    [cell('name', 'a'), cell('policy', 'strict')],
    [cell('name', 'b'), cell('policy', '')],
    [cell('name', 'c'), cell('policy', 'n/a')],
    [cell('name', 'd')],
  ]

  it('mutes the cells that hold no value (empty, a placeholder, missing) and leaves the others', () => {
    const { container } = renderTable(columns, rows)
    const muted = bodyCells(container, 1).map((td) => td.querySelector('[class*="dimmed"]') !== null)
    expect(muted).toEqual([false, true, true, true])
  })

  it('does not mute the header while some row holds a value', () => {
    const { container } = renderTable(columns, rows)
    expect(container.querySelector('th [class*="dimmedHeader"]')).toBeNull()
  })

  it('mutes the header too when no row holds a value in the column', () => {
    const { container } = renderTable(columns, rows.map((row) => [row[0], cell('policy', '')]))
    expect(container.querySelectorAll('th [class*="dimmedHeader"]').length).toBe(1)
    expect(container.querySelector('th [class*="dimmedHeader"]')?.textContent).toContain('Policy')
  })

  it('a column without dimEmpty is drawn exactly as before, whatever it holds', () => {
    const { container } = renderTable([{ title: 'Name', valueKey: 'name' }, { title: 'Policy', valueKey: 'policy' }], rows)
    expect(container.querySelector('[class*="dimmed"]')).toBeNull()
  })

  it('never mutes a gauge, which is drawn from other fields', () => {
    const { container } = renderTable(
      [{ dimEmpty: true, title: 'Load', valueKey: 'load' }],
      [[{ kind: 'bar', stringValue: '', valueKey: 'load' }]],
    )
    expect(container.querySelector('[class*="dimmed"]')).toBeNull()
  })
})
