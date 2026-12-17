/* eslint-disable no-await-in-loop -- the steps are sequential: scroll, then measure, then open */
/**
 * THE TABLE'S EXPORT CONTROL WHEN THE TABLE SCROLLS SIDEWAYS, MEASURED. A table wider than its box (a long text column, tags, a numeric column
 * such as a Coverage) has its download icon at the end of the last column's header, so it scrolled out of view with that column. The control
 * is now in a pinned trailing cell, as the row-actions column already is: it stays on the box's right edge at every scroll position.
 *
 * The fixture is main.tsx `?fixture=table-export-scroll&width=<n>`: an exportable table wider than its box, plain and with a row-actions column.
 */
import { expect, type Page, test } from '@playwright/test'

const position = (page: Page, id: string) => page.getByTestId(id).evaluate((root) => {
  const scroller = (root.querySelector('.ant-table-content') ?? root.querySelector('.ant-table-body'))!
  const box = scroller.getBoundingClientRect()
  const control = root.querySelector('thead button[aria-label]')!.getBoundingClientRect()
  return { boxLeft: box.left, boxRight: box.right, controlLeft: control.left, controlRight: control.right, overflows: scroller.scrollWidth > scroller.clientWidth }
})

const scrollTo = (page: Page, id: string, to: 'start' | 'end') => page.getByTestId(id).evaluate((root, where) => {
  const scroller = (root.querySelector('.ant-table-content') ?? root.querySelector('.ant-table-body'))!
  scroller.scrollLeft = where === 'end' ? scroller.scrollWidth : 0
}, to)

for (const width of [1240, 600, 390]) {
  for (const mode of ['light', 'dark'] as const) {
    test(`${width}px ${mode}: the export control stays inside the table's box wherever the table is scrolled, and still opens`, async ({ page }) => {
      await page.setViewportSize({ height: 700, width: 1440 })
      await page.goto(`/visual/index.html?fixture=table-export-scroll&width=${width}&mode=${mode}`)
      await page.getByTestId('plain').locator('tbody tr.ant-table-row')
        .first()
        .waitFor()
      await page.evaluate(() => document.fonts.ready)
      for (const id of ['plain', 'with-actions']) {
        expect((await position(page, id)).overflows, `${id}: the fixture's table is wider than its box at ${width}px (a long list of columns, a Coverage among them)`).toBe(true)
        for (const where of ['start', 'end'] as const) {
          await scrollTo(page, id, where)
          await page.waitForTimeout(100)
          const got = await position(page, id)
          expect(got.controlLeft, `${id} scrolled to the ${where}: the control is inside the box (left)`).toBeGreaterThanOrEqual(got.boxLeft - 1)
          expect(got.controlRight, `${id} scrolled to the ${where}: the control is inside the box (right)`).toBeLessThanOrEqual(got.boxRight + 1)
        }
        await page.getByTestId(id).locator('thead button[aria-label]')
          .click()
        await expect(page.getByRole('menuitem').first(), `${id}: the menu opens from the control`).toBeVisible()
        await page.keyboard.press('Escape')
      }
    })
  }
}
