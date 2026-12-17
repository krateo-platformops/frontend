// @vitest-environment jsdom
/**
 * `sizeToContent` on a column: its width is MEASURED from its widest cell and its header, in the viewer's language, and enters the layout
 * as the column's own width, so a truncating table stays fixed-layout and an ellipsis column beside it still shortens its text.
 *
 * jsdom has no layout, so the box a Range reports is stood in for: 7px a character of what it holds.
 */
import { act, cleanup, render } from '@testing-library/react'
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

import { setLocale } from '../../i18n'

import Table from './Table'
import type { TableWidgetData } from './Table'
import { VIRTUAL_ROW_THRESHOLD } from './tablePagination'

type Rows = NonNullable<TableWidgetData['dataSource']>

const CHAR = 7

beforeAll(() => {
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
    configurable: true,
    value(this: Range) { return { bottom: 0, height: 16, left: 0, right: 0, top: 0, width: this.toString().length * CHAR, x: 0, y: 0 } },
  })
})
afterEach(async () => {
  cleanup()
  await setLocale('en')
})

const row = (name: string, state: string): Rows[number] => [
  { kind: 'jsonSchemaType', stringValue: name, type: 'string', valueKey: 'name' },
  { color: 'green', kind: 'tag', stringValue: state, valueKey: 'state' },
] as unknown as Rows[number]

const baseColumns = (sizeToContent: boolean, extra: object = {}) => [
  { title: 'Name', valueKey: 'name' },
  { sizeToContent, title: 'Status', valueKey: 'state', ...extra },
]

const view = (dataSource: Rows, columns: object[], fitContent = true) => (
  <div style={{ width: 800 }}>
    <MemoryRouter>
      <Table resourcesRefs={{ items: [] }} uid='t' widgetData={{ columns, dataSource, fitContent } as unknown as TableWidgetData} />
    </MemoryRouter>
  </div>
)

const nextFrame = () => new Promise<void>((resolve) => {
  requestAnimationFrame(() => { resolve() })
})

const widthsOf = (container: HTMLElement) => [...container.querySelectorAll('.ant-table-header col, colgroup col')].slice(0, 2).map((col) => (col as HTMLElement).style.width)
const statusWidth = (container: HTMLElement) => Number.parseInt(widthsOf(container)[1] ?? '', 10)

describe('Table sizeToContent', () => {
  it('sizes the column to its widest cell, and to the other language\'s when the language changes', async () => {
    const { container, rerender } = render(view([row('alpha', 'Ready Synced'), row('beta', 'Ready')], baseColumns(true)))
    const english = statusWidth(container)
    expect(english).toBeGreaterThanOrEqual('Ready Synced'.length * CHAR)

    await act(async () => { await setLocale('it') })
    rerender(view([row('alpha', 'Pronta Allineata'), row('beta', 'Pronta')], baseColumns(true)))
    const italian = statusWidth(container)
    expect(italian).toBeGreaterThanOrEqual('Pronta Allineata'.length * CHAR)
    expect(italian).toBeGreaterThan(english)
  })

  it('re-measures when the rows change', () => {
    const { container, rerender } = render(view([row('alpha', 'Ready')], baseColumns(true)))
    const short = statusWidth(container)
    rerender(view([row('alpha', 'Ready'), row('beta', 'Deleting, waiting for finalizers')], baseColumns(true)))
    expect(statusWidth(container)).toBeGreaterThan(short)
    rerender(view([row('alpha', 'Ready')], baseColumns(true)))
    expect(statusWidth(container)).toBe(short)
  })

  it('counts the header when it is wider than the cells', () => {
    const { container } = render(view([row('alpha', 'Ok')], baseColumns(true, { title: 'Reconciliation status of the composition' })))
    expect(statusWidth(container)).toBeGreaterThanOrEqual('Reconciliation status of the composition'.length * CHAR)
  })

  it('leaves a column alone when the option is off, and when the column has a width of its own', () => {
    const off = render(view([row('alpha', 'Deleting, waiting for finalizers')], baseColumns(false)))
    expect(off.container.querySelector('[data-size-column]')).toBeNull()
    off.unmount()
    const own = render(view([row('alpha', 'Deleting, waiting for finalizers')], baseColumns(true, { width: 90 })))
    expect(own.container.querySelector('[data-size-column]')).toBeNull()
  })

  it('keeps the table fixed-layout, so an ellipsis column beside it still truncates', () => {
    const { container } = render(view([row('a-very-long-composition-name-that-will-not-fit-in-its-column', 'Ready')], baseColumns(true)))
    const cells = [...container.querySelectorAll('.ant-table-row td')]
    expect(cells[0]?.className).toContain('ant-table-cell-ellipsis')
    expect(cells[1]?.getAttribute('data-size-column')).toBe('state')
    expect(container.querySelector('table')?.style.tableLayout).toBe('fixed')
  })
})

describe('Table sizeToContent in a virtual table', () => {
  const many = (state: (index: number) => string): Rows => Array.from({ length: VIRTUAL_ROW_THRESHOLD + 20 }, (_, index) => row(`n${index}`, state(index)))

  it('only grows while the mounted rows change, and starts again on a new data set', async () => {
    const wide = many((index) => (index === 0 ? 'Deleting, waiting for finalizers' : 'Ready'))
    const { container, rerender } = render(view(wide, baseColumns(true)))
    const first = statusWidth(container)
    expect(first).toBeGreaterThanOrEqual('Deleting, waiting for finalizers'.length * CHAR)

    // The wide row scrolls out and another set of mounted rows is narrower: the column does not shrink.
    const cell = container.querySelector('[data-size-column="state"]:not(th)')
    expect(cell).not.toBeNull()
    for (const found of container.querySelectorAll('[data-size-column="state"]:not(th)')) { found.textContent = 'Ready' }
    await act(nextFrame)
    expect(statusWidth(container)).toBe(first)

    // A new data set (a filter, a sort, a page) measures again, narrower this time.
    rerender(view(many(() => 'Ready'), baseColumns(true)))
    expect(statusWidth(container)).toBeLessThan(first)
  })
})
