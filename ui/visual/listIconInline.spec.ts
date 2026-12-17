/**
 * `iconVariant: inline` MEASURED. A status list (a green check, a red cross) before sentences: the glyph alone, no disc, in the row's
 * colour, standing on the sentence's FIRST line (the sentence wraps at a phone's width and the glyph does not drift to the middle).
 *
 * The fixture is main.tsx `?fixture=list-icon-inline&width=<n>`.
 */
import { expect, test } from '@playwright/test'

for (const width of [1240, 390]) {
  for (const mode of ['light', 'dark'] as const) {
    test(`${width}px ${mode}: the inline glyph stands on the first line of its sentence, in the row's colour`, async ({ page }) => {
      await page.setViewportSize({ height: 500, width: 1440 })
      await page.goto(`/visual/index.html?fixture=list-icon-inline&width=${width}&mode=${mode}&variant=inline`)
      await page.getByTestId('list').locator('.ant-list-item')
        .first()
        .waitFor()
      await page.evaluate(() => document.fonts.ready)
      const rows = await page.getByTestId('list').locator('.ant-list-item')
        .evaluateAll((items) => items.map((item) => {
          const glyph = item.querySelector('svg')!
          const text = item.querySelector('[class*="metaTitle"]')!
          const line = parseFloat(getComputedStyle(text).lineHeight)
          const glyphBox = glyph.getBoundingClientRect()
          const textBox = text.getBoundingClientRect()
          return {
            avatar: !!item.querySelector('.ant-avatar'),
            colour: getComputedStyle(glyph).color,
            drift: Math.abs(glyphBox.top + glyphBox.height / 2 - (textBox.top + line / 2)),
            glyphHeight: glyphBox.height,
            line,
          }
        }))
      expect(rows).toHaveLength(2)
      for (const row of rows) {
        expect(row.avatar, 'no avatar disc').toBe(false)
        expect(row.drift, `glyph centre vs the first line's centre (line ${row.line})`).toBeLessThanOrEqual(1.5)
        expect(row.glyphHeight, 'the glyph is no taller than the line').toBeLessThanOrEqual(row.line)
      }
      expect(new Set(rows.map((row) => row.colour)).size, 'a green and a red glyph').toBe(2)
    })
  }
}
