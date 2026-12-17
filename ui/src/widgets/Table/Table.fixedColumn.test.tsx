// @vitest-environment jsdom
/**
 * `fixed` on a column: pinned to that edge while the table scrolls sideways (antd's column `fixed`), with antd's edge shadow as the
 * cue that columns lie beyond. The shadow is on only while the table is scrolled off that edge.
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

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

beforeAll(() => {
  // jsdom has no layout: the box of what a Range holds, 7px a character.
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
    configurable: true,
    value(this: Range) { return { bottom: 0, height: 16, left: 0, right: 0, top: 0, width: this.toString().length * 7, x: 0, y: 0 } },
  })
})
afterEach(cleanup)

type Rows = NonNullable<TableWidgetData['dataSource']>

const rows = Array.from({ length: 3 }, (_, index) => [
  { kind: 'jsonSchemaType', stringValue: `name-${index}`, type: 'string', valueKey: 'name' },
  { kind: 'jsonSchemaType', stringValue: 'team', type: 'string', valueKey: 'ns' },
  { kind: 'jsonSchemaType', stringValue: 'ready', type: 'string', valueKey: 'state' },
]) as unknown as Rows

const show = (columns: object[]) => render(
  <MemoryRouter>
    <Table resourcesRefs={{ items: [] }} uid='t' widgetData={{ columns, dataSource: rows } as unknown as TableWidgetData} />
  </MemoryRouter>,
)

const columns = (fixed?: 'left' | 'right') => [
  { title: 'Name', valueKey: 'name', ...(fixed ? { fixed } : {}) },
  { title: 'Namespace', valueKey: 'ns', width: 400 },
  { title: 'State', valueKey: 'state', width: 400 },
]

describe('Table column fixed', () => {
  it('pins the column to the edge: its header and its cells carry antd\'s fixed class, the others do not', () => {
    const { container } = show(columns('left'))
    const heads = [...container.querySelectorAll('thead th')]
    expect(heads[0]?.className).toContain('ant-table-cell-fix-start')
    expect(heads[1]?.className).not.toContain('ant-table-cell-fix')
    const cells = [...container.querySelectorAll('.ant-table-row')].map((row) => row.children[0]?.className ?? '')
    expect(cells).toHaveLength(3)
    for (const cell of cells) { expect(cell).toContain('ant-table-cell-fix-start') }
  })

  it('pins to the right edge too', () => {
    const { container } = show([{ title: 'Name', valueKey: 'name' }, { fixed: 'right', title: 'State', valueKey: 'state' }])
    const heads = [...container.querySelectorAll('thead th')]
    expect(heads[1]?.className).toContain('ant-table-cell-fix-end')
  })

  it('leaves a table with no pinned column as it was', () => {
    const { container } = show(columns())
    expect(container.querySelector('[class*="ant-table-cell-fix"]')).toBeNull()
  })

  it('draws the edge shadow only while the table is scrolled', () => {
    const { container } = show(columns('left'))
    const body = container.querySelector('.ant-table-content') as HTMLElement
    expect(body).not.toBeNull()
    expect(container.querySelector('.ant-table-fix-start-shadow-show')).toBeNull()
    for (const [name, value] of Object.entries({ clientWidth: 300, scrollWidth: 1000 })) {
      Object.defineProperty(body, name, { configurable: true, value })
    }
    act(() => {
      body.scrollLeft = 120
      fireEvent.scroll(body)
    })
    expect(container.querySelector('.ant-table-fix-start-shadow-show')).not.toBeNull()
    act(() => {
      body.scrollLeft = 0
      fireEvent.scroll(body)
    })
    expect(container.querySelector('.ant-table-fix-start-shadow-show')).toBeNull()
  })

  it('works with sizeToContent and an ellipsis column beside it, and in a virtual table', () => {
    const sized = show([{ fixed: 'left', sizeToContent: true, title: 'Name', valueKey: 'name' }, { title: 'Namespace', valueKey: 'ns' }])
    expect(sized.container.querySelector('thead th')?.className).toContain('ant-table-cell-fix-start')
    expect(sized.container.querySelector('thead th')?.getAttribute('data-size-column')).toBe('name')
    sized.unmount()

    const many = Array.from({ length: VIRTUAL_ROW_THRESHOLD + 5 }, () => rows[0])
    const virtual = render(
      <MemoryRouter>
        <Table resourcesRefs={{ items: [] }} uid='v' widgetData={{ columns: columns('left'), dataSource: many } as unknown as TableWidgetData} />
      </MemoryRouter>,
    )
    expect(virtual.container.querySelector('thead th')?.className).toContain('ant-table-cell-fix-start')
  })
})
