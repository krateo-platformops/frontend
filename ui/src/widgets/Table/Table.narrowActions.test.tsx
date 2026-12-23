// @vitest-environment jsdom
/**
 * A table with row actions on a narrow container (UX audit #1, #2: /access-requests at 390px).
 *
 * The actions column is pinned to the trailing edge, so its width is taken from the container. It was
 * the width of EVERY action the table has (New trial, Standard plan, Reject: 338px) although no row
 * shows more than two, and at a phone's 296px that left no room for the row's own cells: the reader
 * saw Approve and Reject and no one to approve. Now the column is the widest ROW, and where the
 * buttons would still leave less than MIN_DATA_WIDTH for data they fold into the row's menu.
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

let containerWidth = 0
vi.stubGlobal('ResizeObserver', class {
  private readonly callback: ResizeObserverCallback
  constructor(callback: ResizeObserverCallback) { this.callback = callback }
  disconnect = vi.fn()
  observe = (target: Element) => { this.callback([{ contentRect: { width: containerWidth }, target } as unknown as ResizeObserverEntry], this) }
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

const rowActions = [
  { actionId: 'approve', label: 'Approve', visibleWhenKey: 'plain' },
  { actionId: 'newTrial', label: 'New trial', visibleWhenKey: 'choice' },
  { actionId: 'standard', label: 'Standard plan', visibleWhenKey: 'choice' },
  { actionId: 'reject', danger: true, label: 'Reject' },
]
const row = (name: string, plain: boolean) => [
  { kind: 'jsonSchemaType', stringValue: name, type: 'string', valueKey: 'username' },
  { kind: 'jsonSchemaType', stringValue: String(plain), type: 'string', valueKey: 'plain' },
  { kind: 'jsonSchemaType', stringValue: String(!plain), type: 'string', valueKey: 'choice' },
]
const dataSource = [row('ada', true), row('bruno', true)]

const exportRequestFor = (query: string) => ({ extras: null, url: `http://sp/export?${query}` })

const renderTable = (width: number, rows = dataSource, actionsOf = rowActions, withExport = false) => {
  containerWidth = width
  return render(
    <MemoryRouter>
      <App>
        <Table
          exportRequestFor={withExport ? exportRequestFor : undefined}
          resourcesRefs={{ items: [] }}
          uid='narrow-actions'
          widgetData={{
            actions: { rest: [{ id: 'approve', resourceRefId: 'r', type: 'rest' }] },
            allowedResources: [],
            columns: [{ title: 'Username', valueKey: 'username' }],
            dataSource: rows,
            fitContent: true,
            rowActions: actionsOf,
            rowActionsDisplay: 'buttons',
          } as unknown as TableWidgetData}
        />
      </App>
    </MemoryRouter>,
  )
}

afterEach(cleanup)

/** The width the actions column is given, px: its <col> in the header's colgroup. */
const actionsColumnWidth = (container: HTMLElement): number => {
  const cols = [...container.querySelectorAll<HTMLElement>('colgroup')[0].querySelectorAll('col')]
  return parseFloat(cols[cols.length - 1].style.width)
}
const buttonLabels = (container: HTMLElement) => [...container.querySelectorAll('tbody tr.ant-table-row')[0].querySelectorAll('button')].map((button) => button.textContent)

describe('Table row actions on a narrow container', () => {
  it('on a roomy container the buttons stay, and the column is as wide as the widest ROW, not every action', () => {
    const { container } = renderTable(900)

    expect(buttonLabels(container)).toEqual(['Approve', 'Reject'])
    // Approve + Reject, not Approve + New trial + Standard plan + Reject.
    expect(actionsColumnWidth(container)).toBeLessThan(200)
  })

  it('a row that shows three actions still gets the room for three', () => {
    const wide = renderTable(900, [row('ada', true), row('bruno', false)])

    expect(actionsColumnWidth(wide.container)).toBeGreaterThan(250)
  })

  it('where the buttons would leave no room for the data they fold into the menu, pinned at the kebab width', () => {
    const { container } = renderTable(296)

    // One button: the kebab that opens the row's menu.
    expect(buttonLabels(container)).toEqual([''])
    expect(container.querySelector('tbody tr.ant-table-row button')?.getAttribute('aria-label')).toBeTruthy()
    expect(actionsColumnWidth(container)).toBeLessThan(80)
  })

  // A table whose rows carry an action only where one applies: here no row does.
  const hiddenEverywhere = [
    { actionId: 'approve', label: 'Approve', visibleWhenKey: 'plain' },
    { actionId: 'newTrial', label: 'New trial', visibleWhenKey: 'choice' },
  ]
  const nobody = [row('ada', false).map((cell) => (cell.valueKey === 'choice' ? { ...cell, stringValue: 'false' } : cell)), row('bruno', false).map((cell) => (cell.valueKey === 'choice' ? { ...cell, stringValue: 'false' } : cell))]
  it('no row shows an action: with an export control the column is as wide as the control alone', () => {
    const { container } = renderTable(390, nobody, hiddenEverywhere, true)
    expect(container.querySelectorAll('tbody tr.ant-table-row button')).toHaveLength(0)
    expect(actionsColumnWidth(container)).toBeLessThan(80)
  })

  it('control: the same table with one row that shows an action keeps the room for it', () => {
    const { container } = renderTable(900, [nobody[0], row('cleo', true)], hiddenEverywhere, true)
    expect(actionsColumnWidth(container)).toBeGreaterThan(80)
  })

  it('no row shows an action and there is no export control: the column is not drawn at all', () => {
    const { container } = renderTable(390, nobody, hiddenEverywhere)
    const headers = [...container.querySelectorAll('thead th')].map((th) => th.textContent)
    expect(headers).toContain('Username')
    expect(headers, 'no actions column').not.toContain('Actions')
  })

  it('control: the same table with an action on one row draws the actions column', () => {
    const { container } = renderTable(900, [nobody[0], row('cleo', true)], hiddenEverywhere)
    expect([...container.querySelectorAll('thead th')].map((th) => th.textContent)).toContain('Actions')
  })
})
