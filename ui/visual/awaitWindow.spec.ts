/**
 * THE WAITING WINDOW, IN THE BROWSER. While the set waits there is no X, Esc does nothing, a click outside does nothing, and the
 * only button is the stop button, which has the focus. After a stop the window is an ordinary one again.
 *
 * The fixture (main.tsx `?fixture=await-window&state=waiting|stopped|refused`) opens the real window through openAwaitWindow.
 */
import { expect, test, type Page } from '@playwright/test'

const open = async (page: Page, state: string, width = 1240) => {
  await page.setViewportSize({ height: 800, width })
  await page.goto(`/visual/index.html?fixture=await-window&state=${state}&mode=light`)
  await page.locator('.ant-modal').waitFor()
}

test.describe('the waiting window', () => {
  test('while it waits: no X, Esc and a click outside leave it open, one button with the focus', async ({ page }) => {
    await open(page, 'waiting')
    await expect(page.locator('.ant-modal-close')).toHaveCount(0)
    await expect(page.locator('.ant-modal button')).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Stop waiting' })).toBeFocused()
    await page.keyboard.press('Escape')
    await page.mouse.click(5, 5)
    await expect(page.locator('.ant-modal')).toBeVisible()
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-label', '2 of 3 items deleted')
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '67')
  })

  test('after a stop it can be closed: the X, one close button, Esc', async ({ page }) => {
    await open(page, 'stopped')
    await expect(page.locator('.ant-modal-close')).toHaveCount(1)
    await expect(page.locator('.ant-modal button.ant-btn')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(page.locator('.ant-modal')).toHaveCount(0)
  })

  test('after a refusal it says so and can be closed', async ({ page }) => {
    await open(page, 'refused')
    await expect(page.locator('.ant-modal-confirm-title')).toHaveText('Removal refused')
    await expect(page.locator('.ant-modal-close')).toHaveCount(1)
  })
})
