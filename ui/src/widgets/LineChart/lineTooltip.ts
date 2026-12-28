/**
 * LineChart `valueFormat` and `tooltipFields`: what a point's tooltip says besides its series and its y value.
 * Generic, not tied to any one chart: a CR author says which fields of the point's own row to add as rows, and how
 * the y value reads ("{value} ms"). Pure, so what G2 is handed is read in a test (G2 draws to a canvas).
 *
 * With several series (`colorField`) the tooltip lists one entry per series at that x. Each extra row is named after
 * its series ("Open a composition · Interval"), so the rows of two series are never mixed up.
 */
import { resolveMessage, type MessageParams } from '../../i18n'
import { type ChartWords, seriesWord } from '../../utils/chartLabels'
import type { ChartRow } from '../../utils/chartSlots'
import { formatNumber } from '../../utils/numberSeparators'

export interface TooltipField {
  field: string
  format?: string
  label?: string
  /** The field of the point's row that holds a catalog message KEY for this row's value; the value of `field` stays the fallback. */
  valueKeyField?: string
  /** With `valueKeyField`: the field of the point's row that holds the message's ICU values (an object, or the JSON text of one). */
  valueParamsField?: string
}

export interface TooltipOptions {
  colorField?: string
  fields?: readonly TooltipField[]
  /** The viewer's language: the numbers of the tooltip are written with its marks. */
  locale?: string
  valueFormat?: string
  /** The CR's words for the series (utils/chartLabels). */
  words?: ChartWords
}

type Item = { name: string; value: unknown } | null

/** A value as text: a string as it is, a number or boolean written out, anything else as JSON. */
const asText = (value: unknown, locale?: string): string => {
  if (typeof value === 'string') { return value }
  if (typeof value === 'number') { return String(locale ? formatNumber(value, locale) : value) }
  if (typeof value === 'boolean') { return String(value) }
  return JSON.stringify(value)
}

/** A template in which `{value}` stands for the value; no template, the value as it is. */
export const fromTemplate = (value: unknown, template?: string, locale?: string): unknown => {
  if (value === null || value === undefined) { return value }
  if (!template) { return locale ? formatNumber(value, locale) : value }
  return template.split('{value}').join(asText(value, locale))
}

/** A row's name: its label after its series ("Open · Interval"), or whichever of the two there is. */
const rowName = (series: string, label?: string): string => {
  if (!label) { return series }
  return series ? `${series} · ${label}` : label
}

const present = (value: unknown): boolean => value !== null && value !== undefined && value !== ''

/** The scalar entries of a message's values, from an object or from the JSON text of one; anything else is no values. */
const paramsOf = (raw: unknown): MessageParams | undefined => {
  let value = raw
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      return undefined
    }
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) { return undefined }
  const out: MessageParams = {}
  for (const [name, entry] of Object.entries(value as Record<string, unknown>)) {
    if (typeof entry === 'string' || typeof entry === 'number' || typeof entry === 'boolean' || entry === null) { out[name] = entry }
  }
  return out
}

/** The row's value as the point's own message, in the viewer's language; undefined where the point names no key (the plain value is then shown). */
const keyedValue = (one: TooltipField, row: ChartRow, plain: string): string | undefined => {
  const key = one.valueKeyField === undefined ? undefined : row[one.valueKeyField]
  if (typeof key !== 'string' || key.trim() === '') { return undefined }
  return resolveMessage(key.trim(), { literal: plain, params: paramsOf(one.valueParamsField === undefined ? undefined : row[one.valueParamsField]) })
}

/** The extra rows of a point, one item function per field: null (no row) where the row has no such value. */
export const extraItems = ({ colorField, fields = [], words }: TooltipOptions): ((row: ChartRow) => Item)[] => fields.map((one) => (row) => {
  const value = row[one.field]
  if (!present(value)) { return null }
  const series = colorField ? seriesWord(words, row[colorField]) : ''
  const plain = fromTemplate(value, one.format)
  // A point that names a message key says it in the catalog's words; no key, or a key the catalog lacks, is today's plain value.
  return { name: rowName(series, one.label), value: keyedValue(one, row, asText(plain)) ?? plain }
})

/** The tooltip's items for a chart without slots, when the CR asks for a format or for extra rows; else undefined. */
export const plainItems = (options: TooltipOptions & { yField: string }): ((row: ChartRow) => Item)[] | undefined => {
  if (!options.valueFormat && !options.fields?.length && !options.words?.legend) { return undefined }
  const { colorField, locale, valueFormat, words, yField } = options
  return [
    (row) => ({ name: colorField ? seriesWord(words, row[colorField]) : yField, value: fromTemplate(row[yField], valueFormat, locale) }),
    ...extraItems(options),
  ]
}
