/**
 * A WIDGET INSIDE A STEP takes the step's full width. The step's details were an inline-flex box, which shrinks to its
 * content: a code block ("How to fix") was as wide as its longest line, and left a gap at the right on a wide card.
 * The fixture (`?fixture=steps-widget&width=<n>`) serves, by mock, a vertical Flex (`align: stretch`) with a Markdown whose fenced shell script is the code block (as the incident page's How to fix step) into the second step. Wanted: the widget's
 * right edge is the step's right edge, at 1240 and at 390.
 */
import { expect, test, type Page } from '@playwright/test'

const open = async (page: Page, width: number, lang: string, mode: string) => {
  await page.addInitScript(() => localStorage.setItem('K_user', JSON.stringify({ accessToken: 'fixture' })))
  const text = lang === 'it' ? 'Una risorsa non è pronta. Esegui questo per vedere perché.' : 'A resource is not ready. Run this to see why.'
  const markdown = `${text}\n\n\`\`\`\n#!/usr/bin/env bash\nset -euo pipefail\nkubectl describe composition demo -n demo-system\n\`\`\``
  const widget = (kind: string, name: string, widgetData: object, items: object[] = []) => ({ apiVersion: 'widgets.templates.krateo.io/v1beta1', kind, metadata: { name, namespace: 'krateo-system', uid: name }, spec: { widgetData }, status: { resourcesRefs: { items }, widgetData } })
  const mdRef = { allowed: true, apiVersion: 'widgets.templates.krateo.io/v1beta1', id: 'md', name: 'md', namespace: 'krateo-system', path: '/call?resource=markdowns&apiVersion=widgets.templates.krateo.io/v1beta1&name=md&namespace=krateo-system', resource: 'markdowns', verb: 'GET' }
  await page.route('http://127.0.0.1:9/**', async (route) => {
    const isMarkdown = route.request().url().includes('name=md')
    await route.fulfill({ json: isMarkdown
      ? widget('Markdown', 'md', { markdown })
      : widget('Flex', 'fix', { align: 'stretch', allowedResources: ['markdowns'], gap: 'small', items: [{ resourceRefId: 'md' }], vertical: true }, [mdRef]) })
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
            // The widget's own root: the renderer's wrapper around it is `display: contents`, with no box of its own.
            const widget = stack.querySelector('.ant-flex')!
            return { step: step.getBoundingClientRect().right, widget: widget.getBoundingClientRect().right }
          })
        expect(Math.abs(edges.widget - edges.step), 'the gap at the right of the widget').toBeLessThanOrEqual(1)
        await expect(page.getByTestId('steps')).toHaveScreenshot(`steps-widget-${width}-${mode}-${lang}.png`)
      })
    }
  }
}
