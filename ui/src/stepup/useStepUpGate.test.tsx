// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { clearStepUpCredentials, holdCredential } from './stepUpCredential'
import type * as StepUpFlow from './stepUpFlow'
import { dismissStepUpNotice, getStepUpNotice, useStepUpNotice } from './stepUpNotice'
import { clearResume, pendingResume } from './stepUpPending'
import { signIn } from './testSupport'
import { useStepUpGate } from './useStepUpGate'

const confirmSpy = vi.fn()
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ modal: { confirm: confirmSpy } }) }))

const started = vi.fn(() => Promise.resolve(true))
vi.mock('./stepUpFlow', async (importOriginal) => ({
  ...(await importOriginal<typeof StepUpFlow>()),
  startStepUp: (...args: unknown[]) => (started as (...rest: unknown[]) => Promise<boolean>)(...args),
}))

const OIDC = {
  extensions: {
    authCodeURL: 'https://idp.example.com/auth',
    redirectURL: 'https://portal.example.com/auth',
    stepUpAcrValues: 'gold silver',
    stepUpAuthCodeURL: 'https://idp.example.com/auth?acr_values=gold+silver',
    stepUpPath: '/oidc/stepup',
  },
  kind: 'oidc',
  name: 'idp',
  path: '/oidc/login',
}
const action = { actionId: 'approve', rowDigest: 'a'.repeat(64), widget: 'Table:krateo-system/requests' }
const config = { apiBaseUrl: 'https://snowplow.example.com', authnBase: 'https://authn.example.com', gatedPath: '/p', getAccessToken: () => 't' }

/** The dialog answers the way the test says. */
const answers = (ok: boolean) => confirmSpy.mockImplementation((props: { onOk: () => void; onCancel: () => void }) => {
  if (ok) {
    props.onOk()
  } else {
    props.onCancel()
  }
  return { destroy: vi.fn() }
})

describe('the step-up gate\'s require()', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    clearStepUpCredentials()
    clearResume()
    dismissStepUpNotice()
    confirmSpy.mockReset()
    started.mockClear()
    signIn('admin@example.com')
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify([OIDC]), { status: 200 }))))
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  const gate = () => renderHook(() => useStepUpGate(config)).result.current

  it('asks first; Cancel goes nowhere and saves nothing', async () => {
    answers(false)
    await gate().require({ acr: 'gold', action, label: 'Approving an access request' })
    expect(confirmSpy).toHaveBeenCalledTimes(1)
    expect(started).not.toHaveBeenCalled()
    expect(sessionStorage.length).toBe(0)
  })

  it('Continue goes to the provider with the level, the action to reopen, and this page to return to', async () => {
    answers(true)
    window.history.replaceState(null, '', '/access-requests?tab=waiting')
    await gate().require({ acr: 'gold', action })
    expect(started).toHaveBeenCalledWith(
      expect.objectContaining({ ok: true, path: '/oidc/stepup' }),
      { acr: 'gold', action, returnTo: '/access-requests?tab=waiting' },
    )
  })

  it('with no level named (a bare 401) it takes the first the sign-in method advertises', async () => {
    answers(true)
    await gate().require({ action })
    expect(started.mock.calls[0]).toEqual([expect.anything(), expect.objectContaining({ acr: 'gold' })])
  })

  it('a sign-in with no step-up shows the dead end and never asks', async () => {
    signIn('admin@example.com', { kind: 'basic' })
    answers(true)
    const shown = renderHook(() => useStepUpNotice())
    await gate().require({ acr: 'gold', action })
    expect(confirmSpy).not.toHaveBeenCalled()
    expect(started).not.toHaveBeenCalled()
    expect(shown.result.current?.kind).toBe('not-configured')
  })

  it('a verification already held for that level reopens the action in place: no prompt, no trip', async () => {
    holdCredential({ acr: 'gold', expiresAt: Date.now() + 600_000, token: 't', username: 'admin@example.com' })
    await gate().require({ acr: 'gold', action })
    expect(confirmSpy).not.toHaveBeenCalled()
    expect(started).not.toHaveBeenCalled()
    expect(pendingResume()).toEqual({ acr: 'gold', action })
  })

  it('an action that cannot be reopened still goes to verify (the credential is kept for the next try)', async () => {
    answers(true)
    await gate().require({ acr: 'gold', action: null })
    expect(started).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ action: null }))
  })

  it('when the verification ran out the dialog says when', async () => {
    answers(false)
    await gate().require({ acr: 'gold', action, expiredAt: new Date(2026, 11, 9, 15, 2).getTime() })
    expect((confirmSpy.mock.calls[0][0] as { content: string }).content).toMatch(/^Your verification ran out at /)
  })

  describe('silence on the "verification required" prompt', () => {
    beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }) })
    afterEach(() => { vi.useRealTimers() })
    /** The prompt stays unanswered: antd's confirm returns and nobody clicks. */
    const silent = () => confirmSpy.mockImplementation(() => ({ destroy: vi.fn() }))
    const waitFiveMinutes = async (pending: Promise<void>) => {
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000 + 10)
      await pending
    }

    it('says so until closed, naming the action, and nothing was started', async () => {
      silent()
      await waitFiveMinutes(gate().require({ acr: 'gold', action, label: 'Approving an access request' }))
      const notice = getStepUpNotice()
      expect(notice?.kind).toBe('failed')
      expect(notice?.title).toBe('You didn’t confirm in time')
      expect(notice?.text).toBe('Approving an access request: nothing was changed.')
      expect(started).not.toHaveBeenCalled()
    })

    it('never says "nothing was changed" when earlier ops of the set were already written', async () => {
      silent()
      await waitFiveMinutes(gate().require({ acr: 'gold', action, applied: 2, label: 'Approving an access request' }))
      expect(getStepUpNotice()?.text).toBe('2 earlier changes were already made. The rest was not sent.')
    })

    it('Cancel says nothing', async () => {
      answers(false)
      await gate().require({ acr: 'gold', action, label: 'Approving an access request' })
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000)
      expect(getStepUpNotice()).toBeNull()
    })

    it('Continue says nothing', async () => {
      answers(true)
      await gate().require({ acr: 'gold', action, label: 'Approving an access request' })
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000)
      expect(getStepUpNotice()).toBeNull()
    })
  })
})
