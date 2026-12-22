// @vitest-environment jsdom
/**
 * The locked Agentiko entry point (R2, canvas A1 6b): visible, live (its click opens the licence panel) and saying why it is locked,
 * "Agentiko is not enabled on this platform", in a note hover and focus both open. A licensed one carries no such note.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { AgentikoAccess } from '../../components/Agentiko/licence'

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

const REASON = 'Agentiko is not enabled on this platform'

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

describe('Button, intent agentiko, not enabled', () => {
  it('not licensed: still live, and the note says why it is locked', async () => {
    const { container } = render(draw({ licensed: false, reachable: false }))
    expect(button().hasAttribute('disabled')).toBe(false)
    const wrapper = container.querySelector('span') as HTMLElement
    act(() => { fireEvent.mouseEnter(wrapper) })
    expect(await screen.findByText(REASON)).toBeTruthy()
    fireEvent.click(button())
    expect(handleAction).toHaveBeenCalledTimes(1)
  })

  it('licensed and reachable: no such note', async () => {
    const { container } = render(draw({ licensed: true, reachable: true }))
    const wrapper = container.querySelector('span')
    if (wrapper) {
      act(() => { fireEvent.mouseEnter(wrapper) })
    }
    await new Promise((resolve) => { setTimeout(resolve, 50) })
    expect(screen.queryByText(REASON)).toBeNull()
  })
})
