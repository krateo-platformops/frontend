// @vitest-environment jsdom
/**
 * The rail's header and composer after the polish: the header's controls in three groups, a pill only for
 * exceptions (streaming, offline), a one-line send hint, and starter prompts that say why they are off.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { setViewportWidth } from '../../test/viewportWidth'

import { useAgentiko } from './AgentikoProvider'
import AgentikoRail from './AgentikoRail'
import type { AvailabilityStatus } from './availability'
import type { AgentikoMessage } from './types'

vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: {} } }) }))
vi.mock('./AgentikoTour', () => ({ default: () => null }))
vi.mock('./AgentikoProvider', () => ({ useAgentiko: vi.fn() }))

const base = {
  approvePending: vi.fn(),
  attachOasDocument: vi.fn(),
  availability: undefined as AvailabilityStatus | undefined,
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
  sessionId: 's',
  sessions: vi.fn(() => []),
  setOpen: vi.fn(),
  stop: vi.fn(),
  streaming: false,
  switchToThread: vi.fn(),
  toggle: vi.fn(),
  tour: null,
  tourOpen: false,
}
const setValue = (overrides: Partial<typeof base>) => { vi.mocked(useAgentiko).mockReturnValue({ ...base, ...overrides }) }

// Every media query answers false, which antd reads as the narrowest screen: the phone layout, unless a test sets a width.
const noQueryMatches = () => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
}
beforeAll(noQueryMatches)
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  noQueryMatches()
})

const head = (container: HTMLElement) => container.querySelector('[class*="apHead"]')!

describe('the header pill is for exceptions', () => {
  it('a usable, idle rail has no pill', () => {
    setValue({})
    const { container } = render(<AgentikoRail />)
    expect(container.querySelector('[class*="apLive"]')).toBeNull()
  })

  it('streaming: the pill says so', () => {
    setValue({ streaming: true })
    const { container } = render(<AgentikoRail />)
    expect(container.querySelector('[class*="apLive"]')?.textContent).toBe('streaming')
  })

  it('offline: the pill says so; while still connecting nothing has failed, so it does not', () => {
    setValue({ reachable: false })
    const offline = render(<AgentikoRail />)
    expect(offline.container.querySelector('[class*="apLive"]')?.textContent).toBe('offline')
    cleanup()
    setValue({ checking: true, reachable: false })
    const connecting = render(<AgentikoRail />)
    expect(connecting.container.querySelector('[class*="apLive"]')).toBeNull()
  })
})

describe('the header groups its controls', () => {
  it('puts a divider between threads, voice and width, and close', () => {
    setViewportWidth(1440)
    setValue({})
    const { container } = render(<AgentikoRail />)
    expect(head(container).querySelectorAll('[class*="apDivider"]')).toHaveLength(2)
  })
  it('on a phone, where there is no width button, the two groups around it are one: a single divider', () => {
    setViewportWidth(390)
    setValue({})
    const { container } = render(<AgentikoRail />)
    expect(head(container).querySelectorAll('[class*="apDivider"]')).toHaveLength(1)
  })
})

describe('the composer', () => {
  it('has a one-line send hint', () => {
    setValue({})
    const { getByText } = render(<AgentikoRail />)
    expect(getByText('Enter to send · Shift+Enter for a new line')).toBeTruthy()
  })

  it('while the agent is not usable the status panel replaces the greeting and its prompts: no dead chips', () => {
    setValue({ availability: { cause: 'not-permitted', checkedAt: new Date(), recheck: vi.fn(), rechecking: false, status: 403 }, reachable: false })
    const { queryByText } = render(<AgentikoRail />)
    expect(queryByText('Show me around')).toBeNull()
    expect(queryByText('Ask Agentiko')).toBeNull()
  })

  it('live starter prompts carry no reason', () => {
    setValue({})
    const { getByText } = render(<AgentikoRail />)
    const chip = getByText('Show me around') as HTMLButtonElement
    expect(chip.disabled).toBe(false)
    expect(chip.hasAttribute('aria-describedby')).toBe(false)
  })
})
