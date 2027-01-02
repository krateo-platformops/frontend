/* eslint-disable sort-keys/sort-keys-fix */
/**
 * A report ("the data you show is out of date") never cancels a read that is already running.
 *
 * The widgets call `refetch()` with no options, and react-query then cancels a running read when the widget already has
 * data (it starts a new one in its place). Under constant reports a read longer than the 5 s window was cancelled again and
 * again and never finished; and the cancelled read's promise kept its slot of the six. These tests run the REAL
 * react-query observer, not a stand-in, because the fault lives in what `refetch()` does to a read.
 *
 * Time is faked: a "12 s read" is a timer, and the reports are `dispatchRefresh` calls.
 */

import { InfiniteQueryObserver, QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RefreshManager, type RefreshCoords } from './refreshSse'

const coords = (name: string): RefreshCoords =>
  ({ class: 'widgets', group: 'g', version: 'v1', resource: 'r', namespace: 'ns', name })

/** Slots the manager holds right now (private state, read on purpose: the slot is what the test is about). */
const slots = (mgr: RefreshManager): number => (mgr as unknown as { reads: { inFlight: number } }).reads.inFlight

interface Server { value: string }
interface Count { keys: string[]; landed: number; started: number }

interface Widget {
  /** reads that were STARTED, and reads whose answer REACHED the widget */
  started: () => number
  landed: () => number
  /** the key of every read started, in order */
  keys: () => string[]
  /** what the widget shows now: the server's value as the last landed read saw it */
  shown: () => unknown
  /** the server's value changes (a read that started before this still brings the old one) */
  setServer: (value: string) => void
  /** the widget's query key changes (a filter, a page) */
  switchKey: (key: string) => void
  /** is a read of this query running, whoever started it (what the widget hands the manager) */
  isFetching: () => boolean
  /** the re-read a write makes (invalidateQueries, which DOES cancel a running read, as before) */
  invalidate: () => unknown
  /** react-query's own `refetch`: it takes the options the manager passes (cancelRefetch) */
  refetch: (options?: { cancelRefetch?: boolean }) => unknown
  stop: () => void
}

/** The read of one widget: takes `readMs`, brings the server's value AS IT WAS WHEN THE READ STARTED, ends when the abort signal says so. */
const makeRead = (readMs: number, count: Count, server: Server, key: () => string) => ({ signal }: { signal: AbortSignal }): Promise<unknown> => {
  count.started += 1
  count.keys.push(key())
  const serial = count.started
  const { value } = server
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { resolve({ serial, value }) }, readMs)
    signal.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(new Error('aborted'))
    })
  })
}

/**
 * A widget that already has data (the case the fault needs) and whose read takes `readMs`. It is built the way the real one is
 * (useWidgetQuery): an infinite query whose read takes the abort signal, so a cancelled read really stops.
 */
const widget = (id: string, readMs: number): Widget => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: Infinity } } })
  const count: Count = { keys: [], landed: 0, started: 0 }
  const server: Server = { value: 'old' }
  let queryKey: unknown[] = [id, readMs, 'a']
  client.setQueryData(queryKey, { pageParams: [0], pages: [{ serial: 0, value: 'old' }] })
  const observer = new InfiniteQueryObserver(client, {
    getNextPageParam: () => undefined,
    initialPageParam: 0,
    queryFn: makeRead(readMs, count, server, () => String(queryKey[2])),
    queryKey,
  })
  let last: unknown = observer.getCurrentResult().data
  const unsubscribe = observer.subscribe((result) => {
    if (result.data !== last) {
      last = result.data
      count.landed += 1
    }
  })
  return {
    invalidate: () => client.invalidateQueries({ queryKey }),
    isFetching: () => client.isFetching({ exact: true, queryKey }) > 0,
    keys: () => count.keys,
    landed: () => count.landed,
    refetch: (options) => observer.refetch(options),
    setServer: (value) => { server.value = value },
    shown: () => (observer.getCurrentResult().data?.pages[0] as { value?: string } | undefined)?.value,
    started: () => count.started,
    stop: unsubscribe,
    switchKey: (key) => {
      queryKey = [id, readMs, key]
      observer.setOptions({
        getNextPageParam: () => undefined,
        initialPageParam: 0,
        queryFn: makeRead(readMs, count, server, () => String(queryKey[2])),
        queryKey,
      })
    },
  }
}

afterEach(() => { vi.useRealTimers() })

