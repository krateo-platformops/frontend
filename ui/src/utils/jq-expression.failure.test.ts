/* eslint-disable no-template-curly-in-string -- literal ${...} is the jq DSL. */
import { describe, expect, it, vi } from 'vitest'

import { JqEvaluationError, resolveJqExpression } from './jq-expression'

type Read = NonNullable<Parameters<typeof resolveJqExpression>[3]>
const answer = (res: Partial<Response>): Read => vi.fn(() => Promise.resolve(res as Response))

describe('resolveJqExpression: a failure is thrown, never returned as an empty string', () => {
  it('a network error', async () => {
    const read = vi.fn(() => Promise.reject(new Error('offline'))) as unknown as Read
    await expect(resolveJqExpression('http://sp/jq', '${ .a }', {}, read)).rejects.toBeInstanceOf(JqEvaluationError)
  })
  it('a non-2xx answer', async () => {
    await expect(resolveJqExpression('http://sp/jq', '${ .a }', {}, answer({ ok: false, status: 503, statusText: 'x' }))).rejects.toBeInstanceOf(JqEvaluationError)
  })
  it('an unreadable body', async () => {
    await expect(resolveJqExpression('http://sp/jq', '${ .a }', {}, answer({ json: () => Promise.reject(new Error('bad')), ok: true }))).rejects.toBeInstanceOf(JqEvaluationError)
  })
  it('a real empty string and null stay valid', async () => {
    await expect(resolveJqExpression('http://sp/jq', '${ .a }', {}, answer({ json: () => Promise.resolve(''), ok: true }))).resolves.toBe('')
    await expect(resolveJqExpression('http://sp/jq', '${ .a }', {}, answer({ json: () => Promise.resolve(null), ok: true }))).resolves.toBeNull()
  })
})
