/**
 * A widget's `publicSource` (schemas/publicSource.schema.json), applied to its data.
 *
 * Pure: it takes the JSON the page read (or `undefined` when the read failed or has not finished) and the widget's
 * `widgetData`, and answers what the widget says and whether it shows. Nothing is ever guessed: a field the source
 * lacks is absent, and a text that needs it is not shown.
 */
import { cloneDeep, set, unset } from 'lodash'

type Source = Record<string, unknown> | undefined

const isPlainObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** The value at a dotted path, or `undefined`. */
export const readField = (source: Source, path: string): unknown => {
  let at: unknown = source
  for (const part of path.split('.')) {
    if (!isPlainObject(at)) { return undefined }
    at = at[part]
  }
  return at
}

const UNITS: Record<string, number> = { days: 86_400, hours: 3_600, minutes: 60 }
const TOKEN = /^\{source:([\w.-]+)(?:\|(days|hours|minutes|duration))?\}$/

/** The units a `|duration` is written in, largest first: the first that divides the seconds exactly. */
const DURATION_UNITS = [{ seconds: 3_600, unit: 'hour' }, { seconds: 60, unit: 'minute' }, { seconds: 1, unit: 'second' }] as const

/**
 * A length of time as the viewer's language writes it ("15 minutes", "90 minutes", "24 hours"): the largest of hour, minute and second that
 * holds it EXACTLY, so no figure is rounded into a different lifetime. `undefined` for anything that is not a positive whole number of seconds.
 */
const durationText = (seconds: unknown, locale: string): string | undefined => {
  if (typeof seconds !== 'number' || !Number.isInteger(seconds) || seconds <= 0) { return undefined }
  const { seconds: size, unit } = DURATION_UNITS.find((candidate) => seconds % candidate.seconds === 0) ?? DURATION_UNITS[2]

  return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(seconds / size)
}

/**
 * The ICU argument a `{source:…}` value stands for, or `undefined` when the source does not have it. A unit (`|hours`, `|minutes`, `|days`) gives
 * the number of those units only when the seconds are exactly that many and more than none: 15 minutes is not "0 hours". `|duration` gives the
 * finished text above, for a message that takes a length of time as one argument.
 */
const argumentOf = (token: string, source: Source, locale: string): number | string | undefined => {
  const [, field, unit] = TOKEN.exec(token) ?? []
  const value = readField(source, field)
  if (unit === 'duration') { return durationText(value, locale) }
  if (unit) {
    return typeof value === 'number' && Number.isFinite(value) && value > 0 && value % UNITS[unit] === 0 ? value / UNITS[unit] : undefined
  }
  return typeof value === 'string' || typeof value === 'number' ? value : undefined
}

const referencesSource = (params: Record<string, unknown>): boolean => Object.values(params).some((value) => typeof value === 'string' && TOKEN.test(value))

const fill = (node: unknown, source: Source, locale: string): unknown => {
  if (Array.isArray(node)) { return node.map((item) => fill(item, source, locale)) }
  if (!isPlainObject(node)) { return node }

  // `fooParams` that names the source: filled, or, when the source lacks one of its fields, the text it belongs to goes.
  const dropped = new Set<string>()
  const next: Record<string, unknown> = {}
  for (const [name, value] of Object.entries(node)) {
    if (name.endsWith('Params') && isPlainObject(value) && referencesSource(value)) {
      const filled: Record<string, unknown> = {}
      for (const [param, entry] of Object.entries(value)) {
        filled[param] = typeof entry === 'string' && TOKEN.test(entry) ? argumentOf(entry, source, locale) : entry
      }
      if (Object.values(filled).some((entry) => entry === undefined)) {
        const stem = name.slice(0, -'Params'.length)
        dropped.add(stem)
        dropped.add(`${stem}Key`)
        dropped.add(name)
      } else {
        next[name] = filled
      }
      continue
    }
    next[name] = fill(value, source, locale)
  }
  return Object.fromEntries(Object.entries(next).filter(([name]) => !dropped.has(name)))
}

/** The `publicSource.fill` entries a widget's data names: where in its data a number from the source goes. */
const fillsOf = (widgetData: unknown): { forPath: string; source: string }[] => {
  const declared = isPlainObject(widgetData) && isPlainObject(widgetData.publicSource) ? widgetData.publicSource.fill : undefined
  return Array.isArray(declared)
    ? declared.filter((entry): entry is { forPath: string; source: string } => isPlainObject(entry) && typeof entry.forPath === 'string' && typeof entry.source === 'string')
    : []
}

/**
 * `widgetData` with every `*Params` value `{source:<field>[|unit]}` filled from the source (`locale`: the language a `|duration` is written in), and every `publicSource.fill`
 * entry written: `forPath` (a dotted path into the widget's data) is set to the source's number, or, when the source
 * lacks it (or it is not a number), left unset so the feature it feeds stays off. The same object when it has neither.
 */
export const applyPublicSource = <T>(widgetData: T, source: Source, locale = 'en'): T => {
  const fills = fillsOf(widgetData)
  if (!JSON.stringify(widgetData ?? null).includes('{source:') && fills.length === 0) { return widgetData }
  const filled = cloneDeep(fill(widgetData, source, locale)) as T
  for (const { forPath, source: field } of fills) {
    const read = readField(source, field)
    if (typeof read === 'number' && Number.isFinite(read)) {
      set(filled as object, forPath, read)
    } else {
      unset(filled, forPath)
    }
  }
  return filled
}

/** Whether `visibleWhenSource` hides the widget: it does unless the source has the field with exactly that value. */
export const hiddenBySource = (widgetData: unknown, source: Source): boolean => {
  const when = isPlainObject(widgetData) ? widgetData.visibleWhenSource : undefined
  if (!isPlainObject(when) || typeof when.field !== 'string') { return false }
  return source === undefined || readField(source, when.field) !== when.equals
}

/** Whether the widget's data says `hidden: true`: the widget decided, from the data it reads, that it is not drawn (declared by Card). */
export const isHiddenByData = (widgetData: unknown): boolean => isPlainObject(widgetData) && widgetData.hidden === true

/** The `publicSource.path` a widget's data names, if any. */
export const sourcePathOf = (widgetData: unknown): string | undefined => {
  const source = isPlainObject(widgetData) ? widgetData.publicSource : undefined
  return isPlainObject(source) && typeof source.path === 'string' ? source.path : undefined
}
