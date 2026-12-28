import type { ThemeConfig } from 'antd'

import { contrastRatio, opaqueOver } from './contrast'
import { scaleAlgorithm, scaledComponents, STOCK_BODY } from './themeFontScale'
import { deriveNeutrals } from './themeNeutrals'
import { color, colorDark, darkTheme, derivePrimary, lightTheme, typography, type ThemeMode } from './tokens'

/**
 * The seven values a saved platform Theme offers the antd theme (the Theme widget's `token`): what the
 * Settings form's fields hold, whose preview and whose page are drawn by the SAME mapping below.
 */
export interface ThemeSeeds {
  colorBgContainer?: string
  colorBgLayout?: string
  colorBorder?: string
  colorPrimary?: string
  colorText?: string
  fontFamily?: string
  fontSize?: number
}

type Derivative = (seed: never, map: object) => object

/** One algorithm per set of repainted colours: antd keys its token cache on the function, so it must be the same one each time. */
const repaints = new Map<string, Derivative>()
const repaintAlgorithm = (colours: Record<string, string>): Derivative => {
  const key = JSON.stringify(colours)
  if (!repaints.has(key)) { repaints.set(key, (_seed, map) => ({ ...map, ...colours })) }
  return repaints.get(key)!
}

const SEED_COLOURS = ['colorBgContainer', 'colorBgLayout', 'colorBorder', 'colorPrimary', 'colorText'] as const

const isColour = (value: unknown): value is string => {
  if (typeof value !== 'string') { return false }
  try {
    // Throws on anything but a hex / rgb() colour, which antd would derive greys from.
    contrastRatio(value, '#FFFFFF')
    return true
  } catch {
    return false
  }
}

/**
 * What of a saved Theme the antd theme can use: a colour is a hex / rgb() colour, the font size a number above 0, the family
 * a non-empty string. Anything else is left out, so the default shows, as the primary has always done. Undefined when nothing is left.
 */
export const usableThemeSeeds = (raw: unknown): ThemeSeeds | undefined => {
  if (!raw || typeof raw !== 'object') { return undefined }
  const held = raw as Record<string, unknown>
  const seeds: ThemeSeeds = {}
  SEED_COLOURS.forEach((key) => {
    const value = held[key]
    if (isColour(value)) { seeds[key] = value.trim() }
  })
  if (typeof held.fontFamily === 'string' && held.fontFamily.trim() !== '') { seeds.fontFamily = held.fontFamily.trim() }
  const size = typeof held.fontSize === 'string' && held.fontSize.trim() !== '' ? Number(held.fontSize) : held.fontSize
  if (typeof size === 'number' && Number.isFinite(size) && size > 0) { seeds.fontSize = size }
  return Object.keys(seeds).length > 0 ? seeds : undefined
}

/**
 * The antd tokens a set of seeds IS: one mapping for the form's preview (every value, defaults filled in) and for the page (only the
 * values that were saved). A seed that is not given adds no key.
 */
export const themeSeedTokens = (seeds: ThemeSeeds): NonNullable<ThemeConfig['token']> => ({
  ...(seeds.colorBgContainer ? { colorBgContainer: seeds.colorBgContainer } : {}),
  ...(seeds.colorBgLayout ? { colorBgLayout: seeds.colorBgLayout } : {}),
  ...(seeds.colorBorder ? { colorBorder: seeds.colorBorder } : {}),
  ...(seeds.colorPrimary ? { colorPrimary: seeds.colorPrimary } : {}),
  ...(seeds.colorText ? { colorText: seeds.colorText } : {}),
  ...(seeds.fontFamily ? { fontFamily: seeds.fontFamily } : {}),
  ...(seeds.fontSize ? { fontSize: seeds.fontSize } : {}),
})

/** Whether a colour is a dark one: white reads on it better than black does. */
const isDark = (colour: string): boolean => contrastRatio(colour, '#FFFFFF') > contrastRatio(colour, '#000000')

