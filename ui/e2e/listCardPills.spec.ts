/**
 * A LIST CARD'S PILLS AND DESCRIPTION, read in the real built app at 390 and 1240 px, three cards side by side whose pill rows are unequal:
 * a time token in a pill (`Test expired on {date:2026-12-12}`) is written as the time, never the braces; and a description is never shown beyond its two lines, whatever the card's height (the grid stretches the shorter cards to the tallest): never half a line, never text after the "...".
 * `E2E_SHOTS=<dir>` saves a picture, `E2E_DARK=1` draws it dark. The widget data is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = Number(process.env.E2E_PORT ?? 4174)
const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind,
  metadata: { name, namespace: 'krateo-public', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string, name: string) => ({
  allowed: true,
  id,
  path: `/call?resource=${resource}&apiVersion=widgets.templates.krateo.io/v1beta1&name=${name}&namespace=krateo-public`,
  payload: {},
  verb: 'GET',
})

const SHOTS = process.env.E2E_SHOTS ?? ''
const DARK = process.env.E2E_DARK === '1'
test.use({ colorScheme: DARK ? 'dark' : 'light' })

const DESC = 'A private PostgreSQL 17 database on a machine created with the virtual machine blueprint: encrypted, backed up every night, patched by the platform and kept inside the tenant network.'
const list = {
  dataSource: [
    { category: 'Database', description: DESC, id: 'one', name: 'AWS PostgreSQL database', tag: 'Tested · beta', version: 'v0.6.0 · AWS' },
    { category: 'Environment', description: DESC, id: 'two', name: 'Web app', tag: 'Krateo certified', version: 'v0.1.1 · any cluster' },
    { category: 'Environment', description: DESC, id: 'three', name: 'Team workspace', tag: 'Test expired on {date:2026-12-12}', version: 'v0.1.3 · any cluster' },
  ],
  // Like the Marketplace: one column on a phone, three from a tablet up.
  grid: { gutter: 16, lg: 3, md: 3, sm: 1, xl: 3, xs: 1, xxl: 3 },
  itemTemplate: {
    description: '{description}',
    extraTag: { color: 'orange', text: '{tag}' },
    primaryText: '{name}',
    rowVariant: 'card',
    secondaryText: '{category}',
    subPrimaryText: '{version}',
  },
}
const fixtures: Record<string, unknown> = {
  cards: widget('Listy', 'cards', list),
  'page-cards': widget('Flex', 'page-cards', { allowedResources: ['listies'], items: [{ resourceRefId: 'cards' }], vertical: true }, [ref('cards', 'listies', 'cards')]),
}

const open = async (page: Page, width: number) => {
  await page.setViewportSize({ height: 700, width })
  const snowplow = `http://localhost:${PORT}/sp`
  await page.route('**/config/config.json', (target) => target.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (target) => {
    const body = fixtures[new URL(target.request().url()).searchParams.get('name') ?? '']
    return target.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/public/cards')
  await expect(page.getByText('Team workspace')).toBeVisible()
}
const shot = async (page: Page, width: number) => {
  if (SHOTS) { await page.screenshot({ fullPage: true, path: `${SHOTS}/cards-${DARK ? 'dark' : 'light'}-${width}.png` }) }
}

for (const width of [390, 1240]) {
  test.describe(`cards with unequal pill rows at ${width}px`, () => {
    test('the time token in the pill is the time, and its title is plain text', async ({ page }) => {
      await open(page, width)
      const pill = page.locator('.ant-tag').filter({ hasText: 'Test expired on' })
      await expect(pill).toHaveCount(1)
      expect(await pill.textContent()).not.toContain('{date:')
      await expect(pill.locator('time')).toHaveCount(1)
      // Written in full, not cut: the words fit their pill, on the phone's one column as in three.
      expect(await pill.locator('[class*="clipped"]').evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
      expect(await pill.locator('[title]').first().getAttribute('title')).not.toContain('{')
      await shot(page, width)
    })

    test('a description is never taller than its two lines, in every card', async ({ page }) => {
      await open(page, width)
      const heights = await page.locator('[class*="cardDesc"]').evaluateAll((nodes) => nodes.map((node) => {
        const style = getComputedStyle(node)
        return { height: node.getBoundingClientRect().height, line: Number.parseFloat(style.lineHeight) }
      }))
      expect(heights).toHaveLength(3)
      for (const { height, line } of heights) { expect(height).toBeLessThanOrEqual(line * 2 + 1) }
    })
  })
}
