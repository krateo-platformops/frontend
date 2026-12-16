/**
 * LIST CARDS WITHOUT TEXT ARE AS LOW AS THEIR CONTENT, MEASURED. A card's description kept a 3em minimum height, so cards with
 * a short text or none showed a blank band (service desk, alerts, the first-visit blueprints).
 *
 * The fixture (main.tsx `?fixture=list-card-no-text`) draws two card grids with a header, at the viewport's width:
 *   mixed    a card with one line of text, one with several and one with none: the cards of a row are as high as the tallest
 *            (the grid stretches them) and their footers sit on the same line at the bottom;
 *   no-text  no card has text: the row is lower than the one with text, by about the room a description takes;
 * and in both the first row of cards is a gutter (16px) below the line under the header, like the gap between the cards.
 */
import { expect, test, type Page } from '@playwright/test'

const open = async (page: Page, width: number) => {
  await page.setViewportSize({ height: 900, width })
  await page.goto('/visual/index.html?fixture=list-card-no-text&mode=light')
  await page.getByTestId('mixed').locator('.ant-card')
    .first()
    .waitFor()
  await page.evaluate(() => document.fonts.ready)
}

interface Box { bottom: number; foot: number; height: number; top: number }
const boxes = (page: Page, id: string): Promise<Box[]> => page.getByTestId(id).locator('.ant-card')
  .evaluateAll((list) => list.map((card) => {
    const rect = card.getBoundingClientRect()
    const foot = card.querySelector('[class*="_cardFoot_"]')!.getBoundingClientRect()
    return { bottom: rect.bottom, foot: foot.bottom, height: rect.height, top: rect.top }
  }))

for (const width of [1240, 390]) {
  test(`${width}px: cards of one row are as high as the tallest, with the footer at the bottom`, async ({ page }) => {
    await open(page, width)
    const got = await boxes(page, 'mixed')
    if (width > 575) {
      expect(new Set(got.map((card) => Math.round(card.height))).size, 'one height in the row').toBe(1)
      expect(new Set(got.map((card) => Math.round(card.foot))).size, 'the footers on one line').toBe(1)
    }
    for (const card of got) { expect(card.bottom - card.foot, 'the footer sits at the bottom of the card').toBeLessThan(24) }
  })

  test(`${width}px: a card with no text has no blank band`, async ({ page }) => {
    await open(page, width)
    const mixed = await boxes(page, 'mixed')
    const none = await boxes(page, 'no-text')
    const tallest = Math.max(...mixed.map((card) => card.height))
    expect(none[0].height, 'lower than a card that has text').toBeLessThan(tallest - 20)
    expect(new Set(none.map((card) => Math.round(card.height))).size, 'one height').toBe(1)
    const desc = await page.getByTestId('no-text').locator('[class*="_cardDesc_"]')
      .count()
    expect(desc, 'no empty description element').toBe(0)
  })

  test(`${width}px: the first row of cards keeps a gutter below the header's line`, async ({ page }) => {
    await open(page, width)
    const gaps = await Promise.all(['mixed', 'no-text'].map((id) => page.getByTestId(id).evaluate((root) => root.querySelector('.ant-card')!.getBoundingClientRect().top - root.querySelector('.ant-list-header')!.getBoundingClientRect().bottom)))
    for (const gap of gaps) {
      expect(gap, 'the gutter under the header').toBeGreaterThanOrEqual(15)
      expect(gap, 'not more than the gutter').toBeLessThanOrEqual(17)
    }
  })
}
