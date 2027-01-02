/**
 * THE SMALL CONTROLS OF A TABLE ARE BIG ENOUGH FOR A POINTER (WCAG 2.5.8, 24 by 24 px): the Export button, a row's "…" and the handle that
 * resizes a column, in English and Italian. Bigger, they make no row taller, and the sort arrow under a handle still sorts.
 */
import { expect, type Page, test } from '@playwright/test'

const open = async (page: Page, width: number, lang: 'en' | 'it') => {
  await page.setViewportSize({ height: 700, width: 1440 })
  await page.goto(`/visual/index.html?fixture=table-export-scroll&width=${width}&mode=light&lang=${lang}&resizable=1`)
  await page.getByTestId('with-actions').locator('tbody tr.ant-table-row')
    .first()
    .waitFor()
  await page.evaluate(() => document.fonts.ready)
}

for (const width of [1240, 820, 390]) {
  for (const lang of ['en', 'it'] as const) {
    test(`${width}px ${lang}: every control of the table is at least 24 by 24`, async ({ page }) => {
      await open(page, width, lang)
      const controls = await page.locator('.ant-table button, .ant-table [role="separator"]').evaluateAll((all) => all.map((element) => {
        const box = element.getBoundingClientRect()
        return { height: box.height, name: element.getAttribute('aria-label'), width: box.width }
      }))
      // two Export buttons, three rows' menus, six handles in each of the two tables
      expect(controls).toHaveLength(17)
      expect(controls.filter((control) => control.height < 24 || control.width < 24)).toEqual([])
    })
  }
}

test('a row with the "…" is as tall as a row without it', async ({ page }) => {
  await open(page, 1240, 'en')
  const heightOf = (id: string) => page.getByTestId(id).locator('tbody tr.ant-table-row')
    .first()
    .evaluate((row) => row.getBoundingClientRect().height)
  expect(Math.abs(await heightOf('with-actions') - await heightOf('plain'))).toBeLessThanOrEqual(0.5)
})

test('over the title a handle drags the edge and a press sorts; at the edge a press does neither', async ({ page }) => {
  await open(page, 1240, 'en')
  const header = page.getByTestId('plain').locator('thead th')
    .first()
  const handle = header.getByRole('separator')
  const at = async (fromEdge: number) => {
    const box = (await handle.boundingBox())!
    return { x: box.x + box.width - fromEdge, y: box.y + box.height / 2 }
  }
  const widthOf = async () => (await header.boundingBox())!.width

  const arrow = await at(16)
  await page.mouse.click(arrow.x, arrow.y)
  await expect(header).toHaveAttribute('aria-sort', 'ascending')
  const edge = await at(3)
  await page.mouse.click(edge.x, edge.y)
  await expect(header).toHaveAttribute('aria-sort', 'ascending')

  const before = await widthOf()
  const from = await at(16)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 60, from.y, { steps: 6 })
  await page.mouse.up()
  expect(Math.round(await widthOf() - before)).toBe(60)
  await expect(header).toHaveAttribute('aria-sort', 'ascending')
})
