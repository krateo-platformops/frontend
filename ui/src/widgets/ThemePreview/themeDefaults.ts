import { sidebarNav } from '../../theme/sidebarNav'
import { selectedInk } from '../../theme/themeNeutrals'
import { usableInMode } from '../../theme/themeSeeds'
import { color, colorDark, navRailBackground, textPx, typography, type ThemeMode } from '../../theme/tokens'

/**
 * Every value a Theme can override, with the portal's own default for it in a mode: what the portal
 * shows where no override is set. Read from the same tokens `cssVariables` emits, so the preview of an
 * empty field is what the page will actually show, not a copy that can drift.
 */
export interface ThemeValues {
  colorBgContainer: string
  colorBgLayout: string
  colorBorder: string
  colorPrimary: string
  colorText: string
  fontFamily: string
  fontSize: number
  itemColor: string
  itemHoverColor: string
  itemSelectedBg: string
  itemSelectedColor: string
  sidebarEnd: string
  sidebarStart: string
}

export const themeDefaults = (mode: ThemeMode): ThemeValues => {
  const palette = mode === 'dark' ? colorDark : color
  const rail = navRailBackground(mode)
  return {
    colorBgContainer: palette.panelbg,
    colorBgLayout: palette.background,
    colorBorder: palette.border,
    colorPrimary: palette.primary,
    colorText: palette.text,
    fontFamily: typography.family,
    fontSize: textPx('body'),
    itemColor: sidebarNav.item,
    itemHoverColor: sidebarNav.itemActive,
    itemSelectedBg: palette.menuitembg,
    itemSelectedColor: sidebarNav.itemActive,
    sidebarEnd: rail,
    sidebarStart: rail,
  }
}

/** The Form field (the Theme's own path) each value is read from. */
export const THEME_FIELDS = {
  colorBgContainer: 'token.colorBgContainer',
  colorBgLayout: 'token.colorBgLayout',
  colorBorder: 'token.colorBorder',
  colorPrimary: 'token.colorPrimary',
  colorText: 'token.colorText',
  fontFamily: 'token.fontFamily',
  fontSize: 'token.fontSize',
  itemColor: 'custom.menu.itemColor',
  itemHoverColor: 'custom.menu.itemHoverColor',
  itemSelectedBg: 'custom.menu.itemSelectedBg',
  itemSelectedColor: 'custom.menu.itemSelectedColor',
  sidebarEnd: 'custom.sidebar.bgGradientEnd',
  sidebarStart: 'custom.sidebar.bgGradientStart',
} as const satisfies Record<keyof ThemeValues, string>

const isSet = (value: unknown): value is string | number => (typeof value === 'string' && value.trim() !== '') || (typeof value === 'number' && Number.isFinite(value))

/**
 * The values a Form currently holds, over the defaults. A field that is empty, absent or not a usable
 * string/number (a cleared InputNumber is null) shows the default, as it will once saved empty.
 */
/** `asWritten` keeps every colour typed, whatever its side: the contrast check measures what the person typed. */
export const resolveTheme = (values: Record<string, unknown> | undefined, mode: ThemeMode, asWritten = false): { brandInk: string; mode: ThemeMode; theme: ThemeValues } => {
  const pinned = values?.mode === 'dark' || values?.mode === 'light' ? values.mode : mode
  const base = themeDefaults(pinned)
  const theme = { ...base }
  for (const key of Object.keys(THEME_FIELDS) as Array<keyof ThemeValues>) {
    const held = values?.[THEME_FIELDS[key]]
    if (!isSet(held)) { continue }
    if (key === 'fontSize') {
      const size = Number(held)
      if (Number.isFinite(size) && size > 0) { theme.fontSize = size }
    } else {
      const text = typeof held === 'string' ? held.trim() : String(held)
      // A page, card, border or text colour of the other mode's side is not used by the page, so the sample does not draw it either.
      if (!asWritten && (key === 'colorBgContainer' || key === 'colorBgLayout' || key === 'colorBorder' || key === 'colorText') && !usableInMode(pinned, key, text)) { continue }
      Object.assign(theme, { [key]: text })
    }
  }
  const brandInk = theme.itemSelectedColor
  // As the menu does (Theme.tsx): a saved selected background without a saved text gets the readable one.
  if (isSet(values?.[THEME_FIELDS.itemSelectedBg]) && !isSet(values?.[THEME_FIELDS.itemSelectedColor])) {
    theme.itemSelectedColor = selectedInk(theme.itemSelectedBg, theme.sidebarStart) ?? theme.itemSelectedColor
  }
  return { brandInk, mode: pinned, theme }
}
