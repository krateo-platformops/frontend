/**
 * The fill beneath each line when `widgetData.area` is true: the colour of that line's own series at 0.30 alpha, fading
 * to transparent towards the bottom of the plot (#1540).
 *
 * The fill was one gradient of the first palette colour for every series, so three areas overlapped in shades of one blue
 * under lines of three colours. G2 hands a series mark's style function the rows of that series, so the colour is looked up
 * from the first row's `colorField` value through the same scale the lines are coloured by: the scale's own `domain` when
 * it has one (`colorMap`, or a CR's `scale.color`), else the series in the order they first appear in the data, which is the
 * order G2 gives an ordinal colour scale with no domain.
 *
 * The angle is G's, not CSS's: in G a linear gradient at 0deg runs left to right and 90deg top to bottom (CSS 180deg ran
 * sideways). A colour that is not a hex is used as written at the top and made transparent at the bottom.
 */
interface ColorScale { domain?: unknown[]; range?: unknown[] }

const AREA_TOP_ALPHA = 0.3

const rgbOf = (colour: string): string | undefined => {
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(colour)?.[1]
  if (!hex) { return undefined }
  const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex
  return [0, 2, 4].map((start) => parseInt(full.slice(start, start + 2), 16)).join(',')
}

/** The G gradient of one area, top to bottom. */
export const areaGradient = (colour: string): string => {
  const rgb = rgbOf(colour)
  if (!rgb) { return `linear-gradient(90deg, ${colour} 0%, transparent 100%)` }
  return `linear-gradient(90deg, rgba(${rgb},${AREA_TOP_ALPHA}) 0%, rgba(${rgb},0) 100%)`
}

const asStrings = (values: unknown[] | undefined): string[] => (Array.isArray(values) ? values.map(String) : [])

/**
 * The colour of a series: its place in the scale's domain (or in the data's order of first appearance) picks the range's
 * colour, wrapping as G2's ordinal scale does.
 */
export const seriesColourOf = (scale: ColorScale | undefined, seriesInDataOrder: readonly string[]) => {
  const range = asStrings(scale?.range)
  const domain = scale?.domain ? asStrings(scale.domain) : [...new Set(seriesInDataOrder)]
  return (series: unknown): string | undefined => {
    if (!range.length) { return undefined }
    const index = Math.max(0, domain.indexOf(String(series)))
    return range[index % range.length]
  }
}

type Row = Record<string, unknown>

/** The `area` option of the Line: one gradient per series, in that series' colour. */
export const seriesAreaFill = ({ colorField, fallback, scale, series }: {
  colorField: string | undefined
  /** the colour of a chart with one series, or when the scale has no range */
  fallback: string
  scale: ColorScale | undefined
  series: readonly string[]
}): { style: { fill: (rows: Row[] | Row) => string } } => {
  const colourOf = seriesColourOf(scale, series)
  return {
    style: {
      fill: (rows) => {
        const first = Array.isArray(rows) ? rows[0] : rows
        const colour = colorField && first ? colourOf(first[colorField]) : undefined
        return areaGradient(colour ?? fallback)
      },
    },
  }
}
