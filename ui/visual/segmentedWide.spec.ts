import { expect, test } from '@playwright/test'

/**
 * A Segmented whose labels are wider than its card, on a phone: it scrolls inside its own box (the box has overflow-x auto, and is not wider than
 * the card's content), the chosen segment is in view in that box, and the page itself has no sideways scroll. Measured in a real browser.
 */
for (const width of [358, 1240]) {
  test(`a row of long labels stays inside its card · ${width}`, async ({ page }) => {
    await page.setViewportSize({ height: 700, width: width + 32 })
    await page.goto(`/visual/index.html?fixture=segmented-wide&width=${width}&mode=light`)
    await expect(page.getByTestId('card')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const card = (await page.getByTestId('card').boundingBox())!
    const track = page.locator('.ant-segmented').first()
    const scroller = track.locator('xpath=..')
    const box = (await scroller.boundingBox())!
    expect(box.x + box.width, 'the row ends inside the card').toBeLessThanOrEqual(card.x + card.width + 1)
    const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(pageOverflow, 'the page does not scroll sideways').toBeLessThanOrEqual(0)
    const selected = (await page.locator('.ant-segmented-item-selected').boundingBox())!
    expect(selected.x, 'the chosen segment is in view (left)').toBeGreaterThanOrEqual(box.x - 1)
    expect(selected.x + selected.width, 'the chosen segment is in view (right)').toBeLessThanOrEqual(box.x + box.width + 1)
    if (width === 358) {
      expect(await scroller.evaluate((element) => getComputedStyle(element).overflowX), 'it scrolls inside its own box').toBe('auto')
      expect(await scroller.evaluate((element) => element.scrollWidth > element.clientWidth), 'the labels are wider than the box').toBe(true)
    }
  })
}
