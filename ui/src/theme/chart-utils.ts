/**
 * Categorical chart palette (Brand v2, issue #49 §1.5 / §6.1, CVD-audited; series 01 is the Agentiko
 * `blue` and 04 the Krateo blue since frontend#805, see tokens.ts). DO NOT reorder.
 * Reads the canonical `--krateo-chart-cat-NN` CSS custom properties (emitted mode-aware by
 * cssVariables), so a tenant Theme override or a theme toggle is honoured with no code change.
 * The inlined arrays are the fallback when getComputedStyle can't resolve the var (SSR / a var
 * not yet emitted). Chart series are non-text FILLS (WCAG 3:1), so they stay vibrant in light
 * mode even though the status TEXT tokens use the darker AA `-text` variants.
 *
 * Used for AUTO-assigned chart series (no operator colour). Operator-specified colours still go
 * through getColorCode(name) — intentional control, not overridden.
 */
import { formatNumber } from '../utils/numberSeparators'

import { activeThemeMode, getColorCode } from './palette'
import { KRATEO_CHART_DARK, KRATEO_CHART_LIGHT } from './tokens'

/** The ten `chart-cat-NN` values of a token table, in series order. Derived, not restated: the
 * fallback used to be a hand-copied list, and a second copy of a palette drifts from the first. */
const categorical = (table: Record<string, string>): readonly string[] =>
  Object.keys(table).filter((key) => key.startsWith('chart-cat-')).sort()
    .map((key) => table[key])

const CHART_CAT_DARK = categorical(KRATEO_CHART_DARK)
const CHART_CAT_LIGHT = categorical(KRATEO_CHART_LIGHT)

/** Read one `--krateo-chart-cat-NN` CSS var (1-based, zero-padded); '' if unavailable. */
const readChartCatVar = (index: number): string => {
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') { return '' }
  const nn = String(index + 1).padStart(2, '0')
  return getComputedStyle(document.documentElement).getPropertyValue(`--krateo-chart-cat-${nn}`).trim()
}

/** The full 10-colour categorical palette for the active theme (G2 `scale.color.range`). */
export const getChartCatPalette = (): string[] => {
  const fallback: readonly string[] = activeThemeMode() === 'dark' ? CHART_CAT_DARK : CHART_CAT_LIGHT
  return fallback.map((hex, i) => readChartCatVar(i) || hex)
}

/** One categorical colour by series index (wraps at 10). */
export const getChartCatColor = (index: number): string => {
  const palette = getChartCatPalette()
  return palette[((index % palette.length) + palette.length) % palette.length]
}

/**
 * The colours of a chart's series when the CR names some of them (`colorMap`). The ORDER is the data's: the series in the order they first
 * appear, then any named series the data does not carry (a donut lists the operator's categories with or without a slice). `colorMap`
 * decides a colour, never a position. A named series has its colour; every other series has a palette colour that no named series
 * has (the palette's free colours in order, cycling only when they run out). Left out of the domain, a series the map does not name was
 * drawn in the first named colour and read as that series. One function for PieChart, BarChart and LineChart.
 */
export const seriesColours = (colorMap: Record<string, string>, present: readonly string[]): { domain: string[]; range: string[] } => {
  const mapped = Object.keys(colorMap)
  const named = mapped.map((key) => getColorCode(colorMap[key]))
  const palette = getChartCatPalette()
  const spare = palette.filter((colour) => !named.includes(colour))
  const free = spare.length ? spare : palette
  const domain = [...new Set([...present, ...mapped])]
  let nextFree = 0
  const range = domain.map((name) => {
    if (mapped.includes(name)) { return getColorCode(colorMap[name]) }
    const colour = free[nextFree % free.length]
    nextFree += 1
    return colour
  })
  return { domain, range }
}

