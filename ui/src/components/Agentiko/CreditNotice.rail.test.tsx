// @vitest-environment jsdom
/**
 * The rail while the tenant's LLM credit is suspended: the notice above the chat input, Send held, the text box and its
 * draft untouched. Nothing at all while the credit is active. The rail reads the credit through useAgentiko (stubbed).
 */
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: {} } }) }))
vi.mock('./AgentikoTour', () => ({ default: () => null }))

import { useAgentiko } from './AgentikoProvider'
import AgentikoRail from './AgentikoRail'
import { agentikoComposerDraftStore } from './composerDraftStore'
import type { CreditPhase, LlmCredit } from './llmCredit'
import type { ThreadSummary } from './sessionHistoryStore'
import type { AgentikoMessage } from './types'
import { useLlmCredit } from './useLlmCredit'

vi.mock('./AgentikoProvider', () => ({ useAgentiko: vi.fn() }))
vi.mock('./useLlmCredit', () => ({ useLlmCredit: vi.fn() }))

const mockedUseAgentiko = vi.mocked(useAgentiko)
const mockedUseLlmCredit = vi.mocked(useLlmCredit)

const RESUME = '2099-01-05T00:00:00Z'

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

interface CreditState { credit: LlmCredit; creditPhase: CreditPhase }

const setValue = (overrides: Partial<typeof baseValue> & Partial<CreditState>) => {
  const { credit = { kind: 'active' }, creditPhase = 'none', ...rest } = overrides
  mockedUseAgentiko.mockReturnValue({ ...baseValue, ...rest })
  mockedUseLlmCredit.mockReturnValue({ credit, phase: creditPhase, refresh: vi.fn() })
}

const TRIAL: CreditState = { credit: { allowanceUsd: '7.50', kind: 'trial_exhausted' }, creditPhase: 'trial' }
const MONTHLY: CreditState = { credit: { allowanceUsd: '40.00', kind: 'monthly_limit', until: RESUME }, creditPhase: 'monthly' }

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})

// The texts below name a date with its year, which is how a date of another year is written: the clock stands before it.
beforeEach(() => { vi.useFakeTimers({ now: Date.parse('2026-12-28T12:00:00Z'), toFake: ['Date'] }) })
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  agentikoComposerDraftStore.clear()
  vi.clearAllMocks()
})

