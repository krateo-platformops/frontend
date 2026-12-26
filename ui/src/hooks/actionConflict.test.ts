import { describe, expect, it, vi } from 'vitest'

import { conflictApplies, repeatOnConflict, resourceVersionOf, withResourceVersion, type OnConflict } from './actionConflict'

// eslint-disable-next-line no-template-curly-in-string
const SAME = '${ (.shown.data | fromjson) == .current.data }'
const onConflict = (over: Partial<OnConflict> = {}): OnConflict => ({ reread: 'read', shown: { data: '{"a":"1"}' }, unchanged: SAME, ...over })
const payload = { data: { a: '2' }, metadata: { annotations: { keep: 'yes' }, resourceVersion: '5' } }
const current = (data: Record<string, string>, version = '9') => ({ data, metadata: { resourceVersion: version } })
// jq stand-in: the one comparison the tests use.
const evaluate = (_expression: string, extra: Record<string, unknown>) => {
  const { current: now, shown } = extra as { current: { data: unknown }; shown: { data: string } }
  return Promise.resolve(JSON.stringify(now.data) === shown.data)
}

describe('resourceVersionOf and withResourceVersion', () => {
  it('reads the version the write carries, and only a non-empty string counts', () => {
    expect(resourceVersionOf(payload)).toBe('5')
    expect(resourceVersionOf({ metadata: { resourceVersion: '' } })).toBeUndefined()
    expect(resourceVersionOf({ metadata: { resourceVersion: 5 } })).toBeUndefined()
    expect(resourceVersionOf({ data: {} })).toBeUndefined()
    expect(resourceVersionOf(null)).toBeUndefined()
  })

  it('puts the new version in place of the old one and changes nothing else, nor the input', () => {
    const copy = structuredClone(payload)
    expect(withResourceVersion(payload, '9')).toEqual({ ...payload, metadata: { annotations: { keep: 'yes' }, resourceVersion: '9' } })
    expect(payload).toEqual(copy)
  })
})

describe('conflictApplies', () => {
  it('needs the option, a 409 and a payload with a resourceVersion', () => {
    expect(conflictApplies(onConflict(), 409, payload)).toBe(true)
    expect(conflictApplies(undefined, 409, payload)).toBe(false)
    expect(conflictApplies(onConflict(), 422, payload)).toBe(false)
    expect(conflictApplies(onConflict(), 409, { data: {} })).toBe(false)
  })
})

describe('repeatOnConflict', () => {
  const run = (over: { current?: unknown; read?: () => Promise<unknown>; evaluate?: (expression: string, extra: Record<string, unknown>) => Promise<unknown>; conflict?: OnConflict }) => {
    const send = vi.fn((_body: unknown) => Promise.resolve('answer'))
    const result = repeatOnConflict({
      evaluate: over.evaluate ?? evaluate,
      onConflict: over.conflict ?? onConflict(),
      payload,
      readCurrent: over.read ?? (() => Promise.resolve('current' in over ? over.current : current({ a: '1' }))),
      send,
    })
    return { result, send }
  }

  it('sends once more, with the new resourceVersion, when nothing the page showed changed', async () => {
    const { result, send } = run({})
    expect(await result).toEqual({ kind: 'sent', sent: 'answer' })
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0][0]).toEqual({ ...payload, metadata: { annotations: { keep: 'yes' }, resourceVersion: '9' } })
  })

  it('stops, and sends nothing, when what the page showed changed', async () => {
    const { result, send } = run({ current: current({ a: 'other' }) })
    expect(await result).toEqual({ current: current({ a: 'other' }), kind: 'stopped', shown: { data: '{"a":"1"}' } })
    expect(send).not.toHaveBeenCalled()
  })

  it('stops when a key was ADDED meanwhile and the chart compares the whole map', async () => {
    const { result, send } = run({ current: current({ a: '1', b: 'new' }) })
    expect((await result).kind).toBe('stopped')
    expect(send).not.toHaveBeenCalled()
  })

  it('stops when the object cannot be read: refused, not an object, thrown', async () => {
    const runs = [{ current: null }, { current: 'text' }, { current: [] }, { read: () => Promise.reject(new Error('network')) }].map(run)
    const kinds = await Promise.all(runs.map(async ({ result }) => (await result).kind))
    expect(kinds).toEqual(['stopped', 'stopped', 'stopped', 'stopped'])
    for (const { send } of runs) { expect(send).not.toHaveBeenCalled() }
  })

  it('stops when the object read has no resourceVersion to send', async () => {
    const { result, send } = run({ current: { data: { a: '1' } } })
    expect((await result).kind).toBe('stopped')
    expect(send).not.toHaveBeenCalled()
  })

  it('stops when nothing was shown to compare with', async () => {
    const { result, send } = run({ conflict: onConflict({ shown: {} }) })
    expect((await result).kind).toBe('stopped')
    expect(send).not.toHaveBeenCalled()
  })

  it('counts only exactly `true`: false, another value, text, a failing expression and a non-expression all stop', async () => {
    const runs = [false, 'true', 1, null, undefined].map((answer) => run({ evaluate: () => Promise.resolve(answer) }))
    const kinds = await Promise.all(runs.map(async ({ result }) => (await result).kind))
    expect(kinds).toEqual(['stopped', 'stopped', 'stopped', 'stopped', 'stopped'])
    for (const { send } of runs) { expect(send).not.toHaveBeenCalled() }
    const failing = run({ evaluate: () => Promise.reject(new Error('jq')) })
    expect((await failing.result).kind).toBe('stopped')
    const plain = run({ conflict: onConflict({ unchanged: 'true' }) })
    expect((await plain.result).kind).toBe('stopped')
    expect(plain.send).not.toHaveBeenCalled()
  })

  it('hands the expression .shown and .current', async () => {
    const seen = vi.fn(evaluate)
    await run({ evaluate: seen }).result
    expect(seen).toHaveBeenCalledWith(SAME, { current: current({ a: '1' }), shown: { data: '{"a":"1"}' } })
  })
})
