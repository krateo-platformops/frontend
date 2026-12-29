// @vitest-environment jsdom
/** Each part of the live list names its key, where snowplow says it may. Where it has not named its limits, a key never takes a part's place. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { clearPersonData } from '../utils/signInSession'

import { __resetRefreshEntries, DEFAULT_LIVE_LIMITS, fitLiveList, recordRefreshHeaders, RefreshManager, refreshManager, type RefreshCoords } from './refreshSse'

const CRED = { getAccessToken: () => 'test-token', resume: () => Promise.resolve('resumed' as const) }
const ACCEPTS = { 'X-Snowplow-Refreshes-Accepts': 'key' }
const NAMED = { ...ACCEPTS, 'X-Snowplow-Refreshes-Max-Bytes': '524288', 'X-Snowplow-Refreshes-Max-Entries': '512' }

const coords = (name: string): RefreshCoords => ({ class: 'widgets', group: 'g', name, namespace: 'ns', resource: 'r', version: 'v1' })

const open = (named: Record<string, string>): Response => ({
  body: new ReadableStream<Uint8Array>({ start() { /* held open */ } }), headers: new Headers(named), ok: true, status: 200,
}) as unknown as Response

const serve = (named: Record<string, string>) => {
  const fetchMock = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(open(named)))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

type Sent = Array<RefreshCoords & { held?: string; key?: string }>
const bodyOf = (fetchMock: ReturnType<typeof serve>, call = -1): Sent => JSON.parse(fetchMock.mock.calls.at(call)![1]!.body as string) as Sent
const settle = () => vi.advanceTimersByTimeAsync(1000)

