/** The list of parts as it goes to `/refreshes`: which widget each entry stands for, and the cut to what snowplow takes. */
import { cutLiveList, type LiveListLimits } from './refreshLimits'
import type { SubscribedCoords } from './refreshRecords'
import { RefreshTransport } from './refreshTransport'

interface Fitted { list: SubscribedCoords[]; cause?: 'bytes' | 'entries' }

export class PartList {
  readonly transport = new RefreshTransport()
  private readonly partOf = new WeakMap<object, string>()

  /** `coord` is this widget's. `bodyOnly`: see RefreshEntry. */
  part(coord: SubscribedCoords, widgetId: string, bodyOnly: boolean): SubscribedCoords {
    this.partOf.set(coord, widgetId)
    if (bodyOnly) { this.transport.keepOutOfUrl(coord) }
    return coord
  }

  widgetOf(coord: SubscribedCoords): string | undefined {
    return this.partOf.get(coord)
  }

  /**
   * The list cut to snowplow's limits, saying what was left out: a part that is not in the list gets no events. An entry
   * is ~170-450 B, so the default 16 KiB holds about 45 of them, far under 512: the byte limit bites first.
   * `held` is part of what snowplow measures (~45 B an entry), so the cut is made with it in.
   */
  fit(coords: SubscribedCoords[], limits: LiveListLimits, keysCount: boolean): Fitted {
    const fitted = this.cut(coords, limits, keysCount)
    if (fitted.cause) {
      const limit = fitted.cause === 'bytes' ? `${limits.bytes}-byte` : `${limits.entries}-entry`
      console.warn(`[live-refresh] subscription truncated by the ${limit} cap: ${fitted.list.length} of ${coords.length} armed widgets are subscribed; the remaining ${coords.length - fitted.list.length} get no events`)
    }
    return fitted
  }

  cut(coords: SubscribedCoords[], limits: LiveListLimits, keysCount: boolean): Fitted {
    return cutLiveList(coords, limits, keysCount, (coord, key) => this.withKey(coord, key))
  }

  /** `coord` with this key or none, still known as one whose extras stay out of a URL. */
  private withKey(coord: SubscribedCoords, key: string | undefined): SubscribedCoords {
    if (coord.key === key) { return coord }
    const { key: had, ...rest } = coord
    void had
    const next: SubscribedCoords = key === undefined ? rest : { ...rest, key }
    this.partOf.set(next, this.partOf.get(coord)!)
    if (this.transport.staysOutOfUrl(coord)) { this.transport.keepOutOfUrl(next) }
    return next
  }
}
