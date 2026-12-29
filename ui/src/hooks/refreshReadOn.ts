/**
 * A READ THAT FAILS IS NO ANSWER (network, 429, 5xx, too late), so a part that was served goes on being read until one comes.
 * The query's own retries come first; when they are used up the part shows its error, and is read again from here with a
 * growing wait. Only where snowplow takes `key`: there an unchanged part gets no event that would bring its content back.
 */

/** The query's retries took about the first seven seconds of the series 1, 2, 4 s. */
const WAIT_MS = 8000
const WAIT_MAX_MS = 40_000
/** Up to 25 % sooner, so that many tabs that failed together do not come back together. */
const JITTER = 0.25

export class ReadOn {
  private readonly parts = new Map<string, { timer?: ReturnType<typeof setTimeout>; wait: number }>()
  constructor(private readonly read: (widgetId: string) => void) {}

  /** A read of the part has failed for good. */
  failed(widgetId: string): void {
    const before = this.parts.get(widgetId)
    clearTimeout(before?.timer)
    const wait = before ? Math.min(WAIT_MAX_MS, 2 * before.wait) : WAIT_MS
    const timer = setTimeout(() => { this.read(widgetId) }, Math.round(wait * (1 - JITTER * Math.random())))
    this.parts.set(widgetId, { timer, wait })
  }

  /** Whether the part's reads are repeated from here: each is then one request, without the query's retries. */
  has(widgetId: string): boolean {
    return this.parts.has(widgetId)
  }

  /** It was answered, or it left the page. */
  forget(widgetId: string): void {
    clearTimeout(this.parts.get(widgetId)?.timer)
    this.parts.delete(widgetId)
  }

  clear(): void {
    [...this.parts.keys()].forEach((widgetId) => { this.forget(widgetId) })
  }
}
