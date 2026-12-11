/**
 * authn#195: a cluster policy refused the credential a sign-in was about to be issued. 403 with
 * `details.causes[0].reason === "CredentialRefused"` and an optional `policyCode`. One parser serves every
 * screen, so what it must hold is: our own text per known code, a generic text for anything else, no code
 * or authn message ever in the text, no retry wording, and nothing that is not a 403 read as a refusal.
 */
import { afterEach, describe, expect, it } from 'vitest'

import { getLocale, setLocale } from '../i18n'

import { LOGIN_FAILURE_TITLE, loginFailureCauseOf } from './loginFailureCause'

const body = (cause: Record<string, unknown>) => ({
  apiVersion: 'v1',
  code: 403,
  details: { causes: [{ message: 'a cluster policy refused the credential', reason: 'CredentialRefused', ...cause }] },
  kind: 'Status',
  message: 'a cluster policy refused the credential',
  reason: 'Forbidden',
  status: 'Failure',
})

const GENERIC = 'Sign-in was refused by a cluster policy. Ask an administrator.'
const RETRY = /try again|retry|start the sign-in again|check (them|both)/i

afterEach(async () => { await setLocale('en') })

describe('CredentialRefused', () => {
  it.each(['password', 'redirect'] as const)('trial-expired says so, on a %s sign-in', (flow) => {
    const cause = loginFailureCauseOf(403, body({ policyCode: 'trial-expired' }), flow)
    expect(cause).toEqual({ action: 'policy-refused', reason: 'CredentialRefused', text: 'Your trial has expired.' })
  })

  it('no code: the generic text', () => {
    expect(loginFailureCauseOf(403, body({}), 'password').text).toBe(GENERIC)
  })

  it('an unknown code: the generic text, and the code is not shown', () => {
    const cause = loginFailureCauseOf(403, body({ policyCode: 'quota-exceeded' }), 'redirect')
    expect(cause.action).toBe('policy-refused')
    expect(cause.text).toBe(GENERIC)
    expect(JSON.stringify(cause)).not.toContain('quota-exceeded')
  })

  it.each([5, null, ['trial-expired'], {}, '__proto__', 'toString', ''])('a policyCode that is not a known string (%j) gets the generic text', (policyCode) => {
    expect(loginFailureCauseOf(403, body({ policyCode }), 'password').text).toBe(GENERIC)
  })

  it('never carries authn\'s own message', () => {
    const cause = loginFailureCauseOf(403, body({ message: 'denied by policy trial-gate: [krateo:trial-expired]', policyCode: 'trial-expired' }), 'password')
    expect(JSON.stringify(cause)).not.toMatch(/trial-gate|krateo:/)
  })

  it('never suggests a retry', () => {
    for (const policyCode of ['trial-expired', 'unknown', undefined]) {
      expect(loginFailureCauseOf(403, body({ policyCode }), 'password').text).not.toMatch(RETRY)
    }
  })

  it('has a title of its own, in neither the retype nor the platform words', () => {
    expect(LOGIN_FAILURE_TITLE['policy-refused']).toBe('Sign-in refused')
  })

  it('says it in Italian', async () => {
    await setLocale('it')
    expect(getLocale()).toBe('it')
    expect(loginFailureCauseOf(403, body({ policyCode: 'trial-expired' }), 'password').text).toBe('La prova gratuita è scaduta.')
    expect(loginFailureCauseOf(403, body({}), 'password').text).toBe('L’accesso è stato rifiutato da una policy del cluster. Rivolgiti a un amministratore.')
    expect(LOGIN_FAILURE_TITLE['policy-refused']).toBe('Accesso rifiutato')
  })

  it.each([401, 500, 502])('is not read from a %i', (status) => {
    expect(loginFailureCauseOf(status, body({ policyCode: 'trial-expired' }), 'password').action).not.toBe('policy-refused')
  })

  it.each([null, undefined, 'text', 42, [], {}, { details: null }, { details: { causes: [] } }, { details: { causes: [null] } }])('a malformed body (%j) is the old reading, not a refusal', (malformed) => {
    expect(loginFailureCauseOf(403, malformed, 'password').action).toBe('retype')
    expect(loginFailureCauseOf(403, malformed, 'redirect').action).toBe('escalate')
  })

  it('a 500 IssuanceFailed (an authn without #195) keeps today\'s handling', () => {
    expect(loginFailureCauseOf(500, { details: { causes: [{ reason: 'IssuanceFailed' }] } }, 'password'))
      .toMatchObject({ action: 'escalate', reason: 'IssuanceFailed' })
  })
})
