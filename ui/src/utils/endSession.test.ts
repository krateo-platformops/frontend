import { describe, expect, it, vi } from 'vitest'

import { END_BUDGET_MS, endSessionEverywhere, type EndDeps } from './endSession'

const answer = (status: number, headers: Record<string, string> = {}): Response => new Response(status === 200 ? '{"ended":true}' : '{}', { headers, status })

const urlOf = (input: RequestInfo | URL): string => {
  if (typeof input === 'string') { return input }
  if (input instanceof URL) { return input.href }

  return input.url
}

const run = (replies: (Response | Error)[], over: Partial<EndDeps> = {}) => {
  const calls: { url: string; init: RequestInit | undefined }[] = []
  const waits: number[] = []
  const deps: EndDeps = {
    fetch: vi.fn((url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ init, url: urlOf(url) })
      const next = replies.shift()

      return next instanceof Error || next === undefined ? Promise.reject(next ?? new Error('no reply')) : Promise.resolve(next)
    }),
    token: () => 'person-token',
    wait: (ms) => { waits.push(ms); return Promise.resolve() },
    ...over,
  }

  return { calls, outcome: endSessionEverywhere('https://authn.test', deps), waits }
}

describe('endSessionEverywhere', () => {
  it('POSTs /logout with the person’s own token and no body; 200 is ended', async () => {
    const { calls, outcome } = run([answer(200)])
    expect(await outcome).toBe('ended')
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://authn.test/logout')
    expect(calls[0].init?.method).toBe('POST')
    expect(calls[0].init?.body).toBeUndefined()
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe('Bearer person-token')
  })

  it.each([401, 403, 404])('%i: nothing is known to have ended on other devices (an older authn has no route): unconfirmed, and asked once', async (status) => {
    const { calls, outcome } = run([answer(status)])
    expect(await outcome).toBe('unconfirmed')
    expect(calls).toHaveLength(1)
  })

  it('503 with Retry-After: one retry after the wait authn names, then the answer of the retry', async () => {
    const { calls, outcome, waits } = run([answer(503, { 'Retry-After': '1' }), answer(200)])
    expect(await outcome).toBe('ended')
    expect(calls).toHaveLength(2)
    expect(waits).toEqual([1000])
  })

  it('503 twice: unconfirmed, and not a third call', async () => {
    const { calls, outcome } = run([answer(503, { 'Retry-After': '1' }), answer(503, { 'Retry-After': '1' }), answer(200)])
    expect(await outcome).toBe('unconfirmed')
    expect(calls).toHaveLength(2)
  })

  it('503 then 401: only a 200 confirms the end, so this is unconfirmed', async () => {
    const { outcome } = run([answer(503, { 'Retry-After': '1' }), answer(401)])
    expect(await outcome).toBe('unconfirmed')
  })

  it('a wait that does not fit in the five seconds is not waited for', async () => {
    const { calls, outcome, waits } = run([answer(503, { 'Retry-After': String(END_BUDGET_MS / 1000) }), answer(200)])
    expect(await outcome).toBe('unconfirmed')
    expect(calls).toHaveLength(1)
    expect(waits).toEqual([])
  })

  it('no answer at all (network, or the five seconds): unconfirmed', async () => {
    const { outcome } = run([new Error('network')])
    expect(await outcome).toBe('unconfirmed')
  })

  it('an answer it does not know (500): unconfirmed', async () => {
    const { outcome } = run([answer(500)])
    expect(await outcome).toBe('unconfirmed')
  })

  it('no token or no address: nothing is called, local', async () => {
    const none = run([answer(200)], { token: () => null })
    expect(await none.outcome).toBe('local')
    expect(none.calls).toHaveLength(0)
  })

  it('stops waiting for authn after the five seconds', async () => {
    vi.useFakeTimers()
    try {
      const deps: EndDeps = {
        fetch: (_url: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => { reject(new DOMException('aborted', 'AbortError')) })
        }),
        token: () => 't',
        wait: () => Promise.resolve(),
      }
      const outcome = endSessionEverywhere('https://authn.test', deps)
      await vi.advanceTimersByTimeAsync(END_BUDGET_MS + 10)
      expect(await outcome).toBe('unconfirmed')
    } finally {
      vi.useRealTimers()
    }
  })
})
