/**
 * THE FOCUS RING ON A SORTABLE COLUMN HEADER, in a real browser (WCAG 2.4.7, 1.4.11). antd takes the outline off that header and only
 * recolours its title; ui/index.css gives it the portal's ring, drawn inward so that the table's scroll box cannot cut it off.
 *
 * The fixture is `?fixture=table-export-scroll`: a table wider than its box, so the first header touches the box's left edge. The picture
 * itself is read, not only the computed style: the ring's colour is on all four sides of the header.
 */
import { expect, test } from '@playwright/test'

import { contrast, primary, ringOf } from './focusHarness'

for (const mode of ['light', 'dark'] as const) {
  test(`Tab puts the portal's ring on a sortable header, whole inside the table's scroll box · ${mode}`, async ({ page }) => {
    await page.setViewportSize({ height: 700, width: 1000 })
    await page.goto(`/visual/index.html?fixture=table-export-scroll&width=600&mode=${mode}`)
    const table = page.getByTestId('plain')
    await table.locator('tbody tr.ant-table-row').first()
      .waitFor()
    await page.evaluate(() => document.fonts.ready)

    const header = table.locator('thead th.ant-table-column-has-sorters').first()
    await page.keyboard.press('Tab')
    await expect(header, 'the first Tab stop is the first header').toBeFocused()
    const ring = await primary(page)
    await expect.poll(() => ringOf(header), 'the portal’s ring, inward').toEqual({ color: ring, offset: '-2px', style: 'solid', width: '2px' })
    const ground = await header.evaluate((element) => getComputedStyle(element).backgroundColor)
    expect(contrast(ring, ground), `the ring on the header ${ground}`).toBeGreaterThanOrEqual(3)

    // antd moves every property of this header over 0.3 s: the picture is read once it has settled.
    await page.waitForTimeout(500)
    const box = (await header.boundingBox())!
    const picture = (await page.screenshot()).toString('base64')
    const sides = await page.evaluate(async ({ data, height, left, top, width }) => {
      const image = new Image()
      image.src = `data:image/png;base64,${data}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const context = canvas.getContext('2d')!
      context.drawImage(image, 0, 0)
      const at = (across: number, down: number) => `rgb(${[...context.getImageData(Math.round(across), Math.round(down), 1, 1).data].slice(0, 3).join(', ')})`
      const [middle, centre] = [left + width / 2, top + height / 2]
      return { bottom: at(middle, top + height - 2), left: at(left + 1, centre), right: at(left + width - 2, centre), top: at(middle, top + 1) }
    }, { data: picture, height: box.height, left: box.x, top: box.y, width: box.width })
    expect(sides, 'the ring is painted on every side').toEqual({ bottom: ring, left: ring, right: ring, top: ring })
  })

  test(`a mouse click on a sortable header paints no ring · ${mode}`, async ({ page }) => {
    await page.goto(`/visual/index.html?fixture=table-export-scroll&width=600&mode=${mode}`)
    const header = page.getByTestId('plain').locator('thead th.ant-table-column-has-sorters')
      .first()
    await header.click()
    expect((await ringOf(header)).style).toBe('none')
  })
}
