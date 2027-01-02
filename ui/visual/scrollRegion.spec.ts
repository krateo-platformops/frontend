/**
 * A CODE BLOCK THAT SCROLLS, BY KEYBOARD, in a real browser (WCAG 2.1.1): Tab stops on it, the arrow keys scroll it, its ring is not cut off
 * by the panel round it; a block that fits is passed over. jsdom has no layout, so it cannot tell the two apart.
 */
import { expect, test } from '@playwright/test'

import { primary, ringOf } from './focusHarness'

for (const mode of ['light', 'dark'] as const) {
  test(`Tab stops on the code block that scrolls and passes over the one that fits · ${mode}`, async ({ page }) => {
    await page.goto(`/visual/index.html?fixture=scroll-region&mode=${mode}`)
    await page.evaluate(() => document.fonts.ready)
    await page.getByRole('button', { name: 'First' }).focus()

    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Between' }), 'the short block is no tab stop').toBeFocused()
    await expect(page.getByRole('region', { name: 'Short' })).toHaveCount(0)

    await page.keyboard.press('Tab')
    const block = page.getByRole('region', { name: 'Long' })
    await expect(block).toHaveCount(1)
    await expect(block).toBeFocused()
    expect(await ringOf(block), 'the portal’s ring, drawn inside the block').toEqual({ color: await primary(page), offset: '-2px', style: 'solid', width: '2px' })

    await page.keyboard.press('ArrowDown')
    await expect.poll(() => block.evaluate((element) => element.scrollTop), 'the arrow key scrolls it').toBeGreaterThan(0)

    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Last' }), 'one stop, not one per nested box').toBeFocused()
  })
}
