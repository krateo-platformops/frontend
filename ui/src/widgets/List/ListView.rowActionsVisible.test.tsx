// @vitest-environment jsdom
/**
 * `itemTemplate.rowActions[].visibleWhenKey` on List: the action is drawn on an item only when the
 * item's field at the key is the string "true" (Table's rule: see Table.rowActionsVisible.test).
 * Unset, it is drawn everywhere; a missing field or any other value (a boolean included) hides it.
 */
import { cleanup, fireEvent, render } from '@testing-library/react'
import { App } from 'antd'
import type * as ReactRouter from 'react-router'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { WidgetActions } from '../../types/Widget'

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

vi.stubGlobal('ResizeObserver', class {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
})

const navigateSpy = vi.fn()
vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof ReactRouter>()),
  useNavigate: () => navigateSpy,
}))

const handleActionSpy = vi.fn()
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: handleActionSpy, isActionLoading: false }),
}))

import type { ItemTemplate } from './itemTemplate'
import { ListView } from './ListView'

const actions = {
  navigate: [{ id: 'resume', path: '/resume', type: 'navigate' }],
  rest: [{ id: 'discard', resourceRefId: 'ref', type: 'rest' }],
} as unknown as WidgetActions

const logs = { actionId: 'resume', label: 'Logs' }
const revoke = { actionId: 'discard', label: 'Revoke', visibleWhenKey: 'canRevoke' }

const items = [
  { canRevoke: 'true', name: 'enabled' },
  { canRevoke: 'false', name: 'disabled' },
  { name: 'absent' },
  { canRevoke: true, name: 'boolean' },
]

const renderList = (rowActions: ItemTemplate['rowActions'], rowActionsDisplay?: 'menu' | 'buttons', rowVariant?: 'card') => render(
  <MemoryRouter>
    <App>
      <ListView
        actions={actions}
        itemTemplate={{
          primaryText: '{name}',
          rowActions,
          ...(rowActionsDisplay ? { rowActionsDisplay } : {}),
          ...(rowVariant ? { rowVariant } : {}),
        }}
        items={items}
        rowKey='row-actions-visible-test'
      />
    </App>
  </MemoryRouter>,
)

const labelsPerItem = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('.ant-list-item')].map((item) => [...item.querySelectorAll('button')].map((button) => button.textContent))

describe('ListView rowActions visibleWhenKey', () => {
  afterEach(cleanup)

  it('buttons: shown only on the item whose field is "true"', () => {
    const { container } = renderList([revoke], 'buttons')
    expect(labelsPerItem(container)).toEqual([['Revoke'], [], [], []])
  })

  it('buttons: unset shows the action on every item, and an unconditional one stays beside a conditional one', () => {
    expect(labelsPerItem(renderList([{ actionId: 'discard', label: 'Revoke' }], 'buttons').container)).toEqual([['Revoke'], ['Revoke'], ['Revoke'], ['Revoke']])
    cleanup()
    expect(labelsPerItem(renderList([logs, revoke], 'buttons').container)).toEqual([['Logs', 'Revoke'], ['Logs'], ['Logs'], ['Logs']])
  })

  it('kebab: only an item with a visible action has one, and its menu lists that action', async () => {
    const { container, findByText } = renderList([revoke])
    expect(labelsPerItem(container).map((labels) => labels.length)).toEqual([1, 0, 0, 0])
    fireEvent.click(container.querySelector('.ant-list-item-action button') as HTMLElement)
    expect(await findByText('Revoke')).toBeTruthy()
  })

  it('card rows: the footer button follows the same rule', () => {
    const { container } = renderList([revoke], undefined, 'card')
    expect(labelsPerItem(container)).toEqual([['Revoke'], [], [], []])
  })
})
