/**
 * The rail's read of the tenant's LLM credit (llmCredit.ts): the /call envelope's `.status`, every state, and
 * what each means at an instant. A flat body is a failure, never a guess.
 */
import { describe, expect, it, vi } from 'vitest'

import { CREDIT_ACTIVE, creditHoldsSend, creditPhase, creditReadUrl, parseCreditRead, readCredit } from './llmCredit'

const RESUME = '2027-01-05T00:00:00Z'
const AT = Date.parse(RESUME)
const envelope = (status: unknown) => ({ apiVersion: 'templates.krateo.io/v1', kind: 'RESTAction', status })

describe('parseCreditRead', () => {
  it('is active when the result carries no credit key', () => {
    expect(parseCreditRead(envelope({ trial: null }))).toEqual(CREDIT_ACTIVE)
    expect(parseCreditRead(envelope({ trial: { expiresAt: '2026-12-09T10:00:00Z', plan: 'pilot', warnFrom: '2026-12-07T10:00:00Z' } }))).toEqual(CREDIT_ACTIVE)
    expect(parseCreditRead(envelope({}))).toEqual(CREDIT_ACTIVE)
    expect(parseCreditRead(envelope({ credit: null, trial: null }))).toEqual(CREDIT_ACTIVE)
  })

  it('a missing tenant-trial ConfigMap (continueOnError: {trial: null}, no credit) is no notice and no error', () => {
    expect(parseCreditRead(envelope({ trial: null }))).toEqual(CREDIT_ACTIVE)
    expect(parseCreditRead(envelope({ trial: null, trialError: { code: 404 } }))).toEqual(CREDIT_ACTIVE)
  })

  it('is active when the credit is not suspended', () => {
    expect(parseCreditRead(envelope({ credit: { reason: 'monthly_limit', state: 'active' } }))).toEqual(CREDIT_ACTIVE)
  })

  it('reads a trial whose credit is used up', () => {
    expect(parseCreditRead(envelope({ credit: { allowanceUsd: '7.50', reason: 'trial_exhausted', state: 'suspended', suspendedUntil: null }, trial: null })))
      .toEqual({ allowanceUsd: '7.50', kind: 'trial_exhausted' })
  })

  it('reads a monthly limit with its resume time, and without one', () => {
    expect(parseCreditRead(envelope({ credit: { allowanceUsd: '40.00', reason: 'monthly_limit', state: 'suspended', suspendedUntil: RESUME }, trial: null })))
      .toEqual({ allowanceUsd: '40.00', kind: 'monthly_limit', until: RESUME })
    expect(parseCreditRead(envelope({ credit: { allowanceUsd: '40.00', reason: 'monthly_limit', state: 'suspended', suspendedUntil: null } })))
      .toEqual({ allowanceUsd: '40.00', kind: 'monthly_limit', until: null })
    expect(parseCreditRead(envelope({ credit: { reason: 'monthly_limit', state: 'suspended', suspendedUntil: 'soon' } })))
      .toEqual({ allowanceUsd: null, kind: 'monthly_limit', until: null })
  })

  it('reads a suspension for a reason it does not know as a plain suspension', () => {
    expect(parseCreditRead(envelope({ credit: { reason: '', state: 'suspended' } }))).toEqual({ kind: 'suspended' })
    expect(parseCreditRead(envelope({ credit: { reason: 'something_new', state: 'suspended' } }))).toEqual({ kind: 'suspended' })
  })

  it('keeps no allowance that is not money', () => {
    expect(parseCreditRead(envelope({ credit: { allowanceUsd: 'lots', reason: 'trial_exhausted', state: 'suspended' } }))).toEqual({ allowanceUsd: null, kind: 'trial_exhausted' })
  })

  it('refuses a flat body: the result is the envelope\'s status, with no flat form to fall back to', () => {
    expect(() => parseCreditRead({ credit: { reason: 'trial_exhausted', state: 'suspended' }, trial: null })).toThrow(/shape/)
    expect(() => parseCreditRead(envelope(null))).toThrow(/shape/)
    expect(() => parseCreditRead(envelope([]))).toThrow(/shape/)
    expect(() => parseCreditRead(envelope('suspended'))).toThrow(/shape/)
    expect(() => parseCreditRead(null)).toThrow(/shape/)
    expect(() => parseCreditRead([])).toThrow(/shape/)
  })

  it('refuses a credit that is not an object', () => {
    expect(() => parseCreditRead(envelope({ credit: 'suspended' }))).toThrow(/credit/)
  })
})

describe('creditPhase and creditHoldsSend', () => {
  it('names nothing while the credit is active', () => {
    expect(creditPhase(CREDIT_ACTIVE, AT)).toBe('none')
    expect(creditHoldsSend('none')).toBe(false)
  })

  it('holds Send for a trial, whatever the time', () => {
    expect(creditPhase({ allowanceUsd: null, kind: 'trial_exhausted' }, 0)).toBe('trial')
    expect(creditPhase({ allowanceUsd: null, kind: 'trial_exhausted' }, AT * 2)).toBe('trial')
    expect(creditHoldsSend('trial')).toBe(true)
  })

  it('holds Send for a monthly limit until its instant, then lets go', () => {
    const credit = { allowanceUsd: '40.00', kind: 'monthly_limit', until: RESUME } as const
    expect(creditPhase(credit, AT - 1)).toBe('monthly')
    expect(creditHoldsSend(creditPhase(credit, AT - 1))).toBe(true)
    expect(creditPhase(credit, AT)).toBe('resumed')
    expect(creditHoldsSend(creditPhase(credit, AT))).toBe(false)
  })

  it('holds Send for a monthly limit with no time, and for a suspension it does not know', () => {
    expect(creditPhase({ allowanceUsd: null, kind: 'monthly_limit', until: null }, AT)).toBe('monthly-undated')
    expect(creditHoldsSend('monthly-undated')).toBe(true)
    expect(creditPhase({ kind: 'suspended' }, AT)).toBe('other')
    expect(creditHoldsSend('other')).toBe(true)
  })
})

describe('readCredit', () => {
  it('reads the configured endpoint on snowplow and unwraps .status', async () => {
    const fetchImpl = vi.fn((_url: string) => Promise.resolve(new Response(JSON.stringify(envelope({ credit: { reason: 'trial_exhausted', state: 'suspended' } })))))
    const credit = await readCredit(fetchImpl, 'https://snowplow.test/', '/call?resource=restactions&name=tenant-trial&namespace=krateo-system')
    expect(credit).toEqual({ allowanceUsd: null, kind: 'trial_exhausted' })
    expect(fetchImpl.mock.calls[0][0]).toBe('https://snowplow.test/call?resource=restactions&name=tenant-trial&namespace=krateo-system')
    expect(creditReadUrl('https://snowplow.test///', '/call?x=1')).toBe('https://snowplow.test/call?x=1')
  })

  it('fails on a non-2xx answer and on a flat body', async () => {
    await expect(readCredit(() => Promise.resolve(new Response('no', { status: 403 })), 'https://s', '/call')).rejects.toThrow(/403/)
    await expect(readCredit(() => Promise.resolve(new Response(JSON.stringify({ trial: null }))), 'https://s', '/call')).rejects.toThrow(/shape/)
  })
})
