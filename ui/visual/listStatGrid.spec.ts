import { expect, test } from '@playwright/test'

/**
 * STATISTIC TILES INSIDE AN antd `grid` STAND EQUALLY HIGH PER ROW. A tile with no caption, and a tile whose caption wraps onto two
 * lines, sit beside tiles with one line: in each row of tiles every tile is as high as the tallest, and the tile with no caption
 * really is the shortest by its own content (or the case proves nothing). At a desktop and at a phone width; the pictures are kept.
 */
for (const width of [976, 358]) {
  test(`every tile is as high as the tallest of its row · ${width}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ height: 1000, width: width + 32 })
    await page.goto(`/visual/index.html?fixture=list-stat-grid&width=${width}&mode=light`)
    await page.getByTestId('grid').locator('.ant-statistic')
      .first()
      .waitFor()
    await page.evaluate(() => document.fonts.ready)
    const tiles = await page.getByTestId('grid').evaluate((host) => [...host.querySelectorAll('.ant-col')].map((col) => {
      const card = col.querySelector('.ant-card')!.getBoundingClientRect()
      const own = col.querySelector('.ant-card-body')!
      const content = [...own.children].reduce((sum, child) => sum + child.getBoundingClientRect().height, 0)
      return { card: card.height, content, top: Math.round(col.getBoundingClientRect().top) }
    }))
    const rows = new Map<number, typeof tiles>()
    for (const tile of tiles) { rows.set(tile.top, [...(rows.get(tile.top) ?? []), tile]) }
    expect(tiles).toHaveLength(6)
    const uneven = [...rows.values()].filter((row) => Math.max(...row.map((tile) => tile.content)) > Math.min(...row.map((tile) => tile.content)) + 4)
    expect(uneven.length, 'a row whose tiles need different heights').toBeGreaterThan(0)
    for (const row of rows.values()) {
      expect(Math.max(...row.map((tile) => tile.card)) - Math.min(...row.map((tile) => tile.card)), 'tile heights in one row').toBeLessThanOrEqual(0.5)
    }
    await page.screenshot({ fullPage: true, path: testInfo.outputPath(`list-stat-grid-${width}.png`) })
  })
}
