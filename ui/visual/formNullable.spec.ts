import { expect, test } from '@playwright/test'

/**
 * The edit form of an object whose schema writes "this or null": the stored objects are fields on the page, not "[object Object]" in a text
 * box, at a desktop and at a phone width. The pictures are kept in the test's output folder.
 */
for (const width of [1240, 390]) {
  test(`stored objects under nullable types are fields · ${width}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ height: 1400, width: width + 32 })
    await page.goto(`/visual/index.html?fixture=form-nullable&width=${width}&mode=light`)
    await expect(page.getByRole('button', { name: 'Save' })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await expect(page.locator('input[value="fast"]')).toHaveCount(1)
    const values = await page.locator('input, textarea').evaluateAll((elements) => elements.map((element) => (element as HTMLInputElement).value))
    expect(values.filter((value) => value.includes('[object'))).toEqual([])
    expect(await page.evaluate(() => document.body.innerText)).not.toContain('[object Object]')
    await expect(page.locator('input[value="h"]')).toHaveCount(1)
    await page.screenshot({ fullPage: true, path: testInfo.outputPath(`form-nullable-${width}.png`) })
  })
}
