/**
 * "BORDERLESS" MEANS NO FRAME, MEASURED. A Listy statistic tile with `tileVariant: borderless` (a strip that sits in a Card already) and a
 * Card with `variant: borderless` still had a faint frame: antd draws the theme's tertiary shadow around any card without a border.
 *
 * The fixture (main.tsx `?fixture=borderless-frame`) has both. Wanted: no border and no shadow on either, and, as a control, the same
 * tile outlined keeps its border.
 */
import { expect, test } from '@playwright/test'

for (const mode of ['light', 'dark'] as const) {
  test(`borderless tiles and cards draw no border and no shadow · ${mode}`, async ({ page }) => {
    await page.goto(`/visual/index.html?fixture=borderless-frame&mode=${mode}`)
    await page.getByTestId('tile').waitFor()
    const frame = (id: string) => page.getByTestId(id).evaluate((root) => {
      const card = root.querySelector('.ant-card')!
      const style = getComputedStyle(card)
      return { border: style.borderTopWidth, shadow: style.boxShadow }
    })
    const frames = await Promise.all(['tile', 'card'].map(async (id) => ({ got: await frame(id), id })))
    for (const { got, id } of frames) {
      expect(got.shadow, `${id}: no shadow`).toBe('none')
      expect(got.border, `${id}: no border`).toBe('0px')
    }
    expect((await frame('outlined')).border, 'control: an outlined tile keeps its border').toBe('1px')
  })
}