/** A report for `key` every `everyMs` for `totalMs`, with the clock moving. */
const reportsFor = async (mgr: RefreshManager, key: string, everyMs: number, totalMs: number): Promise<void> => {
  for (let t = 0; t < totalMs; t += everyMs) {
    mgr.dispatchRefresh(key)
    // eslint-disable-next-line no-await-in-loop -- time must move between the reports
    await vi.advanceTimersByTimeAsync(everyMs)
  }
}

describe('a report never cancels a running read', () => {
  it('a 12 s read under a report every second for 40 s still finishes while the reports go on', async () => {
    vi.useFakeTimers()
    const mgr = new RefreshManager()
    const probe = widget('w1', 12_000)
    mgr.arm('w1', coords('a'), 'key-a', probe.refetch)
    await reportsFor(mgr, 'key-a', 1000, 40_000)
    // The first read ends at 12 s. Cancelled again at 5 s, 10 s, ... it never ends while the reports go on: landed 0.
    expect(probe.landed()).toBeGreaterThanOrEqual(1)
    mgr.reset()
    probe.stop()
  })

  it('ten reports during one 12 s read cost ONE more read, not a cancelled read per window', async () => {
    vi.useFakeTimers()
    const mgr = new RefreshManager()
    const probe = widget('w1', 12_000)
    mgr.arm('w1', coords('a'), 'key-a', probe.refetch)
    await reportsFor(mgr, 'key-a', 1000, 10_000)
    await vi.advanceTimersByTimeAsync(60_000)
    // one read for the first report, one for everything reported while it ran; none of them cancelled
    expect([probe.started(), probe.landed()]).toEqual([2, 2])
    mgr.reset()
    probe.stop()
  })

  it('one slow widget never holds more than one slot while the reports go on', async () => {
    vi.useFakeTimers()
    const mgr = new RefreshManager()
    const probe = widget('w1', 12_000)
    mgr.arm('w1', coords('a'), 'key-a', probe.refetch)
    let peak = 0
    for (let t = 0; t < 40_000; t += 500) {
      mgr.dispatchRefresh('key-a')
      // eslint-disable-next-line no-await-in-loop -- time must move between the reports
      await vi.advanceTimersByTimeAsync(500)
      peak = Math.max(peak, slots(mgr))
    }
    expect(peak).toBeLessThanOrEqual(1)
    mgr.reset()
    probe.stop()
  })

  it('after the reads end no slot is held', async () => {
    vi.useFakeTimers()
    const mgr = new RefreshManager()
    const probe = widget('w1', 12_000)
    mgr.arm('w1', coords('a'), 'key-a', probe.refetch)
    await reportsFor(mgr, 'key-a', 1000, 10_000)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(slots(mgr)).toBe(0)
    mgr.reset()
    probe.stop()
  })

  it('control: a fast read is read once per report window, every read lands', async () => {
    vi.useFakeTimers()
    const mgr = new RefreshManager()
    const probe = widget('w1', 100)
    mgr.arm('w1', coords('a'), 'key-a', probe.refetch)
    await reportsFor(mgr, 'key-a', 1000, 10_000)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(probe.started()).toBeGreaterThanOrEqual(2)
    expect(probe.landed()).toBe(probe.started())
    expect(slots(mgr)).toBe(0)
    mgr.reset()
    probe.stop()
  })
})

/** A read the test ends by hand: `finish()` resolves it, `fail()` rejects it. */
const manual = () => {
  const calls: Array<{ finish: () => void; fail: () => void; options: unknown }> = []
  const refetch = (options?: unknown): Promise<void> => new Promise<void>((resolve, reject) => {
    calls.push({ finish: resolve, fail: () => { reject(new Error('read failed')) }, options })
  })
  return { calls, refetch }
}

