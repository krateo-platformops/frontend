/**
 * A write-set that succeeds says what the action says: its own `successMessage` (a literal, or a `${…}` read like a single
 * write's, over the submitted values as `.json` and the last answer as `.response`). Without one the set's own sentence
 * stays, as before. A set that stopped on a failure never shows a success sentence at all.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { JqEvaluationError } from '../utils/jq-expression'

import { runRestSet, type RunRestSetContext, type WriteOp } from './runRestSet'

const makeCtx = (resolveJq?: RunRestSetContext['resolveJq']): RunRestSetContext => ({
  apiBaseUrl: 'http://sp',
  confirm: vi.fn(() => Promise.resolve(true)),
  getAccessToken: vi.fn(() => 'tok'),
  invalidateQueries: vi.fn(() => Promise.resolve()),
  message: { destroy: vi.fn() } as unknown as RunRestSetContext['message'],
  notification: { error: vi.fn(), success: vi.fn() } as unknown as RunRestSetContext['notification'],
  provenanceEnabled: false,
  registerCleanup: vi.fn(),
  resolveJq: resolveJq ?? vi.fn((expression: string) => Promise.resolve(expression)),
  setLoading: vi.fn(),
  supportsCallProvenance: () => Promise.resolve(false),
})

const answered = (name: string): Response => ({ ok: true, status: 201, text: () => Promise.resolve(JSON.stringify({ metadata: { name, namespace: 'demo' } })) } as unknown as Response)
const refused = (): Response => ({ ok: false, status: 403, text: () => Promise.resolve(JSON.stringify({ message: 'forbidden', reason: 'Forbidden' })) } as unknown as Response)

const two: WriteOp[] = [
  { path: '/apis/rbac.authorization.k8s.io/v1/namespaces/demo/roles', payload: { kind: 'Role' }, verb: 'POST' },
  { path: '/apis/rbac.authorization.k8s.io/v1/namespaces/demo/rolebindings', payload: { kind: 'RoleBinding' }, verb: 'POST' },
]

afterEach(() => { vi.unstubAllGlobals() })

const successShown = (ctx: RunRestSetContext): { description: unknown; message: unknown } => (ctx.notification.success as ReturnType<typeof vi.fn>).mock.calls[0][0] as { description: unknown; message: unknown }

describe('runRestSet — the action\'s own success message', () => {
  it('without one, the set\'s own sentence, as before', async () => {
    vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(answered(String(url)))))
    const ctx = makeCtx()
    await runRestSet(two, ctx)
    expect(successShown(ctx)).toEqual({ description: 'All 2 steps done, in order.', message: 'The change was made' })
  })

  it('with a plain one, that text is the description (the title stays)', async () => {
    vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(answered(String(url)))))
    const ctx = makeCtx()
    await runRestSet(two, ctx, undefined, { successMessage: { json: {}, text: 'Shared. It takes effect within a few seconds.' } })
    expect(successShown(ctx)).toEqual({ description: 'Shared. It takes effect within a few seconds.', message: 'The change was made' })
    expect(ctx.resolveJq).not.toHaveBeenCalled()
  })

  it(`with a \${…} one, it is read over the submitted values as .json and the last answer as .response`, async () => {
    vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(answered(String(url).includes('rolebindings') ? 'the-binding' : 'the-role'))))
    const resolveJq = vi.fn((_expression: string, _input?: unknown) => Promise.resolve('Shared demo-app-1 with test-user-b.'))
    const ctx = makeCtx(resolveJq)
    await runRestSet(two, ctx, undefined, { successMessage: { json: { subjectName: 'test-user-b' }, text: `\${ "Shared " + .json.subjectName }` } })
    expect(resolveJq).toHaveBeenCalledTimes(1)
    const [expression, input] = resolveJq.mock.calls[0] as [string, { json: Record<string, unknown>; response: { metadata: { name: string } } }]
    expect(expression).toBe(`\${ "Shared " + .json.subjectName }`)
    expect(input.json).toEqual({ subjectName: 'test-user-b' })
    expect(input.response.metadata.name).toBe('the-binding')
    expect(successShown(ctx).description).toBe('Shared demo-app-1 with test-user-b.')
  })

  it(`a \${…} that cannot be evaluated falls back to the set's own sentence (the writes were made)`, async () => {
    vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(answered(String(url)))))
    const ctx = makeCtx(vi.fn(() => Promise.reject(new JqEvaluationError('x', new Error('boom')))))
    await runRestSet(two, ctx, undefined, { successMessage: { json: {}, text: `\${ .nope }` } })
    expect(successShown(ctx).description).toBe('All 2 steps done, in order.')
  })

  it('a failure in the middle never shows the success sentence, the action\'s own or the set\'s', async () => {
    let calls = 0
    vi.stubGlobal('fetch', vi.fn(() => {
      calls += 1
      return Promise.resolve(calls === 1 ? answered('the-role') : refused())
    }))
    const ctx = makeCtx()
    await runRestSet(two, ctx, undefined, { successMessage: { json: {}, text: 'Shared.' } })
    expect(ctx.notification.success).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    expect(JSON.stringify((ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls[0][0])).not.toContain('Shared.')
  })
})
