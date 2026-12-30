import { Pie } from '@ant-design/plots'

import { WidgetEmpty } from '../../components/WidgetStates'
import { useMeasuredWidth } from '../../hooks/useMeasuredWidth'
import { useLocale, useTranslation } from '../../i18n'
import { chartMargins, getChartCatPalette, legendGrowth, seriesColours, wrappingLegend, yValueTooltip } from '../../theme/chart-utils'
import { chartTooltipCss } from '../../theme/chartTooltip'
import { getColorCode, useDocumentThemeMode } from '../../theme/palette'
import type { WidgetProps } from '../../types/Widget'
import { chartWords, legendFormatter, seriesWord } from '../../utils/chartLabels'
import { formatNumber } from '../../utils/numberSeparators'

import styles from './PieChart.module.css'
import type { PieChart as WidgetType } from './PieChart.type'

export type PieChartWidgetData = WidgetType['spec']['widgetData']

type LegendPosition = 'bottom' | 'right' | 'top' | 'left'

/** One legend entry's row in G2's classic theme, measured on a render: label, marker and row padding. */
const LEGEND_ROW = 24

const isBeside = (position: LegendPosition): boolean => position === 'left' || position === 'right'

/** The height `entries` rows need, with half a row above and below. */
const legendHeight = (entries: number): number => (entries + 1) * LEGEND_ROW

/**
 * Legend keyed by the `color` channel (driven by `colorField`). Default `bottom`
 * (centered under the donut); `legendPosition: 'right'` stacks it to the right of the
 * donut (the Petrol status-breakdown layout). `justifyContent: center` keeps it aligned
 * with the centered donut on whichever axis the legend runs.
 */
const legendFor = (position: LegendPosition, entries: number, width: number, words?: ReturnType<typeof chartWords>) => ({
  // itemLabelFill = theme ink: G2's default legend text is near-black → invisible on the
  // Petrol void. Resolved per render so it follows the light/dark toggle.
  color: {
    itemLabelFill: getColorCode('text'),
    layout: { justifyContent: 'center' },
    position,
    // ONE COLUMN beside the donut, however many entries. G2 starts a second one when the entries pass
    // the plot's height, unless the legend's own `length` gives it room; `maxCols: 1` is not that, it
    // hides the rest behind pager arrows.
    ...(isBeside(position) ? { length: legendHeight(entries) } : wrappingLegend(width)),
    // The category as the viewer's language words it (`legendLabels`); one with no entry is listed as the data names it.
    ...legendFormatter(words),
  },
})

/**
 * Faithful wrapper of the @ant-design/plots `Pie` (AntV G2): data + angle/color
 * field mappings. Colors come from G2's palette via `colorField`, not a Krateo enum.
 * `label` (per-slice value labels) and `annotations` (e.g. a donut center total)
 * are passed straight through to the library.
 */
const PieChart = ({ uid, widgetData }: WidgetProps<PieChartWidgetData>) => {
  const { t } = useTranslation()
  const locale = useLocale()
  // The chart's colours (the legend ink, the palette) are read from the theme when G2 draws, and
  // G2 does not draw again on a theme toggle: keyed on the mode, the chart is drawn anew in the new one
  // (in light, a legend drawn in dark kept white labels on the white card).
  const mode = useDocumentThemeMode()
  // Measure the container width and render the Pie at an explicit size (no autoFit
  // race that scattered the donut on first paint — see useMeasuredWidth).
  const { ref, width } = useMeasuredWidth<HTMLDivElement>()

  if (!widgetData.data?.length) {
    return <WidgetEmpty description={t('app.widgets.chart.none')} />
  }

  // The categories the data has, and the operator's: the legend lists both.
  const { colorMap } = widgetData
  const present = widgetData.data.map((row) => String((row as Record<string, unknown>)[widgetData.colorField]))
  const mapped = Object.keys(colorMap ?? {})
  // Optional semantic slice colors: map each colorField category to a palette color. Without an
  // operator colorMap, auto-assigned slices use the v2 categorical chart palette (mode-aware),
  // not G2's default palette.
  //
  // A category the colorMap does not name is IN the scale, after the named ones, with a palette colour
  // of its own. Left out of an explicit domain it was a slice drawn in the first named colour (read as
  // that category) and the legend, which G2 sizes from the domain but fills from the data, lost its
  // width: every label cut to a letter and a pager.
  const { domain, range } = colorMap ? seriesColours(colorMap, present) : { domain: [...new Set(present)], range: getChartCatPalette() }
  const scale = colorMap ? { color: { domain, range } } : { color: { range } }
  // A slice's colour as G2 will give it (the scale above), for the tooltip's marker.
  const categories = domain
  const rangeColours = range
  const colourOf = (category: unknown): string | undefined => {
    const at = categories.indexOf(String(category))
    return at < 0 ? undefined : rangeColours[at % rangeColours.length]
  }

  const words = chartWords(widgetData)
  const entries = new Set([...mapped, ...present]).size
  const position = widgetData.legendPosition ?? 'bottom'
  const beside = widgetData.legend !== false && isBeside(position)
  // As tall as the operator says, or as the one column beside the donut needs.
  // A legend above or below the donut adds the rows it has beyond the first to the box; the donut keeps the height the author set.
  const across = widgetData.legend !== false && !beside
  const height = Math.max(widgetData.height ?? 240, beside ? legendHeight(entries) : 0) + (across ? legendGrowth([...new Set([...mapped, ...present])].map((name) => seriesWord(words, name)), width) : 0)

  return (
    <div className={styles.pieChart} ref={ref} style={{ height }}>
      {width > 0 ? (
        <Pie
          angleField={widgetData.angleField}
          annotations={widgetData.annotations}
          autoFit={false}
          colorField={widgetData.colorField}
          data={widgetData.data}
          height={height}
          innerRadius={widgetData.innerRadius === null || widgetData.innerRadius === undefined ? undefined : widgetData.innerRadius / 100}
          interaction={{ tooltip: chartTooltipCss() }}
          {...chartMargins}
          key={`${uid}-${mode}`}
          label={widgetData.label}
          legend={widgetData.legend === false ? false : legendFor(position, entries, width, words)}
          scale={scale}
          title={widgetData.title}
          // The tooltip names the slice as the legend does; its colour is the slice's own.
          tooltip={{ items: words?.legend ? [(row: Record<string, unknown>) => ({ color: colourOf(row[widgetData.colorField]), name: seriesWord(words, row[widgetData.colorField]), value: formatNumber(row[widgetData.angleField], locale) })] : [yValueTooltip(locale, widgetData.angleField)] }}
          width={width}
        />
      ) : null}
    </div>
  )
}

export default PieChart