/**
 * The margin around a chart's plot (px), set on each chart and the one number its legend's room is worked from. A legend above or below
 * is placed in the area from the left margin and as wide as the plot (G2: the width less both margins), so its room is `width - 2 * margin`:
 * the same constant on both sides, so the two cannot drift apart. G2's own default is 16; it is written here so that stays true.
 */
export const CHART_MARGIN = 16
export const chartMargins = { marginLeft: CHART_MARGIN, marginRight: CHART_MARGIN }

/**
 * A legend under or over the plot is held to the room the plot has and may grow to as many rows as its entries need, never a pager:
 * G2 laid the entries out for the whole chart width and drew them from the left margin, so the last one ran past the right edge
 * ("queue" lost its last letter), and past three rows it hides the rest behind arrows. `length` is the room it wraps in, `maxRows` lifts
 * the three. One place for BarChart, LineChart and PieChart (a legend beside the donut keeps its own column).
 */
const LEGEND_INSET = chartMargins.marginLeft + chartMargins.marginRight
export const wrappingLegend = (width: number): { length?: number; maxRows: number } => ({ ...(width > LEGEND_INSET ? { length: width - LEGEND_INSET } : {}), maxRows: 99 })

/**
 * What a legend under or over the plot takes of a chart's height. G2 makes room for the legend out of the chart's own height, so a legend of
 * several rows squeezed the plot: 9 long names took the height of the plot of a card the author made 240 px tall down to a strip. The author
 * sets the height of the PLOT, so the box grows by the rows the legend has beyond the first (one row is part of the design, as it always was).
 * The rows are worked out before the first drawing, from the names, their width in the legend's type and the room the legend wraps in
 * (`wrappingLegend`), so the box is the size it will stay and nothing moves once the chart is on the page.
 */
const LEGEND_FONT = '12px sans-serif'
/** The width of one character when no canvas can measure (px). */
const LEGEND_CHAR = 6.4
/** One legend entry besides its text: the marker and the space around it (px), as G2 lays it out (measured on a render). */
const LEGEND_ENTRY_CHROME = 17
/** The room between two entries on a row (px), and the height one more row takes (px). */
const LEGEND_ENTRY_GAP = 12
export const LEGEND_ROW = 24

let measurer: CanvasRenderingContext2D | null | undefined
const textWidth = (text: string): number => {
  if (measurer === undefined) {
    measurer = typeof document === 'undefined' ? null : (document.createElement('canvas').getContext?.('2d') ?? null)
  }
  if (!measurer) { return text.length * LEGEND_CHAR }
  measurer.font = LEGEND_FONT
  return measurer.measureText(text).width
}

/** The rows a legend of `names` takes in a chart `width` px wide: entries fill a row from the left and the next one starts a new row when it does not fit. */
export const legendRows = (names: readonly string[], width: number, widthOf: (text: string) => number = textWidth): number => {
  const room = width - LEGEND_INSET
  if (names.length === 0) { return 0 }
  if (room <= 0) { return 1 }
  let rows = 1
  let used = 0
  for (const name of names) {
    const size = widthOf(name) + LEGEND_ENTRY_CHROME
    if (used === 0) {
      used = size
    } else if (used + LEGEND_ENTRY_GAP + size <= room) {
      used += LEGEND_ENTRY_GAP + size
    } else {
      rows += 1
      used = size
    }
  }
  return rows
}

/** The px a chart's box grows by for its legend: a row each beyond the first, none for one row or no legend. `names` are the entries as the viewer reads them. */
export const legendGrowth = (names: readonly string[], width: number, widthOf?: (text: string) => number): number => Math.max(0, legendRows([...new Set(names)], width, widthOf) - 1) * LEGEND_ROW

/** The series names a chart's rows carry in their `colorField`, in row order (none without one). */
export const seriesOf = (rows: readonly Record<string, unknown>[], colorField: string | undefined): string[] => (colorField ? rows.map((row) => String(row[colorField])) : [])

