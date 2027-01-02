/**
 * A LIST CARD'S FOOTER AT A PHONE'S WIDTH, MEASURED (portal review: on a 390px page the third action, "Reject", was
 * cut at the card's edge and a long footer line ended in "(Dow…", losing the state and the date).
 *
 * The fixture (main.tsx `?fixture=list-card-foot`) renders one card with a provider line and three actions:
 *   narrow  326px: the actions do not fit beside the provider, so they wrap onto their own line, all inside the card;
 *   long    326px: a provider line longer than the card wraps and keeps its whole text, none of it cut;
 *   wide    760px: everything fits, and the footer is the one line it always was (actions on the provider's line).
 */
import { expect, test, type Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/visual/index.html?fixture=list-card-foot&mode=light')
  await page.getByTestId('wide').locator('.ant-card').waitFor()
  // The measurements are of settled boxes: wait for the web fonts, as the other layout specs do, so a late font swap cannot move a box mid-test.
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
})

const geometry = (page: Page, testId: string) => page.getByTestId(testId).evaluate((root) => {
  const card = root.querySelector('.ant-card')!.getBoundingClientRect()
  const foot = root.querySelector('[class*="_cardFoot_"]')!
  const provider = foot.querySelector('[class*="cardProvider"]')!
  const buttons = [...foot.querySelectorAll('button')].map((node) => node.getBoundingClientRect())
  const text = provider.getBoundingClientRect()
  return {
    buttonTops: buttons.map((box) => Math.round(box.top)),
    buttonsInside: buttons.every((box) => box.left >= card.left && box.right <= card.right),
    count: buttons.length,
    providerCut: provider.scrollWidth > provider.clientWidth,
    providerHeight: Math.round(text.height),
    providerInside: text.left >= card.left && text.right <= card.right,
    providerTop: Math.round(text.top),
  }
})

test('narrow: every action is inside the card, on a line of its own under the provider', async ({ page }) => {
  const geo = await geometry(page, 'narrow')
  expect(geo.count).toBe(3)
  expect(geo.buttonsInside, 'no action passes the card edge').toBe(true)
  expect(Math.min(...geo.buttonTops), 'the actions start below the provider').toBeGreaterThan(geo.providerTop)
})

test('a provider line longer than the card wraps and is not cut', async ({ page }) => {
  const geo = await geometry(page, 'long')
  const oneLine = (await geometry(page, 'wide')).providerHeight
  expect(geo.providerHeight, 'the long line takes a second line').toBeGreaterThan(oneLine * 1.5)
  expect(geo.providerInside).toBe(true)
  expect(geo.providerCut).toBe(false)
  expect(geo.buttonsInside).toBe(true)
})

test('wide: the footer is one line, the actions on the provider line', async ({ page }) => {
  const geo = await geometry(page, 'wide')
  expect(geo.buttonsInside).toBe(true)
  expect(new Set(geo.buttonTops).size, 'the three actions share one line').toBe(1)
  expect(Math.abs(geo.buttonTops[0] - geo.providerTop), 'and it is the provider line').toBeLessThan(16)
})

test('rowActionsDisplay: menu draws one kebab at the end of the footer, in place of the buttons', async ({ page }) => {
  const foot = page.getByTestId('menu').locator('[class*="_cardFoot_"]')
  await expect(foot.locator('button')).toHaveCount(1)
  const kebab = foot.getByRole('button')
  await expect(kebab).toHaveClass(/ant-dropdown-trigger/)
  const [card, box] = [await page.getByTestId('menu').locator('.ant-card').boundingBox(), await kebab.boundingBox()]
  expect(box!.x + box!.width, 'inside the card, at its end').toBeLessThanOrEqual(card!.x + card!.width)
  expect(box!.x, 'at its end').toBeGreaterThan(card!.x + card!.width / 2)
})

test('rowActionsDisplay: menu under an installed/update line: the kebab stays inside the card, at the footer\'s end', async ({ page }) => {
  const root = page.getByTestId('installed-menu')
  await expect(root).toContainText('Installed here')
  const foot = root.locator('[class*="_cardFoot_"]')
  await expect(foot.locator('button')).toHaveCount(1)
  const [card, box] = [await root.locator('.ant-card').boundingBox(), await foot.getByRole('button').boundingBox()]
  expect(box!.x + box!.width, 'inside the card').toBeLessThanOrEqual(card!.x + card!.width)
  expect(box!.x, 'at its end').toBeGreaterThan(card!.x + card!.width / 2)
  expect(box!.width, 'wide enough for a pointer').toBeGreaterThanOrEqual(24)
  await expect(root).toHaveScreenshot('ListCardFoot-installed-menu.png')
})
