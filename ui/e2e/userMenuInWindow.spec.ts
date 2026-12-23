/**
 * The account menu stays inside the window, on a phone, wherever the account button is.
 *
 * Below `md` the header draws no scope zone on its left, and its right group used to sit at the START of the row: the account button was in the
 * middle of the header and its menu, aligned to the button, ran off the left edge of the window (the words cut at 390). Two things are asserted at
 * 390 and 320: the button is at the right edge of the header, and the opened menu is wholly inside the window, also when the button is moved away
 * from the edge by 200 px (so the menu has to be shifted back, whatever put the button there).
 *
 * Every backend is mocked with `context.route`; nothing leaves the machine. `E2E_PORT` as in the other specs.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})
const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [{ allowed: true, id: 'main', path: `/call?resource=paragraphs&apiVersion=${api}&name=orders&namespace=krateo-system`, resourceFullName: 'orders', verb: 'GET' }]),
  orders: widget('Paragraph', 'orders', { text: 'The orders page' }),
}
const SHOTS = process.env.E2E_SHOTS ?? ''
const BOB = { accessToken: 'bob-token', groups: ['devs'], user: { avatarURL: '', displayName: 'Bob Builder', username: 'bob' } }

const open = async (page: Page, width: number) => {
  await page.setViewportSize({ height: 800, width })
  const context = page.context()
  await context.route('**/sp/**', (route) => route.fulfill({ body: JSON.stringify({ message: 'not found' }), contentType: 'application/json', status: 404 }))
  await context.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `http://localhost:${PORT}/sp/authn`, EVENTS_API_BASE_URL: `http://localhost:${PORT}/sp/events`, EVENTS_PUSH_API_BASE_URL: `http://localhost:${PORT}/sp/events`, INIT, SNOWPLOW_API_BASE_URL: `http://localhost:${PORT}/sp` },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await context.route('**/sp/call**', (route) => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    const body = fixtures[name]

    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/login')
  await page.evaluate((session) => { localStorage.setItem('K_user', JSON.stringify(session)) }, BOB)
  await page.goto('/')
  await expect(page.getByRole('button', { name: /^BB\b/ })).toBeVisible()
}

for (const width of [390, 320]) {
  test.describe(`at ${width}`, () => {
    test('the account button is at the right edge of the header, and its menu is inside the window', async ({ page }) => {
      await open(page, width)
      const trigger = page.getByRole('button', { name: /^BB\b/ })
      const box = await trigger.boundingBox()
      expect(box, 'the button is drawn').not.toBeNull()
      expect(width - (box!.x + box!.width), 'the button sits within 24 px of the right edge').toBeLessThanOrEqual(24)
      await trigger.click()
      const panel = page.locator('.ant-popover:not(.ant-popover-hidden)').last()
      await expect(panel).toBeVisible()
      const menu = await panel.boundingBox()
      expect(menu!.x, 'left edge inside the window').toBeGreaterThanOrEqual(0)
      expect(menu!.x + menu!.width, 'right edge inside the window').toBeLessThanOrEqual(width)
      await expect(panel.getByText(/Sign out|Esci|Disconnetti/).first()).toBeInViewport()
      if (SHOTS !== '') { await page.screenshot({ path: `${SHOTS}/user-menu-${width}.png` }) }
    })

    test('moved 200 px away from the edge, the menu is still inside the window', async ({ page }) => {
      await open(page, width)
      await page.addStyleTag({ content: 'button[aria-haspopup="menu"] { transform: translateX(-200px); }' })
      await page.getByRole('button', { name: /^BB\b/ }).click()
      const panel = page.locator('.ant-popover:not(.ant-popover-hidden)').last()
      await expect(panel).toBeVisible()
      const menu = await panel.boundingBox()
      expect(menu!.x).toBeGreaterThanOrEqual(0)
      expect(menu!.x + menu!.width).toBeLessThanOrEqual(width)
    })
  })
}
