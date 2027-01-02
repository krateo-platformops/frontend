/**
 * WHERE SNOWPLOW TAKES `key`: which key the open stream follows each part under, and when that calls for a new stream. The
 * stream is on the key that was sent, then on the one each event names (`none`: nothing). THE ONE RULE: a part whose newest
 * answer has another key than the stream is on would get no event, so the stream is opened again.
 */

/** The second word of an event: the stream follows nothing for the part. */
export const FOLLOWS_NONE = 'none'
/** How long the two keys may differ before the stream is opened again, and the most that grows to. */
const WAIT_MS = 1000
const WAIT_MAX_MS = 60_000

interface Followed {
  on: string
  /** An event on this stream has named the part: until then `on` is only what we sent. */
  told: boolean
  /** The stream was opened after an answer without a key, and none with one has come since: one opening is enough for that. */
  keyless: boolean
  /** Doubled by an opening that does not help. One for each part, so one part's trouble does not hold back the others. */
  wait: number
  timer?: ReturnType<typeof setTimeout>
}

/** What is asked of the manager. */
interface Parts {
  /** The key of the part's newest answer, '' if it had none; undefined while it is not served, for then there is nothing to compare. */
  keyOf: (widgetId: string) => string | undefined
  /** Whether a read of the part runs or is still to come: its answer will tell more than the last one does. */
  isReading: (widgetId: string) => boolean
  open: () => void
}

export class FollowedKeys {
  private readonly followed = new Map<string, Followed>()
  constructor(private readonly parts: Parts) {}

  /**
   * The list that is being sent puts each named part on the key it is sent with, and ends the waits of all. `told`: the parts
   * whose answer has no key and which go under the one an event has named: the stream is on that one.
   */
  sent(list: Map<string, string>, told: ReadonlySet<string> = new Set()): void {
    [...this.followed.keys()].filter((widgetId) => !list.has(widgetId)).forEach((widgetId) => { this.forget(widgetId) })
    list.forEach((key, widgetId) => {
      const before = this.followed.get(widgetId)
      clearTimeout(before?.timer)
      const helpless = !!before && this.differs(widgetId) && !this.parts.isReading(widgetId)
      const now = this.parts.keyOf(widgetId)
      this.followed.set(widgetId, { keyless: now === '', on: told.has(widgetId) ? key : now ?? key, told: false, wait: helpless ? Math.min(WAIT_MAX_MS, 2 * before.wait) : before?.wait ?? WAIT_MS })
    })
  }

  /** An event has named the part. `on` is its second word, if it has one. */
  told(widgetId: string, on: string | undefined): void {
    const followed = this.followed.get(widgetId)
    if (!followed) { return }
    followed.on = on ?? followed.on
    followed.told = true
  }

  /** The stream has said that it follows nothing for the part. */
  isLost(widgetId: string): boolean {
    return this.followed.get(widgetId)?.on === FOLLOWS_NONE
  }

  /**
   * To be asked after each answer. The wait of a part is not started again by further answers; when it is over the keys are
   * compared once more, for by then an event or an answer has often settled it. Whichever part comes first, the opening
   * sends the newest key and digest of all.
   */
  compare(widgetId: string): void {
    const followed = this.followed.get(widgetId)
    if (!followed) { return }
    const key = this.parts.keyOf(widgetId)
    if (key) { followed.keyless = false }
    if (followed.timer) { return }
    if (!this.differs(widgetId)) {
      if (followed.told && key && key === followed.on) { followed.wait = WAIT_MS }
      return
    }
    followed.timer = setTimeout(() => {
      followed.timer = undefined
      if (!this.differs(widgetId)) { return }
      // The answer on its way may settle it: compared again after it.
      if (this.parts.isReading(widgetId)) {
        this.compare(widgetId)
        return
      }
      this.parts.open()
    }, followed.wait)
  }

  forget(widgetId: string): void {
    clearTimeout(this.followed.get(widgetId)?.timer)
    this.followed.delete(widgetId)
  }

  clear(): void {
    [...this.followed.keys()].forEach((widgetId) => { this.forget(widgetId) })
  }

  private differs(widgetId: string): boolean {
    const followed = this.followed.get(widgetId)
    const key = this.parts.keyOf(widgetId)
    if (!followed || key === undefined || key === followed.on) { return false }
    return key !== '' || !followed.keyless || followed.on === FOLLOWS_NONE
  }
}
