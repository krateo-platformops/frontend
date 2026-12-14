// @vitest-environment jsdom
/**
 * The header toggle against the states of the agent. Unlicensed: locked, live. Licensed and reachable: live.
 * Licensed while the first probe is out: live (no flash of disabled). Licensed and UNREACHABLE: `aria-disabled`
 * and inert, but still focusable, and its reason shows on focus, not only on hover.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const state = { checking: false, licensed: true, open: false, reachable: true, streaming: false }
const toggle = vi.fn()
vi.mock('./AgentikoProvider', () => ({ useAgentiko: () => ({ ...state, toggle }) }))

const { default: AgentikoToggle } = await import('./AgentikoToggle')

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn() }),
    writable: true,
  })
})

afterEach(() => {
  cleanup()
  toggle.mockClear()
  Object.assign(state, { checking: false, licensed: true, open: false, reachable: true, streaming: false })
})

const REASON = 'Agentiko isn’t available right now'

describe('AgentikoToggle availability', () => {
  it('unlicensed: locked and live', () => {
    Object.assign(state, { licensed: false, reachable: false })
    render(<AgentikoToggle />)
    fireEvent.click(screen.getByTestId('agentiko-toggle-locked'))
    expect(toggle).toHaveBeenCalledTimes(1)
  })

  it('reachable: live', () => {
    render(<AgentikoToggle />)
    const button = screen.getByRole('button', { name: /Agentiko/ })
    expect(button.getAttribute('aria-disabled')).toBe('false')
    fireEvent.click(button)
    expect(toggle).toHaveBeenCalledTimes(1)
  })

  it('checking: live, not disabled', () => {
    Object.assign(state, { checking: true, reachable: false })
    render(<AgentikoToggle />)
    const button = screen.getByRole('button', { name: /Agentiko/ })
    expect(button.getAttribute('aria-disabled')).toBe('false')
    fireEvent.click(button)
    expect(toggle).toHaveBeenCalledTimes(1)
  })

  it('unreachable: aria-disabled and inert, but focusable (not `disabled`), with the reason', async () => {
    Object.assign(state, { reachable: false })
    render(<AgentikoToggle />)
    const button = screen.getByRole('button', { name: /Agentiko/ })
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.hasAttribute('disabled')).toBe(false)
    fireEvent.click(button)
    expect(toggle).not.toHaveBeenCalled()
    // that focus (not only hover) opens the reason is the browser's to show: e2e/agentikoUnreachable.spec.ts
    act(() => { fireEvent.mouseEnter(button) })
    expect(await screen.findByText(REASON)).toBeTruthy()
  })
})
