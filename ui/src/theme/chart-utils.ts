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
 * A chart's G2 `scale` from its CR (LineChart and BarChart, one mapping for both). SERIES colours: each
 * `colorMap` category maps to a Krateo palette colour (read for the active mode), merged into the CR's own
 * `scale`, as PieChart's colorMap does. Without a colorMap, auto-assigned series take the v2 categorical
 * chart palette instead of G2's default palette, and a CR-supplied `scale.color` still wins.
 */
export const chartScale = (colorMap: Record<string, string> | undefined, scale: Record<string, unknown> | undefined): Record<string, unknown> => (colorMap
  ? { ...scale, color: { domain: Object.keys(colorMap), range: Object.keys(colorMap).map((key) => getColorCode(colorMap[key])) } }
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

/**
 * Default axis tick/title fill = theme ink (G2's near-black default is invisible on the Petrol void). Merged
 * UNDER the CR's own `axis.x`/`axis.y`, so any explicit per-axis config still wins; preserves any other axis
 * keys the CR set. LineChart and BarChart, one mapping for both. `height` is the chart's, in px: it decides whether
 * the y axis title fits.
 */
export const axisWithInk = (axis: Record<string, unknown> | undefined, height?: number): ChartAxis => {
  const ink = getColorCode('gray')
  const axisObj = axis ?? {}
  const merge = (key: 'x' | 'y') => ({ labelFill: ink, titleFill: ink, ...(key === 'x' ? FIT_X_LABELS : {}), ...((axisObj[key] as Record<string, unknown> | undefined) ?? {}) })
  const y = merge('y')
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
