/**
 * The words a chart's CR gives its categories, in the viewer's language (the `*Key` rule resolves each `label` before
 * the widget sees it): `legendLabels` for the series (the `colorField` values: legend and tooltip), `xLabels` for the
 * x categories (axis ticks and tooltip title), and `partialLabel` / `missingLabel` for the "so far" and "No data"
 * marks. A value with no entry reads as the data names it; nothing here changes a chart that sends none.
 */
export interface LabelEntry { label: string; value: string }

export interface ChartWordsData {
  legendLabels?: readonly LabelEntry[]
  missingLabel?: string
  partialLabel?: string
  xLabels?: readonly LabelEntry[]
}

export interface ChartWords {
  legend?: ReadonlyMap<string, string>
  missing?: string
  partial?: string
  x?: ReadonlyMap<string, string>
}

const mapOf = (entries: readonly LabelEntry[] | undefined): ReadonlyMap<string, string> | undefined => (
  entries?.length ? new Map(entries.map(({ label, value }) => [value, label])) : undefined
)

/** The chart's words, or `undefined` when it names none (so callers can leave every default alone). */
export const chartWords = (data: ChartWordsData): ChartWords | undefined => {
  const words: ChartWords = { legend: mapOf(data.legendLabels), missing: data.missingLabel, partial: data.partialLabel, x: mapOf(data.xLabels) }
  return words.legend || words.x || words.partial || words.missing ? words : undefined
}

/** A series as the viewer reads it. */
export const seriesWord = (words: ChartWords | undefined, value: unknown): string => words?.legend?.get(String(value)) ?? String(value)

/** An x category as the viewer reads it, or `undefined` to leave it to the chart's own formatting. */
export const xWord = (words: ChartWords | undefined, value: unknown): string | undefined => words?.x?.get(String(value))

/** G2's legend `labelFormatter` for the series, only when there are words for them. */
export const legendFormatter = (words: ChartWords | undefined): { labelFormatter?: (category: unknown) => string } => (
  words?.legend ? { labelFormatter: (category: unknown) => seriesWord(words, category) } : {}
)
