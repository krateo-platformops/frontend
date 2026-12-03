// @vitest-environment jsdom
/**
 * "52 minutes ago" is a clock reading, so it moves with the page open: TimeText re-reads each minute (utils/clock).
 * A moment or a date does not move, and keeps no timer; nor does a time pinned by a test.
 */
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetClockForTests } from '../../utils/clock'

import TimeText from './TimeText'

const THEN = '2026-12-02T10:00:00Z'

beforeEach(() => {
  resetClockForTests()
  vi.useFakeTimers({ now: Date.parse('2026-12-02T10:52:10Z') })
})
afterEach(() => {
  cleanup()
  resetClockForTests()
  vi.useRealTimers()
})

describe('TimeText over time', () => {
  it('ago and age move on at the minute', () => {
    const { container } = render(<><TimeText form='ago' value={THEN} /> · <TimeText form='age' value={THEN} /></>)
    expect(container.textContent).toBe('52 minutes ago · 52 minutes')
    act(() => { vi.advanceTimersByTime(49_000) })
    expect(container.textContent).toBe('52 minutes ago · 52 minutes')
    act(() => { vi.advanceTimersByTime(1000) })
    expect(container.textContent).toBe('53 minutes ago · 53 minutes')
    act(() => { vi.advanceTimersByTime(60 * 60_000) })
    expect(container.textContent).toBe('1 hour ago · 1 hour')
  })

  it('a moment, a date and a pinned time keep no timer', () => {
    render(<><TimeText form='moment' value={THEN} /><TimeText form='date' value={THEN} /><TimeText form='ago' options={{ now: Date.parse('2026-12-02T10:30:00Z') }} value={THEN} /></>)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('leaves no timer once the time is gone', () => {
    const { unmount } = render(<TimeText form='ago' value={THEN} />)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
