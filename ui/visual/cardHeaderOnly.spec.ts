/**
 * A CARD WITH ONLY A HEADER, MEASURED. The dashboard's "billing" card holds its title, a status pill and a button in the header (extraRefId) and
 * has no entry, yet drew an empty body: a ~35px strip under the header.
 *
 * The fixture (main.tsx `?fixture=card-header-only&width=<n>`) is such a card. It draws no body, and the lowest thing in the
 * header sits the card's padding above the card's bottom edge.
 */
import { expect, test } from '@playwright/test'

for (const width of [1240, 390]) {
  for (const mode of ['light', 'dark'] as const) {
    test(`${width}px ${mode}: a card with only a header draws no body, and the header closes it`, async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('K_user', JSON.stringify({ accessToken: 'fixture' })))
      await page.route('http://127.0.0.1:9/**', async (route) => {
        const isButton = route.request().url().includes('resource=buttons')
        const widgetData = isButton
          ? { actions: { navigate: [{ id: 'go', path: '/compositions', type: 'navigate' }] }, clickActionId: 'go', label: 'Open composition', size: 'middle', type: 'default' }
          : { allowedResources: ['buttons'], gap: 'small', items: [{ resourceRefId: 'open' }], vertical: false, wrap: true }
        const refs = isButton ? [] : [{ allowed: true, apiVersion: 'widgets.templates.krateo.io/v1beta1', id: 'open', name: 'open', namespace: 'krateo-system', path: '/call?resource=buttons&name=open', resource: 'buttons', verb: 'GET' }]
        await route.fulfill({ json: { apiVersion: 'widgets.templates.krateo.io/v1beta1', kind: isButton ? 'Button' : 'Flex', metadata: { name: 'x', namespace: 'krateo-system', uid: 'x' }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData } } })
      })
      await page.setViewportSize({ height: 400, width: 1440 })
      await page.goto(`/visual/index.html?fixture=card-header-only&width=${width}&mode=${mode}`)
      await page.getByText('Open composition').first()
        .waitFor()
      await page.evaluate(() => document.fonts.ready)
      const got = await page.getByTestId('card').evaluate((root) => {
        const card = root.querySelector('.ant-card')!
        const frame = card.getBoundingClientRect()
        const head = card.querySelector('.ant-card-head')!
        const lowest = Math.max(...[...head.querySelectorAll('*')].filter((element) => element.children.length === 0).map((element) => element.getBoundingClientRect().bottom))
        return { body: !!card.querySelector('.ant-card-body'), padding: parseFloat(getComputedStyle(head).paddingBottom), space: frame.bottom - lowest - parseFloat(getComputedStyle(card).borderBottomWidth) }
      })
      expect(got.body, 'no body').toBe(false)
      expect(got.space, `space under the header's content (padding ${got.padding})`).toBeLessThanOrEqual(got.padding + 4)
    })
  }
}
