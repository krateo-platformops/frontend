/* eslint-disable sort-keys/sort-keys-fix */
/**
 * An open page reloads a changed part at once: there is no wait between a report and the read.
 *
 * The rule, in one place: a report that arrives while NO read of that part runs starts one at once; a report that arrives while ANY read of that part runs
 * (the first load, a refresh, a page change, whatever started it) leads to exactly ONE more read when it ends, never two, never none. The re-reads at
 * reconnect keep their own stagger (they wait for the store, not for a read). No other time-based limit and no jitter in this path.
 *
 * Reads here are controlled by hand (a promise the test settles), so "before, during and just after a read" are exact moments, not timings.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RefreshManager, type RefreshCoords } from './refreshSse'

const coords = (name: string): RefreshCoords =>
  ({ class: 'widgets', group: 'g', version: 'v1', resource: 'r', namespace: 'ns', name })

interface Probe {
  /** the reads started, and the ones still running */
  started: () => number
  running: () => number
  /** a read ends (the oldest running one) */
  finish: (how?: 'ok' | 'fail') => Promise<void>
  refetch: (options?: { cancelRefetch?: boolean }) => Promise<void>
}

const probe = (): Probe => {
  let started = 0
  const open: { settle: (how: 'ok' | 'fail') => void }[] = []
  return {
    started: () => started,
    running: () => open.length,
    finish: async (how = 'ok') => {
      open.shift()?.settle(how)
      await vi.advanceTimersByTimeAsync(0)
    },
    refetch: () => {
      started += 1
      return new Promise<void>((resolve, reject) => {
        open.push({
          settle: (how) => {
            if (how === 'ok') {
              resolve()
            } else {
              reject(new Error('read failed'))
            }
          },
        })
      })
    },
  }
}

afterEach(() => { vi.useRealTimers() })

const setup = (isFetching?: () => boolean) => {
  vi.useFakeTimers()
  const mgr = new RefreshManager()
  const reads = probe()
  mgr.arm('w1', coords('a'), 'key-a', reads.refetch, false, isFetching)
  return { mgr, reads }
}

describe('a report before, during and just after a read', () => {
  it('BEFORE: no read running: the read starts at once, with no timer moving', async () => {
    const { mgr, reads } = setup()
    // arming debounces a stream reconnect by 200 ms; that timer is not about reads
    await vi.advanceTimersByTimeAsync(300)
    mgr.dispatchRefresh('key-a')
    expect(reads.started()).toBe(1)
    expect(vi.getTimerCount()).toBe(0)
    mgr.reset()
  })

  it('JUST AFTER: a report right after a read ended starts the next read at once, not after five seconds', async () => {
    const { mgr, reads } = setup()
    mgr.dispatchRefresh('key-a')
    await reads.finish()
    mgr.dispatchRefresh('key-a')
    expect(reads.started()).toBe(2)
    await reads.finish()
    mgr.dispatchRefresh('key-a')
    expect(reads.started()).toBe(3)
    mgr.reset()
  })

  it('DURING: a report while a read runs starts nothing now, and exactly ONE more read when it ends', async () => {
    const { mgr, reads } = setup()
    mgr.dispatchRefresh('key-a')
    mgr.dispatchRefresh('key-a')
    expect(reads.started()).toBe(1)
    expect(reads.running()).toBe(1)
    await reads.finish()
    expect(reads.started()).toBe(2)
    await reads.finish()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(reads.started()).toBe(2)
    mgr.reset()
  })

  it('control: no report during the read, no more read after it', async () => {
    const { mgr, reads } = setup()
    mgr.dispatchRefresh('key-a')
    await reads.finish()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(reads.started()).toBe(1)
    mgr.reset()
  })
})

describe('ten reports in a burst', () => {
  it('with no read running: ONE read now and ONE more after it, whatever the number', async () => {
    const { mgr, reads } = setup()
    for (let i = 0; i < 10; i += 1) { mgr.dispatchRefresh('key-a') }
    expect(reads.started()).toBe(1)
    await reads.finish()
    expect(reads.started()).toBe(2)
    await reads.finish()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(reads.started()).toBe(2)
    mgr.reset()
  })

  it('during a running read: ten reports are ONE more read', async () => {
    const { mgr, reads } = setup()
    mgr.dispatchRefresh('key-a')
    for (let i = 0; i < 10; i += 1) { mgr.dispatchRefresh('key-a') }
    await reads.finish()
    await reads.finish()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(reads.started()).toBe(2)
    mgr.reset()
  })
})