/**
 * A chart's G2 `scale` from its CR (LineChart and BarChart, one mapping for both). SERIES colours: each
 * `colorMap` category maps to a Krateo palette colour (read for the active mode), merged into the CR's own
 * `scale`, as PieChart's colorMap does, and the series it does not name take the palette's free colours (`seriesColours`).
 * Without a colorMap, auto-assigned series take the v2 categorical chart palette instead of G2's default
 * palette, and a CR-supplied `scale.color` still wins.
 */
export const chartScale = (colorMap: Record<string, string> | undefined, scale: Record<string, unknown> | undefined, present: readonly string[] = []): Record<string, unknown> => (colorMap
  ? { ...scale, color: seriesColours(colorMap, present) }
  : { color: { range: getChartCatPalette() }, ...scale })

type ChartAxis = Record<string, unknown> & { x: Record<string, unknown>; y: Record<string, unknown> }

/**
 * The x axis's labels stay horizontal and are thinned until they fit with a gap, the first and the last kept: G2's
 * default turned them upright in a narrow card (taller than the plot, which was squashed flat) and let neighbours
 * touch ("13 Dec14 Dec15 Dec"). Under the CR's own `axis.x`, which still wins.
 */
const FIT_X_LABELS = { labelAutoHide: { keepHeader: true, keepTail: true, margin: [0, 6, 0, 6] }, labelAutoRotate: false }

/** What a chart keeps for everything but its plot: x labels, legend and padding (px). */
const BEYOND_PLOT = 90
/** The width of one character of the axis title (11px type), and its end gaps (px). */
const TITLE_CHAR = 6.6
const TITLE_GAP = 12

/**
 * The y axis title stands upright along the axis, so it needs the plot's height. A title longer than the plot (a
 * 200px card, "requests" cut at both ends) is left out: the unit is still in the tooltip, and a half word helps nobody.
 * Only a text title is measured; a CR that gives none, or a `false`, is left as it is.
 */
const titleThatFits = (title: unknown, height: number | undefined): unknown => {
  if (typeof title !== 'string' || !height) { return title }
  return title.length * TITLE_CHAR + TITLE_GAP > height - BEYOND_PLOT ? false : title
}

/** One formatter per language, so two charts (and two renders of one) hand G2 the same function. */
const countFormatters = new Map<string, (value: unknown) => unknown>()
export const countLabels = (locale: string): ((value: unknown) => unknown) => {
  const known = countFormatters.get(locale)
  if (known) { return known }
  const made = (value: unknown) => formatNumber(value, locale)
  countFormatters.set(locale, made)
  return made
}

/**
 * Default axis tick/title fill = the theme's secondary text colour, drawn at full strength: G2 draws tick labels at 45% and the title at 90% of their
 * colour, which left the figures at about 2:1 on the card, light and dark, where text needs 4.5:1. Gridlines stay as faint as they were. Merged
 * UNDER the CR's own `axis.x`/`axis.y`, so any explicit per-axis config still wins; preserves any other axis
 * keys the CR set. LineChart and BarChart, one mapping for both. `height` is the chart's, in px: it decides whether
 * the y axis title fits.
 */
export const axisWithInk = (axis: Record<string, unknown> | undefined, height?: number, locale?: string): ChartAxis => {
  const ink = getColorCode('gray')
  const axisObj = axis ?? {}
  const merge = (key: 'x' | 'y') => ({ labelFill: ink, labelOpacity: 1, titleFill: ink, titleOpacity: 1, ...(key === 'x' ? FIT_X_LABELS : {}), ...((axisObj[key] as Record<string, unknown> | undefined) ?? {}) })
  // A whole-number tick is written with the thousands mark of the viewer's language; the CR's own labelFormatter wins.
  const y = { ...(locale ? { labelFormatter: countLabels(locale) } : {}), ...merge('y') }
  return { ...axisObj, x: merge('x'), y: 'title' in y ? { ...y, title: titleThatFits(y.title, height) } : y }
}

