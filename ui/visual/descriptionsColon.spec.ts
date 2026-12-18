/**
 * NO SPACE BEFORE A LABEL'S COLON, MEASURED. A Descriptions label read "Watches : logs" ("Monitora : log" in Italian): antd's label colon
 * carried a 4px margin before it. The colon stands against the label now, in both languages.
 *
 * The fixture is the existing `descriptions-narrow` one (a Descriptions with labels beside values), in English and in Italian.
 */
import { expect, test } from '@playwright/test'

for (const lang of ['en', 'it'] as const) {
  test(`the colon after a label has no space before it · ${lang}`, async ({ page }) => {
    await page.setViewportSize({ height: 700, width: 1240 })
    await page.goto(`/visual/index.html?fixture=descriptions-narrow&width=1000&lang=${lang}&mode=light`)
    await page.locator('.ant-descriptions-item-label').first()
      .waitFor()
    const colon = await page.locator('.ant-descriptions-item-label').first()
      .evaluate((label) => {
        const style = getComputedStyle(label, '::after')
        return { content: style.content, left: parseFloat(style.marginInlineStart), spaceBefore: /\s$/.test(label.textContent ?? '') }
      })
    expect(colon.content, 'the label draws a colon').toContain(':')
    expect(colon.left, 'no margin before the colon').toBe(0)
    expect(colon.spaceBefore, 'no trailing space in the label text').toBe(false)
  })
}
