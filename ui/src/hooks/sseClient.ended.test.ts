/**
 * How the notifications stream behaves when the service answers a sign-in that was ended elsewhere, and when it cannot say.
 *  - 503 (the check cannot be made) is a transport fault: it is retried with growing pauses and never raises the sign-in dialog.
 *  - A 401 SessionEnded raises the dialog with its cause; a stream that was open and ends reconnects, is refused the same way, and does not loop: nothing is
 *    opened with the dead token while the dialog is up, and nothing at all once the person chose to leave.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { __resetSseConnections, subscribeSse } from './signedInSseClient'

const dialog = vi.hoisted(() => ({ causes: [] as unknown[], settle: [] as ((outcome: string) => void)[] }))

vi.mock('../utils/sessionResume', () => ({
  raiseSessionExpired: (cause?: unknown) => {
    dialog.causes.push(cause)

    return new Promise<string>((done) => { dialog.settle.push(done) })
  },
}))

vi.mock('../utils/getAccessToken', () => ({
  getAccessToken: () => 'tok-123',
  onAccessTokenInvalidated: () => () => undefined,
}))

const ENDED = JSON.stringify({ code: 401, details: { causes: [{ message: 'ended', reason: 'SessionEnded' }] }, kind: 'Status', status: 'Failure' })
const refused = (status: number, body: string) => ({ body: {}, json: () => Promise.resolve(JSON.parse(body)), ok: false, status, statusText: String(status) }) as unknown as Response

/** An open stream that says nothing until `end()`, then ends without an error. */
const openStream = () => {
  let end = () => undefined as void
  const finished = new Promise<{ done: true; value: undefined }>((done) => { end = () => done({ done: true, value: undefined }) })

  return { end, response: { body: { getReader: () => ({ read: () => finished }) }, headers: new Headers(), ok: true, status: 200 } as unknown as Response }
}

const settle = async () => {
  for (let turn = 0; turn < 3; turn += 1) {
    // eslint-disable-next-line no-await-in-loop -- draining turns is inherently sequential
    await vi.advanceTimersByTimeAsync(0)
  }
}
const noop = () => undefined

beforeEach(() => {
  // Only the clock the backoff reads is faked: the client's own opens still run as microtasks.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  dialog.causes = []
  dialog.settle = []
})
afterEach(() => {
  __resetSseConnections()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('503: the check cannot be made', () => {
  it('is retried with growing pauses, is heard as an error, and never raises the sign-in dialog', async () => {
    const times: number[] = []
    vi.stubGlobal('fetch', () => {
      times.push(Date.now())

      return Promise.resolve(refused(503, '{}'))
    })
    let errors = 0
    subscribeSse('u', 't', { onError: () => { errors += 1 }, onMessage: noop })
    await settle()
    for (let second = 0; second < 40; second += 1) {
      // eslint-disable-next-line no-await-in-loop -- the clock is advanced in order
      await vi.advanceTimersByTimeAsync(1000)
    }

    expect(times.length).toBeGreaterThanOrEqual(5)
    const gaps = times.slice(1).map((time, index) => time - times[index])
    expect(gaps.slice(0, 4).every((gap, index) => index === 0 || gap > gaps[index - 1])).toBe(true)
    expect(errors).toBe(times.length)
    expect(dialog.causes).toEqual([])
  })
})

describe('401 SessionEnded', () => {
  it('raises the dialog with its cause; an open stream that ends reconnects, is refused the same way and is not reopened with the dead token', async () => {
    const second = openStream()
    const calls = { first: 0, second: 0 }
    vi.stubGlobal('fetch', (url: string) => {
      if (url === 'first') {
        calls.first += 1

        return Promise.resolve(refused(401, ENDED))
      }
      calls.second += 1

      return Promise.resolve(calls.second === 1 ? second.response : refused(401, ENDED))
    })
    subscribeSse('first', 't', { onMessage: noop })
    subscribeSse('second', 't', { onMessage: noop })
    await settle()
    expect(calls).toEqual({ first: 1, second: 1 })
    expect(dialog.causes).toEqual([{ action: 'reauthenticate', reason: 'SessionEnded' }])

    // The server ends the open stream (up to 30 s after the sign-out): it reconnects once, is refused, and that is the end of it.
    second.end()
    await vi.advanceTimersByTimeAsync(2000)
    expect(calls).toEqual({ first: 1, second: 2 })
    expect(dialog.causes).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(120_000)
    expect(calls).toEqual({ first: 1, second: 2 })

    // The person leaves instead of signing in again: nothing is opened afterwards, by either.
    dialog.settle.forEach((done) => { done('logout') })
    await vi.advanceTimersByTimeAsync(120_000)
    expect(calls).toEqual({ first: 1, second: 2 })
  })
})
