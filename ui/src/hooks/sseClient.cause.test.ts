/**
 * The shared stream's 401 says WHY, as a read or a write does: a sign-in ended from another device is answered 401 with the Status cause SessionEnded, and the
 * dialog the stream raises is given that cause, so it says the sign-in ended and not that it expired. No reason in the answer (no body, a body that is not JSON,
 * a Status without a reason) raises it as it always was.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { __resetSseConnections, subscribeSse } from './signedInSseClient'

const resume = vi.hoisted(() => ({ causes: [] as unknown[] }))

vi.mock('../utils/sessionResume', () => ({
  raiseSessionExpired: (cause?: unknown) => {
    resume.causes.push(cause)

    return new Promise<string>(() => undefined)
  },
}))

vi.mock('../utils/getAccessToken', () => ({
  getAccessToken: () => 'tok-123',
  onAccessTokenInvalidated: () => () => undefined,
}))

const refusedWith = (body: string) => ({ body: {}, json: () => Promise.resolve(JSON.parse(body)), ok: false, status: 401, statusText: 'Unauthorized' }) as unknown as Response

const settle = async () => {
  for (let turn = 0; turn < 5; turn += 1) {
    // eslint-disable-next-line no-await-in-loop -- draining turns is inherently sequential
    await new Promise<void>((done) => { setTimeout(done, 0) })
  }
}

const raiseWith = async (body: string) => {
  vi.stubGlobal('fetch', () => Promise.resolve(refusedWith(body)))
  subscribeSse('u', 't', { onMessage: () => undefined })
  await settle()

  return resume.causes
}

describe('the shared stream: the cause of a 401', () => {
  beforeEach(() => { resume.causes = [] })
  afterEach(() => {
    __resetSseConnections()
    vi.unstubAllGlobals()
  })

  it('gives the dialog the cause SessionEnded', async () => {
    const causes = await raiseWith(JSON.stringify({ code: 401, details: { causes: [{ message: 'ended', reason: 'SessionEnded' }] }, kind: 'Status', status: 'Failure' }))
    expect(causes).toEqual([{ action: 'reauthenticate', reason: 'SessionEnded' }])
  })

  it.each([
    ['no body at all', ''],
    ['a body that is not JSON', 'upstream says no'],
    ['a Status without a reason', JSON.stringify({ code: 401, kind: 'Status', status: 'Failure' })],
  ])('%s: the dialog is raised as it always was, with no cause', async (_name, body) => {
    const causes = await raiseWith(body)
    expect(causes).toEqual([undefined])
  })
})
