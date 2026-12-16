/**
 * A Listy of bar rows with `ellipsis: true`: a long name is truncated, it does not hold its full width. At every card
 * width the bars stay inside the card and every row keeps its count label inside it (it was clipped, so rows showed a
 * bar with no number). Where the list lays out as a grid the name stays left of its track; where it is too narrow for
 * that the list stacks (name, bar, label) and each still fits. Measured in a real browser: jsdom does no grid.
 */
import { expect, test } from '@playwright/test'

for (const cardWidth of [420, 340, 260, 200, 160]) {
  test(`bar rows with a long ellipsized name fit a ${cardWidth}px card, labels visible`, async ({ page }) => {
    await page.setViewportSize({ height: 600, width: 900 })
    await page.goto(`/visual/index.html?fixture=list-bar-ellipsis&cardwidth=${cardWidth}`)
    await page.evaluate(() => document.fonts.ready)
    await expect(page.locator('.ant-list-item').first()).toBeVisible()
    await page.waitForTimeout(300)

    const got = await page.evaluate(() => {
      const card = document.querySelector('[data-testid=bars-card]')!.getBoundingClientRect()
      return {
        cardRight: card.right,
        pageScrollsSideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        rows: [...document.querySelectorAll('.ant-list-item')].map((row) => {
          const label = row.querySelector('[class*="barLabel"]')!.getBoundingClientRect()
          const track = row.querySelector('.ant-progress')!.getBoundingClientRect()
          const name = row.querySelector('[class*="metaTitle"]')!.getBoundingClientRect()
          return { labelRight: label.right, labelWidth: label.width, nameBottom: name.bottom, nameRight: name.right, trackBottom: track.bottom, trackLeft: track.left, trackRight: track.right, trackWidth: track.width }
        }),
        stacked: document.querySelector('.ant-list')!.className.includes('barStacked'),
      }
    })

    expect(got.rows).toHaveLength(3)
    for (const row of got.rows) {
      expect(row.labelRight).toBeLessThanOrEqual(got.cardRight + 1)
      expect(row.trackRight).toBeLessThanOrEqual(got.cardRight + 1)
      expect(row.nameRight).toBeLessThanOrEqual(got.cardRight + 1)
      expect(row.labelWidth).toBeGreaterThan(4)
      expect(row.trackWidth).toBeGreaterThanOrEqual(40)
      // Side by side: the name stays left of its track. Stacked: the bar sits under the name.
      if (got.stacked) {
        expect(row.trackBottom).toBeGreaterThan(row.nameBottom - 1)
      } else {
        expect(row.nameRight).toBeLessThanOrEqual(row.trackLeft + 1)
      }
    }
    expect(got.pageScrollsSideways).toBe(false)
  })
}
