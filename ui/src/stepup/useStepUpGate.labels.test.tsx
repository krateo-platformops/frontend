// @vitest-environment jsdom
/**
 * The window's subject after a refusal: the list's entry (actions.json) first, then the names list (labels.json), then "This action".
 * Never the server's own sentence, which is English. labels.json names only: it never gates a write, and a missing or broken one changes nothing.
 */
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { readGatedActions, resetGatedActionsCache } from './gatedActionsRead'
import { clearStepUpCredentials } from './stepUpCredential'
import type * as StepUpFlow from './stepUpFlow'
import { clearResume } from './stepUpPending'
import { signIn } from './testSupport'
import { useStepUpGate } from './useStepUpGate'

const confirmSpy = vi.fn()
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ modal: { confirm: confirmSpy } }) }))
vi.mock('./stepUpFlow', async (importOriginal) => ({
  ...(await importOriginal<typeof StepUpFlow>()),
  startStepUp: () => Promise.resolve(true),
}))

const OIDC = {
  extensions: { stepUpAcrValues: 'gold', stepUpAuthCodeURL: 'https://idp.example.com/auth?acr_values=gold', stepUpPath: '/oidc/stepup' },
  kind: 'oidc',
  name: 'idp',
  path: '/oidc/login',
}
const config = { apiBaseUrl: 'https://snowplow.example.com', authnBase: 'https://authn.example.com', gatedPath: '/p', getAccessToken: () => 't' }
const MATCH = { group: 'identity.example.com', resource: 'groups', verbs: ['patch'] }
const SENTENCE = 'Changing groups needs a fresh second factor.'
const refused = { acr: 'gold', action: null, capability: 'identity.groups.change', label: SENTENCE }

/** The list's ConfigMap answers with these keys (a key left out is a key the ConfigMap does not have); everything else is the sign-in methods. */
const serve = (data: Record<string, string> | number) => vi.stubGlobal('fetch', vi.fn((url: string) => {
  if (!url.startsWith('https://snowplow.example.com/p')) { return Promise.resolve(new Response(JSON.stringify([OIDC]), { status: 200 })) }
  return Promise.resolve(typeof data === 'number' ? new Response('x', { status: data }) : new Response(JSON.stringify({ data }), { status: 200 }))
}))
const subject = (): string => (confirmSpy.mock.calls[0][0] as { content: string }).content

describe('the subject of the step-up window after a refusal', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    clearStepUpCredentials()
    clearResume()
    resetGatedActionsCache()
    confirmSpy.mockReset()
    confirmSpy.mockImplementation((props: { onCancel: () => void }) => {
      props.onCancel()
      return { destroy: vi.fn() }
    })
    signIn('admin@example.com')
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })
  const gate = () => renderHook(() => useStepUpGate(config)).result.current

  it('an entry of actions.json names it, in the viewer\'s words', async () => {
    serve({ 'actions.json': JSON.stringify([{ acr: 'gold', capability: 'identity.groups.change', label: 'Changing group members', match: MATCH }]) })
    await gate().require(refused)
    expect(subject()).toMatch(/^Changing group members /)
  })

  it('with no entry in actions.json, labels.json names it', async () => {
    serve({ 'actions.json': '[]', 'labels.json': JSON.stringify([{ capability: 'identity.groups.change', label: 'Changing the groups' }]) })
    await gate().require(refused)
    expect(subject()).toMatch(/^Changing the groups /)
  })

  it('with no entry anywhere the subject is "This action", never the server\'s sentence', async () => {
    serve({ 'actions.json': '[]', 'labels.json': '[]' })
    await gate().require(refused)
    expect(subject()).toMatch(/^This action /)
    expect(subject()).not.toContain('second factor')
  })

  it('an unreadable list says "This action" too', async () => {
    serve(500)
    await gate().require(refused)
    expect(subject()).toMatch(/^This action /)
  })

  it('a broken labels.json changes nothing: the entry of actions.json still names it, and without one the subject is "This action"', async () => {
    serve({ 'actions.json': JSON.stringify([{ acr: 'gold', capability: 'identity.groups.change', label: 'Changing group members', match: MATCH }]), 'labels.json': '{not json' })
    await gate().require(refused)
    expect(subject()).toMatch(/^Changing group members /)
    confirmSpy.mockClear()
    resetGatedActionsCache()
    serve({ 'actions.json': '[]', 'labels.json': '{not json' })
    await gate().require(refused)
    expect(subject()).toMatch(/^This action /)
  })

  it('labels.json never gates a write: the list of gated actions stays what actions.json says, whatever labels.json holds', async () => {
    serve({ 'actions.json': '[]', 'labels.json': JSON.stringify([{ capability: 'identity.groups.change', label: 'Changing the groups' }]) })
    expect(await readGatedActions(config.apiBaseUrl, config.gatedPath, config.getAccessToken)).toEqual([])
    resetGatedActionsCache()
    serve({ 'labels.json': JSON.stringify([{ capability: 'identity.groups.change', label: 'Changing the groups' }]) })
    expect(await readGatedActions(config.apiBaseUrl, config.gatedPath, config.getAccessToken)).toEqual([])
  })

  it('a requirement from the list (no capability) keeps the label the list gave it', async () => {
    serve({ 'actions.json': '[]' })
    await gate().require({ acr: 'gold', action: null, label: 'Approving an access request' })
    expect(subject()).toMatch(/^Approving an access request /)
  })
})
