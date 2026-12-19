/**
 * "CHECK, THEN SAVE": a Form with "Test fetch" (a secondary action) beside Save, and a result panel beside it, both read from the
 * page's action extras. Three states of the same page (`?fixture=form-probe-save`): not tested (Save disabled), a passing test
 * (Save enabled, a success panel) and a failing one (Save disabled, the reason in an error panel).
 */
import { expect, test } from '@playwright/test'

for (const mode of ['light', 'dark'] as const) {
  test.describe(mode, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(`/visual/index.html?fixture=form-probe-save&mode=${mode}`)
      await page.getByTestId('failed').getByRole('button', { name: 'Test fetch' }).waitFor()
      await page.waitForLoadState('networkidle')
      await page.evaluate(() => document.fonts.ready)
    })

    for (const [state, saveEnabled] of [['not-tested', false], ['passed', true], ['failed', false]] as const) {
      test(`${state}: Save is ${saveEnabled ? 'enabled' : 'disabled'} and the panel says so`, async ({ page }) => {
        const root = page.getByTestId(state)
        const save = root.getByRole('button', { name: 'Save registry' })
        await (saveEnabled ? expect(save).toBeEnabled() : expect(save).toBeDisabled())
        await expect(root.getByRole('button', { name: 'Test fetch' })).toBeEnabled()
        await expect(root).toHaveScreenshot(`FormProbeSave-${state}-${mode}.png`)
      })
    }
  })
}
