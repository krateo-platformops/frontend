/**
 * THE TABLE'S EXPORT CONTROL, MEASURED. An exportable table drew a whole line with only the download icon in it above its header (the
 * reviews page, the blueprint's versions). The control sits in a header cell at the end of the row: the row-actions column's, when there is
 * one, else a pinned trailing cell of its own (so it does not scroll away with the last data column: tableExportScroll.spec.ts).
 *
 * The fixture (main.tsx `?fixture=table-export&width=<n>`) has an exportable table, plain and with a row-actions column. Wanted at 1240 and
 * 390: nothing above the table; the control in the last header cell, inside the table's box, over the row controls where there are some.
 */
import { expect, test, type Page } from '@playwright/test'

const measure = (page: Page, id: string) => page.getByTestId(id).evaluate((root) => {
  const wrapper = root.querySelector('.ant-table-wrapper')!.getBoundingClientRect()
  const control = root.querySelector('thead button[aria-label]')!.getBoundingClientRect()
  const headers = [...root.querySelectorAll('thead th')]
  const own = [...headers].find((header) => header.querySelector('button[aria-label]'))!
  // With a row-actions column the control is in that column's header, above the row controls (the kebabs).
  const kebab = root.querySelector('tbody td:last-child button')?.getBoundingClientRect()
  return {
    aboveRowControls: kebab ? Math.abs(control.left + control.width / 2 - (kebab.left + kebab.width / 2)) : 0,
    controlRight: control.right,
    headerIndex: headers.indexOf(own),
    headers: headers.length,
    ownRight: own.getBoundingClientRect().right,
    top: Math.round(wrapper.top - root.getBoundingClientRect().top),
    wrapperRight: wrapper.right,
  }
})

for (const width of [1240, 390]) {
  for (const mode of ['light', 'dark'] as const) {
    test(`${width}px ${mode}: the export control is in the last header cell, no line of its own`, async ({ page }) => {
      await page.setViewportSize({ height: 600, width: Math.max(width, 400) })
      await page.goto(`/visual/index.html?fixture=table-export&width=${width}&mode=${mode}`)
      await page.getByTestId('plain').locator('thead')
        .waitFor()
      await page.evaluate(() => document.fonts.ready)
      const measured = await Promise.all(['plain', 'with-actions'].map(async (id) => ({ got: await measure(page, id), id })))
      for (const { got, id } of measured) {
        expect(got.top, `${id}: nothing above the table`).toBe(0)
        expect(got.headerIndex, id === 'plain' ? 'the pinned trailing header cell, after the last data column' : 'the row-actions column\'s header').toBe(3)
        expect(got.aboveRowControls, `${id}: over the row controls`).toBeLessThanOrEqual(8)
        expect(got.controlRight, `${id}: inside its header cell`).toBeLessThanOrEqual(got.ownRight + 0.5)
        expect(got.controlRight, `${id}: inside the table`).toBeLessThanOrEqual(got.wrapperRight + 0.5)
      }
    })
  }
}
