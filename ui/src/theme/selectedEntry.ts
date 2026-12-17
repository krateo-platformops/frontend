import type { ThemeConfig } from 'antd'

/**
 * The fill of a selected entry in an antd list (a Select's option, a Dropdown, a Tree, a Cascader, an AutoComplete), and of that entry
 * when it is also the one the keys are on, which an opened Select starts with. antd derives both from the primary (`colorPrimaryBg` and
 * `colorPrimaryBgHover`): from #9E00FF that is #f9e6ff and a saturated pink-violet #e8a3ff, far stronger than the soft tint the design
 * system uses for a selection everywhere else. The design system's own values are `background-selected` and, for the entry the keys or
 * the pointer are on, `rowselected`: both modes read from the palette, not from antd's derivation.
 */
export const withSelectedEntry = (theme: ThemeConfig, semantic: Record<string, string>, palette: { rowselected: string }): ThemeConfig => ({
  ...theme,
  token: { ...theme.token, controlItemBgActive: semantic['color-background-selected'], controlItemBgActiveHover: palette.rowselected },
})
