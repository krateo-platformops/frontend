/**
 * `subSecondaryPlacement` and `reserveActionSlot` MEASURED on an installed-blueprints list (a status tag and a button on each row, and a
 * reason on the row that has no button). The fixture is main.tsx `?fixture=list-row-fields&width=<n>&lang=<en|it>&placement=<left|right>&reserve=<0|1>`.
 *
 * `left` puts the reason under the version line, at the same x, and takes it out of the right-hand block. `reserve` makes the tag end at the
 * same x on every row, the one with no button included. Both off: what the list drew before (the control).
 */
import { expect, type Page, test } from '@playwright/test'

const read = async (page: Page, query: string, width: number) => {
  await page.setViewportSize({ height: 600, width: 1440 })
  await page.goto(`/visual/index.html?fixture=list-row-fields&width=${width}&${query}`)
  await page.getByTestId('list').locator('.ant-list-item')
    .first()
    .waitFor()
  await page.evaluate(() => document.fonts.ready)
  return page.getByTestId('list').locator('.ant-list-item')
    .evaluateAll((items) => items.map((item) => {
      const box = (selector: string) => item.querySelector(selector)?.getBoundingClientRect()
      const tag = box('.ant-tag')
      const description = item.querySelector('[class*="metaDescription"]')
      return {
        buttonLeft: item.querySelector('button')?.getBoundingClientRect().left,
        descriptionHasReason: description?.textContent?.includes('OCI') || description?.textContent?.includes('chart non') || false,
        reasonLeft: [...item.querySelectorAll('div, span')].find((node) => node.children.length === 0 && /OCI|chart non/.test(node.textContent ?? ''))?.getBoundingClientRect().left,
        tagRight: tag?.right,
        versionLeft: description?.firstElementChild?.getBoundingClientRect().left ?? description?.getBoundingClientRect().left,
      }
    }))
}

for (const width of [1240, 390]) {
  for (const mode of ['light', 'dark'] as const) {
    test(`${width}px ${mode}: placement left draws the reason under the version, at its x`, async ({ page }) => {
      const rows = await read(page, `mode=${mode}&placement=left`, width)
      const [, row] = rows
      expect(row.descriptionHasReason, 'the reason is in the text block').toBe(true)
      expect(Math.abs((row.reasonLeft ?? -1) - (row.versionLeft ?? -2)), 'same x as the version line').toBeLessThanOrEqual(1)
    })

    test(`${width}px ${mode}: unset keeps the reason at the end of the row`, async ({ page }) => {
      const rows = await read(page, `mode=${mode}`, width)
      expect(rows[1].descriptionHasReason).toBe(false)
    })
  }
}

for (const mode of ['light', 'dark'] as const) {
  test(`1240px ${mode}: reserveActionSlot lines every tag up; unset leaves the row without a button wider`, async ({ page }) => {
    const reserved = await read(page, `mode=${mode}&reserve=1&placement=left`, 1240)
    expect(new Set(reserved.map((row) => Math.round(row.tagRight ?? 0))).size, 'one right edge for every tag').toBe(1)
    const control = await read(page, `mode=${mode}&placement=left`, 1240)
    expect(new Set(control.map((row) => Math.round(row.tagRight ?? 0))).size, 'without it the row with no button ends further right').toBeGreaterThan(1)
  })
}

for (const mode of ['light', 'dark'] as const) {
  for (const query of ['', '&placement=left&reserve=1']) {
    test(`390px ${mode}${query}: actions that wrap under the text start at the text's left edge`, async ({ page }) => {
      const [first] = await read(page, `mode=${mode}${query}`, 390)
      expect(Math.abs((first.buttonLeft ?? -1) - (first.versionLeft ?? -2))).toBeLessThanOrEqual(1)
    })
  }
}

for (const width of [1240, 390]) {
  for (const [mode, lang] of [['light', 'en'], ['dark', 'it']] as const) {
    test(`${width}px ${mode} ${lang}: a card's extraTag sits beside its state tag, and wraps to its own line when the card is narrow`, async ({ page }) => {
      await page.setViewportSize({ height: 600, width: 1440 })
      await page.goto(`/visual/index.html?fixture=list-card-extra-tag&width=${width}&mode=${mode}&lang=${lang}`)
      await page.getByTestId('list').locator('.ant-list-item')
        .first()
        .waitFor()
      await page.evaluate(() => document.fonts.ready)
      const cards = await page.getByTestId('list').locator('.ant-list-item')
        .evaluateAll((items) => items.map((item) => {
          const tags = [...item.querySelectorAll('.ant-tag')].map((tag) => tag.getBoundingClientRect())
          const card = item.getBoundingClientRect()
          return { cut: tags.some((tag) => tag.right > card.right + 1), tops: tags.map((tag) => Math.round(tag.top)) }
        }))
      expect(cards.map((card) => card.tops.length), 'the pill is drawn where the item has one').toEqual([2, 2, 1])
      expect(cards.every((card) => !card.cut), 'no pill runs out of its card').toBe(true)
      const lines = new Set(cards[0].tops).size
      if (width === 1240) {
        expect(lines, 'one line at a desktop width').toBe(1)
      } else {
        expect(lines, 'its own line at a phone width').toBeGreaterThan(1)
      }
    })
  }
}
