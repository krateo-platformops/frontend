/**
 * A TABLE WHOSE LAST COLUMN HOLDS ONLY THE DOWNLOAD CONTROL, MEASURED. On a phone the value column moves under the first one, and the
 * trailing column that holds the control has no cell in any row: it must be as wide as the control and no wider, so the text beside it keeps
 * the rest of the box (it had a third of it, and a value wrapped at half the width while the right side stood empty).
 *
 * The fixture is main.tsx `?fixture=table-export-only&width=<n>`.
 */
import { expect, test } from '@playwright/test'

for (const width of [390, 600, 1240]) {
  test(`${width}px: the column that holds only the download control is as wide as the control`, async ({ page }, testInfo) => {
    await page.setViewportSize({ height: 700, width: 1440 })
    await page.goto(`/visual/index.html?fixture=table-export-only&width=${width}`)
    await page.getByTestId('box').locator('tbody tr.ant-table-row')
      .first()
      .waitFor()
    await page.evaluate(() => document.fonts.ready)
    const got = await page.getByTestId('box').evaluate((box) => {
      const heads = [...box.querySelectorAll('thead th')].map((th) => th.getBoundingClientRect())
      const control = box.querySelector('thead button[aria-label]')!.getBoundingClientRect()
      const trailing = heads[heads.length - 1]
      return { boxWidth: box.getBoundingClientRect().width, control: control.width, first: heads[0].width, trailing: trailing.width }
    })
    await page.getByTestId('box').screenshot({ path: testInfo.outputPath(`table-export-only-${width}.png`) })
    expect(got.trailing, 'the trailing column is no wider than its control plus the cell padding').toBeLessThanOrEqual(got.control + 24)
    expect(got.first, 'the first column keeps the rest of the box').toBeGreaterThanOrEqual(got.boxWidth - got.trailing - 1)
  })
}
