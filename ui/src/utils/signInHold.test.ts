import { afterEach, describe, expect, it, vi } from 'vitest'

import { retryAtOf, secondsUntil, SPREAD_MS } from './signInHold'

/** How long "Try again" stays locked: what the service asked, plus 0 to 5 seconds; no number of our own without one. */
describe('the wait after a busy sign-in', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it.each([
    [0, 5000],
    [0.5, 7500],
    [0.999, 9995],
  ])('is the Retry-After plus the random part (%s of five seconds)', (random, wait) => {
    vi.useFakeTimers({ now: 1_000_000 })
    vi.spyOn(Math, 'random').mockReturnValue(random)
    expect(retryAtOf(5)).toBeCloseTo(1_000_000 + wait, 5)
    expect(SPREAD_MS).toBe(5000)
  })

  it('is none when the service named none: nothing is made up', () => {
    expect(retryAtOf(undefined)).toBeUndefined()
    expect(secondsUntil(undefined)).toBe(0)
  })

  it('counts whole seconds, rounded up, and never below zero', () => {
    vi.useFakeTimers({ now: 1_000_000 })
    expect(secondsUntil(1_004_001)).toBe(5)
    expect(secondsUntil(1_004_000)).toBe(4)
    expect(secondsUntil(1_000_001)).toBe(1)
    expect(secondsUntil(1_000_000)).toBe(0)
    expect(secondsUntil(990_000)).toBe(0)
  })
})
