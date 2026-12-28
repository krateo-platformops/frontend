/**
 * THE CONFIRMATION'S THREE OPTIONAL WORDS, IN THE BROWSER: a note below the alert, a reason that keeps OK locked (its tooltip, and the same
 * sentence in the dialog), and a tone on each alert item's tag. At 390 px even long sentences wrap: nothing runs past the dialog.
 */
import { expect, test, type Page } from '@playwright/test'

const open = async (page: Page, width: number, long: boolean) => {
  await page.setViewportSize({ height: 900, width })
  await page.goto(`/visual/index.html?fixture=confirmation-words&mode=light${long ? '&long=1' : ''}`)
  await page.locator('.ant-modal').waitFor()
}

test.describe('the confirmation\'s words', () => {
  for (const [width, long] of [[1240, false], [390, true]] as const) {
    test(`at ${width}px (${long ? 'long' : 'short'} sentences): the note sits below the alert, OK is locked and says why, nothing runs past the dialog`, async ({ page }) => {
      await open(page, width, long)
      // the dialog zooms in when it opens, and boxes measured meanwhile are scaled: compare the two once they hold still
      await expect.poll(async () => {
        const alert = await page.getByTestId('action-confirmation-alert').boundingBox()
        const note = await page.getByTestId('action-confirmation-note').boundingBox()

        return note!.y - (alert!.y + alert!.height)
      }).toBeGreaterThanOrEqual(-1)
      const ok = page.getByRole('button', { name: 'Remove' })
      await expect(ok).toBeDisabled()
      await expect(ok).toHaveAttribute('title', /OK stays off/)
      await expect(page.getByTestId('action-confirmation-ok-reason')).toBeVisible()
      // each tag keeps its word beside its colour
      await expect(page.locator('.ant-tag-error')).toHaveText('You can’t delete it')
      await expect(page.locator('.ant-tag-success')).toHaveText('You can delete it')
      await expect(page.locator('.ant-tag-warning')).toHaveText('Can’t check')
      const dialog = page.locator('.ant-modal-confirm').first()
      const over = await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)
      expect(over).toBeLessThanOrEqual(0)
      const box = await dialog.boundingBox()
      expect(box!.x + box!.width).toBeLessThanOrEqual(width)
    })
  }
})
