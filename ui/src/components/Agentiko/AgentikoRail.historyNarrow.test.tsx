// @vitest-environment jsdom
/**
 * The conversation list in a panel with no room for it beside the conversation (judged by the panel's own width): the open list takes the
 * whole panel, choosing a conversation or New closes it and shows the conversation, Escape goes back to the conversation, and the row's
 * Rename and Delete are always there, 32 px or more. Where there is room the list still docks beside the conversation.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { setViewportWidth } from '../../test/viewportWidth'

import { archiveThread, loadArchive, summarize } from './sessionHistoryStore'
import type { AgentikoMessage } from './types'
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

const newThread = vi.fn()
const switchToThread = vi.fn()
const value = (open: boolean, licensed = true, messages: AgentikoMessage[] = []): ReturnType<typeof useAgentiko> => ({
  approvePending: vi.fn(),
  attachOasDocument: vi.fn(),
  checking: false,
  clearOasAttachment: vi.fn(),
  closeTour: vi.fn(),
  collect: vi.fn(() => ({ focus: 'Home', route: '/', widgets: [] })),
  denyPending: vi.fn(),
  enabled: true,
  licensed,
  messages,
  newThread,
  oasAttachment: null,
  open,
  pendingApproval: null,
  reachable: true,
  restored: false,
  retryClaims: vi.fn(),
  send: vi.fn(),
  sessionId: 's-open',
  sessions: () => summarize(loadArchive()),
  setOpen,
  stop: vi.fn(),
  streaming: false,
  switchToThread,
  toggle: vi.fn(),
  tour: null,
  tourOpen: false,
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  localStorage.clear()
})

const seed = () => {
  archiveThread({ contextId: undefined, messages: [{ createdAt: 1, id: 'u1', role: 'user', text: 'one' }], sessionId: 's-1', title: 'First question', updatedAt: 20 })
}
const openAt = (width: number, messages: AgentikoMessage[] = []) => {
  setViewportWidth(width)
  vi.mocked(useAgentiko).mockReturnValue(value(true, true, messages))
  seed()
  const view = render(<AgentikoRail />)
  fireEvent.click(screen.getByTestId('agentiko-history-toggle'))
  return view
}
const chat = () => document.querySelector('[class*="apChatCol"]') as HTMLElement
const panel = () => screen.getByTestId('agentiko-history-panel')
const rail = () => document.querySelector('aside') as HTMLElement

describe('a panel with no room for the list beside the conversation', () => {
  it('shows the list or the conversation, never both: the list has the panel, the conversation is out of sight and out of reach', () => {
    openAt(390)
    expect(chat().hasAttribute('inert')).toBe(true)
    expect(chat().className).toContain('apChatColHidden')
    expect(panel().className).toContain('apHistoryColStacked')
    expect(rail().style.width).toBe('100%')
  })
  it('opening the list moves focus into it', () => {
    openAt(390)
    expect(panel().contains(document.activeElement)).toBe(true)
  })
  it('choosing a conversation closes the list, shows the conversation and puts focus in the composer', () => {
    openAt(390)
    fireEvent.click(screen.getByText('First question'))
    expect(switchToThread).toHaveBeenCalledWith('s-1')
    expect(screen.getByTestId('agentiko-history-toggle').getAttribute('aria-pressed')).toBe('false')
    expect(chat().hasAttribute('inert')).toBe(false)
    expect(document.activeElement?.tagName).toBe('TEXTAREA')
  })
  it('New closes the list and shows the conversation', () => {
    // New is disabled in an empty thread, so the open one has a message.
    openAt(390, [{ createdAt: 2, id: 'u2', role: 'user', text: 'open' }])
    fireEvent.click(screen.getByRole('button', { name: /^New/ }))
    expect(newThread).toHaveBeenCalled()
    expect(screen.getByTestId('agentiko-history-toggle').getAttribute('aria-pressed')).toBe('false')
    expect(chat().hasAttribute('inert')).toBe(false)
  })
  it('Escape goes back to the conversation first, and only the next Escape folds the panel', () => {
    openAt(390)
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' })
    expect(screen.getByTestId('agentiko-history-toggle').getAttribute('aria-pressed')).toBe('false')
    expect(chat().hasAttribute('inert')).toBe(false)
    expect(document.activeElement?.tagName).toBe('TEXTAREA')
    expect(setOpen).not.toHaveBeenCalled()
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' })
    expect(setOpen).toHaveBeenCalledWith(false)
  })
  it('a delete from the list still asks first', () => {
    openAt(390)
    fireEvent.click(screen.getByRole('button', { name: 'Delete “First question”' }))
    expect(loadArchive()).toHaveLength(1)
    expect(screen.getByTestId('agentiko-history-delete-confirm')).toBeTruthy()
  })
  it('CONTROL: with room (1440), the list docks beside the conversation, which stays usable, and the panel widens for it', () => {
    openAt(1440)
    expect(chat().hasAttribute('inert')).toBe(false)
    expect(panel().className).not.toContain('apHistoryColStacked')
    expect(rail().style.width).toBe('640px')
  })
  it('CONTROL: beside the conversation, Escape still folds the panel', () => {
    openAt(1440)
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    expect(setOpen).toHaveBeenCalledWith(false)
  })
})

describe('Rename and Delete on a row', () => {
  const css = readFileSync(join(process.cwd(), 'src/components/Agentiko/AgentikoRail.module.css'), 'utf8')
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const rule = (selector: string) => plain.split('}').find((block) => block.trimStart().startsWith(selector)) ?? ''
  it('are visible without a pointer: on touch, with keyboard focus on the row, and always in the stacked list', () => {
    expect(css).toMatch(/@media \(hover: none\) \{\s*\.apHistoryActions \{\s*opacity: 1;/)
    expect(css).toMatch(/\.apHistoryRow:focus-within \.apHistoryActions/)
    expect(rule('.apHistoryColStacked .apHistoryActions')).toMatch(/opacity: 1/)
  })
  it('are at least 32 px square', () => {
    const block = rule('.apHistoryActions :global(.ant-btn)')
    expect(block).toMatch(/min-height: 32px/)
    expect(block).toMatch(/min-width: 32px/)
  })
})

describe('the panel\'s header and rows', () => {
  const dividers = () => document.querySelectorAll('[class*="apDivider"]').length
  it('on a phone the two dividers around the missing width button are one, not two side by side', () => {
    setViewportWidth(390)
    vi.mocked(useAgentiko).mockReturnValue(value(true))
    const phone = render(<AgentikoRail />)
    const onPhone = dividers()
    phone.unmount()
    setViewportWidth(1440)
    render(<AgentikoRail />)
    expect([onPhone, dividers()]).toEqual([1, 2])
  })
  it('a row says messages in full, with the plural', () => {
    archiveThread({ contextId: undefined, messages: [{ createdAt: 1, id: 'u1', role: 'user', text: 'one' }], sessionId: 's-1', title: 'One message', updatedAt: 20 })
    openAt(1440)
    expect(screen.getByText(/ · 1 message$/)).toBeTruthy()
  })
})