/**
 * Whether a saved colour can be used in `mode`. The page, the card, the border and the text are each made for one side: a ground or a border
 * is used in the mode of its own lightness, a text in the mode whose grounds are the opposite (a dark text is a light theme's). Applied in the
 * other mode, a light page stood under the dark mode's white heading. A half transparent colour is judged as it lies on the mode's own card.
 * The main colour is not judged: its tones are derived for each mode (derivePrimary).
 */
export const fitsMode = (mode: ThemeMode, key: (typeof SEED_COLOURS)[number], colour: string): boolean => {
  if (key === 'colorPrimary') { return true }
  const dark = isDark(opaqueOver(colour, (mode === 'dark' ? colorDark : color).panelbg))
  return (mode === 'dark') === (key === 'colorText' ? !dark : dark)
}

/** `fitsMode` for a value as a field holds it: one that is not a colour the check can read is left to the caller. */
export const usableInMode = (mode: ThemeMode, key: (typeof SEED_COLOURS)[number], value: string): boolean => !isColour(value) || fitsMode(mode, key, value.trim())

/** The saved values that can be used in `mode` (fitsMode); the family and the size always can. Undefined when nothing is left. */
export const seedsForMode = (mode: ThemeMode, seeds: ThemeSeeds | undefined): ThemeSeeds | undefined => {
  if (!seeds) { return undefined }
  const other = new Set<string>(SEED_COLOURS.filter((key) => seeds[key] && !fitsMode(mode, key, seeds[key])))
  const kept = Object.fromEntries(Object.entries(seeds).filter(([key]) => !other.has(key))) as ThemeSeeds
  return Object.keys(kept).length > 0 ? kept : undefined
}

/**
 * What a saved Theme says beyond the portal's own values in `mode`: a value that IS the stock one (the same colour, the stock family, 15 px)
 * is left out, so saving exactly the defaults changes nothing on the page, and a colour of the other mode's side is left out (seedsForMode).
 * Undefined when nothing is left.
 */
export const savedBeyondStock = (mode: ThemeMode, seeds: ThemeSeeds | undefined): ThemeSeeds | undefined => {
  const usable = seedsForMode(mode, seeds)
  if (!usable) { return undefined }
  const palette = mode === 'dark' ? colorDark : color
  const stock: Record<string, string | number> = { colorBgContainer: palette.panelbg, colorBgLayout: palette.background, colorBorder: palette.border, colorPrimary: palette.primary, colorText: palette.text, fontFamily: typography.family, fontSize: STOCK_BODY }
  const normal = (value: string | number) => (typeof value === 'string' && value.startsWith('#') ? opaqueOver(value, '#FFFFFF').toLowerCase() : value)
  const kept = (Object.entries(usable) as Array<[string, string | number]>).filter(([key, value]) => normal(value) !== normal(stock[key]))
  return kept.length > 0 ? (Object.fromEntries(kept)) : undefined
}

type Tokens = NonNullable<ThemeConfig['token']>
type Components = NonNullable<ThemeConfig['components']>

/** `components` with `name`'s tokens replaced. */
const withComponents = (components: Components, changes: Array<[string, string, string]>): Components => {
  const next = { ...components } as Record<string, Record<string, unknown>>
  changes.forEach(([name, key, value]) => { next[name] = { ...next[name], [key]: value } })
  return next
}

/**
 * Where the stock theme restated a default, a saved value replaces it, one value at a time (a value that was not saved changes nothing): the
 * component tokens that restate the page, the card or the border, and the neutral colours derived from the text and the card (themeNeutrals).
 * The contrast of a tier derived there is asserted (savedThemeContrast.test.ts); a pair of two SAVED values is only reported.
 */
