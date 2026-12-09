// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_GATED_ACTIONS_PATH, GATED_ACTIONS_KEY, readGatedActions, resetGatedActionsCache } from './gatedActionsRead'

const entry = { acr: 'gold', capability: 'c', match: { group: 'g.example.com', resource: 'things', verbs: ['patch'] } }
const configMap = (text: string) => ({ data: { [GATED_ACTIONS_KEY]: text } })
const answer = (status: number, body: unknown = {}) => Promise.resolve({ json: () => Promise.resolve(body), ok: status < 300, status } as Response)

describe('readGatedActions', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  beforeEach(() => {
    resetGatedActionsCache()
    warn.mockClear()
  })
  afterEach(() => { vi.unstubAllGlobals() })

  it('reads the ConfigMap as the person: their bearer, GET, the configured path', async () => {
    const fetchMock = vi.fn(() => answer(200, configMap(JSON.stringify([entry]))))
    vi.stubGlobal('fetch', fetchMock)
    const list = await readGatedActions('https://snowplow.example.com', DEFAULT_GATED_ACTIONS_PATH, () => 'session-token')
    expect(list).toHaveLength(1)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`https://snowplow.example.com${DEFAULT_GATED_ACTIONS_PATH}`)
    expect(init.method).toBe('GET')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer session-token')
  })

  it('reads once per path: the second call is the cache', async () => {
    const fetchMock = vi.fn(() => answer(200, configMap(JSON.stringify([entry]))))
    vi.stubGlobal('fetch', fetchMock)
    await readGatedActions('https://s.example.com', '/p', () => 't')
    await readGatedActions('https://s.example.com', '/p', () => 't')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['absent (404)', () => answer(404)],
    ['denied (403)', () => answer(403)],
    ['no key', () => answer(200, { data: {} })],
    ['not JSON', () => answer(200, configMap('{{'))],
    ['not an array', () => answer(200, configMap('{"a":1}'))],
    ['a network error', () => Promise.reject(new Error('down'))],
    ['a 503', () => answer(503)],
  ])('%s gates nothing and is logged ONCE', async (_name, respond) => {
    vi.stubGlobal('fetch', vi.fn(respond))
    expect(await readGatedActions('https://s.example.com', '/p', () => 't')).toEqual([])
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('an indefinite answer is not cached, so the next write asks again; the log stays at one line', async () => {
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => answer(503))
      .mockImplementation(() => answer(200, configMap(JSON.stringify([entry]))))
    vi.stubGlobal('fetch', fetchMock)
    expect(await readGatedActions('https://s.example.com', '/p', () => 't')).toEqual([])
    expect(await readGatedActions('https://s.example.com', '/p', () => 't')).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('drops an invalid entry on its own, keeps the rest', async () => {
    vi.stubGlobal('fetch', vi.fn(() => answer(200, configMap(JSON.stringify([entry, { capability: 'x' }])))))
    expect(await readGatedActions('https://s.example.com', '/p', () => 't')).toHaveLength(1)
  })

  it('an empty path reads nothing', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await readGatedActions('https://s.example.com', '', () => 't')).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
