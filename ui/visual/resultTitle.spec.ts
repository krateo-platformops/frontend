/**
 * A RESULT'S TITLE IN THE DISPLAY FACE, MEASURED. The wider face and a long title must wrap inside the column (a card on a phone), never push it
 * wider: neither the title nor the column scrolls sideways. (jsdom has no layout, so this is the browser's answer.)
 */
import { expect, test } from '@playwright/test'

for (const id of ['plain', 'in-card']) {
  test(`a long result title wraps inside its column at 390 (${id})`, async ({ page }) => {
    await page.setViewportSize({ height: 900, width: 390 })
    await page.goto('/visual/index.html?fixture=result-title&width=390&mode=light')
    const column = page.locator(`[data-testid=${id}]`)
    await column.locator('.ant-result-title').waitFor()
    await page.evaluate(() => document.fonts.ready)
    const measured = await column.evaluate((el) => {
      const title = el.querySelector('.ant-result-title')!.getBoundingClientRect()
      const box = el.getBoundingClientRect()
      return { columnScrolls: el.scrollWidth > el.clientWidth, titleLeft: title.left - box.left, titleRight: box.right - title.right }
    })
    expect(measured.columnScrolls).toBe(false)
    expect(measured.titleLeft).toBeGreaterThanOrEqual(0)
    expect(measured.titleRight).toBeGreaterThanOrEqual(0)
  })
}
