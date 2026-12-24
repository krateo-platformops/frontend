// @vitest-environment jsdom
/**
 * The install's chat notice (`config.agentikoNotice`): one plain text above the message box, in the composer block that holds the
 * credit notice, so it is read before the first message and is not part of the transcript that scrolls. Off when unset. When the
 * credit notice is shown too, the credit comes first. The text is drawn as text.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

// The config the rail sees, set per render.
const { holder } = vi.hoisted(() => {
  const current: { current: Record<string, unknown> } = { current: {} }
  return { holder: current }
})

vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: {}, ...holder.current } }) }))
vi.mock('./AgentikoTour', () => ({ default: () => null }))
vi.mock('./AgentikoProvider', () => ({ useAgentiko: vi.fn() }))
vi.mock('./useLlmCredit', () => ({ useLlmCredit: vi.fn() }))

import { setLocale } from '../../i18n/locale'

import { useAgentiko } from './AgentikoProvider'
import AgentikoRail from './AgentikoRail'
import type { ThreadSummary } from './sessionHistoryStore'
import type { AgentikoMessage } from './types'
import { useLlmCredit } from './useLlmCredit'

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

const NOTICE = { en: 'This assistant is a trial.', it: 'Questo assistente è in prova.' }

const renderRail = (config: Record<string, unknown>, overrides: Partial<typeof baseValue> = {}, trial = false) => {
  holder.current = config
  vi.mocked(useAgentiko).mockReturnValue({ ...baseValue, ...overrides })
  vi.mocked(useLlmCredit).mockReturnValue(trial
    ? { credit: { allowanceUsd: '7.50', kind: 'trial_exhausted' }, phase: 'trial', refresh: vi.fn() }
    : { credit: { kind: 'active' }, phase: 'none', refresh: vi.fn() })
  const view = render(<AgentikoRail />)
  return { ...view, html: view.container.innerHTML.replace(/_r_[\da-z]+_/g, '_r_ID_') }
}

const message = (id: string, role: 'assistant' | 'user', text: string): AgentikoMessage => ({ createdAt: 0, id, role, text })

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})

afterEach(async () => {
  cleanup()
  vi.clearAllMocks()
  await setLocale('en')
})

describe('the chat notice is off unless the install sets it', () => {
  it.each([
    ['absent', {}],
    ['an empty block', { agentikoNotice: {} }],
    ['empty texts', { agentikoNotice: { en: '', it: '' } }],
    ['blank texts', { agentikoNotice: { en: '  ', it: '\n' } }],
  ])('%s: the rail is byte for byte what it was', (_label, config) => {
    const absent = renderRail({}).html
    cleanup()
    const view = renderRail(config)
    expect(view.queryByTestId('agentiko-chat-notice')).toBeNull()
    expect(view.html).toBe(absent)
  })
})

describe('the chat notice, set', () => {
  it('is drawn above the message box, before any message has been sent', () => {
    const { getByTestId } = renderRail({ agentikoNotice: NOTICE })
    const notice = getByTestId('agentiko-chat-notice')
    expect(notice.textContent).toBe('iThis assistant is a trial.')
    expect(notice.getAttribute('role')).toBe('note')
    const box = document.querySelector('textarea') as HTMLElement
    // The notice precedes the text box in the document, inside the same composer block.
    expect(notice.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(notice.closest('[class*="apComposer"]')).toBe(box.closest('[class*="apComposer"]'))
  })

  it('stays in the composer, not in the transcript, in a long conversation', () => {
    const messages = Array.from({ length: 40 }, (_unused, index) => message(`m${index}`, index % 2 ? 'assistant' : 'user', `Message ${index}`))
    const { getByTestId } = renderRail({ agentikoNotice: NOTICE }, { messages })
    const notice = getByTestId('agentiko-chat-notice')
    expect(notice.closest('[class*="apComposer"]')).not.toBeNull()
    expect(notice.closest('[class*="apBody"]')).toBeNull()
    expect(document.querySelectorAll('[data-testid="agentiko-chat-notice"]')).toHaveLength(1)
  })

  it('is in the person’s language', async () => {
    await setLocale('it')
    expect(renderRail({ agentikoNotice: NOTICE }).getByTestId('agentiko-chat-notice').textContent).toBe('iQuesto assistente è in prova.')
  })

  it('falls back to English when the person’s language has no text', async () => {
    await setLocale('it')
    expect(renderRail({ agentikoNotice: { en: NOTICE.en } }).getByTestId('agentiko-chat-notice').textContent).toBe('iThis assistant is a trial.')
  })

  it('draws the text as text: markup in it is shown, not interpreted', () => {
    const { getByTestId } = renderRail({ agentikoNotice: { en: 'Use <b>care</b> & <img src=x onerror=alert(1)>' } })
    const notice = getByTestId('agentiko-chat-notice')
    expect(notice.textContent).toBe('iUse <b>care</b> & <img src=x onerror=alert(1)>')
    expect(notice.querySelector('b, img')).toBeNull()
  })

  it('does not change the rest of the composer', () => {
    const without = renderRail({}).getByLabelText('Send').outerHTML
    cleanup()
    expect(renderRail({ agentikoNotice: NOTICE }).getByLabelText('Send').outerHTML).toBe(without)
  })
})

describe('the chat notice and the credit notice together', () => {
  it('shows the credit notice first, the chat notice under it, both above the message box', () => {
    const { getByTestId } = renderRail({ agentikoNotice: NOTICE }, {}, true)
    const credit = getByTestId('agentiko-credit-notice')
    const chat = getByTestId('agentiko-chat-notice')
    const box = document.querySelector('textarea') as HTMLElement
    expect(credit.compareDocumentPosition(chat) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(chat.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // One wrapper holds the two, which is what limits them to a quarter of the rail's height (visual/agentikoNotice.spec.ts).
    expect(credit.parentElement).toBe(chat.parentElement)
    expect(credit.parentElement?.className).toMatch(/apNotices/)
  })

  it('leaves the credit notice exactly as it was when the chat notice is off', () => {
    const before = renderRail({}, {}, true).getByTestId('agentiko-credit-notice').outerHTML
    cleanup()
    const view = renderRail({ agentikoNotice: { en: '' } }, {}, true)
    expect(view.getByTestId('agentiko-credit-notice').outerHTML).toBe(before)
    expect(view.getByTestId('agentiko-credit-notice').parentElement?.className).not.toMatch(/apNotices/)
  })
})
