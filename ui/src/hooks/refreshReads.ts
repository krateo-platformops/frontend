/** The reads the live stream asks for (hooks/refreshSse.ts): one queue for the whole tab, one read at a time for each widget. */
import { readOf } from './refreshDay'

/**
 * Global cap on concurrent widget refetches for the whole tab. The browser gives
 * none worth relying on: the transport is HTTP/2, which removes the old ~6
 * connections-per-host limit, so an eviction burst or a reconnect re-validation on
 * a dense page would otherwise fire as many parallel `/call`s as there are armed
 * widgets. (Design §10 decision 2.)
 */
const MAX_INFLIGHT_REFETCH = 6

/** What a widget hands over: react-query's `refetch`. The manager asks it NOT to cancel a read that is already running. */
export type Refetch = (options?: { cancelRefetch?: boolean }) => unknown

export class ReadQueue {
  private readonly refetchById = new Map<string, Refetch>()
  /** Per widget: is a read of its query running right now, whoever started it. Read when a read of ours is about to start. */
  private readonly isFetchingById = new Map<string, () => boolean>()
  /** FIFO of widgetIds waiting for a refetch slot, and the number currently in flight. */
  private readonly queue: string[] = []
  private inFlight = 0
  /**
   * Widgets with a read of OURS running, each under the token of that read. A report that arrives meanwhile never starts a
   * second read (react-query would cancel the running one and start over: under constant reports a read longer than the
   * window never finished, and the cancelled read held its slot as well). It is remembered in `again`, ONE per widget,
   * whatever number of reports come, and answered by one more read when the running one ends.
   */
  private readonly running = new Map<string, symbol>()
  private readonly again = new Map<string, boolean>()
  /** Widgets whose CURRENT refetch was triggered by a `refresh` frame — see wasRefetchEventTriggered. */
  private readonly eventTriggered = new Set<string>()
  /** The parts whose next read may be answered with an older response of a service outside the cluster (RefreshManager.takeOlderResponse). */
  private readonly older = new Set<string>()
  /** A read owed by a part that is being armed again: kept for the length of the commit that disarms and arms it. */
  private readonly parked = new Map<string, { coords: string; owed: boolean }>()

  /** `ended` is told each time a read of ours ends. */
  constructor(private readonly ended: (widgetId: string) => void) {}

  /** The widget is armed: how it is read. What it was owed when it was disarmed a moment ago goes on, if it is the same part (`coords`). */
  arm(widgetId: string, coords: string, refetch: Refetch, isFetching?: () => boolean): void {
    const parked = this.parked.get(widgetId)
    this.parked.delete(widgetId)
    this.refetchById.set(widgetId, refetch)
    this.isFetchingById.delete(widgetId)
    if (isFetching) { this.isFetchingById.set(widgetId, isFetching) }
    if (parked?.coords === coords) { this.add(widgetId, parked.owed) }
  }

  disarm(widgetId: string, coords: string): void {
    const queued = this.queue.indexOf(widgetId)
    // A read this part is still owed: a re-arm follows at once in the same commit, an unmount is not followed by one.
    const owed = this.again.get(widgetId) ?? (queued === -1 ? undefined : this.eventTriggered.has(widgetId))
    if (owed !== undefined) {
      this.parked.set(widgetId, { coords, owed })
      queueMicrotask(() => { this.parked.delete(widgetId) })
    }
    this.refetchById.delete(widgetId)
    this.isFetchingById.delete(widgetId)
    this.eventTriggered.delete(widgetId)
    this.older.delete(widgetId)
    this.again.delete(widgetId)
    // A queued refetch for an unmounted widget must not run: pump() re-checks refetchById, but
    // dropping it here keeps the queue from growing with dead ids on a page that churns widgets.
    if (queued !== -1) { this.queue.splice(queued, 1) }
  }

  /** The widget has other coordinates (a filter, a page) and reads its new data by itself. */
  forgetOwed(widgetId: string): void {
    this.again.delete(widgetId)
  }

