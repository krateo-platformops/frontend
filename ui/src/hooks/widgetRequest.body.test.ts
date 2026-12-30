// @vitest-environment jsdom
/** What an answer whose body does not arrive whole leaves for the live list: nothing it could be compared by. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { __resetRefreshEntries, getHeldDigest, isReadUnanswered, sessionDayWidgetId } from './refreshSse'
import { EmptyWidgetAnswerError, fetchWidgetPage } from './widgetRequest'

const served = JSON.stringify({ kind: 'Listy', status: { widgetData: {} } })
const counting = JSON.stringify({ kind: 'Listy', status: { widgetData: { sessionPick: [{ days: { '2026-12-20': 2 }, into: 'a', key: 'a', value: 'previousLogin' }] } } })
const body = (error?: Error, signal?: AbortSignal | null) => new ReadableStream<Uint8Array>({
  start(controller) {
    controller.enqueue(new TextEncoder().encode(served.slice(0, 10)))
    if (error) { controller.error(error) }
    signal?.addEventListener('abort', () => { controller.error(signal.reason) })
  },
})
const answered = (content: BodyInit) => new Response(content, { headers: { 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Digest': 'v1.a', 'X-Snowplow-Refresh-Key': 'key-a' }, status: 200 })
const read = (fetch: (url: string, init?: RequestInit) => Promise<Response>, signal?: AbortSignal, deadline?: number) =>
  fetchWidgetPage({ extrasInBody: false, extrasParam: '', refreshWidgetId: 'w', transport: { fetch, onUnauthorized: () => undefined }, url: 'http://snowplow.test/call?apiVersion=g%2Fv1&resource=r&name=a' }, {}, signal, deadline)
/** A good answer first, so that the part has a key and a digest. */
const once = async () => {
  await read(() => Promise.resolve(answered(served)))
  expect([getHeldDigest('w', 'key-a'), isReadUnanswered('w')]).toEqual(['v1.a', false])
}
const settled = () => new Promise((resolve) => { setTimeout(resolve, 20) })

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => undefined) })
afterEach(() => {
  __resetRefreshEntries()
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('a body that is not whole', () => {
  it.each([
    ['breaks off', () => body(new TypeError('network error'))],
    ['is not JSON', () => '{"kind":'],
  ])('%s: no answer, and no digest of it', async (_what, content) => {
    await once()
    await expect(read(() => Promise.resolve(answered(content())))).rejects.toThrow()
    expect([getHeldDigest('w', 'key-a'), isReadUnanswered('w')]).toEqual([undefined, true])
  })

  it('is withdrawn, for the page was left: the same', async () => {
    await once()
    const page = new AbortController()
    const reading = read((_url, init) => Promise.resolve(answered(body(undefined, init?.signal))), page.signal)
    const failed = expect(reading).rejects.toThrow()
    await settled()
    page.abort()
    await failed
    await settled()
    expect([getHeldDigest('w', 'key-a'), isReadUnanswered('w')]).toEqual([undefined, true])
  })

  it('is too late: the same', async () => {
    await once()
    await expect(read((_url, init) => Promise.resolve(answered(body(undefined, init?.signal))), undefined, 50)).rejects.toThrow('timed out')
    await settled()
    expect([getHeldDigest('w', 'key-a'), isReadUnanswered('w')]).toEqual([undefined, true])
  })

  it('of the day read: that part alone, the widget keeps its own', async () => {
    localStorage.setItem('K_user', JSON.stringify({ previousLogin: '2026-12-20T10:00:00Z' }))
    await read((url) => Promise.resolve(answered(url.includes('sessionDay') ? body(new TypeError('network error')) : counting)))
    expect([getHeldDigest('w', 'key-a'), isReadUnanswered('w')]).toEqual(['v1.a', false])
    expect([getHeldDigest(sessionDayWidgetId('w'), 'key-a'), isReadUnanswered(sessionDayWidgetId('w'))]).toEqual([undefined, true])
  })

  it('control: a whole answer with nothing in it is an answer', async () => {
    await once()
    await expect(read(() => Promise.resolve(answered('null')))).rejects.toThrow(EmptyWidgetAnswerError)
    expect([getHeldDigest('w', 'key-a'), isReadUnanswered('w')]).toEqual(['v1.a', false])
  })
})
