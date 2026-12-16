// @vitest-environment jsdom
/**
 * `rowClickActionId` (a click on a row fires an action with the row's values: a drawer that opens the record) and
 * `rowActions[].inline` (one verb drawn as a link beside the kebab). Both optional; the unchanged tests pin a
 * Table without them.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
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
  navigate: [{ id: 'go', path: '/elsewhere', type: 'navigate' }],
  openDrawer: [{ id: 'open-record', resourceRefId: 'record', type: 'openDrawer' }],
  rest: [{ id: 'remove', resourceRefId: 'remove-ref', type: 'rest' }],
}
const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const dataSource = [[cell('name', 'alpha'), cell('ns', 'team-a')], [cell('name', 'beta'), cell('ns', 'team-b')]]

const renderTable = (extra: Partial<TableWidgetData> = {}) => render(
  <MemoryRouter>
    <App>
      <Table
        resourcesRefs={{ items: [] }}
        uid='row-click'
        widgetData={{ actions, allowedResources: [], columns: [{ title: 'Name', valueKey: 'name' }], dataSource, ...extra } as unknown as TableWidgetData}
      />
    </App>
  </MemoryRouter>,
)
const rows = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('tbody tr.ant-table-row')]
const buttonsIn = (row: HTMLElement) => [...row.querySelectorAll<HTMLButtonElement>('button')]
const firedWith = () => handleActionSpy.mock.calls.map((call) => ({ id: (call[0] as { id: string }).id, row: call[2] as unknown }))

afterEach(() => {
  cleanup()
  navigateSpy.mockClear()
  handleActionSpy.mockClear()
})

describe('Table rowClickActionId', () => {
  it('a click on a row fires the action with that row\'s values', () => {
    const { container } = renderTable({ rowClickActionId: 'open-record' })
    fireEvent.click(rows(container)[1].querySelector('td')!)
    expect(firedWith()).toEqual([{ id: 'open-record', row: { name: 'beta', ns: 'team-b' } }])
  })

  it('the row is a keyboard-reachable control: a tab stop with role button, activated by Enter and Space', () => {
    const { container } = renderTable({ rowClickActionId: 'open-record' })
    const [row] = rows(container)
    expect(row.getAttribute('role')).toBe('button')
    expect(row.tabIndex).toBe(0)
    fireEvent.keyDown(row, { key: 'Enter' })
    fireEvent.keyDown(row, { key: ' ' })
    fireEvent.keyDown(row, { key: 'a' })
    expect(firedWith().map((call) => call.id)).toEqual(['open-record', 'open-record'])
  })

  it('antd\'s hidden measure row is not a control: no tab stop, no role inside the aria-hidden row', () => {
    const { container } = renderTable({ rowClickActionId: 'open-record' })
    const measure = container.querySelector('tr.ant-table-measure-row')
    expect(measure).not.toBeNull()
    expect(measure!.getAttribute('aria-hidden')).toBe('true')
    expect(measure!.hasAttribute('tabindex')).toBe(false)
    expect(measure!.hasAttribute('role')).toBe(false)
    expect(container.querySelectorAll('tr[aria-hidden="true"] [tabindex]')).toHaveLength(0)
  })

  it('wins over rowNavigateTo when both are set', () => {
    const { container } = renderTable({ rowClickActionId: 'open-record', rowNavigateTo: '/x/{name}' })
    fireEvent.click(rows(container)[0].querySelector('td')!)
    expect(navigateSpy).not.toHaveBeenCalled()
    expect(firedWith()).toHaveLength(1)
  })

  it('a click in the row-actions cell fires its own action, not the row\'s', () => {
    const { container } = renderTable({ rowActions: [{ actionId: 'remove', label: 'Remove' }], rowActionsDisplay: 'buttons', rowClickActionId: 'open-record' })
    fireEvent.click(buttonsIn(rows(container)[0])[0])
    expect(firedWith().map((call) => call.id)).toEqual(['remove'])
  })

  it('unset, a row without a destination is no control', () => {
    const { container } = renderTable()
    expect(rows(container)[0].getAttribute('role')).toBeNull()
    fireEvent.click(rows(container)[0].querySelector('td')!)
    expect(handleActionSpy).not.toHaveBeenCalled()
  })
})

describe('Table rowActions[].inline', () => {
  const rowActions = [{ actionId: 'go', inline: true, label: 'Manage access' }, { actionId: 'remove', danger: true, label: 'Delete' }]

  it('draws the inline verb as a link and keeps the rest in the kebab', async () => {
    const { container } = renderTable({ rowActions })
    const buttons = buttonsIn(rows(container)[0])
    expect(buttons.map((button) => button.textContent)).toEqual(['Manage access', ''])
    expect(buttons[0].className).toContain('ant-btn-variant-link')
    fireEvent.click(buttons[1])
    expect(await screen.findByText('Delete')).toBeTruthy()
    expect(screen.queryByText('Manage access', { selector: '.ant-dropdown *' })).toBeNull()
  })

  it('the link fires its action with the row and does not reach the row', () => {
    const { container } = renderTable({ rowActions, rowNavigateTo: '/x/{name}' })
    fireEvent.click(buttonsIn(rows(container)[1])[0])
    expect(firedWith()).toEqual([{ id: 'go', row: { name: 'beta', ns: 'team-b' } }])
    expect(navigateSpy).not.toHaveBeenCalled()
  })

  it('with every action inline there is no kebab', () => {
    const { container } = renderTable({ rowActions: [{ actionId: 'go', inline: true, label: 'Manage access' }] })
    expect(buttonsIn(rows(container)[0]).map((button) => button.textContent)).toEqual(['Manage access'])
  })

  it('without inline the kebab alone is drawn, as before', () => {
    const { container } = renderTable({ rowActions: [{ actionId: 'go', label: 'Manage access' }] })
    const buttons = buttonsIn(rows(container)[0])
    expect(buttons).toHaveLength(1)
    expect(buttons[0].getAttribute('aria-label')).toBeTruthy()
  })

  it('a disabled inline link says why, and fires nothing', () => {
    const { container } = renderTable({ rowActions: [{ actionId: 'go', disabledReason: 'Needs admin', disabledReasonKeyField: 'ns', inline: true, label: 'Manage access' }] })
    const [link] = buttonsIn(rows(container)[0])
    expect(link.disabled).toBe(true)
    fireEvent.click(link)
    expect(handleActionSpy).not.toHaveBeenCalled()
  })
})
