// @vitest-environment jsdom
/* eslint-disable no-template-curly-in-string -- a navigate action's `${valueKey}` path is the subject under test */
/**
 * `rowActions[].visibleWhenKey` on Table: an action is drawn on a row only when that row's cell at
 * the key has `stringValue` "true". Unset, it is drawn everywhere (as before); a missing cell, a
 * cell with no stringValue, or any other value hides it (fail closed). A row with nothing visible
 * has an empty action cell: no kebab, no button group.
 */
import { cleanup, fireEvent, render } from '@testing-library/react'
import { App } from 'antd'
import type * as ReactRouter from 'react-router'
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
vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof ReactRouter>()),
  useNavigate: () => navigateSpy,
}))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ getFilteredData: (data: unknown) => data }),
}))
const handleActionSpy = vi.fn()
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: handleActionSpy, isActionLoading: false }),
}))

import Table from './Table'
import type { TableWidgetData } from './Table'

const actions = {
  navigate: [{ id: 'open-logs', path: '/logs/${name}', type: 'navigate' }],
  rest: [{ id: 'revoke', resourceRefId: 'revoke-ref', type: 'rest' }],
}

const cell = (valueKey: string, stringValue?: string) => ({ kind: 'jsonSchemaType', type: 'string', valueKey, ...(stringValue === undefined ? {} : { stringValue }) })
const row = (name: string, ...extra: Record<string, unknown>[]) => [cell('name', name), ...extra]

// One row per way the marking cell can read.
const dataSource = [
  row('enabled', cell('canRevoke', 'true')),
  row('disabled', cell('canRevoke', 'false')),
  row('absent'),
  row('no-string', cell('canRevoke')),
  row('boolean', { booleanValue: true, kind: 'jsonSchemaType', type: 'boolean', valueKey: 'canRevoke' }),
  row('capitalised', cell('canRevoke', 'True')),
]

const logs = { actionId: 'open-logs', label: 'Logs' }
const revoke = { actionId: 'revoke', danger: true, label: 'Revoke', visibleWhenKey: 'canRevoke' }

const renderTable = (extra: Partial<TableWidgetData> = {}) => render(
  <MemoryRouter>
    <App>
      <Table
        resourcesRefs={{ items: [] }}
        uid='row-actions-visible'
        widgetData={{
          actions,
          allowedResources: [],
          columns: [{ title: 'Name', valueKey: 'name' }],
          dataSource,
          rowActions: [revoke],
          rowActionsDisplay: 'buttons',
          ...extra,
        } as unknown as TableWidgetData}
      />
    </App>
  </MemoryRouter>,
)

const rows = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('tbody tr.ant-table-row')]
const buttonsIn = (tableRow: HTMLElement) => [...tableRow.querySelectorAll<HTMLButtonElement>('button')]
const labelsIn = (tableRow: HTMLElement) => buttonsIn(tableRow).map((button) => button.textContent)
const actionCell = (tableRow: HTMLElement) => tableRow.lastElementChild as HTMLElement

afterEach(() => {
  cleanup()
  handleActionSpy.mockClear()
})

describe('Table rowActions visibleWhenKey — buttons', () => {
  it('shows the action only on the row whose cell reads "true"', () => {
    const { container } = renderTable()
    expect(rows(container).map(labelsIn)).toEqual([['Revoke'], [], [], [], [], []])
  })

  it.each(['false', 'True', ''])('hides it on a cell reading %j', (value) => {
    const { container } = renderTable({ dataSource: [row('x', cell('canRevoke', value))] } as Partial<TableWidgetData>)
    expect(labelsIn(rows(container)[0])).toEqual([])
  })

  it('unset, shows the action on every row, whatever the cells say', () => {
    const { container } = renderTable({ rowActions: [{ actionId: 'revoke', label: 'Revoke' }] })
    expect(rows(container).map(labelsIn)).toEqual(Array.from({ length: 6 }, () => ['Revoke']))
  })

  it('a mixed list: the unconditional action stays on every row, the conditional one on the marked row', () => {
    const { container } = renderTable({ rowActions: [logs, revoke] })
    expect(rows(container).map(labelsIn)).toEqual([['Logs', 'Revoke'], ['Logs'], ['Logs'], ['Logs'], ['Logs'], ['Logs']])
  })

  it('the first VISIBLE button is the primary one', () => {
    const { container } = renderTable({ rowActions: [revoke, logs] })
    const [enabled, disabled] = rows(container)
    expect(buttonsIn(enabled)[0].className).toContain('ant-btn-primary')
    expect(buttonsIn(disabled)[0].className).toContain('ant-btn-primary')
    expect(buttonsIn(disabled)).toHaveLength(1)
  })

  it('a row with nothing visible has an empty action cell: no button, no group', () => {
    const { container } = renderTable()
    const empty = actionCell(rows(container)[1])
    expect(empty.querySelector('button, .ant-space')).toBeNull()
    expect(empty.textContent).toBe('')
  })

  it('a hidden action is not in the tab order, and the visible one fires with its own row', () => {
    const { container } = renderTable()
    const focusable = [...container.querySelectorAll<HTMLElement>('tbody button')].filter((element) => element.tabIndex >= 0)
    expect(focusable.map((element) => element.textContent)).toEqual(['Revoke'])

    fireEvent.click(focusable[0])
    expect(handleActionSpy).toHaveBeenCalledTimes(1)
    expect((handleActionSpy.mock.calls[0] as [unknown, unknown, { name: string }])[2].name).toBe('enabled')
  })
})

describe('Table rowActions visibleWhenKey — kebab', () => {
  it('draws the kebab only on the row with a visible action', () => {
    const { container } = renderTable({ rowActionsDisplay: 'menu' })
    expect(rows(container).map((tableRow) => buttonsIn(tableRow).length)).toEqual([1, 0, 0, 0, 0, 0])
    expect(actionCell(rows(container)[2]).querySelector('.ant-dropdown-trigger')).toBeNull()
  })

  it('the menu lists only that row\'s visible actions', async () => {
    const { container, findByText, queryByText } = renderTable({ rowActions: [logs, revoke], rowActionsDisplay: 'menu' })
    fireEvent.click(buttonsIn(rows(container)[0])[0])
    expect(await findByText('Revoke')).toBeTruthy()
    expect(queryByText('Logs')).toBeTruthy()
    cleanup()

    const other = renderTable({ rowActions: [logs, revoke], rowActionsDisplay: 'menu' })
    fireEvent.click(buttonsIn(rows(other.container)[1])[0])
    expect(await other.findByText('Logs')).toBeTruthy()
    expect(other.queryByText('Revoke')).toBeNull()
  })

  it('the default display is the kebab too, and unset shows it on every row', () => {
    const { container } = renderTable({ rowActions: [{ actionId: 'revoke', label: 'Revoke' }], rowActionsDisplay: undefined })
    expect(rows(container).map((tableRow) => buttonsIn(tableRow).length)).toEqual([1, 1, 1, 1, 1, 1])
  })
})
