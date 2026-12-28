import { expect, test } from '@playwright/test'

const DIR = process.env.SHOTS_DIR ?? 'test-results/shots'
const WORDS: Record<string, Record<string, string>> = {
  en: { 'step-up-timeout-confirm': 'You didn’t confirm in time', 'step-up-timeout-partial': '2 earlier changes were already made', 'step-up-timeout-verify': 'The check wasn’t finished' },
  it: { 'step-up-timeout-confirm': 'Non hai confermato in tempo', 'step-up-timeout-partial': '2 modifiche precedenti erano già state fatte', 'step-up-timeout-verify': 'La verifica non è stata completata' },
}

for (const lang of ['en', 'it']) {
  for (const width of [1240, 390]) {
    for (const fixture of ['step-up-timeout-verify', 'step-up-timeout-confirm', 'step-up-timeout-partial']) {
      test(`${fixture} ${lang} ${width}`, async ({ page }) => {
        await page.setViewportSize({ height: 800, width })
        await page.goto(`/visual/index.html?fixture=${fixture}&lang=${lang}&mode=light`)
        await expect(page.getByRole('dialog')).toBeVisible()
        await expect(page.getByRole('dialog')).toContainText(WORDS[lang][fixture])
        await page.evaluate(() => document.fonts.ready)
        await page.waitForTimeout(500)
        await page.screenshot({ path: `${DIR}/${fixture}-${lang}-${width}.png` })
      })
    }
  }
}
