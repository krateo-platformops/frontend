/**
 * THE CARD HEADER'S EXTRA TEXT AND ITS BUTTON, MEASURED. At 1240 "0 of 4 done" touched the "Hide this guide" button; at 390 they stood one
 * under the other with different left edges. The `tooltip` question mark stood alone at the card's far right.
 *
 * The fixture (main.tsx `?fixture=card-header-extra&width=<n>`) is a Card with a title, a question mark, an `extra` text and an
 * `extraRefId` Button, in a column of the given width on a wide page. Wanted at every width: the text and the button on one line, centred on
 * each other, a gap apart, text left of the button; the question mark directly after the title; at the right only the extra and the button.
 */
import { expect, test, type Page } from '@playwright/test'

const open = async (page: Page, width: number) => {
  await page.addInitScript(() => localStorage.setItem('K_user', JSON.stringify({ accessToken: 'fixture' })))
  await page.route('http://127.0.0.1:9/**', async (route) => {
    const widgetData = { actions: { navigate: [{ id: 'go', path: '/x', type: 'navigate' }] }, clickActionId: 'go', label: 'Hide this guide', size: 'middle' }
    await route.fulfill({ json: { apiVersion: 'widgets.templates.krateo.io/v1beta1', kind: 'Button', metadata: { name: 'hide', namespace: 'krateo-system', uid: 'hide' }, spec: { widgetData }, status: { resourcesRefs: { items: [] }, widgetData } } })
  })
  await page.setViewportSize({ height: 700, width: 1440 })
  await page.goto(`/visual/index.html?fixture=card-header-extra&width=${width}&mode=light`)
  await page.getByRole('button', { name: 'Hide this guide' }).waitFor()
  await page.evaluate(() => document.fonts.ready)
}

const measure = (page: Page) => page.getByTestId('card').evaluate((card) => {
  const rect = (element: Element) => element.getBoundingClientRect()
  const extra = card.querySelector('.ant-card-extra')!
  const range = document.createRange()
  const textNode = [...extra.childNodes].find((node) => node.nodeType === 3)!
  range.selectNodeContents(textNode)
  const text = range.getBoundingClientRect()
  const button = rect(extra.querySelector('button')!)
  const title = card.querySelector('[class*="_text_"]')!.getBoundingClientRect()
  const help = rect(card.querySelector('.ant-card-head-title button')!)
  const box = rect(card)
  return {
    buttonLeft: button.left,
    buttonMid: button.top + button.height / 2,
    buttonRight: button.right,
    buttonTop: button.top,
    cardLeft: box.left,
    cardRight: box.right,
    helpLeft: help.left,
    helpMid: help.top + help.height / 2,
    textMid: text.top + text.height / 2,
    textRight: text.right,
    titleMid: title.top + title.height / 2,
    titleRight: title.right,
  }
})

for (const width of [1240, 390, 320]) {
  test(`${width}px card: text and button on one centred line a gap apart, the question mark after the title`, async ({ page }) => {
    await open(page, width)
    const got = await measure(page)
    expect(Math.abs(got.textMid - got.buttonMid), 'text and button centred on one line').toBeLessThanOrEqual(2)
    expect(got.buttonLeft - got.textRight, 'a normal gap between the text and the button').toBeGreaterThanOrEqual(8)
    expect(got.buttonRight, 'the button inside the card').toBeLessThanOrEqual(got.cardRight)
    expect(got.helpLeft - got.titleRight, 'the question mark stands right after the title').toBeLessThanOrEqual(16)
    expect(got.helpLeft, 'the question mark is not at the far right').toBeLessThan(got.textRight)
    expect(Math.abs(got.helpMid - got.titleMid), 'the question mark is level with the title').toBeLessThanOrEqual(6)
  })
}
