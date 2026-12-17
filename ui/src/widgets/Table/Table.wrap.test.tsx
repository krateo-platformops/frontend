// @vitest-environment jsdom
/**
 * `wrap` on a column: its cells run onto more lines instead of ending in an ellipsis, whatever `fitContent` says. The column
 * beside it still truncates; `sizeToContent` gives way to it; a virtual table keeps its one-line rows.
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
import { VIRTUAL_ROW_THRESHOLD } from './tablePagination'

afterEach(cleanup)

type Rows = NonNullable<TableWidgetData['dataSource']>

const row = [
  { kind: 'jsonSchemaType', stringValue: 'Read compositions in every namespace of the cluster', type: 'string', valueKey: 'capability' },
  { kind: 'jsonSchemaType', stringValue: 'Allowed', type: 'string', valueKey: 'access' },
] as unknown as Rows[number]

const show = (columns: object[], dataSource: Rows = [row], fitContent = true) => render(
  <MemoryRouter>
    <Table resourcesRefs={{ items: [] }} uid='t' widgetData={{ columns, dataSource, fitContent } as unknown as TableWidgetData} />
  </MemoryRouter>,
)

const bodyCells = (container: HTMLElement) => [...container.querySelectorAll('.ant-table-row')[0]?.children ?? []]

describe('Table column wrap', () => {
  it('a wrapped cell has no ellipsis class and wraps; the column beside it still truncates', () => {
    const { container } = show([{ minWidth: 120, title: 'Capability', valueKey: 'capability', wrap: true }, { title: 'Access', valueKey: 'access' }])
    const [capability, access] = bodyCells(container)
    expect(capability?.className).not.toContain('ant-table-cell-ellipsis')
    expect(capability?.className).toContain('wrapCell')
    expect(access?.className).toContain('ant-table-cell-ellipsis')
  })

  it('without wrap the same column truncates, as before', () => {
    const { container } = show([{ title: 'Capability', valueKey: 'capability' }, { title: 'Access', valueKey: 'access' }])
    expect(bodyCells(container)[0]?.className).toContain('ant-table-cell-ellipsis')
    expect(bodyCells(container)[0]?.className).not.toContain('wrapCell')
  })

  it('wrap wins over sizeToContent: the column is not measured', () => {
    const { container } = show([{ sizeToContent: true, title: 'Capability', valueKey: 'capability', wrap: true }, { title: 'Access', valueKey: 'access' }])
    expect(container.querySelector('[data-size-column]')).toBeNull()
  })

  it('keeps its minWidth as the floor', () => {
    const { container } = show([{ minWidth: 160, title: 'Capability', valueKey: 'capability', wrap: true }, { title: 'Access', valueKey: 'access' }])
    const widths = [...container.querySelectorAll('col')].map((col) => Number.parseInt((col as HTMLElement).style.width, 10)).filter(Number.isFinite)
    for (const width of widths.slice(0, 1)) { expect(width).toBeGreaterThanOrEqual(160) }
  })

  it('does not change a virtual table, whose rows stay one line high', () => {
    const many = Array.from({ length: VIRTUAL_ROW_THRESHOLD + 5 }, () => row)
    const { container } = show([{ title: 'Capability', valueKey: 'capability', wrap: true }, { title: 'Access', valueKey: 'access' }], many)
    expect(bodyCells(container)[0]?.className).toContain('ant-table-cell-ellipsis')
  })
})
