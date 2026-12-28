/**
 * THE DETAIL LINE OF A LISTY ROW, measured in a real browser (`subSecondaryPlacement: detail`, ui/src/widgets/List).
 *
 * The fixture (main.tsx `?fixture=list-detail-line&width=370`) draws a side card with a row whose message is long and which has a detail line,
 * and a plain row. The date is on the title's line; the message and the detail line run to the row's edge (not to the width the date leaves);
 * the detail line is smaller than the message and starts with an arrow.
 */
import { expect, test } from '@playwright/test'

for (const mode of ['light', 'dark'] as const) {
  test(`the date is on the title line and the text runs to the row's edge · ${mode}`, async ({ page }) => {
    await page.goto(`/visual/index.html?fixture=list-detail-line&width=370&mode=${mode}`)
    await page.evaluate(() => document.fonts.ready)
    const row = page.getByTestId('card').locator('.ant-list-item').first()
    const box = await row.evaluate((node) => {
      const rect = (el: Element) => el.getBoundingClientRect()
      const description = node.querySelector('[class*="metaDescription"]')!
      const range = document.createRange()
      // the message is the text before the detail line
      range.selectNodeContents(description.firstChild!)
      const message = range.getBoundingClientRect()
      const [title, date, detail, line] = ['titleText', 'stateText', 'detailLine', 'detailText'].map((name) => node.querySelector(`[class*="${name}"]`)!)
      const own = getComputedStyle(description)
      return {
        date: { h: rect(date).height, right: rect(date).right, x: rect(date).x, y: rect(date).y },
        detail: { color: getComputedStyle(line).color, h: rect(detail).height, size: parseFloat(getComputedStyle(detail).fontSize), width: rect(detail).width, y: rect(detail).y },
        message: { bottom: message.bottom, color: own.color, size: parseFloat(own.fontSize), width: message.width },
        row: { width: rect(node).width },
        title: { h: rect(title).height, x: rect(title).x, y: rect(title).y },
      }
    })
    expect(Math.abs((box.date.y + box.date.h / 2) - (box.title.y + box.title.h / 2)), 'the date is on the title line').toBeLessThan(12)
    expect(box.date.x, 'the date is after the title').toBeGreaterThan(box.title.x + 20)
    expect(box.message.width, 'the message runs to the row\'s edge, not to the width the date leaves').toBeGreaterThan(box.row.width - 60)
    expect(box.detail.y, 'the detail line is under the message').toBeGreaterThanOrEqual(box.message.bottom - 1)
    expect(box.detail.width, 'the detail line runs to the row\'s edge').toBeGreaterThan(box.row.width - 60)
    expect(box.detail.size, 'the detail line is smaller than the message').toBeLessThan(box.message.size)
    expect(box.detail.color, 'the detail line is in the message\'s own ink, never paler').toBe(box.message.color)
  })

  test(`a word that does not break stays inside the row · ${mode}`, async ({ page }) => {
    await page.goto(`/visual/index.html?fixture=list-detail-line&width=370&mode=${mode}`)
    await page.evaluate(() => document.fonts.ready)
    const row = page.getByTestId('card').locator('.ant-list-item').nth(2)
    const over = await row.evaluate((node) => {
      const edge = node.getBoundingClientRect().right
      const range = document.createRange()
      range.selectNodeContents(node.querySelector('[class*="metaDescription"]')!.firstChild!)
      return range.getBoundingClientRect().right - edge
    })
    expect(over, 'the message does not run past the row\'s edge').toBeLessThanOrEqual(1)
  })

  test(`a row with no detail text is laid out like the others: its date is on the title line · ${mode}`, async ({ page }) => {
    await page.goto(`/visual/index.html?fixture=list-detail-line&width=370&mode=${mode}`)
    await page.evaluate(() => document.fonts.ready)
    const row = page.getByTestId('card').locator('.ant-list-item').nth(1)
    const [title, date] = [await row.locator('[class*="titleText"]').boundingBox(), await row.locator('[class*="stateText"]').boundingBox()]
    expect(Math.abs((date!.y + date!.height / 2) - (title!.y + title!.height / 2)), 'the date is on the title line').toBeLessThan(12)
  })
}