describe('a read of ANOTHER trigger is running (first load, a refresh by hand, a page change)', () => {
  it('a report that comes while it runs joins it (not cancelled) and owes ONE more read at its end', async () => {
    let foreign = true
    const { mgr, reads } = setup(() => foreign)
    mgr.dispatchRefresh('key-a')
    expect(reads.started()).toBe(1)
    foreign = false
    await reads.finish()
    expect(reads.started()).toBe(2)
    await reads.finish()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(reads.started()).toBe(2)
    mgr.reset()
  })

  it('every refetch asks not to cancel a running read', async () => {
    vi.useFakeTimers()
    const mgr = new RefreshManager()
    const seen: unknown[] = []
    mgr.arm('w1', coords('a'), 'key-a', (options) => {
      seen.push(options)
      return Promise.resolve()
    })
    mgr.dispatchRefresh('key-a')
    await vi.advanceTimersByTimeAsync(0)
    expect(seen).toEqual([{ cancelRefetch: false }])
    mgr.reset()
  })
})

describe('a page change of a table while a report arrives', () => {
  it('a report remembered for the old page starts no read for the new one', async () => {
    const { mgr, reads } = setup()
    mgr.dispatchRefresh('key-a')
    mgr.dispatchRefresh('key-a')
    // the widget moves to page 2 (another key): it reads its new data by itself
    mgr.arm('w1', { ...coords('a'), page: 2 }, 'key-a-page2', reads.refetch)
    await reads.finish()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(reads.started()).toBe(1)
    mgr.reset()
  })

  it('a report for the NEW page that comes during its read is ONE more read', async () => {
    const { mgr, reads } = setup()
    mgr.arm('w1', coords('a'), 'key-a-page2', reads.refetch)
    mgr.dispatchRefresh('key-a-page2')
    mgr.dispatchRefresh('key-a-page2')
    await reads.finish()
    await reads.finish()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(reads.started()).toBe(2)
    mgr.reset()
  })
})

describe('what must not come back', () => {
  it('a hidden tab reads the same way: the manager has no clock of its own to wait on', async () => {
    vi.stubGlobal('document', { hidden: true, visibilityState: 'hidden' })
    try {
      const { mgr, reads } = setup()
      await vi.advanceTimersByTimeAsync(300)
      mgr.dispatchRefresh('key-a')
      expect(reads.started()).toBe(1)
      await reads.finish()
      mgr.dispatchRefresh('key-a')
      expect(reads.started()).toBe(2)
      expect(vi.getTimerCount()).toBe(0)
      mgr.reset()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('a read that FAILS (an ended sign-in) is not read again by itself: no loop without a report', async () => {
    const { mgr, reads } = setup()
    mgr.dispatchRefresh('key-a')
    await reads.finish('fail')
    await vi.advanceTimersByTimeAsync(10 * 60_000)
    expect(reads.started()).toBe(1)
    expect(reads.running()).toBe(0)
    mgr.reset()
  })

  it('a failing read with a report during it: ONE more read, and that failing too ends the matter', async () => {
    const { mgr, reads } = setup()
    mgr.dispatchRefresh('key-a')
    mgr.dispatchRefresh('key-a')
    await reads.finish('fail')
    expect(reads.started()).toBe(2)
    await reads.finish('fail')
    await vi.advanceTimersByTimeAsync(10 * 60_000)
    expect(reads.started()).toBe(2)
    mgr.reset()
  })

  it('no timer is armed by a report, whatever the number of reports (no window, no jitter)', async () => {
    const { mgr, reads } = setup()
    await vi.advanceTimersByTimeAsync(300)
    for (let i = 0; i < 50; i += 1) { mgr.dispatchRefresh('key-a') }
    expect(vi.getTimerCount()).toBe(0)
    await reads.finish()
    await reads.finish()
    expect(vi.getTimerCount()).toBe(0)
    mgr.reset()
  })

  it('a widget that unmounts during its read gets no owed read', async () => {
    const { mgr, reads } = setup()
    mgr.dispatchRefresh('key-a')
    mgr.dispatchRefresh('key-a')
    mgr.reset()
    await reads.finish()
    expect(reads.started()).toBe(1)
  })
})
