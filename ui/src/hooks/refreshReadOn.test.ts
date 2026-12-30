import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ReadOn } from './refreshReadOn'

const reads: { at: number; name: string }[] = []
let parts: ReadOn
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(0)
  vi.spyOn(Math, 'random').mockReturnValue(0)
  reads.length = 0
  parts = new ReadOn((name) => {
    reads.push({ at: Date.now(), name })
    parts.failed(name)
  })
})
afterEach(() => {
  parts.clear()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('a part whose reads go on failing', () => {
  it('is read after 8, 16 and 32 s, then every 40 s', () => {
    parts.failed('a')
    vi.advanceTimersByTime(180_000)
    expect(reads.map(({ at }) => at / 1000)).toEqual([8, 24, 56, 96, 136, 176])
  })

  it('has a wait of its own, and starts from the front after an answer', () => {
    parts.failed('a')
    vi.advanceTimersByTime(20_000)
    parts.failed('b')
    vi.advanceTimersByTime(8000)
    expect(reads.map(({ name }) => name)).toEqual(['a', 'a', 'b'])
    parts.forget('a')
    expect(parts.has('a')).toBe(false)
    parts.failed('a')
    vi.advanceTimersByTime(8000)
    expect(reads.at(-1)).toEqual({ at: 36_000, name: 'a' })
  })
})
