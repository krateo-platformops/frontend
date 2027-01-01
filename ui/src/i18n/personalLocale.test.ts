import { describe, expect, it, vi } from 'vitest'

import { chooseLocale, parseLocaleRead, readLocale, writePersonalLocale } from './personalLocale'

/** What snowplow `/call` really answers for a RESTAction: the object itself, the filter's output under `.status`. */
const envelope = (status: Record<string, unknown>) => ({
  apiVersion: 'templates.krateo.io/v1', kind: 'RESTAction', metadata: { name: 'user-locale', namespace: 'krateo-system' }, status,
})
const flat = (over: Record<string, unknown> = {}) => ({
  available: true, cmName: 'dashboard-2bd806c97f0e00af', namespace: 'krateo-user-layouts', orgDefault: '', personal: '', state: 'ready', ...over,
})
const answer = (over: Record<string, unknown> = {}) => envelope(flat(over))
const respond = (body: unknown, status = 200) => vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })))

describe('the order: the person, else the Platform default, else English', () => {
  it.each([
    ['the person wins over the default', { orgDefault: 'en', personal: 'it' }, 'it'],
    ['the person wins the other way', { orgDefault: 'it', personal: 'en' }, 'en'],
    ['no choice: the default', { orgDefault: 'it', personal: null }, 'it'],
    ['neither: English', { orgDefault: null, personal: null }, 'en'],
  ] as const)('%s', (_label, read, want) => {
    expect(chooseLocale(read)).toBe(want)
  })
  it('a failed read (no answer) is English', () => { expect(chooseLocale(null)).toBe('en') })
})

describe('the read', () => {
  it('keeps only supported languages, and only a `ready` read is available', () => {
    expect(parseLocaleRead(answer({ orgDefault: 'fr', personal: 'it' }))).toMatchObject({ available: true, orgDefault: null, personal: 'it', state: 'ready' })
    expect(parseLocaleRead(answer({ available: true, state: 'disabled' })).available).toBe(false)
    expect(parseLocaleRead(answer({ available: false })).available).toBe(false)
    expect(parseLocaleRead(answer({ personal: 5 })).personal).toBeNull()
  })
  it('refuses an answer that is not the shape rather than guessing', () => {
    expect(() => parseLocaleRead(null)).toThrow(/shape/)
    expect(() => parseLocaleRead([])).toThrow(/shape/)
    expect(() => parseLocaleRead(envelope({ state: 'mystery' }))).toThrow(/shape/)
    expect(() => parseLocaleRead({ ...envelope({}), status: 'Ready' })).toThrow(/shape/)
    expect(() => parseLocaleRead({ apiVersion: 'templates.krateo.io/v1', kind: 'RESTAction' })).toThrow(/shape/)
  })
  it('refuses the flat body: /call answers the RESTAction, so a bare {state, ...} was never a real answer', () => {
    expect(() => parseLocaleRead(flat({ personal: 'it' }))).toThrow(/shape/)
  })
  it('carries the username as the lookup key, in the body and in no address', async () => {
    const fetchImpl = respond(answer())
    await readLocale(fetchImpl, 'https://snowplow.test/', '/call?resource=restactions&name=user-locale&namespace=krateo-system', 'test-user')
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://snowplow.test/call/read?resource=restactions&name=user-locale&namespace=krateo-system')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({ extras: { username: 'test-user' } })
  })
  it('reads through the given fetch and returns the parsed answer', async () => {
    const fetchImpl = respond(answer({ personal: 'it' }))
    await expect(readLocale(fetchImpl, 'https://snowplow.test', '/call?x=1', 'test-user')).resolves.toMatchObject({ personal: 'it' })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })
  it('throws on a refusal, so the caller can fall back', async () => {
    await expect(readLocale(respond({}, 403), 'https://snowplow.test', '/call?x=1', 'test-user')).rejects.toThrow(/403/)
  })
})

describe('the write', () => {
  const read = { available: true, cmName: 'dashboard-2bd806c97f0e00af', namespace: 'krateo-user-layouts' }

  it('is a merge PATCH of data.locale on the person\'s own ConfigMap, through /call', async () => {
    const fetchImpl = respond({})
    await writePersonalLocale(fetchImpl, 'https://snowplow.test/', read, 'it')
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    const parsed = new URL(url)
    expect(parsed.pathname).toBe('/call')
    expect(Object.fromEntries(parsed.searchParams)).toEqual({
      apiVersion: 'v1', name: 'dashboard-2bd806c97f0e00af', namespace: 'krateo-user-layouts', resource: 'configmaps',
    })
    expect(init.method).toBe('PATCH')
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/merge-patch+json')
    // Only `locale`: the dashboard's layout.json beside it is not part of the patch.
    expect(JSON.parse(init.body as string)).toEqual({ data: { locale: 'it' } })
  })
  it('rejects with the apiserver\'s words when it refuses', async () => {
    const fetchImpl = respond({ message: 'configmaps "dashboard-x" is forbidden' }, 403)
    await expect(writePersonalLocale(fetchImpl, 'https://snowplow.test', read, 'it')).rejects.toThrow(/403.*forbidden/)
  })
  it('does not try where the read said there is nowhere to write', async () => {
    const fetchImpl = respond({})
    await expect(writePersonalLocale(fetchImpl, 'https://snowplow.test', { ...read, available: false }, 'it')).rejects.toThrow(/not enabled/)
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})
