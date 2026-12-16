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

const cards = (page: Page, id: string) => page.getByTestId(id).locator('.ant-card')
const boxes = async (page: Page, id: string) => {
  const list = cards(page, id)
  const out: Array<{ bottom: number, foot: number, height: number, top: number }> = []
  for (let i = 0; i < await list.count(); i++) {
    out.push(await list.nth(i).evaluate((card) => {
      const r = card.getBoundingClientRect()
      const foot = card.querySelector('[class*="_cardFoot_"]')!.getBoundingClientRect()
      return { bottom: r.bottom, foot: foot.bottom, height: r.height, top: r.top }
    }))
  }
  return out
}

for (const width of [1240, 390]) {
  test(`${width}px: cards of one row are as high as the tallest, with the footer at the bottom`, async ({ page }) => {
    await open(page, width)
    const got = await boxes(page, 'mixed')
    if (width > 575) {
      expect(new Set(got.map((c) => Math.round(c.height))).size, 'one height in the row').toBe(1)
      expect(new Set(got.map((c) => Math.round(c.foot))).size, 'the footers on one line').toBe(1)
    }
    for (const card of got) { expect(card.bottom - card.foot, 'the footer sits at the bottom of the card').toBeLessThan(24) }
  })

  test(`${width}px: a card with no text has no blank band`, async ({ page }) => {
    await open(page, width)
    const mixed = await boxes(page, 'mixed')
    const none = await boxes(page, 'no-text')
    const tallest = Math.max(...mixed.map((c) => c.height))
    expect(none[0].height, 'lower than a card that has text').toBeLessThan(tallest - 20)
    expect(new Set(none.map((c) => Math.round(c.height))).size, 'one height').toBe(1)
    const desc = await page.getByTestId('no-text').locator('[class*="_cardDesc_"]')
      .count()
    expect(desc, 'no empty description element').toBe(0)
  })

  test(`${width}px: the first row of cards keeps a gutter below the header's line`, async ({ page }) => {
    await open(page, width)
    for (const id of ['mixed', 'no-text']) {
      const [header, first, second] = await page.getByTestId(id).evaluate((root) => {
        const rect = (selector: string, index = 0) => root.querySelectorAll(selector)[index].getBoundingClientRect()
        return [rect('.ant-list-header').bottom, rect('.ant-card').top, rect('.ant-card', 1)]
      }) as [number, number, DOMRect | { top: number, bottom: number, left: number }]
      expect(first - header, `${id}: a gutter under the header`).toBeGreaterThanOrEqual(15)
      expect(first - header, `${id}: not more than the gutter`).toBeLessThanOrEqual(17)
      void second
    }
  })
}
