import { expect, type Page, test } from '@playwright/test'

/**
 * The Table's row layout on a phone, measured in a real browser (jsdom lays nothing out). Two rules:
 * - a stacked line ("Updated: …") never ends beyond the right edge of what can be seen, also when another column that is not stacked
 *   makes the table scroll sideways: it wraps;
 * - a stacked part is never wider than the column it stacks under: it wraps (an address after its slashes and dots);
 * - a table whose action buttons fold into the menu never cuts the row's name off: no name text ends under the pinned column.
 * Measured, not photographed: there is no baseline picture to keep.
 */
const open = async (page: Page, fixture: string, width: number) => {
  await page.setViewportSize({ height: 700, width: width + 32 })
  await page.goto(`/visual/index.html?fixture=${fixture}&width=${width}&mode=light`)
  await expect(page.getByTestId('box')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

test('stacked lines end left of the pinned actions column, longest texts · 390', async ({ page }) => {
  await open(page, 'table-row-stack-pinned', 390)
  const pinnedCell = page.locator('td').filter({ has: page.locator('[class*="ant-dropdown-trigger"], button') }).first()
  const pinned = (await pinnedCell.boundingBox())!
  const rights = await page.locator('[class*="stackedPart"]').evaluateAll((parts) => parts.map((part) => part.getBoundingClientRect().right))
  expect(rights.length, 'the columns are stacked at 390').toBeGreaterThan(0)
  for (const right of rights) {
    expect(right).toBeLessThanOrEqual(pinned.x + 1)
  }
  const overflowing = await page.locator('[class*="stackedPart"]').evaluateAll((parts) => parts.filter((part) => part.scrollWidth > part.clientWidth + 1).length)
  expect(overflowing, 'no stacked text is wider than its own box').toBe(0)
})

test('a stacked part is never wider than the column it stacks under · 390', async ({ page }) => {
  await open(page, 'table-row-stack-column', 390)
  const parts = await page.locator('[class*="stackedPart"]:not([class*="stackedParts"])').evaluateAll((all) => all.map((part) => {
    const cell = part.closest('td')!.getBoundingClientRect()
    return { cellRight: cell.right, right: part.getBoundingClientRect().right, scroll: part.scrollWidth - part.clientWidth }
  }))
  expect(parts.length, 'the columns are stacked at 390').toBe(2)
  for (const part of parts) {
    expect(part.right).toBeLessThanOrEqual(part.cellRight + 1)
    expect(part.scroll).toBeLessThanOrEqual(1)
  }
})

for (const width of [390, 1240]) {
  test(`stacked lines end inside the visible edge · ${width}`, async ({ page }) => {
    await open(page, 'table-row-stack', width)
    const box = (await page.getByTestId('box').boundingBox())!
    const rights = await page.locator('[class*="stackedPart"]').evaluateAll((parts) => parts.map((part) => part.getBoundingClientRect().right))
    if (width === 390) {
      expect(rights.length, 'the columns are stacked at 390').toBeGreaterThan(0)
    }
    for (const right of rights) {
      expect(right).toBeLessThanOrEqual(box.x + box.width + 1)
    }
  })

  test(`a folded action column never cuts the name off · ${width}`, async ({ page }) => {
    await open(page, 'table-row-inline', width)
    const pinnedCell = page.locator('td').filter({ has: page.locator('button, [class*="ant-dropdown-trigger"]') }).first()
    const pinned = await pinnedCell.boundingBox()
    const names = await page.locator('td', { hasText: /^(storefront|payments-api-eu-west-1-blue|billing)$/ }).evaluateAll((cells) => cells.map((cell) => {
      const range = document.createRange()
      range.selectNodeContents(cell)
      return range.getBoundingClientRect().right
    }))
    expect(names.length).toBe(3)
    expect(pinned).not.toBeNull()
    for (const right of names) {
      expect(right).toBeLessThanOrEqual(pinned!.x + 1)
    }
  })
}
