// @vitest-environment jsdom
/**
 * OPENING A PAGE READS EACH PART ONCE. A part whose answer snowplow does not store (data from outside the cluster) has no
 * digest to compare, and the list of parts grows while a page loads. The stand-in snowplow is that of refreshSse.wire.test.ts,
 * with an answer to `/refreshes` that can be held back: the list as it is sent, the events as they arrive.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { __resetRefreshEntries, getRefreshEntry, recordRefreshHeaders, RefreshManager, toldKeyOf } from './refreshSse'
import { type Answer, bytes, CRED, event, params, type Sent, streamAnswer, WORD } from './refreshSse.wireFixture'

/** The lists snowplow was sent, each with its stream and what ends it from the page's side. */
const lists: Sent[][] = []
const streams: ReadableStreamDefaultController<Uint8Array>[] = []
const signals: AbortSignal[] = []
/** What each part's `/call` answers; `null`: not stored, so without the headers. */
const answers = new Map<string, Answer | null>()
const reads: string[] = []
/** Before a read is answered. */
let onRead: (name: string) => void
/** Whether `/refreshes` may answer yet, with what it refuses the list, and what it writes as soon as a stream opens. */
let answered: () => Promise<void>
let refusedWith: number | undefined
let greeting: (list: Sent[]) => string
/** The key snowplow derives for a part whose answer it does not store. A name of our own is never that one, so it brings an event. */
let derived: (name: string) => string
const eventsForUnstored = (list: Sent[]) => list.filter(({ held, key, name }) => answers.get(name) === null && held === undefined && key !== derived(name))
  .map(({ key, name }) => event(`${key} ${derived(name)}`)).join('')
let session: string
let manager: RefreshManager

const write = async (text: string) => {
  streams.at(-1)!.enqueue(bytes(text))
  await vi.advanceTimersByTimeAsync(0)
}
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const readsOf = (name: string) => reads.filter((read) => read === name).length

