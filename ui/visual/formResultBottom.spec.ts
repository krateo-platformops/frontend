/**
 * A FORM RESULT ENDS WHERE ITS LAST CONTENT ENDS (the fixture `?fixture=form-result-bottom`).
 *
 * antd's Result has 32px of bottom padding, and the plain "text + link" line had a 12px typography margin that outranked its own
 * `margin-bottom: 0`. Under the Result a card or page already adds its own padding, so the sign-in card showed 76px of nothing under
 * "Sign in". The Result's box must now end at its last content, in light and dark, wide and phone.
 */
import { expect, test } from '@playwright/test'

for (const mode of ['light', 'dark'] as const) {
  for (const width of [1240, 390] as const) {
    test(`a Form Result has no band under its last line, ${mode}, ${width}px`, async ({ page }) => {
      await page.setViewportSize({ height: 700, width })
      await page.goto(`/visual/index.html?fixture=form-result-bottom&mode=${mode}`)
      await page.getByText('Already have an account?').waitFor()
      await page.evaluate(() => document.fonts.ready)
      const band = await page.evaluate(() => {
        const result = document.querySelector('.ant-result') as HTMLElement
        const line = [...result.querySelectorAll('*')].filter((el) => el.textContent?.includes('Already have an account?') && ![...el.children].some((child) => child.textContent?.includes('Already have an account?'))).pop() as HTMLElement
        return Math.round(result.getBoundingClientRect().bottom - line.getBoundingClientRect().bottom)
      })
      expect(band, 'the space between the last line and the end of the Result').toBeLessThanOrEqual(1)
    })
  }
}
