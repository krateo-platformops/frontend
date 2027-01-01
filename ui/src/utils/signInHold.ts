/**
 * How long "Try again" stays locked after the sign-in service answered that it is busy.
 *
 * The wait is the service's own (Retry-After), plus a random part of up to five seconds, so that the people who were turned away together do
 * not all come back together. Without a wait the service named, there is none: nothing here makes one up, and the button is free at once.
 * Nothing is ever sent by a timer. The button becomes active, and the person presses it.
 */
import { useEffect, useState } from 'react'

/** The random part of the wait goes from nothing up to this. */
export const SPREAD_MS = 5000
const TICK_MS = 250

/** The moment (epoch ms) from which a new attempt may start, or undefined when the service named no wait. */
export const retryAtOf = (retryAfter: number | undefined): number | undefined => (
  retryAfter === undefined ? undefined : Date.now() + (retryAfter * 1000) + (Math.random() * SPREAD_MS)
)

/** Whole seconds left until `at`, rounded up; 0 once it has passed, and when there is none. */
export const secondsUntil = (at: number | undefined): number => (at === undefined ? 0 : Math.max(0, Math.ceil((at - Date.now()) / 1000)))

/** `secondsUntil`, counting down while the component is shown. */
export const useSecondsUntil = (at: number | undefined): number => {
  const [, setTick] = useState(0)
  useEffect(() => {
    if (secondsUntil(at) === 0) { return undefined }
    const timer = setInterval(() => {
      setTick((count) => count + 1)
      if (secondsUntil(at) === 0) { clearInterval(timer) }
    }, TICK_MS)
    return () => { clearInterval(timer) }
  }, [at])
  return secondsUntil(at)
}
