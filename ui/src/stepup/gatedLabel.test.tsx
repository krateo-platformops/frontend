// @vitest-environment jsdom
/**
 * An entry of the gated-actions list names its action in ONE language (`label`). `labelKey` names the catalog message for it, so each
 * person reads it in their own language; `label` is the fallback. Both ways in: the list's entry matched by the write (decideGate), and
 * the cluster's 403, which carries only the capability (the gate looks the entry up).
 */
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n, setLocale } from '../i18n'

import { parseGatedActions } from './gatedActions'
import { GATED_ACTIONS_KEY, resetGatedActionsCache } from './gatedActionsRead'
import { gatedLabelOf } from './gatedLabel'
import { clearStepUpCredentials } from './stepUpCredential'
import { decideGate, stepUpRefusalOf } from './stepUpGate'
import { signIn } from './testSupport'
import { useStepUpGate } from './useStepUpGate'

const confirmSpy = vi.fn()
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ modal: { confirm: confirmSpy } }) }))

const BUNDLE = 'translation'
const KEY = 'test.gated.decide'
const base = { acr: 'gold', capability: 'access-request.decide', match: { group: 'identity.example.com', resource: 'accessrequests', verbs: ['patch'] } }
const approve = '/call?resource=accessrequests&apiVersion=identity.example.com%2Fv1alpha1&name=req-1&namespace=team-a'
const config = { apiBaseUrl: 'https://snowplow.example.com', authnBase: 'https://authn.example.com', gatedPath: '/call?gated', getAccessToken: () => 't' }

const serve = (entries: unknown[]) => {
  resetGatedActionsCache()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => Promise.resolve((input instanceof Request ? input.url : String(input)).includes('gated')
    ? { json: () => Promise.resolve({ data: { [GATED_ACTIONS_KEY]: JSON.stringify(entries) } }), ok: true, status: 200 } as Response
    : new Response(JSON.stringify([{ extensions: { authCodeURL: 'https://idp.example.com/auth', redirectURL: 'https://portal.example.com/auth', stepUpAcrValues: 'gold', stepUpAuthCodeURL: 'https://idp.example.com/auth', stepUpPath: '/oidc/stepup' }, kind: 'oidc', name: 'idp', path: '/oidc/login' }]), { status: 200 }))))
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  clearStepUpCredentials()
  confirmSpy.mockReset().mockImplementation(() => ({ destroy: vi.fn() }))
  signIn('admin@example.com')
  i18n.addResources('en', BUNDLE, { [KEY]: 'Approving an access request' })
  i18n.addResources('it', BUNDLE, { [KEY]: 'Approvazione di una richiesta di accesso' })
})
afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  await setLocale('en')
})

describe('gatedLabelOf', () => {
  it('with a key the catalog has: the viewer’s language, and the label is not shown', async () => {
    await setLocale('it')
    expect(gatedLabelOf({ label: 'Approving an access request (list)', labelKey: KEY })).toBe('Approvazione di una richiesta di accesso')
  })
  it('with a key the catalog does not have: the label', () => {
    expect(gatedLabelOf({ label: 'Approving an access request', labelKey: 'test.gated.missing' })).toBe('Approving an access request')
  })
  it('CONTROL: without a key the label is shown as written, in every language', async () => {
    await setLocale('it')
    expect(gatedLabelOf({ label: 'Approving an access request' })).toBe('Approving an access request')
  })
  it('no label and no key: nothing, or the fallback a refusal carried', () => {
    expect(gatedLabelOf({})).toBeUndefined()
    expect(gatedLabelOf(undefined, 'The policy’s own words')).toBe('The policy’s own words')
  })
})

describe('the list entry', () => {
  it('keeps a labelKey; ignores one that is not a non-empty string, and the entry still gates', () => {
    const [good, empty, wrong] = parseGatedActions([{ ...base, labelKey: ` ${KEY} ` }, { ...base, labelKey: '' }, { ...base, labelKey: 7 }])
    expect(good.labelKey).toBe(KEY)
    expect(empty.labelKey).toBeUndefined()
    expect(wrong).toBeDefined()
    expect(wrong.labelKey).toBeUndefined()
  })
})

describe('decideGate', () => {
  it('names the action in the viewer’s language when the entry has a key', async () => {
    serve([{ ...base, label: 'Approving an access request', labelKey: KEY }])
    await setLocale('it')
    expect(await decideGate(config, 'PATCH', approve)).toMatchObject({ kind: 'needed', label: 'Approvazione di una richiesta di accesso' })
  })
  it('CONTROL: an entry with no key names it as written', async () => {
    serve([{ ...base, label: 'Approving an access request' }])
    await setLocale('it')
    expect(await decideGate(config, 'PATCH', approve)).toMatchObject({ kind: 'needed', label: 'Approving an access request' })
  })
})

describe('the 403 path: only the capability arrives', () => {
  it('stepUpRefusalOf passes the capability on', () => {
    const refusal = stepUpRefusalOf(403, { message: 'krateo:step-up-required acr=gold capability=access-request.decide; Approving an access request' })
    expect(refusal).toMatchObject({ capability: 'access-request.decide', kind: 'require' })
  })
  const sentence = () => (confirmSpy.mock.calls[0][0] as { content: string }).content
  const ask = async (entries: unknown[], requirement: Record<string, unknown>) => {
    serve(entries)
    const gate = renderHook(() => useStepUpGate(config)).result.current
    await gate.require({ acr: 'gold', action: null, ...requirement })
  }
  // the dialog is left unanswered, so the prompt's own five minutes would apply: only its first sentence is read

  it('the entry with that capability gives the name in the viewer’s language', async () => {
    await setLocale('it')
    void ask([{ ...base, label: 'Approving an access request', labelKey: KEY }], { capability: 'access-request.decide', label: 'The policy’s own words' })
    await vi.waitFor(() => expect(confirmSpy).toHaveBeenCalled())
    expect(sentence()).toContain('Approvazione di una richiesta di accesso')
    expect(sentence()).not.toContain('The policy’s own words')
  })
  it('CONTROL: an entry with no key keeps its label as written; a capability the list does not have is "this action", never the words the refusal carried', async () => {
    await setLocale('it')
    void ask([{ ...base, label: 'Approving an access request' }], { capability: 'access-request.decide', label: 'The policy’s own words' })
    await vi.waitFor(() => expect(confirmSpy).toHaveBeenCalled())
    expect(sentence()).toContain('Approving an access request')
    expect(sentence()).not.toContain('The policy’s own words')
    confirmSpy.mockClear()
    void ask([{ ...base, labelKey: KEY }], { capability: 'something.else', label: 'The policy’s own words' })
    await vi.waitFor(() => expect(confirmSpy).toHaveBeenCalled())
    expect(sentence()).toMatch(/^Questa azione /)
    expect(sentence()).not.toContain('The policy’s own words')
  })
})
