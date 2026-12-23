// @vitest-environment jsdom
/**
 * A set of writes that is running when the signed-in person changes. The token is read for each op (a long set needs a fresh one),
 * so after another person signs in the rest of the set would be written under their name. It stops at the person: the next op is
 * not sent, and the result says what was applied and what was not. The same person signing in again changes nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { runRestSet, type RunRestSetContext, type WriteOp } from './runRestSet'

const OPS: WriteOp[] = [
  { path: '/apis/core.krateo.io/v1alpha1/namespaces/demo/compositiondefinitions', payload: { metadata: { name: 'my-def', namespace: 'demo' } }, verb: 'POST' },
  { path: '/api/v1/namespaces/demo/configmaps/my-config', payload: { data: { key: 'value' } }, verb: 'PATCH' },
  { path: '/api/v1/namespaces/demo/configmaps/doomed', verb: 'DELETE' },
]

const signIn = (username: string, accessToken: string): void => {
  localStorage.setItem('K_user', JSON.stringify({ accessToken, user: { username } }))
}

const makeCtx = (over: Partial<RunRestSetContext> = {}): RunRestSetContext => ({
  apiBaseUrl: 'http://sp',
  confirm: vi.fn(() => Promise.resolve(true)),
  getAccessToken: vi.fn(() => (JSON.parse(localStorage.getItem('K_user') ?? '{}') as { accessToken?: string }).accessToken ?? ''),
  invalidateQueries: vi.fn(() => Promise.resolve()),
  message: { destroy: vi.fn() } as unknown as RunRestSetContext['message'],
  notification: { error: vi.fn(), success: vi.fn() } as unknown as RunRestSetContext['notification'],
  provenanceEnabled: false,
  registerCleanup: vi.fn(),
  setLoading: vi.fn(),
  supportsCallProvenance: () => Promise.resolve(false),
  ...over,
})

const ok = (status = 200): Response => ({ ok: true, status, text: () => Promise.resolve('{}') } as unknown as Response)

beforeEach(() => { localStorage.clear() })
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('runRestSet: the person changes while the set runs', () => {
  it('the same person signing in again in the middle: the set finishes, each op with the token of its moment', async () => {
    signIn('ada', 'tok-1')
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => { signIn('ada', 'tok-2'); return Promise.resolve(ok(201)) })
      .mockResolvedValue(ok())
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx()

    const results = await runRestSet(OPS, ctx)

    expect(results?.map((result) => result.ok)).toEqual([true, true, true])
    expect(fetchMock).toHaveBeenCalledTimes(3)
    const tokens = fetchMock.mock.calls.map(([, init]) => (init as { headers: Record<string, string> }).headers.Authorization)
    expect(tokens).toEqual(['Bearer tok-1', 'Bearer tok-2', 'Bearer tok-2'])
    expect(ctx.notification.success).toHaveBeenCalledTimes(1)
  })

  it('another person signing in in the middle: the next op is not sent, and the result says what was applied and what was not', async () => {
    signIn('ada', 'tok-ada')
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => { signIn('bob', 'tok-bob'); return Promise.resolve(ok(201)) })
      .mockResolvedValue(ok())
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx()

    const results = await runRestSet(OPS, ctx)

    // Only the first op went, and as the person who began the set.
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect((fetchMock.mock.calls[0][1] as { headers: Record<string, string> }).headers.Authorization).toBe('Bearer tok-ada')
    expect(results?.map((result) => [result.index, result.ok])).toEqual([[0, true], [1, false]])
    expect(ctx.notification.success).not.toHaveBeenCalled()
    const [shown] = (ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls[0] as [{ description: string; message: string }]
    expect(shown.message).toBe('The change was only partly made')
    expect(shown.description).toBe('Change 2 of 3 wasn’t sent: someone else signed in on this browser. 1 change was already made and is not undone. The last change was not made either.')
  })

  it('another person signing in while the confirmation is open: nothing is sent', async () => {
    signIn('ada', 'tok-ada')
    const fetchMock = vi.fn(() => Promise.resolve(ok()))
    vi.stubGlobal('fetch', fetchMock)
    const confirm = vi.fn(() => {
      signIn('bob', 'tok-bob')
      return Promise.resolve(true)
    })
    const ctx = makeCtx({ confirm })

    const results = await runRestSet(OPS, ctx)

    expect(fetchMock).not.toHaveBeenCalled()
    expect(results?.map((result) => result.ok)).toEqual([false])
    const [shown] = (ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls[0] as [{ description: string; message: string }]
    expect(shown.message).toBe('The change was not made')
    expect(shown.description).toBe('Change 1 of 3 wasn’t sent: someone else signed in on this browser. Nothing was changed. The other 2 changes were not made either.')
  })

  it('the person signing out in the middle stops the set too', async () => {
    signIn('ada', 'tok-ada')
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => { localStorage.removeItem('K_user'); return Promise.resolve(ok(201)) })
      .mockResolvedValue(ok())
    vi.stubGlobal('fetch', fetchMock)

    const results = await runRestSet(OPS, makeCtx())

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(results?.map((result) => result.ok)).toEqual([true, false])
  })
})
