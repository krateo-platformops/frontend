// @vitest-environment jsdom
/**
 * The rail's panel, from the audit's final check: the width can be set from the keyboard (the grip is a focusable separator), the
 * greeting says what Agentiko can do (it can act, as the box says), the first starter says composition (the portal's word), and the
 * note about the layout is gone.
 */
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { setViewportWidth } from '../../test/viewportWidth'

import { RAIL_WIDTH_STORAGE_KEY } from './railWidth'
import type * as VoiceControl from './voice/VoiceControl'

vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: {} } }) }))
vi.mock('./AgentikoTour', () => ({ default: () => null }))
vi.mock('./AgentikoProvider', () => ({ useAgentiko: vi.fn() }))
// The microphone renders only where dictation is available (secure context, a transcription
// endpoint, a recorder); stood in here so the test can see WHERE the composer puts it.
vi.mock('./voice/VoiceControl', async (importOriginal) => ({
  ...await importOriginal<typeof VoiceControl>(),
  VoiceButton: () => <button aria-label='Start dictation' type='button' />,
}))

const { useAgentiko } = await import('./AgentikoProvider')
const { default: AgentikoRail } = await import('./AgentikoRail')

const setOpen = vi.fn()

const value = (open: boolean, licensed = true): ReturnType<typeof useAgentiko> => ({
  approvePending: vi.fn(),
  attachOasDocument: vi.fn(),
  checking: false,
  clearOasAttachment: vi.fn(),
  closeTour: vi.fn(),
  collect: vi.fn(() => ({ focus: 'Home', route: '/', widgets: [] })),
  denyPending: vi.fn(),
  enabled: true,
  licensed,
  messages: [],
  newThread: vi.fn(),
  oasAttachment: null,
  open,
  pendingApproval: null,
  reachable: true,
  restored: false,
  retryClaims: vi.fn(),
  send: vi.fn(),
  sessionId: 's-current',
  sessions: vi.fn(() => []),
  setOpen,
  stop: vi.fn(),
  streaming: false,
  switchToThread: vi.fn(),
  toggle: vi.fn(),
  tour: null,
  tourOpen: false,
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  localStorage.clear()
})

const at = (width: number, open = true) => {
  setViewportWidth(width)
  vi.mocked(useAgentiko).mockReturnValue(value(open))
}
const handle = () => screen.getByTestId('agentiko-resize-handle')

describe('the resize grip works from the keyboard', () => {
  it('is a focusable vertical separator that names itself and says its width', () => {
    at(1440)
    const { container } = render(<AgentikoRail />)
    const grip = handle()
    expect([grip.getAttribute('role'), grip.getAttribute('tabindex'), grip.getAttribute('aria-orientation'), grip.hasAttribute('aria-hidden')]).toEqual(['separator', '0', 'vertical', false])
    expect([grip.getAttribute('aria-valuenow'), grip.getAttribute('aria-valuemin'), grip.getAttribute('aria-valuemax')]).toEqual(['384', '320', '720'])
    expect(grip.getAttribute('aria-label')).toMatch(/arrow keys/)
    expect(container.querySelector('aside')!.style.width).toBe('384px')
  })

  it('Left widens, Right narrows, Shift takes the larger step, and the choice is kept like a drag\'s', () => {
    at(1440)
    const { container } = render(<AgentikoRail />)
    fireEvent.keyDown(handle(), { key: 'ArrowLeft' })
    expect(container.querySelector('aside')!.style.width).toBe('408px')
    fireEvent.keyDown(handle(), { key: 'ArrowLeft', shiftKey: true })
    expect(container.querySelector('aside')!.style.width).toBe('504px')
    fireEvent.keyDown(handle(), { key: 'ArrowRight' })
    expect(container.querySelector('aside')!.style.width).toBe('480px')
    expect(handle().getAttribute('aria-valuenow')).toBe('480')
    expect(localStorage.getItem(RAIL_WIDTH_STORAGE_KEY)).toBe('480')
  })

  it('stops at the ends of the range, Home and End go to them, and another key does nothing', () => {
    at(1440)
    const { container } = render(<AgentikoRail />)
    fireEvent.keyDown(handle(), { key: 'End' })
    expect(container.querySelector('aside')!.style.width).toBe('720px')
    fireEvent.keyDown(handle(), { key: 'ArrowLeft', shiftKey: true })
    expect(container.querySelector('aside')!.style.width).toBe('720px')
    fireEvent.keyDown(handle(), { key: 'Home' })
    expect(container.querySelector('aside')!.style.width).toBe('320px')
    fireEvent.keyDown(handle(), { key: 'ArrowRight' })
    expect(container.querySelector('aside')!.style.width).toBe('320px')
    const stored = localStorage.getItem(RAIL_WIDTH_STORAGE_KEY)
    fireEvent.keyDown(handle(), { key: 'a' })
    fireEvent.keyDown(handle(), { key: 'Tab' })
    expect([container.querySelector('aside')!.style.width, localStorage.getItem(RAIL_WIDTH_STORAGE_KEY)]).toEqual(['320px', stored])
  })

  it('CONTROL: on a phone there is no grip to reach', () => {
    at(390)
    render(<AgentikoRail />)
    expect(screen.queryByTestId('agentiko-resize-handle')).toBeNull()
  })
})

describe('the words of the empty rail', () => {
  it('the first starter says composition, never resource', () => {
    at(1440)
    render(<AgentikoRail />)
    expect(screen.getByRole('button', { name: 'How do I create my first composition?' })).toBeTruthy()
    expect(screen.queryByText(/first resource/)).toBeNull()
  })

  it('the greeting promises the same as the box: answers and actions; the layout note is gone', () => {
    at(1440)
    const { container } = render(<AgentikoRail />)
    expect(container.textContent).toMatch(/answer questions about your compositions.+do things in the portal when you ask/)
    expect(screen.getByPlaceholderText('Ask Agentiko to do something…')).toBeTruthy()
    expect(container.textContent).not.toMatch(/never bypasses the UI|Docked & collapsible/)
  })
})

const askButton = () => ({ kind: 'Button', status: { widgetData: { actions: { navigate: [{ id: 'ask', path: '/x?ask=Why%20is%20this%20list%20empty%3F', type: 'navigate' }] }, intent: 'agentiko' } } })
const Widget = () => {
  useQuery({ queryFn: () => Promise.resolve(askButton()), queryKey: ['widgets', '/widgets/ask'] })
  return null
}

describe('starters from the page\'s own Agentiko buttons', () => {
  it('offers the page\'s prompt first, keeps three in all, and sending it is the person\'s click', async () => {
    at(1440)
    render(<QueryClientProvider client={new QueryClient()}><Widget /><AgentikoRail /></QueryClientProvider>)
    const starter = await screen.findByRole('button', { name: 'Why is this list empty?' })
    const names = [...document.querySelectorAll('[class*="apSuggest"] button')].map((node) => node.textContent)
    expect(names).toEqual(['Why is this list empty?', 'Show me around', 'How do I create my first composition?'])
    fireEvent.click(starter)
    expect(vi.mocked(useAgentiko)().send).toHaveBeenCalledWith('Why is this list empty?')
  })
  it('CONTROL: a page with no such button keeps the generic three', () => {
    at(1440)
    render(<QueryClientProvider client={new QueryClient()}><AgentikoRail /></QueryClientProvider>)
    expect([...document.querySelectorAll('[class*="apSuggest"] button')].map((node) => node.textContent)).toEqual(['Show me around', 'How do I create my first composition?', 'What’s on this page?'])
  })
})
