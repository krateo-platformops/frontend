// @vitest-environment jsdom
/**
 * `rowActions[].disabledWhenKey` on Table: on a row whose cell at the key reads "true" the action stays
 * in the row but cannot be used, and says why (`disabledReason`). A hidden action is absent
 * (visibleWhenKey); a disabled one is drawn, so the person sees it and the reason.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n, setLocale } from '../../i18n'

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

const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const dataSource = [
  [cell('name', 'ready'), cell('why', '')],
  [cell('name', 'needs-crd'), cell('why', 'test.reason.crd'), cell('whyParams', '{"crd":"Postgres"}')],
  [cell('name', 'needs-ns'), cell('why', 'test.reason.ns')],
  [cell('name', 'no-field')],
]

const renderTable = (extra: Partial<TableWidgetData> = {}) => render(
  <MemoryRouter>
    <App>
      <Table
        resourcesRefs={{ items: [] }}
        uid='row-reason'
        widgetData={{
          actions: { rest: [{ id: 'install', resourceRefId: 'install-ref', type: 'rest' }] },
          allowedResources: [],
          columns: [{ title: 'Name', valueKey: 'name' }],
          dataSource,
          rowActions: [{ actionId: 'install', disabledReason: 'Not available', disabledReasonKeyField: 'why', disabledReasonParamsField: 'whyParams', label: 'Install' }],
          rowActionsDisplay: 'buttons',
          ...extra,
        } as unknown as TableWidgetData}
      />
    </App>
  </MemoryRouter>,
)
const rows = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('tbody tr.ant-table-row')]
const install = (tableRow: HTMLElement) => tableRow.querySelector<HTMLButtonElement>('button')!

beforeEach(async () => {
  i18n.addResources('en', 'translation', { 'test.reason.crd': 'Needs the {crd} CRD', 'test.reason.ns': 'Needs the namespace' })
  i18n.addResources('it', 'translation', { 'test.reason.crd': 'Serve il CRD {crd}', 'test.reason.ns': 'Serve il namespace' })
  await setLocale('en')
})
afterEach(() => {
  cleanup()
  handleActionSpy.mockClear()
})

describe('Table rowActions disabledReasonKeyField', () => {
  it('disables the action only on rows whose field holds a reason; an empty or missing field leaves it enabled', () => {
    const { container } = renderTable()
    expect(rows(container).map((tableRow) => install(tableRow).disabled)).toEqual([false, true, true, false])
  })

  it('each disabled row says its own reason, not the shared disabledReason', async () => {
    const { container } = renderTable()
    const [, needsCrd, needsNs] = rows(container)
    act(() => { fireEvent.mouseEnter(install(needsCrd).parentElement!) })
    expect((await screen.findAllByText('Needs the Postgres CRD')).length).toBeGreaterThan(0)
    act(() => { fireEvent.mouseLeave(install(needsCrd).parentElement!) })
    act(() => { fireEvent.mouseEnter(install(needsNs).parentElement!) })
    expect((await screen.findAllByText('Needs the namespace')).length).toBeGreaterThan(0)
    expect(screen.queryByText('Not available')).toBeNull()
  })

  it('in Italian the tooltip of a disabled row reads that row\'s Italian reason, filled from its params', async () => {
    await setLocale('it')
    const { container } = renderTable()
    const [, needsCrd, needsNs] = rows(container)
    act(() => { fireEvent.mouseEnter(install(needsCrd).parentElement!) })
    expect((await screen.findAllByText('Serve il CRD Postgres')).length).toBeGreaterThan(0)
    act(() => { fireEvent.mouseLeave(install(needsCrd).parentElement!) })
    act(() => { fireEvent.mouseEnter(install(needsNs).parentElement!) })
    expect((await screen.findAllByText('Serve il namespace')).length).toBeGreaterThan(0)
    expect(screen.queryByText('Not available')).toBeNull()
  })

  it('a click on a disabled row fires nothing; on an enabled one it fires with the row', () => {
    const { container } = renderTable()
    const [ready, needsCrd] = rows(container)
    fireEvent.click(install(needsCrd))
    expect(handleActionSpy).not.toHaveBeenCalled()
    fireEvent.click(install(ready))
    expect(handleActionSpy).toHaveBeenCalledOnce()
  })

  it('writes the row reason under the label of the disabled menu item', async () => {
    const { container } = renderTable({ rowActionsDisplay: 'menu' })
    fireEvent.click(rows(container)[1].querySelector('button')!)
    const reason = await screen.findByText('Needs the Postgres CRD')
    expect(reason.closest('li')!.className).toContain('ant-dropdown-menu-item-disabled')
  })

  it('unset, a row field changes nothing: no row is disabled', () => {
    const { container } = renderTable({ rowActions: [{ actionId: 'install', label: 'Install' }] })
    expect(rows(container).map((tableRow) => install(tableRow).disabled)).toEqual([false, false, false, false])
  })

  describe('an action whose target the row cannot fill', () => {
    // eslint-disable-next-line no-template-curly-in-string -- the target placeholder under test
    const target = { apiVersion: 'v1', name: '${name}', resource: 'webapps' }
    const withTarget = (rowAction: Record<string, unknown>) => ({
      actions: { rest: [{ id: 'install', resourceRefId: 'install-ref', target, type: 'rest' }] },
      dataSource: [[cell('name', 'shop')], [cell('name', '')]],
      rowActions: [{ actionId: 'install', label: 'Install', ...rowAction }],
    }) as Partial<TableWidgetData>

    it('with a reason it is drawn disabled on the row that cannot name its object, enabled on the other', () => {
      const { container } = renderTable(withTarget({ disabledReason: 'This row names no object' }))
      expect(rows(container).map((tableRow) => install(tableRow).disabled)).toEqual([false, true])
    })

    it('a row where nothing is allowed still shows its menu', async () => {
      const { container } = renderTable({ ...withTarget({ disabledReason: 'This row names no object' }), rowActionsDisplay: 'menu' })
      const menu = rows(container)[1].querySelector('button')!
      fireEvent.click(menu)
      expect((await screen.findByText('This row names no object')).closest('li')!.className).toContain('ant-dropdown-menu-item-disabled')
    })

    it('without a reason it is not offered there, as before', () => {
      const { container } = renderTable(withTarget({}))
      expect(rows(container).map((tableRow) => tableRow.querySelector('button'))).toEqual([expect.anything(), null])
    })
  })
})
