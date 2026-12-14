import { describe, expect, it, vi } from 'vitest'

import { definitelyMayNotActivate, readMayNotActivate } from './licenceAccess'

describe('definitelyMayNotActivate: hidden only on a definite no', () => {
  it('evaluated and not allowed: hidden', () => {
    expect(definitelyMayNotActivate({ status: { allowed: false, evaluated: true } })).toBe(true)
  })

  it.each([
    ['allowed', { status: { allowed: true, evaluated: true } }],
    ['a review that could not be made', { status: { allowed: false, evaluated: false } }],
    ['an answer with no status', {}],
    ['an answer that is not an object', 'no'],
    ['null', null],
    ['allowed missing', { status: { evaluated: true } }],
  ])('%s: the button stays', (_label, body) => {
    expect(definitelyMayNotActivate(body)).toBe(false)
  })
})

describe('readMayNotActivate', () => {
  const answer = (ok: boolean, body: unknown) => vi.fn(() => Promise.resolve({ json: () => Promise.resolve(body), ok, status: ok ? 200 : 503 } as unknown as Response))

  it('reads the endpoint on snowplow and reports the verdict', async () => {
    const fetchImpl = answer(true, { status: { allowed: false, evaluated: true } })
    await expect(readMayNotActivate(fetchImpl, 'http://sp/', '/call?resource=restactions&name=agentiko-licence-access')).resolves.toBe(true)
    expect((fetchImpl.mock.calls[0] as unknown as [string])[0]).toBe('http://sp/call?resource=restactions&name=agentiko-licence-access')
  })

  it('a failed read throws, so the caller keeps the button', async () => {
    await expect(readMayNotActivate(answer(false, {}), 'http://sp', '/x')).rejects.toThrow('503')
  })
})
