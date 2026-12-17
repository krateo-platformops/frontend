/**
 * The space from the last field to the buttons is the form's own gap and the bar's padding, once. The last field's bottom margin
 * (the space between fields) used to stand as well, so a plain form read 45px there, not 29.
 */
import { expect, test } from '@playwright/test'

for (const fields of [3, 4]) {
  test(`${fields} fields: the last field's input to the Save button is the form's gap plus the bar's padding`, async ({ page }) => {
    await page.goto(`/visual/index.html?fixture=form-gap&fields=${fields}`)
    await expect(page.getByRole('button', { name: 'Save' })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const measured = await page.evaluate(() => {
      const bar = document.querySelector('[class*="extra_"]')!
      const form = bar.parentElement!
      const inputs = [...document.querySelectorAll('input')]
      const last = inputs[inputs.length - 1]
      const style = getComputedStyle(bar)
      const expected = Number.parseFloat(getComputedStyle(form).rowGap) + Number.parseFloat(style.paddingTop) + Number.parseFloat(style.borderTopWidth)
      const fieldBottom = last.closest('[class*="field_"]')!.getBoundingClientRect().bottom
      return { expected, fieldBottom, inputBottom: last.getBoundingClientRect().bottom, save: bar.querySelector('button[type=submit]')!.getBoundingClientRect().top }
    })
    // The field's own box has a little room under its input (its help line), which the form's margin sat on.
    expect(measured.save - measured.fieldBottom).toBe(measured.expected)
  })
}
