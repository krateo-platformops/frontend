/**
 * The Form's action bar draws its hairline, panel and shadow only while it floats over fields that scroll beneath it
 * (useBarSticks.ts): a short form shows just the buttons, a form that overflows its box shows the frame until the last
 * fields are reached.
 */
import { expect, test, type Page } from '@playwright/test'

const bar = (page: Page) => page.locator('[class*="extra_"]').first()

test('a short form has no frame on its action bar', async ({ page }) => {
  await page.goto('/visual/index.html?fixture=form-bar&fields=3')
  await expect(page.getByRole('button', { name: 'Save' })).toBeVisible()
  await page.waitForTimeout(300)
  await expect(bar(page)).not.toHaveClass(/extraSticks/)
})

test('a form that overflows draws the frame, and drops it when the fields end', async ({ page }) => {
  await page.goto('/visual/index.html?fixture=form-bar&fields=30&height=420')
  await expect(page.getByRole('button', { name: 'Save' })).toBeVisible()
  await expect(bar(page)).toHaveClass(/extraSticks/)
  await page.getByTestId('scroller').evaluate((element) => { element.scrollTop = element.scrollHeight })
  await expect(bar(page)).not.toHaveClass(/extraSticks/)
})
