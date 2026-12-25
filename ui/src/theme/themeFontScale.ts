import type { ThemeConfig } from 'antd'

import { KRATEO_BASE } from './tokens'

/**
 * The saved font size is the size of RUNNING TEXT (the portal's `text-body`, 15 px). Every other size keeps its ratio to it: the stock size
 * times the saved number over 15, to whole pixels, and never under 12 unless the stock size itself is. So 15 saved is exactly today's page,
 * 14 is body 14 and tables 12, 18 is body 18 and tables 14, labels 16.
 */
export const STOCK_BODY = 15

export const scaleSize = (stock: number, saved: number): number => Math.max(Math.round((stock * saved) / STOCK_BODY), Math.min(stock, 12))

/** Every `--krateo-text-*` role (body, label, caption, headings, code, metric...) at the saved size. */
export const scaledTextRoles = (saved: number): Record<string, string> => Object.fromEntries(
  Object.entries(KRATEO_BASE).filter(([key]) => key.startsWith('text-') && /^\d+px$/.test(KRATEO_BASE[key]))
    .map(([key, value]) => [`--krateo-${key}`, `${scaleSize(parseInt(value, 10), saved)}px`]),
)

/** The antd component tokens that are a font size, as the stock theme sets them (buildComponents). */
const SIZE_TOKENS: Array<[string, string]> = [
  ['Badge', 'textFontSize'], ['Badge', 'textFontSizeSM'], ['Breadcrumb', 'iconFontSize'], ['Image', 'previewOperationSize'], ['Menu', 'fontSize'],
  ['Result', 'subtitleFontSize'], ['Result', 'titleFontSize'], ['Statistic', 'contentFontSize'], ['Statistic', 'titleFontSize'],
  ['Typography', 'fontSizeHeading1'], ['Typography', 'fontSizeHeading2'], ['Typography', 'fontSizeHeading3'], ['Typography', 'fontSizeHeading4'], ['Typography', 'fontSizeHeading5'],
]

export const scaledComponents = (components: NonNullable<ThemeConfig['components']>, saved: number): NonNullable<ThemeConfig['components']> => {
  const next = { ...components } as Record<string, Record<string, unknown>>
  SIZE_TOKENS.forEach(([name, key]) => {
    const value = next[name]?.[key]
    if (typeof value === 'number') { next[name] = { ...next[name], [key]: scaleSize(value, saved) } }
  })
  return next
}

type Algorithm = (seed: unknown, map: Record<string, unknown>) => Record<string, unknown>
const algorithms = new Map<number, Algorithm>()

/** An algorithm run after the stock ones: every `fontSize*` they derived, at the saved size (one function per size, so antd's style cache stays small). */
export const scaleAlgorithm = (saved: number): Algorithm => {
  if (!algorithms.has(saved)) {
    algorithms.set(saved, (_seed, map) => Object.fromEntries(Object.entries(map).map(([key, value]) => [key, key.startsWith('fontSize') && typeof value === 'number' ? scaleSize(value, saved) : value])))
  }
  return algorithms.get(saved)!
}
