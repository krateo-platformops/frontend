/**
 * A BUTTON IS NEVER WIDER THAN THE BOX IT STANDS IN, AND NEVER SHORTER THAN IT WAS. antd keeps a button's label on one line, so a long Italian label pushed
 * the button out of its card on a phone (390px). The Button widget lets the label wrap; a label that fits is drawn as before, at the height antd gives it.
 *
 * The fixture (main.tsx `?fixture=button-fit`) is the widget in a box, beside a plain antd button of the same size: that one's height is what a tap target had.
 */
import { expect, test } from '@playwright/test'

for (const width of [358, 220]) {
  for (const size of ['small', 'middle', 'large'] as const) {
    for (const row of [false, true]) {
      test(`${width}px ${size}${row ? ' in a row' : ''}: a long label stays inside its box and the button is not shorter than a plain one`, async ({ page }) => {
        await page.setViewportSize({ height: 600, width: 440 })
        await page.goto(`/visual/index.html?fixture=button-fit&width=${width}&label=long&size=${size}&row=${row ? 1 : 0}&mode=light`)
        await page.getByTestId('box').locator('button').first()
          .waitFor()
        await page.evaluate(() => document.fonts.ready)
        const got = await page.evaluate(() => {
          const box = document.querySelector('[data-testid=box]')!.getBoundingClientRect()
          const button = document.querySelector('[data-testid=box] button')!.getBoundingClientRect()
          const plain = document.querySelector('[data-testid=plain] button')!.getBoundingClientRect()
          return { boxRight: box.right - 12 - 1, buttonHeight: button.height, buttonRight: button.right, plainHeight: plain.height }
        })
        expect(got.buttonRight, 'the button ends inside the box (its padding and border excluded)').toBeLessThanOrEqual(got.boxRight + 0.5)
        expect(got.buttonHeight, 'not shorter than a plain antd button of the same size').toBeGreaterThanOrEqual(got.plainHeight)
      })
    }
  }

  test(`${width}px: a label that fits is drawn as antd draws it`, async ({ page }) => {
    await page.setViewportSize({ height: 600, width: 440 })
    await page.goto(`/visual/index.html?fixture=button-fit&width=${width}&label=short&size=middle&mode=light`)
    await page.getByTestId('box').locator('button').first()
      .waitFor()
    await page.evaluate(() => document.fonts.ready)
    const got = await page.evaluate(() => {
      const button = document.querySelector('[data-testid=box] button')!.getBoundingClientRect()
      const plain = document.querySelector('[data-testid=plain] button')!.getBoundingClientRect()
      return { height: button.height, plainHeight: plain.height, plainWidth: plain.width, width: button.width }
    })
    expect(got.height).toBe(got.plainHeight)
    expect(got.width).toBe(got.plainWidth)
  })
}
