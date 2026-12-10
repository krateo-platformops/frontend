// @vitest-environment jsdom
/**
 * A Table row action that opens a drawer with `extras`, and a `visibleWhenKey` on the same entry: they
 * compose. Only the rows that pass the key draw the action, and fired on one it hands the dispatcher the
 * action (with its `extras` mapping) and THAT row, from which the drawer's extras are the row's named
 * fields and nothing else of it.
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

import { rowExtras } from '../../hooks/actionNavigate'

import Table from './Table'
import type { TableWidgetData } from './Table'

const actions = { openDrawer: [{ extras: { policy: 'policyName', violationId: 'id' }, id: 'fix-tag', resourceRefId: 'fix-form', type: 'openDrawer' }] }
const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const dataSource = [
  [cell('id', 'v-1'), cell('policyName', 'tags'), cell('fixable', 'true')],
  [cell('id', 'v-2'), cell('policyName', 'limits'), cell('fixable', 'false')],
  [cell('id', 'v-3'), cell('policyName', 'tags'), cell('fixable', 'true')],
]

const renderTable = () => render(
  <MemoryRouter>
    <App>
      <Table
        resourcesRefs={{ items: [] }}
        uid='row-drawer-extras'
        widgetData={{
          actions,
          allowedResources: [],
          columns: [{ title: 'Id', valueKey: 'id' }],
          dataSource,
          rowActions: [{ actionId: 'fix-tag', label: 'Fix tag', visibleWhenKey: 'fixable' }],
          rowActionsDisplay: 'buttons',
        } as unknown as TableWidgetData}
      />
    </App>
  </MemoryRouter>,
)

afterEach(() => {
  cleanup()
  handleActionSpy.mockClear()
})

describe('Table row action: visibleWhenKey with drawer extras', () => {
  it('is drawn only on the rows whose key reads true', () => {
    const { container } = renderTable()
    expect([...container.querySelectorAll('tbody tr.ant-table-row')].map((tableRow) => tableRow.querySelectorAll('button').length)).toEqual([1, 0, 1])
  })

  it('fired on a row, hands the dispatcher the action with its mapping and that row, so the drawer gets only the named fields', () => {
    const { container } = renderTable()
    const buttons = [...container.querySelectorAll<HTMLButtonElement>('tbody button')]
    fireEvent.click(buttons[1])
    const [action, , row] = handleActionSpy.mock.calls[0] as [{ extras: Record<string, string>; id: string }, unknown, Record<string, unknown>]
    expect(action.id).toBe('fix-tag')
    expect(action.extras).toEqual({ policy: 'policyName', violationId: 'id' })
    expect(rowExtras(action.extras, row)).toEqual({ policy: 'tags', violationId: 'v-3' })
  })
})