describe('the report remembered during a running read', () => {
  it('asks for a read that does not cancel a running one', async () => {
    vi.useFakeTimers()
    const mgr = new RefreshManager()
    const reader = manual()
    mgr.arm('w1', coords('a'), 'key-a', reader.refetch)
    mgr.dispatchRefresh('key-a')
    await vi.advanceTimersByTimeAsync(0)
    expect(reader.calls.map((callEntry) => callEntry.options)).toEqual([{ cancelRefetch: false }])
    mgr.reset()
  })

  it('ten reports during a read: no second read starts, exactly one follows when it ends', async () => {
    vi.useFakeTimers()
    const mgr = new RefreshManager()
    const reader = manual()
    mgr.arm('w1', coords('a'), 'key-a', reader.refetch)
    await reportsFor(mgr, 'key-a', 1000, 10_000)
    expect(reader.calls).toHaveLength(1)
    reader.calls[0].finish()
    await vi.advanceTimersByTimeAsync(0)
    expect(reader.calls).toHaveLength(2)
    reader.calls[1].finish()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(reader.calls).toHaveLength(2)
    expect(slots(mgr)).toBe(0)
    mgr.reset()
  })

  it('a read that ends with an error still owes the one more read, and frees its slot', async () => {
    vi.useFakeTimers()
    const mgr = new RefreshManager()
    const reader = manual()
    mgr.arm('w1', coords('a'), 'key-a', reader.refetch)
    await reportsFor(mgr, 'key-a', 1000, 6000)
    reader.calls[0].fail()
    await vi.advanceTimersByTimeAsync(0)
    expect(reader.calls).toHaveLength(2)
    expect(slots(mgr)).toBe(1)
    reader.calls[1].finish()
    await vi.advanceTimersByTimeAsync(0)
    expect(slots(mgr)).toBe(0)
    mgr.reset()
  })

  it('a widget that is gone when the read ends is dropped: no more read', async () => {
    vi.useFakeTimers()
    const mgr = new RefreshManager()
    const reader = manual()
    const disarm = mgr.arm('w1', coords('a'), 'key-a', reader.refetch)
    await reportsFor(mgr, 'key-a', 1000, 6000)
    disarm()
    reader.calls[0].finish()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(reader.calls).toHaveLength(1)
    expect(slots(mgr)).toBe(0)
    mgr.reset()
  })

  it('two widgets: each owes its own one read, the owed read goes to the END of the queue', async () => {
    vi.useFakeTimers()
    const mgr = new RefreshManager()
    const reads = Array.from({ length: 8 }, () => manual())
    reads.forEach((reader, i) => { mgr.arm(`probe${i}`, coords(`n${i}`), `key-${i}`, reader.refetch) })
    for (let i = 0; i < 8; i += 1) { mgr.dispatchRefresh(`key-${i}`) }
    await vi.advanceTimersByTimeAsync(0)
    // six run, w6 and w7 wait; w0 and w1 are reported again while they run (twice each: still ONE owed read)
    expect(reads.map((reader) => reader.calls.length)).toEqual([1, 1, 1, 1, 1, 1, 0, 0])
    mgr.dispatchRefresh('key-0'); mgr.dispatchRefresh('key-1')
    await vi.advanceTimersByTimeAsync(5000)
    mgr.dispatchRefresh('key-0'); mgr.dispatchRefresh('key-1')
    await vi.advanceTimersByTimeAsync(5000)
    expect(reads.map((reader) => reader.calls.length)).toEqual([1, 1, 1, 1, 1, 1, 0, 0])
    reads[0].calls[0].finish()
    await vi.advanceTimersByTimeAsync(0)
    // the freed slot goes to w6, who waited longest; w0's owed read waits behind w7
    expect(reads.map((reader) => reader.calls.length)).toEqual([1, 1, 1, 1, 1, 1, 1, 0])
    reads[1].calls[0].finish()
    await vi.advanceTimersByTimeAsync(0)
    expect(reads.map((reader) => reader.calls.length)).toEqual([1, 1, 1, 1, 1, 1, 1, 1])
    reads[2].calls[0].finish()
    await vi.advanceTimersByTimeAsync(0)
    expect(reads.map((reader) => reader.calls.length)).toEqual([2, 1, 1, 1, 1, 1, 1, 1])
    reads[3].calls[0].finish()
    await vi.advanceTimersByTimeAsync(0)
    expect(reads.map((reader) => reader.calls.length)).toEqual([2, 2, 1, 1, 1, 1, 1, 1])
    mgr.reset()
  })
})

