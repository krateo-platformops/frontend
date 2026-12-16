/**
 * A CARD HEADER WRAPS THE EXTRA, NOT THE TITLE, measured in a real browser (a longer Italian eyebrow title was cut to
 * "THROUGHPUT DI RICONCILI…" because the `extra` took the room).
 *
 * The fixture (main.tsx `?fixture=card-header&width=340`) draws a Card whose title and extra do not fit on one line, and one
 * whose do. In the first the title is read whole (not truncated) and the extra sits on a row under it; in the second they
 * stay on one row, the extra at the trailing edge.
 */
import { expect, test } from '@playwright/test'

for (const mode of ['light', 'dark'] as const) {
  test(`a long title is read in full and the extra drops under it · ${mode}`, async ({ page }) => {
    await page.goto(`/visual/index.html?fixture=card-header&width=340&mode=${mode}`)
    await page.evaluate(() => document.fonts.ready)
    const card = page.getByTestId('long')
    const title = card.locator('.ant-card-head-title')
    const text = title.locator('div > div').first()
    const truncated = await text.evaluate((node) => node.scrollWidth > node.clientWidth)
    expect(truncated, 'the title is not cut with an ellipsis').toBe(false)
    const [titleBox, extraBox] = [await title.boundingBox(), await card.locator('.ant-card-extra').boundingBox()]
    expect(extraBox!.y, 'the extra is on a row under the title').toBeGreaterThanOrEqual(titleBox!.y + titleBox!.height - 1)
  })

  test(`a header that fits keeps the title and the extra on one row · ${mode}`, async ({ page }) => {
    await page.goto(`/visual/index.html?fixture=card-header&width=340&mode=${mode}`)
    await page.evaluate(() => document.fonts.ready)
    const card = page.getByTestId('short')
    const [titleBox, extraBox, cardBox] = [await card.locator('.ant-card-head-title').boundingBox(), await card.locator('.ant-card-extra').boundingBox(), await card.boundingBox()]
    expect(Math.abs(extraBox!.y - titleBox!.y), 'one row').toBeLessThan(12)
    const text = await card.locator('.ant-card-extra').evaluate((node) => {
      const range = document.createRange()
      range.selectNodeContents(node)
      return range.getBoundingClientRect().right
    })
    expect(text, 'the extra text at the trailing edge').toBeGreaterThan(cardBox!.x + cardBox!.width - 40)
    expect(extraBox!.width, 'the extra is as wide as its content, not the row').toBeLessThan(80)
  })

  test(`two things in the extra are centred on one line with a gap between them · ${mode}`, async ({ page }) => {
    await page.goto(`/visual/index.html?fixture=card-header&width=420&mode=${mode}`)
    await page.evaluate(() => document.fonts.ready)
    const extra = page.getByTestId('pair').locator('.ant-card-extra')
    const button = await extra.locator('button').boundingBox()
    // The text is a bare text node: its box is the range's.
    const text = await extra.evaluate((node) => {
      const range = document.createRange()
      range.selectNodeContents(node.firstChild!)
      const { bottom, right, top } = range.getBoundingClientRect()
      return { bottom, right, top }
    })
    expect(button!.x - text.right, 'a gap between the text and the button').toBeGreaterThanOrEqual(4)
    expect(Math.abs((text.top + text.bottom) / 2 - (button!.y + button!.height / 2)), 'centred on one line').toBeLessThanOrEqual(1)
  })
}
