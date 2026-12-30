// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { GATED_ACTIONS_KEY, resetGatedActionsCache } from './gatedActionsRead'
import { clearStepUpCredentials, credentialStatus, holdCredential } from './stepUpCredential'
import { decideGate, parseStepUpRequired, recheckGate, stepUpRefusalOf, verifiedLineOf } from './stepUpGate'
import { signIn } from './testSupport'

const NOW = Date.UTC(2026, 11, 9, 14, 0, 0)
const list = [{
  acr: 'gold',
  capability: 'access-request.decide',
  label: 'Approving an access request',
  match: { group: 'identity.example.com', resource: 'accessrequests', verbs: ['patch'] },
}]
const config = { apiBaseUrl: 'https://snowplow.example.com', gatedPath: '/call?gated', getAccessToken: () => 'session-token' }
const approve = '/call?resource=accessrequests&apiVersion=identity.example.com%2Fv1alpha1&name=req-1&namespace=team-a'
const cred = (over = {}) => ({ acr: 'gold', expiresAt: NOW + 15 * 60_000, token: 'step-up-token', username: 'admin@example.com', ...over })

describe('decideGate with a subresource', () => {
  const entry = (resource: string) => [{ acr: 'gold', capability: 'grant.approve', label: 'Approving a grant', match: { group: 'identity.example.com', resource, verbs: ['patch'] } }]
  const grants = '/call?resource=grants&apiVersion=identity.example.com%2Fv1alpha1&name=g1&namespace=team-a'
  const gate = (gated: unknown[], url: string) => {
    resetGatedActionsCache()
    clearStepUpCredentials()
    localStorage.clear()
    signIn('admin@example.com')
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ json: () => Promise.resolve({ data: { [GATED_ACTIONS_KEY]: JSON.stringify(gated) } }), ok: true, status: 200 })))
    return decideGate(config, 'PATCH', url, undefined, NOW)
  }
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('a policy on `grants/status` gates the write that names the status subresource', async () => {
    expect(await gate(entry('grants/status'), `${grants}&subresource=status`)).toEqual({ acr: 'gold', kind: 'needed', label: 'Approving a grant' })
  })

  it('a policy on `grants` does NOT cover `grants/status`', async () => {
    expect(await gate(entry('grants'), `${grants}&subresource=status`)).toEqual({ kind: 'open' })
  })

  it('a `*` policy does not cover a subresource either (Kubernetes: star is not star-slash-star)', async () => {
    expect(await gate(entry('*'), `${grants}&subresource=status`)).toEqual({ kind: 'open' })
  })

  it('the same write without a subresource is still gated by the `grants` policy, and is not by `grants/status`', async () => {
    expect((await gate(entry('grants'), grants)).kind).toBe('needed')
    expect(await gate(entry('grants/status'), grants)).toEqual({ kind: 'open' })
  })
})

