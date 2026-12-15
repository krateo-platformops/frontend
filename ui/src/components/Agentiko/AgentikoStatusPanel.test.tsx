// @vitest-environment jsdom
/** The status panel: which of the three causes it is, what to do, and what stays free; announced in a live region. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import AgentikoStatusPanel, { type StatusPanelState } from './AgentikoStatusPanel'

afterEach(cleanup)

const at = new Date(2026, 11, 14, 14, 32)
const state = (over: Partial<StatusPanelState>): StatusPanelState => ({ cause: 'unreachable', checkedAt: at, recheck: vi.fn(), rechecking: false, status: 503, ...over })

describe('AgentikoStatusPanel', () => {
  it('connecting: says it is connecting and has nothing to press', () => {
    render(<AgentikoStatusPanel state={state({ cause: 'connecting', checkedAt: undefined, status: undefined })} />)
    const panel = screen.getByTestId('agentiko-unavailable')
    expect(panel.textContent).toContain('Connecting to Agentiko…')
    expect(panel.textContent).toContain('up to 10')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('not reachable: names the status in brackets in plain words, offers Check again, and says nothing is wrong with the account', () => {
    const recheck = vi.fn()
    render(<AgentikoStatusPanel state={state({ recheck })} />)
    const panel = screen.getByTestId('agentiko-unavailable')
    expect(panel.textContent).toContain('Agentiko is not reachable right now')
    expect(panel.textContent).toContain('(HTTP 503)')
    expect(panel.textContent).toContain('Nothing is wrong with your account')
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }))
    expect(recheck).toHaveBeenCalledOnce()
    expect(panel.textContent).toMatch(/Last checked \d{1,2}[:.]32/)
  })

  it('not reachable with no status leaves the brackets out', () => {
    render(<AgentikoStatusPanel state={state({ status: undefined })} />)
    expect(screen.getByTestId('agentiko-unavailable').textContent).not.toContain('HTTP')
  })

  it('not permitted: names the refusal and copies a note for the administrator', () => {
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    document.execCommand = vi.fn(() => true)
    render(<AgentikoStatusPanel state={state({ cause: 'not-permitted', status: 403 })} />)
    expect(screen.getByTestId('agentiko-unavailable').textContent).toContain('Agentiko is not permitted for your user')
    expect(screen.getByTestId('agentiko-unavailable').textContent).toContain('(HTTP 403)')
    fireEvent.click(screen.getByRole('button', { name: 'Copy a note for your administrator' }))
    expect(screen.getByRole('button', { name: 'Note copied' })).toBeTruthy()
  })

  it('checking again: the button is busy and cannot be pressed twice', () => {
    render(<AgentikoStatusPanel state={state({ rechecking: true })} />)
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Checking…' })
    expect(button.disabled).toBe(true)
    expect(button.getAttribute('aria-busy')).toBe('true')
  })

  it('always says what stays free', () => {
    render(<AgentikoStatusPanel state={state({})} />)
    expect(screen.getByTestId('agentiko-status-free').textContent).toContain('Everything else in the portal works.')
  })

  it('sits in a polite live region, so a change of cause is announced', () => {
    const { container, rerender } = render(<AgentikoStatusPanel state={state({ cause: 'connecting', checkedAt: undefined, status: undefined })} />)
    const region = container.querySelector('[role="status"]')!
    expect(region.getAttribute('aria-live')).toBe('polite')
    rerender(<AgentikoStatusPanel state={state({})} />)
    expect(region.textContent).toContain('not reachable right now')
  })

  it('says once that Agentiko is back after a failure, and nothing when it was never down', () => {
    const { container, rerender } = render(<AgentikoStatusPanel state={state({ cause: 'connecting', checkedAt: undefined, status: undefined })} />)
    rerender(<AgentikoStatusPanel state={state({ cause: null })} />)
    expect(container.textContent).toBe('')
    rerender(<AgentikoStatusPanel state={state({})} />)
    act(() => undefined)
    rerender(<AgentikoStatusPanel state={state({ cause: null })} />)
    expect(container.textContent).toContain('Agentiko is available again.')
  })

  it('a context with no probe and a usable agent draws nothing', () => {
    const { container } = render(<AgentikoStatusPanel state={null} />)
    expect(container.textContent).toBe('')
  })
})
