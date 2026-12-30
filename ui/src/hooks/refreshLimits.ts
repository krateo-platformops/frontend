/** How long the list sent to `/refreshes` may be, and the head of it that fits. */

/** What one `/refreshes` list may hold. */
export interface LiveListLimits {
  bytes: number
  entries: number
}

/** The limits of a snowplow that names none: ≤512 widgets per connection, ≤16 KB of list (it answers 400 above either). */
export const DEFAULT_LIVE_LIMITS: LiveListLimits = { bytes: 16 * 1024, entries: 512 }

/**
 * Where a snowplow that takes longer lists says how long (on its `/refreshes` answers). Across origins the browser shows
 * them only if snowplow lists them in its CORS exposed headers.
 */
export const REFRESHES_MAX_BYTES_HEADER = 'X-Snowplow-Refreshes-Max-Bytes'
export const REFRESHES_MAX_ENTRIES_HEADER = 'X-Snowplow-Refreshes-Max-Entries'

/** How one list fared: how many widgets asked, how many snowplow holds, and why not all of them (absent: all). */
export interface LiveListOutcome {
  armed: number
  subscribed: number
  cause?: 'bytes' | 'entries' | 'refused'
}

const limitFrom = (raw: string | null | undefined, fallback: number): number => {
  const value = Number(raw)
  return Number.isInteger(value) && value > 0 ? value : fallback
}

/** The limits an answer names; each one it does not name is the default. */
export const liveLimitsOf = (headers: Headers | undefined): LiveListLimits => ({
  bytes: limitFrom(headers?.get(REFRESHES_MAX_BYTES_HEADER), DEFAULT_LIVE_LIMITS.bytes),
  entries: limitFrom(headers?.get(REFRESHES_MAX_ENTRIES_HEADER), DEFAULT_LIVE_LIMITS.entries),
})

export const namesBothLimits = (headers: Headers | undefined): boolean =>
  !!headers?.get(REFRESHES_MAX_BYTES_HEADER) && !!headers.get(REFRESHES_MAX_ENTRIES_HEADER)

/** The bytes of a list as it is sent (UTF-8 JSON). */
export const bytesOfList = (coords: unknown[]): number => new TextEncoder().encode(JSON.stringify(coords)).length

/** The head of `coords` that fits the limits, the bytes counted as sent (UTF-8 JSON); at least one entry. */
export const fitLiveList = <T>(coords: T[], limits: LiveListLimits): { list: T[]; cause?: 'bytes' | 'entries' } => {
  const encoder = new TextEncoder()
  const most = Math.min(coords.length, limits.entries)
  let size = 2
  let count = 0
  while (count < most) {
    size += encoder.encode(JSON.stringify(coords[count])).length + (count > 0 ? 1 : 0)
    if (size > limits.bytes && count > 0) { return { cause: 'bytes', list: coords.slice(0, count) } }
    count += 1
  }
  return count < coords.length ? { cause: 'entries', list: coords.slice(0, count) } : { list: coords }
}

/**
 * The list within the limits. Where the server named them (`keysCount`), each part's key is part of the part and counts like
 * the rest. Where it did not, the parts are cut as if there were no keys, and keys are then added from the front while the
 * whole list stays within the byte limit: never a part less because of a key. `withKey` gives a part this key, or none.
 */
export const cutLiveList = <T extends { key?: string }>(coords: T[], limits: LiveListLimits, keysCount: boolean, withKey: (coord: T, key: string | undefined) => T): { list: T[]; cause?: 'bytes' | 'entries' } => {
  if (keysCount) { return fitLiveList(coords, limits) }
  const fitted = fitLiveList(coords.map((coord) => withKey(coord, undefined)), limits)
  const encoder = new TextEncoder()
  let room = limits.bytes - bytesOfList(fitted.list)
  let full = false
  const list = fitted.list.map((coord, at) => {
    const { key } = coords[at]
    // `,"key":""` around it
    const size = key === undefined ? 0 : encoder.encode(JSON.stringify(key)).length + 7
    full ||= size > room
    if (key === undefined || full) { return coord }
    room -= size
    return withKey(coord, key)
  })
  return { ...fitted, list }
}
