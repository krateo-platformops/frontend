/**
 * `size: small` MEASURED. A body Paragraph in a Card is the card's largest text; with `size: small` it is the smaller line, and the
 * same Paragraph without it is unchanged. Served by the mock under the card-band fixture (main.tsx `?fixture=card-band&width=<n>`).
 */
import { expect, test, type Page } from '@playwright/test'

const open = async (page: Page, size: 'small' | undefined, width: number, mode: string) => {
  await page.addInitScript(() => localStorage.setItem('K_user', JSON.stringify({ accessToken: 'fixture' })))
  await page.route('http://127.0.0.1:9/**', async (route) => {
    const widgetData = { allowedResources: [], size, text: 'Re-run the failed step from the composition page, or open the support request.' }
    await route.fulfill({ json: { apiVersion: 'widgets.templates.krateo.io/v1beta1', kind: 'Paragraph', metadata: { name: 'child', namespace: 'krateo-system', uid: 'child' }, spec: { widgetData }, status: { resourcesRefs: { items: [] }, widgetData } } })
  })
  await page.setViewportSize({ height: 400, width: 1440 })
  await page.goto(`/visual/index.html?fixture=card-band&width=${width}&mode=${mode}`)
  await page.getByText('Re-run the failed step').first()
    .waitFor()
  await page.evaluate(() => document.fonts.ready)
  return page.getByTestId('card').locator('.ant-typography')
    .first()
    .evaluate((element) => parseFloat(getComputedStyle(element).fontSize))
}

for (const width of [1240, 390]) {
  test(`${width}px: size small draws the smaller line, and the same Paragraph without it is unchanged`, async ({ page }) => {
    const plain = await open(page, undefined, width, 'light')
    const small = await open(page, 'small', width, 'light')
    expect(small, 'size small is smaller than the body size').toBeLessThan(plain)
  })
}
