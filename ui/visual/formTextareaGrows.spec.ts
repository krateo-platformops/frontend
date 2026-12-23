import { expect, type Page, test } from '@playwright/test'

/**
 * A multi-line text box grows with its text: a prefilled one shows all of it when the form opens, one with `maxRows` stops there and scrolls,
 * an empty one keeps its `rows`, and typing makes it taller. At a desktop and at a phone width; the pictures are kept in the test's output folder.
 */
const sizeOf = (page: Page, label: string) =>
  page.getByLabel(label, { exact: true }).evaluate((element) => {
    const area = element as HTMLTextAreaElement
    return { client: area.clientHeight, scroll: area.scrollHeight }
  })

for (const width of [1240, 390]) {
  test(`a text box grows with its text · ${width}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ height: 1600, width: width + 32 })
    await page.goto(`/visual/index.html?fixture=form-textarea-grows&width=${width}&mode=light`)
    await expect(page.getByRole('button', { name: 'Send' })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)

    // opened with 14 lines in it: every line is shown, nothing hidden below
    await expect.poll(async () => {
      const { client, scroll } = await sizeOf(page, 'Request')
      return scroll - client
    }).toBeLessThanOrEqual(1)
    const request = await sizeOf(page, 'Request')
    expect(request.client).toBeGreaterThan(14 * 18)

    // `maxRows: 5`: five lines high, the rest scrolls inside the box
    const capped = await sizeOf(page, 'Capped')
    expect(capped.client).toBeLessThan(request.client / 2)
    expect(capped.scroll).toBeGreaterThan(capped.client + 20)

    // empty: its own `rows` (4), and typing makes it taller
    const before = await sizeOf(page, 'Empty')
    expect(before.client).toBeLessThan(capped.client)
    await page.getByLabel('Empty', { exact: true }).fill(Array.from({ length: 9 }, (_, index) => `typed ${index}`).join('\n'))
    await expect.poll(async () => (await sizeOf(page, 'Empty')).client).toBeGreaterThan(before.client + 60)
    // the box is taller than before one step ahead of its last height: it has grown to all its text only when nothing is left to scroll
    await expect.poll(async () => {
      const { client, scroll } = await sizeOf(page, 'Empty')
      return scroll - client
    }).toBeLessThanOrEqual(1)

    await page.screenshot({ fullPage: true, path: testInfo.outputPath(`form-textarea-grows-${width}.png`) })
  })
}

// A request form with a long message at a phone width: the box grows, the page grows with it, and the button is reached by ordinary scrolling.
test('a long message in a request form keeps the button reachable by scrolling · 390', async ({ page }, testInfo) => {
  await page.setViewportSize({ height: 700, width: 422 })
  await page.goto('/visual/index.html?fixture=form-textarea-request&width=390&mode=light')
  const message = page.getByLabel('Why do you need an account', { exact: true })
  await expect(message).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await message.fill(Array.from({ length: 60 }, (_, index) => `Line ${index + 1}: our team needs access to the shared project to follow the migration.`).join('\n'))
  await expect.poll(async () => message.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1)
  const button = page.getByRole('button', { name: 'Send request' })
  await page.mouse.move(200, 20)
  // one wheel turn as long as the way down to the button, then the page itself shows whether the button is reached
  const wayDown = await button.evaluate((element) => Math.max(0, element.getBoundingClientRect().bottom - window.innerHeight))
  await page.mouse.wheel(0, wayDown)
  await expect(button).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: testInfo.outputPath('form-textarea-request-390.png') })
})
