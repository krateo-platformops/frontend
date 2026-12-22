// @vitest-environment jsdom
/**
 * Which token a service receives: the session's for an entry with no audience; for one with an audience only the
 * exchanged one (made from the verified step-up token, never from the session's), used for one request and kept nowhere.
 */
import { describe, expect, it, vi } from 'vitest'

import { createServiceCall, ServiceCallRefused } from './serviceCall'
import { createServiceCredential, ServiceExchangeFailed } from './serviceCredential'

const run = (exchange: (audience: string, token: string) => Promise<string>, entry: { audience?: string } = { audience: 'orders' }) => {
  const fetchImpl = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(new Response('{}')))
  const getSession = vi.fn(() => 'SESSION-TOKEN')
  const call = createServiceCall(
    { orders: { prefix: '/orders/api', ...entry } },
    createServiceCredential(getSession, exchange),
    fetchImpl,
  )
  return { call, fetchImpl, getSession }
}

const bearer = (init: RequestInit | undefined): string => (init?.headers as Record<string, string>).Authorization

describe('an entry that names an audience', () => {
  it('sends the exchanged token and never the session’s', async () => {
    const exchange = vi.fn(() => Promise.resolve('EXCHANGED-TOKEN'))
    const { call, fetchImpl } = run(exchange)
    await call('orders', { method: 'POST', path: '/x', stepUpToken: 'STEPUP-TOKEN' })
    expect(exchange).toHaveBeenCalledWith('orders', 'STEPUP-TOKEN')
    expect(bearer(fetchImpl.mock.calls[0][1])).toBe('Bearer EXCHANGED-TOKEN')
    expect(JSON.stringify(fetchImpl.mock.calls)).not.toContain('SESSION-TOKEN')
  })

  it('a failed exchange sends nothing and says so', async () => {
    const { call, fetchImpl } = run(() => Promise.reject(new Error('503')))
    await expect(call('orders', { method: 'POST', path: '/x', stepUpToken: 'S' })).rejects.toBeInstanceOf(ServiceExchangeFailed)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('no verified step-up token means no exchange, no request, and never the session’s token instead', async () => {
    const exchange = vi.fn(() => Promise.resolve('EX'))
    const { call, fetchImpl } = run(exchange)
    await expect(call('orders', { method: 'POST', path: '/x' })).rejects.toMatchObject({ name: 'ServiceExchangeFailed', reason: 'stepup_missing' })
    expect(exchange).not.toHaveBeenCalled()
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('carries the sign-in service’s reason on, so the caller can tell "ask for the code" from "not set up"', async () => {
    const { call } = run(() => Promise.reject(Object.assign(new Error('x'), { reason: 'stepup_stale' })))
    await expect(call('orders', { method: 'POST', path: '/x', stepUpToken: 'S' })).rejects.toMatchObject({ reason: 'stepup_stale' })
  })

  it('an exchange that answers nothing usable sends nothing', async () => {
    await Promise.all(['', undefined as unknown as string, 7 as unknown as string].map(async (answer) => {
      const { call, fetchImpl } = run(() => Promise.resolve(answer))
      await expect(call('orders', { method: 'POST', path: '/x', stepUpToken: 'S' })).rejects.toBeInstanceOf(ServiceExchangeFailed)
      expect(fetchImpl).not.toHaveBeenCalled()
    }))
  })

  it('exchanges again for the next request: the token is not kept', async () => {
    const issued = ['EX-1', 'EX-2']
    const exchange = vi.fn(() => Promise.resolve(issued.shift() ?? ''))
    const { call, fetchImpl } = run(exchange)
    await call('orders', { method: 'POST', path: '/a', stepUpToken: 'S' })
    await call('orders', { method: 'POST', path: '/b', stepUpToken: 'S' })
    expect(exchange).toHaveBeenCalledTimes(2)
    expect(fetchImpl.mock.calls.map(([, init]) => bearer(init))).toEqual(['Bearer EX-1', 'Bearer EX-2'])
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })

  it('a refused address never reaches the exchange', async () => {
    const exchange = vi.fn(() => Promise.resolve('EX'))
    const { call } = run(exchange)
    await expect(call('orders', { method: 'POST', path: '/../x' })).rejects.toBeInstanceOf(ServiceCallRefused)
    expect(exchange).not.toHaveBeenCalled()
  })
})

describe('an entry with no audience', () => {
  it('sends the session’s token and calls no exchange', async () => {
    const exchange = vi.fn(() => Promise.resolve('EX'))
    const { call, fetchImpl } = run(exchange, {})
    await call('orders', { method: 'POST', path: '/x' })
    expect(exchange).not.toHaveBeenCalled()
    expect(bearer(fetchImpl.mock.calls[0][1])).toBe('Bearer SESSION-TOKEN')
  })

  it('no session means no request', async () => {
    const fetchImpl = vi.fn()
    const call = createServiceCall(
      { orders: { prefix: '/orders/api' } },
      createServiceCredential(() => { throw new Error('no session') }, vi.fn()),
      fetchImpl,
    )
    await expect(call('orders', { method: 'POST', path: '/x' })).rejects.toThrow('no session')
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})
