// @vitest-environment jsdom
/**
 * Delete and rename in the conversation list. The list is the copy kept in this browser: a delete asks once and says so, a name can
 * not be empty, and deleting the conversation that is open leaves the rail on a fresh empty thread.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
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

const msg = (text: string): AgentikoMessage => ({ createdAt: 1, id: `u-${text}`, role: 'user', text })
const seed = () => {
  archiveThread({ contextId: undefined, messages: [msg('one')], sessionId: 's-1', title: 'First question', updatedAt: 20 })
  archiveThread({ contextId: undefined, messages: [msg('two')], sessionId: 's-open', title: 'The open one', updatedAt: 10 })
}
const openList = () => {
  setViewportWidth(1440)
  vi.mocked(useAgentiko).mockReturnValue(value(true))
  render(<AgentikoRail />)
  fireEvent.click(screen.getByTestId('agentiko-history-toggle'))
}
const titles = () => [...document.querySelectorAll('[data-testid="agentiko-history-panel"] [class*="apHistoryTitle"]')].map((node) => node.textContent)

describe('rename', () => {
  it('Enter saves the new name in the list and in the store; the row stays', () => {
    seed()
    openList()
    fireEvent.click(screen.getByRole('button', { name: 'Rename “First question”' }))
    const input = screen.getByTestId<HTMLInputElement>('agentiko-history-rename')
    fireEvent.change(input, { target: { value: 'Scaling plan' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(titles()).toEqual(['Scaling plan', 'The open one'])
    expect(summarize(loadArchive()).map((row) => row.title)).toEqual(['Scaling plan', 'The open one'])
  })
  it('an empty name can not be saved: Save is off, Enter does nothing, the edit stays open', () => {
    seed()
    openList()
    fireEvent.click(screen.getByRole('button', { name: 'Rename “First question”' }))
    const input = screen.getByTestId<HTMLInputElement>('agentiko-history-rename')
    fireEvent.change(input, { target: { value: '   ' } })
    expect(screen.getByRole('button', { name: 'Save' }).hasAttribute('disabled')).toBe(true)
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(screen.queryByTestId('agentiko-history-rename')).not.toBeNull()
    expect(summarize(loadArchive()).map((row) => row.title)).toEqual(['First question', 'The open one'])
  })
  it('Escape leaves the name as it was', () => {
    seed()
    openList()
    fireEvent.click(screen.getByRole('button', { name: 'Rename “First question”' }))
    fireEvent.change(screen.getByTestId('agentiko-history-rename'), { target: { value: 'Other' } })
    fireEvent.keyDown(screen.getByTestId('agentiko-history-rename'), { key: 'Escape' })
    expect(titles()).toEqual(['First question', 'The open one'])
    expect(setOpen, 'Escape in the name field cancels the rename, it does not fold the rail').not.toHaveBeenCalled()
  })
  it('CONTROL: Escape anywhere else in the rail still folds it', () => {
    seed()
    openList()
    fireEvent.keyDown(screen.getByPlaceholderText('Ask Agentiko to do something…'), { key: 'Escape' })
    expect(setOpen).toHaveBeenCalledWith(false)
  })
  it('Cancel leaves the name as it was', () => {
    seed()
    openList()
    fireEvent.click(screen.getByRole('button', { name: 'Rename “First question”' }))
    fireEvent.change(screen.getByTestId('agentiko-history-rename'), { target: { value: 'Other' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(titles()).toEqual(['First question', 'The open one'])
  })
})

describe('delete', () => {
  it('asks once, says what happens, and Keep changes nothing', () => {
    seed()
    openList()
    fireEvent.click(screen.getByRole('button', { name: 'Delete “First question”' }))
    expect(within(screen.getByTestId('agentiko-history-panel')).getByRole('status').textContent).toBe('Removed from this browser. The record on the server stays.')
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect(titles()).toEqual(['First question', 'The open one'])
    expect(loadArchive()).toHaveLength(2)
  })
  it('a conversation that is not open goes from the list and the store; the open one is not touched', () => {
    seed()
    openList()
    fireEvent.click(screen.getByRole('button', { name: 'Delete “First question”' }))
    fireEvent.click(screen.getByTestId('agentiko-history-delete-confirm'))
    expect(titles()).toEqual(['The open one'])
    expect(loadArchive().map((entry) => entry.sessionId)).toEqual(['s-open'])
    expect(newThread).not.toHaveBeenCalled()
  })
  it('the open conversation is left first (a new thread: its stream stops), then its copy goes', () => {
    seed()
    openList()
    newThread.mockImplementation(() => { /* the provider archives the open thread again */ archiveThread({ contextId: undefined, messages: [msg('two')], sessionId: 's-open', title: 'The open one', updatedAt: 11 }) })
    fireEvent.click(screen.getByRole('button', { name: 'Delete “The open one”' }))
    fireEvent.click(screen.getByTestId('agentiko-history-delete-confirm'))
    expect(newThread).toHaveBeenCalledTimes(1)
    expect(loadArchive().map((entry) => entry.sessionId)).toEqual(['s-1'])
    expect(titles()).toEqual(['First question'])
  })
  it('CONTROL: opening a conversation still works from its row', () => {
    seed()
    openList()
    fireEvent.click(within(screen.getByTestId('agentiko-history-panel')).getByText('First question'))
    expect(switchToThread).toHaveBeenCalledWith('s-1')
  })
})
