import { toInstant } from './dateFormat'

/**
 * TIME THAT CHANGES THE WORDS, decided in the browser. The server sends instants (ISO times); the browser
 * says which side of each one now is, from the clock of the page (utils/clock). A result a server computed
 * from `now` is the answer of the moment it was resolved ("ended", "overdue", "2 new today") and stays so
 * for as long as anything caches it; written as these, the same result is right whenever it is read.
 *
 * Three forms, in any text a widget shows (a label, a colour, an icon, a caption, a tile's value):
 * - `{until:<ISO>|text}`  the text while now is BEFORE the time; nothing from then on.
 * - `{from:<ISO>|text}`   the text from the time on; nothing before.
 *   The text may hold other tokens (`{ago:<ISO>}` and these): `{until:E|Ends {ago:E}}{from:E|Ended}`. Braces
 *   inside it balance; a lone one is written `\{` or `\}`, and a backslash `\\` (inside the text only).
 * - `{count:<predicate>:<ISO>,<ISO>,...}`  how many of the times satisfy the predicate, as a number:
 *     today       on the VIEWER's calendar day (the browser's zone; a date alone is that calendar day)
 *     within(24h) at most 24 h ago, or still to come (s, m, h, d, w: `within(90m)`)
 *     older(5m)   more than 5 minutes ago
 *   A time that does not parse is not counted; an empty list is 0.
 *
 * And, on an entry of a widget's `items` (or any object in an array of widget data), `showFrom` and/or
 * `showUntil`: an ISO time. The entry is there from `showFrom` on and before `showUntil`, and gone otherwise.
 * One that does not parse is ignored, so the entry stays.
 *
 * Every function returns, with its result, the NEXT INSTANT AT WHICH IT WOULD BE DIFFERENT (`nextAt`), so
 * the caller can look again exactly then (components/WidgetRenderer, via utils/clock) and not sooner.
 * Text with none of these comes back as the very string it was, and a tree with none as the very tree.
 */

export interface TimeSwitchOptions {
  /** The clock, as an epoch in milliseconds. */
  now: number
  /** An IANA zone for `today`. Leave it out: the default is the viewer's own zone. Tests pin one. */
  timeZone?: string
}

export interface TimeSwitched<T> { nextAt: number | null; value: T }

const UNIT_MS: Record<string, number> = { d: 86_400_000, h: 3_600_000, m: 60_000, s: 1000, w: 604_800_000 }

const COUNT_RE = /^\{count:(today|(within|older)\((\d+)([smhdw])\)):([^{}]*)\}/
const ISO_HEAD_RE = /^\d{4}-\d{2}-\d{2}(?:[T ][0-9:.]+(?:Z|[+-]\d{2}:?\d{2})?)?/
const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/

const MARKER_RE = /\{(?:until|from|count):/

/** Whether the text holds anything this module reads (a cheap look before any work). */
export const hasTimeSwitches = (text: string): boolean => text.includes('{') && MARKER_RE.test(text)

interface Run { nextAt: number | null; now: number; timeZone: string | undefined }

const note = (run: Run, at: number) => {
  if (at > run.now && (run.nextAt === null || at < run.nextAt)) {
    run.nextAt = at
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>()

/** The calendar day an instant falls on in a zone, "2026-12-02". Zone undefined: the viewer's. */
const dayKey = (ms: number, timeZone: string | undefined): string => {
  const cacheKey = timeZone ?? ''
  let formatter = formatters.get(cacheKey)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', { day: '2-digit', month: '2-digit', timeZone, year: 'numeric' })
    formatters.set(cacheKey, formatter)
  }
  return formatter.format(new Date(ms))
}

/** The first instant at which the calendar day is no longer today's (bisected: DST makes a day 23 or 25 h). */
const nextDay = (now: number, timeZone: string | undefined): number => {
  const today = dayKey(now, timeZone)
  let low = now
  let high = now + 26 * 3_600_000
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2)
    if (dayKey(middle, timeZone) === today) {
      low = middle
    } else {
      high = middle
    }
  }
  return high
}

const piecesOf = (list: string): string[] => list.split(',').map((piece) => piece.trim()).filter(Boolean)

const instantsOf = (list: string): number[] => (
  piecesOf(list).flatMap((piece) => {
    const date = toInstant(piece)
    return date ? [date.getTime()] : []
  })
)

const countToday = (list: string, run: Run): number => {
  const today = dayKey(run.now, run.timeZone)
  note(run, nextDay(run.now, run.timeZone))
  return piecesOf(list).filter((piece) => {
    const date = toInstant(piece)
    if (!date) { return false }
    return (DATE_ONLY_RE.test(piece) ? piece : dayKey(date.getTime(), run.timeZone)) === today
  }).length
}

const countWindow = (kind: string, size: number, list: string, run: Run): number => {
  let count = 0
  instantsOf(list).forEach((at) => {
    // within: at >= now - size, that is, until now passes at + size; older: the other side of the same line.
    const inside = at >= run.now - size
    note(run, at + size + 1)
    if (kind === 'within' ? inside : !inside) { count += 1 }
  })
  return count
}

