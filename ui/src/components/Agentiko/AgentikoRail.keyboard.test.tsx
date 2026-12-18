// @vitest-environment jsdom
/**
 * The rail's header and edge from the keyboard: the resize handle is a splitter the arrow keys move
 * (with the drag's clamps and persistence), and New thread is disabled in an empty thread.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setViewportWidth } from '../../test/viewportWidth'

vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: {} } }) }))
vi.mock('./AgentikoTour', () => ({ default: () => null }))
vi.mock('./AgentikoProvider', () => ({ useAgentiko: vi.fn() }))

import { useAgentiko } from './AgentikoProvider'
import AgentikoRail from './AgentikoRail'
import { RESIZE_STEP } from './RailResizeHandle'
import type { ThreadSummary } from './sessionHistoryStore'
import { RAIL_WIDTH_STORAGE_KEY } from './storageKeys'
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
  render(<AgentikoRail />)
  return newThread
}

const rail = () => document.querySelector('aside') as HTMLElement
const handle = () => screen.getByRole('separator', { name: 'Resize the Agentiko panel' })

beforeEach(() => {
  localStorage.clear()
  // A desktop viewport (the docked rail): the dockable maximum (1440 - 200) is above the rail's own 720 cap.
  setViewportWidth(1440)
})

afterEach(() => {
  cleanup()
})

describe('resize handle', () => {
  it('is a focusable vertical splitter whose value is the rail width', () => {
    mount()
    const separator = handle()
    expect(separator.getAttribute('aria-hidden')).toBeNull()
    expect(separator.getAttribute('aria-orientation')).toBe('vertical')
    expect(separator.tabIndex).toBe(0)
    expect(separator.getAttribute('aria-valuenow')).toBe('384')
    expect(separator.getAttribute('aria-valuemin')).toBe('320')
    expect(separator.getAttribute('aria-valuemax')).toBe('720')
    expect(separator.getAttribute('aria-valuetext')).toBe('384 pixels wide')
  })

  it('ArrowLeft widens and ArrowRight narrows by a step, and each press is persisted', () => {
    mount()
    fireEvent.keyDown(handle(), { key: 'ArrowLeft' })
    expect(handle().getAttribute('aria-valuenow')).toBe(String(384 + RESIZE_STEP))
    expect(rail().style.width).toBe(`${384 + RESIZE_STEP}px`)
    expect(localStorage.getItem(RAIL_WIDTH_STORAGE_KEY)).toBe(String(384 + RESIZE_STEP))

    fireEvent.keyDown(handle(), { key: 'ArrowRight' })
    fireEvent.keyDown(handle(), { key: 'ArrowRight' })
    expect(handle().getAttribute('aria-valuenow')).toBe(String(384 - RESIZE_STEP))
    expect(localStorage.getItem(RAIL_WIDTH_STORAGE_KEY)).toBe(String(384 - RESIZE_STEP))
  })

  it('Home and End go to the narrowest and widest width, and the arrows stop there', () => {
    mount()
    fireEvent.keyDown(handle(), { key: 'End' })
    expect(handle().getAttribute('aria-valuenow')).toBe('720')
    fireEvent.keyDown(handle(), { key: 'ArrowLeft' })
    expect(handle().getAttribute('aria-valuenow')).toBe('720')

    fireEvent.keyDown(handle(), { key: 'Home' })
    expect(handle().getAttribute('aria-valuenow')).toBe('320')
    fireEvent.keyDown(handle(), { key: 'ArrowRight' })
    expect(handle().getAttribute('aria-valuenow')).toBe('320')
    expect(localStorage.getItem(RAIL_WIDTH_STORAGE_KEY)).toBe('320')
  })

  it('respects the viewport clamp the drag uses: the history split leaves less room on a narrow screen', () => {
    setViewportWidth(1024)
    mount()
    fireEvent.click(screen.getByTestId('agentiko-history-toggle'))
    // 1024 - 200 dockable, less the split's 256: 568 for the base width.
    expect(handle().getAttribute('aria-valuemax')).toBe('568')
    fireEvent.keyDown(handle(), { key: 'End' })
    expect(handle().getAttribute('aria-valuenow')).toBe('568')
  })

  it('leaves other keys and modified arrows alone', () => {
    mount()
    const plain = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'a' })
    handle().dispatchEvent(plain)
    fireEvent.keyDown(handle(), { ctrlKey: true, key: 'ArrowLeft' })
    expect(plain.defaultPrevented).toBe(false)
    expect(handle().getAttribute('aria-valuenow')).toBe('384')
    expect(localStorage.getItem(RAIL_WIDTH_STORAGE_KEY)).toBeNull()
  })

  it('the pointer drag still resizes and persists on release', () => {
    mount()
    vi.spyOn(rail(), 'getBoundingClientRect').mockReturnValue({ right: 1440 } as DOMRect)
    fireEvent.pointerDown(handle(), { clientX: 1056 })
    fireEvent.pointerMove(window, { clientX: 940 })
    expect(handle().getAttribute('aria-valuenow')).toBe('500')
    expect(localStorage.getItem(RAIL_WIDTH_STORAGE_KEY)).toBeNull()
    fireEvent.pointerUp(window)
    expect(localStorage.getItem(RAIL_WIDTH_STORAGE_KEY)).toBe('500')
  })
})

describe('new thread button', () => {
  const button = () => screen.getByRole('button', { name: 'New thread' })

  it('is disabled in an empty thread, keeping its focus and tooltip', () => {
    const newThread = mount()
    expect(button().getAttribute('aria-disabled')).toBe('true')
    expect(button().hasAttribute('disabled')).toBe(false)
    expect(button().title).toMatch(/^New thread \(/)
    fireEvent.click(button())
    expect(newThread).not.toHaveBeenCalled()
  })

  it('starts a new thread once the thread has a message', () => {
    const newThread = mount({ messages: [{ createdAt: 0, id: 'u1', role: 'user', text: 'Which pods are failing?' }] })
    expect(button().getAttribute('aria-disabled')).toBe('false')
    fireEvent.click(button())
    expect(newThread).toHaveBeenCalledTimes(1)
  })
})
