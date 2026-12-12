// @vitest-environment jsdom
/**
 * A gated rail tool's refusal arrives as text in a tool result. On it the portal's verification dialog is offered
 * for that acr; on success the transcript gets the Verified line and ONE suggestion chip (a prompt the person sends);
 * a failed or cancelled verification changes nothing.
 */
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { clearStepUpCredentials, holdCredential, stepUpClaimsOf } from '../../stepup/stepUpCredential'
import { signIn, stepUpToken } from '../../stepup/testSupport'

import { agentikoConversationStore } from './conversationStore'
import { noteTurnCredential } from './railTurnCredential'
import { useRailStepUp } from './useRailStepUp'

const verifying = vi.hoisted(() => ({ run: vi.fn() }))
vi.mock('../../stepup/verifyConfirm', () => ({ runVerifyingConfirm: verifying.run }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ modal: { confirm: vi.fn() } }) }))
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } } }) }))

const REFUSAL = 'tool failed: denied request: krateo:step-up-required acr=gold capability=composition.delete; Deleting a composition'

const setup = () => {
  const { result } = renderHook(() => useRailStepUp())
  return { messages: () => agentikoConversationStore.getSnapshot().messages, onResult: result.current }
}

const verifyAs = (username: string) => {
  const token = stepUpToken(username, 15 * 60_000)
  const claims = stepUpClaimsOf(token)
  if (claims) { holdCredential({ acr: 'gold', expiresAt: claims.expiresAt, token, username }) }
}

const settle = () => act(async () => {
  await Promise.resolve()
  await Promise.resolve()
})

beforeEach(() => {
  clearStepUpCredentials()
  localStorage.clear()
  signIn('admin@example.com')
  verifying.run.mockReset()
  noteTurnCredential(undefined)
  agentikoConversationStore.setMessages(() => [])
})
afterEach(() => { clearStepUpCredentials() })

const MEASURED = `error: failed to create secret secrets "gated-1" is forbidden: ValidatingAdmissionPolicy 'step-up-gate' with binding 'step-up-gate' denied request: krateo:step-up-required acr=gold capability=test; test write`
const EXPIRED = 'error: the server has asked for the client to provide credentials'

describe('useRailStepUp', () => {
  it('the refusal bytes measured on a kind cluster open the dialog, with the label to the end of the line', async () => {
    verifying.run.mockResolvedValue(false)
    setup().onResult(MEASURED)
    await settle()
    expect(verifying.run.mock.calls[0][0]).toMatchObject({ request: { acr: 'gold', label: 'test write' } })
  })

  it('the hop\'s Secret gone while a step-up credential was sent: "Verification expired", the dialog, once per turn', async () => {
    verifying.run.mockResolvedValue(false)
    noteTurnCredential('gold')
    const rail = setup()
    rail.onResult(EXPIRED)
    await settle()
    expect(rail.messages()[0].text).toBe('Verification expired, verify again')
    expect(verifying.run).toHaveBeenCalledTimes(1)
    expect(verifying.run.mock.calls[0][0]).toMatchObject({ request: { acr: 'gold' } })
    rail.onResult(EXPIRED)
    await settle()
    expect(verifying.run).toHaveBeenCalledTimes(1)
    expect(rail.messages()).toHaveLength(1)
    // A new turn is a new chance to ask.
    noteTurnCredential('gold')
    rail.onResult(EXPIRED)
    await settle()
    expect(verifying.run).toHaveBeenCalledTimes(2)
  })

  it('the same text outside a step-up window is left alone', async () => {
    const rail = setup()
    rail.onResult(EXPIRED)
    await settle()
    expect(verifying.run).not.toHaveBeenCalled()
    expect(rail.messages()).toEqual([])
  })

  it('a refusal in a tool result opens the verification dialog for its acr and label', async () => {
    verifying.run.mockResolvedValue(false)
    setup().onResult(REFUSAL)
    await settle()
    expect(verifying.run).toHaveBeenCalledTimes(1)
    expect(verifying.run.mock.calls[0][0]).toMatchObject({ authnBase: 'http://authn.test', request: { acr: 'gold', label: 'Deleting a composition' } })
  })

  it('text that is not a refusal opens nothing', async () => {
    const rail = setup()
    rail.onResult('all good')
    rail.onResult(undefined)
    await settle()
    expect(verifying.run).not.toHaveBeenCalled()
    expect(rail.messages()).toEqual([])
  })

  it('on success: the Verified line and the one retry suggestion, as a message the person acts on', async () => {
    verifying.run.mockImplementation(() => {
      verifyAs('admin@example.com')
      return Promise.resolve(true)
    })
    const rail = setup()
    rail.onResult(REFUSAL)
    await settle()

    const [message] = rail.messages()
    expect(message.role).toBe('assistant')
    expect(message.text).toMatch(/Verified as admin@example\.com/i)
    // A DRAFT chip: its click fills the composer; it is not a `suggestions` entry, whose click sends.
    expect(message.draftSuggestions).toEqual(['Retry the step that needed verification'])
    expect(message.suggestions).toBeUndefined()
    expect(rail.messages()).toHaveLength(1)
  })

  it('cancelled or failed: nothing changes', async () => {
    verifying.run.mockResolvedValue(false)
    const rail = setup()
    rail.onResult(REFUSAL)
    await settle()
    expect(rail.messages()).toEqual([])
  })

  it('refused despite a credential of that level was sent: no dialog, a line saying it did not take effect', async () => {
    noteTurnCredential('gold')
    const rail = setup()
    rail.onResult(REFUSAL)
    await settle()
    expect(verifying.run).not.toHaveBeenCalled()
    const [message] = rail.messages()
    expect(message.text).toMatch(/did not take effect/i)
    expect(message.text).toContain('Deleting a composition')
    expect(message.draftSuggestions).toBeUndefined()
  })

  it('refused with a credential of a LOWER level sent: the dialog is right', async () => {
    verifying.run.mockResolvedValue(false)
    noteTurnCredential('silver')
    setup().onResult(REFUSAL)
    await settle()
    expect(verifying.run).toHaveBeenCalledTimes(1)
  })

  it('a second refusal while the dialog is open is the same ask', async () => {
    let finish: (value: boolean) => void = () => undefined
    verifying.run.mockImplementation(() => new Promise<boolean>((resolve) => { finish = resolve }))
    const rail = setup()
    rail.onResult(REFUSAL)
    rail.onResult(REFUSAL)
    await settle()
    expect(verifying.run).toHaveBeenCalledTimes(1)
    finish(false)
    await settle()
    rail.onResult(REFUSAL)
    await settle()
    expect(verifying.run).toHaveBeenCalledTimes(2)
  })
})