const read = (widgetId: string, key: string, digest?: string, said: Record<string, string> = {}) => {
  const headers = { ...said, 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Key': key, ...(digest ? { 'X-Snowplow-Refresh-Digest': digest } : {}) }
  recordRefreshHeaders(widgetId, new URLSearchParams({ apiVersion: 'g/v1', name: widgetId, namespace: 'ns', resource: 'r' }), new Headers(headers))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => {
  refreshManager.reset()
  __resetRefreshEntries()
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Two parts subscribed, then a third: the last opening follows an answer. `held`: each part has a digest, so no opening makes the page read it. */
const threeParts = async (manager: RefreshManager, held = false) => {
  if (held) {
    [0, 1, 2].forEach((index) => { read(`w${index}`, `key-${index}`, `v1.${index}`) })
  }
  manager.configure('https://snowplow.example', CRED)
  const refetch = [vi.fn(), vi.fn(), vi.fn()]
  manager.arm('w0', coords('w0'), 'key-0', refetch[0])
  manager.arm('w1', coords('w1'), 'key-1', refetch[1])
  await settle()
  manager.arm('w2', coords('w2'), 'key-2', refetch[2])
  await settle()
  return refetch
}

describe('the key of each part', () => {
  it('(a) after an answer with both limits, every part sends its key', async () => {
    const fetchMock = serve(NAMED)
    await threeParts(new RefreshManager())
    expect(bodyOf(fetchMock).map(({ key }) => key)).toEqual(['key-0', 'key-1', 'key-2'])
  })

  it('(a) the keys count against the byte limit', async () => {
    const bare = new TextEncoder().encode(JSON.stringify([coords('w0'), coords('w1'), coords('w2')])).length
    const fetchMock = serve({ ...NAMED, 'X-Snowplow-Refreshes-Max-Bytes': String(bare) })
    await threeParts(new RefreshManager())
    expect(bodyOf(fetchMock)).toHaveLength(2)
    expect(new TextEncoder().encode(fetchMock.mock.calls.at(-1)![1]!.body as string).length).toBeLessThanOrEqual(bare)
  })

  it.each([['no limit header', ACCEPTS], ['one limit header only', { ...ACCEPTS, 'X-Snowplow-Refreshes-Max-Bytes': '524288' }]])('(b) %s, a small page, and a read has said it: the keys are in, from the first opening', async (_name, named) => {
    read('elsewhere', 'k', undefined, ACCEPTS)
    const fetchMock = serve(named)
    await threeParts(new RefreshManager())
    expect(bodyOf(fetchMock, 0).map(({ key }) => key)).toEqual(['key-0', 'key-1'])
    expect(bodyOf(fetchMock).map(({ key }) => key)).toEqual(['key-0', 'key-1', 'key-2'])
  })

  it.each([['no header', {}], ['both limits', { 'X-Snowplow-Refreshes-Max-Bytes': '524288', 'X-Snowplow-Refreshes-Max-Entries': '512' }], ['other words', { 'X-Snowplow-Refreshes-Accepts': 'keys, held' }]])('without the word (%s) the list is as it always was', async (_name, said) => {
    const fetchMock = serve(said)
    await threeParts(new RefreshManager())
    expect(fetchMock.mock.calls.at(-1)![1]!.body).toBe(JSON.stringify([coords('w0'), coords('w1'), coords('w2')]))
  })

  it('the word is read from a list of words', async () => {
    const fetchMock = serve({ 'X-Snowplow-Refreshes-Accepts': 'held, key' })
    await threeParts(new RefreshManager())
    expect(bodyOf(fetchMock).map(({ key }) => key)).toEqual(['key-0', 'key-1', 'key-2'])
  })

  it('(b) a large page without the headers: the same parts as without keys, keys only while there is room, the last ones left out', async () => {
    const big = (index: number): RefreshCoords => ({ ...coords(`part-${index}`), extras: { filler: 'x'.repeat(index % 7 === 0 ? 40 : 300) } })
    read('elsewhere', 'k', undefined, ACCEPTS)
    const fetchMock = serve(ACCEPTS)
    const manager = new RefreshManager()
    manager.configure('https://snowplow.example', CRED)
    for (let index = 0; index < 100; index += 1) { manager.arm(`w${index}`, big(index), `${index}`.padEnd(64, 'k'), vi.fn()) }
    await settle()
    const today = fitLiveList(Array.from({ length: 100 }, (_, index) => big(index)), DEFAULT_LIVE_LIMITS).list
    const sent = bodyOf(fetchMock)
    expect(sent.map(({ name }) => name)).toEqual(today.map(({ name }) => name))
    expect(new TextEncoder().encode(fetchMock.mock.calls.at(-1)![1]!.body as string).length).toBeLessThanOrEqual(16384)
    const keyed = sent.filter(({ key }) => key !== undefined).length
    expect(keyed).toBeLessThan(sent.length)
    expect(sent.slice(0, keyed).every(({ key }) => key !== undefined)).toBe(true)
  })

  it('(c) with the word the sent key goes on: a new key in the answer opens nothing, and a signal on the sent one reads the part', async () => {
    const fetchMock = serve(NAMED)
    const manager = new RefreshManager()
    const refetch = await threeParts(manager, true)
    const opened = fetchMock.mock.calls.length
    manager.dispatchRefresh('key-1', 'new-1')
    read('w1', 'new-1', 'v1.aa')
    const disarm = manager.arm('w1', coords('w1'), 'new-1', refetch[1])
    await settle()
    expect(refetch.map((each) => each.mock.calls.length)).toEqual([0, 1, 0])
    expect(fetchMock).toHaveBeenCalledTimes(opened)
    manager.dispatchRefresh('key-1', 'new-1')
    await settle()
    expect(refetch[1]).toHaveBeenCalledTimes(2)
    // the next list, when the set of parts changes, carries the newest key with its held, and is matched by it
    disarm()
    manager.arm('w1', coords('w1'), 'new-1', refetch[1])
    manager.arm('w3', coords('w3'), 'key-3', vi.fn())
    await settle()
    expect(bodyOf(fetchMock).find(({ name }) => name === 'w1')).toMatchObject({ held: 'v1.aa', key: 'new-1' })
    manager.dispatchRefresh('key-1')
    await settle()
    expect(refetch[1]).toHaveBeenCalledTimes(2)
    manager.dispatchRefresh('new-1')
    await settle()
    expect(refetch[1]).toHaveBeenCalledTimes(3)
  })

  it.each([['another class', { ...coords('w1'), class: 'widgetContent' as const }], ['other coordinates', { ...coords('w1'), page: 2 }]])('(d) with the word, %s opens the list again', async (_what, next) => {
    const fetchMock = serve(NAMED)
    const manager = new RefreshManager()
    const refetch = await threeParts(manager, true)
    const opened = fetchMock.mock.calls.length
    manager.arm('w1', next, 'new-1', refetch[1])
    await settle()
    expect(fetchMock).toHaveBeenCalledTimes(opened + 1)
    expect(bodyOf(fetchMock).find(({ name }) => name === 'w1')).toMatchObject({ key: 'new-1' })
  })

  it('(d) without the word a new key opens the list again; a signal of the closed list is dropped', async () => {
    const fetchMock = serve({})
    const manager = new RefreshManager()
    const refetch = await threeParts(manager)
    manager.arm('w1', coords('w1'), 'new-1', refetch[1])
    manager.dispatchRefresh('key-1')
    await settle()
    expect(refetch[1]).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('(e) after another sign-in no key read before it is sent, also after new answers', async () => {
    const fetchMock = serve(NAMED)
    const refetch = await threeParts(refreshManager)
    clearPersonData()
    refreshManager.configure('https://snowplow.example', CRED)
    refreshManager.arm('w3', coords('w3'), 'their-3', refetch[0])
    await settle()
    refreshManager.arm('w4', coords('w4'), 'their-4', refetch[1])
    await settle()
    const keys = bodyOf(fetchMock).map(({ key }) => key)
    expect(keys.filter((key) => key?.startsWith('key-'))).toEqual([])
    expect(keys).toEqual(expect.arrayContaining(['their-3', 'their-4']))
  })
})

/** A part whose read is running when a signal comes: one more read is owed, also when the running one brings a new key. */
describe('a read owed across a new key', () => {
  const running = async (said: Record<string, string> = NAMED) => {
    serve(said)
    read('w0', 'key-0', 'v1.0')
    const manager = new RefreshManager()
    manager.configure('https://snowplow.example', CRED)
    let answered = () => undefined as void
    const refetch = vi.fn(() => new Promise<void>((resolve) => { answered = resolve }))
    const disarm = manager.arm('w0', coords('w0'), 'key-0', refetch)
    await settle()
    const follows = said === NAMED ? 'new-0' : undefined
    manager.dispatchRefresh('key-0', follows)
    manager.dispatchRefresh('key-0', follows)
    const answer = async () => {
      answered()
      await settle()
    }
    return { answer, disarm, manager, refetch }
  }
  /** What the arm hook does in one commit when the entry changes. */
  const armAgain = (state: Awaited<ReturnType<typeof running>>, part = coords('w0')) => {
    state.disarm()
    state.manager.arm('w0', part, 'new-0', state.refetch)
  }

  it.each(['before', 'after'])('armed again %s the running read ends: exactly one more read', async (order) => {
    const state = await running()
    // The answer carries the new key and no digest: nothing on the next opening would catch the signal.
    read('w0', 'new-0')
    if (order === 'before') { armAgain(state) }
    await state.answer()
    if (order === 'after') { armAgain(state) }
    await state.answer()
    await state.answer()
    expect(state.refetch).toHaveBeenCalledTimes(2)
  })

  it('other coordinates (a filter, a page): the owed read goes', async () => {
    const state = await running({})
    armAgain(state, { ...coords('w0'), page: 2 })
    await state.answer()
    await state.answer()
    expect(state.refetch).toHaveBeenCalledTimes(1)
  })

  it('the part leaves the page: the owed read goes', async () => {
    const state = await running({})
    state.disarm()
    await state.answer()
    state.manager.arm('w0', coords('w0'), 'new-0', state.refetch)
    await state.answer()
    expect(state.refetch).toHaveBeenCalledTimes(1)
  })
})
