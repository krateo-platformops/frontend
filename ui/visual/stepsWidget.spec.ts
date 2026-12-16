/**
 * A WIDGET INSIDE A STEP takes the step's full width. The step's details were an inline-flex box, which shrinks to its
 * content: a code block ("How to fix") was as wide as its longest line, and left a gap at the right on a wide card.
 * The fixture (`?fixture=steps-widget&width=<n>`) serves a YamlViewer by mock into the second step. Wanted: the widget's
 * right edge is the step's right edge, at 1240 and at 390.
 */
import { expect, test, type Page } from '@playwright/test'

const open = async (page: Page, width: number, lang: string, mode: string) => {
  await page.addInitScript(() => localStorage.setItem('K_user', JSON.stringify({ accessToken: 'fixture' })))
  await page.route('http://127.0.0.1:9/**', async (route) => {
    const widgetData = { json: JSON.stringify({ kubectl: 'describe composition demo' }), name: 'fix', namespace: 'krateo-system' }
    await route.fulfill({ json: { apiVersion: 'widgets.templates.krateo.io/v1beta1', kind: 'YamlViewer', metadata: { name: 'fix', namespace: 'krateo-system', uid: 'fix' }, spec: { widgetData }, status: { resourcesRefs: { items: [] }, widgetData } } })
  })
  await page.setViewportSize({ height: 700, width: 1300 })
  await page.goto(`/visual/index.html?fixture=steps-widget&width=${width}&lang=${lang}&mode=${mode}`)
  await page.getByTestId('steps').locator('code').first()
    .waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(200)
}

for (const lang of ['en', 'it']) {
  for (const mode of ['light', 'dark']) {
    for (const width of [1240, 390]) {
      test(`the widget in a step is as wide as the step, ${width}px, ${lang}, ${mode}`, async ({ page }) => {
        await open(page, width, lang, mode)
        const edges = await page.getByTestId('steps').locator('ol > li').nth(1)
          .evaluate((step) => {
            const stack = step.querySelector('[class*="descriptionStack"]')!
            const widget = stack.lastElementChild as HTMLElement
            return { step: step.getBoundingClientRect().right, widget: widget.getBoundingClientRect().right }
          })
        expect(Math.abs(edges.widget - edges.step), 'the gap at the right of the widget').toBeLessThanOrEqual(1)
        await expect(page.getByTestId('steps')).toHaveScreenshot(`steps-widget-${width}-${mode}-${lang}.png`)
      })
    }
  }
}
