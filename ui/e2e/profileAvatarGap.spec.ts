/**
 * THE PROFILE PAGE KEEPS ITS PICTURE AWAY FROM THE NAME.
 *
 * On a phone the picture's column has no width of its own, so it sat directly beside the name with nothing between. Measured in Chromium
 * at 390 and at 1240 (where the picture has a column of its own and the name starts well to its right). With SHOTS_DIR set the page is
 * written as a picture. snowplow and the config are mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test } from '@playwright/test'

const SHOTS = process.env.SHOTS_DIR
const API = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${API}&name=app-shell&namespace=krateo-system`
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: API, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})
const SHELL = widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'nav', width: 236 } }, [{ allowed: true, id: 'nav', path: `/call?resource=menus&apiVersion=${API}&name=nav&namespace=krateo-system`, resourceFullName: 'nav', verb: 'GET' }])
const NAV = widget('Menu', 'nav', { allowedResources: ['flexes'], items: [{ icon: 'fa-gauge', label: 'Dashboard', order: 1, path: '/dashboard' }], mode: 'inline' })
const USER = { avatarURL: '', displayName: 'Bob Builder', email: 'bob@example.com', username: 'bob' }

for (const width of [390, 1240]) {
  test(`the picture and the name are apart at ${width}px`, async ({ baseURL, page }) => {
    await page.setViewportSize({ height: 800, width })
    await page.addInitScript((user) => localStorage.setItem('K_user', JSON.stringify({ accessToken: 'fixture', groups: ['devs'], user })), USER)
    await page.route('**/config/config.json', (route) => route.fulfill({
      body: JSON.stringify({
        api: { AUTHN_API_BASE_URL: `${baseURL}/sp/authn`, EVENTS_API_BASE_URL: `${baseURL}/sp/events`, EVENTS_PUSH_API_BASE_URL: `${baseURL}/sp/events`, INIT, SNOWPLOW_API_BASE_URL: `${baseURL}/sp` },
        params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
      }),
      contentType: 'application/json',
    }))
    await page.route('**/sp/**', (route) => route.fulfill({ body: JSON.stringify({ message: 'not found' }), contentType: 'application/json', status: 404 }))
    await page.route('**/sp/call**', (route) => {
      const name = new URL(route.request().url()).searchParams.get('name')
      const body = { 'app-shell': SHELL, nav: NAV }[name ?? '']

      return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
    })
    await page.goto('/profile')
    await page.waitForLoadState('networkidle')
    if (SHOTS) { await page.screenshot({ path: `${SHOTS}/profile-${width}-drawn.png` }) }
    const name = page.getByText('Bob Builder', { exact: true }).first()
    await expect(name).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const gap = await name.evaluate((node) => {
      const picture = document.querySelector('.ant-card .ant-avatar')?.getBoundingClientRect()
      const text = node.getBoundingClientRect()
      return picture ? { apart: text.left - picture.right, below: text.top - picture.bottom } : undefined
    })
    expect(gap, 'the picture is drawn').toBeDefined()
    // Beside it, or under it: whichever the layout gives, at least 12px of space (the picture and the name never touch).
    expect(Math.max(gap!.apart, gap!.below), `the space between the picture and the name: ${JSON.stringify(gap)}`).toBeGreaterThanOrEqual(12)
    if (SHOTS) { await page.screenshot({ path: `${SHOTS}/profile-${width}.png` }) }
  })
}
