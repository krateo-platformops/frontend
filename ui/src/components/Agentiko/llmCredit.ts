import { WIDGET_READ_DEADLINE_MS, withDeadline } from '../../hooks/widgetRequest'
import type { TransportFetch } from '../../transport/widgetTransport'
import { toInstant } from '../../utils/dateFormat'

/**
 * THE TENANT'S LLM CREDIT, as the rail reads it.
 *
 * ONE SOURCE: the portal's `tenant-trial` RESTAction (config `api.TENANT_CREDIT`), the same one the dashboard's trial
 * card reads, through snowplow `/call`. It answers with the RESTAction itself and the filter's output is its `.status`
 * (the same unwrap as i18n/personalLocale): while the credit is suspended `.status.credit` holds `{state, reason,
 * allowanceUsd, suspendedUntil}`, otherwise there is no `credit` key. Only state, reason, allowance and dates; never spend.
 *
 * THE RAIL NEVER PARSES A FAILED TURN'S ERROR TEXT. The browser never receives the gateway's 402: kagent's error is a
 * string with the provider's response inside it, and reading a code out of that is pattern-matching on prose. A failed
 * turn only makes the rail read this again.
 *
 * A body without an object `status` is a failure, not a guess: there is no flat form to fall back to.
 */
export type LlmCredit =
  | { kind: 'active' }
  /** A trial's credit is used up. It does not come back until the plan is upgraded: no date. */
  | { kind: 'trial_exhausted'; allowanceUsd: string | null }
  /** A standard plan's monthly limit. `until` is when it resumes by itself (an ISO time), null when the read gave none. */
  | { allowanceUsd: string | null; kind: 'monthly_limit'; until: string | null }
  /** Suspended, for a reason this frontend does not know. */
  | { kind: 'suspended' }

export const CREDIT_ACTIVE: LlmCredit = { kind: 'active' }

const asRecord = (value: unknown): Record<string, unknown> | null =>
  ((typeof value === 'object' && value !== null && !Array.isArray(value)) ? value as Record<string, unknown> : null)

const ALLOWANCE = /^\d+\.\d{2}$/

export const parseCreditRead = (body: unknown): LlmCredit => {
  const status = asRecord(asRecord(body)?.status)
  if (!status) {
    throw new Error('the credit read answered in a shape this frontend does not understand')
  }
  if (status.credit === undefined || status.credit === null) { return CREDIT_ACTIVE }
  const credit = asRecord(status.credit)
  if (!credit) {
    throw new Error('the credit read answered a credit that is not an object')
  }
  if (credit.state !== 'suspended') { return CREDIT_ACTIVE }
  const allowanceUsd = typeof credit.allowanceUsd === 'string' && ALLOWANCE.test(credit.allowanceUsd) ? credit.allowanceUsd : null
  if (credit.reason === 'trial_exhausted') { return { allowanceUsd, kind: 'trial_exhausted' } }
  if (credit.reason === 'monthly_limit') {
    const until = typeof credit.suspendedUntil === 'string' && toInstant(credit.suspendedUntil) ? credit.suspendedUntil : null
    return { allowanceUsd, kind: 'monthly_limit', until }
  }
  return { kind: 'suspended' }
}

/** The read's `/call` URL: the configured endpoint on snowplow. */
export const creditReadUrl = (snowplowBaseUrl: string, endpoint: string): string =>
  `${snowplowBaseUrl.replace(/\/+$/, '')}${endpoint}`

/** One read. Throws, with a sentence, on any failure; the caller keeps what it knew. */
export const readCredit = (fetchImpl: TransportFetch, snowplowBaseUrl: string, endpoint: string): Promise<LlmCredit> =>
  withDeadline(async (signal) => {
    const response = await fetchImpl(creditReadUrl(snowplowBaseUrl, endpoint), { headers: { Accept: 'application/json' }, signal })
    if (!response.ok) {
      throw new Error(`the credit read answered ${response.status}`)
    }
    return parseCreditRead(await response.json())
  }, undefined, WIDGET_READ_DEADLINE_MS)

/** What the rail shows for a credit state at an instant. `resumed`: the monthly limit's time has passed. */
export type CreditPhase = 'none' | 'trial' | 'monthly' | 'monthly-undated' | 'resumed' | 'other'

export const creditPhase = (credit: LlmCredit, nowMs: number): CreditPhase => {
  switch (credit.kind) {
    case 'trial_exhausted': return 'trial'
    case 'monthly_limit': {
      const at = credit.until ? toInstant(credit.until)?.getTime() : undefined
      if (at === undefined) { return 'monthly-undated' }
      return nowMs >= at ? 'resumed' : 'monthly'
    }
    case 'suspended': return 'other'
    default: return 'none'
  }
}

/** Whether Send is held: the credit is suspended and, for a monthly limit, its time has not come. */
export const creditHoldsSend = (phase: CreditPhase): boolean => phase !== 'none' && phase !== 'resumed'