describe('what a remembered report must not swallow or start', () => {
  it('a widget whose key changes during the read: the old report starts no read', async () => {
    vi.useFakeTimers()
    const mgr = new RefreshManager()
    const reader = manual()
    mgr.arm('w1', coords('a'), 'key-a', reader.refetch)
    await reportsFor(mgr, 'key-a', 1000, 6000)
    expect(reader.calls).toHaveLength(1)
    // the person picks another filter: the widget re-arms under the key of the new read
    mgr.arm('w1', coords('b'), 'key-b', reader.refetch)
    reader.calls[0].finish()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(reader.calls).toHaveLength(1)
    expect(slots(mgr)).toBe(0)
    mgr.reset()
  })

  it('a report under the NEW key during the read is answered as usual, at the end of the window', async () => {
    vi.useFakeTimers()
    const mgr = new RefreshManager()
    const reader = manual()
    mgr.arm('w1', coords('a'), 'key-a', reader.refetch)
    mgr.dispatchRefresh('key-a')
    await vi.advanceTimersByTimeAsync(0)
    mgr.arm('w1', coords('b'), 'key-b', reader.refetch)
    mgr.dispatchRefresh('key-b')
    reader.calls[0].finish()
    await vi.advanceTimersByTimeAsync(5000)
    expect(reader.calls).toHaveLength(2)
    mgr.reset()
  })

  it('the same key re-armed (a new refetch function) keeps the remembered report', async () => {
    vi.useFakeTimers()
    const mgr = new RefreshManager()
    const reader = manual()
    mgr.arm('w1', coords('a'), 'key-a', reader.refetch)
    await reportsFor(mgr, 'key-a', 1000, 6000)
    mgr.arm('w1', coords('a'), 'key-a', reader.refetch)
    reader.calls[0].finish()
    await vi.advanceTimersByTimeAsync(0)
    expect(reader.calls).toHaveLength(2)
    mgr.reset()
  })

  it('a write by the person during a running read: its re-read still comes and lands, and no slot stays held', async () => {
    vi.useFakeTimers()
    const mgr = new RefreshManager()
    const probe = widget('w1', 12_000)
    mgr.arm('w1', coords('a'), 'key-a', probe.refetch)
    mgr.dispatchRefresh('key-a')
    await vi.advanceTimersByTimeAsync(1000)
    mgr.dispatchRefresh('key-a')
    await vi.advanceTimersByTimeAsync(2000)
    // the write's re-read (at 3 s) takes the place of the running read, as it always did
    void probe.invalidate()
    await vi.advanceTimersByTimeAsync(0)
    expect(probe.started()).toBe(2)
    await vi.advanceTimersByTimeAsync(13_000)
    expect(probe.landed()).toBeGreaterThanOrEqual(1)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(slots(mgr)).toBe(0)
    mgr.reset()
    probe.stop()
  })
})

describe('a report during a read that is not ours', () => {
  it('a manual read that started before the change: the report buys exactly one more read, and the end state is the new one', async () => {
    vi.useFakeTimers()
    const mgr = new RefreshManager()
    const probe = widget('w1', 3000)
    mgr.arm('w1', coords('a'), 'key-a', probe.refetch, false, probe.isFetching)
    void probe.refetch()
    await vi.advanceTimersByTimeAsync(1000)
    mgr.dispatchRefresh('key-a')
    await vi.advanceTimersByTimeAsync(1000)
    probe.setServer('new')
    await vi.advanceTimersByTimeAsync(20_000)
    // the manual read started at 0 and brought the old value; the report said "out of date": one more read, bringing the new one
    expect([probe.shown(), probe.started()]).toEqual(['new', 2])
    expect(slots(mgr)).toBe(0)
    mgr.reset()
    probe.stop()
  })

  it('the filter changes during our read: the report remembered for the old key reads the old key never again', async () => {
    vi.useFakeTimers()
    const mgr = new RefreshManager()
    const probe = widget('w1', 3000)
    mgr.arm('w1', coords('a'), 'key-a', probe.refetch, false, probe.isFetching)
    mgr.dispatchRefresh('key-a')
    await vi.advanceTimersByTimeAsync(500)
    mgr.dispatchRefresh('key-a')
    // the person picks another filter: the widget reads its new key by itself and re-arms under the new coordinates
    probe.switchKey('b')
    mgr.arm('w1', coords('b'), 'key-b', probe.refetch, false, probe.isFetching)
    await vi.advanceTimersByTimeAsync(30_000)
    // one read of the old key (ours), one of the new (the widget's own); nothing for the old key afterwards
    expect(probe.keys()).toEqual(['a', 'b'])
    expect(slots(mgr)).toBe(0)
    mgr.reset()
    probe.stop()
  })

  it.each(['write first, then the report', 'the report first, then the write'])('a write\'s own re-read and a report together (%s): the new data, at most one read more', async (order) => {
    vi.useFakeTimers()
    const mgr = new RefreshManager()
    const probe = widget('w1', 3000)
    mgr.arm('w1', coords('a'), 'key-a', probe.refetch, false, probe.isFetching)
    probe.setServer('new')
    if (order.startsWith('write')) {
      void probe.invalidate()
      mgr.dispatchRefresh('key-a')
    } else {
      mgr.dispatchRefresh('key-a')
      void probe.invalidate()
    }
    await vi.advanceTimersByTimeAsync(30_000)
    expect(probe.shown()).toBe('new')
    expect(probe.started()).toBeLessThanOrEqual(2)
    expect(slots(mgr)).toBe(0)
    mgr.reset()
    probe.stop()
  })
})
