/**
 * The click on Sign out: every live stream of the tab is closed by the tab itself, none is reopened (not by the retry, not by a
 * credential change, not by a late subscribe), and a 401 that the end draws raises no "session expired" dialog.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { __resetSessionEnding, beginSessionEnding } from '../utils/sessionEnding'

import { __resetSseConnections, subscribeSse } from './signedInSseClient'

const resume = vi.hoisted(() => ({ raises: 0 }))
vi.mock('../utils/sessionResume', () => ({
  raiseSessionExpired: () => {
    resume.raises += 1

    return new Promise<string>(() => undefined)
  },
}))
vi.mock('../utils/getAccessToken', () => ({ getAccessToken: () => 'tok', onAccessTokenInvalidated: () => () => undefined }))

const opened: { signal: AbortSignal | null | undefined }[] = []
let status = 200
const settle = async () => {
  for (let turn = 0; turn < 5; turn += 1) {
    // eslint-disable-next-line no-await-in-loop -- draining turns is sequential
    await new Promise<void>((resolve) => { setTimeout(resolve, 0) })
  }
}

beforeEach(() => {
  status = 200
  opened.length = 0
  resume.raises = 0
  vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
    opened.push({ signal: init.signal })

    return Promise.resolve({
      body: { getReader: () => ({ read: () => new Promise<never>(() => undefined) }) },
      headers: new Headers(),
      ok: status === 200,
      status,
      statusText: '',
    } as unknown as Response)
  })
})
afterEach(() => {
  __resetSseConnections()
  __resetSessionEnding()
  vi.unstubAllGlobals()
})

describe('sseClient and Sign out', () => {
  it('closes the open stream at the click and opens no other for a later subscriber', async () => {
    subscribeSse('u', 't', { onMessage: () => undefined })
    await settle()
    expect(opened).toHaveLength(1)
    expect(opened[0].signal?.aborted).toBe(false)

    beginSessionEnding()
    expect(opened[0].signal?.aborted).toBe(true)

    subscribeSse('u2', 't', { onMessage: () => undefined })
    await settle()
    expect(opened).toHaveLength(1)
  })

  it('a 401 on the stream while the end is under way raises no session-expired dialog', async () => {
    status = 401
    beginSessionEnding()
    subscribeSse('u', 't', { onMessage: () => undefined })
    await settle()
    expect(resume.raises).toBe(0)
  })

  it('control: the same 401 with no sign-out under way raises the dialog', async () => {
    status = 401
    subscribeSse('u', 't', { onMessage: () => undefined })
    await settle()
    expect(resume.raises).toBe(1)
  })
})
