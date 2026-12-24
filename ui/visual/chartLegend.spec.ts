/**
 * A CHART WHOSE LEGEND NEEDS SEVERAL ROWS GROWS BY THEM, the plot does not shrink (portal review: 9 long names took a 240 px card's plot down to a strip).
 * Line, bar and pie, with 0, 1, 3 and 9 long entries, in a phone-width card and a wide one: the box is the height the author set plus
 * 24 px for every row of the legend beyond the first, and it is that height from the first drawing on (the chart does not move once drawn).
 * The rows the legend wraps onto are what G2 laid out, measured on a render (3 entries: 3 rows in 358 px, 1 row in 1240 px; 9: 9 rows and 2).
 */
import { expect, test } from '@playwright/test'

const HEIGHT = 240
const ROW = 24
// entries -> rows of the legend, per card width (358: a phone, 1240: a desktop page).
const rows: Record<number, Record<number, number>> = {
  1240: { 0: 0, 1: 1, 3: 1, 9: 2 },
  358: { 0: 0, 1: 1, 3: 3, 9: 9 },
}

for (const lang of ['en', 'it'] as const) {
  test.describe(lang, () => {
    test.use({ locale: lang === 'it' ? 'it-IT' : 'en-US' })
    for (const kind of ['line', 'bar', 'pie']) {
      for (const width of [358, 1240]) {
        for (const entries of [0, 1, 3, 9]) {
          // The English names are shorter: only the Italian ones are the long case the rows were measured on.
          if (lang === 'en' && entries > 1 && width === 358) { continue }
          test(`${kind} ${entries} entries in ${width}px (${lang})`, async ({ page }) => {
            await page.setViewportSize({ height: 1000, width: width + 40 })
            await page.goto(`/visual/index.html?fixture=chart-legend&kind=${kind}&entries=${entries}&width=${width}&height=${HEIGHT}&lang=${lang}&mode=light`)
            const chart = page.getByTestId('chart')
            const canvas = chart.locator('canvas').first()
            await expect(canvas).toBeVisible()
            const boxHeight = async () => Math.round((await chart.boundingBox())?.height ?? 0)
            // At the first drawing the box already is the size it will stay.
            const first = await boxHeight()
            await page.evaluate(() => document.fonts.ready)
            await page.waitForTimeout(1200)
            expect(await boxHeight()).toBe(first)
            if (lang === 'it') {
              expect(first).toBe(HEIGHT + Math.max(0, rows[width][entries] - 1) * ROW)
            } else {
              // The English names are shorter: never taller than the Italian case, never shorter than the author's height.
              expect(first).toBeGreaterThanOrEqual(HEIGHT)
              expect(first).toBeLessThanOrEqual(HEIGHT + Math.max(0, rows[width][entries] - 1) * ROW)
            }
            // The canvas is the box.
            expect(Math.round((await canvas.boundingBox())?.height ?? 0)).toBe(first)
          })
        }
      }
    }
  })
}
