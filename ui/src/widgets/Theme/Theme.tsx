import { useEffect, useMemo, useRef } from 'react'

import { useThemeMode } from '../../context/ThemeModeContext'
import { scaledTextRoles } from '../../theme/themeFontScale'
import { deriveNeutrals, readableNav, selectedInk } from '../../theme/themeNeutrals'
import { savedBeyondStock, seedsForMode, usableThemeSeeds } from '../../theme/themeSeeds'
import { cssVariables, derivePrimary, KRATEO_SEMANTIC_DARK, KRATEO_SEMANTIC_LIGHT } from '../../theme/tokens'
import type { WidgetProps } from '../../types/Widget'

import type { Theme as WidgetType } from './Theme.type'

export type ThemeWidgetData = WidgetType['spec']['widgetData']

/**
 * Tenant Theme (Brand v2, issue #49 §7). A SIDE-EFFECT widget: it renders no visible UI, it
 * applies tenant brand overrides by setting CSS custom properties on `:root`. Mount ONE globally
 * (e.g. in the app-shell) so the overrides apply app-wide.
 *
 * Mechanism: `cssVariables(mode)` (ThemeModeContext) emits the default `--krateo-*` + legacy
 * `--*-color` tokens on every render / mode toggle. This widget's effect runs AFTER that (commit
 * phase) and overrides a SUBSET via `documentElement.style.setProperty` — inline styles win the
 * cascade — and re-runs whenever the mode or the tenant values change, so a toggle re-applies the
 * override on top of the freshly-emitted defaults. Only Tier-1 tokens are overridable; Tier-2
 * (status / agent Signal Yellow / focus ring / chart palette) is not in the schema, so it is locked.
 */
