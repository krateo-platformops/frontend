/**
 * A LIST ROW'S TEXT AND ITS DATE, MEASURED. A long text ended against the date at its right ("controller, 2 days ago"), and the
 * date stood in the vertical middle of a text of several lines.
 *
 * The fixture (main.tsx `?fixture=list-row-date`) draws a ticket's replies: a row with a long text and a date, and a short one.
 * Wanted: a gap of at least 12px between the text's box and the date, and the date on the text's first line (the title's line).
 */
import { expect, test } from '@playwright/test'

for (const mode of ['light', 'dark'] as const) {
  test(`the date keeps a gap from the text and stands on its first line · ${mode}`, async ({ page }) => {
    await page.goto(`/visual/index.html?fixture=list-row-date&mode=${mode}`)
    await page.getByTestId('replies').locator('li')
      .first()
      .waitFor()
    await page.evaluate(() => document.fonts.ready)
    const got = await page.getByTestId('replies').locator('li')
      .first()
      .evaluate((item) => {
        const meta = item.children[0].getBoundingClientRect()
        const extra = item.querySelector('[class*="_extra_"]')!.getBoundingClientRect()
        const title = item.querySelector('[class*="metaTitle"]')!.getBoundingClientRect()
        return { extraLeft: extra.left, extraTop: extra.top, metaRight: meta.right, titleBottom: title.bottom, titleTop: title.top }
      })
    expect(got.extraLeft - got.metaRight, 'a gap between the text and the date').toBeGreaterThanOrEqual(12)
    expect(got.extraTop, 'the date starts at the first line').toBeLessThanOrEqual(got.titleBottom)
    expect(got.extraTop, 'not above it').toBeGreaterThanOrEqual(got.titleTop - 4)
  })
}
