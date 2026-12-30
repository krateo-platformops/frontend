/**
 * LineChart's `slotField` (approved charts mockup, 2026-11-25; audit CHART-1). What the widget hands G2 for a chart
 * whose rows say which slots are still filling (`partial`) or have no data (`missing`), see utils/chartSlots:
 * - a slot with no data has no value, so the line BREAKS there (G2 breaks a line at a null), over a hatched band
 *   labelled "No data" that spans the gap, with "No data · 25 Nov, 09:50 to 10:20" on hover;
 * - the slot still filling ENDS the line with a dashed segment from the last whole slot and a hollow point,
 *   labelled "so far", and its hover value ends "so far".
 * Rows without a slot state are drawn exactly as without `slotField`.
 */
import { getColorCode } from '../../theme/palette'
import { type ChartWords, seriesWord } from '../../utils/chartLabels'
import {
  type ChartRow,
  hatchPattern,
  missingRuns,
  noDataDefault,
  noDataText,
  soFarText,
  slotLegendKeys,
  slotOf,
  slotsInOrder,
  slotStep,
  slotValue,
  xKey,
} from '../../utils/chartSlots'
import { toInstant } from '../../utils/dateFormat'

import { extraItems, fromTemplate, type TooltipOptions } from './lineTooltip'

/** The field a band's far edge is carried in, beside `xField` (its near edge). Never a field a CR sends. */
const BAND_END = '\u0000slotBandEnd'
/** The field that keeps each dashed end its own path (G2 `series`), so two series' ends are never joined. */
const SEGMENT = '\u0000slotSegment'

export interface LineSlotOptions {
  colorField?: string
  /** `valueFormat` and `tooltipFields` (lineTooltip): the y value's reading and the extra rows of a point. */
  tooltip?: Pick<TooltipOptions, 'fields' | 'locale' | 'valueFormat'>
  slotField: string
  /** The CR's words for the series and the "so far" / "No data" marks (utils/chartLabels). */
  words?: ChartWords
  /** The tooltip title of a whole slot: its full date on a time axis, else the x value as G2 writes it. */
  titleOf: (x: unknown) => unknown
  xField: string
  xTimeUnit?: 'day' | 'hour'
  yField: string
}

/** A G2 mark, as an entry of the Line's `annotations` (drawn with the chart's own scales). */
type Mark = Record<string, unknown>

/**
 * The y range of every value the chart shows, the slot still filling's included. The line's own data carries no value
 * for that slot (the solid line stops before it), and the dashed end and the hollow point are marks of their own, which
 * G2 does not read the scale from: a chart whose only value is the slot still filling had a scale of nothing, and its
 * point fell off the plot. One value alone is drawn from zero, as a lone bar would be.
 * The top has room above the highest value, so its point or line is never half on the plot's edge.
 */
/** The share of the value range left empty above the highest value. */
const HEADROOM = 0.12

export const valueDomain = (rows: readonly ChartRow[], slotField: string, yField: string): [number, number] | undefined => {
  const values = rows
    .filter((row) => slotOf(row, slotField) !== 'missing')
    .map((row) => row[yField])
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
  if (values.length === 0) { return undefined }
  const low = Math.min(...values)
  const high = Math.max(...values)
  const floor = low === high ? Math.min(0, low) : low
  const ceiling = low === high ? Math.max(0, high) || 1 : high
  return [floor, ceiling + (ceiling - floor) * HEADROOM]
}

/**
 * The y scale with the slots' range (`valueDomain`) at every bound the CR leaves open: a bound it names (`domainMin`, `domainMax`)
 * stays its own, and `domain` or both bounds leave the scale as written. An open end never crosses the named one.
 */
export const withSlotDomain = <Scale extends { y?: Record<string, unknown> }>(scale: Scale, [low, high]: [number, number]): Scale => {
  const { domainMax, domainMin, ...y } = scale.y ?? {}
  if (y.domain || (domainMin !== undefined && domainMax !== undefined)) { return scale }
  let domain: [number, number] = [low, high]
  if (typeof domainMin === 'number') { domain = [domainMin, high > domainMin ? high : domainMin + 1] }
  if (typeof domainMax === 'number') { domain = [low < domainMax ? low : domainMax - 1, domainMax] }

  return { ...scale, y: { nice: true, ...y, domain } }
}

