/**
 * A column with `timeZoneToggle`: the header lays out at ANY width, in the portal's own theme. A narrow column used to
 * keep the switch and hide the title ("Local" and nothing else). Now the switch wraps under the title: at every width
 * the column keeps its width, the title is visible, the switch lies inside its header cell, and the two never overlap.
 */
import { expect, test } from '@playwright/test'

for (const width of [260, 160, 110, 80, 56]) {
  test(`time-zone header at a ${width}px column`, async ({ page }) => {
    await page.setViewportSize({ height: 600, width: 900 })
    await page.goto(`/visual/index.html?fixture=table-time-zone&colwidth=${width}`)
    await page.evaluate(() => document.fonts.ready)
    await expect(page.locator('thead th').nth(1)).toBeVisible()
    await page.waitForTimeout(300)

    const got = await page.evaluate(() => {
      const box = (element: Element | null) => {
        if (!element) { return null }
        const { bottom, left, right, top } = element.getBoundingClientRect()
        return { bottom, left, right, top }
      }
      const [, cell] = document.querySelectorAll('thead th')
      return {
        button: box(cell.querySelector('button')),
        cell: box(cell),
        title: box(cell.querySelector('.ant-table-column-title')),
        titleText: cell.querySelector('.ant-table-column-title')?.textContent,
      }
    })

    expect(got.titleText).toBe('Time')
    // The column keeps the width it was given: the switch wraps under the title instead of forcing the column wider
    // (before, a 56px or 80px column was drawn 97px wide, as wide as title and switch side by side).
    expect(got.cell!.right - got.cell!.left).toBeLessThanOrEqual(width + 1)
    expect(got.title && got.title.right - got.title.left).toBeGreaterThan(8)
    // The switch is inside its header cell, and not on top of the title.
    expect(got.button!.left).toBeGreaterThanOrEqual(got.cell!.left - 1)
    expect(got.button!.right).toBeLessThanOrEqual(got.cell!.right + 1)
    const overlaps = got.button!.left < got.title!.right && got.button!.right > got.title!.left && got.button!.top < got.title!.bottom && got.button!.bottom > got.title!.top
    expect(overlaps).toBe(false)
  })
}
