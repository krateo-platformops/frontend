// @vitest-environment jsdom
/**
 * The one clock (utils/clock): the server's time as the page reads it, and when to look again.
 */
import { act, render } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { clockOffsetMs, noteServerDate, nowMs, resetClockForTests, scheduleAt, useMinuteTick } from './clock'

const BASE = Date.parse('2026-12-02T10:00:30Z')

beforeEach(() => {
  resetClockForTests()
  vi.useFakeTimers({ now: BASE })
})
afterEach(() => {
  resetClockForTests()
  vi.useRealTimers()
})

describe('the clock', () => {
  it('is the viewer\'s clock when the server said nothing', () => {
    expect(nowMs()).toBe(BASE)
    noteServerDate(null)
    noteServerDate('not a date')
    expect(clockOffsetMs()).toBe(0)
  })

  it('is corrected by the server\'s Date: a viewer two minutes slow reads the server\'s time', () => {
    noteServerDate(new Date(BASE + 120_000).toUTCString(), BASE)
    // Date has a resolution of one second, so the offset is the header's, truncated.
    expect(Math.abs(clockOffsetMs() - 120_000)).toBeLessThan(1000)
    expect(nowMs()).toBeGreaterThan(BASE + 119_000)
  })

  it('keeps the LARGEST recent offset: a replayed, older Date does not drag it back', () => {
    noteServerDate(new Date(BASE + 120_000).toUTCString(), BASE)
    const good = clockOffsetMs()
    noteServerDate(new Date(BASE - 3_600_000).toUTCString(), BASE)
    expect(clockOffsetMs()).toBe(good)
  })

  it('forgets a sample after eight more, so a clock the viewer corrected is followed', () => {
    noteServerDate(new Date(BASE + 120_000).toUTCString(), BASE)
    for (let i = 0; i < 8; i += 1) { noteServerDate(new Date(BASE).toUTCString(), BASE) }
    expect(Math.abs(clockOffsetMs())).toBeLessThan(1000)
  })
})

describe('scheduleAt', () => {
  it('fires once, at the instant, and not before', () => {
    const fire = vi.fn()
    scheduleAt(BASE + 5000, fire)
    vi.advanceTimersByTime(4999)
    expect(fire).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(fire).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(60_000)
    expect(fire).toHaveBeenCalledTimes(1)
  })

  it('fires an instant already past at once', () => {
    const fire = vi.fn()
    scheduleAt(BASE - 1000, fire)
    vi.advanceTimersByTime(0)
    expect(fire).toHaveBeenCalledTimes(1)
  })

  it('is cancelled by its cancel', () => {
    const fire = vi.fn()
    scheduleAt(BASE + 1000, fire)()
    vi.advanceTimersByTime(5000)
    expect(fire).not.toHaveBeenCalled()
  })

  it('looks again when the server\'s clock is ahead of the viewer\'s: the instant is the server\'s', () => {
    noteServerDate(new Date(BASE + 60_000).toUTCString(), BASE)
    const fire = vi.fn()
    scheduleAt(nowMs() + 2000, fire)
    vi.advanceTimersByTime(2000)
    expect(fire).toHaveBeenCalledTimes(1)
  })

  it('runs several instants from one timer, each at its own time', () => {
    const early = vi.fn()
    const late = vi.fn()
    scheduleAt(BASE + 1000, early)
    scheduleAt(BASE + 3000, late)
    expect(vi.getTimerCount()).toBe(1)
    vi.advanceTimersByTime(1000)
    expect([early.mock.calls.length, late.mock.calls.length]).toEqual([1, 0])
    vi.advanceTimersByTime(2000)
    expect([early.mock.calls.length, late.mock.calls.length]).toEqual([1, 1])
  })

  it('catches up when the tab shows again after its timers were throttled', () => {
    const fire = vi.fn()
    scheduleAt(BASE + 1000, fire)
    // A hidden tab: the clock moved on, the timer did not run.
    vi.setSystemTime(BASE + 600_000)
    act(() => { window.dispatchEvent(new Event('focus')) })
    expect(fire).toHaveBeenCalledTimes(1)
  })
})

describe('useMinuteTick', () => {
  it('re-renders at each whole minute, not between', () => {
    let renders = 0
    const Probe = () => {
      useMinuteTick()
      renders += 1
      return null
    }
    render(createElement(Probe))
    const first = renders
    act(() => { vi.advanceTimersByTime(20_000) })
    expect(renders).toBe(first)
    act(() => { vi.advanceTimersByTime(10_000) })
    expect(renders).toBeGreaterThan(first)
    const second = renders
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(renders).toBeGreaterThan(second)
  })

  it('leaves no timer behind once nothing reads it', () => {
    const Probe = () => {
      useMinuteTick()
      return null
    }
    const { unmount } = render(createElement(Probe))
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
