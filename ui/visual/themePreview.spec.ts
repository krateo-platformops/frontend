/**
 * The Theme preview of the Platform tab: the menu labels in the viewer's language (Italian here, by catalog key), the sidebar
 * wide enough that no label is cut, and the ground and heading in the PREVIEWED mode when the page is in the other one.
 */
import { expect, test, type Page } from '@playwright/test'

const labels = (page: Page) => page.locator('.ant-menu-title-content')

test('the menu reads in Italian and no label is cut', async ({ page }) => {
  await page.goto('/visual/index.html?fixture=theme-preview&width=640&lang=it')
  await expect(labels(page).first()).toBeVisible()
  expect(await labels(page).allTextContents()).toEqual(['Dashboard', 'Composition', 'Impostazioni'])
  const cut = await labels(page).evaluateAll((items) => items.filter((item) => item.scrollWidth > item.clientWidth).length)
  expect(cut).toBe(0)
})

test('a dark preview on a light page has a dark ground and a light heading', async ({ page }) => {
  await page.goto('/visual/index.html?fixture=theme-preview&width=640&mode=light&preview=dark')
  const ground = page.getByTestId('theme-preview')
  await expect(ground).toBeVisible()
  const colours = await page.evaluate(() => {
    const layout = document.querySelector('[data-testid="theme-preview"]')!
    const heading = [...layout.querySelectorAll('.ant-typography')].find((node) => node.textContent === 'Compositions')!
    return { ground: getComputedStyle(layout).backgroundColor, heading: getComputedStyle(heading).color }
  })
  const brightness = (css: string) => css.match(/\d+/g)!.slice(0, 3).reduce((sum, part) => sum + Number(part), 0) / 3
  expect(brightness(colours.ground)).toBeLessThan(60)
  expect(brightness(colours.heading)).toBeGreaterThan(200)
})

const siderWidth = (page: Page) => page.locator('.ant-layout-sider').evaluate((node) => node.getBoundingClientRect().width)

test('the sidebar is as wide as its longest label up to a cap, and a longer label ends in an ellipsis', async ({ page }) => {
  await page.goto('/visual/index.html?fixture=theme-preview&width=640')
  await expect(labels(page).first()).toBeVisible()
  const fit = await siderWidth(page)
  expect(fit).toBeGreaterThanOrEqual(96)
  expect(fit).toBeLessThanOrEqual(168)
  expect(await labels(page).evaluateAll((items) => items.filter((item) => item.scrollWidth > item.clientWidth).length)).toBe(0)

  await page.goto('/visual/index.html?fixture=theme-preview&width=640&long=1')
  await expect(labels(page).first()).toBeVisible()
  expect(await siderWidth(page)).toBe(168)
  expect(await labels(page).evaluateAll((items) => items.filter((item) => item.scrollWidth > item.clientWidth).length)).toBeGreaterThan(0)
})

// The picture of the sample itself, which no other test draws: at 640 the button's words take one line, at 300 two.
for (const mode of ['light', 'dark'] as const) {
  for (const [width, lines] of [[640, 1], [300, 2]] as const) {
    test(`the sample ${width} wide, ${mode}: the button on ${lines} line(s), inside its card`, async ({ page }) => {
      await page.goto(`/visual/index.html?fixture=theme-preview&width=${width}&mode=${mode}`)
      const sample = page.getByTestId('theme-preview')
      const button = sample.getByRole('button', { name: 'Primary button' })
      await expect(button).toBeVisible()
      const card = (await sample.locator('.ant-card').boundingBox())!
      const box = (await button.boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width)
      if (lines === 1) {
        expect(box.height).toBe(32)
      } else {
        expect(box.height).toBeGreaterThan(32)
      }
      await expect(sample).toHaveScreenshot(`theme-preview-${width}-${mode}.png`)
    })
  }
}
