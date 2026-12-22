/**
 * A RESULT'S TITLE IN THE DISPLAY FACE, MEASURED. The wider face and a long title must wrap inside the column (a card on a phone), never push it
 * wider: neither the title nor the column scrolls sideways. (jsdom has no layout, so this is the browser's answer.)
 */
import { expect, test } from '@playwright/test'

for (const id of ['plain', 'in-card']) {
  test(`a long result title wraps inside its column at 390 (${id})`, async ({ page }) => {
    await page.setViewportSize({ height: 900, width: 390 })
    await page.goto('/visual/index.html?fixture=result-title&width=390&mode=light')
    const column = page.locator(`[data-testid=${id}]`)
    await column.locator('.ant-result-title').waitFor()
    await page.evaluate(() => document.fonts.ready)
    const measured = await column.evaluate((el) => {
      const title = el.querySelector('.ant-result-title')!.getBoundingClientRect()
      const box = el.getBoundingClientRect()
      return { columnScrolls: el.scrollWidth > el.clientWidth, titleLeft: title.left - box.left, titleRight: box.right - title.right }
    })
    expect(measured.columnScrolls).toBe(false)
    expect(measured.titleLeft).toBeGreaterThanOrEqual(0)
    expect(measured.titleRight).toBeGreaterThanOrEqual(0)
  })
}

/**
 * The title is drawn like a page title: the same face (the display face, really loaded at the weight in use), the same weight and tracking.
 * A fallback face would make the wrap test above prove nothing, since the display face is wider.
 */
test('a result title is drawn in the same face, weight and tracking as a page title, and that face is loaded', async ({ page }) => {
  const look = (selector: string) => page.locator(selector).first().evaluate((element) => {
    const style = getComputedStyle(element)
    const family = style.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '')
    const loaded = [...document.fonts].some((face) => face.family.replace(/^["']|["']$/g, '') === family && face.weight === style.fontWeight && face.status === 'loaded')
    return { family, letterSpacing: style.letterSpacing, loaded, weight: style.fontWeight }
  })
  await page.goto('/visual/index.html?fixture=page-header&mode=light')
  await page.locator('h1').first().waitFor()
  await page.evaluate(() => document.fonts.ready)
  const pageTitle = await look('h1')
  await page.goto('/visual/index.html?fixture=result-title&width=390&mode=light')
  await page.locator('.ant-result-title').first().waitFor()
  // The face is fetched when the title first uses it: wait until that face (family and weight in use) is loaded, not only until the fonts that were asked for so far are.
  await page.waitForFunction(() => {
    const style = getComputedStyle(document.querySelector('.ant-result-title')!)
    const family = style.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '')
    return [...document.fonts].some((face) => face.family.replace(/^["']|["']$/g, '') === family && face.weight === style.fontWeight && face.status === 'loaded')
  }, undefined, { timeout: 30_000 })
  const resultTitle = await look('.ant-result-title')
  expect(pageTitle.family).toBe('Syne')
  expect(resultTitle).toEqual(pageTitle)
  expect(resultTitle.loaded).toBe(true)
})
