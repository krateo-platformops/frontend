import { contrastRatio, opaqueOver, tintOf } from './contrast'
import { sidebarNav } from './sidebarNav'
import type { ThemeSeeds } from './themeSeeds'
import { color, colorDark, KRATEO_SEMANTIC_DARK, KRATEO_SEMANTIC_LIGHT, type ThemeMode } from './tokens'

/**
 * What follows a saved card, border or text colour: the neutral colours the stock palette hand-set for its own card, page and text
 * (the secondary and muted text, the field and header tint, the hover ground, the hairlines, a control's edge). One derivation, read by
 * the CSS variables the Theme widget emits and by the antd theme, so a field in the header and a Table header cannot disagree.
 *
 * A neutral is derived only from a value that was SAVED; with only a primary saved nothing here is touched. The tints that stay are tints
 * of the PRIMARY (the selected row, the menu's selected fill, accentSoft): they follow the primary, which is saved apart.
 */
export interface Neutrals {
  /** antd component tokens: [component, token, value]. */
  components: Array<[string, string, string]>
  /** The `:root` custom properties. */
  css: Record<string, string>
  /** antd seed/alias tokens. */
  token: Record<string, string>
}

const AA = 4.5
const paletteOf = (mode: ThemeMode) => (mode === 'dark' ? colorDark : color)

/** The text colour mixed `share` of the way to `ground` (0 = the text itself). */
const towards = (text: string, ground: string, share: number): string => tintOf(text, 1 - share, ground)

const channelsOf = (hex: string): number[] => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))

