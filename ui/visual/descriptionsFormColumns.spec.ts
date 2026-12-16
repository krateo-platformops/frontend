/**
 * `variant: form` with `column`: one column keeps the connector rail, one field under another; two or more make each
 * section a grid of fields (label above value) with no rail, and the count falls to one in a narrow container.
 */
import { expect, test } from '@playwright/test'

const cases = [
  { columns: 1, expected: 1, width: 1240 },
  { columns: 2, expected: 2, width: 1240 },
  { columns: 2, expected: 1, width: 390 },
  { columns: 3, expected: 3, width: 1240 },
]

for (const { columns, expected, width } of cases) {
  test(`form variant, column: ${columns} in ${width}px lays ${expected} per row${expected > 1 ? ', no rail' : ', with the rail'}`, async ({ page }) => {
    await page.setViewportSize({ height: 900, width: 1280 })
    await page.goto(`/visual/index.html?fixture=descriptions-form-columns&width=${width}&columns=${columns}&lang=en`)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(300)

    const got = await page.evaluate(() => {
      const base = document.querySelector('section')!.parentElement!.getBoundingClientRect().left
      const sections = [...document.querySelectorAll('section')].map((section) => {
        const fields = [...section.querySelectorAll<HTMLElement>('[class*="field_"]')].filter((el) => !el.className.includes('fieldLabel') && !el.className.includes('fieldValue'))
        return {
          lefts: new Set(fields.map((el) => Math.round(el.getBoundingClientRect().left))).size,
          rail: fields.map((el) => getComputedStyle(el).borderLeftWidth),
          right: Math.max(...fields.map((el) => el.getBoundingClientRect().right)) - base,
        }
      })
      return sections
    })
    expect(got).toHaveLength(2)
    for (const section of got) {
      expect(section.lefts).toBe(Math.min(expected, 3))
      for (const rail of section.rail) { expect(rail).toBe(expected > 1 ? '0px' : '2px') }
      expect(section.right).toBeLessThanOrEqual(width + 1)
    }
  })
}
