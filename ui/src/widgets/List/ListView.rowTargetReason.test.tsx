// @vitest-environment jsdom
/* eslint-disable no-template-curly-in-string -- `${name}` is the target placeholder under test */
/**
 * A row action whose target is built from the row (`${name}`...) cannot be sent on a row that does not name its object.
 * An action that declares a `disabledReason` stays on that row, disabled, and says why (in the buttons, and in the kebab); an
 * action without one is not offered there, as before. A row where nothing is allowed still shows its menu.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { WidgetActions } from '../../types/Widget'

vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
const handleActionSpy = vi.fn()
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: handleActionSpy, isActionLoading: false }),
}))

import { ListView } from './ListView'

const actions = { rest: [{ id: 'pause', resourceRefId: 'ref', target: { apiVersion: 'v1', name: '${name}', resource: 'webapps' }, type: 'rest' }] } as unknown as WidgetActions

const renderList = (rowAction: Record<string, unknown>, display: 'menu' | 'buttons') => render(
  <MemoryRouter>
    <App>
      <ListView
        actions={actions}
        itemTemplate={{ primaryText: '{title}', rowActions: [{ actionId: 'pause', label: 'Pause', ...rowAction }], rowActionsDisplay: display }}
        items={[{ name: 'shop', title: 'Named' }, { name: '', title: 'Nameless' }]}
        rowKey='row-target-reason'
      />
    </App>
  </MemoryRouter>,
)
const rowOf = (container: HTMLElement, title: string) => [...container.querySelectorAll<HTMLElement>('.ant-list-item')].find((item) => item.textContent?.includes(title))!

afterEach(() => {
  cleanup()
  handleActionSpy.mockClear()
})

describe('List row action whose target the row cannot fill', () => {
  it('buttons: with a reason it is drawn disabled on the nameless row, enabled on the other', () => {
    const { container } = renderList({ disabledReason: 'This row names no object' }, 'buttons')
    expect(rowOf(container, 'Named').querySelector('button')!.disabled).toBe(false)
    expect(rowOf(container, 'Nameless').querySelector('button')!.disabled).toBe(true)
  })

  it('buttons: without a reason it is not offered on the nameless row', () => {
    const { container } = renderList({}, 'buttons')
    expect(rowOf(container, 'Named').querySelector('button')).not.toBeNull()
    expect(rowOf(container, 'Nameless').querySelector('button')).toBeNull()
  })

  it('menu: a row where nothing is allowed still shows its menu, with the item disabled and its reason', async () => {
    const { container } = renderList({ disabledReason: 'This row names no object' }, 'menu')
    fireEvent.click(rowOf(container, 'Nameless').querySelector('button')!)
    expect((await screen.findByText('This row names no object')).closest('li')!.className).toContain('ant-dropdown-menu-item-disabled')
    expect(handleActionSpy).not.toHaveBeenCalled()
  })
})
