/**
 * A TIMELINE LABEL NEVER RUNS UNDER ITS DOT, MEASURED at a phone's width. An incident's reasoning trace labels its steps "step 1" to "step 4" with
 * `titleSpan: 3`; antd gives the label column 3/24 of the width, and in 342px that is narrower than the label, which then sat on the dot.
 *
 * The fixture (main.tsx `?fixture=timeline-labels`) is that timeline in a 342px box. At 390 and at 1240, the right edge of every label's text is
 * left of the dot, and the label is on one line.
 */
import { expect, test } from '@playwright/test'

for (const width of [390, 1240]) {
  test(`a label stays left of its dot, on one line · ${width}`, async ({ page }) => {
    await page.setViewportSize({ height: 600, width })
    await page.goto('/visual/index.html?fixture=timeline-labels')
    await page.locator('.ant-timeline-item-icon').first()
      .waitFor()
    await page.evaluate(() => document.fonts.ready)
    const rows = await page.locator('.ant-timeline-item').evaluateAll((items) => items.map((item) => {
      const label = item.querySelector('.ant-timeline-item-title span')!
      const range = document.createRange()
      range.selectNodeContents(label)
      const text = range.getBoundingClientRect()
      const dot = item.querySelector('.ant-timeline-item-icon')!.getBoundingClientRect()
      return { dotLeft: dot.left, lines: new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size, textRight: text.right }
    }))
    expect(rows).toHaveLength(4)
    for (const row of rows) {
      expect(row.textRight, 'the label ends before the dot starts').toBeLessThanOrEqual(row.dotLeft)
      expect(row.lines, 'one line').toBe(1)
    }
  })
}

/**
 * A LONG TITLE DOES NOT TAKE THE ROW. The title column grows to its longest title, so one of 80 characters used to leave the content a sliver
 * (or none) beside it. The column is capped at about 60% of the box, the title wraps inside it, and the dot and the content stay in the box.
 */
for (const width of [390, 1240]) {
  test(`one very long title leaves the dot and the content in view · ${width}`, async ({ page }) => {
    const box = width === 390 ? 342 : 900
    await page.setViewportSize({ height: 700, width })
    await page.goto(`/visual/index.html?fixture=timeline-long-title&width=${box}`)
    await page.locator('.ant-timeline-item-icon').first()
      .waitFor()
    await page.evaluate(() => document.fonts.ready)
    const outer = await page.getByTestId('box').boundingBox()
    const rows = await page.locator('.ant-timeline-item').evaluateAll((items) => items.map((item) => {
      const dot = item.querySelector('.ant-timeline-item-icon')!.getBoundingClientRect()
      const content = item.querySelector('.ant-timeline-item-content')!.getBoundingClientRect()
      const title = item.querySelector('.ant-timeline-item-title span')!.getBoundingClientRect()
      return { contentRight: content.right, contentWidth: content.width, dotLeft: dot.left, titleRight: title.right }
    }))
    expect(rows).toHaveLength(3)
    for (const row of rows) {
      expect(row.titleRight, 'the title ends before the dot').toBeLessThanOrEqual(row.dotLeft)
      expect(row.dotLeft - outer!.x, 'the title column is at most about 60% of the box').toBeLessThanOrEqual(outer!.width * 0.62)
      expect(row.contentWidth, 'the content has room to be read').toBeGreaterThan(outer!.width * 0.25)
      expect(row.contentRight, 'the content stays inside the box').toBeLessThanOrEqual(outer!.x + outer!.width + 1)
    }
  })
}
