/**
 * `widgetData.sessionPick`: the browser finishes a widget's data with a value only the SESSION holds, so that the value never goes to the
 * server and one server answer serves everybody who may read the same things.
 *
 * The server writes, per entry, what it knows about the events, in one of two forms:
 *   - `times`: every event time (epoch milliseconds, equal times repeated). The count is those strictly after the session's value.
 *   - `days`: how many events each UTC day has. The days after the value's day are counted from it. When the value's own day has events,
 *     the widget is read a SECOND time with that day, and only that day, in the extra `sessionDay` (never the value itself): its answer
 *     carries for the same `key` the `times` of the day and `later`, the number of events after the day. Both are of one reading, so
 *     nothing from the first answer is added to them.
 * The day is also read when the first answer alone would show nothing (sessionDayWanted).
 * With `minus` / `minusDays` / `minusLater` the same count of a second series is subtracted; one of the two without the other is no count.
 * An entry with none of these, and with neither `key` nor `removeWhenZero`, writes the value itself, through `format`. With no usable value (none held, not a time, in the future) nothing is written, and the list entries an entry
 * would have counted for (`removeWhenZero`) are removed. A series that was not read has no count: its line is removed, never drawn as 0.
 */
import { getPreviousLogin } from './previousLogin'

export interface SessionPickEntry {
  days?: Record<string, number>
  format?: string
  into: string
  key?: string
  later?: number
  minus?: number[]
  minusDays?: Record<string, number>
  minusLater?: number
  removeWhenZero?: string
  times?: number[]
  value: string
}

/** The request extra that carries the day. The only thing about a session value that ever leaves the browser. */
export const SESSION_DAY_EXTRA = 'sessionDay'

/** The second read of a widget: the day it was made with and the `widgetData` it answered (null when it failed). */
export interface SessionDayPart {
  day: string
  widgetData: unknown
}

/** The only session values a widget may name, and where each is read. A name added here is a decision about what a widget may show. */
const READERS: Readonly<Record<string, () => string | undefined>> = Object.freeze({
  previousLogin: getPreviousLogin,
})

const UNSAFE = new Set(['__proto__', 'constructor', 'prototype'])
const warned = new Set<string>()

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

const known = (name: string): boolean => Object.prototype.hasOwnProperty.call(READERS, name)

const entriesOf = (widgetData: unknown): SessionPickEntry[] => {
  const declared = isRecord(widgetData) ? widgetData.sessionPick : undefined
  if (!Array.isArray(declared)) { return [] }

  return declared.filter((entry): entry is SessionPickEntry => isRecord(entry) && typeof entry.value === 'string' && typeof entry.into === 'string')
}

/** The session values the widget's entries name, joined: what a render must notice a change of. Empty for a widget with no pick. */
export const sessionPickValues = (widgetData: unknown): string => entriesOf(widgetData).map(({ value }) => {
  if (!known(value)) {
    if (!warned.has(value)) {
      warned.add(value)
      console.warn(`sessionPick: "${value}" is not a session value a widget may name; the entry is ignored.`)
    }
    return ''
  }
  return `${value}=${READERS[value]() ?? ''}`
}).join('|')

/** The session value of an entry when it can be counted from: held, a time, not in the future. */
const usableValue = (name: string, now: number): { at: number; held: string } | undefined => {
  const held = known(name) ? READERS[name]() : undefined
  if (held === undefined) { return undefined }
  const at = Date.parse(held)

  return at <= now ? { at, held } : undefined
}

const utcDay = (at: number): string => new Date(at).toISOString().slice(0, 10)

const isByDay = ({ days, minusDays }: SessionPickEntry): boolean => isRecord(days) || isRecord(minusDays)

const onDay = (days: unknown, day: string): number => (isRecord(days) && typeof days[day] === 'number' ? days[day] : 0)

/** Whether the entry names a second series to subtract, counted or not. */
const hasMinus = ({ minus, minusDays, minusLater }: SessionPickEntry): boolean => minus !== undefined || minusDays !== undefined || minusLater !== undefined

/** One series of a pair is missing from the days: they count nothing. */
const isHalf = (entry: SessionPickEntry): boolean => !isRecord(entry.days) || (hasMinus(entry) && !isRecord(entry.minusDays))

const needsDay = (entry: SessionPickEntry, at: number): boolean => isByDay(entry) && (isHalf(entry) || onDay(entry.days, utcDay(at)) + onDay(entry.minusDays, utcDay(at)) > 0)

// `YYYY-MM-DD` sorts as text in the order of the days.
const countDaysAfter = (days: unknown, day: string): number => (isRecord(days)
  ? Object.entries(days).reduce((sum, [at, count]) => (at > day && typeof count === 'number' ? sum + count : sum), 0)
  : 0)

/** What the days alone count: every event of a later day. */
const countDaysOf = (entry: SessionPickEntry, at: number): number => countDaysAfter(entry.days, utcDay(at)) - countDaysAfter(entry.minusDays, utcDay(at))

