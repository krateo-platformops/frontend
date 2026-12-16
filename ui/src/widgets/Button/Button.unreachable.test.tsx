// @vitest-environment jsdom
/**
 * `intent: agentiko` against the four states of the agent. Not configured or not licensed: the locked upsell, as
 * before. Licensed and reachable: the live button. Licensed and UNREACHABLE (the probe answered and failed, or a
 * turn was refused): disabled, with a reason a keyboard reaches. While the first probe is still out the button is
 * live, so it does not flash disabled on every page load.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { AgentikoAccess, licensedByConfig } from '../../components/Agentiko/licence'

import Button, { type ButtonWidgetData } from './Button'

// AgentikoAccess reads the tenant credit; with no endpoint configured it reads nothing, as on an install without one.
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: {} } }) }))
const handleAction = vi.fn()
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction, isActionLoading: false }),
}))

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn() }),
    writable: true,
  })
})

afterEach(() => {
  cleanup()
  handleAction.mockClear()
})

const REASON = 'Agentiko isn’t available right now'

const data: ButtonWidgetData = {
  actions: { navigate: [{ id: 'ask', path: '/x?ask=help', type: 'navigate' }] },
  clickActionId: 'ask',
  intent: 'agentiko',
  label: 'Ask Agentiko →',
}

const draw = (state: { checking?: boolean; licensed: boolean; reachable: boolean }) => (
  <AgentikoAccess checking={state.checking ?? false} licensed={state.licensed} reachable={state.reachable}>
    <MemoryRouter>
      <App>
        <Button resourcesRefs={{ items: [] }} uid='btn' widget={{} as never} widgetData={data} />
      </App>
    </MemoryRouter>
  </AgentikoAccess>
)

const button = () => screen.getByRole('button', { name: /Ask Agentiko/ })

describe('Button, intent agentiko: the four states', () => {
  it('not configured: the locked upsell, live', () => {
    expect(licensedByConfig({})).toBe(false)
    render(draw({ licensed: licensedByConfig({}), reachable: false }))
    expect(button().hasAttribute('disabled')).toBe(false)
    expect(button().querySelector('svg rect')).not.toBeNull()
  })

  it('not licensed (AVAILABLE="false"): the locked upsell, live, even though nothing is reachable', () => {
    render(draw({ licensed: false, reachable: false }))
    expect(button().hasAttribute('disabled')).toBe(false)
    fireEvent.click(button())
    expect(handleAction).toHaveBeenCalledTimes(1)
  })

  it('licensed and reachable: live', () => {
    render(draw({ licensed: true, reachable: true }))
    expect(button().hasAttribute('disabled')).toBe(false)
    fireEvent.click(button())
    expect(handleAction).toHaveBeenCalledTimes(1)
  })

  it('licensed and still checking: live, so it does not flash disabled on every load', () => {
    render(draw({ checking: true, licensed: true, reachable: false }))
    expect(button().hasAttribute('disabled')).toBe(false)
    fireEvent.click(button())
    expect(handleAction).toHaveBeenCalledTimes(1)
  })

  it('licensed and unreachable: disabled, and its reason is on a focusable wrapper', async () => {
    const { container } = render(draw({ licensed: true, reachable: false }))
    expect(button().hasAttribute('disabled')).toBe(true)
    fireEvent.click(button())
    expect(handleAction).not.toHaveBeenCalled()
    const wrapper = container.querySelector('span[tabindex="0"]') as HTMLElement
    expect(wrapper).not.toBeNull()
    expect(wrapper.contains(button())).toBe(true)
    expect(wrapper.tabIndex).toBe(0)
    // that focus (not only hover) opens the note is the browser's to show: e2e/agentikoUnreachable.spec.ts
    act(() => { fireEvent.mouseEnter(wrapper) })
    expect(await screen.findByText(REASON)).toBeTruthy()
  })

  it('recovers on its own: the same button is live again once it is reachable', () => {
    const { rerender } = render(draw({ licensed: true, reachable: false }))
    expect(button().hasAttribute('disabled')).toBe(true)
    rerender(draw({ licensed: true, reachable: true }))
    expect(button().hasAttribute('disabled')).toBe(false)
  })
})