const Theme = ({ widgetData }: WidgetProps<ThemeWidgetData>) => {
  const { mode, setMode, setModeLocked, setThemeSeeds } = useThemeMode()
  const { custom, mode: pinnedMode, token } = widgetData ?? {}
  // What the Theme saved beyond the portal's own values, in the mode the page is in.
  const saved = useMemo(() => savedBeyondStock(mode, usableThemeSeeds(token)), [mode, token])
  // The mode the page is in NOW: the cleanup below runs during the commit of the next render, whose
  // mode may differ from the one the effect it cleans up was made for.
  // The saved card as the sidebar tracks it: the raw value, as written, unless it is a colour of the other mode's side.
  const card = seedsForMode(mode, usableThemeSeeds(token))?.colorBgContainer ? token?.colorBgContainer : undefined
  const modeRef = useRef(mode)
  modeRef.current = mode

  // The switches are drawn only where the mode is open: once the Theme is read, it says whether it fixes the mode. Not read yet: the last known answer stays.
  useEffect(() => {
    if (widgetData) { setModeLocked(Boolean(pinnedMode)) }
  }, [widgetData, pinnedMode, setModeLocked])

  // Pin the color mode if the tenant declares one (overrides the user's toggle preference).
  useEffect(() => {
    if (pinnedMode && pinnedMode !== mode) { setMode(pinnedMode) }
  }, [pinnedMode, mode, setMode])

  // Apply the token/custom overrides after the default vars are emitted. Depends on `mode` so a
  // light/dark toggle (which re-emits defaults) re-applies the tenant override on top.
  useEffect(() => {
    const root = document.documentElement
    const applied: string[] = []
    const set = (name: string, value?: string | number) => {
      if (value !== undefined && value !== null && value !== '') {
        root.style.setProperty(name, typeof value === 'number' ? `${value}px` : value)
        applied.push(name)
      }
    }

    // Tier-1 tokens → legacy --*-color aliases AND the canonical --krateo-* tokens. Only the values saved BEYOND the portal's own are applied, so
    // saving exactly the defaults changes nothing; a value that is not usable (not a colour, not a number) is left out and the default shows.
    if (saved) {
      // The primary drives every token derived from it (hover, pressed, link, focus, selected row and bar), from one derivation.
      const primary = saved.colorPrimary ? derivePrimary(saved.colorPrimary, mode) : undefined
      if (primary) {
        Object.entries(primary.vars).forEach(([name, value]) => set(name, value))
      }
      set('--background-color', saved.colorBgLayout); set('--krateo-color-background-base', saved.colorBgLayout)
      set('--panelbg-color', saved.colorBgContainer); set('--krateo-color-background-surface', saved.colorBgContainer)
      set('--border-color', saved.colorBorder); set('--krateo-color-border-subtle', saved.colorBorder)
      set('--text-color', saved.colorText); set('--krateo-color-text-default', saved.colorText)
      set('--font-family', saved.fontFamily); set('--krateo-font-ui', saved.fontFamily)
      // The saved size is the size of running text; every other role keeps its ratio to it (themeFontScale).
      if (saved.fontSize) { Object.entries(scaledTextRoles(saved.fontSize)).forEach(([name, value]) => set(name, value)) }
      // What follows the card, the border and the text: the neutral tints, the secondary and muted text, the hairlines.
      Object.entries(deriveNeutrals(mode, saved)?.css ?? {}).forEach(([name, value]) => set(name, value))
    }
    // Every value the form offers reaches antd too (the ConfigProvider, via setThemeSeeds), from the same saved set.
    setThemeSeeds(saved)

    // Non-token chrome: sidebar rail gradient + nav-item colours.
    // Precedence (issue #52, per the maintainer's clarification): the DEFAULT rail equals
    // colorBgContainer (blends with the app surface — emitted by cssVariables). Here:
    //  1. an explicit custom.sidebar wins;
    //  2. else if the tenant overrode token.colorBgContainer, the rail tracks THAT (it equals the
    //     surface by design), so the rail stays in sync with the tenant's surface;
    //  3. else leave the emitted default. colorPrimary does NOT drive the rail — a tenant who wants
    //     that sets custom.sidebar explicitly (navGradientFrom is exported to compute such a value).
    // NB the LOGIN panel's --menubgstart/end-color (Sovereign gradient) is intentionally not touched.
    if (custom?.sidebar) {
      set('--krateo-nav-gradient-start', custom.sidebar.bgGradientStart)
      set('--krateo-nav-gradient-end', custom.sidebar.bgGradientEnd)
    } else if (card) {
      set('--krateo-nav-gradient-start', card)
      set('--krateo-nav-gradient-end', card)
    }
    if (custom?.menu) {
      set('--menuitem-color', custom.menu.itemColor); set('--krateo-nav-item', custom.menu.itemColor)
      set('--krateo-nav-item-hover', custom.menu.itemHoverColor)
      set('--menuitembg-color', custom.menu.itemSelectedBg)
      set('--krateo-nav-item-active', custom.menu.itemSelectedColor)
    }
    // A sidebar the Theme painted (a gradient, or the card colour) is no longer the dark rail the menu's light text was made for. The menu
    // colours the Theme did not save are then the readable ones of our two sets for that sidebar; a saved one is never changed.
    const rail = (mode === 'dark' ? KRATEO_SEMANTIC_DARK : KRATEO_SEMANTIC_LIGHT)['color-nav-background']
    const paintedStart = custom?.sidebar?.bgGradientStart ?? (custom?.sidebar ? undefined : card)
    const paintedEnd = custom?.sidebar?.bgGradientEnd ?? (custom?.sidebar ? undefined : card)
    if (paintedStart || paintedEnd) {
      const menu = custom?.menu
      const missing = (['item', 'hover', 'active'] as const).filter((role) => !({ active: menu?.itemSelectedColor, hover: menu?.itemHoverColor, item: menu?.itemColor }[role]))
      const filled = readableNav([paintedStart ?? rail, paintedEnd ?? rail], [...missing, 'group'])
      Object.entries(filled).forEach(([name, value]) => set(name, value))
    }

    // A saved background of the selected row without a saved text: the rail's light text is not readable on a light one. Its own
    // variable, because `--krateo-nav-item-active` also inks the rest of the rail (the footer, a hovered row), which stays dark.
    const menu = custom?.menu
    if (menu?.itemSelectedBg && !menu.itemSelectedColor) {
      set('--krateo-nav-item-selected', selectedInk(menu.itemSelectedBg, custom?.sidebar?.bgGradientStart ?? card ?? rail))
    } else {
      set('--krateo-nav-item-selected', menu?.itemSelectedColor)
    }

    // Undo exactly what was applied, then put the defaults back, so a value an admin removes (or the
    // whole theme, on Reset) stops applying without a reload. Without this a removed override stayed
    // on :root until the page was reloaded. The next effect run applies the new values on top.
    return () => {
      setThemeSeeds(undefined)
      applied.forEach((name) => { root.style.removeProperty(name) })
      cssVariables(modeRef.current)
    }
  }, [mode, saved, custom, card, setThemeSeeds])

  return null
}

export default Theme
