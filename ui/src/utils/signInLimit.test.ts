// @vitest-environment jsdom
/**
 * A sign-in read that never ends must end: the shared limit aborts it, and a slow one is told apart from a dead one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SIGN_IN_LIMIT_MS, SignInTimedOut, withLimit } from './signInLimit'
import { fetchStrategies, strategiesFailureFrom } from './strategies'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('withLimit', () => {
  it('rejects with SignInTimedOut and aborts the signal when nothing answers, even if run ignores the signal', async () => {
    let seen: AbortSignal | undefined
    const outcome = withLimit((signal) => {
      seen = signal
      return new Promise<never>(() => undefined)
    }).catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(SIGN_IN_LIMIT_MS - 1)
    expect(seen?.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(await outcome).toBeInstanceOf(SignInTimedOut)
    expect(seen?.aborted).toBe(true)
  })

  it('an answer inside the limit is returned and the timer is cleared', async () => {
    const value = withLimit(() => Promise.resolve('ok'))
    await expect(value).resolves.toBe('ok')
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('fetchStrategies against an authn that never answers', () => {
  it('reads as an unreachable service after the limit, and the request was aborted', async () => {
    let signal: AbortSignal | undefined
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => {
      signal = init?.signal ?? undefined
      return new Promise<Response>(() => undefined)
    }))
    const outcome = fetchStrategies('http://authn.test/strategies').catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(SIGN_IN_LIMIT_MS)
    expect(strategiesFailureFrom(await outcome)).toEqual({ kind: 'unreachable' })
    expect(signal?.aborted).toBe(true)
  })

  it('an answer whose body stalls is no answer either', async () => {
    const stalled = { json: () => new Promise<never>(() => undefined), ok: true, status: 200 }
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(stalled)))
    const outcome = fetchStrategies('http://authn.test/strategies').catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(SIGN_IN_LIMIT_MS)
    expect(strategiesFailureFrom(await outcome)).toEqual({ kind: 'unreachable' })
  })
})
