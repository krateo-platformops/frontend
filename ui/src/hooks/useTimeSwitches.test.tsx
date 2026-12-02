// @vitest-environment jsdom
/**
 * A widget's time switches, written again at the instant one changes (hooks/useTimeSwitches).
 */
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetClockForTests } from '../utils/clock'

import { useTimeSwitches } from './useTimeSwitches'

const END = '2026-12-02T12:00:00Z'

beforeEach(() => {
  resetClockForTests()
  vi.useFakeTimers({ now: Date.parse('2026-12-02T11:59:58Z') })
})
afterEach(() => {
  resetClockForTests()
  vi.useRealTimers()
})

describe('useTimeSwitches', () => {
  const data = { items: [{ resourceRefId: 'open', showUntil: END }, { resourceRefId: 'ended', showFrom: END }], label: `{until:${END}|blue}{from:${END}|gray}` }

  it('flips the text and the structure at the instant, with the page left open', () => {
    const { result } = renderHook(() => useTimeSwitches(data))
    expect(result.current.label).toBe('blue')
    expect(result.current.items.map((item) => item.resourceRefId)).toEqual(['open'])
    act(() => { vi.advanceTimersByTime(1999) })
    expect(result.current.label).toBe('blue')
    act(() => { vi.advanceTimersByTime(1) })
    expect(result.current.label).toBe('gray')
    expect(result.current.items.map((item) => item.resourceRefId)).toEqual(['ended'])
  })

  it('has no timer left once past its last instant', () => {
    renderHook(() => useTimeSwitches(data))
    act(() => { vi.advanceTimersByTime(5000) })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('a tree with no switch is the same object and sets no timer', () => {
    const plain = { items: [{ resourceRefId: 'a' }], label: 'x' }
    const { result } = renderHook(() => useTimeSwitches(plain))
    expect(result.current).toBe(plain)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('re-reads the new data at once, with the clock as it is now', () => {
    const { rerender, result } = renderHook(({ tree }) => useTimeSwitches(tree), { initialProps: { tree: data } })
    act(() => { vi.advanceTimersByTime(10_000) })
    rerender({ tree: { ...data, label: `{until:${END}|new}{from:${END}|newer}` } })
    expect(result.current.label).toBe('newer')
  })

  it('stops its timer when the widget goes', () => {
    const { unmount } = renderHook(() => useTimeSwitches(data))
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
