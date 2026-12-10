/**
 * A number cell's text under a column's `numberFormat`. Unset, the value is returned as it came (a port, a year, a replica
 * count stay as sent). `grouped` writes it with the viewer's thousands separators, in the portal's active locale, leaving
 * the decimals as they are. Rendering only: sorting reads the cell's number and an export carries it raw.
 */
export const groupedIf = (numberFormat: 'grouped' | undefined, value: number, locale: string): number | string => {
  if (numberFormat !== 'grouped') { return value }
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 20, useGrouping: true }).format(value)
}
