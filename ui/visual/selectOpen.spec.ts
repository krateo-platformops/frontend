/**
 * THE FILL OF A SELECTED LIST ENTRY, READ. An opened antd Select starts with its selected option also the one the keys are on, which
 * antd paints with a colour derived from the primary: in the light theme a saturated pink-violet #e8a3ff, far stronger than the soft
 * tint the design system uses for a selection. The theme now sets both from the palette: `background-selected` for the selected
 * entry, `rowselected` for the selected one the keys are on.
 *
 * The fixture is main.tsx `?fixture=select-open`.
 */
import { expect, test } from '@playwright/test'

const FILL = { dark: 'rgb(58, 49, 72)', light: 'rgb(234, 230, 245)' }

for (const mode of ['light', 'dark'] as const) {
  test(`${mode}: the selected, keyboard-active option of an opened Select takes the palette's selected-row fill`, async ({ page }) => {
    await page.goto(`/visual/index.html?fixture=select-open&mode=${mode}`)
    const option = page.locator('.ant-select-item-option-selected').first()
    await option.waitFor()
    await page.evaluate(() => document.fonts.ready)
    await expect(option).toHaveClass(/ant-select-item-option-active/)
    expect(await option.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(FILL[mode])
  })
}