  isQueued(widgetId: string): boolean {
    return this.queue.includes(widgetId)
  }

  /** Whether a read of the widget runs, whoever started it, or is still to come. */
  isReading(widgetId: string): boolean {
    return this.running.has(widgetId) || this.again.has(widgetId) || this.isQueued(widgetId) || this.isFetchingById.get(widgetId)?.() === true
  }

  /** Whether the read that runs, or the next one, answers a `refresh` frame. */
  isFromEvent(widgetId: string): boolean {
    return this.eventTriggered.has(widgetId)
  }

  olderWillDo(widgetId: string): void {
    if (!this.running.has(widgetId)) { this.older.add(widgetId) }
  }

  /** Asked by a read that starts. Only a read of ours gets a yes, and only once: one that somebody asks for meanwhile wants what is true now. */
  takeOlder(widgetId: string): boolean {
    return this.running.has(widgetId) && this.older.delete(widgetId)
  }

  /**
   * THE one place a refetch is started. Both triggers — a `refresh` frame and a reconnect
   * re-validation — go through this queue, so the MAX_INFLIGHT_REFETCH cap wraps them jointly.
   * Two separate caps would not bound the sum, and a stagger beside an unbounded queue only
   * spreads a burst rather than limiting it. A widget's day part has no read of its own: the widget's brings both.
   */
  add(part: string, fromFrame: boolean): void {
    const widgetId = readOf(part)
    if (this.running.has(widgetId)) {
      // A read is running: remember that one more is owed (one, however many reports), keeping whether a report asked for it.
      this.again.set(widgetId, fromFrame || this.again.get(widgetId) === true)
      return
    }
    if (fromFrame) { this.eventTriggered.add(widgetId) }
    if (!this.queue.includes(widgetId)) { this.queue.push(widgetId) }
    this.pump()
  }

  private pump(): void {
    while (this.inFlight < MAX_INFLIGHT_REFETCH && this.queue.length > 0) {
      const widgetId = this.queue.shift()
      if (widgetId === undefined) { return }
      const refetch = this.refetchById.get(widgetId)
      if (!refetch) {
        // Disarmed while queued — drop it and take the next, without burning a slot.
        this.eventTriggered.delete(widgetId)
        continue
      }
      this.inFlight += 1
      const token = Symbol(widgetId)
      this.running.set(widgetId, token)
      // A read of ANOTHER trigger is already running (a filter or page that changed, a write's re-read, a manual refresh): it may have
      // started before the change this report is about. We join it (it is not cancelled) and owe ONE more read when it ends.
      if (this.isFetchingById.get(widgetId)?.() === true) {
        this.again.set(widgetId, this.eventTriggered.has(widgetId))
        this.older.delete(widgetId)
      }
      // Refetch returns `unknown` (react-query hands back a promise; a test may hand back
      // nothing), so normalize before settling. A rejection is the query's business, not ours —
      // we only need the slot back.
      // `cancelRefetch: false`: should a read of another trigger be running, this one joins it instead of cancelling it.
      void Promise.resolve(refetch({ cancelRefetch: false }))
        .catch(() => undefined)
        .finally(() => {
          // A clear() while it ran has already cleared its books: nothing of this read is left to settle.
          if (this.running.get(widgetId) !== token) { return }
          this.running.delete(widgetId)
          this.older.delete(widgetId)
          this.inFlight -= 1
          this.eventTriggered.delete(widgetId)
          // The report remembered during the read: one more read, at the END of the queue; dropped if the widget is gone.
          const owed = this.again.get(widgetId)
          this.again.delete(widgetId)
          if (owed !== undefined && this.refetchById.has(widgetId)) { this.add(widgetId, owed) }
          this.ended(widgetId)
          this.pump()
        })
    }
  }

  /** Forget everything; a read that runs then ends without a trace. */
  clear(): void {
    for (const books of [this.refetchById, this.eventTriggered, this.running, this.again, this.older, this.parked]) { books.clear() }
    this.queue.length = 0
    this.inFlight = 0
  }
}
