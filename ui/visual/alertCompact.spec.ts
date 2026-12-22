/**
 * THE COMPACT ALERT, MEASURED. The title and the description are one wrapping row: a short description follows the title on
 * the same line, and a long one sits under the title. (jsdom has no layout, so this is the browser's answer.)
 *
 * The fixture (main.tsx `?fixture=alert-compact&width=<n>`) is three compact alerts in a column.
 */
import { expect, test, type Page } from '@playwright/test'

const open = async (page: Page, width: number) => {
  await page.setViewportSize({ height: 600, width: 1000 })
  await page.goto(`/visual/index.html?fixture=alert-compact&width=${width}&mode=light`)
  await page.locator('[data-testid=short] .ant-alert').waitFor()
  await page.evaluate(() => document.fonts.ready)
}

const tops = async (page: Page, id: string) => {
  const title = (await page.locator(`[data-testid=${id}] [class*="compactTitle"]`).boundingBox())!
  const description = (await page.locator(`[data-testid=${id}] [class*="compactDescription"]`).boundingBox())!
  return { description, title }
}

test.describe('compact Alert', () => {
  test('a short description follows the title on the same line', async ({ page }) => {
    await open(page, 800)
    const { description, title } = await tops(page, 'short')
    expect(Math.abs(description.y - title.y)).toBeLessThan(6)
    expect(description.x).toBeGreaterThan(title.x + title.width - 1)
  })

  test('a long description sits under the title', async ({ page }) => {
    await open(page, 800)
    const { description, title } = await tops(page, 'long')
    expect(description.y).toBeGreaterThanOrEqual(title.y + title.height - 1)
  })

  test('the same short description wraps under the title when the box is narrow', async ({ page }) => {
    await open(page, 150)
    const { description, title } = await tops(page, 'short')
    expect(description.y).toBeGreaterThanOrEqual(title.y + title.height - 1)
  })

  test('is tighter than the alert with a description, and does not overflow', async ({ page }) => {
    await open(page, 800)
    const box = (await page.locator('[data-testid=short] .ant-alert').boundingBox())!
    expect(box.height).toBeLessThan(48)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  })

  test('a long title wraps inside the box: nothing is cut at the right edge', async ({ page }) => {
    await open(page, 300)
    const box = (await page.locator('[data-testid=longtitle] .ant-alert').boundingBox())!
    const title = (await page.locator('[data-testid=longtitle] [class*="compactTitle"]').boundingBox())!
    expect(title.x + title.width).toBeLessThanOrEqual(box.x + box.width)
    expect(title.height).toBeGreaterThan(24)
    expect(await page.locator('[data-testid=longtitle] [class*="compactClip"]').evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
  })

  test('an alert with folded rows is the compact box too: the same icon as the others, one line plus the button', async ({ page }) => {
    await open(page, 800)
    const icon = async (id: string) => (await page.locator(`[data-testid=${id}] .ant-alert-icon`).boundingBox())!
    expect((await icon('fold')).width).toBe((await icon('short')).width)
    const box = (await page.locator('[data-testid=fold] .ant-alert').boundingBox())!
    expect(box.height).toBeLessThan(72)
  })
})
