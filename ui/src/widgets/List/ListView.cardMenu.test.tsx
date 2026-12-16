// @vitest-environment jsdom
/**
 * `itemTemplate.rowActionsDisplay` on a card row: unset or `buttons` draws the footer buttons as ever; `menu`, written by the chart,
 * draws one kebab at the end of the footer with the same items, and the same visibility rule as the default row.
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

const renderList = (rowActions: ItemTemplate['rowActions'], rowActionsDisplay?: 'menu' | 'buttons', rowVariant: 'card' = 'card') => render(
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

const footers = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('[class*="_cardFoot_"]')].map((foot) => [...foot.querySelectorAll('button')].map((button) => (button.classList.contains('ant-dropdown-trigger') ? 'kebab' : button.textContent)))

describe('ListView card rowActionsDisplay', () => {
  afterEach(() => {
    cleanup()
    handleActionSpy.mockClear()
  })

  it('unset: the buttons, as ever', () => {
    expect(footers(renderList([logs, revoke]).container)).toEqual([['Logs', 'Revoke'], ['Logs'], ['Logs'], ['Logs']])
  })

  it('buttons: the buttons, as ever', () => {
    expect(footers(renderList([logs, revoke], 'buttons').container)).toEqual([['Logs', 'Revoke'], ['Logs'], ['Logs'], ['Logs']])
  })

  it('menu: one kebab in the footer of the row that has an action (the others have no footer), and no buttons', () => {
    const { container } = renderList([revoke], 'menu')
    expect(footers(container)).toEqual([['kebab']])
  })

  it('menu: the kebab lists the same items, and firing one fires that action for the row', async () => {
    const { container, findByText } = renderList([logs, revoke], 'menu')
    fireEvent.click(container.querySelector('[class*="_cardFoot_"] button') as HTMLElement)
    expect(await findByText('Revoke')).toBeTruthy()
    fireEvent.click(await findByText('Logs'))
    expect(handleActionSpy).toHaveBeenCalledTimes(1)
  })
})
