// The group and decimal separators of a locale, as its own number format writes them (a million is used so a locale that only groups
// from five digits still shows its group mark). antd's Statistic writes figures with a comma and a point unless told otherwise, which
// reads "1,495" as one and a half in Italian: every place that draws an antd Statistic passes these.
export const separatorsOf = (locale: string): { decimalSeparator: string; groupSeparator: string } => {
  const parts = new Intl.NumberFormat(locale).formatToParts(1_000_000.5)
  return { decimalSeparator: parts.find((part) => part.type === 'decimal')?.value ?? '.', groupSeparator: parts.find((part) => part.type === 'group')?.value ?? ',' }
}

/**
 * A real whole number written with the thousands mark of the locale, from four digits on, as antd's Statistic writes it with
 * `separatorsOf` ("4.167" in Italian, where Intl alone leaves four digits ungrouped). Anything that is not a whole number
 * (text, a decimal, NaN) is returned as it came: only counts go through here, never ids, ports, versions or years.
 */
export const formatCount = <Value extends number | string | undefined>(value: Value, locale: string): Value | string => {
  if (typeof value !== 'number' || !Number.isInteger(value)) { return value }
  const { groupSeparator } = separatorsOf(locale)
  const digits = String(Math.abs(value)).replace(/\B(?=(\d{3})+(?!\d))/g, groupSeparator)
  return value < 0 ? `-${digits}` : digits
}

/**
 * A number as the viewer's language writes it: the thousands mark of `formatCount`, and the decimal mark of the language
 * for a figure with decimals (1.69 reads "1,69" in Italian). The one function a chart's tooltip values, axis ticks and
 * labels go through, so no widget writes a figure its own way. At most six places are kept (the float noise of an axis
 * tick, 0.1 + 0.2, is not a figure); anything that is not a finite number is returned as it came. Rendering only: an
 * export carries the number raw.
 */
export const formatNumber = <Value>(value: Value, locale: string): Value | string => {
  if (typeof value !== 'number' || !Number.isFinite(value)) { return value }
  if (Number.isInteger(value)) { return formatCount(value, locale) }
  const { decimalSeparator, groupSeparator } = separatorsOf(locale)
  const parts = new Intl.NumberFormat('en', { maximumFractionDigits: 6, useGrouping: false }).format(Math.abs(value)).split('.')
  const whole = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, groupSeparator)
  const text = parts[1] ? `${whole}${decimalSeparator}${parts[1]}` : whole
  return value < 0 && Number(parts.join('.')) !== 0 ? `-${text}` : text
}

/**
 * A string that is a real number as written ("640000", "1.5", "-3": no unit, no sign but a minus, no leading zeros) in the viewer's number format;
 * any other text (a label, "3 of 4", "75%", an id such as "007") is returned as it came. For a value a template builds as text from a number,
 * where the number itself is no longer there to format.
 */
export const formatWrittenNumber = (text: string, locale: string): string => (
  /^-?\d+(\.\d+)?$/.test(text) && String(Number(text)) === text ? String(formatNumber(Number(text), locale)) : text
)
