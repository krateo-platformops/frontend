// The group and decimal separators of a locale, as its own number format writes them (a million is used so a locale that only groups
// from five digits still shows its group mark). antd's Statistic writes figures with a comma and a point unless told otherwise, which
// reads "1,495" as one and a half in Italian: every place that draws an antd Statistic passes these.
export const separatorsOf = (locale: string): { decimalSeparator: string; groupSeparator: string } => {
  const parts = new Intl.NumberFormat(locale).formatToParts(1_000_000.5)
  return { decimalSeparator: parts.find((part) => part.type === 'decimal')?.value ?? '.', groupSeparator: parts.find((part) => part.type === 'group')?.value ?? ',' }
}
