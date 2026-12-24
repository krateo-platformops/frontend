/**
 * LineChart `valueFormat` and `tooltipFields`: what a point's tooltip says besides its series and its y value.
 * Generic, not tied to any one chart: a CR author says which fields of the point's own row to add as rows, and how
 * the y value reads ("{value} ms"). Pure, so what G2 is handed is read in a test (G2 draws to a canvas).
 *
 * With several series (`colorField`) the tooltip lists one entry per series at that x. Each extra row is named after
 * its series ("Open a composition · Interval"), so the rows of two series are never mixed up.
 */
import { type ChartWords, seriesWord } from '../../utils/chartLabels'
import type { ChartRow } from '../../utils/chartSlots'
import { formatNumber } from '../../utils/numberSeparators'

export interface TooltipField {
  field: string
  format?: string
  label?: string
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

/** The extra rows of a point, one item function per field: null (no row) where the row has no such value. */
export const extraItems = ({ colorField, fields = [], words }: TooltipOptions): ((row: ChartRow) => Item)[] => fields.map((one) => (row) => {
  const value = row[one.field]
  if (!present(value)) { return null }
  const series = colorField ? seriesWord(words, row[colorField]) : ''
  return { name: rowName(series, one.label), value: fromTemplate(value, one.format) }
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
