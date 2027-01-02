// @vitest-environment jsdom
/**
 * THE BYTES OF THE STREAM. A snowplow that takes `key` writes two words in each event: the key we sent, and the key the
 * stream follows the part under from now on (`none`: nothing). Everything here goes over the stand-in network: the
 * list as it is sent, the events as they arrive; nobody calls the manager's own functions for them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { __resetRefreshEntries, getRefreshEntry, markPartUnserved, recordRefreshHeaders, recordRefusedRead, RefreshManager } from './refreshSse'
import { type Answer, bytes, CRED, event, eventsBehind, LIMITS, LONG_NAMES, params, type Sent, sizeOf, streamAnswer, WORD } from './refreshSse.wireFixture'

/** What snowplow does: `streams` it writes to, `lists` it was sent, what each part's `/call` answers. */
const lists: Sent[][] = []
const openedAt: number[] = []
const streams: ReadableStreamDefaultController<Uint8Array>[] = []
/** `null`: served, without the header. */
const answers = new Map<string, Answer | 403 | null>()
const reads: string[] = []
let said: Record<string, string> = WORD
/** What `/refreshes` says where that is another pod than the one `/call` reached. */
let otherPod: Record<string, string> | undefined
let subscribeStatus = 200
/** Another answer than `subscribeStatus` and `said`, by the list and how many came before it. */
let subscribeAnswer: (list: Sent[], before: number) => { headers: Record<string, string>; status: number } | undefined = () => undefined
/** Before a read is answered. */
let onRead: (name: string) => void = () => undefined
/** Written as soon as a stream opens. */
let greeting: (list: Sent[]) => string = () => ''
/** What `/capabilities` says about `refreshes.key`. */
let token: () => Promise<boolean> = () => Promise.resolve(false)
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
  if (answer === 403) {
    recordRefusedRead(name, params(name))
  } else if (answer === null) {
    recordRefreshHeaders(name, params(name), new Headers(said))
  } else {
    const { digest, key } = answer ?? { digest: `v1.${name}`, key: `key-${name}` }
    recordRefreshHeaders(name, params(name), new Headers({ ...said, 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Key': key, ...(digest ? { 'X-Snowplow-Refresh-Digest': digest } : {}) }))
  }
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
  for (const list of [lists, openedAt, streams, reads]) { list.length = 0 }
  for (const map of [answers, disarms, armedWith]) { map.clear() }
  said = WORD
  otherPod = undefined
  onRead = () => undefined
  subscribeStatus = 200
  subscribeAnswer = () => undefined
  greeting = () => ''
  token = () => Promise.resolve(false)
  manager = new RefreshManager()
  manager.configure('https://snowplow.example', CRED, () => token())
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => {
    const list = JSON.parse(init?.body as string) as Sent[]
    lists.push(list)
    openedAt.push(Date.now())
    const { headers, status } = subscribeAnswer(list, lists.length - 1) ?? { headers: subscribeStatus === 200 ? otherPod ?? said : said, status: subscribeStatus }
    if (status !== 200) { return Promise.resolve(new Response('no valid subscription keys', { headers, status })) }
    return Promise.resolve(streamAnswer(headers, greeting(list), (stream) => { streams.push(stream) }))
  }))
})
afterEach(() => {
  manager.reset()
  __resetRefreshEntries()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('an event of two words', () => {
  it('reads the part named by the first word, and only it', async () => {
    await mount('a', 'b')
    await write(event('key-a key-a'))
    expect(reads).toEqual(['a'])
  })

  it('arrives in pieces, after a keepalive, with another behind it', async () => {
    await mount('a', 'b')
    const text = `: keepalive\n\n${event('key-a key-a')}${event('key-b key-b')}`
    await write(text.slice(0, 31))
    expect(reads).toEqual([])
    await write(text.slice(31))
    expect(reads).toEqual(['a', 'b'])
  })

  it('one word, from an older snowplow, reads the part', async () => {
    said = {}
    await mount('a', 'b')
    await write(event('key-b'))
    expect(reads).toEqual(['b'])
  })
})

describe('the key the stream is on', () => {
  it('the event names the key of the new answer: the stream stays, and goes on under the key that was sent', async () => {
    await mount('a', 'b')
    answers.set('a', { digest: 'v1.new', key: 'new-a' })
    await write(event('key-a new-a'))
    await pass(120_000)
    expect(readsOf('a')).toBe(1)
    expect(lists).toHaveLength(1)
    await write(event('key-a new-a'))
    expect(readsOf('a')).toBe(2)
  })

  it('the answer has a key no event has named: opened again after a second, with the newest key and held', async () => {
    await mount('a', 'b')
    answers.set('a', { digest: 'v1.new', key: 'new-a' })
    await write(event('key-a key-a'))
    await pass(900)
    expect(lists).toHaveLength(1)
    await pass(200)
    expect(lists).toHaveLength(2)
    expect(lists[1].find(({ name }) => name === 'a')).toMatchObject({ held: 'v1.new', key: 'new-a' })
    await pass(120_000)
    expect(lists).toHaveLength(2)
  })

  it('an event names the key within that second: nothing is opened', async () => {
    await mount('a')
    answers.set('a', { digest: 'v1.new', key: 'new-a' })
    await write(event('key-a key-a'))
    await pass(500)
    await write(event('key-a new-a'))
    await pass(120_000)
    expect(lists).toHaveLength(1)
  })

  it('`none` at every opening: opened again and again, the waits grow to a minute, and one read for each opening', async () => {
    greeting = (list) => list.filter(({ name }) => name === 'a').map(({ key }) => event(`${key} none`)).join('')
    await mount('a', 'b')
    await pass(10 * 60_000)
    const waits = openedAt.slice(1).map((at, index) => Math.round((at - openedAt[index]) / 1000))
    expect(waits.slice(0, 7)).toEqual([1, 2, 4, 8, 16, 32, 60])
    expect(waits.slice(6).every((wait) => wait === 60)).toBe(true)
    expect(readsOf('a')).toBe(lists.length)
    expect(readsOf('b')).toBe(0)
  })

  it('a part whose waits have grown does not hold back another one', async () => {
    greeting = (list) => list.filter(({ name }) => name === 'a').map(({ key }) => event(`${key} none`)).join('')
    await mount('a', 'b')
    await pass(50_000)
    const before = lists.length
    answers.set('b', { digest: 'v1.new', key: 'new-b' })
    await write(event('key-b key-b'))
    await pass(1100)
    expect(lists).toHaveLength(before + 1)
  })

  it('a part the stream follows under nothing is not called live, until an event names its key', async () => {
    await mount('a')
    expect(manager.isArmed('a')).toBe(true)
    await write(event('key-a none'))
    expect(manager.isArmed('a')).toBe(false)
    await write(event('key-a key-a'))
    expect(manager.isArmed('a')).toBe(true)
  })

  it('a part that is not served keeps the stream open: there is no key to compare', async () => {
    await mount('a', 'b')
    answers.set('a', 403)
    await write(event('key-a none'))
    await pass(120_000)
    expect(readsOf('a')).toBe(1)
    expect(lists).toHaveLength(1)
  })
})

describe('what is read when a stream has opened', () => {
  it('nothing, where the answer has not changed meanwhile', async () => {
    await mount('a', 'b')
    await pass(60_000)
    expect(reads).toEqual([])
  })

  it('the stream ended and the next one takes `key`: no part is read by itself, its held says what it has', async () => {
    await mount('a', 'b')
    streams.at(-1)!.close()
    await pass(60_000)
    expect(lists).toHaveLength(2)
    expect(reads).toEqual([])
  })

  // A 400 to a list with names says nothing about the same list without them, so that one is sent too, once.
  it.each([200, 400])('an older snowplow answers (%s) a list sent with keys: every part is read, and the list goes out once more without', async (status) => {
    await mount('a', 'b')
    said = {}
    subscribeStatus = status
    await mount('c')
    await pass(60_000)
    expect(new Set(reads)).toEqual(new Set(['a', 'b', 'c']))
    expect(lists).toHaveLength(3)
    expect(lists.at(-1)?.map(({ name }) => name).sort()).toEqual(['a', 'b', 'c'])
    expect(lists.at(-1)?.some((coord) => 'key' in coord)).toBe(false)
  })

  it('a newer snowplow says the word on the stream alone: opened once more, now with the keys, and nothing is read', async () => {
    said = {}
    take('a')
    said = WORD
    await pass(60_000)
    expect(lists.map((list) => list[0].key)).toEqual([undefined, 'key-a'])
    expect(reads).toEqual([])
  })
})

describe('no `key` before an answer has said that it is taken', () => {
  it('no part is served: no stream is opened', async () => {
    said = {}
    answers.set('a', 403).set('b', 403)
    await mount('a', 'b')
    await pass(60_000)
    expect(lists).toHaveLength(0)
  })

  it('one part served and one not: the list holds the served one, without a key', async () => {
    said = {}
    answers.set('b', 403)
    await mount('a', 'b')
    await pass(60_000)
    expect(lists).toHaveLength(1)
    expect(lists[0]).toEqual([expect.objectContaining({ held: 'v1.a', name: 'a' })])
    expect(lists[0][0]).not.toHaveProperty('key')
  })

  it('a part served, and later not, is listed without `key`', async () => {
    said = {}
    await mount('a')
    markPartUnserved('a')
    await mount('b')
    expect(lists.at(-1)?.map(({ held, name }) => [name, held])).toEqual([['a', 'v1.a'], ['b', 'v1.b']])
  })

  it('once it is said, the part that is not served goes along under a name of our own', async () => {
    answers.set('b', 403)
    await mount('a', 'b')
    const sent = lists.at(-1)!.find(({ name }) => name === 'b')
    expect(sent).toMatchObject({ held: 'none' })
    expect(sent?.key).toMatch(/^[0-9a-f]{64}$/)
    expect(manager.isArmed('b')).toBe(false)
  })
})

describe('`refreshes.key` in /capabilities, when no part is served', () => {
  beforeEach(() => {
    // these answers carry no word: only the token says it
    token = () => Promise.resolve(true)
    answers.set('a', 403).set('b', 403)
  })

  it('the list opens under our own names, and a part served later is read and followed', async () => {
    await mount('a', 'b')
    expect(lists).toHaveLength(1)
    expect(lists[0].map(({ held, name }) => [name, held])).toEqual([['a', 'none'], ['b', 'none']])
    const ours = lists[0][0].key!
    expect(ours).toMatch(/^[0-9a-f]{64}$/)
    answers.set('a', { digest: 'v1.a', key: 'key-a' })
    await write(event(`${ours} key-a`))
    expect(reads).toEqual(['a'])
    expect(manager.isArmed('a')).toBe(true)
    // the report's second word was the key of the answer: the stream stays, and goes on under our name
    await pass(120_000)
    expect(lists.length).toBeLessThanOrEqual(2)
    expect(readsOf('a')).toBeLessThanOrEqual(2)
  })

  it('comes after the first list: that one did not wait, and one more goes out with the names', async () => {
    let arrive: (says: boolean) => void = () => undefined
    token = () => new Promise((resolve) => { arrive = resolve })
    answers.delete('a')
    said = {}
    await mount('a', 'b')
    expect(lists.map((list) => list.map(({ name }) => name))).toEqual([['a']])
    // the stream has answered for itself by now, without the word: the token of a newer snowplow is not this one's
    arrive(true)
    await pass(60_000)
    expect(lists).toHaveLength(1)
  })

  it('comes while the first list has no answer yet: one more goes out with the names, then quiet', async () => {
    let arrive: (says: boolean) => void = () => undefined
    token = () => new Promise((resolve) => { arrive = resolve })
    await mount('a', 'b')
    expect(lists).toHaveLength(0)
    arrive(true)
    await pass(60_000)
    expect(lists).toHaveLength(1)
    expect(lists[0].every(({ held, key }) => held === 'none' && !!key)).toBe(true)
  })

  it('snowplow is taken back: the 400 to our names ends them, with no loop; /refreshes brings them back when it says the word, /call does not', async () => {
    said = {}
    subscribeStatus = 400
    await mount('a', 'b')
    await pass(60_000)
    expect(lists).toHaveLength(1)
    // each part is read once more, and that is all
    expect(reads.length).toBeLessThanOrEqual(2)

    subscribeStatus = 200
    await mount('c')
    await pass(60_000)
    expect(lists.at(-1)?.map(({ name }) => name)).toEqual(['c'])
    expect(lists.at(-1)?.[0]).not.toHaveProperty('key')

    said = WORD
    otherPod = {}
    await mount('d')
    await pass(60_000)
    expect(lists.at(-1)?.map(({ name }) => name).sort()).toEqual(['c', 'd'])
    expect(lists.at(-1)?.some(({ key }) => !!key)).toBe(false)

    otherPod = undefined
    await mount('e')
    await pass(60_000)
    expect(lists.at(-1)?.map(({ name }) => name).sort()).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(lists.at(-1)?.every(({ key }) => !!key)).toBe(true)
  })
})

describe('a part served without a key', () => {
  beforeEach(() => {
    answers.set('a', null)
    // Snowplow derives another key for it, so a name of our own always brings an event.
    greeting = (list) => list.filter(({ key }) => /^[0-9a-f]{64}$/.test(key ?? '')).map(({ key, name }) => event(`${key} derived-${name}`)).join('')
  })

  it('is listed under a name of our own, without held, then under the key the event named, and read once for all openings', async () => {
    await mount('a', 'b')
    await pass(120_000)
    expect(lists).toHaveLength(1)
    const sent = lists[0].find(({ name }) => name === 'a')!
    expect(sent.key).toMatch(/^[0-9a-f]{64}$/)
    expect(sent).not.toHaveProperty('held')
    expect(reads).toEqual(['a'])
    expect(manager.isArmed('a')).toBe(false)
    await mount('c')
    expect(lists).toHaveLength(2)
    expect(lists[1].find(({ name }) => name === 'a')?.key).toBe('derived-a')
    await mount('d')
    await pass(120_000)
    expect(lists).toHaveLength(3)
    expect(reads).toEqual(['a'])
  })

  it('an event on that name reads it, whatever key the stream is on for it', async () => {
    await mount('a', 'b')
    const { key } = lists[0].find(({ name }) => name === 'a')!
    await write(event(`${key} another-key`))
    await pass(120_000)
    expect(readsOf('a')).toBe(2)
    expect(lists).toHaveLength(1)
  })

  it('`none` for it at every opening: the waits grow, and there is no circle of reads', async () => {
    greeting = (list) => list.filter(({ name }) => name === 'a').map(({ key }) => event(`${key} none`)).join('')
    await mount('a', 'b')
    await pass(10 * 60_000)
    const waits = openedAt.slice(1).map((at, index) => Math.round((at - openedAt[index]) / 1000))
    expect(waits.slice(0, 7)).toEqual([1, 2, 4, 8, 16, 32, 60])
    expect(readsOf('a')).toBeLessThanOrEqual(2 * lists.length)
    expect(readsOf('b')).toBe(0)
  })

  it('a part that had a key keeps it as its name when an answer comes without one', async () => {
    answers.delete('a')
    await mount('a', 'b')
    answers.set('a', null)
    await write(event('key-a key-a'))
    await pass(120_000)
    expect(lists).toHaveLength(2)
    expect(lists[1].find(({ name }) => name === 'a')).toMatchObject({ key: 'key-a' })
    expect(lists[1].find(({ name }) => name === 'a')).not.toHaveProperty('held')
    await write(event('key-a key-a'))
    expect(readsOf('a')).toBe(3)
  })

  it('an older snowplow never hears of it', async () => {
    said = {}
    await mount('a', 'b')
    await pass(60_000)
    expect(lists).toHaveLength(1)
    expect(lists[0].map(({ name }) => name)).toEqual(['b'])
    expect(reads).toEqual([])
  })
})

describe('a list that is longer with its keys than an older snowplow takes', () => {
  const keyOf = (name: string, round = 'a') => `${round}${name.slice(24, 26)}`.padEnd(64, '0')

  const open = async () => {
    LONG_NAMES.forEach((name) => { answers.set(name, { digest: `v1.${name.slice(24, 26)}${'d'.repeat(30)}`, key: keyOf(name) }) })
    LONG_NAMES.forEach(take)
    await pass(220)
  }

  it('the second list, as soon as the first answer has named the limits, holds every part with its key', async () => {
    await open()
    await pass(60_000)
    expect(lists).toHaveLength(2)
    expect(sizeOf(lists[0])).toBeLessThanOrEqual(16_384)
    expect(lists[0].some(({ key }) => !key) || lists[0].length < 44).toBe(true)
    expect(lists[1]).toHaveLength(44)
    expect(lists[1].every(({ held, key }) => !!key && !!held)).toBe(true)
    expect(sizeOf(lists[1])).toBeGreaterThan(16_384)
    expect(reads).toEqual([])
  })

  it('only the first parts fit with their names: a new key of one without a name sends the list again, once', async () => {
    said = { 'X-Snowplow-Refreshes-Accepts': 'key' }
    await open()
    await pass(60_000)
    expect(lists).toHaveLength(1)
    const { 43: last } = LONG_NAMES
    expect(lists[0][0].key).toBeDefined()
    expect(lists[0].find(({ name }) => name === last)).toMatchObject({ held: (answers.get(last) as Answer).digest })
    expect(lists[0].find(({ name }) => name === last)).not.toHaveProperty('key')

    answers.set(last, { digest: 'v1.changed', key: keyOf(last, 'b') })
    await write(event(`${keyOf(last)} ${keyOf(last, 'b')}`))
    await pass(60_000)
    expect(readsOf(last)).toBe(1)
    expect(lists).toHaveLength(2)
    expect(lists[1].find(({ name }) => name === last)).toMatchObject({ held: 'v1.changed' })
  })

  it.each([['snowplow compares what the second list holds', true], ['control: with nothing compared there is no event', false]])('a part changes between the two lists: %s', async (_what, compares) => {
    greeting = compares ? (list) => eventsBehind(list, (name) => answers.get(name) as Answer) : () => ''
    await open()
    expect(lists).toHaveLength(1)
    const { 43: last } = LONG_NAMES
    answers.set(last, { digest: 'v1.changed', key: keyOf(last, 'b') })
    await pass(60_000)
    expect(lists[1]).toHaveLength(44)
    expect(readsOf(last)).toBe(compares ? 1 : 0)
    expect(lists).toHaveLength(2)
    expect(reads.filter((name) => name !== last)).toEqual([])
  })
})

describe('a list with names that this snowplow does not take', () => {
  const open = async () => {
    LONG_NAMES.forEach((name) => { answers.set(name, { digest: `v1.${name.slice(24, 26)}${'d'.repeat(30)}`, key: `a${name.slice(24, 26)}`.padEnd(64, '0') }) })
    LONG_NAMES.forEach(take)
    await pass(60_000)
    expect(lists).toHaveLength(2)
    expect(sizeOf(lists[1])).toBeGreaterThan(16_384)
    streams.at(-1)!.close()
  }

  it('400 without the word: once more, every part, without names and within 16,384 bytes', async () => {
    await open()
    said = {}
    subscribeAnswer = (list) => {
      reads.length = 0
      return sizeOf(list) > 16_384 || list.some(({ key }) => key) ? { headers: {}, status: 400 } : undefined
    }
    await pass(120_000)
    expect(lists).toHaveLength(4)
    expect(lists[3]).toHaveLength(44)
    expect(lists[3].every(({ held, key }) => !!held && key === undefined)).toBe(true)
    expect(sizeOf(lists[3])).toBeLessThanOrEqual(16_384)
    // Counted from the opening of the last list on: each part is read once after it.
    expect([...reads].sort()).toEqual(LONG_NAMES)
  })

  it.each([
    ['413 that names a shorter limit', 413, { ...WORD, 'X-Snowplow-Refreshes-Max-Bytes': '16384' }],
    ['400 with the word', 400, { 'X-Snowplow-Refreshes-Accepts': 'key' }],
  ])('%s: once more, every part, with as many names as fit', async (_what, status, headers) => {
    await open()
    subscribeAnswer = (list) => ({ headers, status: sizeOf(list) > 16_384 ? status : 200 })
    await pass(120_000)
    expect(lists).toHaveLength(4)
    expect(lists[3]).toHaveLength(44)
    expect(sizeOf(lists[3])).toBeLessThanOrEqual(16_384)
    expect(lists[3].some(({ key }) => key)).toBe(true)
    expect(lists[3].some(({ key }) => !key)).toBe(true)
  })

  it.each([200, 400])('two servers answer the lists in turn, the one without the word with %s: the openings get rarer', async (status) => {
    subscribeAnswer = (_list, before) => (before % 2 ? { headers: WORD, status: 200 } : { headers: {}, status })
    await mount('a', 'b')
    await pass(600_000)
    process.stdout.write(`in turn, ${status}: ${lists.length} openings in ten minutes\n`)
    expect(lists.length).toBeGreaterThan(4)
    expect(lists.length).toBeLessThan(70)
  })
})

describe('a part that leaves the page and comes back before the list is sent again', () => {
  it('the list goes out again, with what the part holds', async () => {
    await mount('a', 'b')
    disarms.get('a')!()
    await pass(0)
    await write(event('key-a key-a'))
    expect(reads).toEqual([])
    armedWith.delete('a')
    take('a')
    await pass(500)
    expect(lists).toHaveLength(2)
    expect(lists[1].find(({ name }) => name === 'a')).toMatchObject({ held: 'v1.a', key: 'key-a' })
  })

  it('within one commit it has not left: nothing is sent', async () => {
    await mount('a', 'b')
    disarms.get('a')!()
    armedWith.delete('a')
    take('a')
    await pass(60_000)
    expect(lists).toHaveLength(1)
  })
})

/** A rolling update: `/refreshes` is answered by a pod that does not take `key`, `/call` by one that does, or by both in turn. */
describe('two pods, one that takes `key` and one that does not: ten minutes, 45 parts', () => {
  const parts = Array.from({ length: 45 }, (_unused, index) => `p${index}`)

  it.each([
    ['the keys stay', () => undefined],
    ['the reads reach both in turn, and each names the keys its own way', (name: string, count: number) => {
      said = count % 2 ? WORD : LIMITS
      answers.set(name, { digest: `v1.${name}`, key: `key-${name}-${count % 2}` })
    }],
    ['each read brings another key', (name: string, count: number) => { answers.set(name, { digest: `v1.${name}`, key: `key-${name}-${count}` }) }],
  ] as const)('%s: the page is not read round and round', async (what, before) => {
    otherPod = {}
    onRead = (name) => { before(name, reads.length) }
    parts.forEach(take)
    await pass(600_000)
    const late = openedAt.filter((at) => at - openedAt[0] > 60_000).length
    process.stdout.write(`two pods, ${what}: the page read ${(reads.length / parts.length).toFixed(1)} times, ${lists.length} openings, ${late} of them after the first minute\n`)
    expect(reads.length / parts.length).toBeLessThanOrEqual(2)
    expect(late).toBe(0)
  })
})