const followSavedSeeds = (token: Tokens, components: Components, seeds: ThemeSeeds, mode: ThemeMode): { components: Components; token: Tokens } => {
  const changes: Array<[string, string, string]> = []
  let nextToken: Tokens = { ...token }
  if (seeds.colorBgLayout) { changes.push(['Layout', 'bodyBg', seeds.colorBgLayout]) }
  if (seeds.colorBgContainer) {
    nextToken = { ...nextToken, colorBgElevated: seeds.colorBgContainer }
    changes.push(['Layout', 'headerBg', seeds.colorBgContainer], ['Layout', 'siderBg', seeds.colorBgContainer])
  }
  if (seeds.colorBorder) {
    // The hairline of a Card, a Divider and a Descriptions is `colorBorderSecondary`: the same border the form saved.
    nextToken = { ...nextToken, colorBorderSecondary: seeds.colorBorder }
    changes.push(['Table', 'borderColor', seeds.colorBorder], ['Splitter', 'colorFill', seeds.colorBorder], ['Timeline', 'tailColor', seeds.colorBorder])
    if (mode === 'dark') { changes.push(['Segmented', 'itemSelectedBg', seeds.colorBorder]) }
  }
  const neutrals = deriveNeutrals(mode, seeds)
  if (neutrals) {
    nextToken = { ...nextToken, ...neutrals.token }
    changes.push(...neutrals.components)
  }
  if (seeds.colorText) { nextToken = { ...nextToken, colorTextBase: seeds.colorText } }
  return { components: withComponents(components, changes), token: nextToken }
}

/**
 * Resolve the antd theme for a mode, with what a saved platform Theme offers (`saved`; a bare string is the primary alone).
 * The primary-derived tokens come from that seed through antd's algorithm (the default brand's hand-picked hover / pressed / ink steps
 * belong to the default violet only). Every other saved value replaces its own token and what only restated it (followSavedSeeds); the
 * font size scales every size at once (themeFontScale). Without anything saved, or with only the portal's own values, this is exactly the
 * stock light or dark theme, the same object.
 */
export const getAntdTheme = (mode: ThemeMode, saved?: ThemeSeeds | string): ThemeConfig => {
  const stock = mode === 'dark' ? darkTheme : lightTheme
  const seeds = savedBeyondStock(mode, typeof saved === 'string' ? usableThemeSeeds({ colorPrimary: saved }) : usableThemeSeeds(saved))
  const derived = seeds?.colorPrimary ? derivePrimary(seeds.colorPrimary, mode) : undefined
  const { colorPrimary: _primary, ...others } = seeds ?? {}
  const hasOthers = Object.keys(others).length > 0
  if (!derived && !hasOthers) { return stock }
  let token: Tokens = { ...stock.token }
  let components: Components = { ...stock.components }
  if (derived) {
    const { colorPrimaryActive: _a, colorPrimaryHover: _h, ...rest } = token
    const onFill = { colorTextLightSolid: derived.ink }
    token = { ...rest, ...derived.antd }
    // Where antd writes text in the main colour (a tab, a default button under the pointer, the chosen page number), it takes the
    // readable link colour; filled surfaces keep the saved one.
    const ink = derived.text
    components = {
      ...components,
      Button: { ...components.Button, ...onFill, defaultActiveColor: ink, defaultHoverColor: ink },
      Menu: { ...components.Menu, itemSelectedColor: ink },
      Pagination: { ...components.Pagination, itemActiveColor: ink, itemActiveColorHover: ink },
      Steps: { ...components.Steps, ...onFill },
      Tabs: { ...components.Tabs, itemActiveColor: ink, itemHoverColor: ink, itemSelectedColor: ink },
    }
  }
  if (hasOthers) {
    const followed = followSavedSeeds(token, components, others, mode)
    // The size is not a seed here: the stock theme's compact algorithm would paint a seed of 14 as 12, so the scale (themeFontScale) sets every size instead.
    token = { ...followed.token, ...themeSeedTokens({ ...others, fontSize: undefined }) }
    components = others.fontSize ? scaledComponents(followed.components, others.fontSize) : followed.components
  }
  const stockAlgorithms = Array.isArray(stock.algorithm) ? stock.algorithm : [stock.algorithm].filter((one) => one !== undefined)
  const added = [...(others.fontSize ? [scaleAlgorithm(others.fontSize) as never] : []), ...(derived?.repaint ? [repaintAlgorithm(derived.repaint) as never] : [])]
  const algorithm = added.length > 0 ? [...stockAlgorithms, ...added] : stock.algorithm
  return { ...stock, algorithm, components, token }
}
