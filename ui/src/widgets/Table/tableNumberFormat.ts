import { EMPTY_CELL } from './tableSorting'

/**
 * A number cell's text. A whole number under no `numberFormat` is returned as it came (a port, a year, a replica count stay as
 * sent); `grouped` writes it with the viewer's thousands separators, in the portal's active locale. A number WITH decimals is a
 * quantity, and its decimal mark is the viewer's whatever the column says (1.5 reads "1,5" in Italian); the digits are never rounded
 * or cut. Rendering only: sorting reads the cell's number and an export carries it raw.
 */
export const groupedIf = (numberFormat: 'grouped' | undefined, value: number, locale: string): number | string => {
  const grouped = numberFormat === 'grouped'
  if (!grouped && Number.isInteger(value)) { return value }
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 20, useGrouping: grouped }).format(value)
}

const DECIMAL_TEXT = /^(-?)(\d+)(?:\.(\d+))?$/

/**
 * A `decimal` cell's text (the digits arrive as a string so none is lost). Digits only, with a point: the point becomes the viewer's
 * decimal mark and, under `grouped`, the whole part takes the viewer's thousands mark; the digits themselves are never touched, so a
 * long decimal keeps every place. Anything else (a unit, a range, words) is shown as it came.
 */
export const decimalText = (numberFormat: 'grouped' | undefined, text: string, locale: string): string => {
  const match = DECIMAL_TEXT.exec(text)
  if (!match) { return text }
  const parts = new Intl.NumberFormat(locale).formatToParts(1_000_000.5)
  const mark = (type: string, fallback: string) => parts.find((part) => part.type === type)?.value ?? fallback
  const [, sign, whole, fraction] = match
  const shown = numberFormat === 'grouped' ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, mark('group', ',')) : whole
  return `${sign}${shown}${fraction === undefined ? '' : `${mark('decimal', '.')}${fraction}`}`
}

/**
 * A `number` or `integer` cell's text: its `numberValue`, else its `decimalValue`, which the CRD documents as the value "if type =
 * number or decimal" (`numberValue` is an integer there, so a fraction can only come as text), else the empty mark (#1538).
 */
export const numberCellText = ({ decimalValue, locale, numberFormat, numberValue }: {
  decimalValue?: string | undefined
  locale: string
  numberFormat: 'grouped' | undefined
  numberValue?: number | undefined
}): number | string => {
  if (numberValue !== undefined) { return groupedIf(numberFormat, numberValue, locale) }
  if (decimalValue) { return decimalText(numberFormat, decimalValue, locale) }
  return EMPTY_CELL
}
