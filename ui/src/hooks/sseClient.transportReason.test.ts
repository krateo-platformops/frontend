/**
 * A stream whose fetch REJECTS (refused connection, TLS fault, CORS block) used to log nothing from the client, and
 * the subscribers' own onError can only say "Connection error". The client now says why, as its non-ok branch says
 * the status. Behaviour is otherwise unchanged: the subscribers hear it and the retry still runs.
 */
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest'

import { __resetSseConnections, subscribeSse } from './signedInSseClient'

vi.mock('../utils/sessionResume', () => ({ raiseSessionExpired: () => new Promise<string>(() => undefined) }))
vi.mock('../utils/getAccessToken', () => ({ getAccessToken: () => 'tok-1', onAccessTokenInvalidated: () => () => undefined }))

let attempts = 0
let logged: MockInstance<typeof console.error>

beforeEach(() => {
  attempts = 0
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.stubGlobal('fetch', () => {
    attempts += 1
    return Promise.reject(new TypeError('Failed to fetch'))
  })
})
afterEach(() => {
  __resetSseConnections()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  logged.mockRestore()
})

describe('sseClient: a transport fault says why', () => {
  it('logs the rejection\'s name and message, tells the subscribers, and still retries', async () => {
    let errors = 0
    subscribeSse('u', 't', { onError: () => { errors += 1 }, onMessage: () => undefined })
    await vi.advanceTimersByTimeAsync(0)
    expect(errors).toBe(1)
    expect(logged).toHaveBeenCalledWith('[SSE] Connection error: TypeError: Failed to fetch')
    // The first backoff step is 1 s +/- 25 %: a second attempt is made, and it says why too.
    await vi.advanceTimersByTimeAsync(1300)
    expect(attempts).toBe(2)
    expect(logged).toHaveBeenCalledTimes(2)
  })

  it('stays silent about an abort the client caused itself', async () => {
    subscribeSse('u', 't', { onMessage: () => undefined })
    await vi.advanceTimersByTimeAsync(0)
    logged.mockClear()
    __resetSseConnections()
    await vi.advanceTimersByTimeAsync(2000)
    expect(logged).not.toHaveBeenCalled()
  })
})
