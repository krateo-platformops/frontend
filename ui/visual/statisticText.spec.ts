/**
 * A STATISTIC WHOSE VALUE IS TEXT NEVER LEAVES ITS TILE, MEASURED at a phone's width. "In esecuzione" and "compositions" in two tiles
 * side by side ran 23 to 51px over the edge of the tile at 390.
 *
 * The fixture (main.tsx `?fixture=statistic-text`) is a row of two tiles with a text value and a tile with a number, in 342px.
 * A text value is smaller than the numeral, stays inside its tile, and wraps between words: no word is cut in the middle.
 * A number keeps the numeral size.
 */
import { expect, test } from '@playwright/test'

for (const mode of ['light', 'dark'] as const) {
  test(`a text value stays in its tile, whole words, smaller than the numeral · ${mode}`, async ({ page }) => {
    await page.setViewportSize({ height: 600, width: 390 })
    await page.goto(`/visual/index.html?fixture=statistic-text&mode=${mode}`)
    await page.getByTestId('number').locator('.ant-statistic-content')
      .waitFor()
    await page.evaluate(() => document.fonts.ready)
    const read = (id: string) => page.getByTestId(id).evaluate((tile) => {
      const content = tile.querySelector('.ant-statistic-content')!
      const box = tile.getBoundingClientRect()
      const text = content.getBoundingClientRect()
      const range = document.createRange()
      range.selectNodeContents(content)
      const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)))
      const node = [...content.querySelectorAll('*'), content].flatMap((element) => [...element.childNodes]).find((child) => child.nodeType === 3 && /\S/.test(child.textContent ?? ''))!
      // A word broken in the middle has a box on two lines: each word must be one box.
      const broken = [...node.textContent!.matchAll(/\S+/g)].filter((word) => {
        const part = document.createRange()
        part.setStart(node, word.index)
        part.setEnd(node, word.index + word[0].length)
        return new Set([...part.getClientRects()].map((rect) => Math.round(rect.top))).size > 1
      }).length
      return { broken, fontSize: parseFloat(getComputedStyle(content).fontSize), lines: lines.size, over: Math.max(0, range.getBoundingClientRect().right - box.right, text.right - box.right) }
    })
    const [first, second, number] = await Promise.all([read('text-a'), read('text-b'), read('number')])
    for (const got of [first, second]) {
      expect(got.over, 'nothing past the tile edge').toBeLessThanOrEqual(0.5)
      expect(got.fontSize, 'smaller than the numeral').toBeLessThan(number.fontSize)
      expect(got.broken, 'no word is cut in the middle').toBe(0)
    }
    expect(first.lines, 'a short phrase breaks between its words').toBeLessThanOrEqual(2)
  })
}

for (const [lang, text] of [['en', '1,495'], ['it', '1.495']] as const) {
  test(`a figure from 1,000 up reads ${text} in ${lang}, at 390`, async ({ page }) => {
    await page.setViewportSize({ height: 600, width: 390 })
    await page.goto(`/visual/index.html?fixture=statistic-text&lang=${lang}`)
    await expect(page.getByTestId('number').locator('.ant-statistic-content')).toHaveText(text)
  })
}
