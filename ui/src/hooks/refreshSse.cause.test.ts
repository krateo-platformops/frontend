/**
 * The refresh stream's 401 says WHY, as a read or a write does. A sign-in ended from another device is answered 401 SessionEnded; the dialog the stream raises must
 * be given that cause and say the sign-in ended, never that it expired. No reason in the answer (no body, a body that is not JSON, a Status without a reason) raises
 * it as it always was.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { __resetSessionEnding } from '../utils/sessionEnding'

import { RefreshManager, __resetRefreshEntries, refreshManager, type RefreshCoords } from './refreshSse'

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>

afterEach(() => {
  __resetRefreshEntries()
  __resetSessionEnding()
  refreshManager.reset()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const coords: RefreshCoords = { class: 'widgets', group: 'g', name: 'n1', namespace: 'ns', resource: 'r', version: 'v1' }
const ended = JSON.stringify({ code: 401, details: { causes: [{ message: 'ended', reason: 'SessionEnded' }] }, kind: 'Status', status: 'Failure' })

const refusedWith = (body: string): Response => ({ body: null, json: () => Promise.resolve(JSON.parse(body)), ok: false, status: 401 }) as unknown as Response

const raiseWith = async (body: string) => {
  vi.useFakeTimers()
  const resume = vi.fn((_cause?: unknown) => Promise.resolve('logout' as const))
  vi.stubGlobal('fetch', vi.fn<FetchFn>(() => Promise.resolve(refusedWith(body))))
  const mgr = new RefreshManager()
  mgr.configure('https://portal.example/content', { getAccessToken: () => 'test-token', resume })
  mgr.arm('w1', coords, 'k1', vi.fn())
  await vi.advanceTimersByTimeAsync(500)
  mgr.reset()

  return resume
}

describe('refresh stream: the cause of a 401', () => {
  it('passes SessionEnded to the resume', async () => {
    const resume = await raiseWith(ended)
    expect(resume).toHaveBeenCalledTimes(1)
    expect(resume.mock.calls[0]?.[0]).toEqual({ action: 'reauthenticate', reason: 'SessionEnded' })
  })

  it.each([
    ['a body that is not JSON', 'upstream says no'],
    ['a Status without a reason', JSON.stringify({ code: 401, kind: 'Status', status: 'Failure' })],
  ])('%s: the resume is raised with no cause', async (_name, body) => {
    const resume = await raiseWith(body)
    expect(resume).toHaveBeenCalledTimes(1)
    expect(resume.mock.calls[0]?.[0]).toBeUndefined()
  })
})
