/**
 * THE LINE CHART'S LABELS STAY INSIDE THE PLOT AND READ (portal review, Portal Builder and the Opened vs solved card).
 * The chart is a canvas, so each case is a baseline picture, taken in English and in Italian:
 * - `whole`: a count of pages, 0 or 1 a day: ticks are whole numbers, never 0.2 and 0.4;
 * - `so-far`: the slot still filling is the highest point, and its "so far" label stays inside the plot;
 * - `gap`: a one-slot gap is a band too narrow for "No data": the band shows no text, the legend explains the hatching;
 * - `bars`: a bar chart of 7 days in a phone-width card, a day with no data and the last one filling: the date labels lie flat
 *   in both languages (an English "10 Dec" stood upright where the Italian "10 dic" lay flat) and the band has no word in the plot;
 * - `card`: 24 hourly points in a 280px card: the time labels stay horizontal and thin out (first and last kept),
 *   the plot keeps more than half the card's height, and an axis title that does not fit is left out.
 */
import { expect, test } from '@playwright/test'

const cases = [
  { kind: 'whole', width: 560 },
  { kind: 'so-far', width: 560 },
  { kind: 'gap', width: 560 },
  { kind: 'week', width: 560 },
  { kind: 'card', width: 280 },
  { kind: 'bars', width: 358 },
] as const

for (const lang of ['en', 'it'] as const) {
  test.describe(lang, () => {
    // The browser's language: the time labels and the catalog's words follow it.
    test.use({ locale: lang === 'it' ? 'it-IT' : 'en-US' })
    for (const { kind, width } of cases) {
      test(`${kind} (${lang})`, async ({ page }) => {
        // A date of another year is written with its year: the clock stands in the year of the pictures.
        await page.clock.setFixedTime(new Date('2026-12-28T12:00:00Z'))
        await page.goto(`/visual/index.html?fixture=chart-labels&case=${kind}&width=${width}&lang=${lang}&mode=light`)
        await page.evaluate(() => document.fonts.ready)
        const chart = page.getByTestId('chart')
        await expect(chart.locator('canvas').first()).toBeVisible()
        await page.waitForTimeout(1500)
        await expect(chart).toHaveScreenshot(`chart-labels-${kind}-${lang}.png`)
      })
    }
  })
}
