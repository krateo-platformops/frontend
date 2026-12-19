/**
 * A 376px column (the composition page's right side), measured in a real browser.
 * - Alert with `actions`: the button leaves the title row for a row of its own under the description when the alert's container is
 *   narrow (auto), and stays at the end in a wide one.
 * - Descriptions `variant: form`, `labelLayout: inline`: the labels sit beside their values in 376px.
 * - Table: a cell's `color` draws a plain status word in the theme's status ink, not a Tag.
 */
import { expect, test, type Page } from '@playwright/test'

const modes = ['light', 'dark'] as const

const openAlert = async (page: Page, query: string, mode: string) => {
  await page.setViewportSize({ height: 700, width: 1000 })
  await page.addInitScript(() => localStorage.setItem('K_user', JSON.stringify({ accessToken: 'fixture' })))
  await page.route('http://127.0.0.1:9/**', async (route) => {
    const widgetData = { actions: { navigate: [{ id: 'go', path: '/x', type: 'navigate' }] }, clickActionId: 'go', label: 'Update now', size: 'middle', type: 'primary' }
    await route.fulfill({ json: { apiVersion: 'widgets.templates.krateo.io/v1beta1', kind: 'Button', metadata: { name: 'update-now', namespace: 'krateo-system', uid: 'u' }, spec: { widgetData }, status: { resourcesRefs: { items: [] }, widgetData } } })
  })
  await page.goto(`/visual/index.html?fixture=narrow-alert-actions&${query}&mode=${mode}`)
  await page.getByRole('button', { name: 'Update now' }).waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
}

const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!

for (const mode of modes) {
  test(`Alert in 376px: the button sits on its own row under the description, left-aligned · ${mode}`, async ({ page }) => {
    await openAlert(page, 'width=376', mode)
    const description = await box(page, '.ant-alert-description')
    const button = await box(page, '.ant-alert button')
    expect(button.y).toBeGreaterThanOrEqual(description.y + description.height - 1)
    // Left-aligned with the text column (under the title and description), not under the icon.
    expect(Math.abs(button.x - description.x)).toBeLessThan(2)
    // The description keeps a readable measure: several words a line, not one.
    expect(description.width).toBeGreaterThan(200)
    await expect(page.getByTestId('column')).toHaveScreenshot(`narrow-alert-actions-376-${mode}.png`)
  })

  test(`Alert in 900px: the button stays at the end beside the text · ${mode}`, async ({ page }) => {
    await openAlert(page, 'width=900', mode)
    const description = await box(page, '.ant-alert-description')
    const button = await box(page, '.ant-alert button')
    const alert = await box(page, '.ant-alert')
    expect(button.y).toBeLessThan(description.y + description.height)
    expect(button.x + button.width).toBeGreaterThan(alert.x + alert.width - 40)
    await expect(page.getByTestId('column')).toHaveScreenshot(`narrow-alert-actions-900-${mode}.png`)
  })

  test(`Descriptions inline in 376px: each label is beside its value · ${mode}`, async ({ page }) => {
    await page.goto(`/visual/index.html?fixture=narrow-descriptions-inline&width=376&mode=${mode}`)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(300)
    const rows = await page.evaluate(() => [...document.querySelectorAll('[class*="fieldLabel"]')].map((label) => {
      const value = label.nextElementSibling!.getBoundingClientRect()
      const own = label.getBoundingClientRect()
      return { beside: value.left >= own.right - 1 && Math.abs(value.top - own.top) < 8, valueWidth: value.width }
    }))
    expect(rows).toHaveLength(4)
    for (const row of rows) {
      expect(row.beside).toBe(true)
      expect(row.valueWidth).toBeGreaterThanOrEqual(160)
    }
    await expect(page.getByTestId('column')).toHaveScreenshot(`narrow-descriptions-inline-${mode}.png`)
  })

  test(`Table status words: coloured text, no Tag · ${mode}`, async ({ page }) => {
    await page.goto(`/visual/index.html?fixture=table-status-words&mode=${mode}`)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(300)
    await expect(page.locator('.ant-tag')).toHaveCount(0)
    const colours = await page.evaluate(() => ['Ready', 'Degraded', 'Failed', 'Unknown'].map((word) => getComputedStyle([...document.querySelectorAll('td span')].find((el) => el.textContent === word)!).color))
    expect(new Set(colours).size).toBe(4)
    await expect(page.locator('.ant-table-wrapper').first()).toHaveScreenshot(`table-status-words-${mode}.png`)
  })

  test(`PageHeader tag placement: the state pill under the title, the badges under the subtitle · ${mode}`, async ({ page }) => {
    await page.goto(`/visual/index.html?fixture=page-header-tag-placement&mode=${mode}`)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(300)
    const top = async (text: string) => (await page.getByText(text, { exact: true }).first().boundingBox())!.y
    const title = await top('storefront')
    const ready = await top('Ready')
    const subtitle = await top('Composition · acme · created 3 weeks ago')
    const blueprint = await top('Blueprint 1.3.2')
    const certified = await top('Certified')
    expect(ready).toBeGreaterThan(title + 10)
    expect(subtitle).toBeGreaterThan(ready + 10)
    expect(blueprint).toBeGreaterThan(subtitle + 10)
    expect(Math.abs(certified - blueprint)).toBeLessThan(4)
    await expect(page.getByTestId('header')).toHaveScreenshot(`page-header-tag-placement-${mode}.png`)
  })

  test(`Listy caption word that runs an action: drawn as the caption's link · ${mode}`, async ({ page }) => {
    await page.goto(`/visual/index.html?fixture=caption-action-link&mode=${mode}`)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(300)
    const word = page.getByRole('button', { name: 'See what changes' })
    const caption = (await page.locator('[class*="statCaption"]').boundingBox())!
    const box = (await word.boundingBox())!
    // On the caption's own line, in the link colour (not the muted caption ink).
    expect(box.y).toBeGreaterThanOrEqual(caption.y - 2)
    expect(box.y + box.height).toBeLessThanOrEqual(caption.y + caption.height + 2)
    const [wordColour, captionColour] = await Promise.all([word.evaluate((el) => getComputedStyle(el).color), page.locator('[class*="statCaption"]').evaluate((el) => getComputedStyle(el).color)])
    expect(wordColour).not.toBe(captionColour)
    await expect(page.getByTestId('tile')).toHaveScreenshot(`caption-action-link-${mode}.png`)
  })
}
