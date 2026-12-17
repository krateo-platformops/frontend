import { describe, expect, it } from 'vitest'

import { darkTheme, KRATEO_SEMANTIC_DARK, KRATEO_SEMANTIC_LIGHT, lightTheme } from './tokens'

/**
 * The selected entry of an antd list takes the design system's selection tint, not antd's derivation from the primary (a saturated
 * #f9e6ff, and #e8a3ff for the selected entry the keys are on, in the light theme).
 */
describe('the fill of a selected list entry', () => {
  it('light: background-selected, and rowselected for the selected entry the keys are on', () => {
    expect(lightTheme.token?.controlItemBgActive).toBe(KRATEO_SEMANTIC_LIGHT['color-background-selected'])
    expect(lightTheme.token?.controlItemBgActiveHover).toBe('#EAE6F5')
  })

  it('dark: the same two roles from the dark palette', () => {
    expect(darkTheme.token?.controlItemBgActive).toBe(KRATEO_SEMANTIC_DARK['color-background-selected'])
    expect(darkTheme.token?.controlItemBgActiveHover).toBe('#3A3148')
  })
})
