/**
 * THE SELECTED FILTER CHIP'S PILL, MEASURED. On the incidents page the selected chip's fill was narrower than its content: "All 12" showed
 * "All 1", and it touched the chip before it. The pill is drawn from the chip's box at one moment, and the chip changes width afterwards.
 *
 * The fixture (main.tsx `?fixture=list-chip-pill&active=<n>`) is a row of chips with counts of one, two and three digits and four. For
 * every chip as the selected one, the pill is exactly that chip's box; and when the chip grows later (a wider count arrives) the pill follows.
 */
import { expect, test, type Page } from '@playwright/test'

const boxes = (page: Page) => page.getByTestId('chips').evaluate((root) => {
  const pill = root.querySelector('span[aria-hidden="true"][style]')!.getBoundingClientRect()
  const chip = root.querySelector('[data-chip-active="true"]')!.getBoundingClientRect()
  const count = root.querySelector('[data-chip-active="true"] span')!.getBoundingClientRect()
  return { chip: { left: chip.left, right: chip.right }, count: { right: count.right }, pill: { left: pill.left, right: pill.right } }
})

for (const [index, name] of ['All 12', 'Open 128', 'Fixed 7', 'Tutti 1024'].entries()) {
  for (const mode of ['light', 'dark'] as const) {
    test(`the pill is the box of the selected chip "${name}" · ${mode}`, async ({ page }) => {
      await page.setViewportSize({ height: 300, width: 1240 })
      await page.goto(`/visual/index.html?fixture=list-chip-pill&active=${index}&mode=${mode}`)
      await page.locator('[data-chip-active="true"]').waitFor()
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(150)
      const got = await boxes(page)
      expect(Math.abs(got.pill.left - got.chip.left), 'pill starts where the chip does').toBeLessThanOrEqual(1)
      expect(Math.abs(got.pill.right - got.chip.right), 'pill ends where the chip does').toBeLessThanOrEqual(1)
      expect(got.count.right, 'the count is inside the pill').toBeLessThanOrEqual(got.pill.right)
      // The chips that are not selected: each count is inside its own chip.
      const cut = await page.getByTestId('chips').evaluate((root) => [...root.querySelectorAll('button:not([data-chip-active])')].filter((button) => button.scrollWidth > button.clientWidth + 1).length)
      expect(cut, 'no unselected chip cuts its count').toBe(0)
    })
  }
}

test('when the selected chip grows after the first measurement, the pill follows it', async ({ page }) => {
  await page.setViewportSize({ height: 300, width: 1240 })
  await page.goto('/visual/index.html?fixture=list-chip-pill&active=0&mode=light')
  await page.locator('[data-chip-active="true"]').waitFor()
  await page.evaluate(() => { document.querySelector('[data-chip-active="true"] span')!.textContent = '1234567' })
  await page.waitForTimeout(200)
  const got = await boxes(page)
  expect(got.pill.right, 'the pill covers the wider chip').toBeGreaterThanOrEqual(got.chip.right - 1)
  expect(got.count.right, 'and its count').toBeLessThanOrEqual(got.pill.right)
})
