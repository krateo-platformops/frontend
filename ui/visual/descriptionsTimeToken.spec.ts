/**
 * A SENTENCE WITH A TIME INSIDE FLOWS AS A SENTENCE, MEASURED. antd lays a Descriptions cell's children out as flex items, so a value
 * written as "… by admin · {moment:…}; decided when …" (text, <time>, text) drew its three pieces as separate boxes with about 100px
 * between them. The pieces are one inline run now: the time stands a space from the words before it and after it.
 *
 * The fixture is `descriptions-time-token`, in English and Italian, light and dark.
 */
import { expect, test } from '@playwright/test'

// A word space, with room for the font's own side bearings.
const GAP = 8

for (const lang of ['en', 'it'] as const) {
  for (const mode of ['light', 'dark'] as const) {
    test(`the time inside a value stands in its sentence · ${lang} · ${mode}`, async ({ page }) => {
      // A date of another year is written with its year: the clock stands in the year of the pictures.
      await page.clock.setFixedTime(new Date('2026-12-28T12:00:00Z'))
      await page.setViewportSize({ height: 500, width: 760 })
      await page.goto(`/visual/index.html?fixture=descriptions-time-token&lang=${lang}&mode=${mode}`)
      await page.locator('time').first()
        .waitFor()
      const gaps = await page.locator('time').evaluateAll((times) => times.map((time) => {
        const box = time.getBoundingClientRect()
        const before = document.createRange()
        const after = document.createRange()
        const previous = time.previousSibling
        const next = time.nextSibling
        if (previous) { before.selectNodeContents(previous) }
        if (next) { after.selectNodeContents(next) }
        return {
          after: next ? after.getBoundingClientRect().left - box.right : 0,
          before: previous ? box.left - before.getBoundingClientRect().right : 0,
          sameLine: (!previous || Math.abs(before.getBoundingClientRect().top - box.top) < 4) && (!next || Math.abs(after.getBoundingClientRect().top - box.top) < 4),
        }
      }))
      expect(gaps.length, 'both sentences have a time').toBe(2)
      for (const gap of gaps) {
        expect(gap.before, 'the words before the time touch it, a space apart').toBeLessThan(GAP)
        expect(gap.after, 'the words after the time touch it, a space apart').toBeLessThan(GAP)
        expect(gap.sameLine, 'the time is on the line of its words').toBe(true)
      }
      await expect(page.locator('.ant-card')).toHaveScreenshot(`descriptions-time-token-${lang}-${mode}.png`)
    })
  }
}
