/**
 * TWO THINGS ONLY A BROWSER CAN TELL, MEASURED (jsdom lays nothing out; there is no baseline picture to keep):
 *  - a one-word column header is read in full beside its sort arrows, whatever the browser rounds a letter to;
 *  - the arrow of a tile that leads somewhere follows the last word of its title, also when the title takes two lines.
 */
import { expect, test } from '@playwright/test'

test('a one-word header is not cut by the sort arrows', async ({ page }) => {
  await page.goto('/visual/index.html?fixture=table-header-words&mode=light')
  await page.locator('th [class*="headerWrap"]').first().waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
  const headers = await page.locator('th [class*="headerWrap"]').evaluateAll((all) => all.map((title) => {
    const words = document.createRange()
    words.selectNodeContents(title)
    // The space after the last letter is not part of what is read.
    const spacing = parseFloat(getComputedStyle(title).letterSpacing) || 0
    return { cut: words.getBoundingClientRect().right - spacing - title.getBoundingClientRect().right, title: title.textContent }
  }))
  expect(headers.map(({ title }) => title)).toEqual(['Tipo', 'Priorità', 'Stato', 'Oggetto', 'Aggiornata'])
  expect(headers.filter(({ cut }) => cut > 0.1), 'headers wider than their room').toEqual([])
})

test('the arrow of a tile follows the last word of its title, on one line and on two', async ({ page }) => {
  await page.goto('/visual/index.html?fixture=stat-arrow&mode=light')
  await page.locator('[class*="statGo"]').first().waitFor()
  await page.evaluate(() => document.fonts.ready)
  const places = await page.locator('[class*="statGo"]').evaluateAll((arrows) => arrows.map((arrow) => {
    const link = arrow.parentElement!.querySelector('a')!
    const words = document.createRange()
    words.selectNodeContents(link)
    const lines = [...words.getClientRects()]
    const last = lines[lines.length - 1]
    const box = arrow.getBoundingClientRect()
    return { after: box.left - last.right, lines: new Set(lines.map((line) => Math.round(line.top))).size, sameLine: box.top < last.bottom && box.bottom > last.top }
  }))
  expect(places.map(({ lines }) => lines), 'one title on one line, two on two').toEqual([1, 2, 2])
  for (const { after, sameLine } of places) {
    expect(sameLine, 'on the line of the last word').toBe(true)
    expect(after).toBeGreaterThan(0)
    expect(after).toBeLessThan(12)
  }
  // The arrow lies on the tile's link: a click on it goes where the title goes.
  const hit = await page.locator('[class*="statGo"]').first().evaluate((arrow) => {
    const box = arrow.getBoundingClientRect()
    return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)?.closest('a')?.getAttribute('href')
  })
  expect(hit).toBe('/a')
})
