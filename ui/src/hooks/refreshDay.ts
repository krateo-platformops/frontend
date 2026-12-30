/**
 * A WIDGET READ TWICE. A widget that counts from one day on (utils/sessionPick) is read a second time for that day, by the
 * same query (hooks/widgetRequest.ts). The second answer has a key, a digest and a place in the live list of its own, under
 * the widget's id with `#day` behind it, but no read of its own: whatever asks for either part reads the widget, both parts,
 * once.
 */

const DAY = '#day'

/** Where the live-refresh subscription of a widget's day read is kept, beside the widget's own. */
export const sessionDayWidgetId = (widgetId: string): string => `${widgetId}${DAY}`

/** The widget whose read brings this part: itself, or the one its day part belongs to. A widget's id is JSON, so it never ends like that. */
export const readOf = (widgetId: string): string => (widgetId.endsWith(DAY) ? widgetId.slice(0, -DAY.length) : widgetId)

/** One change is reported for both parts, one shortly after the other: this long the second is waited for, so both are one read. */
export const PAIR_WAIT_MS = 100

/** The events that have come for a widget, on their way to its read. */
export class Reports {
  private readonly waiting = new Map<string, ReturnType<typeof setTimeout>>()
  constructor(private readonly read: (widgetId: string) => void) {}

  /** `twice`: the widget has a day part. One without is read at once. */
  take(widgetId: string, twice: boolean): void {
    if (!twice) {
      this.read(widgetId)
      return
    }
    if (this.waiting.has(widgetId)) { return }
    this.waiting.set(widgetId, setTimeout(() => {
      this.waiting.delete(widgetId)
      this.read(widgetId)
    }, PAIR_WAIT_MS))
  }

  /** Whether a read of the widget is about to start. */
  has(widgetId: string): boolean {
    return this.waiting.has(widgetId)
  }

  clear(): void {
    this.waiting.forEach((timer) => { clearTimeout(timer) })
    this.waiting.clear()
  }
}
