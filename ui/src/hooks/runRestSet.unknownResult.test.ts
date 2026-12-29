/** What a failed write says by the answer it got: a refusal (4xx) is in the op's own words; a 5xx or no answer is an unknown result. */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { t } from '../i18n'

import { runRestSet, type RunRestSetContext, type WriteOp } from './runRestSet'

const OP: WriteOp = {
  onError: { errorMessageCases: [{ fallback: 'Nothing was removed.', key: 'app.test.not-in-the-catalog', status: '4xx' }] },
  path: '/api/v1/namespaces/demo/configmaps/x',
  verb: 'DELETE',
}

const run = async (fetchImpl: () => Promise<Response>, op: WriteOp = OP) => {
  vi.stubGlobal('fetch', vi.fn(fetchImpl))
  const error = vi.fn()
  const ctx: RunRestSetContext = {
    apiBaseUrl: 'http://sp',
    confirm: () => Promise.resolve(true),
    getAccessToken: () => 'tok',
    invalidateQueries: vi.fn(() => Promise.resolve()),
    message: { destroy: vi.fn() } as unknown as RunRestSetContext['message'],
    notification: { error, success: vi.fn() } as unknown as RunRestSetContext['notification'],
    provenanceEnabled: false,
    registerCleanup: vi.fn(),
    resolveJq: () => Promise.resolve(undefined),
    setLoading: vi.fn(),
    supportsCallProvenance: () => Promise.resolve(false),
  }
  await runRestSet([op], ctx)
  return { ctx, shown: error.mock.calls[0][0] as { description: unknown; message: string } }
}

const answer = (status: number, reason: string) => () =>
  Promise.resolve({ ok: false, status, text: () => Promise.resolve(JSON.stringify({ code: status, kind: 'Status', message: 'server words', reason })) } as unknown as Response)

afterEach(() => { vi.unstubAllGlobals() })

describe('a failed write, by the answer it got', () => {
  it.each([[403, 'Forbidden'], [409, 'Conflict']])('%i says the words of the op', async (status, reason) => {
    const { shown } = await run(answer(status, reason))
    expect(shown).toEqual({ description: 'Nothing was removed.', message: t('app.common.actions.set.not-applied') })
  })

  it('500 says the result is unknown, and reads the page again', async () => {
    const { ctx, shown } = await run(answer(500, 'InternalError'))
    expect(shown).toEqual({ description: t('app.common.actions.set.unknown-server'), message: t('app.common.actions.service.unknown-title') })
    expect(ctx.invalidateQueries).toHaveBeenCalled()
  })

  it('an op that words no refusal keeps the set’s own sentence', async () => {
    const { shown } = await run(answer(500, 'InternalError'), { ...OP, onError: undefined })
    expect(shown.message).toBe(t('app.common.actions.set.not-applied'))
  })

  it('no answer says the result is unknown, and reads the page again', async () => {
    const { ctx, shown } = await run(() => Promise.reject(new TypeError('Failed to fetch')))
    expect(shown).toEqual({ description: t('app.common.actions.service.unknown'), message: t('app.common.actions.service.unknown-title') })
    expect(ctx.invalidateQueries).toHaveBeenCalled()
  })
})
