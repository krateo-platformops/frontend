// @vitest-environment jsdom
/**
 * `rowActions[].disabledWhenKey` on Table: on a row whose cell at the key reads "true" the action stays
 * in the row but cannot be used, and says why (`disabledReason`). A hidden action is absent
 * (visibleWhenKey); a disabled one is drawn, so the person sees it and the reason.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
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
const handleActionSpy = vi.fn()
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: handleActionSpy, isActionLoading: false }),
}))

import Table from './Table'
import type { TableWidgetData } from './Table'

const REASON = 'You need edit access to scale this'
const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const dataSource = [
  [cell('name', 'may'), cell('locked', 'false')],
  [cell('name', 'may-not'), cell('locked', 'true')],
  [cell('name', 'no-field')],
]

const renderTable = (extra: Partial<TableWidgetData> = {}) => render(
  <MemoryRouter>
    <App>
      <Table
        resourcesRefs={{ items: [] }}
        uid='row-actions-disabled'
        widgetData={{
          actions: { rest: [{ id: 'scale', resourceRefId: 'scale-ref', type: 'rest' }] },
          allowedResources: [],
          columns: [{ title: 'Name', valueKey: 'name' }],
          dataSource,
          rowActions: [{ actionId: 'scale', disabledReason: REASON, disabledWhenKey: 'locked', label: 'Scale' }],
          rowActionsDisplay: 'buttons',
          ...extra,
        } as unknown as TableWidgetData}
      />
    </App>
  </MemoryRouter>,
)
const rows = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('tbody tr.ant-table-row')]
const scale = (tableRow: HTMLElement) => tableRow.querySelector<HTMLButtonElement>('button')!

afterEach(() => {
  cleanup()
  handleActionSpy.mockClear()
})

describe('Table rowActions disabledWhenKey — buttons', () => {
  it('disables the action only on the row whose cell reads "true"; every row still shows it', () => {
    const { container } = renderTable()
    expect(rows(container).map((tableRow) => scale(tableRow).disabled)).toEqual([false, true, false])
  })

  it('the disabled button is a tab stop and shows the reason on hover; the enabled ones add none', async () => {
    const { container } = renderTable()
    const [may, mayNot] = rows(container)
    expect(scale(may).parentElement!.hasAttribute('tabindex')).toBe(false)
    const stop = scale(mayNot).parentElement!
    expect(stop.tabIndex).toBe(0)
    act(() => { fireEvent.mouseEnter(stop) })
    expect((await screen.findAllByText(REASON)).length).toBeGreaterThan(0)
  })

  it('a click on the disabled button fires nothing; on the enabled one it fires with the row', () => {
    const { container } = renderTable()
    const [may, mayNot] = rows(container)
    fireEvent.click(scale(mayNot))
    expect(handleActionSpy).not.toHaveBeenCalled()
    fireEvent.click(scale(may))
    expect(handleActionSpy).toHaveBeenCalledOnce()
  })

  it('unset, nothing is ever disabled', () => {
    const { container } = renderTable({ rowActions: [{ actionId: 'scale', label: 'Scale' }] })
    expect(rows(container).map((tableRow) => scale(tableRow).disabled)).toEqual([false, false, false])
  })
})

describe('Table rowActions disabledWhenKey — menu', () => {
  it('writes the reason under the label of the disabled item and disables it', async () => {
    const { container } = renderTable({ rowActionsDisplay: 'menu' })
    fireEvent.click(rows(container)[1].querySelector('button')!)
    const reason = await screen.findByText(REASON)
    const item = reason.closest('li')!
    expect(item.className).toContain('ant-dropdown-menu-item-disabled')
    expect(item.textContent).toContain('Scale')
  })
})
