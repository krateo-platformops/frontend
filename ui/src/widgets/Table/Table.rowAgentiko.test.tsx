// @vitest-environment jsdom
/**
 * `rowActions[].intent: agentiko`: the entry point to Agentiko on a row, drawn and locked as the Agentiko Button is.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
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

import { AgentikoLicenceContext, AgentikoUnreachableContext } from '../../components/Agentiko/licence'

import Table from './Table'
import type { TableWidgetData } from './Table'

const actions = { navigate: [{ id: 'ask', path: '/?ask=why', type: 'navigate' }], rest: [{ id: 'remove', resourceRefId: 'rm', type: 'rest' }] }
const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })

const renderTable = (state: { licensed: boolean; unreachable: boolean }, extra: Partial<TableWidgetData> = {}) => render(
  <MemoryRouter>
    <App>
      <AgentikoLicenceContext.Provider value={state.licensed}>
        <AgentikoUnreachableContext.Provider value={state.unreachable}>
          <Table
            resourcesRefs={{ items: [] }}
            uid='agentiko-row'
            widgetData={{
              actions,
              allowedResources: [],
              columns: [{ title: 'Name', valueKey: 'name' }],
              dataSource: [[cell('name', 'alpha')]],
              rowActions: [{ actionId: 'ask', intent: 'agentiko', label: 'Ask Agentiko' }],
              rowActionsDisplay: 'buttons',
              ...extra,
            } as unknown as TableWidgetData}
          />
        </AgentikoUnreachableContext.Provider>
      </AgentikoLicenceContext.Provider>
    </App>
  </MemoryRouter>,
)
const rowButton = (container: HTMLElement) => container.querySelector<HTMLButtonElement>('tbody tr.ant-table-row button')!

afterEach(() => {
  cleanup()
  handleActionSpy.mockClear()
})

describe('Table rowActions intent agentiko', () => {
  it('licensed and reachable: the gradient primary with the mark, firing its action with the row', () => {
    const { container } = renderTable({ licensed: true, unreachable: false })
    const button = rowButton(container)
    expect(button.className).toContain('agentiko')
    expect(button.disabled).toBe(false)
    fireEvent.click(button)
    expect(handleActionSpy).toHaveBeenCalledOnce()
  })

  it('type default draws it outlined, not filled', () => {
    const { container } = renderTable({ licensed: true, unreachable: false }, { rowActions: [{ actionId: 'ask', intent: 'agentiko', label: 'Ask', type: 'default' }] } as never)
    expect(rowButton(container).className).not.toContain('agentiko')
    expect(rowButton(container).className).toContain('ant-btn-default')
  })

  it('not licensed: outlined with a lock, still live, and the reason is a tab stop away', async () => {
    const { container } = renderTable({ licensed: false, unreachable: false })
    const button = rowButton(container)
    expect(button.className).not.toContain('agentiko')
    expect(button.querySelector('svg')).not.toBeNull()
    fireEvent.click(button)
    expect(handleActionSpy).toHaveBeenCalledOnce()
    act(() => { fireEvent.mouseEnter(button.parentElement!) })
    expect((await screen.findAllByText(/part of the license/)).length).toBeGreaterThan(0)
  })

  it('licensed but unreachable: disabled, with the reason', async () => {
    const { container } = renderTable({ licensed: true, unreachable: true })
    const button = rowButton(container)
    expect(button.disabled).toBe(true)
    fireEvent.click(button)
    expect(handleActionSpy).not.toHaveBeenCalled()
    act(() => { fireEvent.mouseEnter(button.parentElement!) })
    expect((await screen.findAllByText(/isn.t available right now/)).length).toBeGreaterThan(0)
  })

  it('in the kebab the item keeps its reason under the label when it cannot be used', async () => {
    const { container } = renderTable({ licensed: true, unreachable: true }, { rowActionsDisplay: 'menu' })
    fireEvent.click(rowButton(container))
    const reason = await screen.findByText(/isn.t available right now/)
    expect(reason.closest('li')!.className).toContain('ant-dropdown-menu-item-disabled')
  })

  it('an ordinary action is untouched by the licence', () => {
    const { container } = renderTable({ licensed: false, unreachable: true }, { rowActions: [{ actionId: 'remove', label: 'Remove' }] })
    expect(rowButton(container).disabled).toBe(false)
    expect(rowButton(container).querySelector('svg')).toBeNull()
  })
})
