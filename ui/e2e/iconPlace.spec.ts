/**
 * THE PLACE OF AN ICON THE PROGRAM DOES NOT CARRY, in the real built app at 390 and 1240 px: a Card whose icon is outside the carried ones keeps
 * the icon's place, at its final size, while the file with every icon is on its way (the card does not change size when the icon arrives), and
 * the file is fetched by itself once the page is read and the browser idle, not only because that icon asked. When the file cannot be had the
 * place stays empty and the page works. `E2E_SHOTS=<dir>` saves the pictures (before/after), `E2E_DARK=1` draws them dark. The widget data is mocked
 * with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page, type Route } from '@playwright/test'

const PORT = Number(process.env.E2E_PORT ?? 4174)
const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'
const FILE = '**/assets/allIcons-*.js'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind,
  metadata: { name, namespace: 'krateo-public', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const SHOTS = process.env.E2E_SHOTS ?? ''
const DARK = process.env.E2E_DARK === '1'
test.use({ colorScheme: DARK ? 'dark' : 'light' })

const ref = (id: string, resource: string, name: string) => ({
  allowed: true,
  id,
  path: `/call?resource=${resource}&apiVersion=widgets.templates.krateo.io/v1beta1&name=${name}&namespace=krateo-public`,
  payload: {},
  verb: 'GET',
})
const fixtures = (icon: string): Record<string, unknown> => ({
  card: widget('Card', 'card', { content: 'A database kept inside the tenant network.', icon: { color: 'blue', name: icon }, title: 'Team database' }),
  'page-card': widget('Flex', 'page-card', { allowedResources: ['cards'], items: [{ resourceRefId: 'card' }], vertical: true }, [ref('card', 'cards', 'card')]),
})

const open = async (page: Page, width: number, icon: string, file: (route: Route) => Promise<void>) => {
  await page.setViewportSize({ height: 500, width })
  const snowplow = `http://localhost:${PORT}/sp`
  await page.route(FILE, file)
  await page.route('**/config/config.json', (target) => target.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (target) => {
    const body = fixtures(icon)[new URL(target.request().url()).searchParams.get('name') ?? '']

    return target.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/public/card')
  await expect(page.getByText('Team database')).toBeVisible()
}
const shot = async (page: Page, width: number, when: string) => {
  if (SHOTS) { await page.screenshot({ path: `${SHOTS}/icon-${when}-${DARK ? 'dark' : 'light'}-${width}.png` }) }
}
const cardBox = (page: Page) => page.locator('.ant-card').first().boundingBox()

for (const width of [390, 1240]) {
  test.describe(`an icon outside the carried ones at ${width}px`, () => {
    test('its place is kept at its size before the file arrives, and nothing moves when it does', async ({ page }) => {
      let release: () => void = () => undefined
      const held = new Promise<void>((resolve) => { release = resolve })
      await open(page, width, 'fa-dragon', async (route) => {
        await held
        await route.continue()
      })
      const place = page.locator('[data-icon-pending]')
      await expect(place).toHaveCount(1)
      const before = await cardBox(page)
      const placeBox = await place.boundingBox()
      expect(placeBox?.height).toBeGreaterThan(8)
      await shot(page, width, 'before')
      release()
      await expect(page.locator('[class*="iconFloat"] svg')).toHaveCount(1)
      const after = await cardBox(page)
      expect(after?.height).toBe(before?.height)
      expect(after?.width).toBe(before?.width)
      await shot(page, width, 'after')
    })

    test('the file is fetched once the page is read and idle, with a carried icon on the page', async ({ page }) => {
      let asked = false
      await open(page, width, 'fa-cube', async (route) => {
        asked = true
        await route.continue()
      })
      await expect.poll(() => asked).toBe(true)
    })

    test('when the file cannot be had the place stays empty and the page works', async ({ page }) => {
      await open(page, width, 'fa-dragon', (route) => route.abort())
      await expect(page.locator('[data-icon-pending]')).toHaveCount(1)
      await expect(page.locator('[class*="iconFloat"] svg')).toHaveCount(0)
      await expect(page.getByText('Team database')).toBeVisible()
    })
  })
}
