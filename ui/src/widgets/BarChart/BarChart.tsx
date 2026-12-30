import { Column } from '@ant-design/plots'

import ChartSlotLegend from '../../components/ChartSlotLegend'
import { WidgetEmpty } from '../../components/WidgetStates'
import { useAutoFitChart } from '../../hooks/useAutoFitChart'
import { useLocale, useTranslation } from '../../i18n'
import { axisWithInk, chartMargins, chartScale, everyNthLabel, LAST_LABEL_ROOM, labelStep, legendGrowth, seriesOf, withWholeYTicks, wrappingLegend, yValueTooltip } from '../../theme/chart-utils'
import { chartTooltipCss } from '../../theme/chartTooltip'
import { getColorCode, useDocumentThemeMode } from '../../theme/palette'
import type { WidgetProps } from '../../types/Widget'
import { chartWords, legendFormatter, seriesWord, xWord } from '../../utils/chartLabels'
import { hasTooltipValue } from '../../utils/chartSlots'
import { formatClock, formatDate, formatFull, formatFullDay, formatMoment } from '../../utils/dateFormat'
import { formatNumber } from '../../utils/numberSeparators'

import styles from './BarChart.module.css'
import type { BarChart as WidgetType } from './BarChart.type'
import { barSlotLayers } from './barSlots'

export type BarChartWidgetData = WidgetType['spec']['widgetData']

// G2 legend text defaults to near-black — invisible on the dark Petrol void. Force theme ink so it
// is legible in BOTH themes; getColorCode reads data-theme, so the colour follows the light/dark
// toggle (mirrors LineChart/PieChart). A function, not a constant, so it re-evaluates per render
// after a theme switch. The axes get the same ink from axisWithInk, shared with LineChart.
const inkLegend = (width: number, words?: ReturnType<typeof chartWords>) => ({ color: { itemLabelFill: getColorCode('text'), ...wrappingLegend(width), ...legendFormatter(words) } })

type TimeUnit = NonNullable<BarChartWidgetData['xTimeUnit']>

const toDate = (epochSeconds: number): Date => new Date(epochSeconds * 1000)

/**
 * The label under each bar on a time axis (`xTimeUnit`), keyed by its epoch, in the VIEWER's time zone as
 * all text is (utils/dateFormat; a server-side strftime is UTC: "Mon 14:00" on a chart beside text an hour
 * apart, audit TIME-2). A bar is a bucket, one per band, in the order the RESTAction sends them.
 * - `day`: each bar its day, "24 Nov" ("31 Dec 2025" in another year).
 * - `hour`: the clock, "14:00"; the first bar and the first bar of each new day name the day as well,
 *   "25 Nov" at midnight or "25 Nov, 01:00" otherwise, so a week reads as days and a day as hours.
 * Labels that would overlap are hidden by G2, the day-naming ones among them.
 */
export const barTimeLabels = (epochs: readonly unknown[], unit: TimeUnit): Map<number, string> => {
  const labels = new Map<number, string>()
  const ordered = [...new Set(epochs.filter((value): value is number => typeof value === 'number' && Number.isFinite(value)))].sort((one, other) => one - other)
  let previousDay: string | undefined
  ordered.forEach((epoch) => {
    const date = toDate(epoch)
    const day = formatDate(date)
    if (unit === 'day') {
      labels.set(epoch, day)
    } else if (day === previousDay) {
      labels.set(epoch, formatClock(date))
    } else {
      labels.set(epoch, formatClock(date) === '00:00' ? day : formatMoment(date))
    }
    previousDay = day
  })
  return labels
}

/**
 * A bar's own time, whole, as every time's hover is: "Tue 24 November 2026, 14:00:00 (UTC+1)", the zone named
 * so the chart and the text beside it can be told to agree; a daily bar is its day, "Tue 24 November 2026".
 */
export const barTimeTitle = (value: unknown, unit: TimeUnit): unknown => {
  if (typeof value !== 'number' || !Number.isFinite(value)) { return value }
  return unit === 'day' ? formatFullDay(toDate(value)) : formatFull(toDate(value))
}

/**
 * Faithful wrapper of the @ant-design/plots `Column` (AntV G2 — vertical bars):
 * data + field mappings. Replaces the previous fake (stacked antd `Progress`
 * with a `percentage`-only schema).
 */