describe('decideGate', () => {
  beforeEach(() => {
    resetGatedActionsCache()
    clearStepUpCredentials()
    localStorage.clear()
    signIn('admin@example.com')
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ json: () => Promise.resolve({ data: { [GATED_ACTIONS_KEY]: JSON.stringify(list) } }), ok: true, status: 200 })))
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('a gated write with no credential is `needed`: the caller must not send it', async () => {
    expect(await decideGate(config, 'PATCH', approve, undefined, NOW)).toEqual({ acr: 'gold', kind: 'needed', label: 'Approving an access request' })
  })

  it('with a valid credential for the acr it is `held`, and carries the credential to send', async () => {
    holdCredential(cred())
    const decision = await decideGate(config, 'PATCH', approve, undefined, NOW)
    expect(decision).toMatchObject({ acr: 'gold', kind: 'held' })
    expect(decision.kind === 'held' && decision.credential.token).toBe('step-up-token')
  })

  it('REUSE: another write of the same acr inside the lifetime is held too, with no new trip', async () => {
    holdCredential(cred())
    const other = '/call?resource=accessrequests&apiVersion=identity.example.com%2Fv1alpha1&name=req-2&namespace=team-b'
    expect((await decideGate(config, 'PATCH', approve, undefined, NOW)).kind).toBe('held')
    expect((await decideGate(config, 'PATCH', other, undefined, NOW + 60_000)).kind).toBe('held')
  })

  it('after expiry it is `needed` again and says when it ran out', async () => {
    holdCredential(cred())
    const decision = await decideGate(config, 'PATCH', approve, undefined, NOW + 15 * 60_000 + 1)
    expect(decision).toEqual({ acr: 'gold', expiredAt: NOW + 15 * 60_000, kind: 'needed', label: 'Approving an access request' })
  })

  it('the dialog may be open when it runs out: recheck sees it', async () => {
    holdCredential(cred())
    const held = await decideGate(config, 'PATCH', approve, undefined, NOW)
    expect(recheckGate(held, NOW + 1000).kind).toBe('held')
    expect(recheckGate(held, NOW + 20 * 60_000).kind).toBe('needed')
  })

  it('a credential of someone else is not used', async () => {
    holdCredential(cred({ username: 'someone.else@example.com' }))
    expect((await decideGate(config, 'PATCH', approve, undefined, NOW)).kind).toBe('needed')
  })

  it.each([
    ['a read', 'GET', approve],
    ['another verb', 'DELETE', approve],
    ['another resource', 'PATCH', '/call?resource=configmaps&apiVersion=v1&name=x&namespace=ns'],
    ['a path that is not /call', 'PATCH', '/healthz'],
  ])('%s is open, and reads nothing it need not', async (_name, method, url) => {
    expect(await decideGate(config, method, url, undefined, NOW)).toEqual({ kind: 'open' })
  })

  it('an unreadable list gates nothing', async () => {
    resetGatedActionsCache()
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('down'))))
    expect(await decideGate(config, 'PATCH', approve, undefined, NOW)).toEqual({ kind: 'open' })
  })

  it('RESUMED after a 403 the list did not foresee: the held credential of that acr is the one to send', async () => {
    resetGatedActionsCache()
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ json: () => Promise.resolve({}), ok: false, status: 404 })))
    holdCredential(cred())
    expect(await decideGate(config, 'PATCH', approve, 'gold', NOW)).toMatchObject({ acr: 'gold', kind: 'held' })
    expect(await decideGate(config, 'PATCH', approve, undefined, NOW)).toEqual({ kind: 'open' })
    expect(await decideGate(config, 'PATCH', approve, 'silver', NOW)).toEqual({ kind: 'open' })
  })

  it('the Verified line carries who and until when', () => {
    expect(verifiedLineOf(cred(), 'en-GB')).toEqual({ until: expect.stringMatching(/^\d{2}:\d{2}$/) as string, username: 'admin@example.com' })
  })

  it('credentialStatus is untouched by a decision that was open', async () => {
    await decideGate(config, 'GET', approve, undefined, NOW)
    expect(credentialStatus('gold', 'admin@example.com', NOW)).toEqual({ state: 'none' })
  })
})

describe('parseStepUpRequired', () => {
  it('reads acr and capability up to the first ";" and the label after it', () => {
    expect(parseStepUpRequired('krateo:step-up-required acr=gold capability=access-request.decide; Approving an access request'))
      .toEqual({ acr: 'gold', capability: 'access-request.decide', label: 'Approving an access request' })
  })

  it('parses ONLY up to the first ";": a later one belongs to the label', () => {
    expect(parseStepUpRequired('krateo:step-up-required acr=gold capability=c; a; b acr=evil capability=x')?.label).toBe('a; b acr=evil capability=x')
    expect(parseStepUpRequired('krateo:step-up-required acr=gold capability=c; a; b acr=evil capability=x')?.acr).toBe('gold')
  })

  it('a label is optional', () => {
    expect(parseStepUpRequired('krateo:step-up-required acr=gold capability=c;')).toEqual({ acr: 'gold', capability: 'c' })
  })

  // The installer's real output. The label is the SUBJECT of the dialog's sentence ("{label} needs a stronger sign-in..."),
  // so gating labels are gerund phrases ("Approving or rejecting..."), never imperatives ("Approve or reject...").
  it('finds the token AFTER the apiserver\'s admission prefix, keeping the label', () => {
    const message = 'The accessrequests "a" is invalid: : ValidatingAdmissionPolicy \'krateo-gated-actions\' with binding \'krateo-gated-actions\' denied request: krateo:step-up-required acr=gold capability=identity-lifecycle.access-request.decide; Approving or rejecting an access request'
    expect(parseStepUpRequired(message))
      .toEqual({ acr: 'gold', capability: 'identity-lifecycle.access-request.decide', label: 'Approving or rejecting an access request' })
  })

  it('does not key on the policy or binding names', () => {
    expect(parseStepUpRequired('x is invalid: : ValidatingAdmissionPolicy \'other\' with binding \'b\' denied request: krateo:step-up-required acr=silver capability=c; L'))
      .toEqual({ acr: 'silver', capability: 'c', label: 'L' })
  })

  it('caps a long label at 160 characters', () => {
    expect(parseStepUpRequired(`prefix: krateo:step-up-required acr=gold capability=c; ${'x'.repeat(300)}`)?.label).toHaveLength(160)
  })

  it.each([
    ['an ordinary 403', 'only a member of the decider groups may change spec.decision'],
    ['the words without the grammar, after a prefix', 'denied request: step-up is required for this; try again'],
    ['a token without ";" after a prefix', 'denied request: krateo:step-up-required acr=gold capability=c'],
    ['a token glued to preceding text', 'denied request:krateo:step-up-required acr=gold capability=c; label'],
    ['a token glued to a word', 'xkrateo:step-up-required acr=gold capability=c; label'],
    ['no semicolon', 'krateo:step-up-required acr=gold capability=c'],
    ['no capability', 'krateo:step-up-required acr=gold;'],
    ['not a string', 42],
    ['nothing', undefined],
  ])('%s is not a step-up demand', (_name, message) => {
    expect(parseStepUpRequired(message)).toBeNull()
  })
})

