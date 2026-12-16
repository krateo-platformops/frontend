import LineChart, { type LineChartWidgetData } from '../src/widgets/LineChart/LineChart'

/**
 * `?fixture=chart-labels&case=<case>&width=<px>&lang=en|it`: the Line chart where its labels used to give out.
 * - `whole`: a count of pages, 0 or 1 per day ("Published vs merged"), whose axis read 0.2, 0.4, 0.6.
 * - `so-far`: the slot still filling is the highest point of the data, so its "so far" label was cut above the plot.
 * - `week`: only the last slot has a value, and it is still filling: a point, not a band of "No data" alone.
 * - `gap`: a one-slot gap in a long series, a band too narrow for "No data".
 * - `card`: "Opened vs solved", 24 hourly points in a 280px card: upright labels, a squashed plot, a cut axis title.
 */
const DAY = 86400
const HOUR = 3600
const START = Date.UTC(2026, 11, 1, 0, 0) / 1000

const words = {
  en: { missing: 'No data', opened: 'Opened', partial: 'so far', requests: 'requests', solved: 'Solved' },
  it: { missing: 'Nessun dato', opened: 'Aperte', partial: 'finora', requests: 'richieste', solved: 'Risolte' },
}
type Lang = keyof typeof words

const days = (values: number[], slot?: Record<number, string>) => values.map((value, index) => ({ t: START + index * DAY, value, ...(slot?.[index] ? { slot: slot[index] } : {}) }))

const whole = (): LineChartWidgetData => ({
  colorField: 'k',
  data: [
    ...[0, 1, 0, 1, 1, 0, 1].map((value, index) => ({ k: 'Published', t: START + index * DAY, value })),
    ...[0, 0, 1, 0, 1, 0, 0].map((value, index) => ({ k: 'Merged', t: START + index * DAY, value })),
  ],
  height: 220,
  xField: 't',
  xTimeUnit: 'day',
  yField: 'value',
} as unknown as LineChartWidgetData)

const slotted = (lang: Lang, values: number[], slot: Record<number, string>): LineChartWidgetData => ({
  data: days(values, slot),
  height: 220,
  missingLabel: words[lang].missing,
  partialLabel: words[lang].partial,
  slotField: 'slot',
  xField: 't',
  xTimeUnit: 'day',
  yField: 'value',
} as unknown as LineChartWidgetData)

const card = (lang: Lang): LineChartWidgetData => {
  const hours = Array.from({ length: 24 }, (_, index) => START + index * HOUR)
  return {
    axis: { y: { title: words[lang].requests } },
    colorField: 'k',
    data: [
      ...hours.map((t, index) => ({ k: words[lang].opened, t, value: index % 5 === 0 ? 1 : 0 })),
      ...hours.map((t, index) => ({ k: words[lang].solved, t, value: index % 7 === 0 ? 1 : 0 })),
    ],
    height: 240,
    xField: 't',
    xTimeUnit: 'hour',
    yField: 'value',
  } as unknown as LineChartWidgetData
}

export const chartLabels = (kind: string, width: number, lang: Lang) => {
  const data = {
    card: card(lang),
    gap: slotted(lang, Array.from({ length: 40 }, (_, index) => 5 + ((index * 7) % 5)), { 20: 'missing', 39: 'partial' }),
    'so-far': slotted(lang, [3, 4, 5, 4, 6, 7, 9], { 6: 'partial' }),
    // Seven weekly slots of which only the last is a value, and it is still filling (the incidents page's "Time to resolve").
    week: slotted(lang, [0, 0, 0, 0, 0, 0, 69], { 0: 'missing', 1: 'missing', 2: 'missing', 3: 'missing', 4: 'missing', 5: 'missing', 6: 'partial' }),
    whole: whole(),
  }[kind] as LineChartWidgetData
  return (
    <div data-testid='chart' style={{ width }}>
      <LineChart resourcesRefs={{ items: [] }} uid={`visual-chart-labels-${kind}`} widget={{} as never} widgetData={data} />
    </div>
  )
}
