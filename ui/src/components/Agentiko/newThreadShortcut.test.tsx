// @vitest-environment jsdom
/**
 * ⇧⌘O / Ctrl+Shift+O starts a new thread while the rail is open, and leaves the cursor in the
 * chat composer so the next question can be typed without the mouse (frontend#973).
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: {} } }) }))
vi.mock('./AgentikoTour', () => ({ default: () => null }))
vi.mock('./AgentikoProvider', () => ({ useAgentiko: vi.fn() }))

import { useAgentiko } from './AgentikoProvider'
import AgentikoRail from './AgentikoRail'
import type { ThreadSummary } from './sessionHistoryStore'
import type { AgentikoMessage } from './types'

const mockedUseAgentiko = vi.mocked(useAgentiko)

const baseValue = {
  approvePending: vi.fn(),
  attachOasDocument: vi.fn(),
  checking: false,
  clearOasAttachment: vi.fn(),
  closeTour: vi.fn(),
  collect: vi.fn(() => ({ focus: 'Home', route: '/', widgets: [] })),
  denyPending: vi.fn(),
  enabled: true,
  licensed: true,
  messages: [] as AgentikoMessage[],
  newThread: vi.fn(),
  oasAttachment: null,
  open: true,
  pendingApproval: null,
  reachable: true,
  restored: false,
  retryClaims: vi.fn(),
  send: vi.fn(),
  sessionId: 's-current',
  sessions: vi.fn((): ThreadSummary[] => []),
  setOpen: vi.fn(),
  stop: vi.fn(),
  streaming: false,
  switchToThread: vi.fn(),
  toggle: vi.fn(),
  tour: null,
  tourOpen: false,
}

const mount = (overrides: Partial<typeof baseValue> = {}) => {
  const newThread = vi.fn()
  mockedUseAgentiko.mockReturnValue({ ...baseValue, newThread, ...overrides })
  render(
    <>
      <main><button type='button'>Page action</button></main>
      <AgentikoRail />
    </>,
  )
  return newThread
}

const chatInput = () => document.querySelector('aside textarea')

/** A thread with something in it: in an empty one there is nothing to start over from. */
const inThread = { messages: [{ createdAt: 0, id: 'u1', role: 'user', text: 'Which pods are failing?' }] as AgentikoMessage[] }
const newThreadButton = () => screen.getByRole('button', { name: 'New thread' })

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})

afterEach(() => {
  cleanup()
})

describe('new-thread shortcut', () => {
  it('⇧⌘O from the page starts a new thread and focuses the chat composer', async () => {
    const user = userEvent.setup()
    const newThread = mount(inThread)
    await user.click(screen.getByRole('button', { name: 'Page action' }))

    await user.keyboard('{Meta>}{Shift>}o{/Shift}{/Meta}')

    expect(newThread).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(chatInput())
  })

  it('Ctrl+Shift+O does the same, and stops the browser binding', () => {
    const newThread = mount(inThread)

    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ctrlKey: true, key: 'O', shiftKey: true })
    window.dispatchEvent(event)

    expect(newThread).toHaveBeenCalledTimes(1)
    expect(event.defaultPrevented).toBe(true)
  })

  it('does nothing in an empty thread, and still stops the browser binding', () => {
    const newThread = mount()

    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'O', metaKey: true, shiftKey: true })
    window.dispatchEvent(event)

    expect(newThread).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(true)
  })

  it('does nothing while the rail is collapsed', () => {
    const newThread = mount({ open: false })

    fireEvent.keyDown(window, { key: 'O', metaKey: true, shiftKey: true })

    expect(newThread).not.toHaveBeenCalled()
  })

  it('does nothing on the locked licence rail', () => {
    const newThread = mount({ licensed: false })

    fireEvent.keyDown(window, { key: 'O', metaKey: true, shiftKey: true })

    expect(newThread).not.toHaveBeenCalled()
  })

  it('ignores the chord without Shift, or with Alt', () => {
    const newThread = mount()

    fireEvent.keyDown(window, { key: 'o', metaKey: true })
    fireEvent.keyDown(window, { altKey: true, key: 'O', metaKey: true, shiftKey: true })

    expect(newThread).not.toHaveBeenCalled()
  })
})

describe('New thread button', () => {
  it('is disabled in an empty thread, keeping its focus and tooltip', () => {
    const newThread = mount()
    expect(newThreadButton().getAttribute('aria-disabled')).toBe('true')
    expect(newThreadButton().hasAttribute('disabled')).toBe(false)
    expect(newThreadButton().title).toMatch(/^New thread \(/)
    fireEvent.click(newThreadButton())
    expect(newThread).not.toHaveBeenCalled()
  })

  it('starts a new thread once the thread has a message', () => {
    const newThread = mount(inThread)
    expect(newThreadButton().getAttribute('aria-disabled')).toBe('false')
    fireEvent.click(newThreadButton())
    expect(newThread).toHaveBeenCalledTimes(1)
  })
})