const countOf = (match: RegExpMatchArray, run: Run): string => {
  const [, predicate, kind, amount, unit, list] = match
  if (predicate === 'today') { return String(countToday(list, run)) }
  return String(countWindow(kind, Number(amount) * UNIT_MS[unit], list, run))
}

interface Switch { body: string; end: number; kind: 'from' | 'until'; at: number }

/** `{until:<ISO>|body}` / `{from:<ISO>|body}` at `start`, or undefined when what stands there is not one. */
const switchAt = (text: string, start: number): Switch | undefined => {
  const head = /^\{(until|from):/.exec(text.slice(start, start + 8))
  if (!head) { return undefined }
  const isoStart = start + head[0].length
  const iso = ISO_HEAD_RE.exec(text.slice(isoStart, isoStart + 40))
  if (!iso || text[isoStart + iso[0].length] !== '|') { return undefined }
  const date = toInstant(iso[0])
  if (!date) { return undefined }
  const bodyStart = isoStart + iso[0].length + 1
  let depth = 1
  for (let i = bodyStart; i < text.length; i += 1) {
    const char = text[i]
    if (char === '\\') {
      i += 1
    } else if (char === '{') {
      depth += 1
    } else if (char === '}') {
      depth -= 1
      if (depth === 0) { return { at: date.getTime(), body: text.slice(bodyStart, i), end: i + 1, kind: head[1] as 'from' | 'until' } }
    }
  }
  return undefined
}

/** `inside`: the text is a switch's, where `\{`, `\}` and `\\` stand for the character after the backslash. */
const resolve = (text: string, run: Run, inside: boolean): string => {
  let out = ''
  let i = 0
  while (i < text.length) {
    const char = text[i]
    if (char === '\\' && inside && i + 1 < text.length && '{}\\'.includes(text[i + 1])) {
      out += text[i + 1]
      i += 2
    } else if (char === '\\' && i + 1 < text.length && '{}\\'.includes(text[i + 1])) {
      out += text.slice(i, i + 2)
      i += 2
    } else if (char === '{') {
      const found = switchAt(text, i)
      if (found) {
        note(run, found.at)
        if (found.kind === 'until' ? run.now < found.at : run.now >= found.at) { out += resolve(found.body, run, true) }
        i = found.end
      } else {
        const counted = COUNT_RE.exec(text.slice(i))
        if (counted) {
          out += countOf(counted, run)
          i += counted[0].length
        } else {
          out += char
          i += 1
        }
      }
    } else {
      out += char
      i += 1
    }
  }
  return out
}

/** The text with its time switches and counts written for `options.now`. */
export const resolveTimeSwitchText = (text: string, options: TimeSwitchOptions): TimeSwitched<string> => {
  if (!hasTimeSwitches(text)) { return { nextAt: null, value: text } }
  const run: Run = { nextAt: null, now: options.now, timeZone: options.timeZone }
  const value = resolve(text, run, false)
  return { nextAt: run.nextAt, value }
}

const isPlainObject = (value: unknown): value is Record<string, unknown> => (
  typeof value === 'object' && value !== null && !Array.isArray(value)
)

/** `showFrom` / `showUntil` of an entry: whether it is there now (and the instants that would change that). */
const shown = (entry: Record<string, unknown>, run: Run): boolean => {
  const from = typeof entry.showFrom === 'string' ? toInstant(entry.showFrom) : undefined
  const until = typeof entry.showUntil === 'string' ? toInstant(entry.showUntil) : undefined
  if (from) { note(run, from.getTime()) }
  if (until) { note(run, until.getTime()) }
  return (!from || run.now >= from.getTime()) && (!until || run.now < until.getTime())
}

const walk = (node: unknown, run: Run): unknown => {
  if (typeof node === 'string') { return hasTimeSwitches(node) ? resolve(node, run, false) : node }
  if (Array.isArray(node)) {
    let changed = false
    const next: unknown[] = []
    node.forEach((item) => {
      if (isPlainObject(item) && ('showFrom' in item || 'showUntil' in item) && !shown(item, run)) {
        changed = true
        return
      }
      const resolved = walk(item, run)
      if (resolved !== item) { changed = true }
      next.push(resolved)
    })
    return changed ? next : node
  }
  if (!isPlainObject(node)) { return node }
  let changed = false
  const next: Record<string, unknown> = {}
  Object.entries(node).forEach(([key, value]) => {
    const resolved = walk(value, run)
    if (resolved !== value) { changed = true }
    next[key] = resolved
  })
  return changed ? next : node
}

/**
 * A tree (a widget's data) with every time switch and count in its strings written for `options.now`, and
 * every array entry whose `showFrom` / `showUntil` leaves it out of that moment dropped. The same tree when
 * nothing changed.
 */
export const resolveTimeSwitches = <T>(tree: T, options: TimeSwitchOptions): TimeSwitched<T> => {
  const run: Run = { nextAt: null, now: options.now, timeZone: options.timeZone }
  const value = walk(tree, run) as T
  return { nextAt: run.nextAt, value }
}
