// @vitest-environment jsdom
/**
 * The title of a drawer opened from a row is the same in a Table and in a card list: a text the row shows by catalog key is the viewer's
 * language in the title, not the English text the data also carries. A Table's cell is already the translated text; a List item holds the
 * English field next to its catalog key, and the template's `fieldKeys` says which key belongs to which field, so the List hands the action those words (itemAsShown).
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
vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof ReactRouter>()),
  useNavigate: () => vi.fn(),
}))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ getFilteredData: (data: unknown) => data }),
}))
const handleActionSpy = vi.fn()
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: handleActionSpy, isActionLoading: false }),
}))

import { titleFromRow } from '../../hooks/actionNavigate'
import { resolveMessageKeys, setLocale } from '../../i18n'
import type { WidgetActions } from '../../types/Widget'
import Table from '../Table/Table'
import type { TableWidgetData } from '../Table/Table'

import { itemAsShown } from './itemTemplate'
import { ListView } from './ListView'

const KEY = 'app.service-desk.table.column-raised-by'
/** A `${field}` placeholder, written so the lint rule against placeholders in plain strings has nothing to flag. */
const placeholder = (field: string) => `\${${field}}`
const TITLE = `${placeholder('action')} · ${placeholder('name')}`
const actions = { openDrawer: [{ id: 'open', resourceRefId: 'ref', title: TITLE, type: 'openDrawer' }] } as unknown as WidgetActions
const rowActions = [{ actionId: 'open', label: 'Open' }]
const cell = (valueKey: string, stringValue: string, extra?: Record<string, unknown>) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey, ...extra })

const renderTable = () => render(
  <MemoryRouter>
    <App>
      <Table
        resourcesRefs={{ items: [] }}
        uid='title-table'
        widgetData={resolveMessageKeys({
          actions,
          allowedResources: [],
          columns: [{ title: 'Action', valueKey: 'action' }],
          dataSource: [[cell('name', 'g-7'), cell('action', 'Raised by', { stringValueKey: KEY })]],
          rowActions,
          rowActionsDisplay: 'buttons',
        }) as unknown as TableWidgetData}
      />
    </App>
  </MemoryRouter>,
)

const itemTemplate = { fieldKeys: { action: { keyField: 'actionKey' } }, primaryText: '{action}', rowActions, rowActionsDisplay: 'buttons' as const }
const item = { action: 'Raised by', actionKey: KEY, name: 'g-7' }
const renderList = () => render(
  <MemoryRouter>
    <App>
      <ListView actions={actions} itemTemplate={itemTemplate} items={[item]} rowKey='title-list' />
    </App>
  </MemoryRouter>,
)

const firedRow = (container: HTMLElement, selector: string) => {
  fireEvent.click(container.querySelector<HTMLButtonElement>(selector)!)
  const [, , row] = handleActionSpy.mock.calls[0] as [unknown, unknown, Record<string, unknown>]
  return row
}

afterEach(async () => {
  cleanup()
  handleActionSpy.mockClear()
  await setLocale('en')
})

describe('the title of a drawer opened from a row, in a Table and in a card list', () => {
  it('Italian: the same row gives the same translated title in both views', async () => {
    await setLocale('it')
    const fromTable = titleFromRow(TITLE, firedRow(renderTable().container, 'tbody button'))
    cleanup()
    handleActionSpy.mockClear()
    const fromList = titleFromRow(TITLE, firedRow(renderList().container, '.ant-list-item-action button'))
    expect(fromTable).toBe('Presentata da · g-7')
    expect(fromList).toBe(fromTable)
  })

  it('English: the same title in both views', () => {
    const fromTable = titleFromRow(TITLE, firedRow(renderTable().container, 'tbody button'))
    cleanup()
    handleActionSpy.mockClear()
    expect(titleFromRow(TITLE, firedRow(renderList().container, '.ant-list-item-action button'))).toBe(fromTable)
    expect(fromTable).toBe('Raised by · g-7')
  })

  it('a field with no key, or a key the catalog lacks, stays as the item has it; the item is never mutated', () => {
    const shown = itemAsShown({ ...itemTemplate, fieldKeys: { action: { keyField: 'actionKey' }, name: { keyField: 'nameKey' }, ns: { keyField: 'nsKey' } } },
      { ...item, nsKey: 'app.no.such.key', ns: 'team' }) as Record<string, unknown>
    expect(shown.name).toBe('g-7')
    expect(shown.ns).toBe('team')
    expect(item.action).toBe('Raised by')
    expect(itemAsShown(undefined, item)).toBe(item)
    expect(itemAsShown({ primaryText: '{action}', primaryTextKeyField: 'actionKey' }, item)).toBe(item)
  })
})
