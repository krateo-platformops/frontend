/**
 * runRestSet `beforeSend`: the caller's last look, after the confirmation (and the second-factor check) and before the first op.
 *   - it is called once, after the confirm and before any request;
 *   - `false` ends the set like a declined confirm: nothing is sent, loading is switched off, `null` is returned;
 *   - not called for a declined confirm;
 *   - absent: the set runs as it always has.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { runRestSet, type RunRestSetContext, type WriteOp } from './runRestSet'

const OPS: WriteOp[] = [
  { path: '/call?resource=things&name=a', payload: { metadata: { name: 'a' } }, verb: 'POST' },
  { path: '/call?resource=things&name=b', payload: { metadata: { name: 'b' } }, verb: 'POST' },
]

const makeCtx = (over: Partial<RunRestSetContext> = {}): RunRestSetContext => ({
  apiBaseUrl: 'http://sp',
  confirm: vi.fn(() => Promise.resolve(true)),
  getAccessToken: vi.fn(() => 'tok'),
  invalidateQueries: vi.fn(() => Promise.resolve()),
  message: { destroy: vi.fn() } as unknown as RunRestSetContext['message'],
  notification: { error: vi.fn(), success: vi.fn() } as unknown as RunRestSetContext['notification'],
  provenanceEnabled: false,
  registerCleanup: vi.fn(),
  setLoading: vi.fn(),
  supportsCallProvenance: () => Promise.resolve(false),
  ...over,
})
/** A confirm / check that does something first (one statement a line), then says yes. */
const yesAfter = (act: () => unknown) => vi.fn(async () => {
  await Promise.resolve(act())

  return true
})
const ok = (): Response => ({ ok: true, status: 201, text: () => Promise.resolve('{}') } as unknown as Response)

afterEach(() => { vi.unstubAllGlobals() })

describe('runRestSet beforeSend', () => {
  it('is called once, after the confirm and before the first request', async () => {
    const order: string[] = []
    vi.stubGlobal('fetch', vi.fn(() => {
      order.push('fetch')

      return Promise.resolve(ok())
    }))
    const ctx = makeCtx({ confirm: yesAfter(() => order.push('confirm')) })

    const results = await runRestSet(OPS, ctx, undefined, { beforeSend: yesAfter(() => order.push('beforeSend')) })

    expect(order).toEqual(['confirm', 'beforeSend', 'fetch', 'fetch'])
    expect(results).toHaveLength(2)
  })

  it('false: nothing is sent, loading is switched off, null is returned', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(ok()))
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx()

    const results = await runRestSet(OPS, ctx, undefined, { beforeSend: () => Promise.resolve(false), onConfirmed: vi.fn() })

    expect(results).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.setLoading).toHaveBeenLastCalledWith(false)
    expect(ctx.notification.success).not.toHaveBeenCalled()
  })

  it('false: onConfirmed is not called either (the person did not commit to anything that was sent)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(ok())))
    const onConfirmed = vi.fn()

    await runRestSet(OPS, makeCtx(), undefined, { beforeSend: () => Promise.resolve(false), onConfirmed })

    expect(onConfirmed).not.toHaveBeenCalled()
  })

  it('a declined confirm never calls it', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(ok())))
    const beforeSend = vi.fn(() => Promise.resolve(true))

    await runRestSet(OPS, makeCtx({ confirm: vi.fn(() => Promise.resolve(false)) }), undefined, { beforeSend })

    expect(beforeSend).not.toHaveBeenCalled()
  })

  it('absent: the set runs as before', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(ok()))
    vi.stubGlobal('fetch', fetchMock)

    const results = await runRestSet(OPS, makeCtx())

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(results).toHaveLength(2)
  })
})
