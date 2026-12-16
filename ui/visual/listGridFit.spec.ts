/**
 * A CARD GRID NEVER HAS MORE COLUMNS THAN ENTRIES, MEASURED. One open issue on the dashboard filled half a card and left the other half
 * empty; two firing alerts left a third of the row empty.
 *
 * The fixture (main.tsx `?fixture=list-grid-fit&count=<n>`) is a three-column List of cards with n entries. At 1240: one entry is as wide as the
 * grid, two split it, three are a third each; at 390 every count is one column, the whole width.
 */
import { expect, test, type Page } from '@playwright/test'

const widths = (count: number, viewport: number) => async ({ page }: { page: Page }) => {
  await page.setViewportSize({ height: 800, width: viewport })
  await page.goto(`/visual/index.html?fixture=list-grid-fit&count=${count}&mode=light`)
  await page.getByTestId('grid').waitFor()
  return page.getByTestId('grid').evaluate((grid) => {
    const list = grid.querySelector('.ant-list')!.getBoundingClientRect()
    const cards = [...grid.querySelectorAll('.ant-list-item')].map((card) => card.getBoundingClientRect())
    return { cards: cards.map((box) => ({ left: Math.round(box.left - list.left), width: Math.round(box.width) })), list: Math.round(list.width) }
  })
}

for (const count of [1, 2, 3, 4]) {
  test(`1240px: ${count} entries fill the row in ${Math.min(count, 3)} columns`, async ({ page }) => {
    const got = await widths(count, 1240)({ page })
    const columns = Math.min(count, 3)
    const first = got.cards.slice(0, columns)
    expect(first.reduce((sum, card) => sum + card.width, 0) + (columns - 1) * 16, 'the first row spans the whole grid').toBeGreaterThanOrEqual(got.list - 2)
    expect(Math.max(...first.map((card) => card.width)) - Math.min(...first.map((card) => card.width)), 'columns are equal').toBeLessThanOrEqual(2)
    expect(got.cards.filter((card) => card.left === 0), 'rows').toHaveLength(Math.ceil(count / columns))
  })
}

for (const count of [1, 3]) {
  test(`390px: ${count} entries are one column, the whole width`, async ({ page }) => {
    const got = await widths(count, 390)({ page })
    for (const card of got.cards) { expect(card.width).toBeGreaterThanOrEqual(got.list - 2) }
  })
}