/**
 * The day the widget must be read again with: the value's UTC day, when a series has events on it, or when the first answer alone would
 * show NOTHING, or lacks one series of a pair: a first answer computed before the last event would then hide it, so "nothing" is only said after the day's own read.
 * Undefined: one read is enough (no usable value, or the first answer has lines and no event on the day; an older one then shows a
 * smaller number until it is read again).
 */
export const sessionDayWanted = (widgetData: unknown, now: number = Date.now()): string | undefined => {
  let empty: string | undefined
  let lines = false
  for (const entry of entriesOf(widgetData)) {
    const value = usableValue(entry.value, now)
    if (!value || !isByDay(entry)) { continue }
    if (needsDay(entry, value.at)) { return utcDay(value.at) }
    if (countDaysOf(entry, value.at) > 0) {
      lines = true
    } else {
      empty = utcDay(value.at)
    }
  }

  return lines ? undefined : empty
}

const countAfter = (times: unknown, after: number): number => (Array.isArray(times)
  ? times.filter((time) => typeof time === 'number' && time > after).length
  : 0)

const numberOr0 = (value: unknown): number => (typeof value === 'number' ? value : 0)

/** The count of one entry, or undefined when it cannot be known: a series, or the day it needs, was not read. */
const countOf = (entry: SessionPickEntry, at: number, part: SessionDayPart | undefined): number | undefined => {
  if (!isByDay(entry)) {
    if (!Array.isArray(entry.times) || (hasMinus(entry) && !Array.isArray(entry.minus))) { return undefined }
    return countAfter(entry.times, at) - countAfter(entry.minus, at)
  }
  const fromDays = needsDay(entry, at) ? undefined : countDaysOf(entry, at)
  if (fromDays !== undefined && fromDays > 0) { return fromDays }
  // a read of another day (the session's value changed since) answers nothing
  const read = part?.day === utcDay(at)
    ? entriesOf(part.widgetData).find((other) => entry.key !== undefined && other.key === entry.key && Array.isArray(other.times))
    : undefined
  if (!read) { return fromDays }
  if ((hasMinus(entry) || hasMinus(read)) && !Array.isArray(read.minus)) { return undefined }

  return numberOr0(read.later) + countAfter(read.times, at) - numberOr0(read.minusLater) - countAfter(read.minus, at)
}

const setAt = (node: unknown, [head, ...rest]: string[], value: unknown): unknown => {
  if (head === undefined) { return value }
  if (UNSAFE.has(head)) { return node }
  if (Array.isArray(node)) {
    const index = Number(head)
    // a list entry that is not there is not made up
    if (!Number.isInteger(index) || index < 0 || index >= node.length) { return node }
    return (node as unknown[]).map((item, position) => (position === index ? setAt(item, rest, value) : item))
  }
  const record = isRecord(node) ? node : {}

  return { ...record, [head]: setAt(record[head], rest, value) }
}

const getAt = (node: unknown, path: string[]): unknown => path.reduce<unknown>(
  (position, key) => (!UNSAFE.has(key) && (isRecord(position) || Array.isArray(position)) ? (position as Record<string, unknown>)[key] : undefined),
  node,
)

/** Removes the named list entries. All paths are read against the list as the server wrote it, so removing one does not move another. */
const removeEntries = (widgetData: unknown, paths: string[]): unknown => {
  const byList = new Map<string, Set<number>>()
  for (const path of paths) {
    const at = path.lastIndexOf('.')
    const list = path.slice(0, at)
    const index = Number(path.slice(at + 1))
    if (at > 0 && Number.isInteger(index)) { byList.set(list, (byList.get(list) ?? new Set()).add(index)) }
  }

  // the deepest lists first: removing from an outer list would move the entries an inner path goes through
  return [...byList].sort(([left], [right]) => right.split('.').length - left.split('.').length).reduce<unknown>((data, [list, indexes]) => {
    const current = getAt(data, list.split('.'))
    return Array.isArray(current) ? setAt(data, list.split('.'), current.filter((_, index) => !indexes.has(index))) : data
  }, widgetData)
}

/** The widget's data with every entry applied. The same object comes back when it has none. `part`: the day read (SessionDayPart). */
export const applySessionPick = <T>(widgetData: T, now: number = Date.now(), part?: SessionDayPart): T => {
  const entries = entriesOf(widgetData)
  if (!entries.length) { return widgetData }

  const removals: string[] = []
  const { sessionPick: _applied, ...rest } = widgetData as Record<string, unknown>
  let data: unknown = rest
  for (const entry of entries) {
    const { format, into, key, minus, removeWhenZero, times, value } = entry
    const usable = usableValue(value, now)
    if (key === undefined && removeWhenZero === undefined && times === undefined && minus === undefined && !isByDay(entry)) {
      if (usable) { data = setAt(data, into.split('.'), format === undefined ? usable.held : format.split('{value}').join(usable.held)) }
      continue
    }
    const count = usable ? countOf(entry, usable.at, part) : 0
    if ((count === undefined || count <= 0) && removeWhenZero !== undefined) {
      removals.push(removeWhenZero)
    } else if (usable && count !== undefined) {
      data = setAt(data, into.split('.'), Math.max(0, count))
    }
  }

  return removeEntries(data, removals) as T
}
