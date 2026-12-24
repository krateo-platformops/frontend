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