describe('stepUpRefusalOf', () => {
  const demand = { message: 'krateo:step-up-required acr=gold capability=c; Approving an access request' }

  beforeEach(() => { clearStepUpCredentials() })

  it('a 403 that names the requirement asks for that acr, with the label', () => {
    expect(stepUpRefusalOf(403, demand)).toEqual({ acr: 'gold', capability: 'c', kind: 'require', label: 'Approving an access request' })
  })

  it('a 403 with the apiserver\'s prefix asks for that acr', () => {
    const body = { message: 'The accessrequests "a" is invalid: : ValidatingAdmissionPolicy \'p\' with binding \'p\' denied request: krateo:step-up-required acr=gold capability=c; Approving it' }
    expect(stepUpRefusalOf(403, body)).toEqual({ acr: 'gold', capability: 'c', kind: 'require', label: 'Approving it' })
  })

  it('the same message as a 422 is not taken (only a 403 is the agreed contract)', () => {
    expect(stepUpRefusalOf(422, { message: 'x denied request: krateo:step-up-required acr=gold capability=c; Approving it' })).toBeNull()
  })

  it('any other 403 is untouched', () => {
    expect(stepUpRefusalOf(403, { message: 'forbidden' })).toBeNull()
    expect(stepUpRefusalOf(403, null)).toBeNull()
  })

  it('a 403 naming it after a step-up credential WAS sent is an ordinary refusal: no loop', () => {
    expect(stepUpRefusalOf(403, demand, { acr: 'gold', token: 't' })).toBeNull()
  })

  it('a 401 StepUpRequired enters the flow', () => {
    expect(stepUpRefusalOf(401, { details: { causes: [{ reason: 'StepUpRequired' }] } })).toEqual({ acr: undefined, expiredAt: undefined, kind: 'require' })
  })

  it('a plain session 401 is not step-up (today\'s handling)', () => {
    expect(stepUpRefusalOf(401, { details: { causes: [{ reason: 'SessionCredentialMissing' }] } })).toBeNull()
    expect(stepUpRefusalOf(401, {})).toBeNull()
  })

  it('a 401 for a request that carried the step-up token is an expired step-up, even with no reason: ask again, saying when it ran out', () => {
    holdCredential({ acr: 'gold', expiresAt: NOW + 1, token: 't', username: 'u' })
    expect(stepUpRefusalOf(401, {}, { acr: 'gold', token: 't' }, NOW)).toEqual({ acr: 'gold', expiredAt: NOW, kind: 'require' })
  })

  it('a SECOND StepUpRequired right after a verification is a dead end, not a third prompt', () => {
    expect(stepUpRefusalOf(401, { details: { causes: [{ reason: 'StepUpRequired' }] } }, { acr: 'gold', token: 't' })).toEqual({ kind: 'dead-end' })
  })

  it('other statuses are untouched', () => {
    expect(stepUpRefusalOf(500, demand)).toBeNull()
    expect(stepUpRefusalOf(422, demand)).toBeNull()
  })
})
