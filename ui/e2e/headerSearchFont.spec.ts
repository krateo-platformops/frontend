/**
 * THE HEADER'S SEARCH BUTTON IS DRAWN IN THE PAGE'S FACE.
 *
 * A <button> without a face of its own gets the browser's system face (Arial), which sat among Inter text as another font. Measured in
 * Chromium, in English and in Italian: the button's computed face is the page's, and its label is not cut. snowplow and the config
 * are mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test } from '@playwright/test'

const API = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${API}&name=app-shell&namespace=krateo-system`
const USER_LOCALE = '/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=user-locale&namespace=krateo-system'
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: API, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})
const SHELL = widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'nav', width: 236 } }, [{ allowed: true, id: 'nav', path: `/call?resource=menus&apiVersion=${API}&name=nav&namespace=krateo-system`, resourceFullName: 'nav', verb: 'GET' }])
const NAV = widget('Menu', 'nav', { allowedResources: ['flexes'], items: [{ icon: 'fa-gauge', label: 'Dashboard', order: 1, path: '/dashboard' }], mode: 'inline' })
const USER = { avatarURL: '', displayName: 'Bob Builder', email: 'bob@example.com', username: 'bob' }

for (const language of ['en', 'it'] as const) {
  test(`the search button draws in the page's face (${language})`, async ({ baseURL, page }) => {
    await page.setViewportSize({ height: 700, width: 1240 })
    await page.addInitScript((user) => localStorage.setItem('K_user', JSON.stringify({ accessToken: 'fixture', groups: [], user })), USER)
    await page.route('**/config/config.json', (route) => route.fulfill({
      body: JSON.stringify({
        api: { AUTHN_API_BASE_URL: `${baseURL}/sp/authn`, EVENTS_API_BASE_URL: `${baseURL}/sp/events`, EVENTS_PUSH_API_BASE_URL: `${baseURL}/sp/events`, INIT, SNOWPLOW_API_BASE_URL: `${baseURL}/sp`, USER_LOCALE },
        params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
      }),
      contentType: 'application/json',
    }))
    await page.route('**/sp/**', (route) => route.fulfill({ body: JSON.stringify({ message: 'not found' }), contentType: 'application/json', status: 404 }))
    await page.route('**/sp/call**', (route) => {
      const name = new URL(route.request().url()).searchParams.get('name')
      const locale = { status: { available: true, cmName: 'bob-settings', namespace: 'krateo-system', orgDefault: '', personal: language, state: 'ready' } }
      const body = { 'app-shell': SHELL, nav: NAV, 'user-locale': locale }[name ?? '']

      return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
    })
    await page.goto('/profile')
    const trigger = page.locator('button[class*="trigger"]').first()
    await expect(trigger).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const faces = await trigger.evaluate((button) => ({ body: getComputedStyle(document.body).fontFamily, button: getComputedStyle(button).fontFamily }))
    expect(faces.button, 'the button draws in the page\'s face').toBe(faces.body)
    const label = trigger.locator('span[class*="triggerLabel"]')
    await expect(label).toBeVisible()
    expect(await label.evaluate((node) => node.scrollWidth <= node.clientWidth), 'the label is whole').toBe(true)
  })
}
