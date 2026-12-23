import { afterEach, describe, expect, it, vi } from 'vitest'

import { POST_WRITE_REVALIDATE_DELAYS_MS, schedulePostWriteRevalidation } from './actionRevalidate'

afterEach(() => { vi.useRealTimers() })

describe('schedulePostWriteRevalidation', () => {
  it('refetches once at each delay, in the background', async () => {
    vi.useFakeTimers()
    const invalidateQueries = vi.fn(() => Promise.resolve())

    schedulePostWriteRevalidation({ invalidateQueries, registerCleanup: vi.fn() })
    expect(invalidateQueries).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(POST_WRITE_REVALIDATE_DELAYS_MS[0])
    expect(invalidateQueries).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(POST_WRITE_REVALIDATE_DELAYS_MS[1])
    expect(invalidateQueries).toHaveBeenCalledTimes(2)
  })

  it('what the cleanups cancel never fires', async () => {
    vi.useFakeTimers()
    const invalidateQueries = vi.fn(() => Promise.resolve())
    const cleanups: Array<() => void> = []

    schedulePostWriteRevalidation({ invalidateQueries, registerCleanup: (cleanup) => cleanups.push(cleanup) })
    cleanups.forEach((cleanup) => { cleanup() })
    await vi.advanceTimersByTimeAsync(10_000)

    expect(invalidateQueries).not.toHaveBeenCalled()
  })
})
