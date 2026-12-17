/**
 * THE TABLE'S EXPORT CONTROL, MEASURED. An exportable table drew a whole line with only the download icon in it above its header (the
 * reviews page, the blueprint's versions). The control now sits in the last column's header cell, after its title.
 *
 * The fixture (main.tsx `?fixture=table-export&width=<n>`) has an exportable table, plain and with a row-actions column. Wanted at 1240 and
 * 390: nothing above the table; the control inside the last data column's header (the row-actions column's, when there is one), level with that title, inside the table's box.
 */
import { expect, test, type Page } from '@playwright/test'

const measure = (page: Page, id: string) => page.getByTestId(id).evaluate((root) => {
  const wrapper = root.querySelector('.ant-table-wrapper')!.getBoundingClientRect()
  const control = root.querySelector('thead button[aria-label]')!.getBoundingClientRect()
  const headers = [...root.querySelectorAll('thead th')]
  const own = [...headers].find((header) => header.querySelector('button[aria-label]'))!
  const title = [...own.querySelectorAll('div, span')].find((element) => element.children.length === 0 && element.textContent?.trim())!.getBoundingClientRect()
  // With a row-actions column the control is in that column's header, above the row controls (the kebabs).
  const kebab = root.querySelector('tbody td:last-child button')?.getBoundingClientRect()
  return {
    aboveRowControls: kebab ? Math.abs(control.left + control.width / 2 - (kebab.left + kebab.width / 2)) : 0,
    controlMid: control.top + control.height / 2,
    controlRight: control.right,
    headerIndex: headers.indexOf(own),
    headers: headers.length,
    ownRight: own.getBoundingClientRect().right,
    titleMid: title.top + title.height / 2,
    top: Math.round(wrapper.top - root.getBoundingClientRect().top),
    wrapperRight: wrapper.right,
  }
})

for (const width of [1240, 390]) {
  for (const mode of ['light', 'dark'] as const) {
    test(`${width}px ${mode}: the export control is in the last data column's header, no line of its own`, async ({ page }) => {
      await page.setViewportSize({ height: 600, width: Math.max(width, 400) })
      await page.goto(`/visual/index.html?fixture=table-export&width=${width}&mode=${mode}`)
      await page.getByTestId('plain').locator('thead')
        .waitFor()
      await page.evaluate(() => document.fonts.ready)
      const measured = await Promise.all(['plain', 'with-actions'].map(async (id) => ({ got: await measure(page, id), id })))
      for (const { got, id } of measured) {
        expect(got.top, `${id}: nothing above the table`).toBe(0)
        expect(got.headerIndex, id === 'plain' ? 'the last data column\'s header' : 'the row-actions column\'s header').toBe(id === 'plain' ? 2 : 3)
        expect(got.aboveRowControls, `${id}: over the row controls`).toBeLessThanOrEqual(8)
        expect(got.controlRight, `${id}: inside its header cell`).toBeLessThanOrEqual(got.ownRight + 0.5)
        expect(got.controlRight, `${id}: inside the table`).toBeLessThanOrEqual(got.wrapperRight + 0.5)
        if (id === 'plain') { expect(Math.abs(got.controlMid - got.titleMid), `${id}: level with the title`).toBeLessThanOrEqual(6) }
      }
    })
  }
}
