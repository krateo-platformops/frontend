// @vitest-environment jsdom
/**
 * A rendered Table whose row action carries one confirmation written for every row, with messages built from the row's values. One row is
 * cluster-wide and one is in a namespace; each opens its own sentence, also after the table is sorted, and a second click after a first
 * (the dialog closed, no reload) carries nothing of the first row.
 */
import { cleanup, fireEvent, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type ActionContext, dispatchAction } from '../../hooks/useHandleActions'
import type * as handleActions from '../../hooks/useHandleActions'
import { i18n, resolveMessageKeys, setLocale } from '../../i18n'
import type { ResourcesRefs, RestActionConfirmation, WidgetAction } from '../../types/Widget'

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

const seen: RestActionConfirmation[] = []
const ctx = (): ActionContext => ({
  apiBaseUrl: 'http://sp',
  closeDrawer: vi.fn(),
  confirm: vi.fn((_radius: unknown, confirmation?: RestActionConfirmation) => {
    if (confirmation) { seen.push(confirmation) }

    return Promise.resolve(false)
  }),
  eventsBaseUrl: 'http://ev',
  getAccessToken: vi.fn(() => 'tok'),
  invalidateQueries: vi.fn(() => Promise.resolve()),
  message: { destroy: vi.fn(), loading: vi.fn() } as unknown as ActionContext['message'],
  navigate: vi.fn(),
  notification: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } as unknown as ActionContext['notification'],
  openDrawer: vi.fn(),
  openModal: vi.fn(),
  provenanceEnabled: false,
  registerCleanup: vi.fn(),
  reloadRoutes: vi.fn(),
  resolveJq: vi.fn((expr: string) => Promise.resolve(`jq:${expr}`)),
  setLoading: vi.fn(),
  subscribeSse: vi.fn(() => () => undefined),
  supportsCallProvenance: () => Promise.resolve(false),
})
const refs: ResourcesRefs = { items: [{ allowed: true, id: 'revoke-ref', path: '/call?resource=placeholder', payload: {}, verb: 'PATCH' }] }
vi.mock('../../hooks/useHandleActions', async (importOriginal) => {
  const original = await importOriginal<typeof handleActions>()
  return {
    ...original,
    useHandleAction: () => ({
      handleAction: (action: WidgetAction, _refs: unknown, row: Record<string, unknown>) => dispatchAction(action, { customPayload: row, resourcesRefs: refs }, ctx()),
      isActionLoading: false,
    }),
  }
})

import Table from './Table'
import type { TableWidgetData } from './Table'

const ref = (name: string) => ['$', '{', name, '}'].join('')
const BUNDLE = 'translation'
const PLACE = 'test.tblrow.place'
const NAMED = 'test.tblrow.named'

beforeEach(async () => {
  await setLocale('en')
  i18n.addResources('en', BUNDLE, {
    [NAMED]: 'Revoke {subject}?',
    [PLACE]: '{where, select, cluster {on the whole platform} other {in the namespace {namespace}}}',
  })
  i18n.addResources('it', BUNDLE, {
    [NAMED]: 'Revocare {subject}?',
    [PLACE]: '{where, select, cluster {su tutta la piattaforma} other {nel namespace {namespace}}}',
  })
  seen.length = 0
})
afterEach(cleanup)

const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const dataSource = [
  [cell('subject', 'zed'), cell('where', 'cluster'), cell('namespace', '')],
  [cell('subject', 'ada'), cell('where', 'namespace'), cell('namespace', 'shop')],
]
const drawnActions = () => (resolveMessageKeys({
  actions: {
    rest: [{
      confirmation: {
        message: 'literal',
        messageKey: PLACE,
        messageParams: { namespace: ref('namespace'), where: ref('where') },
        okLabel: 'Revoke',
        title: 'Revoke?',
        titleKey: NAMED,
        titleParams: { subject: ref('subject') },
      },
      headers: [],
      id: 'revoke',
      resourceRefId: 'revoke-ref',
      type: 'rest',
    }],
  },
}) as unknown as { actions: unknown }).actions

const renderTable = () => render(
  <MemoryRouter>
    <App>
      <Table
        resourcesRefs={{ items: [] }}
        uid='row-messages'
        widgetData={{
          actions: drawnActions(),
          allowedResources: [],
          columns: [{ title: 'Subject', valueKey: 'subject' }, { title: 'Where', valueKey: 'where' }],
          dataSource,
          rowActions: [{ actionId: 'revoke', label: 'Revoke' }],
          rowActionsDisplay: 'buttons',
        } as unknown as TableWidgetData}
      />
    </App>
  </MemoryRouter>,
)

const rowOf = (container: HTMLElement, subject: string) => [...container.querySelectorAll('tbody tr.ant-table-row')].find((tableRow) => tableRow.textContent?.includes(subject)) as HTMLElement
const open = async (container: HTMLElement, subject: string) => {
  fireEvent.click(rowOf(container, subject).querySelector('button') as HTMLButtonElement)
  await vi.waitFor(() => expect(seen.length).toBeGreaterThan(0))
  const last = seen[seen.length - 1]
  return [last.title, last.message]
}

describe('Table row action: one confirmation, a sentence per row', () => {
  it('a cluster-wide row and a namespace row each open their own sentence', async () => {
    const { container } = renderTable()
    expect(await open(container, 'zed')).toEqual(['Revoke zed?', 'on the whole platform'])
    seen.length = 0
    expect(await open(container, 'ada')).toEqual(['Revoke ada?', 'in the namespace shop'])
  })

  it('after the table is sorted, each row still opens its own sentence', async () => {
    const { container } = renderTable()
    const before = [...container.querySelectorAll('tbody tr.ant-table-row')].map((tableRow) => tableRow.textContent)
    fireEvent.click(container.querySelector('th.ant-table-column-has-sorters') as HTMLElement)
    const after = [...container.querySelectorAll('tbody tr.ant-table-row')].map((tableRow) => tableRow.textContent)
    expect(after).not.toEqual(before)
    expect(await open(container, 'zed')).toEqual(['Revoke zed?', 'on the whole platform'])
    seen.length = 0
    expect(await open(container, 'ada')).toEqual(['Revoke ada?', 'in the namespace shop'])
  })

  it('the second click after the first, with no reload, carries nothing of the first row', async () => {
    const { container } = renderTable()
    await open(container, 'ada')
    seen.length = 0
    const [title, message] = await open(container, 'zed')
    expect(`${title} ${message}`).not.toMatch(/ada|shop|namespace/)
    seen.length = 0
    expect(await open(container, 'ada')).toEqual(['Revoke ada?', 'in the namespace shop'])
  })

  it('the language at the click is the one the sentence is in', async () => {
    const { container } = renderTable()
    await setLocale('it')
    expect(await open(container, 'ada')).toEqual(['Revocare ada?', 'nel namespace shop'])
  })
})
