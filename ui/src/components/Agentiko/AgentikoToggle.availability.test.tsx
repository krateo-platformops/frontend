// @vitest-environment jsdom
/**
 * The header toggle against the states of the agent. Unlicensed: locked, live. Licensed and reachable: live.
 * Licensed while the first probe is out: live (no flash of disabled). Licensed and UNREACHABLE: `aria-disabled`
 * but still focusable, with its reason as text on it (named by its description, so a keyboard and a screen reader have it), and a click opens the rail.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const state: Record<string, unknown> = { availability: undefined, checking: false, licensed: true, open: false, reachable: true, streaming: false }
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
  Object.assign(state, { availability: undefined, checking: false, licensed: true, open: false, reachable: true, streaming: false })
})

describe('AgentikoToggle availability', () => {
  it('unlicensed: locked and live', () => {
    Object.assign(state, { licensed: false, reachable: false })
    render(<AgentikoToggle />)
    fireEvent.click(screen.getByTestId('agentiko-toggle-locked'))
    expect(toggle).toHaveBeenCalledTimes(1)
  })

  it('unlicensed: the lock says why on hover, and the click still opens the panel', async () => {
    Object.assign(state, { licensed: false, reachable: false })
    render(<AgentikoToggle />)
    const button = screen.getByTestId('agentiko-toggle-locked')
    fireEvent.mouseEnter(button)
    expect((await screen.findByRole('tooltip')).textContent).toBe('Agentiko is not enabled on this platform')
    fireEvent.click(button)
    expect(toggle).toHaveBeenCalledTimes(1)
  })

  it('licensed and reachable: no such tooltip (control)', async () => {
    render(<AgentikoToggle />)
    fireEvent.mouseEnter(screen.getByRole('button', { name: /Agentiko/ }))
    await new Promise((resolve) => { setTimeout(resolve, 300) })
    expect(screen.queryByText('Agentiko is not enabled on this platform')).toBeNull()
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

  it('unreachable: aria-disabled but focusable (not `disabled`), its reason is text on it that its description names, and a click opens the rail', () => {
    Object.assign(state, { availability: { cause: 'unreachable' }, reachable: false })
    render(<AgentikoToggle />)
    const button = screen.getByRole('button', { name: /Agentiko/ })
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.hasAttribute('disabled')).toBe(false)
    const described = document.getElementById(button.getAttribute('aria-describedby') ?? '')
    expect(described?.textContent).toBe('Not reachable')
    fireEvent.click(button)
    expect(toggle).toHaveBeenCalledTimes(1)
  })

  it('unreachable because the agent refused this user: the reason says so', () => {
    Object.assign(state, { availability: { cause: 'not-permitted' }, reachable: false })
    render(<AgentikoToggle />)
    const button = screen.getByRole('button', { name: /Agentiko/ })
    expect(document.getElementById(button.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Not permitted')
  })

  it('live states name no reason', () => {
    render(<AgentikoToggle />)
    expect(screen.getByRole('button', { name: /Agentiko/ }).hasAttribute('aria-describedby')).toBe(false)
  })
})