/** One `/call`, recorded as hooks/widgetRequest.ts records it, and what the arm hook does with it: armed again only when the entry is another one. */
const disarms = new Map<string, () => void>()
const armedWith = new Map<string, unknown>()
const take = (name: string) => {
  const answer = answers.get(name)
  const { digest, key } = answer ?? { digest: `v1.${name}`, key: `key-${name}` }
  const stored = { 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Key': key, ...(digest ? { 'X-Snowplow-Refresh-Digest': digest } : {}) }
  recordRefreshHeaders(name, params(name), new Headers({ ...WORD, ...(answer === null ? {} : stored) }))
  const entry = getRefreshEntry(name)
  if (!entry || armedWith.get(name) === entry) { return }
  disarms.get(name)?.()
  armedWith.set(name, entry)
  disarms.set(name, manager.arm(name, entry.coords, entry.key, () => {
    reads.push(name)
    onRead(name)
    take(name)
    return Promise.resolve()
  }, entry.bodyOnly, undefined, entry.quiet))
}
const mount = async (...names: string[]) => {
  names.forEach(take)
  await pass(500)
}

beforeEach(() => {
  vi.useFakeTimers()
  __resetRefreshEntries()
  for (const list of [lists, streams, signals, reads]) { list.length = 0 }
  for (const map of [answers, disarms, armedWith]) { map.clear() }
  onRead = () => undefined
  answered = () => Promise.resolve()
  refusedWith = undefined
  greeting = () => ''
  derived = (name) => `derived-${name}`
  session = 'token-1'
  manager = new RefreshManager()
  manager.configure('https://snowplow.example', { ...CRED, getAccessToken: () => session })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    const list = JSON.parse(init?.body as string) as Sent[]
    lists.push(list)
    signals.push(init!.signal!)
    await answered()
    if (refusedWith) { return new Response('no valid subscription keys', { headers: WORD, status: refusedWith }) }
    return streamAnswer(WORD, greeting(list), (stream) => { streams.push(stream) })
  }))
})
afterEach(() => {
  manager.reset()
  __resetRefreshEntries()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('one opening after the other, and a part whose answer snowplow does not store', () => {
  const sentAs = (at: number) => lists[at].find(({ name }) => name === 'a')
  beforeEach(() => {
    answers.set('a', null)
    greeting = eventsForUnstored
  })

  it('20 such parts that answer one after the other: each is read once, whatever number of openings', async () => {
    const parts = Array.from({ length: 20 }, (_unused, index) => `slow${index}`)
    for (const part of parts) {
      answers.set(part, null)
      // eslint-disable-next-line no-await-in-loop -- one after the other is the point
      await mount(part)
    }
    await pass(60_000)
    expect(lists).toHaveLength(20)
    expect(Math.max(...parts.map(readsOf))).toBe(1)
    expect(Math.min(...parts.map(readsOf))).toBe(1)
  })

  it('its key is another one by now (rights that changed): the opening brings an event, and it is read', async () => {
    await mount('a', 'b')
    derived = (name) => `moved-${name}`
    await mount('c')
    await pass(1000)
    expect(readsOf('a')).toBe(2)
    await mount('d')
    expect(sentAs(2)?.key).toBe('moved-a')
    expect(readsOf('a')).toBe(2)
  })

  it('the reason was a passing one: the one read is stored, and the part is followed from there on', async () => {
    onRead = () => { answers.set('a', { digest: 'v1.a', key: 'derived-a' }) }
    await mount('a', 'b')
    await pass(60_000)
    expect(readsOf('a')).toBe(1)
    expect(lists).toHaveLength(1)
    expect(manager.isArmed('a')).toBe(true)
    onRead = () => undefined
    await mount('c')
    await pass(60_000)
    expect(sentAs(1)).toMatchObject({ held: 'v1.a', key: 'derived-a' })
    expect(readsOf('a')).toBe(1)
  })

  it('the stream broke off: what happened meanwhile reached nobody, so it is read once more, and only then', async () => {
    await mount('a', 'b')
    streams.at(-1)!.close()
    await pass(60_000)
    expect(lists).toHaveLength(2)
    expect(reads).toEqual(['a', 'a'])
    await mount('c')
    await pass(60_000)
    expect(reads).toEqual(['a', 'a'])
  })

  it('another token: the old stream ends before the new one opens, and it is read once more', async () => {
    await mount('a', 'b')
    session = 'token-2'
    let connect: () => void = () => undefined
    answered = () => new Promise<void>((resolve) => { connect = resolve })
    await mount('c')
    expect(lists).toHaveLength(2)
    expect(signals[0].aborted).toBe(true)
    expect(readsOf('a')).toBe(1)
    connect()
    await pass(1000)
    expect(readsOf('a')).toBe(2)
    expect(readsOf('b')).toBe(0)
  })

  it('its one read waits for the event where snowplow sends it later (its permissions are not complete yet)', async () => {
    greeting = () => ''
    await mount('a', 'b')
    await pass(5000)
    expect(reads).toEqual([])
    await write(eventsForUnstored(lists[0]))
    expect(reads).toEqual(['a'])
  })

  it('a change reported while that read runs is read after it: none is lost', async () => {
    let twice = true
    onRead = () => {
      if (!twice) { return }
      twice = false
      manager.dispatchRefresh(sentAs(0)!.key!, 'derived-a')
    }
    await mount('a', 'b')
    await pass(60_000)
    expect(reads).toEqual(['a', 'a'])
  })

  it('under the key it had while it was stored it is read by itself once: no event is sure to come', async () => {
    answers.set('a', { digest: 'v1.a', key: 'derived-a' })
    await mount('a', 'b')
    answers.set('a', null)
    await write(event('derived-a derived-a'))
    expect(reads).toEqual(['a'])
    await mount('c')
    await mount('d')
    await pass(60_000)
    expect(lists.at(-1)?.find(({ name }) => name === 'a')).toMatchObject({ key: 'derived-a' })
    expect(reads).toEqual(['a', 'a'])
  })

  it('it left the page and came back with the answer of before: read once more', async () => {
    await mount('a', 'b')
    disarms.get('a')!()
    await pass(500)
    const entry = getRefreshEntry('a')!
    manager.arm('a', entry.coords, entry.key, () => { reads.push('a') }, entry.bodyOnly, undefined, entry.quiet)
    await pass(1000)
    expect(readsOf('a')).toBe(2)
  })

  it('another person signs in: nothing the first one\'s events named goes out for them, and the part has its one read again', async () => {
    await mount('a', 'b')
    await mount('c')
    expect(sentAs(1)?.key).toBe('derived-a')
    __resetRefreshEntries()
    manager.forgetKeys()
    session = 'token-of-another-person'
    derived = (name) => `theirs-${name}`
    reads.length = 0
    armedWith.clear()
    await mount('a', 'b', 'c')
    await pass(1000)
    expect(signals[1].aborted).toBe(true)
    expect(JSON.stringify(lists.slice(2))).not.toContain('derived-a')
    expect(sentAs(2)?.key).toMatch(/^[0-9a-f]{64}$/)
    expect(readsOf('a')).toBe(1)
  })

  it('the key an event named counts for one filter, range or page of the part only, and not past the sign-out', async () => {
    await mount('a', 'b')
    const { coords } = getRefreshEntry('a')!
    expect(toldKeyOf('a', coords)).toBe('derived-a')
    expect(toldKeyOf('a', { ...coords, extras: { range: '7d' } })).toBeUndefined()
    manager.forgetKeys()
    expect(toldKeyOf('a', coords)).toBeUndefined()
  })

  it('a real event reads it at any time; only the read of the opening may be answered with an older response', async () => {
    const older: boolean[] = []
    onRead = (name) => {
      if (name === 'a') { older.push(manager.takeOlderResponse('a')) }
    }
    await mount('a', 'b')
    const { key } = sentAs(0)!
    await write(event(`${key} derived-a`))
    expect(older).toEqual([true, false])
  })
})

describe('the open stream goes on until the next one is connected', () => {
  let connect: () => void
  const openNext = async (name: string) => {
    answered = () => new Promise<void>((resolve) => { connect = resolve })
    await mount(name)
  }

  it('a change told on the old one while the new one is on its way is read, once', async () => {
    await mount('a', 'b')
    await openNext('c')
    expect(lists).toHaveLength(2)
    expect(signals[0].aborted).toBe(false)
    answers.set('a', { digest: 'v1.new', key: 'key-a' })
    streams[0].enqueue(bytes(event('key-a key-a')))
    await pass(0)
    connect()
    await pass(60_000)
    expect(signals[0].aborted).toBe(true)
    expect(signals[1].aborted).toBe(false)
    expect(reads).toEqual(['a'])
  })

  it('an opening on its way is not given up: whatever arrives meanwhile goes into one next list', async () => {
    await openNext('a')
    for (const name of ['b', 'c', 'd']) {
      // eslint-disable-next-line no-await-in-loop -- one after the other is the point
      await mount(name)
    }
    expect(lists).toHaveLength(1)
    expect(signals[0].aborted).toBe(false)
    answered = () => Promise.resolve()
    connect()
    await pass(60_000)
    expect(lists.map((list) => list.length)).toEqual([1, 4])
    expect(reads).toEqual([])
  })

  it('an opening that hangs is replaced by the next change of the list', async () => {
    await openNext('a')
    await pass(30_000)
    answered = () => Promise.resolve()
    await mount('b')
    expect(signals[0].aborted).toBe(true)
    expect(lists.map((list) => list.length)).toEqual([1, 2])
    expect(signals[1].aborted).toBe(false)
  })

  it('the old one broke off meanwhile: a part without a digest is read once more', async () => {
    answers.set('a', { key: 'key-a' })
    await mount('a', 'b')
    expect(reads).toEqual(['a'])
    await openNext('c')
    streams[0].close()
    await pass(0)
    connect()
    await pass(60_000)
    expect(lists).toHaveLength(2)
    expect(reads).toEqual(['a', 'a'])
  })

  it.each([400, 413])('the new one is refused (%s): the old one is still followed, and its end is noticed', async (status) => {
    await mount('a', 'b')
    refusedWith = status
    await mount('c')
    expect(signals[0].aborted).toBe(false)
    const before = lists.length
    await write(event('key-b key-b'))
    expect(reads).toEqual(['b'])
    refusedWith = undefined
    streams[0].close()
    await pass(60_000)
    expect(lists.length).toBeGreaterThan(before)
  })

  it('a part that leaves opens nothing; when the last one has left the stream ends', async () => {
    await mount('a', 'b')
    disarms.get('a')!()
    await pass(60_000)
    expect(lists).toHaveLength(1)
    expect(signals[0].aborted).toBe(false)
    disarms.get('b')!()
    await pass(500)
    expect(lists).toHaveLength(1)
    expect(signals[0].aborted).toBe(true)
  })
})

/** A rolling update: `/refreshes` is answered by a pod that does not take `key`, `/call` by one that does, or by both in turn. */

describe('parts of both kinds on one page', () => {
  it('a part without a digest, once after it is listed and not at the next openings', async () => {
    answers.set('a', { key: 'key-a' })
    await mount('a', 'b')
    await pass(60_000)
    expect(reads).toEqual(['a'])
    await mount('c')
    await pass(60_000)
    expect(lists).toHaveLength(2)
    expect(reads).toEqual(['a'])
  })

  it('a change in the cluster while the next stream is opening reaches the part that has a digest, and the other one is not read for it', async () => {
    answers.set('outside', null)
    // What snowplow does when it opens: the event of a part without a digest, and of one that holds something else than it would answer now.
    greeting = (list) => `${eventsForUnstored(list)}${list.filter(({ held, name }) => held && held !== (answers.get(name)?.digest ?? `v1.${name}`)).map(({ key }) => event(`${key} ${key}`)).join('')}`
    await mount('outside', 'cluster')
    expect(reads).toEqual(['outside'])
    // The change comes after the next list was sent, and no event tells of it on the open stream.
    answered = () => {
      answers.set('cluster', { digest: 'v2.cluster', key: 'key-cluster' })
      return Promise.resolve()
    }
    await mount('another')
    await pass(60_000)
    expect(reads).toEqual(['outside', 'cluster'])
  })
})
