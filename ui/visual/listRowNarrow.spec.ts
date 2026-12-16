/**
 * A DEFAULT LIST ROW IN A NARROW COLUMN, MEASURED (portal review at 390: the provider text and the pill kept their full
 * width and the row's own text was squeezed to one word a line; the time touched the text).
 *
 * The fixture (main.tsx `?fixture=list-row-narrow`) renders two rows with a description, a long provider text, a time, a pill
 * and the kebab, in a 300px column and in a 760px one, on the same wide page (the row's own width decides, not the window's):
 *   row-narrow  the row's text keeps at least 60% of the row, the right-hand part goes on a line below it, nothing passes the edge;
 *   row-wide    the row is the one line it was: the right-hand part beside the text.
 */
import { expect, test, type Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/visual/index.html?fixture=list-row-narrow&mode=light')
  await page.getByTestId('row-wide').locator('li').first()
    .waitFor()
})

const measure = (page: Page, testId: string) => page.getByTestId(testId).locator('li').first()
  .evaluate((item) => {
    const row = item.getBoundingClientRect()
    const meta = item.children[0].getBoundingClientRect()
    const extra = item.querySelector('[class*="_extra_"]')!.getBoundingClientRect()
    const past = [...item.children].some((child) => child.getBoundingClientRect().right > row.right + 0.5)
    return { extraTop: extra.top, metaBottom: meta.bottom, metaShare: meta.width / row.width, past }
  })

test('narrow: the text keeps most of the row, the right-hand part goes below it, nothing passes the edge', async ({ page }) => {
  const got = await measure(page, 'row-narrow')
  expect(got.metaShare, 'the row text is not squeezed').toBeGreaterThanOrEqual(0.6)
  expect(got.extraTop, 'the right-hand part is below the text').toBeGreaterThanOrEqual(got.metaBottom - 1)
  expect(got.past).toBe(false)
})

test('wide: the right-hand part stays beside the text, as before', async ({ page }) => {
  const got = await measure(page, 'row-wide')
  expect(got.extraTop, 'beside, not below').toBeLessThan(got.metaBottom)
  expect(got.past).toBe(false)
})

test('narrow: the three dots sit at the right end of the title line', async ({ page }) => {
  const got = await page.getByTestId('row-narrow').locator('li').first()
    .evaluate((item) => {
      const title = item.querySelector('[class*="metaTitle"]')!.getBoundingClientRect()
      const dots = item.querySelector('.ant-list-item-action')!.getBoundingClientRect()
      return { dotsBottom: dots.bottom, dotsTop: dots.top, titleBottom: title.bottom, titleTop: title.top }
    })
  expect(got.dotsTop, 'not below the title line').toBeLessThanOrEqual(got.titleBottom)
  expect(got.dotsBottom, 'not above the title line').toBeGreaterThanOrEqual(got.titleTop)
})
