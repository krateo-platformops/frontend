/**
 * THE MULTI-SELECT TRIGGER DOES NOT DEPEND ON ITS PARENT'S DIRECTION. Its inline `flex: 0 1 170px` was a width in a flex row and a HEIGHT in
 * a flex column (a 170px-tall control). The trigger is now `width: 170px; flex: 0 1 auto`: 170 wide in a wide row, shrinking in a narrow one,
 * and the normal control height in a column.
 *
 * The fixture (main.tsx `?fixture=select-open&dir=<row|column>&width=<n>`) is the Select as the only child of a flex parent.
 */
import { expect, test, type Page } from '@playwright/test'

const trigger = async (page: Page, dir: 'column' | 'row', width: number) => {
  await page.setViewportSize({ height: 600, width: 1000 })
  await page.goto(`/visual/index.html?fixture=select-open&dir=${dir}&width=${width}&mode=light`)
  const select = page.locator('.ant-select').first()
  await select.waitFor()
  await page.evaluate(() => document.fonts.ready)
  return (await select.boundingBox())!
}

test.describe('Select trigger size', () => {
  test('in a wide flex row it is 170px wide', async ({ page }) => {
    const box = await trigger(page, 'row', 600)
    expect(box.width).toBe(170)
    expect(box.height).toBeLessThan(60)
  })

  test('in a narrow flex row it shrinks to the parent', async ({ page }) => {
    const box = await trigger(page, 'row', 120)
    expect(box.width).toBeLessThanOrEqual(120)
    expect(box.height).toBeLessThan(60)
  })

  test('in a flex column it has the normal control height, not 170px', async ({ page }) => {
    const box = await trigger(page, 'column', 600)
    expect(box.height).toBeLessThan(60)
    expect(box.width).toBeLessThanOrEqual(600)
  })
})
