/**
 * A STATS STRIP VALUE WIDER THAN ITS TILE, MEASURED (portal review at 390: "In esecuzione", the big numeral of a tile, passed the
 * tile's edge). The fixture (main.tsx `?fixture=list-stat-wide-value`) is a strip of two tiles in a phone-width column;
 * every value must lie inside its tile, wrapping when it has to.
 */
import { expect, test } from '@playwright/test'

test('a value wider than its tile wraps inside it', async ({ page }) => {
  await page.goto('/visual/index.html?fixture=list-stat-wide-value&mode=light')
  await page.getByTestId('strip').locator('.ant-statistic-content').first()
    .waitFor()
  const past = await page.getByTestId('strip').evaluate((strip) => [...strip.querySelectorAll('.ant-statistic-content')].map((value) => {
    const tile = value.closest('.ant-card')!.getBoundingClientRect()
    const box = value.getBoundingClientRect()
    return { inside: box.right <= tile.right + 0.5 && box.left >= tile.left - 0.5, scrolls: value.scrollWidth > value.clientWidth + 1 }
  }))
  expect(past).toEqual([{ inside: true, scrolls: false }, { inside: true, scrolls: false }])
})
