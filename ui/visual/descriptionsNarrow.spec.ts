/**
 * Descriptions with `column: 4`: the widget uses fewer columns when ITS OWN container is narrow, down to one, and a
 * wide container keeps all four. Before, a 390px container kept four columns and broke values letter by letter.
 * The width is the container's, so the Card case (a narrow box on a wide screen) is checked on a wide viewport.
 */
import { expect, test } from '@playwright/test'

const cases = [
  { bordered: false, card: false, columns: 4, width: 1100 },
  { bordered: false, card: false, columns: 2, width: 520 },
  { bordered: false, card: false, columns: 1, width: 390 },
  { bordered: true, card: false, columns: 1, width: 390 },
  { bordered: false, card: true, columns: 1, width: 320 },
]

for (const { bordered, card, columns, width } of cases) {
  test(`column: 4 in a ${width}px container${bordered ? ' (bordered)' : ''}${card ? ' (in a card)' : ''} uses ${columns} column(s)`, async ({ page }) => {
    await page.setViewportSize({ height: 900, width: 1280 })
    await page.goto(`/visual/index.html?fixture=descriptions-narrow&width=${width}&bordered=${bordered ? 1 : 0}&card=${card ? 1 : 0}`)
    await page.evaluate(() => document.fonts.ready)
    await expect(page.locator('.ant-descriptions')).toBeVisible()
    await page.waitForTimeout(300)

    const got = await page.evaluate(() => {
      const root = document.querySelector('.ant-descriptions')!
      const rowCells = [...root.querySelectorAll('tr')].map((row) => row.querySelectorAll('td, th').length)
      const values = [...root.querySelectorAll('.ant-descriptions-item-content')].map((el) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size
        return { lines, text: el.textContent ?? '', width: el.getBoundingClientRect().width }
      })
      return { right: root.getBoundingClientRect().right, rootLeft: root.getBoundingClientRect().left, rowCells, values }
    })

    // The most items one row holds (a label and a value each, for the bordered layout; one cell per item otherwise).
    const perRow = Math.max(...got.rowCells) / (bordered ? 2 : 1)
    expect(perRow).toBeLessThanOrEqual(columns)
    if (columns === 1) { expect(perRow).toBe(1) }
    // In one column, the date and the long name are not squeezed into a column of a few letters: each has the room of several words,
    // and the date reads on at most two lines (before, "13 / No / v, / 10: / 32").
    expect(got.right - got.rootLeft).toBeLessThanOrEqual(width + 1)
    if (columns > 1) { return }
    const long = got.values.filter((value) => value.text.length > 8)
    expect(long.length).toBeGreaterThan(1)
    for (const value of long) { expect(value.width).toBeGreaterThan(100) }
    expect(Math.max(...got.values.filter((value) => /\d{2}:\d{2}/.test(value.text)).map((value) => value.lines))).toBeLessThanOrEqual(2)
  })
}