export const lineSlotLayers = (rows: readonly ChartRow[], options: LineSlotOptions) => {
  const { colorField, slotField, titleOf, tooltip: tooltipOptions, words, xField, xTimeUnit, yField } = options
  const soFar = words?.partial ?? soFarText()
  const noData = words?.missing ?? noDataDefault()
  const seriesOf = (row: ChartRow): string => (colorField ? String(row[colorField]) : '')
  const rowKey = (row: ChartRow): string => `${seriesOf(row)}\u0000${String(xKey(row[xField]))}`

  const slots = slotsInOrder(rows, xField)
  const order = new Map(slots.map((slot, index) => [xKey(slot), index]))
  const runs = missingRuns(rows, xField, slotField)
  const step = slotStep(slots)
  const toMoment = (slot: unknown) => toInstant(slot)
  const runTitle = new Map<unknown, string>()
  runs.forEach((run) => {
    const text = noDataText(run, { missing: noData, step, toMoment, unit: xTimeUnit })
    run.members.forEach((slot) => runTitle.set(xKey(slot), text))
  })

  // The line itself: no value where there is none, and none at the slot still filling, so the solid line stops at
  // the last whole slot. The value so far is kept for the hover and drawn by the dashed end.
  const valueSoFar = new Map<string, unknown>()
  const data = rows.map((row) => {
    const state = slotOf(row, slotField)
    if (!state) { return row }
    if (state === 'partial') { valueSoFar.set(rowKey(row), row[yField]) }
    return { ...row, [yField]: null }
  })

  // Each series' dashed end: from its last whole slot before the one still filling, when that slot has a value.
  const ends: ChartRow[] = []
  const partials: ChartRow[] = []
  const bySeries = new Map<string, ChartRow[]>()
  rows.forEach((row) => { bySeries.set(seriesOf(row), [...(bySeries.get(seriesOf(row)) ?? []), row]) })
  bySeries.forEach((seriesRows, series) => {
    const inOrder = [...seriesRows].sort((one, other) => (order.get(xKey(one[xField])) ?? 0) - (order.get(xKey(other[xField])) ?? 0))
    inOrder.forEach((row, index) => {
      if (slotOf(row, slotField) !== 'partial' || row[yField] === null || row[yField] === undefined) { return }
      partials.push(row)
      const before = inOrder[index - 1]
      if (before && !slotOf(before, slotField) && before[yField] !== null && before[yField] !== undefined) {
        const segment = `${series}\u0000${index}`
        ends.push({ ...before, [SEGMENT]: segment }, { ...row, [SEGMENT]: segment })
      }
    })
  })

  const colorEncode = colorField ? { color: colorField } : {}
  const marks: Mark[] = []
  runs.forEach((run) => {
    marks.push({
      animate: false,
      data: [{ [BAND_END]: run.next ?? run.last, [xField]: run.previous ?? run.first }],
      encode: { x: xField, x1: BAND_END },
      // No word in the plot: the legend names the hatching ("No data"), the tooltip gives the run's dates.
      style: { fill: hatchPattern(), fillOpacity: 1, lineWidth: 1, stroke: getColorCode('border') },
      type: 'rangeX',
      zIndex: -1,
    })
  })
  if (ends.length) {
    marks.push({
      animate: false,
      data: ends,
      encode: { ...colorEncode, series: (row: ChartRow) => row[SEGMENT], x: xField, y: yField },
      style: { lineDash: [4, 3] },
      type: 'line',
    })
  }
  if (partials.length) {
    marks.push({
      animate: false,
      data: partials,
      encode: { ...colorEncode, shape: 'hollow', x: xField, y: yField },
      style: { fill: getColorCode('panelbg'), lineWidth: 2 },
      type: 'point',
    })
    // No "so far" label in the plot: the hollow point is the slot still filling, and the legend under the chart says
    // what it is (it is drawn whenever a slot is partial), so a word on the line would only sit on it.
  }

  // On hover: a slot with no data is its run, "No data · …", with no series value under it (the tooltip filter
  // drops a null item); the slot still filling gives its value so far.
  // The extra rows (`tooltipFields`) follow the series' own row, and a slot with no data has none: its tooltip is the
  // band's. The y value reads through `valueFormat` before "so far" is added to it.
  const extras = extraItems({ colorField, fields: tooltipOptions?.fields, words }).map((item) => (row: ChartRow) => (slotOf(row, slotField) === 'missing' ? null : item(row)))
  const tooltip = {
    items: [(row: ChartRow) => {
      const state = slotOf(row, slotField)
      if (state === 'missing') { return null }
      const value = state === 'partial' ? valueSoFar.get(rowKey(row)) : row[yField]
      return { name: colorField ? seriesWord(words, row[colorField]) : yField, value: slotValue(fromTemplate(value, tooltipOptions?.valueFormat, tooltipOptions?.locale), state, soFar) }
    }, ...extras],
    title: (row: ChartRow) => runTitle.get(xKey(row[xField])) ?? titleOf(row[xField]),
  }

  return { data, legend: slotLegendKeys(rows, xField, slotField), marks, tooltip, yDomain: valueDomain(rows, slotField, yField) }
}
