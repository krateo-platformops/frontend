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

import type { AgentikoMessage } from './types'
import { useRailStepUp } from './useRailStepUp'

const verifying = vi.hoisted(() => ({ run: vi.fn() }))
vi.mock('../../stepup/verifyConfirm', () => ({ runVerifyingConfirm: verifying.run }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ modal: { confirm: vi.fn() } }) }))
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } } }) }))

const REFUSAL = 'tool failed: denied request: krateo:step-up-required acr=gold capability=composition.delete; Deleting a composition'

const setup = () => {
  let messages: AgentikoMessage[] = []
  const setMessages = vi.fn((updater: (previous: AgentikoMessage[]) => AgentikoMessage[]) => { messages = updater(messages) })
  const { result } = renderHook(() => useRailStepUp(setMessages, () => 'id-1'))
  return { messages: () => messages, onResult: result.current, setMessages }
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
})
afterEach(() => { clearStepUpCredentials() })

describe('useRailStepUp', () => {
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
    expect(rail.setMessages).not.toHaveBeenCalled()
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
    expect(message.suggestions).toEqual(['Retry the step that needed verification'])
    // Only a transcript entry: nothing here sends a turn. The suggestion is sent by the person's click on it.
    expect(rail.setMessages).toHaveBeenCalledTimes(1)
  })

  it('cancelled or failed: nothing changes', async () => {
    verifying.run.mockResolvedValue(false)
    const rail = setup()
    rail.onResult(REFUSAL)
    await settle()
    expect(rail.setMessages).not.toHaveBeenCalled()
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
