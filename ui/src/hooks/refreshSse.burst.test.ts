// @vitest-environment jsdom
/**
 * MANY PARTS WHOSE KEYS CHANGE AT ONCE, and two server copies that do not agree. The stream manager and its records are
 * real; snowplow and the arm hook are stand-ins with stated timings: a `/call` takes 20 ms, a signal follows an opening
 * after 10 ms. A signal goes under the `key` the list named, with the key the stream is on as its second word, or, for a part
 * that named none, under the server's own.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { __resetRefreshEntries, recordRefreshHeaders, RefreshManager, type RefreshCoords } from './refreshSse'

const READ_MS = 20
const SIGNAL_MS = 10
const CRED = { getAccessToken: () => 'test-token', resume: () => Promise.resolve('resumed' as const) }

interface Part { serverKey: string; content: string; shown: string; reads: number }

/** `/call`'s digest and key for the next read, and whether the server thinks `held` is current on an opening. */
interface Server {
  answer: (part: Part, name: string) => { key: string; digest: string }
  current: (part: Part, held: string | undefined) => boolean
  /** The key the server derives for the part now: the second word of a signal. */
  follows?: (part: Part) => string
}

const world = (count: number, server: Server, accepts = true) => {
  const parts = new Map<string, Part>()
  const manager = new RefreshManager()
  const disarm = new Map<string, () => void>()
  const armedKey = new Map<string, string>()
  let openings = 0
  let listed: { held?: string; key?: string; name: string }[] = []
  let send: (name: string) => void = () => undefined

  const coords = (name: string): RefreshCoords => ({ class: 'widgets', group: 'g', name, namespace: 'ns', resource: 'r', version: 'v1' })

  const record = (name: string, key: string, digest: string) => {
    const headers = new Headers({ 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Digest': digest, 'X-Snowplow-Refresh-Key': key, ...(accepts ? { 'X-Snowplow-Refreshes-Accepts': 'key' } : {}) })
    recordRefreshHeaders(name, new URLSearchParams({ apiVersion: 'g/v1', name, namespace: 'ns', resource: 'r' }), headers)
  }

  /** What the arm hook does when the entry's key changes: the old one disarms, the new one arms, in one go. */
  const arm = (name: string, key: string) => {
    if (armedKey.get(name) === key) { return }
    disarm.get(name)?.()
    armedKey.set(name, key)
    // as the arm hook does before every arm
    manager.configure('https://snowplow.example', CRED)
    disarm.set(name, manager.arm(name, coords(name), key, () => new Promise<void>((resolve) => {
      setTimeout(() => {
        const part = parts.get(name)!
        part.reads += 1
        const next = server.answer(part, name)
        // a server that is not told our name signals under the key of the latest answer
        part.serverKey = next.key
        record(name, next.key, next.digest)
        part.shown = next.digest
        arm(name, next.key)
        resolve()
      }, READ_MS)
    })))
  }

  vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => {
    openings += 1
    listed = JSON.parse(init?.body as string) as typeof listed
    const mineListed = listed
    let open = true
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        send = (signalName) => {
          const named = mineListed.find((coord) => coord.key === signalName)
          const part = named && parts.get(named.name)
          const second = part ? ` ${server.follows?.(part) ?? part.serverKey}` : ''
          if (open) { controller.enqueue(new TextEncoder().encode(`event: refresh\ndata: ${signalName}${second}\n\n`)) }
        }
        init?.signal?.addEventListener('abort', () => {
          open = false
          try {
            controller.close()
          } catch { /* already closed */ }
        })
        const mine = send
        listed.forEach((coord) => {
          const part = parts.get(coord.name)!
          if (!server.current(part, coord.held)) {
            setTimeout(() => { mine(coord.key ?? part.serverKey) }, SIGNAL_MS)
          }
        })
      },
    })
    return Promise.resolve(new Response(body, { headers: { ...(accepts ? { 'X-Snowplow-Refreshes-Accepts': 'key' } : {}), 'X-Snowplow-Refreshes-Max-Bytes': '524288', 'X-Snowplow-Refreshes-Max-Entries': '512' }, status: 200 }))
  }))

  const start = async () => {
    for (let index = 0; index < count; index += 1) {
      const name = `part-${index}`
      parts.set(name, { content: 'v1.old', reads: 0, serverKey: `old-${index}`, shown: 'v1.old' })
      record(name, `old-${index}`, 'v1.old')
      arm(name, `old-${index}`)
    }
    await vi.advanceTimersByTimeAsync(5000)
  }

  return {
    listed: () => listed,
    manager,
    openings: () => openings,
    parts,
    reads: () => [...parts.values()].reduce((sum, part) => sum + part.reads, 0),
    /** Writes to the stream that is open at this moment: a closed one drops it. */
    sender: () => send,
    /** A signal on the stream that is open now, under the name it listed the part by. */
    signal: (name: string) => {
      const coord = listed.find((each) => each.name === name)
      send(coord?.key ?? armedKey.get(name)!)
    },
    start,
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => {
  __resetRefreshEntries()
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Every part's content and server key change at once, and the signals go out on the open stream. */
const burst = async (count: number, at: (index: number) => number) => {
  const state = world(count, {
    answer: (part) => ({ digest: part.content, key: part.serverKey }),
    current: (part, held) => held === part.content,
  })
  await state.start()
  const openingsBefore = state.openings()
  let index = 0
  for (const [name, part] of state.parts) {
    part.content = 'v1.new'
    const oldKey = part.serverKey
    part.serverKey = `new-${index}`
    // the change is told once, on the stream open at that moment, under the name it had listed
    const listedAs = state.listed().find((each) => each.name === name)?.key ?? oldKey
    const stream = state.sender()
    setTimeout(() => { stream(listedAs) }, at(index))
    index += 1
  }
  await vi.advanceTimersByTimeAsync(60_000)
  const behind = [...state.parts.values()].filter((part) => part.shown !== 'v1.new').length
  state.manager.reset()
  return { behind, openings: state.openings() - openingsBefore, reads: state.reads() }
}

const SHAPES: [string, (count: number) => (index: number) => number][] = [
  ['all within 20 ms', (count) => (index) => (index * 20) / count],
  ['spread over 500 ms', (count) => (index) => (index * 500) / count],
  ['11 of 18 within 20 ms, the rest at 500 ms', (count) => (index) => (index < Math.round((count * 11) / 18) ? index % 20 : 500)],
]

describe('keys that change at once', () => {
  it.each([18, 50].flatMap((count) => SHAPES.map(([shape, at]) => [count, shape, at] as const)))('%i parts, signals %s: every part is read', async (count, shape, at) => {
    const result = await burst(count, at(count))
    process.stdout.write(`burst | ${count} parts | ${shape} | still to read ${result.behind} | openings ${result.openings} | reads ${result.reads}\n`)
    expect(result.behind).toBe(0)
  })
})

/** Two server copies: every read gives a part its other key; `differs`, the other copy also answers other bytes. */
const copies = (count: number, differs: boolean) => {
  let serial = 0
  const state = world(count, {
    answer: (part) => {
      serial += 1
      return { digest: differs ? `v1.${serial}` : 'v1.old', key: `key-${part.reads % 2}-${part.serverKey}` }
    },
    current: (_part, held) => !differs && held === 'v1.old',
    follows: () => 'key-of-the-other-copy',
  })
  return state
}

describe('two server copies, 60 simulated seconds', () => {
  it.each([1, 30])('%i parts, `held` equal, with the word: one opening for all, one read each, then quiet', async (count) => {
    const state = copies(count, false)
    await state.start()
    const before = state.openings()
    state.parts.forEach((_part, name) => { state.signal(name) })
    await vi.advanceTimersByTimeAsync(60_000)
    const result = { openings: state.openings() - before, reads: state.reads() }
    process.stdout.write(`copies | held equal | ${count} parts | openings ${result.openings} | reads ${result.reads}\n`)
    state.manager.reset()
    expect(result).toEqual({ openings: 1, reads: count })
  })

  // Two copies that agree on neither key nor bytes: no opening can help, so the waits grow and the openings stay few.
  it.each([1, 30])('%i parts, other key and other bytes on every read: few openings, one read per report and per opening', async (count) => {
    const state = copies(count, true)
    await state.start()
    const before = state.openings()
    const readsBefore = state.reads()
    for (let round = 0; round < 20; round += 1) {
      state.parts.forEach((_part, name) => { state.signal(name) })
      // eslint-disable-next-line no-await-in-loop -- rounds one after the other
      await vi.advanceTimersByTimeAsync(2000)
    }
    const result = { openings: state.openings() - before, reads: state.reads() - readsBefore }
    process.stdout.write(`copies | key and bytes differ, with the word | ${count} parts | 20 reports each | openings ${result.openings} | reads ${result.reads}\n`)
    state.manager.reset()
    expect(result.openings).toBeLessThanOrEqual(6)
    expect(result.reads).toBeGreaterThanOrEqual(20 * count)
    expect(result.reads).toBeLessThanOrEqual((20 + 2 * result.openings) * count)
  }, 60_000)

  // Without the word (snowplow 1.12.100 and earlier) keys count as they always did: measured here, not promised.
  it.each([1, 30])('%i parts, other key and other bytes on every read, without the word: measured', async (count) => {
    let serial = 0
    const state = world(count, {
      answer: (part) => {
        serial += 1
        return { digest: `v1.${serial}`, key: `copy-${serial % 2}-${part.reads}` }
      },
      current: () => false,
    }, false)
    await state.start()
    await vi.advanceTimersByTimeAsync(55_000)
    process.stdout.write(`copies | key and bytes differ, without the word | ${count} parts | openings ${state.openings()} | reads ${state.reads()}\n`)
    state.manager.reset()
    expect(state.openings()).toBeGreaterThan(0)
  }, 60_000)
})

describe('one key, other bytes on every read, 60 simulated seconds', () => {
  it.each([1, 30])('%i parts: nothing opens the stream again, one read each and quiet', async (count) => {
    let serial = 0
    const state = world(count, {
      answer: (part) => {
        serial += 1
        return { digest: `v1.${serial}`, key: part.serverKey }
      },
      current: () => true,
    })
    await state.start()
    const before = state.openings()
    state.parts.forEach((_part, name) => { state.signal(name) })
    await vi.advanceTimersByTimeAsync(60_000)
    const result = { openings: state.openings() - before, reads: state.reads() }
    process.stdout.write(`copies | same key, held differs | ${count} parts | openings ${result.openings} | reads ${result.reads}\n`)
    state.manager.reset()
    expect(result).toEqual({ openings: 0, reads: count })
  })
})

describe('a signal under the old key while the new stream is not open yet', () => {
  it('is dropped, and the new list carries the last held, so the change is still read', async () => {
    const state = world(1, {
      answer: (part) => ({ digest: part.content, key: part.serverKey }),
      current: (part, held) => held === part.content,
    })
    await state.start()
    const part = state.parts.get('part-0')!
    const oldStream = state.sender()
    Object.assign(part, { content: 'v1.second', serverKey: 'second-key' })
    oldStream('old-0')
    // past the read (20 ms), inside the 200 ms before the list is sent again
    await vi.advanceTimersByTimeAsync(60)
    expect(part.shown).toBe('v1.second')
    part.content = 'v1.third'
    oldStream('old-0')
    await vi.advanceTimersByTimeAsync(5)
    expect(part.reads).toBe(1)
    await vi.advanceTimersByTimeAsync(60_000)
    process.stdout.write(`reads ${part.reads} | shown ${part.shown}\n`)
    state.manager.reset()
    expect({ reads: part.reads, shown: part.shown }).toEqual({ reads: 2, shown: 'v1.third' })
  })
})

describe('the name we sent goes on', () => {
  it('a new key twice on the same open list: both reports are read, nothing is opened', async () => {
    const state = world(1, {
      answer: (part) => ({ digest: part.content, key: `key-of-${part.content}` }),
      current: () => true,
      follows: (part) => `key-of-${part.content}`,
    })
    await state.start()
    const part = state.parts.get('part-0')!
    const before = state.openings()
    part.content = 'v1.taken'
    state.signal('part-0')
    await vi.advanceTimersByTimeAsync(1000)
    part.content = 'v1.newest'
    state.signal('part-0')
    await vi.advanceTimersByTimeAsync(1000)
    state.manager.reset()
    expect({ openings: state.openings() - before, reads: part.reads, shown: part.shown }).toEqual({ openings: 0, reads: 2, shown: 'v1.newest' })
  })

  it('a report during the re-read, under the name we sent: one more read, nothing lost', async () => {
    const state = world(1, {
      answer: (part) => ({ digest: part.content, key: `key-of-${part.content}` }),
      current: () => true,
      follows: (part) => `key-of-${part.content}`,
    })
    await state.start()
    const part = state.parts.get('part-0')!
    part.content = 'v1.second'
    state.signal('part-0')
    await vi.advanceTimersByTimeAsync(5)
    state.signal('part-0')
    await vi.advanceTimersByTimeAsync(1000)
    state.manager.reset()
    expect(part.reads).toBe(2)
  })

  it('the next list, when something else opens it, carries the newest key and held, and matches by them', async () => {
    const state = world(2, {
      answer: (part) => ({ digest: part.content, key: `key-of-${part.content}` }),
      current: (part, held) => held === part.content,
      follows: (part) => `key-of-${part.content}`,
    })
    await state.start()
    const part = state.parts.get('part-0')!
    part.content = 'v1.second'
    state.signal('part-0')
    await vi.advanceTimersByTimeAsync(1000)
    state.manager.arm('part-9', { class: 'widgets', group: 'g', name: 'part-9', namespace: 'ns', resource: 'r', version: 'v1' }, 'nine', () => Promise.resolve())
    state.parts.set('part-9', { content: 'x', reads: 0, serverKey: 'nine', shown: 'x' })
    await vi.advanceTimersByTimeAsync(1000)
    const listed = state.listed().find((each) => each.name === 'part-0')
    expect(listed).toMatchObject({ held: 'v1.second', key: `key-of-${part.content}` })
    state.signal('part-0')
    await vi.advanceTimersByTimeAsync(1000)
    state.manager.reset()
    expect(part.reads).toBe(2)
  })
})
