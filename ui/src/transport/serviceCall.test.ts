// @vitest-environment jsdom
/**
 * WHERE THE TOKEN MAY GO. Each test names something that must never receive it, and proves nothing was sent and
 * the credential was never even asked for. Controls are in the commit notes: each test fails against a call
 * that does not check (the "unchecked" helper at the bottom).
 */
import { describe, expect, it, vi } from 'vitest'

import {
  buildServiceUrl,
  createServiceCall,
  parseServiceActions,
  ServiceCallRefused,
  ServiceOutcomeUnknown,
  type ServiceEntry,
} from './serviceCall'

const ORIGIN = window.location.origin
const ENTRY: ServiceEntry = { prefix: '/svc/api/v1' }

const setup = (entries: Record<string, ServiceEntry> = { svc: ENTRY }) => {
  const fetchImpl = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(new Response('{}')))
  const tokenFor = vi.fn((_entry: ServiceEntry) => Promise.resolve('SESSION-TOKEN'))
  const call = createServiceCall(entries, { tokenFor }, fetchImpl)
  return { call, fetchImpl, tokenFor }
}

const refused = async (promise: Promise<unknown>): Promise<string> => {
  const error = await promise.then(() => null, (thrown: unknown) => thrown)
  expect(error).toBeInstanceOf(ServiceCallRefused)
  return (error as Error).message
}

