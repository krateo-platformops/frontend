// @vitest-environment jsdom
/**
 * A widget whose answer stays `stale` says it may be out of date (frontend#1525). Most stale answers are replaced within seconds by
 * the live refresh, so the warning waits STALE_SERVE_GRACE_MS; a fresh answer, or a new one, ends or restarts the wait.
 */
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { STALE_SERVE_GRACE_MS, StaleServeNote, useLastingStaleServe } from './StaleServeNote'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('useLastingStaleServe', () => {
  it('is false at first, and true once a stale answer has stood the grace', () => {
    const { result } = renderHook(() => useLastingStaleServe(true, 1))
    expect(result.current).toBe(false)

    act(() => { vi.advanceTimersByTime(STALE_SERVE_GRACE_MS - 1) })
    expect(result.current).toBe(false)

    act(() => { vi.advanceTimersByTime(1) })
    expect(result.current).toBe(true)
  })

  it('a fresh answer that replaces it in time is never said to be out of date', () => {
    const { rerender, result } = renderHook(({ answeredAt, stale }) => useLastingStaleServe(stale, answeredAt), { initialProps: { answeredAt: 1, stale: true } })
    act(() => { vi.advanceTimersByTime(STALE_SERVE_GRACE_MS / 2) })
    rerender({ answeredAt: 2, stale: false })
    act(() => { vi.advanceTimersByTime(STALE_SERVE_GRACE_MS) })

    expect(result.current).toBe(false)
  })

  it('a new stale answer starts the wait again, and a fresh one ends the warning', () => {
    const { rerender, result } = renderHook(({ answeredAt, stale }) => useLastingStaleServe(stale, answeredAt), { initialProps: { answeredAt: 1, stale: true } })
    act(() => { vi.advanceTimersByTime(STALE_SERVE_GRACE_MS) })
    expect(result.current).toBe(true)

    rerender({ answeredAt: 2, stale: true })
    expect(result.current).toBe(false)
    act(() => { vi.advanceTimersByTime(STALE_SERVE_GRACE_MS) })
    expect(result.current).toBe(true)

    rerender({ answeredAt: 3, stale: false })
    expect(result.current).toBe(false)
  })
})

describe('StaleServeNote', () => {
  it('says the part may be out of date, and reads it again on Try again', () => {
    const onRetry = vi.fn()
    render(<StaleServeNote onRetry={onRetry} />)

    expect(screen.getByRole('status').textContent).toContain('This part may be out of date')
    fireEvent.click(screen.getByRole('button'))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})
