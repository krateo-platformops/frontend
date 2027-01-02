/** When the live stream (hooks/refreshSse.ts) is opened again after a fault, and when what was missed meanwhile is read. */
import { delayHonouring, reconnectDelayMs } from './sseBackoff'

/**
 * Ceiling on the window a reconnect's re-validation is spread over: W = min(this, N × 300 ms).
 *
 * MAX_INFLIGHT_REFETCH bounds concurrency; this bounds the ARRIVAL RATE, so a fleet reconnecting
 * together does not deliver its whole re-validation in one instant. 30 s, not the 10 s an
 * earlier revision of the design named: at 10 s the constant binds from 34 widgets up, so the
 * self-adapting N × 300 ms term would stop engaging on exactly the dense pages it exists for,
 * and fleet arrival would rise roughly threefold. This value is part of the published contract
 * (snowplow#209, integration doc §9) — change the doc and the code together, or neither.
 */
const REVALIDATE_SPREAD_MS = 30000

/** The next try to open the stream: after growing waits (sseBackoff), and never sooner than the server asked. */
export class Retry {
  private timer: ReturnType<typeof setTimeout> | undefined
  private attempt = 0
  /** Until when the server asked not to be asked again (a 503 with Retry-After): a re-subscribe waits too. */
  private holdUntil = 0
  constructor(private readonly connect: () => void) {}

  /** The stream broke off or did not open. One try at a time. */
  later(retryAfter?: number): void {
    if (this.timer) { return }
    const delay = delayHonouring(reconnectDelayMs(this.attempt), retryAfter)
    this.holdUntil = retryAfter === undefined ? 0 : Date.now() + delay
    this.attempt += 1
    this.start(delay)
  }

  /** While the server asked for quiet: puts the opening off until that is over, and says so. */
  putOff(): boolean {
    const held = this.holdUntil - Date.now()
    if (held > 0) { this.start(held) }
    return held > 0
  }

  /** It is open: the next fault starts with the shortest wait again. */
  connected(): void {
    this.attempt = 0
  }

  clear(): void {
    clearTimeout(this.timer)
    this.timer = undefined
  }

  reset(): void {
    this.clear()
    this.attempt = 0
    this.holdUntil = 0
  }

  private start(delay: number): void {
    this.timer = setTimeout(() => {
      this.timer = undefined
      this.connect()
    }, delay)
  }
}

export class Revalidation {
  /** So that the end of the session, or a newer reconnect, can cancel them. */
  private timers: ReturnType<typeof setTimeout>[] = []
  constructor(private readonly read: (widgetId: string) => void) {}

  /**
   * Re-fetch each of these widgets once, spread over W = min(30 s, N × 300 ms).
   *
   * The cap (MAX_INFLIGHT_REFETCH) bounds how many run AT ONCE; this bounds how fast they ARRIVE.
   * Both are needed and they are not substitutes: without the spread a fleet that reconnects
   * together delivers its whole re-validation in one instant, six-at-a-time per tab but all tabs
   * at the same instant. Jitter on the backoff alone is a sub-second window and does not
   * meaningfully de-phase that.
   *
   * These go through the SAME queue as frame-driven refetches, with fromFrame=false: a 404 during
   * re-validation is not evidence of a delete (we may simply have reconnected mid-rollout), so it
   * must stay retryable.
   */
  start(ids: string[]): void {
    this.clear()
    if (ids.length === 0) { return }
    const spread = Math.min(REVALIDATE_SPREAD_MS, ids.length * 300)
    // Jittered per widget, not an evenly-spaced ramp. A ramp de-phases widgets WITHIN a tab but
    // leaves every tab firing on the same grid, so a fleet that reconnected together still
    // arrives in synchronised pulses — the very thing the spread exists to prevent, at finer
    // granularity. Each widget takes an independent offset in [0, spread).
    ids.forEach((widgetId) => {
      this.timers.push(setTimeout(() => {
        this.read(widgetId)
      }, Math.round(Math.random() * spread)))
    })
  }

  clear(): void {
    this.timers.forEach((timer) => { clearTimeout(timer) })
    this.timers = []
  }
}