const BarChart = ({ uid, widgetData }: WidgetProps<BarChartWidgetData>) => {
  const { t } = useTranslation()
  const locale = useLocale()
  // The chart's colours (legend and axis ink, the palette) are read from the theme when G2 draws, and
  // G2 does not draw again on a theme toggle: keyed on the mode, the chart is drawn anew in the new one
  // (in light, a legend drawn in dark kept white labels on the white card).
  const mode = useDocumentThemeMode()
  // Same autoFit gap as LineChart (issue #603): G2 re-fits on WINDOW resize only, so a Column that
  // re-rendered inside a hidden tab pane drew at its 640px default and kept it once shown again.
  // The container observer re-fits it whenever the container has a real size. The first paint is gated on the measured width,
  // as LineChart and PieChart do: the chart's code now arrives without the 300 ms pause React kept behind a placeholder, which
  // used to let the layout settle, and a chart drawn at a width the layout then changes put its tooltip outside the window.
  // `width` (0 until measured) also spaces the x labels.
  const { onReady, ref, width } = useAutoFitChart<HTMLDivElement>()

  if (!widgetData.data?.length) {
    return <WidgetEmpty description={t('app.widgets.chart.none')} />
  }

  // `xTimeUnit`: the x values are epoch seconds. They stay numbers in the data (a band scale keys its bars
  // by value, so a Date per row would split one bucket's stacked series into bars of their own); only the
  // labels and the tooltip read them as times. Without it, everything passes through as before.
  const { xField, xTimeUnit } = widgetData
  // `colorMap`, `scale` and `axis` as LineChart has them, through the same mapping (chartScale, axisWithInk):
  // series colours from the palette names, the CR's own scale and axis config winning over the defaults.
  const scale = withWholeYTicks(chartScale(widgetData.colorMap, widgetData.scale, seriesOf(widgetData.data, widgetData.colorField)), widgetData.data, widgetData.yField)
  const inkAxis = axisWithInk(widgetData.axis, widgetData.height, locale)
  const labels = xTimeUnit ? barTimeLabels(widgetData.data.map((row) => (row as Record<string, unknown>)[xField]), xTimeUnit) : undefined
  // A CR's own axis.x.labelFormatter still wins over the time labels, as on LineChart.
  // The CR's words for the series, the x categories and the slot marks (`legendLabels`, `xLabels`, `partialLabel`, `missingLabel`).
  const words = chartWords(widgetData)
  const axis = labels || words?.x
    ? { ...inkAxis, x: { labelFormatter: (value: unknown) => xWord(words, value) ?? labels?.get(Number(value)) ?? value, ...inkAxis.x } }
    : inkAxis
  // One label under every bar, kept a readable gap apart: every other one (or third) when they would stand closer.
  const xValues = [...new Set(widgetData.data.map((row) => (row as Record<string, unknown>)[xField]))]
  const xTexts = xValues.map((value) => String(xWord(words, value) ?? labels?.get(Number(value)) ?? value))
  const keep = everyNthLabel(xValues.length, labelStep(xTexts, width))
  const spacedAxis = keep && !('labelFilter' in (axis.x)) ? { ...axis, x: { ...axis.x, labelFilter: keep } } : axis
  const titleOf = (x: unknown): unknown => xWord(words, x) ?? (xTimeUnit ? barTimeTitle(x, xTimeUnit) : x)
  const timeTooltip = xTimeUnit || words?.legend || words?.x
    ? {
      ...(words?.legend ? { items: [(row: Record<string, unknown>) => ({ name: widgetData.colorField ? seriesWord(words, row[widgetData.colorField]) : widgetData.yField, value: formatNumber(row[widgetData.yField], locale) })] } : {}),
      title: (row: Record<string, unknown>) => titleOf(row[xField]),
    }
    : undefined
  // A measured 0 is a grey hairline, and with `slotField` the bar still filling and the slots with no data are
  // drawn as such (barSlots).
  const { slotField } = widgetData
  const slots = barSlotLayers(widgetData.data, {
    colorField: widgetData.colorField,
    locale,
    slotField,
    stack: widgetData.stack,
    titleOf,
    words,
    xField,
    xTimeUnit,
    yField: widgetData.yField,
  })
  // The y value of a mark reads in the viewer's language; the chart's own item functions (above, and the slots') write it themselves.
  const tooltip = slots.tooltip ?? { ...timeTooltip, items: timeTooltip?.items ?? [yValueTooltip(locale, widgetData.yField)] }

  // The plot is as tall as the author set it: a legend of several rows makes the box taller by the rows beyond the first.
  const legendNames = widgetData.legend === false || !widgetData.colorField ? [] : [...seriesOf(slots.data, widgetData.colorField), ...Object.keys(widgetData.colorMap ?? {})].map((name) => seriesWord(words, name))
  const height = widgetData.height === undefined ? undefined : widgetData.height + legendGrowth(legendNames, width)
  const chart = (
    <div className={styles.chart} ref={ref} style={{ minHeight: height }}>
      {width > 0 ? (
        <Column
          {...(slots.marks.length ? { annotations: slots.marks } : {})}
          autoFit
          axis={spacedAxis}
          {...chartMargins}
          {...(xTimeUnit ? { paddingRight: LAST_LABEL_ROOM } : {})}
          colorField={widgetData.colorField}
          data={slots.data}
          group={widgetData.group}
          height={height}
          interaction={{ tooltip: { ...chartTooltipCss(), ...(slotField ? { filter: hasTooltipValue } : {}) } }}
          key={`${uid}-${mode}`}
          legend={widgetData.legend === false ? false : inkLegend(width, words)}
          onReady={onReady}
          scale={scale}
          stack={widgetData.stack}
          style={slots.style}
          title={widgetData.title}
          {...(tooltip ? { tooltip } : {})}
          xField={widgetData.xField}
          yField={widgetData.yField}
        />
      ) : null}
    </div>
  )
  // The legend for the slot marks, under the chart, only when one is drawn.
  if (!slots.legend.partial && !slots.legend.missing) { return chart }
  return (
    <div className={styles.withSlotLegend}>
      {chart}
      <ChartSlotLegend keys={slots.legend} missing={words?.missing} partial={words?.partial} />
    </div>
  )
}

export default BarChart
