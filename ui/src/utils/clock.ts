import { useSyncExternalStore } from 'react'

/**
 * THE ONE CLOCK of the browser's time words (`{ago:}`, `{age:}`, `{until:}`, `{from:}`, `{count:}`,
 * `showFrom`/`showUntil`): what time it is, and when to look again.
 *
 * WHAT TIME IT IS. `nowMs()` is the viewer's clock corrected by the SERVER's: every widget read notes the
 * response's `Date` header (`noteServerDate`), and the clock keeps the offset between the two. A time word
 * compares the server's instants (a ClickHouse timestamp, an `expiresAt`) with this clock, so a laptop
 * whose clock is two minutes off would otherwise flip a 5-minute verdict two minutes early. The estimate
 * is the LARGEST offset among the recent samples: a `Date` is only ever EARLIER than the moment it
 * arrives (network time, a response replayed from the browser's cache), never later, so the largest sample
 * is the closest to the truth. It has the header's one-second resolution, and nothing else: with no
 * sample (no header, a response without one) the offset is 0 and the viewer's clock is used as it is.
 *
 * WHEN TO LOOK AGAIN. One timer for the whole page, set to the earliest of: the next boundary any word has
 * registered (`scheduleAt`: an instant at which a word changes) and the next whole minute while a minute
 * subscriber exists (`useMinuteTick`: "52 minutes ago" becomes "53"). A timer that fires early is set
 * again, never trusted; a hidden tab's throttled timers are caught up when the tab shows again, or the
 * window regains focus. Nothing is announced to a screen reader: the words change in place, as a time
 * written once already did when the page was re-read.
 */

const SAMPLES = 8
const MINUTE = 60_000
/** `setTimeout` keeps a delay in 32 bits; a longer wait is a shorter one that looks again. */
const MAX_DELAY = 2 ** 31 - 1

let samples: number[] = []
let offset = 0

/** The server's clock, as the viewer's clock should read it. */
export const nowMs = (): number => Date.now() + offset

export const clockOffsetMs = (): number => offset

/**
 * Notes a response's `Date` header. `receivedAt` is the viewer's clock when the response arrived. A header
 * that is absent or does not parse is no sample.
 */
export const noteServerDate = (header: string | null | undefined, receivedAt: number = Date.now()): void => {
  if (!header) { return }
  const server = Date.parse(header)
  if (Number.isNaN(server)) { return }
  samples = [...samples.slice(-(SAMPLES - 1)), server - receivedAt]
  offset = Math.max(...samples)
}

type Entry = { at: number; fire: () => void }

const entries = new Set<Entry>()
const minuteListeners = new Set<() => void>()
let timer: ReturnType<typeof setTimeout> | undefined
let minute = 0
let watching = false

const minuteOf = (at: number): number => Math.floor(at / MINUTE)

const stopTimer = () => {
  if (timer !== undefined) {
    clearTimeout(timer)
    timer = undefined
  }
}

/** Runs what is due, then looks at the clock again. */
const tick = () => {
  timer = undefined
  const now = nowMs()
  const due = [...entries].filter(({ at }) => at <= now)
  due.forEach((entry) => { entries.delete(entry) })
  if (minuteListeners.size > 0 && minuteOf(now) !== minute) {
    minute = minuteOf(now)
    minuteListeners.forEach((listener) => { listener() })
  }
  due.forEach(({ fire }) => { fire() })
  // eslint-disable-next-line @typescript-eslint/no-use-before-define
  arm()
}

const arm = () => {
  stopTimer()
  const now = nowMs()
  let next = Infinity
  entries.forEach(({ at }) => { next = Math.min(next, at) })
  if (minuteListeners.size > 0) { next = Math.min(next, (minuteOf(now) + 1) * MINUTE) }
  if (next === Infinity) { return }
  timer = setTimeout(tick, Math.min(Math.max(next - now, 0), MAX_DELAY))
}

const onWake = () => {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') { return }
  tick()
}

const watch = () => {
  const wanted = entries.size > 0 || minuteListeners.size > 0
  if (wanted === watching || typeof window === 'undefined') { return }
  watching = wanted
  const method = wanted ? 'addEventListener' : 'removeEventListener'
  document[method]('visibilitychange', onWake)
  window[method]('focus', onWake)
  window[method]('pageshow', onWake)
}

/**
 * Calls `fire` once, when the clock reaches `at` (an epoch in ms). A time already reached fires on the
 * next turn. Returns the cancel.
 */
export const scheduleAt = (at: number, fire: () => void): (() => void) => {
  const entry: Entry = { at, fire }
  entries.add(entry)
  watch()
  arm()
  return () => {
    entries.delete(entry)
    watch()
    arm()
  }
}

const subscribeMinute = (listener: () => void): (() => void) => {
  minuteListeners.add(listener)
  watch()
  const current = minuteOf(nowMs())
  if (current !== minute) {
    minute = current
    listener()
  }
  arm()
  return () => {
    minuteListeners.delete(listener)
    watch()
    arm()
  }
}

const noSubscription = (): (() => void) => () => undefined

/**
 * The current minute, as a number that changes at each whole minute: a component that reads it re-renders
 * then. `enabled` false subscribes to nothing, so a time that does not move with the clock (a moment, a date,
 * a pinned `now`) keeps no timer.
 */
export const useMinuteTick = (enabled = true): number => useSyncExternalStore(enabled ? subscribeMinute : noSubscription, () => minute, () => minute)

/** Tests: forget what the clock learned and every timer. */
export const resetClockForTests = (): void => {
  stopTimer()
  entries.clear()
  minuteListeners.clear()
  samples = []
  offset = 0
  minute = 0
  if (watching) {
    watching = false
    document.removeEventListener('visibilitychange', onWake)
    window.removeEventListener('focus', onWake)
    window.removeEventListener('pageshow', onWake)
  }
}