describe('the rail while the LLM credit is suspended', () => {
  it('says nothing while the credit is active', () => {
    setValue({})
    const { getByLabelText, queryByTestId } = render(<AgentikoRail />)
    expect(queryByTestId('agentiko-credit-notice')).toBeNull()
    // Send is disabled only because the draft is empty.
    expect((getByLabelText('Send') as HTMLButtonElement).disabled).toBe(true)
    expect(document.querySelector('textarea')?.getAttribute('placeholder')).toBe('Ask Agentiko anything…')
  })

  it('a trial: the red notice, no date, the paused placeholder', () => {
    setValue(TRIAL)
    const { getByTestId } = render(<AgentikoRail />)
    const notice = getByTestId('agentiko-credit-notice')
    expect(notice.textContent).toBe('!AI credit used upAgentiko can’t answer until the plan is upgraded. Contact your platform administrator to upgrade.')
    expect(notice.className).toMatch(/apCreditRed/)
    expect(document.querySelector('textarea')?.getAttribute('placeholder')).toBe('Agentiko is paused: AI credit used up')
  })

  it('out of credit has no pill in the header, the notice says it; control: offline still has its pill', () => {
    for (const state of [TRIAL, MONTHLY]) {
      setValue(state)
      const { container, getByTestId } = render(<AgentikoRail />)
      expect(getByTestId('agentiko-credit-notice')).toBeTruthy()
      expect(container.querySelector('[class*="apLive"]'), `${state.creditPhase}: no pill`).toBeNull()
      cleanup()
    }
    setValue({ ...TRIAL, reachable: false })
    const offline = render(<AgentikoRail />)
    expect(offline.container.querySelector('[class*="apLive"]')?.textContent).toBe('offline')
  })

  it('a monthly limit: the orange notice with when it resumes', () => {
    setValue(MONTHLY)
    const { getByTestId } = render(<AgentikoRail />)
    const notice = getByTestId('agentiko-credit-notice')
    expect(notice.textContent).toMatch(/^!Monthly AI credit used upAgentiko resumes in .+, on .*2099.+ Contact your platform administrator to upgrade\.$/)
    expect(notice.className).toMatch(/apCreditOrange/)
    expect(document.querySelector('textarea')?.getAttribute('placeholder')).toMatch(/^Agentiko resumes on .*2099/)
  })

  it('a monthly limit with no time: orange, names no date', () => {
    setValue({ credit: { allowanceUsd: null, kind: 'monthly_limit', until: null }, creditPhase: 'monthly-undated' })
    const { getByTestId } = render(<AgentikoRail />)
    expect(getByTestId('agentiko-credit-notice').textContent).toBe('!Monthly AI credit used upAgentiko can’t answer until the monthly allowance renews. Contact your platform administrator to upgrade.')
  })

  it('a suspension for a reason it does not know: a plain orange notice', () => {
    setValue({ credit: { kind: 'suspended' }, creditPhase: 'other' })
    expect(render(<AgentikoRail />).getByTestId('agentiko-credit-notice').textContent).toBe('!AI credit used upAgentiko can’t answer right now. Contact your platform administrator to upgrade.')
  })

  it('after the resume time: the quiet blue line, and Send is let go', () => {
    setValue({ credit: { allowanceUsd: '40.00', kind: 'monthly_limit', until: '2027-01-05T00:00:00Z' }, creditPhase: 'resumed' })
    agentikoComposerDraftStore.setTypedDraft('is it ready?')
    const { getByLabelText, getByTestId } = render(<AgentikoRail />)
    const notice = getByTestId('agentiko-credit-notice')
    expect(notice.textContent).toMatch(/^↻Monthly AI credit renewedThe allowance renewed on .*2027.+ You can use Agentiko again\.$/)
    expect(notice.className).toMatch(/apCreditBlue/)
    expect((getByLabelText('Send') as HTMLButtonElement).disabled).toBe(false)
    expect(document.querySelector('textarea')?.getAttribute('placeholder')).toBe('Ask Agentiko anything…')
  })

  it.each([['trial', TRIAL], ['monthly', MONTHLY]])('%s: Send is disabled, the text box stays editable and the draft is kept', (_name, state) => {
    setValue(state)
    agentikoComposerDraftStore.setTypedDraft('why is orders-db not ready?')
    const { getByLabelText } = render(<AgentikoRail />)
    const textarea = document.querySelector('textarea') as HTMLTextAreaElement
    expect((getByLabelText('Send') as HTMLButtonElement).disabled).toBe(true)
    expect(textarea.disabled).toBe(false)
    expect(textarea.value).toBe('why is orders-db not ready?')
    // Typing still works, and Enter sends nothing and clears nothing.
    fireEvent.change(textarea, { target: { value: 'why is orders-db not ready? and orders-api?' } })
    expect(textarea.value).toBe('why is orders-db not ready? and orders-api?')
    fireEvent.keyDown(textarea, { key: 'Enter' })
    fireEvent.click(getByLabelText('Send'))
    expect(baseValue.send).not.toHaveBeenCalled()
    expect(agentikoComposerDraftStore.getSnapshot().text).toBe('why is orders-db not ready? and orders-api?')
  })

  it('the starter prompts are held too', () => {
    setValue(TRIAL)
    render(<AgentikoRail />)
    const starters = Array.from(document.querySelectorAll('button')).filter((button) => button.className.includes('apSg'))
    expect(starters.length).toBeGreaterThan(0)
    expect(starters.every((button) => button.disabled)).toBe(true)
  })

  it('with the credit active the same draft sends, and clears', () => {
    setValue({})
    agentikoComposerDraftStore.setTypedDraft('is it healthy?')
    const { getByLabelText } = render(<AgentikoRail />)
    fireEvent.click(getByLabelText('Send'))
    expect(baseValue.send).toHaveBeenCalledTimes(1)
    expect(agentikoComposerDraftStore.getSnapshot().text).toBe('')
  })
})