describe('a path outside the prefix never receives the token', () => {
  it.each([
    ['dot segments', '/../../call?resource=secrets'],
    ['encoded dot segments', '/%2e%2e/%2e%2e/call'],
    ['mixed-case encoded dots', '/%2E%2e/x'],
    ['a backslash', '/..\\..\\call'],
    ['another origin', 'https://evil.example/x'],
    ['a path with no leading slash', 'orders'],
    ['a query of its own', '/orders?x=1'],
    ['a fragment of its own', '/orders#x'],
    ['an unfilled placeholder', `/orders/$${'{'}id}`],
    ['whitespace', '/orders/ x'],
    ['a tab that the URL parser would drop', '/\t/evil.example/x'],
    ['a newline', '/orders/\n..'],
  ])('%s', async (_name, path) => {
    const { call, fetchImpl, tokenFor } = setup()
    await refused(call('svc', { method: 'POST', path }))
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(tokenFor).not.toHaveBeenCalled()
  })

  it('a path that starts with two slashes stays a path under the prefix — it is never read as another host', () => {
    expect(buildServiceUrl(ENTRY, '//evil.example/x', undefined, ORIGIN)).toEqual({ ok: true, url: '/svc/api/v1//evil.example/x' })
  })

  it('a sibling prefix that merely starts with the same letters', async () => {
    const { call, fetchImpl } = setup({ svc: { prefix: '/svc' } })
    await refused(call('svc', { method: 'POST', path: '/../svc-evil/x' }))
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('a path the browser would rewrite is refused even when it lands inside: the address must be what was built', () => {
    expect(buildServiceUrl(ENTRY, '/a/../b', undefined, ORIGIN).ok).toBe(false)
    expect(buildServiceUrl(ENTRY, '/a/%2e%2e/b', undefined, ORIGIN).ok).toBe(false)
    expect(buildServiceUrl(ENTRY, '/../v2/b', undefined, ORIGIN).ok).toBe(false)
  })

  it('no path goes to the prefix itself, and a trailing slash is never added', () => {
    expect(buildServiceUrl({ prefix: '/identity/v1/groups' }, undefined, undefined, ORIGIN)).toEqual({ ok: true, url: '/identity/v1/groups' })
    expect(buildServiceUrl({ prefix: '/identity/v1/groups' }, '', { a: '1' }, ORIGIN)).toEqual({ ok: true, url: '/identity/v1/groups?a=1' })
  })
})

describe('a service the install does not list sends nothing', () => {
  it('an unknown name', async () => {
    const { call, fetchImpl, tokenFor } = setup()
    expect(await refused(call('other', { method: 'POST', path: '/x' }))).toMatch(/not a service/)
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(tokenFor).not.toHaveBeenCalled()
  })

  it('a name that exists only on Object.prototype', async () => {
    const { call, fetchImpl } = setup()
    await Promise.all(['constructor', 'toString', '__proto__', 'hasOwnProperty'].map((name) => refused(call(name, { method: 'POST', path: '/x' }))))
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('an install that lists none', async () => {
    const { call, fetchImpl } = setup({})
    await refused(call('svc', { method: 'POST', path: '/x' }))
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('a method that is not a change', async () => {
    const { call, fetchImpl } = setup()
    await refused(call('svc', { method: 'GET' as 'POST', path: '/x' }))
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})

describe('what is sent', () => {
  it('one request, to the address under the prefix, with the token in Authorization only and no cookies', async () => {
    const { call, fetchImpl, tokenFor } = setup()
    await call('svc', { body: { name: 'a' }, method: 'POST', path: '/groups' })
    expect(tokenFor).toHaveBeenCalledTimes(1)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const [[url, init]] = fetchImpl.mock.calls
    expect(url).toBe('/svc/api/v1/groups')
    expect(init?.credentials).toBe('omit')
    expect(init?.headers).toEqual({ Accept: 'application/json', Authorization: 'Bearer SESSION-TOKEN', 'Content-Type': 'application/json' })
    expect(init?.body).toBe('{"name":"a"}')
  })

  it('a query value is encoded as ONE value, whatever it holds', async () => {
    const { call, fetchImpl } = setup()
    await call('svc', { method: 'DELETE', path: '/groups/7', query: { 'p q': '5&admin=true#x', people: '5' } })
    expect(fetchImpl.mock.calls[0][0]).toBe('/svc/api/v1/groups/7?p%20q=5%26admin%3Dtrue%23x&people=5')
  })

  it('a caller cannot add a header, a credential mode or another URL', async () => {
    const { call, fetchImpl } = setup()
    await call('svc', {
      headers: { Authorization: 'Bearer OTHER' }, method: 'POST', path: '/x', url: 'https://evil.example',
    } as never)
    const [[url, init]] = fetchImpl.mock.calls
    expect(url).toBe('/svc/api/v1/x')
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer SESSION-TOKEN')
  })

  it('a body-less change sends no Content-Type', async () => {
    const { call, fetchImpl } = setup()
    await call('svc', { method: 'DELETE', path: '/groups/7' })
    expect(fetchImpl.mock.calls[0][1]?.headers).not.toHaveProperty('Content-Type')
    expect(fetchImpl.mock.calls[0][1]).not.toHaveProperty('body')
  })

  it('a connection that breaks after sending reads as an unknown outcome, and is not sent again', async () => {
    const fetchImpl = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))
    const call = createServiceCall({ svc: ENTRY }, { tokenFor: () => Promise.resolve('T') }, fetchImpl)
    await expect(call('svc', { method: 'POST', path: '/x' })).rejects.toBeInstanceOf(ServiceOutcomeUnknown)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('a token that cannot be had sends nothing', async () => {
    const fetchImpl = vi.fn()
    const call = createServiceCall({ svc: ENTRY }, { tokenFor: () => Promise.reject(new Error('no session')) }, fetchImpl)
    await expect(call('svc', { method: 'POST', path: '/x' })).rejects.toThrow('no session')
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})

describe('config SERVICE_ACTIONS', () => {
  it('reads an object and a string of JSON alike', () => {
    const listed = { svc: { acr: 'mfa', audience: 'svc', maxAgeSeconds: 300, prefix: '/svc/api/v1' } }
    expect(parseServiceActions(listed)).toEqual(listed)
    expect(parseServiceActions(JSON.stringify(listed))).toEqual(listed)
  })

  it('drops an entry whose prefix could leave this origin or carry a query', () => {
    const parsed = parseServiceActions({
      a: { prefix: '//evil.example' },
      b: { prefix: 'https://evil.example' },
      c: { prefix: '/svc?x=1' },
      d: { prefix: '/svc\\x' },
      f: { prefix: '/ok' },
      g: 'text',
      none: {},
    })
    expect(Object.keys(parsed)).toEqual(['f'])
  })

  it('is empty — no default — when nothing is set or the text is not JSON', () => {
    expect(parseServiceActions(undefined)).toEqual({})
    expect(parseServiceActions('{nope')).toEqual({})
    expect(parseServiceActions('[1]')).toEqual({})
    expect(parseServiceActions('')).toEqual({})
  })

  it('keeps a complete entry, and says which entry is not used and why, for each way of being invalid', () => {
    const problems: [string, string][] = []
    const parsed = parseServiceActions({
      badPrefix: { prefix: 'svc' },
      dots: { prefix: '/a/../b' },
      fine: { prefix: '/s' },
      full: { acr: 'gold', audience: 'a', maxAgeSeconds: 300, prefix: '/f' },
      gate: { acr: 'gold', maxAgeSeconds: 300, prefix: '/g' },
      noAge: { acr: 'gold', prefix: '/n' },
      noGate: { audience: 'a', prefix: '/ng' },
      onlyAge: { maxAgeSeconds: 300, prefix: '/o' },
      unknownField: { extra: 1, prefix: '/u' },
      weakAge: { acr: 'gold', maxAgeSeconds: -1, prefix: '/w' },
    }, (entry, reason) => problems.push([entry, reason]))
    expect(Object.keys(parsed).sort()).toEqual(['fine', 'full', 'gate'])
    expect(problems.map(([entry]) => entry).sort()).toEqual(['badPrefix', 'dots', 'noAge', 'noGate', 'onlyAge', 'unknownField', 'weakAge'])
    expect(problems.every(([, reason]) => reason.length > 10)).toBe(true)
  })

  it('an unreadable setting is reported and gives no entries', () => {
    const problems: string[] = []
    expect(parseServiceActions('{nope', (entry) => problems.push(entry))).toEqual({})
    expect(problems).toEqual(['SERVICE_ACTIONS'])
  })

  it('a redirect from the service is an error, not a hop that carries the token', async () => {
    const fetchImpl = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(new Response('{}')))
    await createServiceCall({ s: { prefix: '/s' } }, { tokenFor: () => Promise.resolve('T') }, fetchImpl)('s', { method: 'POST' })
    expect(fetchImpl.mock.calls[0][1]?.redirect).toBe('error')
    expect(fetchImpl.mock.calls[0][0]).toBe('/s')
  })
})