/** The mean of opaque `#rrggbb` colours. */
const meanColour = (colours: string[]): string => {
  const sums = [0, 1, 2].map((index) => Math.round(colours.reduce((total, one) => total + channelsOf(one)[index], 0) / colours.length))
  return `#${sums.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

/** The lowest contrast of `colour` over every ground. */
const worstRatio = (colour: string, grounds: string[]): number => Math.min(...grounds.map((ground) => contrastRatio(opaqueOver(colour, ground), ground)))

/**
 * The text colour weakened as far as `target` allows on EVERY ground (the card, the page, the table header), never further: the weakest
 * mix of the text and the grounds that still reads at `target`. A text that does not reach `target` on a ground by itself is returned as it
 * is, never weaker.
 */
export const tierOf = (text: string, grounds: string[], target: number): string => {
  if (worstRatio(text, grounds) <= target) { return text }
  const blend = meanColour(grounds)
  let low = 0
  let high = 1
  for (let step = 0; step < 24; step += 1) {
    const middle = (low + high) / 2
    if (worstRatio(towards(text, blend, middle), grounds) >= target) {
      low = middle
    } else {
      high = middle
    }
  }
  return towards(text, blend, low)
}

/** The strengths the stock palette gives its two text tiers on its own grounds (>= AA there), so a tier here is as strong where it was. */
const stockStrength = (mode: ThemeMode) => {
  const palette = paletteOf(mode)
  const grounds = [palette.panelbg, palette.background, palette.lightgray]
  return { muted: worstRatio(palette.faint, grounds), secondary: worstRatio(palette.gray, grounds) }
}

/** The effective grounds and text, over the stock palette. */
export const effective = (mode: ThemeMode, saved: ThemeSeeds) => {
  const palette = paletteOf(mode)
  return { border: saved.colorBorder ?? palette.border, card: opaqueOver(saved.colorBgContainer ?? palette.panelbg, '#FFFFFF'), page: opaqueOver(saved.colorBgLayout ?? palette.background, '#FFFFFF'), text: opaqueOver(saved.colorText ?? palette.text, '#FFFFFF') }
}

const stockEdge = (mode: ThemeMode): string => (mode === 'dark' ? KRATEO_SEMANTIC_DARK : KRATEO_SEMANTIC_LIGHT)['color-border-control']

/** The controls drawn by their own edge: an unticked Checkbox, a Radio, a field. tokens.ts gives each the stock edge. */
export const EDGED_CONTROLS = ['Checkbox', 'DatePicker', 'Input', 'InputNumber', 'Radio', 'Select'] as const
const edgeComponents = (edge: string): Neutrals['components'] => EDGED_CONTROLS.map((component) => [component, 'colorBorder', edge])

/** A control's own edge: the text weakened towards the card, as far as 3:1 on the card and the page allows (WCAG 1.4.11). */
const controlEdge = (text: string, grounds: [card: string, page: string]): string => {
  if (worstRatio(text, grounds) < 3) { return text }
  let low = 0
  let high = 1
  for (let step = 0; step < 24; step += 1) {
    const middle = (low + high) / 2
    if (worstRatio(towards(text, grounds[0], middle), grounds) >= 3) {
      low = middle
    } else {
      high = middle
    }
  }
  return towards(text, grounds[0], low)
}

export const deriveNeutrals = (mode: ThemeMode, saved: ThemeSeeds): Neutrals | undefined => {
  const { border, card, page, text } = effective(mode, saved)
  if (!saved.colorText && !saved.colorBgContainer && !saved.colorBorder) {
    // A page background saved alone moves nothing here, unless the stock control edge no longer shows on it.
    if (!saved.colorBgLayout || worstRatio(stockEdge(mode), [card, page]) >= 3) { return undefined }
    const edge = controlEdge(text, [card, page])
    return { components: edgeComponents(edge), css: { '--krateo-color-border-control': edge }, token: {} }
  }
  const css: Record<string, string> = {}
  const token: Record<string, string> = {}
  const components: Array<[string, string, string]> = []

  const lightgray = tintOf(text, 0.05, card)
  if (saved.colorText || saved.colorBgContainer) {
    css['--lightgray-color'] = lightgray
    css['--light-color'] = mode === 'dark' ? lightgray : card
    css['--krateo-color-background-hover'] = lightgray
    css['--krateo-color-background-elevated'] = card
    components.push(['Table', 'headerBg', lightgray], ['Table', 'rowHoverBg', mode === 'dark' ? lightgray : card], ['Segmented', 'trackBg', lightgray])
  }
  // The tiers are the text over the card and the page: they follow a saved text, and a saved card (the stock tiers were tuned to the stock card).
  if (saved.colorText || saved.colorBgContainer) {
    const grounds = [card, page, lightgray]
    const strength = stockStrength(mode)
    const secondary = tierOf(text, grounds, Math.max(AA, strength.secondary))
    const muted = tierOf(text, grounds, Math.max(AA, Math.min(strength.muted, strength.secondary)))
    css['--gray-color'] = secondary
    css['--krateo-color-text-secondary'] = secondary
    css['--faint-color'] = muted
    css['--krateo-color-text-muted'] = muted
    token.colorTextDescription = secondary
    token.colorTextSecondary = secondary
    token.colorTextTertiary = muted
    token.colorTextQuaternary = muted
    token.colorTextPlaceholder = muted
    components.push(['Table', 'headerColor', secondary])
  }
  // The hairlines: a saved border is the border; the stronger and the quieter step are mixes of it and the text over the card.
  const savedLine = mode === 'dark' ? tintOf(border, 0.6, card) : border
  const line = saved.colorBorder ? savedLine : tintOf(text, 0.1, card)
  css['--line-color'] = line
  // The row a person points at on a raised surface (the account menu): the border in dark, a step off the card in light.
  css['--rowselected-color'] = saved.colorBorder ? border : tintOf(text, mode === 'dark' ? 0.16 : 0.08, card)
  css['--krateo-color-border-strong'] = saved.colorBorder ? towards(text, border, 0.65) : tintOf(text, 0.22, card)
  if (saved.colorText || saved.colorBgContainer || (saved.colorBgLayout && worstRatio(stockEdge(mode), [card, page]) < 3)) {
    const edge = controlEdge(text, [card, page])
    css['--krateo-color-border-control'] = edge
    components.push(...edgeComponents(edge))
  }
  if (mode === 'dark' && (saved.colorText || saved.colorBgContainer)) {
    // A tooltip floats over the page: its ground is a step off the saved card towards the text (as far as its words still read at AA), not the
    // stock violet, which a saved card of another hue would leave as an odd box.
    const share = [0.16, 0.12, 0.08, 0.04, 0].find((step) => contrastRatio(text, tintOf(text, step, card)) >= AA) ?? 0
    components.push(['Tooltip', 'colorBgSpotlight', tintOf(text, share, card)], ['Tooltip', 'colorTextLightSolid', text])
  }
  return { components, css, token }
}

/**
 * The sidebar's text where the sidebar is no longer the dark rail: the colours of a menu the saved Theme did not give, in the readable one of
 * two sets (the stock light ink, or a dark ink) for the colour the sidebar is. `ends` are the gradient's two colours; a text reads at
 * AA on both. A colour the Theme saved is never passed in as missing.
 */
export const readableNav = (ends: string[], missing: Array<'active' | 'group' | 'hover' | 'item'>): Record<string, string> => {
  const grounds = ends.map((end) => opaqueOver(end, '#FFFFFF'))
  const sets: Record<'active' | 'group' | 'hover' | 'item', string[]> = {
    active: [sidebarNav.itemActive, '#0B0B0F'],
    group: [sidebarNav.group, 'rgba(255, 255, 255, 0.72)', '#4A4560'],
    hover: [sidebarNav.itemActive, '#0B0B0F'],
    item: [sidebarNav.item, 'rgba(255, 255, 255, 0.82)', '#2F2A3D'],
  }
  const out: Record<string, string> = {}
  const names = { active: '--krateo-nav-item-active', group: '--krateo-nav-group', hover: '--krateo-nav-item-hover', item: '--krateo-nav-item' }
  missing.forEach((role) => {
    const choice = sets[role].find((candidate) => worstRatio(candidate, grounds) >= AA) ?? (worstRatio('#FFFFFF', grounds) >= worstRatio('#0B0B0F', grounds) ? '#FFFFFF' : '#0B0B0F')
    out[names[role]] = choice
    if (role === 'item') { out['--menuitem-color'] = choice }
  })
  return out
}

/** The text of a selected menu row on a saved background that came without a text of its own: the readable one of the sidebar's two. */
export const selectedInk = (background: string, rail: string): string | undefined => {
  try {
    return readableNav([opaqueOver(background, rail)], ['active'])['--krateo-nav-item-active']
  } catch {
    return undefined
  }
}
