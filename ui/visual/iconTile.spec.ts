/**
 * THE ICON TILE, MEASURED. The tile of a result page is the tile of the portal's cards, drawn once (components/IconTile): twice the
 * size, and the same tint, radius and absence of a border. (jsdom has no layout, so this is the browser's answer.)
 */
import { expect, test } from '@playwright/test'

test('the result page tile is the card tile at twice the size, with the same tint and radius and no border', async ({ page }) => {
  await page.setViewportSize({ height: 400, width: 1200 })
  await page.goto('/visual/index.html?fixture=icon-tile&mode=light')
  const small = page.locator('[data-testid=row-warning] [data-testid=icon-tile]')
  const large = page.locator('[data-testid=page-warning] [data-testid=icon-tile]')
  await small.waitFor()
  const look = (tile: typeof small) => tile.evaluate((el) => {
    const css = getComputedStyle(el)
    const box = el.getBoundingClientRect()
    return { background: css.backgroundColor, border: css.borderTopWidth, color: css.color, height: box.height, radius: css.borderTopLeftRadius, width: box.width }
  })
  const card = await look(small)
  const result = await look(large)
  expect(result.width).toBeCloseTo(card.width * 2, 1)
  expect(result.height).toBeCloseTo(card.height * 2, 1)
  expect(result.background).toBe(card.background)
  expect(result.color).toBe(card.color)
  expect(result.radius).toBe(card.radius)
  expect(result.border).toBe('0px')
  expect(card.border).toBe('0px')
})
