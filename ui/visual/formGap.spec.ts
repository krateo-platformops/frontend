/**
 * The space from the last field to the buttons is the form's own gap, once, and the buttons end on the fields' right edge: the bar
 * has no padding while it is not floating over anything. The last field's bottom margin (the space between fields) used to stand
 * as well, and the bar's padding with it, so a plain form read 45px there and its Save sat 16px inside the fields.
 */
import { expect, test } from '@playwright/test'

for (const [fields, width] of [[3, 560], [4, 560], [4, 350]]) {
  test(`${fields} fields in ${width}px: the last field's input to the Save button is the form's gap, and Save ends on the fields' right edge`, async ({ page }) => {
    await page.goto(`/visual/index.html?fixture=form-gap&fields=${fields}&width=${width}`)
    await expect(page.getByRole('button', { name: 'Save' })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const measured = await page.evaluate(() => {
      const bar = document.querySelector('[class*="extra_"]')!
      const form = bar.parentElement!
      const inputs = [...document.querySelectorAll('input')]
      const last = inputs[inputs.length - 1]
      const expected = Number.parseFloat(getComputedStyle(form).rowGap)
      const fieldBottom = last.closest('[class*="field_"]')!.getBoundingClientRect().bottom
      const save = bar.querySelector('button[type=submit]')!.getBoundingClientRect()
      return { expected, fieldBottom, inputRight: last.getBoundingClientRect().right, save: save.top, saveRight: save.right }
    })
    // The field's own box has a little room under its input (its help line), which the form's margin sat on.
    expect(measured.save - measured.fieldBottom).toBe(measured.expected)
    expect(measured.saveRight).toBe(measured.inputRight)
  })
}

test('the buttons keep their right edge when the bar starts to float over the fields', async ({ page }) => {
  await page.goto('/visual/index.html?fixture=form-gap&fields=30&height=420')
  const save = page.getByRole('button', { name: 'Save' })
  await expect(save).toBeVisible()
  const bar = page.locator('[class*="extra_"]').first()
  await page.getByTestId('scroller').evaluate((element) => { element.scrollTop = element.scrollHeight })
  await expect(bar).not.toHaveClass(/extraSticks/)
  const atEnd = await save.boundingBox()
  await page.getByTestId('scroller').evaluate((element) => { element.scrollTop = 0 })
  await expect(bar).toHaveClass(/extraSticks/)
  const floating = await save.boundingBox()
  expect(floating!.x + floating!.width).toBe(atEnd!.x + atEnd!.width)
})
