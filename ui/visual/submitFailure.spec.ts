/**
 * The failed-submit alert: what the form says ("Your values are kept.") is a line of its own under the server's text, which
 * is shown as it came and may end with no full stop.
 */
import { expect, test } from '@playwright/test'

for (const width of [1240, 390]) {
  test(`the kept sentence sits under the server's text in ${width}px`, async ({ page }) => {
    await page.setViewportSize({ height: 900, width: 1280 })
    await page.goto(`/visual/index.html?fixture=submit-failure&width=${width}`)
    await page.evaluate(() => document.fonts.ready)
    const lines = page.getByRole('alert').locator('p')
    await expect(lines).toHaveCount(2)
    const [advice, kept] = await Promise.all([lines.nth(0).boundingBox(), lines.nth(1).boundingBox()])
    expect(kept!.y).toBeGreaterThanOrEqual(advice!.y + advice!.height - 1)
  })
}
