// @vitest-environment jsdom
/**
 * Agentiko rail — session-history UI (item P, split-view iteration):
 *   - the history toggle (provider-owned `historyOpen`/`toggleHistory`) shows a persistent
 *     column listing PAST (archived) threads (title + relative time), docked beside the
 *     transcript rather than a popover — it stays open across a thread switch;
 *   - an empty history shows the honest "no past conversations yet" note;
 *   - picking a row calls switchToThread(sessionId);
 *   - the restored-thread state renders the "viewing a past conversation" hint.
 * The rail reads everything through useAgentiko — stubbed here so the test drives the UI, not A2A.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

// The DelegationRow reads config; the rail never renders it in these transcripts, but the hook must
// not throw. AgentikoTour (imported by the module) is stubbed to keep the mount focused.
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: {} } }) }))
vi.mock('./AgentikoTour', () => ({ default: () => null }))

import { useAgentiko } from './AgentikoProvider'
import AgentikoRail from './AgentikoRail'
import { settleRestoredMessages } from './conversationStore'
import type { ThreadSummary } from './sessionHistoryStore'
import type { AgentikoMessage } from './types'

vi.mock('./AgentikoProvider', () => ({ useAgentiko: vi.fn() }))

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
  // Added by the claim check: the rail's Retry on an unbacked-claim notice. Present here because
  // three cases spread `baseValue` into `mockReturnValue` WITHOUT the cast `setValue` applies, so
  // the context type is actually checked there — which is how the merge surfaced it.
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

// NO CAST. `baseValue` is now a complete AgentikoContextValue, so this helper is type-checked —
// which is the point: the cast that used to sit here is why a context field added elsewhere could
// go missing from the mock without anything saying so. It only surfaced in the three cases that
// spread `baseValue` directly. Keep this assignable rather than restoring the cast.
const setValue = (overrides: Partial<typeof baseValue>) => {
  mockedUseAgentiko.mockReturnValue({ ...baseValue, ...overrides })
}

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const SESSIONS: ThreadSummary[] = [
  { messageCount: 4, sessionId: 's-1', title: 'How do I scale my app?', updatedAt: Date.now() - 5 * 60_000 },
  { messageCount: 2, sessionId: 's-2', title: 'What is a composition?', updatedAt: Date.now() - 3 * 3_600_000 },
]

describe('history column (split view)', () => {
  // The column is now ALWAYS mounted (open drives a width-only CSS transition, in sync with
  // the rail's own width animation — see the AgentikoRail.tsx comment on HistoryColumn), so
  // "closed" is asserted via aria-hidden rather than DOM absence.
  it('opens the column and lists past threads (title + relative time)', () => {
    setValue({ sessions: vi.fn(() => SESSIONS) })
    const { getByTestId, getByText } = render(<AgentikoRail />)
    // Closed by default.
    expect(getByTestId('agentiko-history-panel').getAttribute('aria-hidden')).toBe('true')
    fireEvent.click(getByTestId('agentiko-history-toggle'))
    expect(getByTestId('agentiko-history-panel').getAttribute('aria-hidden')).toBe('false')
    expect(getByText('How do I scale my app?')).toBeTruthy()
    expect(getByText('What is a composition?')).toBeTruthy()
    // Relative time + message count metadata is shown.
    expect(getByText(/5 minutes ago · 4 msgs/)).toBeTruthy()
  })

  it('shows the honest empty note when there is no history', () => {
    setValue({ sessions: vi.fn(() => []) })
    const { getByTestId, getByText } = render(<AgentikoRail />)
    fireEvent.click(getByTestId('agentiko-history-toggle'))
    expect(getByText(/No past conversations yet/)).toBeTruthy()
  })

  it('switches to the selected thread on click and stays open (split view browses, not a menu)', () => {
    const switchToThread = vi.fn()
    setValue({ sessions: vi.fn(() => SESSIONS), switchToThread })
    const { getByTestId, getByText } = render(<AgentikoRail />)
    fireEvent.click(getByTestId('agentiko-history-toggle'))
    fireEvent.click(getByText('What is a composition?'))
    expect(switchToThread).toHaveBeenCalledWith('s-2')
    // Unlike the old popover, selecting a thread does not close the column.
    expect(getByTestId('agentiko-history-panel').getAttribute('aria-hidden')).toBe('false')
  })

  it('collapses the column when the toggle is clicked again', () => {
    setValue({ sessions: vi.fn(() => SESSIONS) })
    const { getByTestId } = render(<AgentikoRail />)
    fireEvent.click(getByTestId('agentiko-history-toggle'))
    expect(getByTestId('agentiko-history-panel').getAttribute('aria-hidden')).toBe('false')
    fireEvent.click(getByTestId('agentiko-history-toggle'))
    expect(getByTestId('agentiko-history-panel').getAttribute('aria-hidden')).toBe('true')
  })
})

describe('restored-thread hint', () => {
  it('shows the "viewing a past conversation" hint when restored', () => {
    setValue({ messages: [{ createdAt: 1, id: 'u1', role: 'user' as const, text: 'old question' }], restored: true })
    const { getByTestId } = render(<AgentikoRail />)
    expect(getByTestId('agentiko-restored-hint').textContent).toMatch(/Viewing a past conversation/)
  })

  it('hides the hint on a live thread', () => {
    setValue({ restored: false })
    const { queryByTestId } = render(<AgentikoRail />)
    expect(queryByTestId('agentiko-restored-hint')).toBeNull()
  })
})

describe('switching loads the selected transcript into the rail', () => {
  it('renders the restored transcript that the provider swaps in', () => {
    // First render: on thread B. The history panel offers thread A.
    setValue({ messages: [{ createdAt: 1, id: 'b1', role: 'user' as const, text: 'thread B question' }], sessions: vi.fn(() => SESSIONS) })
    const { getByText, queryByText, rerender } = render(<AgentikoRail />)
    expect(getByText('thread B question')).toBeTruthy()

    // The provider (mocked) swaps in thread A's transcript + marks it restored — the rail reflects it.
    setValue({ messages: [{ createdAt: 1, id: 'a1', role: 'user' as const, text: 'thread A question' }], restored: true, sessionId: 's-1' })
    rerender(<AgentikoRail />)
    expect(getByText('thread A question')).toBeTruthy()
    expect(queryByText('thread B question')).toBeNull()
  })
})

describe('action chip outcome', () => {
  const CHECK_PATH = 'M20 6L9 17l-5-5'
  const bot = (actions: NonNullable<AgentikoMessage['actions']>): AgentikoMessage[] => [
    { actions, createdAt: 1, id: 'b1', role: 'assistant', text: 'done' },
  ]
  const chipFor = (container: HTMLElement, label: string) => {
    const chip = [...container.querySelectorAll<HTMLElement>('[data-outcome]')].find((el) => el.textContent?.includes(label))
    if (!chip) { throw new Error(`no chip for ${label}`) }
    return chip
  }

  it('draws a refused chip with the refusal icon, never the applied check', () => {
    const label = 'previewRestDef — this portal did not run it (Fix these before previewing — nothing was sent to the cluster.)'
    setValue({ messages: bot([{ label, readOnly: true, refused: true, verb: 'previewRestDef' }]) })
    const { container } = render(<AgentikoRail />)
    const chip = chipFor(container, label)
    expect(chip.getAttribute('data-outcome')).toBe('refused')
    expect(chip.querySelector(`path[d="${CHECK_PATH}"]`)).toBeNull()
    expect(chip.querySelector('circle')).not.toBeNull()
  })

  it('still reads a refusal restored from a conversation saved before the field', () => {
    const label = 'controllerMapVerb — this portal did not run it (a conflict is still unsettled)'
    setValue({ messages: settleRestoredMessages(bot([{ label, readOnly: true, verb: 'controllerMapVerb' }])) })
    const { container } = render(<AgentikoRail />)
    const chip = chipFor(container, label)
    expect(chip.getAttribute('data-outcome')).toBe('refused')
    expect(chip.querySelector(`path[d="${CHECK_PATH}"]`)).toBeNull()
  })

  it('leaves an applied chip with its check', () => {
    const label = 'Mapped findby on Pet'
    setValue({ messages: bot([{ label, readOnly: true, verb: 'controllerMapVerb' }]) })
    const { container } = render(<AgentikoRail />)
    const chip = chipFor(container, label)
    expect(chip.getAttribute('data-outcome')).toBe('applied')
    expect(chip.querySelector(`path[d="${CHECK_PATH}"]`)).not.toBeNull()
    expect(chip.querySelector('circle')).toBeNull()
  })

  it('keeps the read-only badge on one line beside a long label', () => {
    const label = 'Preview rendered: PieChart dry-pb-v2-20261004-2-pie: 4 slices · Table dry-pb-v2-20261004-2-table: 149 rows'
    setValue({ messages: bot([{ label, readOnly: true, verb: 'previewPage' }]) })
    const { container } = render(<AgentikoRail />)
    const chip = chipFor(container, label)
    const badge = [...chip.querySelectorAll('span')].find((el) => el.textContent === 'read-only')
    const text = [...chip.querySelectorAll('span')].find((el) => el.textContent === label)
    expect(badge?.className).toMatch(/apActRo/)
    expect(text?.className).toMatch(/apActLabel/)
    // jsdom applies no CSS-module rules, so assert the rules themselves: the badge neither shrinks
    // nor wraps, and the label is the flex child allowed to shrink below its content width.
    const css = readFileSync(resolve(__dirname, 'AgentikoRail.module.css'), 'utf8')
    const rule = (name: string) => css.match(new RegExp(`\\.${name} \\{([^}]*)\\}`))?.[1] ?? ''
    expect(rule('apActRo')).toMatch(/flex: none;/)
    expect(rule('apActRo')).toMatch(/white-space: nowrap;/)
    expect(rule('apActLabel')).toMatch(/min-width: 0;/)
  })
})

/**
 * The rail's half of the availability contract (the colleague's cmp.krateo.dev report).
 *
 * The provider defines `enabled` = an endpoint is configured (VISIBILITY) and `reachable` = the
 * agent is actually usable (CLICKABILITY). AgentikoToggle implemented its half; the rail never
 * consumed `reachable` at all, so every control inside it stayed live while the agent was not
 * deployed, not reachable, or not permitted — each click firing a turn that could only fail.
 *
 * Both arms are asserted. A test that only checks the disabled case passes just as well against a
 * rail that disables everything always.
 */