/**
 * The tick values of a series of whole numbers: whole numbers too, 1, 2, 5 or 10 times a power of ten apart, never
 * 0.2 and 0.4 on a count of pages. The axis runs from the lower to the upper tick, so it stays close to the data:
 * 0 to 1 gives 0 and 1.
 */
export const wholeTicks = (min: number, max: number, count = 5): number[] => {
  const low = Math.floor(min)
  const high = Math.max(Math.ceil(max), low + 1)
  const raw = Math.max(1, (high - low) / Math.max(1, count - 1))
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= raw) ?? power * 10
  const ticks: number[] = []
  for (let tick = Math.floor(low / step) * step; ; tick += step) {
    ticks.push(tick)
    if (tick >= high) { break }
  }
  // Only the ticks the axis spans: one below its lower end is drawn over the x labels.
  const inside = ticks.filter((tick) => tick >= min && tick <= max)
  return inside.length >= 2 ? inside : ticks
}

/**
 * A chart's `scale` with whole-number y ticks when every value of the series is a whole number (a count): the
 * widget tells by itself, from the data. A CR that sets its own `scale.y` is left alone.
 */
export const withWholeYTicks = (scale: Record<string, unknown>, rows: readonly Record<string, unknown>[], yField: string): Record<string, unknown> => {
  if (scale.y) { return scale }
  const values = rows.map((row) => row[yField]).filter((value) => value !== null && value !== undefined)
  if (values.length === 0 || !values.every((value) => typeof value === 'number' && Number.isInteger(value))) { return scale }
  return { ...scale, y: { nice: true, tickMethod: wholeTicks } }
}

/**
 * Room kept at the right of a chart whose x axis is time (px): a time label is centred on its tick, so the last one
 * ("7 Dec") ran half beyond the canvas and was cut. Half of a label of that kind.
 */
export const LAST_LABEL_ROOM = 24

/** The width of one character of an x label (11px type) and the room kept between two labels (px). */
const LABEL_CHAR = 6.4
export const LABEL_GAP = 10
/** What a chart keeps beside its bars: the y axis, its labels and the room after the last label (px). */
const BESIDE_BARS = 48 + LAST_LABEL_ROOM

/**
 * A band axis (bars) puts one label under every bar, and G2's own hiding let neighbours stand a few px apart ("10 Dec
 * 11 Dec 12 Dec"). Every `step`th label is kept, counting from the last, so that two kept labels are at least `LABEL_GAP`
 * apart: 1 when they all fit. One rule for both languages, from the longest label's length.
 */
export const labelStep = (labels: readonly string[], plotWidth: number): number => {
  if (labels.length < 2 || plotWidth <= 0) { return 1 }
  const widest = Math.max(...labels.map((label) => label.length)) * LABEL_CHAR + LABEL_GAP
  const room = (plotWidth - BESIDE_BARS) / labels.length
  return room > 0 ? Math.max(1, Math.ceil(widest / room)) : 1
}

/** The `labelFilter` of an x axis that keeps every `step`th label, from the last one back. */
export const everyNthLabel = (count: number, step: number) => (step > 1 ? (_label: unknown, index: number) => (count - 1 - index) % step === 0 : undefined)

/**
 * The tooltip item that writes the y value of a mark in the viewer's language (G2 keeps its own name and marker for the item and
 * hands the value to `valueFormatter`). A chart that has item functions of its own writes the value through `formatNumber` there.
 * The value is read from the row's own `field`, not from the `y` channel: in a stacked chart (a pie is one) that channel holds the
 * running total of the part and every part below it, so a part of 2 over a part of 3 read 5 (#1524).
 */
export const yValueTooltip = (locale: string, field: string): { channel: 'y'; field: string; valueFormatter: (value: unknown) => unknown } => ({ channel: 'y', field, valueFormatter: countLabels(locale) })