describe('AgentikoRail — unusable agent', () => {
  afterEach(cleanup)

  it('disables every control and SAYS WHY when the agent is not reachable', () => {
    mockedUseAgentiko.mockReturnValue({ ...baseValue, availability: { cause: 'not-permitted', checkedAt: new Date(), recheck: vi.fn(), rechecking: false, status: 403 }, reachable: false })
    const { getByLabelText, getByTestId, getByText } = render(<AgentikoRail />)

    // the starter prompts a zero-knowledge user reaches for first
    expect((getByText('Show me around') as HTMLButtonElement).disabled).toBe(true)
    expect((getByText("What's on this page?") as HTMLButtonElement).disabled).toBe(true)
    // and Send
    expect((getByLabelText('Send') as HTMLButtonElement).disabled).toBe(true)
    // a disabled button swallows pointer events, so the toggle's tooltip cannot reach anyone in
    // here: the reason has to be on the page as text.
    expect(getByTestId('agentiko-unavailable').textContent).toContain('not permitted for your user')
  })

  it('leaves them usable when the agent IS reachable (the control arm)', () => {
    mockedUseAgentiko.mockReturnValue({ ...baseValue, reachable: true })
    const { getByText, queryByTestId } = render(<AgentikoRail />)

    expect((getByText('Show me around') as HTMLButtonElement).disabled).toBe(false)
    expect(queryByTestId('agentiko-unavailable')).toBeNull()
  })

  it('says it is connecting, not that the agent is unavailable, while the first check is out', () => {
    mockedUseAgentiko.mockReturnValue({ ...baseValue, checking: true, reachable: false })
    const { getByTestId, getByText } = render(<AgentikoRail />)

    expect(getByTestId('agentiko-unavailable').textContent).toContain('Connecting to Agentiko…')
    expect((getByText('Show me around') as HTMLButtonElement).disabled).toBe(true)
  })

  it('names the failure once the check has answered', () => {
    mockedUseAgentiko.mockReturnValue({ ...baseValue, checking: false, reachable: false })
    const { getByTestId } = render(<AgentikoRail />)

    expect(getByTestId('agentiko-unavailable').textContent).toContain('Agentiko is not reachable right now')
  })

  it('sends nothing when a starter prompt is clicked while unreachable', () => {
    const send = vi.fn()
    mockedUseAgentiko.mockReturnValue({ ...baseValue, reachable: false, send })
    const { getByText } = render(<AgentikoRail />)

    fireEvent.click(getByText('Show me around'))
    expect(send).not.toHaveBeenCalled()
  })
})
